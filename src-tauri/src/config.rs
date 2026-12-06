use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::Path;

pub const CURRENT_CONFIG_VERSION: u32 = 3;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum WallpaperProvider {
    #[default]
    None,
    Weather,
    Currency,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "kebab-case")]
pub enum WidgetCorner {
    TopLeft,
    TopCenter,
    #[default]
    TopRight,
    BottomLeft,
    BottomCenter,
    BottomRight,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum RenderMode {
    #[default]
    Snapshot,
    Live,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum ImageFit {
    #[default]
    Cover,
    Contain,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
pub enum DateFormat {
    #[default]
    #[serde(rename = "FULL")]
    Full,
    #[serde(rename = "DD-MM-YYYY")]
    DdMmYyyy,
    #[serde(rename = "YYYY-MM-DD")]
    YyyyMmDd,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
pub enum TimeFormat {
    #[default]
    #[serde(rename = "24h")]
    H24,
    #[serde(rename = "12h")]
    H12,
}

// AviationWeather.gov recommends >= 1 min polling; Frankfurter updates daily (16:00 CET) with abuse protection.
pub const MIN_WEATHER_INTERVAL_MINUTES: u32 = 1;
pub const MIN_CURRENCY_INTERVAL_MINUTES: u32 = 60;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WidgetPositionAssignment {
    pub widget: WallpaperProvider,
    pub corner: WidgetCorner,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorAssignment {
    pub monitor_index: usize,
    #[serde(default)]
    pub widgets: Vec<WallpaperProvider>,
    #[serde(default)]
    pub widget_positions: Vec<WidgetPositionAssignment>,
    #[serde(default)]
    pub stack_widgets: bool,
    #[serde(default = "default_icon_safe_margin_px")]
    pub icon_safe_margin_px: u32,
    #[serde(default)]
    pub background_image_path: String,
    #[serde(default)]
    pub image_fit: ImageFit,
}

fn default_icon_safe_margin_px() -> u32 {
    160
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WeatherConfig {
    #[serde(default)]
    pub api_key: String,
    #[serde(default = "default_city")]
    pub city: String,
    #[serde(default = "default_units")]
    pub units: String,
    #[serde(default)]
    pub corner: WidgetCorner,
    #[serde(default)]
    pub background_image_path: String,
    #[serde(default)]
    pub image_fit: ImageFit,
    #[serde(default)]
    pub enable_metar: bool,
    #[serde(default)]
    pub enable_taf: bool,
    #[serde(default)]
    pub airports: String,
}

fn default_city() -> String {
    "London".to_string()
}

fn default_units() -> String {
    "metric".to_string()
}

impl Default for WeatherConfig {
    fn default() -> Self {
        Self {
            api_key: String::new(),
            city: default_city(),
            units: default_units(),
            corner: WidgetCorner::TopRight,
            background_image_path: String::new(),
            image_fit: ImageFit::Cover,
            enable_metar: false,
            enable_taf: false,
            airports: String::new(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CurrencyConfig {
    #[serde(default = "default_base_currency")]
    pub base_currency: String,
    #[serde(default = "default_currency_targets")]
    pub targets: Vec<String>,
}

fn default_base_currency() -> String {
    "USD".to_string()
}

fn default_currency_targets() -> Vec<String> {
    vec!["EUR".to_string(), "GBP".to_string(), "JPY".to_string()]
}

impl Default for CurrencyConfig {
    fn default() -> Self {
        Self {
            base_currency: default_base_currency(),
            targets: default_currency_targets(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct IntervalConfig {
    #[serde(default = "default_interval_minutes")]
    pub weather_minutes: u32,
    #[serde(default = "default_currency_interval_minutes")]
    pub currency_minutes: u32,
    #[serde(default = "default_sysmon_seconds")]
    pub system_monitor_seconds: u32,
}

fn default_interval_minutes() -> u32 {
    30
}

fn default_currency_interval_minutes() -> u32 {
    60
}

fn default_sysmon_seconds() -> u32 {
    5
}

impl Default for IntervalConfig {
    fn default() -> Self {
        Self {
            weather_minutes: default_interval_minutes(),
            currency_minutes: default_currency_interval_minutes(),
            system_monitor_seconds: default_sysmon_seconds(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    #[serde(default = "default_config_version")]
    pub config_version: u32,
    #[serde(default)]
    pub run_on_startup: bool,
    #[serde(default = "default_true")]
    pub close_to_tray: bool,
    #[serde(default = "default_theme")]
    pub theme: String,
    #[serde(default)]
    pub date_format: DateFormat,
    #[serde(default)]
    pub time_format: TimeFormat,
    #[serde(default)]
    pub render_mode: RenderMode,
    #[serde(default = "default_true")]
    pub pause_on_fullscreen: bool,
    #[serde(default = "default_true")]
    pub pause_on_battery: bool,
    #[serde(default = "default_true")]
    pub pause_on_lock: bool,
    #[serde(default)]
    pub intervals: IntervalConfig,
    #[serde(default)]
    pub weather: WeatherConfig,
    #[serde(default)]
    pub currency: CurrencyConfig,
    #[serde(default)]
    pub background_images: Vec<String>,
    #[serde(default = "default_monitors")]
    pub monitors: Vec<MonitorAssignment>,
}

fn default_config_version() -> u32 {
    CURRENT_CONFIG_VERSION
}

fn default_true() -> bool {
    true
}

fn default_theme() -> String {
    "light".to_string()
}

fn default_monitors() -> Vec<MonitorAssignment> {
    vec![MonitorAssignment {
        monitor_index: 0,
        widgets: Vec::new(),
        widget_positions: Vec::new(),
        stack_widgets: true,
        icon_safe_margin_px: default_icon_safe_margin_px(),
        background_image_path: String::new(),
        image_fit: ImageFit::Cover,
    }]
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            config_version: CURRENT_CONFIG_VERSION,
            run_on_startup: false,
            close_to_tray: true,
            theme: default_theme(),
            date_format: DateFormat::default(),
            time_format: TimeFormat::default(),
            render_mode: RenderMode::Snapshot,
            pause_on_fullscreen: true,
            pause_on_battery: true,
            pause_on_lock: true,
            intervals: IntervalConfig::default(),
            weather: WeatherConfig::default(),
            currency: CurrencyConfig::default(),
            background_images: Vec::new(),
            monitors: default_monitors(),
        }
    }
}

impl AppConfig {
    /// Normalize whitespace, airport ICAO lists, currency codes, intervals, and deduplicated monitors.
    pub fn normalized(mut self) -> Self {
        self.config_version = CURRENT_CONFIG_VERSION;
        self.render_mode = RenderMode::Snapshot;

        self.weather.api_key = self.weather.api_key.trim().to_string();
        self.weather.city = self.weather.city.trim().to_string();
        self.weather.background_image_path = self
            .weather
            .background_image_path
            .trim()
            .trim_matches(|c| c == '"' || c == '\'')
            .to_string();
        self.weather.airports = self
            .weather
            .airports
            .split(',')
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_uppercase)
            .collect::<Vec<_>>()
            .join(",");

        let base = self.currency.base_currency.trim().to_uppercase();
        self.currency.base_currency = if base.is_empty() {
            default_base_currency()
        } else {
            base
        };
        if self.currency.targets.is_empty() {
            self.currency.targets = default_currency_targets();
        } else {
            self.currency.targets = self
                .currency
                .targets
                .iter()
                .map(|t| t.trim().to_uppercase())
                .filter(|t| !t.is_empty())
                .collect();
        }

        self.intervals.weather_minutes = self
            .intervals
            .weather_minutes
            .clamp(MIN_WEATHER_INTERVAL_MINUTES, 1440);
        self.intervals.currency_minutes = self
            .intervals
            .currency_minutes
            .clamp(MIN_CURRENCY_INTERVAL_MINUTES, 1440);
        self.intervals.system_monitor_seconds =
            self.intervals.system_monitor_seconds.clamp(1, 3600);

        let clean_path = |p: &str| {
            p.trim()
                .trim_matches(|c| c == '"' || c == '\'')
                .to_string()
        };

        let mut seen = HashSet::new();
        let mut deduped = Vec::new();
        for mut m in self.monitors {
            if seen.insert(m.monitor_index) {
                m.widgets.retain(|w| *w != WallpaperProvider::None);
                m.icon_safe_margin_px = m.icon_safe_margin_px.clamp(0, 480);
                m.background_image_path = clean_path(&m.background_image_path);
                deduped.push(m);
            }
        }
        deduped.sort_by_key(|m| m.monitor_index);
        if deduped.is_empty() {
            deduped = default_monitors();
        }
        self.monitors = deduped;

        let mut img_seen = HashSet::new();
        let mut images = Vec::new();
        for path in self
            .background_images
            .into_iter()
            .chain(self.monitors.iter().map(|m| m.background_image_path.clone()))
            .chain(std::iter::once(self.weather.background_image_path.clone()))
        {
            let cleaned = clean_path(&path);
            if !cleaned.is_empty() && img_seen.insert(cleaned.clone()) {
                images.push(cleaned);
            }
        }
        self.background_images = images;

        self
    }

    /// Validate active provider credentials and monitor assignments.
    pub fn validate(&self) -> Result<(), String> {
        if self.monitors.is_empty() {
            return Err("at least one monitor assignment is required".to_string());
        }

        let uses_weather = self
            .monitors
            .iter()
            .any(|m| m.widgets.contains(&WallpaperProvider::Weather));

        if uses_weather && (self.weather.api_key.is_empty() || self.weather.city.is_empty()) {
            return Err(
                "weather apiKey and city are required when weather is assigned".to_string(),
            );
        }

        Ok(())
    }
}

pub fn load_or_default(path: &Path) -> AppConfig {
    let Ok(raw) = std::fs::read_to_string(path) else {
        return AppConfig::default();
    };

    serde_json::from_str::<AppConfig>(&raw)
        .map(AppConfig::normalized)
        .unwrap_or_default()
}

pub fn save(path: &Path, cfg: &AppConfig) -> Result<(), String> {
    let normalized = cfg.clone().normalized();
    normalized.validate()?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    let json = serde_json::to_string_pretty(&normalized).map_err(|e| e.to_string())?;
    std::fs::write(path, format!("{json}\n")).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_airports_intervals_and_deduplicates_monitors() {
        let cfg = AppConfig {
            intervals: IntervalConfig {
                weather_minutes: 5000,
                currency_minutes: 15,
                system_monitor_seconds: 0,
            },
            weather: WeatherConfig {
                airports: " egll , kjfk ,, ".to_string(),
                ..WeatherConfig::default()
            },
            monitors: vec![
                MonitorAssignment {
                    monitor_index: 1,
                    widgets: vec![WallpaperProvider::Currency, WallpaperProvider::None],
                    widget_positions: Vec::new(),
                    stack_widgets: true,
                    icon_safe_margin_px: 160,
                    background_image_path: String::new(),
                    image_fit: ImageFit::Cover,
                },
                MonitorAssignment {
                    monitor_index: 0,
                    widgets: Vec::new(),
                    widget_positions: Vec::new(),
                    stack_widgets: true,
                    icon_safe_margin_px: 999,
                    background_image_path: "\"C:\\wallpapers\\sky.png\"".to_string(),
                    image_fit: ImageFit::Cover,
                },
                MonitorAssignment {
                    monitor_index: 0,
                    widgets: Vec::new(),
                    widget_positions: Vec::new(),
                    stack_widgets: true,
                    icon_safe_margin_px: 120,
                    background_image_path: String::new(),
                    image_fit: ImageFit::Cover,
                },
            ],
            ..AppConfig::default()
        }
        .normalized();

        assert_eq!(cfg.weather.airports, "EGLL,KJFK");
        assert_eq!(cfg.intervals.weather_minutes, 1440);
        assert_eq!(cfg.intervals.system_monitor_seconds, 1);
        assert_eq!(cfg.monitors.len(), 2);
        assert_eq!(cfg.monitors[0].monitor_index, 0);
        assert_eq!(cfg.monitors[0].icon_safe_margin_px, 480);
        assert_eq!(cfg.monitors[0].background_image_path, "C:\\wallpapers\\sky.png");
        assert_eq!(cfg.background_images, vec!["C:\\wallpapers\\sky.png"]);
        assert_eq!(cfg.monitors[1].widgets, vec![WallpaperProvider::Currency]);
    }

    #[test]
    fn validates_required_credentials_only_when_assigned() {
        let default_cfg = AppConfig::default();
        assert!(default_cfg.validate().is_ok());

        let mut weather_cfg = AppConfig::default();
        weather_cfg.monitors[0].widgets = vec![WallpaperProvider::Weather];
        assert!(weather_cfg.validate().is_err());
    }
}
