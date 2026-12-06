# Contributing to Live Wallpaper

Thank you for your interest in contributing to Live Wallpaper! This guide covers everything you need to get your local development environment running, understand the architecture, and submit quality pull requests.

---

## Architecture Overview

Live Wallpaper is a cross-platform desktop application that turns multi-monitor backgrounds into customizable live status boards and dynamic scenes, built using:

- **Frontend:** React 19, TypeScript, Tailwind CSS, Lucide icons, and Zustand (`src/`).
- **Desktop Runtime:** [Tauri v2](https://v2.tauri.app/) (native OS WebView with Rust backend).
- **Backend (Rust):** Offscreen WebView snapshot capture and live desktop integration, OS power/fullscreen/lock guards, provider API fetching, versioned JSON configuration, file-based logging, and crash dump capture (`src-tauri/src/`).

For full product and architecture details, see [APP_SPEC.md](APP_SPEC.md) and [DESIGN.md](DESIGN.md).

---

## Prerequisites

Before building Live Wallpaper, ensure your environment has:

1. **Node.js**: `v20.x` or later with **pnpm** (enforced via `packageManager` in `package.json`).
2. **Rust**: Latest stable toolchain (`rustup default stable`).
3. **Platform Build Tools**:
   - **Windows:** Visual Studio C++ Build Tools and WebView2 (pre-installed on Windows 10/11).
   - **macOS:** Xcode Command Line Tools (`xcode-select --install`).
   - **Linux:** `webkit2gtk`, `libgtk-3-dev`, `librsvg2-dev`, and `libayatana-appindicator3-dev` (see Tauri's Linux prerequisites).

---

## Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/jurgenjacobsen/live-wallpaper.git
cd live-wallpaper
```

### 2. Install Frontend Dependencies

```bash
pnpm install
```

### 3. Run Development Server

#### Frontend Only (Rapid UI prototyping in browser)
```bash
pnpm dev
```
> *Note: Native Tauri commands (monitor enumeration, wallpaper capture, system tray, and file logs) are unavailable or mocked when running in a standalone browser.*

#### Full Desktop Application (Tauri + Rust)
```bash
pnpm tauri dev
```
This compiles the Rust backend, starts the Vite dev server, and launches the desktop window with hot module reloading.

---

## Project Structure

```
live-wallpaper/
├── .github/
│   ├── ISSUE_TEMPLATE/         # GitHub issue forms (bug, feature, feedback)
│   ├── PULL_REQUEST_TEMPLATE.md
│   └── workflows/              # GitHub Actions CI/CD workflows
├── docs-dev/                   # V2+ widget and rendering roadmap
├── scripts/                    # Version sync and build helper scripts
├── src/                        # React Frontend
│   ├── components/
│   │   ├── layout/             # Sidebar, TopHeader, UpdateBanner
│   │   ├── pages/              # MonitorWorkspace, ProviderSettings, LogsPanel, RenderViewport
│   │   ├── ui/                 # Reusable Geist-styled UI primitives
│   │   └── widgets/            # WeatherWidget, CurrencyWidget, shared widget utilities
│   ├── hooks/                  # React hooks (e.g., useUpdater)
│   ├── lib/                    # Formatting and utility helpers
│   ├── stores/                 # Zustand state management (appStore.ts)
│   ├── types/                  # TypeScript interfaces and config models
│   ├── App.tsx                 # Root view router and layout shell
│   └── main.tsx                # React DOM entry point
├── src-tauri/                  # Rust Backend (Tauri v2)
│   ├── capabilities/           # Security permission sets (shell, updater, etc.)
│   ├── src/
│   │   ├── commands.rs         # Tauri IPC commands
│   │   ├── config.rs           # Versioned config.json schema, validation, and migration
│   │   ├── lib.rs              # Tauri app setup, tray handlers, logging, and crash dumps
│   │   ├── main.rs             # Application executable bootstrap
│   │   ├── power.rs            # Fullscreen, battery saver, and session lock detection
│   │   ├── providers.rs        # Weather, METAR/TAF, and Currency API clients
│   │   └── wallpaper.rs        # Platform DesktopHost trait & offscreen capture/apply
│   ├── Cargo.toml              # Rust dependencies
│   └── tauri.conf.json         # Tauri configuration and updater endpoints
├── APP_SPEC.md                 # Product specification and architecture document
├── DESIGN.md                   # Geist & Ink design system and token reference
└── package.json
```

---

## Development Guidelines

### Code Quality & Formatting
- **TypeScript & Linting:** Ensure strict types (avoid `any`) and clean formatting before committing:
  ```bash
  pnpm typecheck
  pnpm lint
  pnpm format
  ```
- **Frontend Tests:**
  ```bash
  pnpm test
  ```
- **Rust:** Ensure all Rust code compiles cleanly, passes tests, and has zero Clippy warnings:
  ```bash
  cargo check --manifest-path src-tauri/Cargo.toml --all-targets
  cargo test --manifest-path src-tauri/Cargo.toml --lib
  cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
  ```
- **Version Sync:** `package.json`, `src-tauri/Cargo.toml`, and `src-tauri/tauri.conf.json` must stay synchronized:
  ```bash
  pnpm version:check
  ```
- **Design & UI:** Follow [DESIGN.md](DESIGN.md) (Geist & Ink design system, `tabular-nums` for data/metrics, 1px hairline borders, and both Light and Dark mode support).

### Configuration & Backward Compatibility
- Changes to `config.json` in [`src-tauri/src/config.rs`](src-tauri/src/config.rs) and [`src/types/config.ts`](src/types/config.ts) must preserve backward compatibility with existing user configs and legacy `live-wallpaper-config.json` migrations.

---

## Submitting a Pull Request

1. **Create a Topic Branch**:
   ```bash
   git checkout -b feat/your-feature-name
   # or
   git checkout -b fix/issue-description
   ```

2. **Commit Your Changes**:
   - Write clear, imperative commit messages (`feat: add world clock widget`, `fix: handle monitor disconnect during capture`).

3. **Verify Locally**:
   - Run `pnpm version:check`, `pnpm typecheck`, `pnpm lint`, and `pnpm test`.
   - Run `cargo check --manifest-path src-tauri/Cargo.toml --all-targets`, `cargo test --manifest-path src-tauri/Cargo.toml --lib`, and `cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings`.
   - Run `pnpm tauri dev` to test your changes live in both Light and Dark mode.

4. **Open a Pull Request**:
   - Push your branch to GitHub and open a PR targeting `main`.
   - Complete the provided [pull request template](.github/PULL_REQUEST_TEMPLATE.md) with a description of changes and test steps.
