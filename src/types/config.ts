export type WallpaperProvider = "none" | "weather" | "currency";

export type WidgetCorner =
    | "top-left"
    | "top-center"
    | "top-right"
    | "bottom-left"
    | "bottom-center"
    | "bottom-right";

export type RenderMode = "snapshot" | "live";

export type ImageFit = "cover" | "contain";

export type DateFormat = "FULL" | "DD-MM-YYYY" | "YYYY-MM-DD";

export type TimeFormat = "24h" | "12h";

export interface WidgetPositionAssignment {
    widget: WallpaperProvider;
    corner: WidgetCorner;
}

export interface MonitorAssignment {
    monitorIndex: number;
    widgets: WallpaperProvider[];
    widgetPositions: WidgetPositionAssignment[];
    stackWidgets: boolean;
    iconSafeMarginPx: number;
    backgroundImagePath?: string;
    imageFit?: ImageFit;
}

export interface WeatherConfig {
    apiKey: string;
    city: string;
    units: "metric" | "imperial";
    corner: WidgetCorner;
    backgroundImagePath: string;
    imageFit: ImageFit;
    enableMetar: boolean;
    enableTaf: boolean;
    airports: string;
}

export interface CurrencyConfig {
    baseCurrency: string;
    targets: string[];
}

export interface IntervalConfig {
    weatherMinutes: number;
    currencyMinutes: number;
    systemMonitorSeconds: number;
}

export interface AppConfig {
    configVersion: number;
    runOnStartup: boolean;
    closeToTray: boolean;
    theme: "light" | "dark";
    dateFormat?: DateFormat;
    timeFormat?: TimeFormat;
    renderMode: RenderMode;
    pauseOnFullscreen: boolean;
    pauseOnBattery: boolean;
    pauseOnLock: boolean;
    intervals: IntervalConfig;
    weather: WeatherConfig;
    currency: CurrencyConfig;
    backgroundImages?: string[];
    monitors: MonitorAssignment[];
}

export interface MonitorInfo {
    index: number;
    name: string;
    width: number;
    height: number;
    x: number;
    y: number;
    scaleFactor: number;
    isPrimary: boolean;
}

export interface ForecastPoint {
    label: string;
    date?: string;
    temp: number;
    tempMin?: number;
    tempMax?: number;
    condition: string;
    iconCode?: string;
}

export interface AviationReport {
    icao: string;
    flightCategory: string;
    rawMetar: string;
    rawTaf: string;
}

export interface WeatherData {
    city: string;
    units: string;
    temp: number | null;
    humidity?: number | null;
    windSpeed?: number | null;
    condition: string;
    iconCode?: string;
    forecast: ForecastPoint[];
    aviation: AviationReport[];
    fetchedAt: string;
}

export interface CurrencyRateSeries {
    currency: string;
    rate: number;
    changePct: number;
    history: number[];
}

export interface CurrencyData {
    base: string;
    rates: CurrencyRateSeries[];
    fetchedAt: string;
}
