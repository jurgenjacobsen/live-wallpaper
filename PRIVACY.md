# Privacy Policy

**Effective Date:** November 1, 2026  
**Last Updated:** November 1, 2026

Live Wallpaper is designed with a strict **privacy-first, local-first** philosophy. Your desktop configuration, API keys, and display preferences belong solely to you.

---

## 1. Summary of Principles

- **No Remote Telemetry or Tracking:** Live Wallpaper contains **no** remote tracking beacons, **no** Google Analytics, **no** advertising trackers, and **no** background usage analytics.
- **No User Accounts:** You do not need an account, email address, or login to use the software.
- **Local Storage by Default:** All monitor layouts, widget settings, API keys, and diagnostic logs reside locally on your own computer.

---

## 2. What Data Is Stored Locally

All data created or processed by Live Wallpaper is stored locally in your operating system's standard application data directory (e.g., `%APPDATA%/Live Wallpaper/` on Windows):

1. **Configuration (`config.json`):**
   - General preferences: theme (`light` or `dark`), `runOnStartup`, `closeToTray`, `renderMode`, power/fullscreen pause settings, and refresh intervals.
   - Monitor & widget layout: per-monitor providers, widget corner positions, stacking preferences, and icon safe margins.
   - Provider settings: your configured weather city/units, optional OpenWeatherMap API key, aviation ICAO airport codes, custom background image paths, and currency pairs.
2. **Session & Crash Logs (`/logs/`):**
   - Daily rotating logs (`live-wallpaper-YYYY-MM-DD.log`) recording initialization, capture/refresh cycles, and provider fetch errors.
   - Local panic and crash dump files (`crash-YYYY-MM-DD_HH-MM-SS.txt`) to assist troubleshooting if the app unexpectedly terminates.
3. **Client-Side UI Cache (`localStorage`):**
   - UI preferences such as the active theme (`light` or `dark`) are cached in `localStorage` for immediate, flicker-free rendering on launch.

---

## 3. Network Communications

Live Wallpaper only initiates outbound network requests in the following specific, transparent scenarios:

### A. Weather & Aviation Weather Providers (When Enabled)
- **OpenWeatherMap (`api.openweathermap.org`):** When the Weather widget/provider is active and configured with your API key, Live Wallpaper requests current conditions and 5-day forecast data for your configured city.
- **Aviation Weather Center (`aviationweather.gov`):** When METAR or TAF aviation weather feeds are enabled, Live Wallpaper fetches public METAR/TAF bulletins for your configured airport ICAO codes.

### B. Currency Exchange Rates (When Enabled)
- **Frankfurter API (`api.frankfurter.app`):** When the Currency widget is active, Live Wallpaper fetches current and 5-day historical exchange rates for your configured base and target currencies.

### C. Application Updates (Automated / Manual Check)
- Live Wallpaper uses the official Tauri Updater plugin to check GitHub Releases (`github.com/jurgenjacobsen/live-wallpaper/releases/latest/download/latest.json`) for published release manifests and cryptographically signed update binaries. No personally identifiable information or configuration data is transmitted during this check.

---

## 4. Data Ownership & Deletion

- **100% User Ownership:** You have full control over your configuration and logs.
- **Complete Erasure:** You can remove all locally stored settings, API keys, and logs at any time by deleting the `%APPDATA%/Live Wallpaper/` directory (or equivalent platform app data directory) from your computer.

---

## 5. Contact

If you have questions about this privacy policy or how Live Wallpaper handles local data, please open an inquiry on our [GitHub Issues](https://github.com/jurgenjacobsen/live-wallpaper/issues).
