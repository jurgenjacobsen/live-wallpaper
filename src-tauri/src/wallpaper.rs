use crate::AppState;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc;
use std::time::Duration;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

static REFRESH_IN_FLIGHT: AtomicBool = AtomicBool::new(false);
static REFRESH_PENDING: AtomicBool = AtomicBool::new(false);
static REFRESH_PENDING_FORCE: AtomicBool = AtomicBool::new(false);

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorInfo {
    pub index: usize,
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub x: i32,
    pub y: i32,
    pub scale_factor: f64,
    pub is_primary: bool,
}

/// Platform abstraction for applying rendered wallpapers to OS monitors.
pub trait DesktopHost: Send + Sync {
    fn set_wallpaper(&self, monitor: &MonitorInfo, image_path: &Path) -> Result<(), String>;
}

/// Match a Tauri `MonitorInfo` against `(left, top, right, bottom)` bounds from `IDesktopWallpaper`.
pub fn select_monitor_device_index(
    rects: &[(i32, i32, i32, i32)],
    monitor: &MonitorInfo,
) -> Option<usize> {
    let exact = rects.iter().position(|&(left, top, right, bottom)| {
        left == monitor.x
            && top == monitor.y
            && (right - left) == monitor.width as i32
            && (bottom - top) == monitor.height as i32
    });
    exact.or_else(|| (monitor.index < rects.len()).then_some(monitor.index))
}

#[cfg(target_os = "windows")]
mod win {
    use super::*;
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;
    use webview2_com::Microsoft::Web::WebView2::Win32::COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_PNG;
    use webview2_com::CapturePreviewCompletedHandler;
    use windows::core::{w, PCWSTR, PWSTR};
    use windows::Win32::Foundation::{COLORREF, HGLOBAL, HWND, LPARAM, LRESULT, RECT, WPARAM};
    use windows::Win32::Graphics::Dwm::{DwmSetWindowAttribute, DWMWA_CLOAK};
    use windows::Win32::System::Com::StructuredStorage::CreateStreamOnHGlobal;
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, IStream, CLSCTX_ALL,
        COINIT_APARTMENTTHREADED, STREAM_SEEK_SET,
    };
    use windows::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows::Win32::System::RemoteDesktop::{
        WTSRegisterSessionNotification, NOTIFY_FOR_THIS_SESSION,
    };
    use windows::Win32::UI::Shell::{DesktopWallpaper, IDesktopWallpaper};
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DefWindowProcW, DispatchMessageW, GetMessageW, GetWindowLongPtrW,
        RegisterClassW, RegisterWindowMessageW, SetLayeredWindowAttributes, SetWindowLongPtrW,
        GWL_EXSTYLE, GWLP_USERDATA, LWA_ALPHA, MSG, WINDOW_EX_STYLE, WM_DISPLAYCHANGE,
        WM_DPICHANGED, WM_WTSSESSION_CHANGE, WNDCLASSW, WS_EX_LAYERED, WS_EX_NOACTIVATE,
        WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT, WS_OVERLAPPED, WTS_SESSION_LOCK, WTS_SESSION_UNLOCK,
    };

    pub struct WindowsDesktopHost;

    impl DesktopHost for WindowsDesktopHost {
        fn set_wallpaper(&self, monitor: &MonitorInfo, image_path: &Path) -> Result<(), String> {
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

                let desktop: IDesktopWallpaper =
                    CoCreateInstance(&DesktopWallpaper, None, CLSCTX_ALL)
                        .map_err(|e| format!("CoCreateInstance(IDesktopWallpaper) failed: {e}"))?;

                let count = desktop
                    .GetMonitorDevicePathCount()
                    .map_err(|e| format!("GetMonitorDevicePathCount failed: {e}"))?;

                let mut paths: Vec<PWSTR> = Vec::with_capacity(count as usize);
                let mut rects: Vec<(i32, i32, i32, i32)> = Vec::with_capacity(count as usize);
                for i in 0..count {
                    if let Ok(path_ptr) = desktop.GetMonitorDevicePathAt(i) {
                        let rect: RECT = desktop
                            .GetMonitorRECT(PCWSTR(path_ptr.0))
                            .unwrap_or_default();
                        paths.push(path_ptr);
                        rects.push((rect.left, rect.top, rect.right, rect.bottom));
                    }
                }

                let res = match select_monitor_device_index(&rects, monitor) {
                    Some(idx) => {
                        let wide: Vec<u16> = OsStr::new(image_path)
                            .encode_wide()
                            .chain(std::iter::once(0))
                            .collect();
                        desktop
                            .SetWallpaper(PCWSTR(paths[idx].0), PCWSTR(wide.as_ptr()))
                            .map_err(|e| format!("SetWallpaper failed: {e}"))
                    }
                    None => Err(format!(
                        "No matching Windows monitor found for index {}",
                        monitor.index
                    )),
                };

                for p in paths {
                    CoTaskMemFree(Some(p.0 as *const _));
                }
                res
            }
        }
    }

    pub fn make_window_invisible_layered(webview: &tauri::WebviewWindow) {
        if let Ok(hwnd) = webview.hwnd() {
            unsafe {
                let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
                let new_ex = ex
                    | WS_EX_LAYERED.0
                    | WS_EX_TRANSPARENT.0
                    | WS_EX_NOACTIVATE.0
                    | WS_EX_TOOLWINDOW.0;
                SetWindowLongPtrW(hwnd, GWL_EXSTYLE, new_ex as isize);
                let _ = SetLayeredWindowAttributes(hwnd, COLORREF(0), 0, LWA_ALPHA);
                let cloak: i32 = 1;
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    DWMWA_CLOAK,
                    &cloak as *const i32 as *const std::ffi::c_void,
                    std::mem::size_of::<i32>() as u32,
                );
            }
        }
    }

    pub fn capture_webview_to_png(
        webview: &tauri::WebviewWindow,
        output_path: PathBuf,
    ) -> Result<(), String> {
        let (tx, rx) = mpsc::channel::<Result<(), String>>();
        webview
            .with_webview(move |platform_webview| unsafe {
                let result: Result<(), String> = (|| {
                    let core = platform_webview
                        .controller()
                        .CoreWebView2()
                        .map_err(|e| format!("CoreWebView2 failed: {e}"))?;
                    let stream: IStream = CreateStreamOnHGlobal(HGLOBAL::default(), true)
                        .map_err(|e| format!("CreateStreamOnHGlobal failed: {e}"))?;
                    let stream_clone = stream.clone();
                    let tx_done = tx.clone();

                    let handler = CapturePreviewCompletedHandler::create(Box::new(move |err| {
                        let outcome = (|| -> Result<(), String> {
                            if let Err(e) = err {
                                return Err(format!("CapturePreview callback error: {e}"));
                            }
                            stream_clone
                                .Seek(0, STREAM_SEEK_SET, None)
                                .map_err(|e| format!("IStream::Seek failed: {e}"))?;
                            if let Some(parent) = output_path.parent() {
                                let _ = std::fs::create_dir_all(parent);
                            }
                            let file = std::fs::File::create(&output_path)
                                .map_err(|e| format!("Failed creating {}: {e}", output_path.display()))?;
                            let mut writer = std::io::BufWriter::new(file);
                            let mut chunk = [0u8; 65_536];
                            loop {
                                let mut read = 0u32;
                                stream_clone
                                    .Read(
                                        chunk.as_mut_ptr() as *mut _,
                                        chunk.len() as u32,
                                        Some(&mut read),
                                    )
                                    .ok()
                                    .map_err(|e| format!("IStream::Read failed: {e}"))?;
                                if read == 0 {
                                    break;
                                }
                                std::io::Write::write_all(&mut writer, &chunk[..read as usize])
                                    .map_err(|e| format!("Failed writing {}: {e}", output_path.display()))?;
                            }
                            std::io::Write::flush(&mut writer)
                                .map_err(|e| format!("Failed flushing {}: {e}", output_path.display()))?;
                            Ok(())
                        })();
                        let _ = tx_done.send(outcome);
                        Ok(())
                    }));

                    core.CapturePreview(
                        COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_PNG,
                        &stream,
                        &handler,
                    )
                    .map_err(|e| format!("CapturePreview call failed: {e}"))?;
                    Ok(())
                })();

                if let Err(e) = result {
                    let _ = tx.send(Err(e));
                }
            })
            .map_err(|e| format!("with_webview failed: {e}"))?;

        rx.recv_timeout(Duration::from_secs(10))
            .map_err(|_| "Timed out waiting for WebView2 CapturePreview".to_string())?
    }

    struct ListenerState {
        app: AppHandle,
        taskbar_created_msg: u32,
    }

    unsafe extern "system" fn wnd_proc(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        let ptr = GetWindowLongPtrW(hwnd, GWLP_USERDATA) as *const ListenerState;
        if !ptr.is_null() {
            let state = &*ptr;
            if msg == WM_DISPLAYCHANGE || msg == WM_DPICHANGED || msg == state.taskbar_created_msg
            {
                log::info!("OS desktop event (msg={msg}) — refreshing wallpapers");
                let _ = super::refresh_all(&state.app);
            } else if msg == WM_WTSSESSION_CHANGE {
                let app_state = state.app.state::<AppState>();
                match wparam.0 as u32 {
                    WTS_SESSION_LOCK => {
                        app_state.session_locked.store(true, Ordering::SeqCst);
                        log::info!("Workstation locked");
                    }
                    WTS_SESSION_UNLOCK => {
                        app_state.session_locked.store(false, Ordering::SeqCst);
                        log::info!("Workstation unlocked — refreshing wallpapers");
                        let _ = super::refresh_all(&state.app);
                    }
                    _ => {}
                }
            }
        }
        DefWindowProcW(hwnd, msg, wparam, lparam)
    }

    pub fn start_event_listener(app: AppHandle) {
        std::thread::Builder::new()
            .name("win-desktop-events".into())
            .spawn(move || unsafe {
                let hinstance = GetModuleHandleW(None).unwrap_or_default();
                let class_name = w!("LiveWallpaperEventWindow");
                let wc = WNDCLASSW {
                    lpfnWndProc: Some(wnd_proc),
                    hInstance: hinstance.into(),
                    lpszClassName: class_name,
                    ..Default::default()
                };
                RegisterClassW(&wc);

                let hwnd = match CreateWindowExW(
                    WINDOW_EX_STYLE(0),
                    class_name,
                    w!("LiveWallpaperEventWindow"),
                    WS_OVERLAPPED,
                    0,
                    0,
                    0,
                    0,
                    None,
                    None,
                    Some(hinstance.into()),
                    None,
                ) {
                    Ok(h) => h,
                    Err(e) => {
                        log::warn!("Failed to create Windows event listener window: {e}");
                        return;
                    }
                };

                let taskbar_created_msg = RegisterWindowMessageW(w!("TaskbarCreated"));
                let state = Box::new(ListenerState {
                    app,
                    taskbar_created_msg,
                });
                SetWindowLongPtrW(hwnd, GWLP_USERDATA, Box::into_raw(state) as isize);
                let _ = WTSRegisterSessionNotification(hwnd, NOTIFY_FOR_THIS_SESSION);

                let mut msg = MSG::default();
                while GetMessageW(&mut msg, None, 0, 0).as_bool() {
                    DispatchMessageW(&msg);
                }
            })
            .ok();
    }
}

#[cfg(target_os = "macos")]
mod macos {
    use super::*;
    use std::process::Command;

    pub struct MacosDesktopHost;

    impl DesktopHost for MacosDesktopHost {
        fn set_wallpaper(&self, monitor: &MonitorInfo, image_path: &Path) -> Result<(), String> {
            // shortcut: AppleScript targets 1-based desktop index; may diverge from CoreGraphics display order on complex setups.
            let escaped = image_path.to_string_lossy().replace('\\', "\\\\").replace('"', "\\\"");
            let desktop_index = monitor.index + 1;
            let script = format!(
                "tell application \"System Events\" to set picture of desktop {desktop_index} to \"{escaped}\""
            );
            let output = Command::new("osascript")
                .args(["-e", &script])
                .output()
                .map_err(|e| format!("Failed to run osascript: {e}"))?;

            if output.status.success() {
                Ok(())
            } else {
                Err(format!(
                    "osascript wallpaper error: {}",
                    String::from_utf8_lossy(&output.stderr).trim()
                ))
            }
        }
    }

    pub fn capture_webview_to_png(
        webview: &tauri::WebviewWindow,
        output_path: PathBuf,
    ) -> Result<(), String> {
        use block2::RcBlock;
        use objc2_app_kit::{NSBitmapImageFileType, NSBitmapImageRep, NSImage};
        use objc2_foundation::{NSDictionary, NSError};
        use objc2_web_kit::WKWebView;

        let (tx, rx) = mpsc::channel::<Result<(), String>>();
        webview
            .with_webview(move |platform_webview| unsafe {
                let wk: &WKWebView = &*platform_webview.inner().cast();
                let tx_done = tx.clone();
                let block = RcBlock::new(move |img: *mut NSImage, err: *mut NSError| {
                    let outcome = (|| -> Result<(), String> {
                        if !err.is_null() {
                            return Err(format!(
                                "WKWebView snapshot failed: {:?}",
                                (*err).localizedDescription()
                            ));
                        }
                        if img.is_null() {
                            return Err("WKWebView snapshot returned null image".to_string());
                        }
                        let tiff = (*img)
                            .TIFFRepresentation()
                            .ok_or_else(|| "Failed to get TIFFRepresentation".to_string())?;
                        let rep = NSBitmapImageRep::imageRepWithData(&tiff)
                            .ok_or_else(|| "Failed to create NSBitmapImageRep".to_string())?;
                        let empty_props = NSDictionary::new();
                        let png = rep
                            .representationUsingType_properties(
                                NSBitmapImageFileType::PNG,
                                &empty_props,
                            )
                            .ok_or_else(|| "Failed to encode PNG from NSBitmapImageRep".to_string())?;
                        if let Some(parent) = output_path.parent() {
                            let _ = std::fs::create_dir_all(parent);
                        }
                        std::fs::write(&output_path, png.to_vec())
                            .map_err(|e| format!("Failed writing {}: {e}", output_path.display()))
                    })();
                    let _ = tx_done.send(outcome);
                });
                wk.takeSnapshotWithConfiguration_completionHandler(None, &block);
            })
            .map_err(|e| format!("with_webview failed: {e}"))?;

        rx.recv_timeout(Duration::from_secs(10))
            .map_err(|_| "Timed out waiting for WKWebView snapshot".to_string())?
    }
}

#[cfg(target_os = "linux")]
mod linux {
    use super::*;
    use std::process::Command;

    pub fn capture_webview_to_png(
        webview: &tauri::WebviewWindow,
        output_path: PathBuf,
    ) -> Result<(), String> {
        use webkit2gtk::WebViewExt;

        let (tx, rx) = mpsc::channel::<Result<(), String>>();
        webview
            .with_webview(move |platform_webview| {
                let tx_done = tx.clone();
                platform_webview.inner().snapshot(
                    webkit2gtk::SnapshotRegion::Visible,
                    webkit2gtk::SnapshotOptions::NONE,
                    gio::Cancellable::NONE,
                    move |res| {
                        let outcome = (|| -> Result<(), String> {
                            let surface =
                                res.map_err(|e| format!("WebKitGTK snapshot failed: {e}"))?;
                            if let Some(parent) = output_path.parent() {
                                let _ = std::fs::create_dir_all(parent);
                            }
                            let mut file = std::fs::File::create(&output_path).map_err(|e| {
                                format!("Failed creating {}: {e}", output_path.display())
                            })?;
                            surface
                                .write_to_png(&mut file)
                                .map_err(|e| format!("Failed writing PNG: {e}"))
                        })();
                        let _ = tx_done.send(outcome);
                    },
                );
            })
            .map_err(|e| format!("with_webview failed: {e}"))?;

        rx.recv_timeout(Duration::from_secs(10))
            .map_err(|_| "Timed out waiting for WebKitGTK snapshot".to_string())?
    }

    pub struct LinuxDesktopHost;

    impl DesktopHost for LinuxDesktopHost {
        fn set_wallpaper(&self, monitor: &MonitorInfo, image_path: &Path) -> Result<(), String> {
            let desktop = std::env::var("XDG_CURRENT_DESKTOP").unwrap_or_default();
            let is_wayland = std::env::var("WAYLAND_DISPLAY").is_ok()
                || std::env::var("XDG_SESSION_TYPE").as_deref() == Ok("wayland");
            let path_str = image_path.to_string_lossy().to_string();

            if let Some((program, args)) =
                select_linux_wallpaper_command(&desktop, is_wayland, &monitor.name, &path_str)
            {
                let status = Command::new(program)
                    .args(&args)
                    .status()
                    .map_err(|e| format!("Failed to launch {program}: {e}"))?;
                if status.success() {
                    return Ok(());
                }
                return Err(format!("{program} exited with status {status}"));
            }

            Err(format!(
                "Unsupported Linux desktop environment ({desktop:?}); install swww, swaybg, or use GNOME/KDE"
            ))
        }
    }
}

#[cfg(any(target_os = "linux", test))]
fn select_linux_wallpaper_command(
    xdg_current_desktop: &str,
    is_wayland: bool,
    monitor_name: &str,
    image_path: &str,
) -> Option<(&'static str, Vec<String>)> {
    let de = xdg_current_desktop.to_ascii_lowercase();
    if de.contains("gnome") || de.contains("cinnamon") || de.contains("unity") {
        let uri = format!("file://{image_path}");
        return Some((
            "gsettings",
            vec![
                "set".into(),
                "org.gnome.desktop.background".into(),
                "picture-uri".into(),
                uri,
            ],
        ));
    }
    if de.contains("kde") || de.contains("plasma") {
        let script = format!(
            "for (const d of desktops()) {{ d.wallpaperPlugin = 'org.kde.image'; d.currentConfigGroup = ['Wallpaper', 'org.kde.image', 'General']; d.writeConfig('Image', 'file://{image_path}'); }}"
        );
        return Some((
            "qdbus",
            vec![
                "org.kde.plasmashell".into(),
                "/PlasmaShell".into(),
                "org.kde.PlasmaShell.evaluateScript".into(),
                script,
            ],
        ));
    }
    if is_wayland {
        if monitor_name.is_empty() {
            return Some((
                "swaybg",
                vec!["-i".into(), image_path.into(), "-m".into(), "fill".into()],
            ));
        }
        return Some((
            "swww",
            vec![
                "img".into(),
                image_path.into(),
                "--outputs".into(),
                monitor_name.into(),
            ],
        ));
    }
    None
}

pub fn default_desktop_host() -> Box<dyn DesktopHost> {
    #[cfg(target_os = "windows")]
    {
        Box::new(win::WindowsDesktopHost)
    }
    #[cfg(target_os = "macos")]
    {
        Box::new(macos::MacosDesktopHost)
    }
    #[cfg(target_os = "linux")]
    {
        Box::new(linux::LinuxDesktopHost)
    }
}

pub fn start_os_event_listener(app: AppHandle) {
    #[cfg(target_os = "windows")]
    win::start_event_listener(app);
    #[cfg(not(target_os = "windows"))]
    let _ = app;
}

/// Enumerate connected monitors via Tauri's native display API.
pub fn enumerate_monitors(app: &AppHandle) -> Vec<MonitorInfo> {
    let primary_name = app
        .primary_monitor()
        .ok()
        .flatten()
        .and_then(|m| m.name().cloned());

    let Ok(monitors) = app.available_monitors() else {
        return Vec::new();
    };

    monitors
        .into_iter()
        .enumerate()
        .map(|(index, m)| {
            let name = m
                .name()
                .cloned()
                .unwrap_or_else(|| format!("Display {}", index + 1));
            let size = m.size();
            let pos = m.position();
            let is_primary =
                primary_name.as_ref() == Some(&name) || (primary_name.is_none() && index == 0);
            MonitorInfo {
                index,
                name,
                width: size.width,
                height: size.height,
                x: pos.x,
                y: pos.y,
                scale_factor: m.scale_factor(),
                is_primary,
            }
        })
        .collect()
}

/// Trigger a wallpaper refresh cycle across configured monitors on a background thread.
pub fn refresh_all(app: &AppHandle) -> Result<(), String> {
    refresh_all_with_force(app, false)
}

/// Trigger a wallpaper refresh cycle, optionally forcing fresh provider fetches.
pub fn refresh_all_with_force(app: &AppHandle, force_providers: bool) -> Result<(), String> {
    if crate::power::get_runtime_state(app).effective_paused {
        log::info!("Skipping wallpaper refresh while paused");
        return Ok(());
    }
    if REFRESH_IN_FLIGHT.swap(true, Ordering::SeqCst) {
        if force_providers {
            REFRESH_PENDING_FORCE.store(true, Ordering::SeqCst);
        }
        REFRESH_PENDING.store(true, Ordering::SeqCst);
        log::info!("Wallpaper refresh already in flight; queued follow-up pass");
        return Ok(());
    }

    let app_handle = app.clone();
    std::thread::Builder::new()
        .name("wallpaper-refresh".into())
        .spawn(move || {
            struct InFlightGuard;
            impl Drop for InFlightGuard {
                fn drop(&mut self) {
                    REFRESH_IN_FLIGHT.store(false, Ordering::SeqCst);
                }
            }
            let _guard = InFlightGuard;

            let mut force = force_providers;
            loop {
                if let Err(err) = run_refresh_pass(&app_handle, force) {
                    log::error!("Wallpaper refresh failed: {err}");
                }
                if !REFRESH_PENDING.swap(false, Ordering::SeqCst) {
                    break;
                }
                force = REFRESH_PENDING_FORCE.swap(false, Ordering::SeqCst);
                if crate::power::get_runtime_state(&app_handle).effective_paused {
                    break;
                }
            }
        })
        .map_err(|e| format!("Failed to spawn refresh thread: {e}"))?;

    Ok(())
}

/// Returns true when every pixel is blank white/near-white (unpainted WebView2 / bg-neutral-50)
/// or fully transparent.
fn is_blank_white_rgba(rgba: &[u8]) -> bool {
    if rgba.is_empty() {
        return true;
    }
    rgba.as_chunks::<4>()
        .0
        .iter()
        .all(|px| px[3] == 0 || (px[0] >= 248 && px[1] >= 248 && px[2] >= 248))
}

fn is_blank_white_png(path: &Path) -> Result<bool, String> {
    let img = tauri::image::Image::from_path(path)
        .map_err(|e| format!("Failed to decode captured PNG {}: {e}", path.display()))?;
    Ok(is_blank_white_rgba(img.rgba()))
}

fn prefetch_assigned_providers(
    app: &AppHandle,
    config: &crate::config::AppConfig,
    force_providers: bool,
) {
    let uses_weather = config
        .monitors
        .iter()
        .any(|m| m.widgets.contains(&crate::config::WallpaperProvider::Weather));
    let uses_currency = config
        .monitors
        .iter()
        .any(|m| m.widgets.contains(&crate::config::WallpaperProvider::Currency));

    if !uses_weather && !uses_currency {
        return;
    }

    let state = app.state::<AppState>();
    tauri::async_runtime::block_on(async {
        let weather_fut = async {
            if uses_weather {
                if let Err(err) = crate::providers::fetch_weather(
                    app,
                    config,
                    &state.providers,
                    force_providers,
                    false,
                )
                .await
                {
                    log::warn!("Weather prefetch failed before render: {err}");
                }
            }
        };
        let currency_fut = async {
            if uses_currency {
                if let Err(err) = crate::providers::fetch_currency(
                    app,
                    config,
                    &state.providers,
                    force_providers,
                    false,
                )
                .await
                {
                    log::warn!("Currency prefetch failed before render: {err}");
                }
            }
        };
        tokio::join!(weather_fut, currency_fut);
    });

    // Wake ticker so it schedules the exact next expiration when cache is now fresh.
    if crate::providers::next_expiration_delay(app, config).is_some_and(|d| !d.is_zero()) {
        state.ticker_wake.1.notify_all();
    }
}

fn cleanup_old_renders(renders_dir: &Path, monitor_index: usize, keep_path: &Path) {
    let prefix = format!("monitor-{monitor_index}-");
    let Ok(entries) = std::fs::read_dir(renders_dir) else {
        return;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if p != keep_path
            && p.file_name()
                .and_then(|n| n.to_str())
                .is_some_and(|n| n.starts_with(&prefix) && n.ends_with(".png"))
        {
            let _ = std::fs::remove_file(p);
        }
    }
}

fn run_refresh_pass(app: &AppHandle, force_providers: bool) -> Result<(), String> {
    let monitors = enumerate_monitors(app);
    let config = app
        .state::<AppState>()
        .config
        .lock()
        .map(|c| c.clone())
        .unwrap_or_default();

    if config.monitors.is_empty() {
        return Ok(());
    }

    // Fetch all required API data before opening the render window so widgets never capture mid-sync.
    prefetch_assigned_providers(app, &config, force_providers);

    let host = default_desktop_host();
    let renders_dir = crate::get_app_data_dir(app).join("renders");
    let _ = std::fs::create_dir_all(&renders_dir);

    struct RenderWindowGuard<'a>(&'a AppHandle);
    impl Drop for RenderWindowGuard<'_> {
        fn drop(&mut self) {
            if let Some(w) = self.0.get_webview_window("render") {
                let _ = w.destroy();
            }
        }
    }
    let _render_guard = RenderWindowGuard(app);

    for assignment in &config.monitors {
        let Some(monitor) = monitors
            .iter()
            .find(|m| m.index == assignment.monitor_index)
        else {
            log::warn!(
                "Configured monitor index {} not currently connected",
                assignment.monitor_index
            );
            continue;
        };

        let bg_path = if !assignment.background_image_path.is_empty() {
            &assignment.background_image_path
        } else {
            &config.weather.background_image_path
        };
        let expects_content = !assignment.widgets.is_empty() || !bg_path.is_empty();

        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0);
        let output_path = renders_dir.join(format!("monitor-{}-{stamp}.png", monitor.index));
        if let Err(err) = capture_monitor_render(app, monitor, &output_path, expects_content) {
            log::warn!("Skipping wallpaper update for monitor {}: {err}", monitor.index);
            let _ = std::fs::remove_file(&output_path);
            if let Some(w) = app.get_webview_window("render") {
                let _ = w.destroy();
            }
            continue;
        }
        if let Err(err) = host.set_wallpaper(monitor, &output_path) {
            log::error!("Failed to apply wallpaper for monitor {}: {err}", monitor.index);
            let _ = std::fs::remove_file(&output_path);
            continue;
        }
        // Remove previous renders for this monitor so Windows doesn't cache by identical path.
        cleanup_old_renders(&renders_dir, monitor.index, &output_path);
        log::info!(
            "Applied wallpaper for monitor {} ({})",
            monitor.index,
            output_path.display()
        );
    }

    Ok(())
}

fn capture_webview_snapshot(webview: &tauri::WebviewWindow, output_path: &Path) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        win::capture_webview_to_png(webview, output_path.to_path_buf())
    }
    #[cfg(target_os = "macos")]
    {
        macos::capture_webview_to_png(webview, output_path.to_path_buf())
    }
    #[cfg(target_os = "linux")]
    {
        linux::capture_webview_to_png(webview, output_path.to_path_buf())
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    {
        let _ = (webview, output_path);
        Err("Offscreen capture not implemented on this OS".to_string())
    }
}

fn capture_monitor_render(
    app: &AppHandle,
    monitor: &MonitorInfo,
    output_path: &Path,
    expects_content: bool,
) -> Result<(), String> {
    let (ready_tx, ready_rx) = mpsc::channel::<()>();
    if let Ok(mut waiters) = app.state::<AppState>().render_waiters.lock() {
        waiters.insert(monitor.index, ready_tx);
    }
    struct WaiterGuard<'a>(&'a AppHandle, usize);
    impl Drop for WaiterGuard<'_> {
        fn drop(&mut self) {
            if let Ok(mut waiters) = self.0.state::<AppState>().render_waiters.lock() {
                waiters.remove(&self.1);
            }
        }
    }
    let _waiter_guard = WaiterGuard(app, monitor.index);

    let scale = if monitor.scale_factor > 0.0 {
        monitor.scale_factor
    } else {
        1.0
    };
    let logical_w = (monitor.width as f64 / scale).max(320.0);
    let logical_h = (monitor.height as f64 / scale).max(240.0);

    // Providers were prefetched in Rust before rendering; read cache directly in the WebView.
    let query = format!("?mode=render&monitor={}&cached=1", monitor.index);
    let webview = if let Some(existing) = app.get_webview_window("render") {
        let _ = existing.set_position(tauri::PhysicalPosition::new(monitor.x, monitor.y));
        let _ = existing.set_size(tauri::PhysicalSize::new(
            monitor.width.max(320),
            monitor.height.max(240),
        ));
        existing
            .eval(format!("window.location.replace('{query}')"))
            .map_err(|e| format!("Failed to navigate render window: {e}"))?;
        existing
    } else {
        let url = WebviewUrl::App(format!("index.html{query}").into());
        // Create hidden, apply 0-alpha layered style on Windows, then show so WebView2 composites without flicker.
        let win = WebviewWindowBuilder::new(app, "render", url)
            .visible(false)
            .decorations(false)
            .skip_taskbar(true)
            .focused(false)
            .inner_size(logical_w, logical_h)
            .position(monitor.x as f64 / scale, monitor.y as f64 / scale)
            .build()
            .map_err(|e| format!("Failed to create offscreen render window: {e}"))?;
        #[cfg(target_os = "windows")]
        {
            win::make_window_invisible_layered(&win);
            let _ = win.show();
        }
        win
    };

    if ready_rx.recv_timeout(Duration::from_secs(15)).is_err() {
        return Err(format!(
            "Render window for monitor {} timed out waiting for ready signal",
            monitor.index
        ));
    }

    const MAX_CAPTURE_ATTEMPTS: usize = 3;
    for attempt in 1..=MAX_CAPTURE_ATTEMPTS {
        let delay_ms = if attempt == 1 { 150 } else { 350 };
        std::thread::sleep(Duration::from_millis(delay_ms));
        capture_webview_snapshot(&webview, output_path)?;
        if !expects_content || !is_blank_white_png(output_path)? {
            return Ok(());
        }
        log::warn!(
            "Captured blank white frame for monitor {} (attempt {attempt}/{MAX_CAPTURE_ATTEMPTS})",
            monitor.index
        );
    }

    Err(format!(
        "Captured blank white frame for monitor {} after {MAX_CAPTURE_ATTEMPTS} attempts",
        monitor.index
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_monitor(index: usize, x: i32, y: i32, width: u32, height: u32) -> MonitorInfo {
        MonitorInfo {
            index,
            name: format!("Display {index}"),
            width,
            height,
            x,
            y,
            scale_factor: 1.0,
            is_primary: index == 0,
        }
    }

    #[test]
    fn matches_monitor_by_exact_bounds_before_index_fallback() {
        let rects = vec![(1920, 0, 3840, 1080), (0, 0, 1920, 1080)];
        let primary = sample_monitor(0, 0, 0, 1920, 1080);
        assert_eq!(select_monitor_device_index(&rects, &primary), Some(1));

        let unaligned = sample_monitor(0, 100, 100, 1280, 720);
        assert_eq!(select_monitor_device_index(&rects, &unaligned), Some(0));

        let out_of_range = sample_monitor(5, 100, 100, 1280, 720);
        assert_eq!(select_monitor_device_index(&rects, &out_of_range), None);
    }

    #[test]
    fn selects_linux_wallpaper_commands_by_desktop_environment() {
        let gnome = select_linux_wallpaper_command("ubuntu:GNOME", true, "DP-1", "/tmp/w.png");
        assert_eq!(gnome.as_ref().map(|(p, _)| *p), Some("gsettings"));

        let kde = select_linux_wallpaper_command("KDE", false, "HDMI-1", "/tmp/w.png");
        assert_eq!(kde.as_ref().map(|(p, _)| *p), Some("qdbus"));

        let wayland_named =
            select_linux_wallpaper_command("Hyprland", true, "DP-2", "/tmp/w.png");
        assert_eq!(wayland_named.as_ref().map(|(p, _)| *p), Some("swww"));

        let wayland_unnamed = select_linux_wallpaper_command("sway", true, "", "/tmp/w.png");
        assert_eq!(wayland_unnamed.as_ref().map(|(p, _)| *p), Some("swaybg"));
    }

    #[test]
    fn cleans_up_previous_renders_only_for_target_monitor() {
        let dir = std::env::temp_dir().join(format!("live-render-clean-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();

        let old0 = dir.join("monitor-0-100.png");
        let keep0 = dir.join("monitor-0-200.png");
        let other1 = dir.join("monitor-1-100.png");
        std::fs::write(&old0, "a").unwrap();
        std::fs::write(&keep0, "b").unwrap();
        std::fs::write(&other1, "c").unwrap();

        cleanup_old_renders(&dir, 0, &keep0);

        assert!(!old0.exists());
        assert!(keep0.exists());
        assert!(other1.exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn detects_blank_white_and_transparent_frames() {
        assert!(is_blank_white_rgba(&[]));
        assert!(is_blank_white_rgba(&[255, 255, 255, 255, 250, 250, 250, 255]));
        assert!(is_blank_white_rgba(&[0, 0, 0, 0, 255, 255, 255, 255]));
        assert!(!is_blank_white_rgba(&[255, 255, 255, 255, 15, 23, 42, 255]));
    }
}
