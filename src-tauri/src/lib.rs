pub mod commands;
pub mod config;
pub mod power;
pub mod providers;
pub mod wallpaper;

use config::AppConfig;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::AtomicBool;
use std::sync::{mpsc, Condvar, Mutex};
use tauri::menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

pub struct AppState {
    pub config: Mutex<AppConfig>,
    pub paused: AtomicBool,
    pub session_locked: AtomicBool,
    pub render_waiters: Mutex<HashMap<usize, mpsc::Sender<()>>>,
    pub providers: providers::ProviderState,
    pub ticker_wake: (Mutex<()>, Condvar),
}

#[cfg(target_os = "windows")]
fn ensure_single_instance() -> bool {
    use windows::core::w;
    use windows::Win32::Foundation::{GetLastError, ERROR_ALREADY_EXISTS};
    use windows::Win32::System::Threading::CreateMutexW;
    use windows::Win32::UI::WindowsAndMessaging::{
        FindWindowW, SetForegroundWindow, ShowWindow, SW_RESTORE,
    };

    unsafe {
        if CreateMutexW(None, false, w!("Local\\LiveWallpaperSingleInstance")).is_ok()
            && GetLastError() == ERROR_ALREADY_EXISTS
        {
            if let Ok(hwnd) = FindWindowW(None, w!("Live Wallpaper")) {
                let _ = ShowWindow(hwnd, SW_RESTORE);
                let _ = SetForegroundWindow(hwnd);
            }
            return false;
        }
    }
    true
}

#[cfg(unix)]
fn acquire_unix_single_instance() -> Option<std::os::unix::net::UnixListener> {
    use std::io::Write;
    use std::os::unix::net::{UnixListener, UnixStream};

    let sock_path = std::env::temp_dir().join("live-wallpaper.sock");
    if let Ok(mut stream) = UnixStream::connect(&sock_path) {
        let _ = stream.write_all(b"show\n");
        return None;
    }
    let _ = std::fs::remove_file(&sock_path);
    match UnixListener::bind(&sock_path) {
        Ok(listener) => Some(listener),
        Err(e) => {
            log::warn!("Failed to bind single-instance socket: {e}");
            None
        }
    }
}

fn show_or_create_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
        return;
    }

    let builder = match app.config().app.windows.first() {
        Some(cfg) => WebviewWindowBuilder::from_config(app, cfg),
        None => Ok(WebviewWindowBuilder::new(
            app,
            "main",
            WebviewUrl::App("index.html".into()),
        )
        .title("Live Wallpaper")
        .inner_size(1120.0, 760.0)
        .min_inner_size(768.0, 540.0)),
    };

    match builder.and_then(|b| b.build()) {
        Ok(window) => {
            let _ = window.show();
            let _ = window.set_focus();
        }
        Err(e) => log::error!("Failed to recreate main window: {e}"),
    }
}

pub fn get_app_data_dir(app: &AppHandle) -> std::path::PathBuf {
    if let Ok(data_dir) = app.path().data_dir() {
        let dir = data_dir.join("Live Wallpaper");
        let _ = std::fs::create_dir_all(&dir);
        dir
    } else if let Ok(dir) = app.path().app_data_dir() {
        let _ = std::fs::create_dir_all(&dir);
        dir
    } else {
        std::path::PathBuf::from(".")
    }
}

struct DailyFileLogger {
    log_dir: PathBuf,
    write_lock: Mutex<()>,
}

impl DailyFileLogger {
    fn format_line(level: log::Level, args: std::fmt::Arguments<'_>) -> String {
        format!(
            "[{}] [{}] {}",
            chrono::Local::now().format("%Y-%m-%d %H:%M:%S%.3f"),
            level,
            args
        )
    }
}

impl log::Log for DailyFileLogger {
    fn enabled(&self, metadata: &log::Metadata<'_>) -> bool {
        metadata.level() <= log::Level::Warn
            || (metadata.level() == log::Level::Info
                && metadata.target().starts_with("live_wallpaper"))
    }

    fn log(&self, record: &log::Record<'_>) {
        if !self.enabled(record.metadata()) {
            return;
        }
        let line = Self::format_line(record.level(), *record.args());
        #[cfg(debug_assertions)]
        eprintln!("{line}");
        if let Ok(_guard) = self.write_lock.lock() {
            let today = chrono::Local::now().format("%Y-%m-%d").to_string();
            let path = self.log_dir.join(format!("live-wallpaper-{today}.log"));
            if let Ok(mut f) = std::fs::OpenOptions::new()
                .create(true)
                .append(true)
                .open(path)
            {
                use std::io::Write;
                let _ = writeln!(f, "{line}");
            }
        }
    }

    fn flush(&self) {}
}

pub fn get_log_dir(app: &AppHandle) -> std::path::PathBuf {
    let log_dir = get_app_data_dir(app).join("logs");
    let _ = std::fs::create_dir_all(&log_dir);
    log_dir
}

pub fn prune_old_logs(log_dir: &Path, keep: usize) {
    let Ok(entries) = std::fs::read_dir(log_dir) else {
        return;
    };
    let mut logs: Vec<PathBuf> = entries
        .flatten()
        .map(|e| e.path())
        .filter(|p| {
            p.file_name()
                .and_then(|n| n.to_str())
                .is_some_and(|n| n.starts_with("live-wallpaper-") && n.ends_with(".log"))
        })
        .collect();
    logs.sort_by(|a, b| b.file_name().cmp(&a.file_name()));
    for old in logs.into_iter().skip(keep) {
        let _ = std::fs::remove_file(old);
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os = "windows")]
    if !ensure_single_instance() {
        return;
    }
    #[cfg(unix)]
    let unix_instance_listener = match acquire_unix_single_instance() {
        Some(l) => Some(l),
        None => return,
    };

    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let log_dir = get_log_dir(app.handle());
            prune_old_logs(&log_dir, 14);
            if let Err(e) = log::set_boxed_logger(Box::new(DailyFileLogger {
                log_dir: log_dir.clone(),
                write_lock: Mutex::new(()),
            })) {
                eprintln!("Failed to initialize file logger: {e}");
            }
            log::set_max_level(log::LevelFilter::Info);

            #[cfg(unix)]
            if let Some(listener) = unix_instance_listener {
                let app_handle = app.handle().clone();
                std::thread::Builder::new()
                    .name("unix-single-instance".into())
                    .spawn(move || {
                        for stream in listener.incoming().flatten() {
                            drop(stream);
                            if let Some(window) = app_handle.get_webview_window("main") {
                                let _ = window.show();
                                let _ = window.set_focus();
                            } else {
                                show_or_create_main_window(&app_handle);
                            }
                        }
                    })
                    .ok();
            }
            let app_data_dir = get_app_data_dir(app.handle());
            let config_path = app_data_dir.join("config.json");
            let loaded_config = config::load_or_default(&config_path);
            let run_on_startup_initial = loaded_config.run_on_startup;

            app.manage(AppState {
                config: Mutex::new(loaded_config),
                paused: AtomicBool::new(false),
                session_locked: AtomicBool::new(false),
                render_waiters: Mutex::new(HashMap::new()),
                providers: providers::ProviderState::default(),
                ticker_wake: (Mutex::new(()), Condvar::new()),
            });

            wallpaper::start_os_event_listener(app.handle().clone());

            let ticker_app = app.handle().clone();
            std::thread::Builder::new()
                .name("wallpaper-ticker".into())
                .spawn(move || {
                    let state = ticker_app.state::<AppState>();
                    let (lock, cvar) = &state.ticker_wake;
                    let mut guard = match lock.lock() {
                        Ok(g) => g,
                        Err(_) => return,
                    };
                    let mut consecutive_zero_ticks: u32 = 0;
                    loop {
                        let cfg = state
                            .config
                            .lock()
                            .map(|c| c.clone())
                            .unwrap_or_default();
                        match providers::next_expiration_delay(&ticker_app, &cfg) {
                            None => {
                                consecutive_zero_ticks = 0;
                                // No API widgets assigned; sleep until config changes.
                                guard = match cvar.wait(guard) {
                                    Ok(g) => g,
                                    Err(_) => return,
                                };
                            }
                            Some(delay) if !delay.is_zero() => {
                                consecutive_zero_ticks = 0;
                                let (g, _) = match cvar.wait_timeout(guard, delay) {
                                    Ok(res) => res,
                                    Err(_) => return,
                                };
                                guard = g;
                            }
                            Some(_) => {
                                if !power::get_runtime_state(&ticker_app).effective_paused {
                                    log::info!("Provider cache expired — refreshing wallpapers");
                                    let _ = wallpaper::refresh_all(&ticker_app);
                                    // Back off to 5m if cache stayed empty/expired across consecutive ticks.
                                    let wait_secs = if consecutive_zero_ticks == 0 { 10 } else { 300 };
                                    consecutive_zero_ticks = consecutive_zero_ticks.saturating_add(1);
                                    let (g, _) = match cvar
                                        .wait_timeout(guard, std::time::Duration::from_secs(wait_secs))
                                    {
                                        Ok(res) => res,
                                        Err(_) => return,
                                    };
                                    guard = g;
                                } else {
                                    consecutive_zero_ticks = 0;
                                    let (g, _) = match cvar
                                        .wait_timeout(guard, std::time::Duration::from_secs(60))
                                    {
                                        Ok(res) => res,
                                        Err(_) => return,
                                    };
                                    guard = g;
                                }
                            }
                        }
                    }
                })
                .ok();

            let open_item = MenuItem::with_id(app, "open", "Open", true, None::<&str>)?;
            let refresh_item =
                MenuItem::with_id(app, "refresh", "Refresh Wallpapers", true, None::<&str>)?;
            let startup_item = CheckMenuItem::with_id(
                app,
                "startup",
                "Run on Startup",
                true,
                run_on_startup_initial,
                None::<&str>,
            )?;
            let update_item =
                MenuItem::with_id(app, "update", "Check for Updates", true, None::<&str>)?;
            let restart_item = MenuItem::with_id(app, "restart", "Restart", true, None::<&str>)?;
            let sep1 = PredefinedMenuItem::separator(app)?;
            let sep2 = PredefinedMenuItem::separator(app)?;
            let quit_item = MenuItem::with_id(app, "quit", "Shutdown", true, None::<&str>)?;

            let tray_menu = Menu::with_items(
                app,
                &[
                    &open_item,
                    &refresh_item,
                    &sep1,
                    &startup_item,
                    &update_item,
                    &sep2,
                    &restart_item,
                    &quit_item,
                ],
            )?;

            let startup_menu_handle = startup_item.clone();
            let mut tray_builder = TrayIconBuilder::new()
                .menu(&tray_menu)
                .show_menu_on_left_click(false)
                .on_menu_event(move |app, event| match event.id.as_ref() {
                    "open" => {
                        show_or_create_main_window(app);
                    }
                    "refresh" => {
                        log::info!("Tray: Refresh Wallpapers requested");
                        let _ = wallpaper::refresh_all_with_force(app, true);
                    }
                    "startup" => {
                        let state = app.state::<AppState>();
                        let current = state
                            .config
                            .lock()
                            .map(|c| c.run_on_startup)
                            .unwrap_or(false);
                        if let Ok(updated) = commands::apply_run_on_startup(app, &state, !current) {
                            let _ = startup_menu_handle.set_checked(updated);
                        }
                    }
                    "update" => {
                        log::info!("Tray: Check for Updates requested");
                        show_or_create_main_window(app);
                        let _ = app.emit("updater://check-requested", ());
                    }
                    "restart" => {
                        log::info!("Tray: Restarting application");
                        app.restart();
                    }
                    "quit" => {
                        log::info!("Tray: Exiting application");
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        show_or_create_main_window(app);
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            let _ = tray_builder.build(app)?;

            let panic_dir = log_dir;
            let default_hook = std::panic::take_hook();
            std::panic::set_hook(Box::new(move |info| {
                let now = chrono::Local::now();
                let crash_file =
                    panic_dir.join(format!("crash-{}.txt", now.format("%Y-%m-%d_%H-%M-%S")));
                let payload = if let Some(s) = info.payload().downcast_ref::<&str>() {
                    (*s).to_string()
                } else if let Some(s) = info.payload().downcast_ref::<String>() {
                    s.clone()
                } else {
                    "Unknown panic".to_string()
                };
                let location = info
                    .location()
                    .map(|loc| format!("{}:{}:{}", loc.file(), loc.line(), loc.column()))
                    .unwrap_or_else(|| "unknown location".to_string());
                let report = format!(
                    "LIVE WALLPAPER CRASH REPORT\nTimestamp: {}\nReason: {}\nLocation: {}\n",
                    now.to_rfc3339(),
                    payload,
                    location
                );
                let _ = std::fs::write(&crash_file, report);
                default_hook(info);
            }));

            log::info!(
                "Live Wallpaper v{} initialized ({}, {})",
                env!("CARGO_PKG_VERSION"),
                std::env::consts::OS,
                std::env::consts::ARCH
            );

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let tauri::WindowEvent::CloseRequested { .. } = event {
                    let close_to_tray = window
                        .app_handle()
                        .state::<AppState>()
                        .config
                        .lock()
                        .map(|c| c.close_to_tray)
                        .unwrap_or(true);
                    if !close_to_tray {
                        window.app_handle().exit(0);
                    }
                    // When close_to_tray is true, let main destroy itself to free WebView2 RAM.
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_config,
            commands::save_config,
            commands::get_monitors,
            commands::get_paused,
            commands::set_paused,
            commands::refresh_wallpapers,
            commands::notify_render_ready,
            commands::log_client_message,
            commands::get_run_on_startup,
            commands::set_run_on_startup,
            commands::list_log_files,
            commands::get_log_file_content,
            commands::open_logs_folder,
            commands::fetch_weather,
            commands::fetch_currency,
            commands::get_provider_status,
            commands::get_runtime_state,
            commands::pick_background_image,
            commands::set_identify_monitors,
            commands::restart_app,
        ])
        .build(tauri::generate_context!())
        .expect("error while building live wallpaper application")
        .run(|app, event| {
            if let tauri::RunEvent::ExitRequested { api, code, .. } = event {
                if code.is_none() {
                    let close_to_tray = app
                        .state::<AppState>()
                        .config
                        .lock()
                        .map(|c| c.close_to_tray)
                        .unwrap_or(true);
                    if close_to_tray {
                        api.prevent_exit();
                    }
                }
            }
        });
}

#[cfg(test)]
mod tests {
    use super::{prune_old_logs, DailyFileLogger};

    #[test]
    fn formats_log_line_with_level_and_message() {
        let line = DailyFileLogger::format_line(log::Level::Info, format_args!("hello {}", 42));
        assert!(line.contains("] [INFO] hello 42"));
    }

    #[test]
    fn daily_logger_writes_to_todays_log_file() {
        use log::Log;
        let dir = std::env::temp_dir().join(format!("live-log-write-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();

        let logger = DailyFileLogger {
            log_dir: dir.clone(),
            write_lock: std::sync::Mutex::new(()),
        };
        let record = log::Record::builder()
            .args(format_args!("logger works"))
            .level(log::Level::Info)
            .target("live_wallpaper_lib::test")
            .build();
        logger.log(&record);

        let today = chrono::Local::now().format("%Y-%m-%d").to_string();
        let content =
            std::fs::read_to_string(dir.join(format!("live-wallpaper-{today}.log"))).unwrap();
        assert!(content.contains("[INFO] logger works"));
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn prunes_oldest_daily_logs_and_keeps_crash_reports() {
        let dir = std::env::temp_dir().join(format!("live-log-prune-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();

        for day in ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"] {
            std::fs::write(dir.join(format!("live-wallpaper-{day}.log")), "x").unwrap();
        }
        std::fs::write(dir.join("crash-2026-12-01_10-00-00.txt"), "crash").unwrap();

        prune_old_logs(&dir, 2);

        assert!(!dir.join("live-wallpaper-2026-12-01.log").exists());
        assert!(!dir.join("live-wallpaper-2026-12-02.log").exists());
        assert!(dir.join("live-wallpaper-2026-12-03.log").exists());
        assert!(dir.join("live-wallpaper-2026-12-04.log").exists());
        assert!(dir.join("crash-2026-12-01_10-00-00.txt").exists());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
