use crate::config::AppConfig;
use crate::get_app_data_dir;
use chrono::{DateTime, Duration as ChronoDuration, Utc};
use serde::{de::DeserializeOwned, Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};
use std::path::Path;
use std::sync::Mutex;
use std::time::Duration;
use tauri::AppHandle;

// shortcut: JSON file cache instead of rusqlite WAL; upgrade when adding Sticky Notes/RSS
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ProviderStatusEntry {
    pub last_fetch_at: Option<String>,
    pub last_error: Option<String>,
    pub from_cache: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ProviderStatusMap {
    pub weather: ProviderStatusEntry,
    pub currency: ProviderStatusEntry,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ForecastPoint {
    pub label: String,
    #[serde(default)]
    pub date: String,
    pub temp: f64,
    #[serde(default)]
    pub temp_min: f64,
    #[serde(default)]
    pub temp_max: f64,
    pub condition: String,
    #[serde(default)]
    pub icon_code: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AviationReport {
    pub icao: String,
    pub flight_category: String,
    pub raw_metar: String,
    pub raw_taf: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WeatherData {
    pub city: String,
    pub units: String,
    pub temp: Option<f64>,
    #[serde(default)]
    pub humidity: Option<u32>,
    #[serde(default)]
    pub wind_speed: Option<f64>,
    pub condition: String,
    #[serde(default)]
    pub icon_code: String,
    pub forecast: Vec<ForecastPoint>,
    pub aviation: Vec<AviationReport>,
    pub fetched_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CurrencyRateSeries {
    pub currency: String,
    pub rate: f64,
    pub change_pct: f64,
    pub history: Vec<f64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CurrencyData {
    pub base: String,
    pub rates: Vec<CurrencyRateSeries>,
    pub fetched_at: String,
}

pub struct ProviderState {
    pub status: Mutex<ProviderStatusMap>,
}

impl Default for ProviderState {
    fn default() -> Self {
        Self {
            status: Mutex::new(ProviderStatusMap::default()),
        }
    }
}

fn http_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(Duration::from_secs(15))
        .user_agent("LiveWallpaper/0.1")
        .build()
        .map_err(|e| format!("Failed to build HTTP client: {e}"))
}

pub fn cache_remaining_ttl(fetched_at: &str, ttl_minutes: u32) -> Option<Duration> {
    let parsed = DateTime::parse_from_rfc3339(fetched_at).ok()?;
    let expires_at =
        parsed.with_timezone(&Utc) + ChronoDuration::minutes(i64::from(ttl_minutes.max(1)));
    let remaining = expires_at.signed_duration_since(Utc::now());
    remaining.to_std().ok()
}

pub fn should_use_cache(fetched_at: &str, ttl_minutes: u32, force: bool) -> bool {
    if force {
        return false;
    }
    cache_remaining_ttl(fetched_at, ttl_minutes).is_some_and(|d| !d.is_zero())
}

/// Returns how long until the earliest active widget's API cache expires, or `None` if no API widgets are assigned.
pub fn next_expiration_delay(app: &AppHandle, config: &AppConfig) -> Option<Duration> {
    let uses_weather = config
        .monitors
        .iter()
        .any(|m| m.widgets.contains(&crate::config::WallpaperProvider::Weather));
    let uses_currency = config
        .monitors
        .iter()
        .any(|m| m.widgets.contains(&crate::config::WallpaperProvider::Currency));

    if !uses_weather && !uses_currency {
        return None;
    }

    let cache_dir = get_app_data_dir(app).join("cache");
    let mut soonest: Option<Duration> = None;

    let mut consider = |rem: Option<Duration>| {
        let d = rem.unwrap_or(Duration::ZERO);
        soonest = Some(match soonest {
            Some(prev) => prev.min(d),
            None => d,
        });
    };

    if uses_weather {
        let rem = read_cache::<WeatherData>(&cache_dir, "weather")
            .and_then(|w| cache_remaining_ttl(&w.fetched_at, config.intervals.weather_minutes));
        consider(rem);
    }
    if uses_currency {
        let rem = read_cache::<CurrencyData>(&cache_dir, "currency")
            .and_then(|c| cache_remaining_ttl(&c.fetched_at, config.intervals.currency_minutes));
        consider(rem);
    }

    soonest
}

fn read_cache<T: DeserializeOwned>(cache_dir: &Path, name: &str) -> Option<T> {
    let raw = std::fs::read_to_string(cache_dir.join(format!("{name}.json"))).ok()?;
    serde_json::from_str(&raw).ok()
}

fn write_cache<T: Serialize>(cache_dir: &Path, name: &str, data: &T) {
    let _ = std::fs::create_dir_all(cache_dir);
    if let Ok(json) = serde_json::to_string_pretty(data) {
        let target = cache_dir.join(format!("{name}.json"));
        let stamp = Utc::now().timestamp_nanos_opt().unwrap_or(0);
        let tmp = cache_dir.join(format!("{name}.{}.{stamp}.tmp", std::process::id()));
        if std::fs::write(&tmp, &json).is_ok() && std::fs::rename(&tmp, &target).is_err() {
            let _ = std::fs::remove_file(&tmp);
            let _ = std::fs::write(&target, &json);
        }
    }
}

fn update_status(
    state: &ProviderState,
    provider: &str,
    fetched_at: Option<String>,
    error: Option<String>,
    from_cache: bool,
) {
    if let Ok(mut guard) = state.status.lock() {
        let entry = match provider {
            "weather" => &mut guard.weather,
            _ => &mut guard.currency,
        };
        if fetched_at.is_some() {
            entry.last_fetch_at = fetched_at;
        }
        entry.last_error = error;
        entry.from_cache = from_cache;
    }
}

pub async fn fetch_weather(
    app: &AppHandle,
    config: &AppConfig,
    state: &ProviderState,
    force: bool,
    cache_only: bool,
) -> Result<WeatherData, String> {
    let cache_dir = get_app_data_dir(app).join("cache");
    let cached = read_cache::<WeatherData>(&cache_dir, "weather");
    if cache_only {
        return cached.ok_or_else(|| "No cached weather data".to_string());
    }
    if let Some(ref data) = cached {
        if should_use_cache(&data.fetched_at, config.intervals.weather_minutes, force) {
            update_status(state, "weather", Some(data.fetched_at.clone()), None, true);
            return Ok(data.clone());
        }
    }

    match fetch_weather_remote(config).await {
        Ok(data) => {
            write_cache(&cache_dir, "weather", &data);
            update_status(state, "weather", Some(data.fetched_at.clone()), None, false);
            log::info!(
                "Fetched weather for '{}' (aviation reports: {})",
                data.city,
                data.aviation.len()
            );
            Ok(data)
        }
        Err(err) => {
            if let Some(data) = cached {
                log::warn!("Weather fetch failed, using cached fallback: {err}");
                update_status(
                    state,
                    "weather",
                    Some(data.fetched_at.clone()),
                    Some(err),
                    true,
                );
                Ok(data)
            } else {
                log::error!("Weather fetch failed: {err}");
                update_status(state, "weather", None, Some(err.clone()), false);
                Err(err)
            }
        }
    }
}

fn title_case(input: &str) -> String {
    input
        .split_whitespace()
        .map(|word| {
            let mut chars = word.chars();
            match chars.next() {
                Some(first) => format!("{}{}", first.to_uppercase(), chars.as_str()),
                None => String::new(),
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

fn format_forecast_day(date_str: &str) -> String {
    chrono::NaiveDate::parse_from_str(date_str, "%Y-%m-%d")
        .map(|d| d.format("%a, %d %b").to_string())
        .unwrap_or_else(|_| date_str.to_string())
}

pub type RawForecastItem = (String, f64, f64, f64, String, String);

pub fn summarize_daily_forecast(items: &[RawForecastItem]) -> Vec<ForecastPoint> {
    let mut by_day: BTreeMap<String, Vec<&RawForecastItem>> = BTreeMap::new();
    for item in items {
        let day = item.0.split(' ').next().unwrap_or(&item.0).to_string();
        by_day.entry(day).or_default().push(item);
    }
    by_day
        .into_iter()
        .take(5)
        .map(|(day, entries)| {
            let temp_min = entries
                .iter()
                .map(|e| e.2)
                .fold(f64::INFINITY, f64::min);
            let temp_max = entries
                .iter()
                .map(|e| e.3)
                .fold(f64::NEG_INFINITY, f64::max);
            let rep = entries
                .iter()
                .find(|e| e.0.contains("12:00:00"))
                .unwrap_or(&entries[0]);
            ForecastPoint {
                label: format_forecast_day(&day),
                date: day,
                temp: rep.1,
                temp_min,
                temp_max,
                condition: rep.4.clone(),
                icon_code: rep.5.clone(),
            }
        })
        .collect()
}

async fn fetch_weather_remote(config: &AppConfig) -> Result<WeatherData, String> {
    #[derive(Deserialize)]
    struct OwmCurrent {
        main: OwmMain,
        #[serde(default)]
        wind: Option<OwmWind>,
        #[serde(default)]
        weather: Vec<OwmDesc>,
    }
    #[derive(Deserialize)]
    struct OwmMain {
        temp: f64,
        #[serde(default)]
        temp_min: Option<f64>,
        #[serde(default)]
        temp_max: Option<f64>,
        #[serde(default)]
        humidity: Option<u32>,
    }
    #[derive(Deserialize)]
    struct OwmWind {
        #[serde(default)]
        speed: f64,
    }
    #[derive(Deserialize)]
    struct OwmDesc {
        main: String,
        #[serde(default)]
        description: String,
        #[serde(default)]
        icon: String,
    }
    #[derive(Deserialize)]
    struct OwmForecast {
        list: Vec<OwmForecastItem>,
    }
    #[derive(Deserialize)]
    struct OwmForecastItem {
        dt_txt: String,
        main: OwmMain,
        #[serde(default)]
        weather: Vec<OwmDesc>,
    }
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct RawMetar {
        icao_id: String,
        #[serde(default)]
        flt_cat: String,
        #[serde(default)]
        raw_ob: String,
    }
    #[derive(Deserialize)]
    #[serde(rename_all = "camelCase")]
    struct RawTaf {
        icao_id: String,
        #[serde(default, rename = "rawTAF")]
        raw_taf: String,
    }

    let client = http_client()?;
    let api_key = config.weather.api_key.trim();
    let city = config.weather.city.as_str();
    let units = config.weather.units.as_str();
    let fetch_owm = !api_key.is_empty() && !city.trim().is_empty();
    let airports = config.weather.airports.trim();
    let fetch_metar = !airports.is_empty() && config.weather.enable_metar;
    let fetch_taf = !airports.is_empty() && config.weather.enable_taf;

    let owm_current_fut = async {
        if !fetch_owm {
            return Ok(None);
        }
        let resp = client
            .get("https://api.openweathermap.org/data/2.5/weather")
            .query(&[("q", city), ("units", units), ("appid", api_key)])
            .send()
            .await
            .map_err(|e| format!("OpenWeatherMap request failed: {e}"))?;
        if !resp.status().is_success() {
            return Err(format!("OpenWeatherMap HTTP {}", resp.status()));
        }
        resp.json::<OwmCurrent>()
            .await
            .map(Some)
            .map_err(|e| format!("OpenWeatherMap parse failed: {e}"))
    };

    let owm_forecast_fut = async {
        if !fetch_owm {
            return None;
        }
        let resp = client
            .get("https://api.openweathermap.org/data/2.5/forecast")
            .query(&[("q", city), ("units", units), ("appid", api_key)])
            .send()
            .await
            .ok()?;
        resp.json::<OwmForecast>().await.ok()
    };

    let metar_fut = async {
        if !fetch_metar {
            return Vec::new();
        }
        match client
            .get("https://aviationweather.gov/api/data/metar")
            .query(&[("ids", airports), ("format", "json")])
            .send()
            .await
        {
            Ok(resp) => resp.json::<Vec<RawMetar>>().await.unwrap_or_default(),
            Err(_) => Vec::new(),
        }
    };

    let taf_fut = async {
        if !fetch_taf {
            return Vec::new();
        }
        match client
            .get("https://aviationweather.gov/api/data/taf")
            .query(&[("ids", airports), ("format", "json")])
            .send()
            .await
        {
            Ok(resp) => resp.json::<Vec<RawTaf>>().await.unwrap_or_default(),
            Err(_) => Vec::new(),
        }
    };

    let (current_res, forecast_opt, metars, tafs) =
        tokio::join!(owm_current_fut, owm_forecast_fut, metar_fut, taf_fut);

    let mut temp = None;
    let mut humidity = None;
    let mut wind_speed = None;
    let mut condition = String::new();
    let mut icon_code = String::new();
    let mut forecast = Vec::new();

    if let Some(current) = current_res? {
        temp = Some(current.main.temp);
        humidity = current.main.humidity;
        wind_speed = current.wind.map(|w| {
            if config.weather.units == "imperial" {
                w.speed
            } else {
                w.speed * 3.6
            }
        });
        if let Some(w) = current.weather.first() {
            condition = if w.description.is_empty() {
                w.main.clone()
            } else {
                title_case(&w.description)
            };
            icon_code = w.icon.clone();
        }
        if let Some(fc) = forecast_opt {
            let raw_items: Vec<RawForecastItem> = fc
                .list
                .into_iter()
                .map(|item| {
                    let desc = item.weather.first();
                    (
                        item.dt_txt,
                        item.main.temp,
                        item.main.temp_min.unwrap_or(item.main.temp),
                        item.main.temp_max.unwrap_or(item.main.temp),
                        desc.map(|w| w.main.clone()).unwrap_or_default(),
                        desc.map(|w| w.icon.clone()).unwrap_or_default(),
                    )
                })
                .collect();
            forecast = summarize_daily_forecast(&raw_items);
        }
    }

    let mut aviation_map: BTreeMap<String, AviationReport> = BTreeMap::new();
    for m in metars {
        aviation_map.insert(
            m.icao_id.clone(),
            AviationReport {
                icao: m.icao_id,
                flight_category: if m.flt_cat.is_empty() {
                    "VFR".to_string()
                } else {
                    m.flt_cat
                },
                raw_metar: m.raw_ob,
                raw_taf: String::new(),
            },
        );
    }
    for t in tafs {
        aviation_map
            .entry(t.icao_id.clone())
            .and_modify(|entry| entry.raw_taf = t.raw_taf.clone())
            .or_insert_with(|| AviationReport {
                icao: t.icao_id,
                flight_category: String::new(),
                raw_metar: String::new(),
                raw_taf: t.raw_taf,
            });
    }

    if temp.is_none() && aviation_map.is_empty() {
        return Err("Configure an OpenWeatherMap API key or ICAO airports".to_string());
    }

    let mut ordered_aviation = Vec::with_capacity(aviation_map.len());
    for code in airports
        .split(',')
        .map(|s| s.trim().to_ascii_uppercase())
        .filter(|s| !s.is_empty())
    {
        if let Some(report) = aviation_map.remove(&code) {
            ordered_aviation.push(report);
        }
    }
    ordered_aviation.extend(aviation_map.into_values());

    Ok(WeatherData {
        city: config.weather.city.clone(),
        units: config.weather.units.clone(),
        temp,
        humidity,
        wind_speed,
        condition,
        icon_code,
        forecast,
        aviation: ordered_aviation,
        fetched_at: Utc::now().to_rfc3339(),
    })
}

pub fn parse_currency_series(
    base: &str,
    targets: &[String],
    dated_rates: &BTreeMap<String, HashMap<String, f64>>,
) -> CurrencyData {
    let rates = targets
        .iter()
        .filter_map(|target| {
            let history: Vec<f64> = dated_rates
                .values()
                .filter_map(|day| day.get(target).copied())
                .collect();
            let latest = *history.last()?;
            let first = *history.first()?;
            let change_pct = if first > 0.0 {
                ((latest - first) / first) * 100.0
            } else {
                0.0
            };
            Some(CurrencyRateSeries {
                currency: target.clone(),
                rate: latest,
                change_pct,
                history,
            })
        })
        .collect();

    CurrencyData {
        base: base.to_string(),
        rates,
        fetched_at: Utc::now().to_rfc3339(),
    }
}

pub async fn fetch_currency(
    app: &AppHandle,
    config: &AppConfig,
    state: &ProviderState,
    force: bool,
    cache_only: bool,
) -> Result<CurrencyData, String> {
    let cache_dir = get_app_data_dir(app).join("cache");
    let cached = read_cache::<CurrencyData>(&cache_dir, "currency");
    if cache_only {
        return cached.ok_or_else(|| "No cached currency data".to_string());
    }
    if let Some(ref data) = cached {
        if should_use_cache(&data.fetched_at, config.intervals.currency_minutes, force) {
            update_status(state, "currency", Some(data.fetched_at.clone()), None, true);
            return Ok(data.clone());
        }
    }

    let base = config.currency.base_currency.trim();
    let targets: Vec<String> = config
        .currency
        .targets
        .iter()
        .filter(|t| !t.eq_ignore_ascii_case(base))
        .cloned()
        .collect();
    if base.is_empty() || targets.is_empty() {
        return Err("Currency base and targets are required".to_string());
    }

    #[derive(Deserialize)]
    struct FrankfurterSeries {
        rates: BTreeMap<String, HashMap<String, f64>>,
    }

    let end = Utc::now().date_naive();
    let start = end - ChronoDuration::days(7);
    let url = format!(
        "https://api.frankfurter.app/{}..{}",
        start.format("%Y-%m-%d"),
        end.format("%Y-%m-%d")
    );

    let res = async {
        let client = http_client()?;
        let resp = client
            .get(&url)
            .query(&[("from", base), ("to", targets.join(",").as_str())])
            .send()
            .await
            .map_err(|e| format!("Frankfurter request failed: {e}"))?;
        if !resp.status().is_success() {
            return Err(format!("Frankfurter HTTP {}", resp.status()));
        }
        let parsed: FrankfurterSeries = resp
            .json()
            .await
            .map_err(|e| format!("Frankfurter parse failed: {e}"))?;
        Ok(parse_currency_series(base, &targets, &parsed.rates))
    }
    .await;

    match res {
        Ok(data) => {
            write_cache(&cache_dir, "currency", &data);
            update_status(
                state,
                "currency",
                Some(data.fetched_at.clone()),
                None,
                false,
            );
            log::info!(
                "Fetched currency rates for {} ({} target(s))",
                data.base,
                data.rates.len()
            );
            Ok(data)
        }
        Err(err) => {
            if let Some(data) = cached {
                log::warn!("Currency fetch failed, using cached fallback: {err}");
                update_status(
                    state,
                    "currency",
                    Some(data.fetched_at.clone()),
                    Some(err),
                    true,
                );
                Ok(data)
            } else {
                log::error!("Currency fetch failed: {err}");
                update_status(state, "currency", None, Some(err.clone()), false);
                Err(err)
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn computes_currency_history_and_change_pct() {
        let mut days = BTreeMap::new();
        days.insert("2026-12-01".to_string(), HashMap::from([("EUR".to_string(), 1.0)]));
        days.insert("2026-12-02".to_string(), HashMap::from([("EUR".to_string(), 1.1)]));

        let parsed = parse_currency_series("USD", &["EUR".to_string()], &days);
        assert_eq!(parsed.rates.len(), 1);
        assert_eq!(parsed.rates[0].history, vec![1.0, 1.1]);
        assert!((parsed.rates[0].change_pct - 10.0).abs() < 0.001);
    }

    #[test]
    fn cache_ttl_honors_force_and_freshness() {
        let fresh = Utc::now().to_rfc3339();
        assert!(should_use_cache(&fresh, 10, false));
        assert!(!should_use_cache(&fresh, 10, true));

        let stale = (Utc::now() - ChronoDuration::minutes(30)).to_rfc3339();
        assert!(!should_use_cache(&stale, 10, false));
    }

    #[test]
    fn summarizes_daily_forecast_with_min_max_and_formatted_day() {
        let items = vec![
            (
                "2026-12-02 09:00:00".to_string(),
                12.0,
                11.5,
                13.0,
                "Clouds".to_string(),
                "02d".to_string(),
            ),
            (
                "2026-12-02 12:00:00".to_string(),
                15.0,
                14.0,
                15.4,
                "Clouds".to_string(),
                "02d".to_string(),
            ),
        ];
        let summary = summarize_daily_forecast(&items);
        assert_eq!(summary.len(), 1);
        assert_eq!(summary[0].label, "Wed, 02 Dec");
        assert_eq!(summary[0].temp_min, 11.5);
        assert_eq!(summary[0].temp_max, 15.4);
    }
}
