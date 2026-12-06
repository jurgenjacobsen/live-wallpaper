# Product Specification & Architecture Document: Live Wallpaper

## 1. System Overview
**Live Wallpaper** (the Rust + Tauri v2 successor to V1 `jurgenjacobsen/live-wallpaper`, built on the `apollo-flight` desktop foundation) is a lightweight, cross-platform desktop application that turns multi-monitor backgrounds into live, customizable status boards and dynamic scenes.

Where V1 used a Go HTTP server and external headless Chrome (`chromedp`) to screenshot a React app, **Live Wallpaper** (V2) replaces both with a unified **Rust + Tauri v2** runtime:
- **Zero Chrome Dependency:** Uses the OS native WebView (WebView2 on Windows, WebKit on macOS/Linux) for offscreen capture and settings UI—no external browser binary required.
- **Snapshot-First Rendering:** V1 uses ultra-low-overhead **Capture-and-Apply** (`snapshot` mode: periodic high-DPI PNG snapshots applied natively per monitor). A **Live Desktop Layer** (WebView/shaders/video behind desktop icons) is deferred to V2+.
- **Apollo Suite Foundation:** Follows the `apollo-flight` workspace conventions, Geist & Ink design system (`DESIGN.md`), structured logging/crash reporting, synchronized semver (`scripts/sync-version.mjs`), and automated GitHub Actions CI/CD.

---

## 2. Goals & Improvements Over V1 (`live-wallpaper`)

| Area | V1 (`live-wallpaper`) | Live Wallpaper (Rust / Tauri v2) |
| :--- | :--- | :--- |
| **Runtime** | Go binary + local HTTP server + Edge/Chrome `--app` | Single **Tauri v2** Rust binary + native OS WebView |
| **Capture Engine** | External `chromedp` (required Google Chrome installed) | Built-in offscreen WebView capture (live desktop layer deferred to V2+) |
| **Windows Integration** | Manual COM vtable pointers + PowerShell WPF splash | Official `windows` crate (`IDesktopWallpaper`, Win11 24H2 `Progman`/`WorkerW` support, `WTS` lock detection) |
| **Settings Window** | Browser `--app` mode popup | Native Tauri window with live multi-monitor layout preview & theme toggle |
| **Widget Composition** | Primary `plane` bypassed overlay widgets in `App.tsx` | Full layered composition: any primary provider + stacked/corner overlay widgets |
| **Power & Game Awareness** | Fixed ticker regardless of fullscreen apps or battery | Auto-pause/throttle on fullscreen apps, battery saver, and locked workstation |
| **Cross-Platform** | Windows-only | Windows primary, with abstracted `DesktopHost` trait for macOS & Linux |

---

## 3. Tech Stack & Architecture

### Backend (Rust / Tauri v2 — `src-tauri/`)
- **Core Runtime:** Tauri v2 (`tauri`, `tauri-plugin-shell`, `tauri-plugin-updater`) with system tray (`tray-icon`) and single-instance enforcement.
- **OS & Desktop Integration (`src-tauri/src/wallpaper.rs`):**
  - Abstracted `DesktopHost` trait isolating platform wallpaper APIs:
    - **Windows (`windows` crate):**
      - *Snapshot Mode:* `WebView2` `CapturePreview` + `IDesktopWallpaper` COM interface (`GetMonitorDevicePathCount`, `GetMonitorDevicePathAt`, `GetMonitorRECT`, `SetWallpaper`) for crisp per-monitor assignment.
      - *Resilience:* Listens for `WM_DISPLAYCHANGE`, `WM_DPICHANGED`, `TaskbarCreated` (Explorer restart), and `WTS_SESSION_LOCK`/`UNLOCK`.
    - **macOS:** `WKWebView` `takeSnapshot` + `osascript` (System Events) wallpaper host (`NSWorkspace.shared.setDesktopImageURL` planned).
    - **Linux:** `WebKitGTK` `snapshot` + GNOME (`gsettings`), KDE Plasma (`qdbus`), and Wayland (`swww`/`swaybg`).
    - *Live Layer Mode (planned for V2+):* Windows `Progman`/`WorkerW` (`WS_EX_LAYERED`), macOS desktop-level `NSWindow`, and Linux `wlr-layer-shell`.
- **Configuration & Persistence (`src-tauri/src/config.rs`):**
  - Versioned JSON config stored in `%APPDATA%/Live Wallpaper/config.json` (Windows) or platform `app_data_dir`, with automatic migration from legacy V1/V2 `live-wallpaper-config.json`.
  - Optional embedded SQLite cache (`rusqlite` with `WAL` mode) for offline widget data caching (weather forecasts, currency history) so wallpapers render immediately on cold boot before network responses arrive.
- **Networking & Providers (`reqwest` + `tokio`):**
  - Backend-managed API fetching with rate-limit awareness, exponential backoff, and clean secret handling (API keys never exposed unnecessarily to untrusted scenes).
- **Observability (`src-tauri/src/lib.rs`):**
  - Daily rotating logs in `%APPDATA%/Live Wallpaper/logs/live-wallpaper-YYYY-MM-DD.log`.
  - Global Rust panic hook writing structured `crash-YYYY-MM-DD_HH-MM-SS.txt` diagnostics.

### Frontend (React 19 + TypeScript + Tailwind CSS — `src/`)
- **Framework:** React 19 + TypeScript 5.7 + Vite 6.
- **Styling & Design System:** Tailwind CSS + Geist & Geist Mono fonts following `DESIGN.md` (Light & Dark themes, 1px hairline borders, `tabular-nums` for metrics/weather/currency, crisp `6px`/`8px` radii).
- **State Management:** Zustand (`src/stores/appStore.ts`) with persisted UI preferences and typed Tauri IPC commands (`invoke`).
- **Window Modes (driven by window label or URL query):**
  - `main`: Settings, Monitor Workspace Designer, Widget Configuration, Diagnostics & Logs.
  - `render` (offscreen/live): Renders a specific `monitorIndex` viewport with its assigned background, primary provider, and positioned/stacked overlay widgets.
- **Testing & Quality Gates:** Vitest + React Testing Library (`pnpm test`), TypeScript (`pnpm typecheck`), ESLint (`pnpm lint`), Prettier (`pnpm format`), Cargo (`cargo check`, `cargo test --lib`, `cargo clippy -- -D warnings`), and `pnpm version:check`.

---

## 4. Configuration Schema (`config.json`)

Preserves compatibility with V1/V2 `live-wallpaper-config.json` while adding Rust-era power, rendering, and layout controls:

```json
{
  "configVersion": 3,
  "runOnStartup": true,
  "closeToTray": true,
  "theme": "light",
  "renderMode": "snapshot",
  "pauseOnFullscreen": true,
  "pauseOnBattery": true,
  "pauseOnLock": true,
  "intervals": {
    "weatherMinutes": 10,
    "currencyMinutes": 60,
    "systemMonitorSeconds": 5
  },
  "weather": {
    "apiKey": "",
    "city": "London",
    "units": "metric",
    "corner": "top-right",
    "backgroundImagePath": "",
    "imageFit": "cover",
    "enableMetar": true,
    "enableTaf": true,
    "airports": "EGLL"
  },
  "currency": {
    "baseCurrency": "EUR",
    "targets": ["USD", "GBP", "BRL"]
  },
  "monitors": [
    {
      "monitorIndex": 0,
      "provider": "none",
      "widgets": ["weather", "currency"],
      "widgetPositions": [
        { "widget": "weather", "corner": "top-right" },
        { "widget": "currency", "corner": "bottom-right" }
      ],
      "stackWidgets": true,
      "iconSafeMarginPx": 160
    }
  ]
}
```

### Key Schema Rules
1. **Backward-Compatible Migration:** Loading a `configVersion` 1 or 2 `live-wallpaper-config.json` automatically normalizes legacy flat Plane fields (`planeApiKey`, `workspaceSlug`, `projectId`), `monitorAll` / `monitorIndexes`, and `updateIntervalMinutes` into `configVersion: 3`.
2. **Validation:** Intervals are clamped (`1..=1440` minutes), airport ICAO codes are trimmed/uppercased, duplicate `monitorIndex` entries are rejected/deduplicated, and provider credentials are validated only when that provider is actively assigned to a monitor.
3. **Overlay Precedence Fix:** Unlike V1 (where `plane` bypassed overlay widgets), `widgets` always render over the active `provider` background, respecting `widgetPositions` and `stackWidgets`.

---

## 5. Core Features & Providers

### A. Built-in Providers & Widgets (V1 Parity + Fixes)
1. **Weather & Aviation Weather (`weather`):**
   - Current conditions + 5-day forecast via OpenWeatherMap (`metric` / `imperial`).
   - Optional ICAO **METAR / TAF** aviation weather feed (`https://aviationweather.gov/api/data/metar` & `taf`) with color-coded flight category badges: **VFR** (green), **MVFR** (blue), **IFR** (red), **LIFR** (magenta/pink).
   - Custom background image support with **Cover** and **Contain** (blurred/darkened backdrop) fitting.
2. **Currency Market Widget (`currency`):**
   - Fetches current and 5-day historical exchange rates from Frankfurter API (`https://api.frankfurter.app/`).
   - Renders SVG sparkline charts with dynamic upward (green) / downward (red) trend styling and `tabular-nums` alignment.

### B. Native Desktop & UX Features
4. **Visual Multi-Monitor Workspace Editor & Per-Monitor Preview:**
   - Queries live monitor rects and names from the OS (`IDesktopWallpaper` / Tauri monitors API).
   - Displays a scaled visual layout of connected monitors where users can **select each monitor** they want to customize with a primary provider and overlay widgets (leaving unselected monitors untouched), drag/assign widgets to corners (`top-left`, `top-right`, `bottom-left`, `bottom-right`), and toggle **Stack** vs **Single** corner placement.
   - Provides a **live preview of the wallpaper and widget composition for each monitor**, reflecting the active background, primary provider, and positioned overlay widgets.
5. **System Tray, Startup & Single-Instance Lifecycle:**
   - Tray menu: `Open Settings`, `Refresh Wallpapers`, `Run on Startup` toggle, `Check for Updates`, `Restart`, `Quit`.
   - Users can choose whether the app runs automatically on OS startup (`runOnStartup`) from both the **Settings UI** and the **System Tray** menu, synchronized with the OS auto-start registration via `set_run_on_startup`.
   - Launching a second instance focuses the existing Settings window instead of spawning duplicate daemons.
6. **Power & Fullscreen Guard:**
   - Detects fullscreen games/media players and battery saver state to suspend background captures/animations automatically.
7. **Auto-Update & Crash Diagnostics:**
   - Uses `tauri-plugin-updater` against GitHub Releases (`latest.json`) plus an in-app Log & Crash Report viewer.

### C. Planned V2+ Extensions
- **Clock & World Timezones Widget:** Minimalist clock with secondary UTC / configured timezones.
- **System Monitor Widget:** CPU, RAM, disk, and network throughput gauges (via `sysinfo` crate).
- **Media / Now Playing Widget:** Track metadata, progress, and album art via Windows SMTC / Linux MPRIS / macOS MediaRemote.
- **Sticky Notes & RSS Ticker Widgets:** Local SQLite-persisted quick notes and configurable RSS feeds.
- **Live WebView Desktop Layer:** Persistent WebView behind desktop icons (Windows `Progman`/`WorkerW`, macOS `NSWindow`, Linux `wlr-layer-shell`).
- **Live Shader / Video Mode:** `wgpu` WGSL shader scenes (with optional WASAPI audio FFT reactivity) and `libmpv` video backgrounds behind desktop icons.
- **User Built Widgets**: Add support for users to make their own widgets and share them with others.

---

## 6. IPC & Command Surface (Planned)

| Command | Purpose |
| :--- | :--- |
| `get_config` / `save_config` | Load, validate, persist, and apply `config.json` |
| `get_monitors` | Enumerate OS displays (index, name, resolution, DPI scale, bounds) |
| `refresh_wallpapers` | Trigger immediate capture/render pass across assigned monitors |
| `get_provider_status` | Return last fetch timestamps, cache hits, and API errors per provider |
| `fetch_weather` / `fetch_currency` | Backend-cached data retrieval with rate-limit protection |
| `set_paused` / `get_runtime_state` | Pause/resume engine and inspect active power/fullscreen state |
| `get_run_on_startup` / `set_run_on_startup` | Manage OS login auto-start entry |
| `list_log_files` / `get_log_file_content` / `open_logs_folder` | Inspect logs and crash reports from UI |
| `log_client_message` | Forward frontend `ErrorBoundary` / runtime errors to Rust session log |

---

## 7. Build, Test & Release Pipeline
- **Package Manager:** `pnpm` (enforced via `packageManager` and CI).
- **Version Sync:** `package.json`, `src-tauri/Cargo.toml`, and `src-tauri/tauri.conf.json` must always match (`pnpm version:check` / `pnpm version:sync`).
- **CI (`.github/workflows/ci.yml`):** Runs `pnpm version:check`, `pnpm typecheck`, `pnpm test`, `cargo check --all-targets`, `cargo test --lib`, and `cargo clippy --all-targets -- -D warnings`.
- **Release (`.github/workflows/release.yml`):** Tag-triggered (`v*`) builds via `tauri-apps/tauri-action` producing Windows, macOS, and Linux installers with updater signatures.
