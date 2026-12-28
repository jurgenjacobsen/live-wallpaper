import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { CurrencyWidget } from "@/components/widgets/CurrencyWidget";
import { WeatherWidget } from "@/components/widgets/WeatherWidget";
import { safeInvoke } from "@/stores/appStore";
import type {
    AppConfig,
    CurrencyData,
    MonitorAssignment,
    WallpaperProvider,
    WeatherData,
    WidgetCorner,
} from "@/types/config";

const CORNERS: WidgetCorner[] = [
    "top-left",
    "top-center",
    "top-right",
    "bottom-left",
    "bottom-center",
    "bottom-right",
];

const CORNER_CLASSES: Record<WidgetCorner, string> = {
    "top-left": "top-6 left-6 items-start",
    "top-center": "top-6 left-1/2 -translate-x-1/2 items-center",
    "top-right": "top-6 right-6 items-end",
    "bottom-left": "bottom-6 left-6 items-start",
    "bottom-center": "bottom-6 left-1/2 -translate-x-1/2 items-center",
    "bottom-right": "bottom-6 right-6 items-end",
};

function resolveCorner(
    widget: WallpaperProvider,
    assignment: MonitorAssignment,
    config: AppConfig | null,
): WidgetCorner {
    const found = assignment.widgetPositions.find((p) => p.widget === widget);
    if (found) return found.corner;
    if (widget === "weather" && config?.weather.corner) {
        return config.weather.corner;
    }
    return "top-right";
}

function WidgetCard({
    widget,
    config,
    weather,
    currency,
}: {
    widget: WallpaperProvider;
    config: AppConfig | null;
    weather: WeatherData | null;
    currency: CurrencyData | null;
}) {
    if (widget === "weather") {
        return <WeatherWidget config={config} weather={weather} />;
    }
    if (widget === "currency") {
        return <CurrencyWidget config={config} currency={currency} />;
    }
    return null;
}

type ImageWaitResult = "loaded" | "error" | "timeout";

function waitForImage(
    img: HTMLImageElement,
    timeoutMs: number,
): Promise<ImageWaitResult> {
    const finishDecode = (): Promise<ImageWaitResult> =>
        typeof img.decode === "function"
            ? img
                  .decode()
                  .then(() => "loaded" as const)
                  .catch(() => "loaded" as const)
            : Promise.resolve("loaded");

    if (img.complete) {
        return img.naturalWidth > 0 ? finishDecode() : Promise.resolve("error");
    }

    return new Promise((resolve) => {
        let settled = false;
        const done = (result: ImageWaitResult) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            img.removeEventListener("load", onLoad);
            img.removeEventListener("error", onError);
            resolve(result);
        };
        const onLoad = () => {
            void finishDecode().then(done);
        };
        const onError = () => done("error");
        const timer = setTimeout(() => done("timeout"), timeoutMs);
        img.addEventListener("load", onLoad);
        img.addEventListener("error", onError);
    });
}

export function RenderViewport({
    monitorIndex,
    configOverride,
    forceRefresh = false,
    cacheOnly = false,
}: {
    monitorIndex: number;
    configOverride?: AppConfig;
    forceRefresh?: boolean;
    cacheOnly?: boolean;
}) {
    const isPreview = configOverride !== undefined;
    const viewportRef = useRef<HTMLDivElement | null>(null);
    const bgImgRef = useRef<HTMLImageElement | null>(null);
    const [fetchedConfig, setFetchedConfig] = useState<AppConfig | null>(null);
    const [weather, setWeather] = useState<WeatherData | null>(null);
    const [currency, setCurrency] = useState<CurrencyData | null>(null);
    const [loaded, setLoaded] = useState(isPreview);
    const [providersReady, setProvidersReady] = useState(false);

    useEffect(() => {
        if (isPreview) return;
        let active = true;
        void safeInvoke<AppConfig>("get_config").then((cfg) => {
            if (!active) return;
            if (cfg) {
                setFetchedConfig(cfg);
                if (typeof document !== "undefined") {
                    document.documentElement.classList.toggle(
                        "dark",
                        cfg.theme === "dark",
                    );
                }
            }
            setLoaded(true);
        });
        return () => {
            active = false;
        };
    }, [isPreview]);

    const config = configOverride ?? fetchedConfig;

    const assignment = useMemo<MonitorAssignment>(() => {
        const match = config?.monitors.find(
            (m) => m.monitorIndex === monitorIndex,
        );
        return (
            match ?? {
                monitorIndex,
                widgets: [],
                widgetPositions: [],
                stackWidgets: true,
                iconSafeMarginPx: 160,
            }
        );
    }, [config, monitorIndex]);

    const refreshProviders = useCallback(
        async (force = false, readCacheOnly = false) => {
            if (!config) return;
            const needed = new Set<WallpaperProvider>(assignment.widgets);
            const [weatherData, currencyData] = await Promise.all([
                needed.has("weather")
                    ? safeInvoke<WeatherData>("fetch_weather", {
                          force,
                          cacheOnly: readCacheOnly,
                      })
                    : Promise.resolve(null),
                needed.has("currency")
                    ? safeInvoke<CurrencyData>("fetch_currency", {
                          force,
                          cacheOnly: readCacheOnly,
                      })
                    : Promise.resolve(null),
            ]);
            if (weatherData) setWeather(weatherData);
            if (currencyData) setCurrency(currencyData);
            setProvidersReady(true);
        },
        [config, assignment.widgets],
    );

    useEffect(() => {
        if (!config) return;
        let cancelled = false;
        void refreshProviders(forceRefresh, cacheOnly);

        const activeIntervals: number[] = [];
        if (assignment.widgets.includes("weather")) {
            activeIntervals.push(Math.max(1, config.intervals.weatherMinutes));
        }
        if (assignment.widgets.includes("currency")) {
            activeIntervals.push(
                Math.max(60, config.intervals.currencyMinutes),
            );
        }
        const intervalId =
            isPreview && activeIntervals.length > 0
                ? setInterval(
                      () => {
                          if (!cancelled) void refreshProviders(false, false);
                      },
                      Math.min(...activeIntervals) * 60_000,
                  )
                : undefined;

        let unlistenRefresh: (() => void) | undefined;
        let unlistenConfig: (() => void) | undefined;
        if (
            isPreview &&
            typeof window !== "undefined" &&
            "__TAURI_INTERNALS__" in window
        ) {
            void listen("providers-refresh", () => {
                if (!cancelled) void refreshProviders(true, false);
            }).then((fn) => {
                if (cancelled) fn();
                else unlistenRefresh = fn;
            });
            void listen("config-updated", () => {
                if (cancelled) return;
                void refreshProviders(true, false);
            }).then((fn) => {
                if (cancelled) fn();
                else unlistenConfig = fn;
            });
        }

        return () => {
            cancelled = true;
            if (intervalId !== undefined) clearInterval(intervalId);
            unlistenRefresh?.();
            unlistenConfig?.();
        };
    }, [
        config,
        assignment.widgets,
        refreshProviders,
        isPreview,
        forceRefresh,
        cacheOnly,
    ]);

    const rawBgPath =
        assignment.backgroundImagePath ??
        config?.weather.backgroundImagePath ??
        "";
    const bgPath = rawBgPath.trim().replace(/^["']|["']$/g, "");
    const imageFit = assignment.imageFit ?? config?.weather.imageFit ?? "cover";
    const bgUrl = useMemo(() => {
        if (!bgPath) return "";
        if (/^(https?:|data:|asset:|blob:)/i.test(bgPath)) {
            return bgPath;
        }
        try {
            return convertFileSrc(bgPath);
        } catch {
            return "";
        }
    }, [bgPath]);

    useEffect(() => {
        if (isPreview || !loaded || !providersReady) return;
        let cancelled = false;
        let raf1 = 0;
        let raf2 = 0;

        void (async () => {
            const bgImg = bgImgRef.current;
            const bgPromise =
                bgUrl && bgImg ? waitForImage(bgImg, 10_000) : null;
            const extraImgs = Array.from(
                viewportRef.current?.querySelectorAll("img") ?? [],
            ).filter((img) => img !== bgImg);
            const extraPromise =
                extraImgs.length > 0
                    ? Promise.allSettled(
                          extraImgs.map((img) => waitForImage(img, 3_000)),
                      )
                    : null;

            if (bgPromise) {
                const bgStatus = await bgPromise;
                if (cancelled) return;
                if (bgStatus === "timeout") {
                    // Let Rust abort this capture rather than snapshotting an unpainted screen.
                    return;
                }
                if (bgStatus === "error") {
                    void safeInvoke("log_client_message", {
                        level: "warn",
                        message: `Background image failed to load: ${bgPath}`,
                        context: "render-viewport",
                    });
                }
            }

            if (extraPromise) {
                await extraPromise;
                if (cancelled) return;
            }

            if (typeof document !== "undefined" && document.fonts?.ready) {
                await Promise.race([
                    document.fonts.ready.catch(() => {}),
                    new Promise((r) => setTimeout(r, 2_000)),
                ]);
                if (cancelled) return;
            }

            // Wait two animation frames so Blink commits paint of decoded images before capture.
            raf1 = requestAnimationFrame(() => {
                raf2 = requestAnimationFrame(() => {
                    if (!cancelled) {
                        void safeInvoke("notify_render_ready", {
                            monitorIndex,
                        });
                    }
                });
            });
        })();

        return () => {
            cancelled = true;
            cancelAnimationFrame(raf1);
            cancelAnimationFrame(raf2);
        };
    }, [isPreview, loaded, providersReady, monitorIndex, bgUrl, bgPath]);

    const widgetsByCorner = useMemo(() => {
        const grouped: Record<WidgetCorner, WallpaperProvider[]> = {
            "top-left": [],
            "top-center": [],
            "top-right": [],
            "bottom-left": [],
            "bottom-center": [],
            "bottom-right": [],
        };
        for (const w of assignment.widgets) {
            if (w === "none") continue;
            const corner = resolveCorner(w, assignment, config);
            if (assignment.stackWidgets || grouped[corner].length === 0) {
                grouped[corner].push(w);
            }
        }
        return grouped;
    }, [assignment, config]);

    return (
        <div
            ref={viewportRef}
            data-testid="render-viewport"
            className={`relative ${isPreview ? "w-full h-full" : "w-screen h-screen"} overflow-hidden bg-neutral-50 dark:bg-black text-ink dark:text-geist-foreground select-none`}
        >
            {bgUrl && (
                <img
                    ref={bgImgRef}
                    src={bgUrl}
                    alt=""
                    className={`absolute inset-0 w-full h-full ${
                        imageFit === "contain"
                            ? "object-contain"
                            : "object-cover"
                    }`}
                />
            )}

            {CORNERS.map((corner) => {
                const items = widgetsByCorner[corner];
                if (items.length === 0) return null;
                return (
                    <div
                        key={corner}
                        data-testid={`corner-${corner}`}
                        className={`absolute z-10 flex flex-col gap-3 ${CORNER_CLASSES[corner]}`}
                    >
                        {items.map((w, idx) => (
                            <WidgetCard
                                key={`${w}-${idx}`}
                                widget={w}
                                config={config}
                                weather={weather}
                                currency={currency}
                            />
                        ))}
                    </div>
                );
            })}
        </div>
    );
}
