use crate::config::AppConfig;
use crate::AppState;
use serde::{Deserialize, Serialize};
use std::sync::atomic::Ordering;
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct RuntimeState {
    pub paused: bool,
    pub fullscreen_active: bool,
    pub battery_saver: bool,
    pub session_locked: bool,
    pub effective_paused: bool,
}

pub fn compute_effective_paused(
    manual_paused: bool,
    fullscreen_active: bool,
    battery_saver: bool,
    session_locked: bool,
    config: &AppConfig,
) -> bool {
    manual_paused
        || (config.pause_on_fullscreen && fullscreen_active)
        || (config.pause_on_battery && battery_saver)
        || (config.pause_on_lock && session_locked)
}

#[cfg(target_os = "windows")]
mod win_power {
    use windows::Win32::Foundation::RECT;
    use windows::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
    };
    use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    use windows::Win32::UI::WindowsAndMessaging::{
        GetClassNameW, GetForegroundWindow, GetWindowRect, IsWindowVisible,
    };

    pub fn is_battery_saver() -> bool {
        let mut status = SYSTEM_POWER_STATUS::default();
        if unsafe { GetSystemPowerStatus(&mut status) }.is_ok() {
            return status.SystemStatusFlag == 1;
        }
        false
    }

    pub fn is_fullscreen_foreground() -> bool {
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.is_invalid() || !IsWindowVisible(hwnd).as_bool() {
                return false;
            }
            let mut class_buf = [0u16; 64];
            let len = GetClassNameW(hwnd, &mut class_buf);
            let class_name = String::from_utf16_lossy(&class_buf[..len as usize]);
            if matches!(
                class_name.as_str(),
                "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd"
            ) {
                return false;
            }

            let mut win_rect = RECT::default();
            if GetWindowRect(hwnd, &mut win_rect).is_err() {
                return false;
            }
            let hmon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
            let mut mon_info = MONITORINFO {
                cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                ..Default::default()
            };
            if !GetMonitorInfoW(hmon, &mut mon_info).as_bool() {
                return false;
            }
            let mon = mon_info.rcMonitor;
            win_rect.left <= mon.left
                && win_rect.top <= mon.top
                && win_rect.right >= mon.right
                && win_rect.bottom >= mon.bottom
        }
    }
}

#[cfg(any(target_os = "macos", test))]
fn parse_macos_low_power(output: &str) -> bool {
    output.lines().any(|line| {
        let mut parts = line.split_whitespace();
        matches!((parts.next(), parts.next()), (Some("lowpowermode"), Some("1")))
    })
}

#[cfg(any(target_os = "macos", test))]
fn parse_macos_screen_locked(output: &str) -> bool {
    output.lines().any(|line| {
        line.contains("CGSSessionScreenIsLocked")
            && (line.contains("Yes") || line.contains("true") || line.contains("1"))
    })
}

#[cfg(any(target_os = "linux", test))]
fn parse_linux_power_profile(profile: &str) -> bool {
    matches!(profile.trim(), "low-power" | "power-saver")
}

#[cfg(any(target_os = "linux", test))]
fn parse_loginctl_locked_hint(output: &str) -> bool {
    output.trim().eq_ignore_ascii_case("yes")
}

#[cfg(any(target_os = "linux", test))]
fn parse_xprop_active_window_id(output: &str) -> Option<&str> {
    let id = output.split('#').nth(1)?.trim();
    if id.is_empty() || id == "0x0" {
        None
    } else {
        Some(id)
    }
}

#[cfg(any(target_os = "linux", test))]
fn parse_xprop_fullscreen(output: &str) -> bool {
    output.contains("_NET_WM_STATE_FULLSCREEN")
}

#[cfg(any(target_os = "linux", test))]
fn parse_hyprland_fullscreen(output: &str) -> bool {
    let Ok(val) = serde_json::from_str::<serde_json::Value>(output) else {
        return false;
    };
    match val.get("fullscreen") {
        Some(serde_json::Value::Bool(b)) => *b,
        Some(serde_json::Value::Number(n)) => n.as_i64().is_some_and(|v| v != 0),
        _ => false,
    }
}

#[cfg(target_os = "macos")]
mod macos_power {
    use super::parse_macos_low_power;
    use std::process::Command;

    pub fn is_battery_saver() -> bool {
        Command::new("pmset")
            .args(["-g"])
            .output()
            .ok()
            .filter(|o| o.status.success())
            .is_some_and(|o| parse_macos_low_power(&String::from_utf8_lossy(&o.stdout)))
    }

    pub fn is_fullscreen_foreground() -> bool {
        // shortcut: uses osascript AXFullScreen (requires Accessibility permission), upgrade to CoreGraphics window bounds if needed
        Command::new("osascript")
            .args([
                "-e",
                "tell application \"System Events\" to get value of attribute \"AXFullScreen\" of front window of (first application process whose frontmost is true)",
            ])
            .output()
            .ok()
            .filter(|o| o.status.success())
            .is_some_and(|o| String::from_utf8_lossy(&o.stdout).trim().eq_ignore_ascii_case("true"))
    }

    pub fn is_session_locked() -> bool {
        Command::new("ioreg")
            .args(["-n", "Root", "-d1"])
            .output()
            .ok()
            .filter(|o| o.status.success())
            .is_some_and(|o| super::parse_macos_screen_locked(&String::from_utf8_lossy(&o.stdout)))
    }
}

#[cfg(target_os = "linux")]
mod linux_power {
    use super::{
        parse_hyprland_fullscreen, parse_linux_power_profile, parse_xprop_active_window_id,
        parse_xprop_fullscreen,
    };
    use std::process::Command;

    pub fn is_battery_saver() -> bool {
        if let Ok(profile) = std::fs::read_to_string("/sys/firmware/acpi/platform_profile") {
            if parse_linux_power_profile(&profile) {
                return true;
            }
        }
        Command::new("powerprofilesctl")
            .args(["get"])
            .output()
            .ok()
            .filter(|o| o.status.success())
            .is_some_and(|o| parse_linux_power_profile(&String::from_utf8_lossy(&o.stdout)))
    }

    pub fn is_fullscreen_foreground() -> bool {
        if std::env::var_os("HYPRLAND_INSTANCE_SIGNATURE").is_some() {
            return Command::new("hyprctl")
                .args(["activewindow", "-j"])
                .output()
                .ok()
                .filter(|o| o.status.success())
                .is_some_and(|o| parse_hyprland_fullscreen(&String::from_utf8_lossy(&o.stdout)));
        }

        let Ok(active) = Command::new("xprop")
            .args(["-root", "_NET_ACTIVE_WINDOW"])
            .output()
        else {
            return false;
        };
        if !active.status.success() {
            return false;
        }
        let active_str = String::from_utf8_lossy(&active.stdout);
        let Some(win_id) = parse_xprop_active_window_id(&active_str) else {
            return false;
        };
        Command::new("xprop")
            .args(["-id", win_id, "_NET_WM_STATE"])
            .output()
            .ok()
            .filter(|o| o.status.success())
            .is_some_and(|o| parse_xprop_fullscreen(&String::from_utf8_lossy(&o.stdout)))
    }

    pub fn is_session_locked() -> bool {
        Command::new("loginctl")
            .args(["show-session", "auto", "-p", "LockedHint", "--value"])
            .output()
            .ok()
            .filter(|o| o.status.success())
            .is_some_and(|o| super::parse_loginctl_locked_hint(&String::from_utf8_lossy(&o.stdout)))
    }
}

pub fn get_runtime_state(app: &AppHandle) -> RuntimeState {
    let state = app.state::<AppState>();
    let manual_paused = state.paused.load(Ordering::SeqCst);
    let session_locked = state.session_locked.load(Ordering::SeqCst);
    let config = state
        .config
        .lock()
        .map(|c| c.clone())
        .unwrap_or_default();

    #[cfg(target_os = "windows")]
    let (fullscreen_active, battery_saver, session_locked) = (
        win_power::is_fullscreen_foreground(),
        win_power::is_battery_saver(),
        session_locked,
    );
    #[cfg(target_os = "macos")]
    let (fullscreen_active, battery_saver, session_locked) = (
        macos_power::is_fullscreen_foreground(),
        macos_power::is_battery_saver(),
        session_locked || macos_power::is_session_locked(),
    );
    #[cfg(target_os = "linux")]
    let (fullscreen_active, battery_saver, session_locked) = (
        linux_power::is_fullscreen_foreground(),
        linux_power::is_battery_saver(),
        session_locked || linux_power::is_session_locked(),
    );
    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    let (fullscreen_active, battery_saver, session_locked) = (false, false, session_locked);

    let effective_paused = compute_effective_paused(
        manual_paused,
        fullscreen_active,
        battery_saver,
        session_locked,
        &config,
    );

    RuntimeState {
        paused: manual_paused,
        fullscreen_active,
        battery_saver,
        session_locked,
        effective_paused,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn effective_pause_respects_config_flags() {
        let mut cfg = AppConfig::default();
        assert!(!compute_effective_paused(false, false, false, false, &cfg));
        assert!(compute_effective_paused(false, true, false, false, &cfg));
        assert!(compute_effective_paused(false, false, true, false, &cfg));
        assert!(compute_effective_paused(false, false, false, true, &cfg));

        cfg.pause_on_fullscreen = false;
        cfg.pause_on_battery = false;
        cfg.pause_on_lock = false;
        assert!(!compute_effective_paused(false, true, true, true, &cfg));
        assert!(compute_effective_paused(true, false, false, false, &cfg));
    }

    #[test]
    fn parses_macos_and_linux_power_states() {
        assert!(parse_macos_low_power(" lowpowermode         1\n disksleep            10\n"));
        assert!(!parse_macos_low_power(" lowpowermode         0\n"));

        assert!(parse_linux_power_profile("low-power\n"));
        assert!(parse_linux_power_profile("power-saver\n"));
        assert!(!parse_linux_power_profile("balanced\n"));

        assert_eq!(
            parse_xprop_active_window_id("_NET_ACTIVE_WINDOW(WINDOW): window id # 0x3a00007\n"),
            Some("0x3a00007")
        );
        assert_eq!(
            parse_xprop_active_window_id("_NET_ACTIVE_WINDOW(WINDOW): window id # 0x0\n"),
            None
        );
        assert!(parse_xprop_fullscreen("_NET_WM_STATE(ATOM) = _NET_WM_STATE_FULLSCREEN\n"));
        assert!(!parse_xprop_fullscreen("_NET_WM_STATE(ATOM) = _NET_WM_STATE_MAXIMIZED_VERT\n"));

        assert!(parse_hyprland_fullscreen(r#"{"fullscreen": 1}"#));
        assert!(parse_hyprland_fullscreen(r#"{"fullscreen": true}"#));
        assert!(!parse_hyprland_fullscreen(r#"{"fullscreen": 0}"#));

        assert!(parse_macos_screen_locked(
            "  |   \"CGSSessionScreenIsLocked\" = Yes\n"
        ));
        assert!(!parse_macos_screen_locked(
            "  |   \"CGSSessionScreenIsLocked\" = No\n"
        ));
        assert!(parse_loginctl_locked_hint("yes\n"));
        assert!(!parse_loginctl_locked_hint("no\n"));
    }
}
