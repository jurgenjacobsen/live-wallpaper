use crate::config::{self, AppConfig};
use crate::power::{self, RuntimeState};
use crate::providers::{self, CurrencyData, ProviderStatusMap, WeatherData};
use crate::wallpaper::{self, MonitorInfo};
use crate::{get_app_data_dir, get_log_dir, AppState};
use std::path::PathBuf;
use std::sync::atomic::Ordering;
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};

#[tauri::command]
pub fn get_config(state: State<'_, AppState>) -> AppConfig {
    state.config.lock().map(|c| c.clone()).unwrap_or_default()
}

#[tauri::command]
pub fn save_config(
    app: AppHandle,
    state: State<'_, AppState>,
    new_config: AppConfig,
) -> Result<AppConfig, String> {
    let normalized = new_config.normalized();
    let app_dir = get_app_data_dir(&app);
    let config_path = app_dir.join("config.json");
    config::save(&config_path, &normalized)?;
    let cache_dir = app_dir.join("cache");
    if let Ok(mut guard) = state.config.lock() {
        if guard.weather != normalized.weather {
            let _ = std::fs::remove_file(cache_dir.join("weather.json"));
        }
        if guard.currency != normalized.currency {
            let _ = std::fs::remove_file(cache_dir.join("currency.json"));
        }
        *guard = normalized.clone();
    }
    let _ = app.emit("config-updated", ());
    state.ticker_wake.1.notify_all();
    log::info!(
        "Saved config ({} monitor assignment(s), weather={}m, currency={}m)",
        normalized.monitors.len(),
        normalized.intervals.weather_minutes,
        normalized.intervals.currency_minutes
    );
    Ok(normalized)
}

#[tauri::command]
pub fn get_monitors(app: AppHandle) -> Vec<MonitorInfo> {
    wallpaper::enumerate_monitors(&app)
}

#[tauri::command]
pub fn get_paused(state: State<'_, AppState>) -> bool {
    state.paused.load(Ordering::SeqCst)
}

#[tauri::command]
pub fn set_paused(state: State<'_, AppState>, paused: bool) -> bool {
    state.paused.store(paused, Ordering::SeqCst);
    state.ticker_wake.1.notify_all();
    paused
}

#[tauri::command]
pub fn refresh_wallpapers(app: AppHandle) -> Result<(), String> {
    log::info!("Manual wallpaper refresh requested");
    let _ = app.emit("providers-refresh", ());
    wallpaper::refresh_all_with_force(&app, true)
}

#[tauri::command]
pub fn notify_render_ready(state: State<'_, AppState>, monitor_index: usize) {
    if let Ok(mut waiters) = state.render_waiters.lock() {
        if let Some(tx) = waiters.remove(&monitor_index) {
            let _ = tx.send(());
        }
    }
}

#[tauri::command]
pub fn log_client_message(level: String, message: String, context: Option<String>) {
    let ctx = context.unwrap_or_else(|| "frontend".to_string());
    match level.as_str() {
        "error" => log::error!("[{ctx}] {message}"),
        "warn" => log::warn!("[{ctx}] {message}"),
        _ => log::info!("[{ctx}] {message}"),
    }
}

#[tauri::command]
pub fn get_run_on_startup(state: State<'_, AppState>) -> bool {
    #[cfg(target_os = "windows")]
    {
        if let Ok(enabled) = win_startup::is_enabled() {
            return enabled;
        }
    }
    #[cfg(target_os = "macos")]
    {
        if let Ok(enabled) = macos_startup::is_enabled() {
            return enabled;
        }
    }
    #[cfg(target_os = "linux")]
    {
        if let Ok(enabled) = linux_startup::is_enabled() {
            return enabled;
        }
    }
    state
        .config
        .lock()
        .map(|c| c.run_on_startup)
        .unwrap_or(false)
}

pub fn apply_run_on_startup(
    app: &AppHandle,
    state: &AppState,
    enabled: bool,
) -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    win_startup::set_enabled(enabled)?;
    #[cfg(target_os = "macos")]
    macos_startup::set_enabled(enabled)?;
    #[cfg(target_os = "linux")]
    linux_startup::set_enabled(enabled)?;

    if let Ok(mut guard) = state.config.lock() {
        guard.run_on_startup = enabled;
        let config_path = get_app_data_dir(app).join("config.json");
        config::save(&config_path, &guard)?;
    }
    log::info!(
        "Run on startup {}",
        if enabled { "enabled" } else { "disabled" }
    );
    Ok(enabled)
}

#[tauri::command]
pub fn set_run_on_startup(
    app: AppHandle,
    state: State<'_, AppState>,
    enabled: bool,
) -> Result<bool, String> {
    apply_run_on_startup(&app, &state, enabled)
}

#[tauri::command]
pub async fn fetch_weather(
    app: AppHandle,
    state: State<'_, AppState>,
    force: Option<bool>,
    cache_only: Option<bool>,
) -> Result<WeatherData, String> {
    let config = state.config.lock().map(|c| c.clone()).unwrap_or_default();
    providers::fetch_weather(
        &app,
        &config,
        &state.providers,
        force.unwrap_or(false),
        cache_only.unwrap_or(false),
    )
    .await
}

#[tauri::command]
pub async fn fetch_currency(
    app: AppHandle,
    state: State<'_, AppState>,
    force: Option<bool>,
    cache_only: Option<bool>,
) -> Result<CurrencyData, String> {
    let config = state.config.lock().map(|c| c.clone()).unwrap_or_default();
    providers::fetch_currency(
        &app,
        &config,
        &state.providers,
        force.unwrap_or(false),
        cache_only.unwrap_or(false),
    )
    .await
}

#[tauri::command]
pub fn get_provider_status(state: State<'_, AppState>) -> ProviderStatusMap {
    state
        .providers
        .status
        .lock()
        .map(|s| s.clone())
        .unwrap_or_default()
}

#[tauri::command]
pub fn get_runtime_state(app: AppHandle) -> RuntimeState {
    power::get_runtime_state(&app)
}

#[tauri::command]
pub fn pick_background_image() -> Result<Option<String>, String> {
    #[cfg(target_os = "windows")]
    {
        win_dialog::pick_image_file()
    }
    #[cfg(target_os = "macos")]
    {
        macos_dialog::pick_image_file()
    }
    #[cfg(target_os = "linux")]
    {
        linux_dialog::pick_image_file()
    }
}

#[cfg(target_os = "windows")]
mod win_dialog {
    use windows::core::{w, HRESULT};
    use windows::Win32::Foundation::ERROR_CANCELLED;
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_INPROC_SERVER,
        COINIT_APARTMENTTHREADED,
    };
    use windows::Win32::UI::Shell::Common::COMDLG_FILTERSPEC;
    use windows::Win32::UI::Shell::{
        FileOpenDialog, IFileOpenDialog, FOS_FILEMUSTEXIST, FOS_FORCEFILESYSTEM,
        SIGDN_FILESYSPATH,
    };

    pub fn pick_image_file() -> Result<Option<String>, String> {
        unsafe {
            let com_hr = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
            let should_uninit = com_hr.is_ok();
            struct ComGuard(bool);
            impl Drop for ComGuard {
                fn drop(&mut self) {
                    if self.0 {
                        unsafe { CoUninitialize() };
                    }
                }
            }
            let _guard = ComGuard(should_uninit);

            let dialog: IFileOpenDialog =
                CoCreateInstance(&FileOpenDialog, None, CLSCTX_INPROC_SERVER)
                    .map_err(|e| format!("Failed to open file dialog: {e}"))?;

            let filters = [COMDLG_FILTERSPEC {
                pszName: w!("Image Files"),
                pszSpec: w!("*.png;*.jpg;*.jpeg;*.webp;*.bmp"),
            }];
            let _ = dialog.SetFileTypes(&filters);
            if let Ok(opts) = dialog.GetOptions() {
                let _ = dialog.SetOptions(opts | FOS_FILEMUSTEXIST | FOS_FORCEFILESYSTEM);
            }

            if let Err(err) = dialog.Show(None) {
                if err.code() == HRESULT::from_win32(ERROR_CANCELLED.0) {
                    return Ok(None);
                }
                return Err(format!("File dialog failed: {err}"));
            }

            let item = dialog
                .GetResult()
                .map_err(|e| format!("Failed to get selected file: {e}"))?;
            let pwstr = item
                .GetDisplayName(SIGDN_FILESYSPATH)
                .map_err(|e| format!("Failed to read file path: {e}"))?;
            let path = pwstr.to_string().ok();
            CoTaskMemFree(Some(pwstr.0 as *const _));
            Ok(path)
        }
    }
}

#[tauri::command]
pub fn list_log_files(app: AppHandle) -> Vec<String> {
    let log_dir = get_log_dir(&app);
    let Ok(entries) = std::fs::read_dir(log_dir) else {
        return Vec::new();
    };
    let mut files: Vec<String> = entries
        .flatten()
        .filter_map(|entry| {
            let path = entry.path();
            if path.is_file() {
                path.file_name()
                    .map(|name| name.to_string_lossy().to_string())
            } else {
                None
            }
        })
        .collect();
    files.sort_by(|a, b| b.cmp(a));
    files
}

fn resolve_safe_log_path(log_dir: &std::path::Path, file_name: &str) -> Result<PathBuf, String> {
    if file_name.is_empty()
        || file_name.contains('/')
        || file_name.contains('\\')
        || file_name.contains("..")
    {
        return Err("Invalid log file name".to_string());
    }
    Ok(log_dir.join(file_name))
}

#[tauri::command]
pub fn get_log_file_content(app: AppHandle, file_name: String) -> Result<String, String> {
    let path = resolve_safe_log_path(&get_log_dir(&app), &file_name)?;
    std::fs::read_to_string(&path).map_err(|e| format!("Failed to read {file_name}: {e}"))
}

#[tauri::command]
pub fn open_logs_folder(app: AppHandle) -> Result<(), String> {
    let log_dir = get_log_dir(&app);
    #[cfg(target_os = "windows")]
    let mut cmd = {
        let mut c = std::process::Command::new("explorer");
        c.arg(&log_dir);
        c
    };
    #[cfg(target_os = "macos")]
    let mut cmd = {
        let mut c = std::process::Command::new("open");
        c.arg(&log_dir);
        c
    };
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    let mut cmd = {
        let mut c = std::process::Command::new("xdg-open");
        c.arg(&log_dir);
        c
    };
    cmd.spawn()
        .map(|_| ())
        .map_err(|e| format!("Failed to open logs folder: {e}"))
}

#[cfg(target_os = "windows")]
mod win_startup {
    use std::os::windows::ffi::OsStrExt;
    use windows::core::{w, PCWSTR};
    use windows::Win32::System::Registry::{
        RegCloseKey, RegDeleteValueW, RegGetValueW, RegOpenKeyExW, RegSetValueExW, HKEY,
        HKEY_CURRENT_USER, KEY_READ, KEY_SET_VALUE, REG_SZ, RRF_RT_REG_SZ,
    };

    const RUN_SUBKEY: PCWSTR = w!("Software\\Microsoft\\Windows\\CurrentVersion\\Run");
    const VALUE_NAME: PCWSTR = w!("LiveWallpaper");

    pub fn is_enabled() -> Result<bool, String> {
        unsafe {
            let mut key = HKEY::default();
            let err = RegOpenKeyExW(HKEY_CURRENT_USER, RUN_SUBKEY, Some(0), KEY_READ, &mut key);
            if err.is_err() {
                return Ok(false);
            }
            let res = RegGetValueW(
                key,
                None,
                VALUE_NAME,
                RRF_RT_REG_SZ,
                None,
                None,
                None,
            );
            let _ = RegCloseKey(key);
            Ok(res.is_ok())
        }
    }

    pub fn set_enabled(enabled: bool) -> Result<(), String> {
        unsafe {
            let mut key = HKEY::default();
            RegOpenKeyExW(
                HKEY_CURRENT_USER,
                RUN_SUBKEY,
                Some(0),
                KEY_SET_VALUE,
                &mut key,
            )
            .ok()
            .map_err(|e| format!("Failed to open Run registry key: {e}"))?;

            let result = if enabled {
                let exe = std::env::current_exe()
                    .map_err(|e| format!("Failed to resolve current executable: {e}"))?;
                let quoted = format!("\"{}\"", exe.display());
                let wide: Vec<u16> = std::ffi::OsStr::new(&quoted)
                    .encode_wide()
                    .chain(std::iter::once(0))
                    .collect();
                let bytes = std::slice::from_raw_parts(
                    wide.as_ptr() as *const u8,
                    wide.len() * std::mem::size_of::<u16>(),
                );
                RegSetValueExW(key, VALUE_NAME, Some(0), REG_SZ, Some(bytes))
                    .ok()
                    .map_err(|e| format!("Failed to write startup registry entry: {e}"))
            } else {
                let err = RegDeleteValueW(key, VALUE_NAME);
                if err.is_ok() || err == windows::Win32::Foundation::ERROR_FILE_NOT_FOUND {
                    Ok(())
                } else {
                    Err(format!("Failed to remove startup registry entry: {err:?}"))
                }
            };

            let _ = RegCloseKey(key);
            result
        }
    }
}

#[cfg(target_os = "macos")]
mod macos_startup {
    use std::path::PathBuf;

    fn plist_path() -> Result<PathBuf, String> {
        let home = std::env::var_os("HOME")
            .ok_or_else(|| "HOME environment variable is not set".to_string())?;
        Ok(PathBuf::from(home)
            .join("Library")
            .join("LaunchAgents")
            .join("com.live.wallpaper.plist"))
    }

    pub fn is_enabled() -> Result<bool, String> {
        Ok(plist_path()?.exists())
    }

    pub fn set_enabled(enabled: bool) -> Result<(), String> {
        let path = plist_path()?;
        if !enabled {
            if path.exists() {
                std::fs::remove_file(&path)
                    .map_err(|e| format!("Failed to remove LaunchAgent plist: {e}"))?;
            }
            return Ok(());
        }

        let exe = std::env::current_exe()
            .map_err(|e| format!("Failed to resolve current executable: {e}"))?;
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create LaunchAgents directory: {e}"))?;
        }
        let plist = format!(
            "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n\
<!DOCTYPE plist PUBLIC \"-//Apple//DTD PLIST 1.0//EN\" \"http://www.apple.com/DTDs/PropertyList-1.0.dtd\">\n\
<plist version=\"1.0\">\n\
<dict>\n\
  <key>Label</key>\n\
  <string>com.live.wallpaper</string>\n\
  <key>ProgramArguments</key>\n\
  <array>\n\
    <string>{}</string>\n\
  </array>\n\
  <key>RunAtLoad</key>\n\
  <true/>\n\
</dict>\n\
</plist>\n",
            exe.display()
        );
        std::fs::write(&path, plist)
            .map_err(|e| format!("Failed to write LaunchAgent plist: {e}"))
    }
}

#[cfg(target_os = "macos")]
mod macos_dialog {
    use std::process::Command;

    pub fn pick_image_file() -> Result<Option<String>, String> {
        let output = Command::new("osascript")
            .args([
                "-e",
                "POSIX path of (choose file of type {\"public.image\"} with prompt \"Select Background Image\")",
            ])
            .output()
            .map_err(|e| format!("Failed to launch osascript file picker: {e}"))?;
        if !output.status.success() {
            return Ok(None);
        }
        let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
        Ok((!path.is_empty()).then_some(path))
    }
}

#[cfg(target_os = "linux")]
mod linux_startup {
    use std::path::PathBuf;

    fn desktop_entry_path() -> Result<PathBuf, String> {
        let base = std::env::var_os("XDG_CONFIG_HOME")
            .map(PathBuf::from)
            .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".config")))
            .ok_or_else(|| "Unable to resolve XDG_CONFIG_HOME or HOME".to_string())?;
        Ok(base.join("autostart").join("live-wallpaper.desktop"))
    }

    pub fn is_enabled() -> Result<bool, String> {
        Ok(desktop_entry_path()?.exists())
    }

    pub fn set_enabled(enabled: bool) -> Result<(), String> {
        let path = desktop_entry_path()?;
        if !enabled {
            if path.exists() {
                std::fs::remove_file(&path)
                    .map_err(|e| format!("Failed to remove autostart desktop entry: {e}"))?;
            }
            return Ok(());
        }

        let exe = std::env::current_exe()
            .map_err(|e| format!("Failed to resolve current executable: {e}"))?;
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create autostart directory: {e}"))?;
        }
        let entry = format!(
            "[Desktop Entry]\nType=Application\nName=Live Wallpaper\nExec=\"{}\"\nX-GNOME-Autostart-enabled=true\n",
            exe.display()
        );
        std::fs::write(&path, entry)
            .map_err(|e| format!("Failed to write autostart desktop entry: {e}"))
    }
}

#[cfg(target_os = "linux")]
mod linux_dialog {
    use std::process::Command;

    pub fn pick_image_file() -> Result<Option<String>, String> {
        // shortcut: relies on zenity or kdialog being installed on Linux.
        let zenity = Command::new("zenity")
            .args([
                "--file-selection",
                "--title=Select Background Image",
                "--file-filter=Images | *.png *.jpg *.jpeg *.webp *.bmp",
            ])
            .output();
        if let Ok(out) = zenity {
            if out.status.success() {
                let path = String::from_utf8_lossy(&out.stdout).trim().to_string();
                return Ok((!path.is_empty()).then_some(path));
            }
            return Ok(None);
        }

        let kdialog = Command::new("kdialog")
            .args([
                "--getopenfilename",
                ".",
                "*.png *.jpg *.jpeg *.webp *.bmp|Image Files",
            ])
            .output()
            .map_err(|e| format!("Failed to launch zenity or kdialog file picker: {e}"))?;
        if kdialog.status.success() {
            let path = String::from_utf8_lossy(&kdialog.stdout).trim().to_string();
            return Ok((!path.is_empty()).then_some(path));
        }
        Ok(None)
    }
}

#[tauri::command]
pub async fn set_identify_monitors(app: AppHandle, enabled: bool) -> Result<bool, String> {
    log::info!("Identify monitors: {enabled}");
    let _ = app.emit("identify-monitors-changed", enabled);

    for (label, win) in app.webview_windows() {
        if label.starts_with("identify-") {
            let _ = win.hide();
            let _ = win.destroy();
        }
    }

    if !enabled {
        return Ok(false);
    }

    let monitors = wallpaper::enumerate_monitors(&app);
    for m in monitors {
        let scale = if m.scale_factor > 0.0 {
            m.scale_factor
        } else {
            1.0
        };
        let box_w = 160.0;
        let box_h = 120.0;
        let logical_w = m.width as f64 / scale;
        let logical_h = m.height as f64 / scale;
        let pos_x = (m.x as f64 / scale) + (logical_w - box_w) / 2.0;
        let pos_y = (m.y as f64 / scale) + (logical_h - box_h) / 2.0;

        log::info!(
            "Spawning identify overlay {} at ({pos_x:.0}, {pos_y:.0}) for {}x{} @ {scale}x",
            m.index + 1,
            m.width,
            m.height
        );

        let label = format!("identify-{}", m.index);
        let url = WebviewUrl::App(format!("index.html?mode=identify&monitor={}", m.index).into());
        WebviewWindowBuilder::new(&app, &label, url)
            .title(format!("Monitor {}", m.index + 1))
            .decorations(false)
            .resizable(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .focused(false)
            .background_color(tauri::window::Color(10, 10, 10, 255))
            .inner_size(box_w, box_h)
            .position(pos_x, pos_y)
            .build()
            .map_err(|e| format!("Failed to create identify overlay {}: {e}", m.index + 1))?;
    }
    Ok(true)
}

#[tauri::command]
pub fn restart_app(app: AppHandle) {
    app.restart();
}

#[cfg(test)]
mod tests {
    use super::resolve_safe_log_path;
    use std::path::Path;

    #[test]
    fn rejects_path_traversal_in_log_file_names() {
        let dir = Path::new("logs");
        assert!(resolve_safe_log_path(dir, "../secret.txt").is_err());
        assert!(resolve_safe_log_path(dir, "sub/file.log").is_err());
        assert!(resolve_safe_log_path(dir, "sub\\file.log").is_err());
        assert_eq!(
            resolve_safe_log_path(dir, "live-wallpaper-2026-12-02.log").unwrap(),
            dir.join("live-wallpaper-2026-12-02.log")
        );
    }
}
