import { formatForecastDate } from "@/lib/dateFormat";
import type { AppConfig, WeatherData } from "@/types/config";
import { formatUpdatedAt } from "./widgetUtils";

const FLIGHT_CAT_COLORS: Record<string, string> = {
    VFR: "bg-emerald-500/15 text-emerald-500 border-emerald-500/30",
    MVFR: "bg-blue-500/15 text-blue-500 border-blue-500/30",
    IFR: "bg-red-500/15 text-red-500 border-red-500/30",
    LIFR: "bg-fuchsia-500/15 text-fuchsia-500 border-fuchsia-500/30",
};

function dayWeatherIconCode(iconCode?: string, condition?: string): string {
    const raw = iconCode?.trim();
    if (raw) {
        if (/^\d{2}[dn]$/i.test(raw)) return `${raw.slice(0, 2)}d`;
        if (/^\d{2}$/.test(raw)) return `${raw}d`;
    }
    const cond = (condition ?? "").toLowerCase();
    if (cond.includes("clear")) return "01d";
    if (cond.includes("thunder")) return "11d";
    if (cond.includes("rain") || cond.includes("drizzle")) return "10d";
    if (cond.includes("snow")) return "13d";
    if (cond.includes("fog") || cond.includes("mist")) return "50d";
    if (cond.includes("broken") || cond.includes("overcast")) return "04d";
    return "02d";
}

function WeatherIcon({
    iconCode,
    condition,
    className = "w-5 h-5",
}: {
    iconCode?: string;
    condition?: string;
    className?: string;
}) {
    const code = dayWeatherIconCode(iconCode, condition);
    return (
        <img
            src={`https://openweathermap.org/img/wn/${code}@2x.png`}
            alt={condition || "Weather"}
            className={`object-contain ${className}`}
        />
    );
}

export function WeatherWidget({
    config,
    weather,
}: {
    config: AppConfig | null;
    weather: WeatherData | null;
}) {
    const isImperial = config?.weather.units === "imperial";
    const unitSymbol = isImperial ? "°F" : "°C";
    const windUnit = isImperial ? "mph" : "km/h";
    const humidityText =
        weather?.humidity !== null && weather?.humidity !== undefined
            ? `Humidity ${weather.humidity}%`
            : "Humidity --";
    const windText =
        weather?.windSpeed !== null && weather?.windSpeed !== undefined
            ? `Wind ${Math.round(weather.windSpeed)} ${windUnit}`
            : `Wind -- ${windUnit}`;

    return (
        <div className="w-120 max-w-[92vw] rounded-xl border border-white/15 bg-slate-900/80 text-white backdrop-blur-md p-4 space-y-3 shadow-xl">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <div className="text-xl font-medium tracking-tight text-white leading-tight">
                        {weather?.city || config?.weather.city || "London"}
                    </div>
                    <div className="text-[13px] text-sky-200/90 mt-0.5">
                        {weather
                            ? weather.condition || "Aviation Weather"
                            : "Waiting for sync"}
                    </div>
                    <div className="text-[11px] text-slate-300/75 mt-1">
                        {formatUpdatedAt(
                            weather?.fetchedAt,
                            config?.dateFormat ?? "FULL",
                            config?.timeFormat ?? "24h",
                        )}
                    </div>
                </div>
                <div className="text-right shrink-0">
                    <div className="inline-flex items-center gap-2">
                        <span className="text-[32px] font-bold tracking-tight tabular-nums leading-none">
                            {weather?.temp !== null &&
                            weather?.temp !== undefined
                                ? `${Math.round(weather.temp)}${unitSymbol}`
                                : `--${unitSymbol}`}
                        </span>
                        <WeatherIcon
                            iconCode={weather?.iconCode}
                            condition={weather?.condition}
                            className="w-12 h-12"
                        />
                    </div>
                    <div className="text-[11px] text-slate-200/85 tabular-nums mt-1">
                        {humidityText} | {windText}
                    </div>
                </div>
            </div>

            {weather && weather.forecast.length > 0 && (
                <div className="grid grid-cols-5 gap-2">
                    {weather.forecast.slice(0, 5).map((f) => (
                        <div
                            key={f.label}
                            className="aspect-square rounded-lg border border-white/10 bg-slate-950/45 p-2 flex flex-col items-center justify-between text-center"
                        >
                            <span className="text-[11px] leading-tight text-slate-300/80">
                                {formatForecastDate(
                                    f.date,
                                    f.label,
                                    config?.dateFormat ?? "FULL",
                                )}
                            </span>
                            <WeatherIcon
                                iconCode={f.iconCode}
                                condition={f.condition}
                                className="w-8 h-8"
                            />
                            <span className="text-xs font-semibold tabular-nums">
                                {Math.round(f.tempMax ?? f.temp)}°{" "}
                                <span className="opacity-25">/</span>{" "}
                                {Math.round(f.tempMin ?? f.temp)}°
                            </span>
                        </div>
                    ))}
                </div>
            )}

            {weather && weather.aviation.length > 0 && (
                <div className="space-y-1.5">
                    {weather.aviation.map((av) => (
                        <div
                            key={av.icao}
                            className="rounded-lg border border-white/10 bg-slate-950/55 p-3 space-y-2"
                        >
                            <div className="flex items-center justify-between">
                                <span className="text-[13px] font-bold tracking-wide">
                                    {av.icao}
                                </span>
                                {av.flightCategory && (
                                    <span
                                        className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold ${
                                            FLIGHT_CAT_COLORS[
                                                av.flightCategory
                                            ] || FLIGHT_CAT_COLORS.VFR
                                        }`}
                                    >
                                        {av.flightCategory}
                                    </span>
                                )}
                            </div>
                            {av.rawMetar && (
                                <div className="flex items-start gap-2 text-[11px] tabular-nums leading-snug">
                                    <span className="w-10 shrink-0 text-slate-400">
                                        METAR
                                    </span>
                                    <span className="text-slate-100 wrap-break-word">
                                        {av.rawMetar}
                                    </span>
                                </div>
                            )}
                            {av.rawTaf && (
                                <div className="flex items-start gap-2 text-[11px] tabular-nums leading-snug">
                                    <span className="w-10 shrink-0 text-slate-400">
                                        TAF
                                    </span>
                                    <span className="text-slate-100 wrap-break-word whitespace-pre-wrap">
                                        {av.rawTaf}
                                    </span>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
