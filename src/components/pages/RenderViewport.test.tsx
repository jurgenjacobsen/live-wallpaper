import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RenderViewport } from "./RenderViewport";
import * as appStore from "@/stores/appStore";
import type { AppConfig } from "@/types/config";

describe("RenderViewport", () => {
    it("renders layered corner overlay widgets with weather and currency data", async () => {
        const mockConfig: AppConfig = {
            configVersion: 3,
            runOnStartup: false,
            closeToTray: true,
            theme: "dark",
            dateFormat: "YYYY-MM-DD",
            pauseOnFullscreen: true,
            pauseOnBattery: true,
            pauseOnLock: true,
            intervals: {
                weatherMinutes: 10,
                currencyMinutes: 60,
            },
            weather: {
                apiKey: "",
                city: "Oslo",
                units: "metric",
                corner: "top-right",
                backgroundImagePath: "",
                imageFit: "cover",
                enableMetar: true,
                enableTaf: false,
                airports: "ENGM",
            },
            currency: {
                baseCurrency: "EUR",
                targets: ["USD", "NOK"],
            },
            monitors: [
                {
                    monitorIndex: 0,
                    widgets: ["weather", "currency"],
                    widgetPositions: [
                        { widget: "weather", corner: "top-center" },
                        { widget: "currency", corner: "bottom-right" },
                    ],
                    stackWidgets: true,
                    iconSafeMarginPx: 180,
                },
            ],
        };

        const spy = vi
            .spyOn(appStore, "safeInvoke")
            .mockImplementation(async (cmd) => {
                if (cmd === "get_config") return mockConfig;
                if (cmd === "fetch_weather") {
                    return {
                        city: "Oslo",
                        units: "metric",
                        temp: 13,
                        humidity: 71,
                        windSpeed: 16,
                        condition: "Few Clouds",
                        iconCode: "02d",
                        forecast: [
                            {
                                label: "Wed 02 Dec",
                                date: "2026-12-02",
                                temp: 14,
                                tempMin: 12,
                                tempMax: 15,
                                condition: "Clouds",
                                iconCode: "02d",
                            },
                        ],
                        aviation: [
                            {
                                icao: "ENGM",
                                flightCategory: "VFR",
                                rawMetar:
                                    "METAR ENGM 021020Z 11009KT 9999 FEW045",
                                rawTaf: "TAF ENGM 020500Z 0206/0306 12007KT",
                            },
                        ],
                        fetchedAt: "2026-12-02T11:02:00Z",
                    };
                }
                return null;
            });

        render(<RenderViewport monitorIndex={0} />);

        await waitFor(() => {
            expect(
                screen.getByText("Humidity 71% | Wind 16 km/h"),
            ).toBeInTheDocument();
        });

        expect(screen.getByTestId("corner-top-center")).toHaveTextContent(
            "2026-12-02",
        );
        expect(screen.getByTestId("corner-top-center")).toHaveTextContent(
            "15° / 12°",
        );
        expect(screen.getByTestId("corner-top-center")).toHaveTextContent(
            "ENGM",
        );
        expect(screen.getByTestId("corner-bottom-right")).toHaveTextContent(
            "Base: EUR",
        );
        expect(screen.getByAltText("Few Clouds")).toHaveAttribute(
            "src",
            "https://openweathermap.org/img/wn/02d@2x.png",
        );

        spy.mockRestore();
    });

    it("waits for background image load before notifying render ready and forwards cacheOnly", async () => {
        const mockConfig: AppConfig = {
            configVersion: 3,
            runOnStartup: false,
            closeToTray: true,
            theme: "light",
            pauseOnFullscreen: true,
            pauseOnBattery: true,
            pauseOnLock: true,
            intervals: { weatherMinutes: 10, currencyMinutes: 60 },
            weather: {
                apiKey: "k",
                city: "Oslo",
                units: "metric",
                corner: "top-right",
                backgroundImagePath: "",
                imageFit: "cover",
                enableMetar: false,
                enableTaf: false,
                airports: "",
            },
            currency: { baseCurrency: "EUR", targets: ["USD"] },
            monitors: [
                {
                    monitorIndex: 0,
                    widgets: ["weather"],
                    widgetPositions: [],
                    stackWidgets: true,
                    iconSafeMarginPx: 160,
                    backgroundImagePath: "https://example.com/wallpaper.png",
                },
            ],
        };

        const spy = vi
            .spyOn(appStore, "safeInvoke")
            .mockImplementation(async (cmd) => {
                if (cmd === "get_config") return mockConfig;
                if (cmd === "fetch_weather") {
                    return {
                        city: "Oslo",
                        units: "metric",
                        temp: 10,
                        condition: "Clear",
                        forecast: [],
                        aviation: [],
                        fetchedAt: "2026-12-02T11:02:00Z",
                    };
                }
                return null;
            });

        const { container } = render(
            <RenderViewport monitorIndex={0} cacheOnly />,
        );

        await waitFor(() => {
            expect(spy).toHaveBeenCalledWith("fetch_weather", {
                force: false,
                cacheOnly: true,
            });
        });

        const bgImg = container.querySelector(
            'img[src="https://example.com/wallpaper.png"]',
        ) as HTMLImageElement;
        expect(bgImg).toBeTruthy();

        // Must not notify ready before background image finishes loading.
        await new Promise((r) => setTimeout(r, 50));
        expect(spy).not.toHaveBeenCalledWith("notify_render_ready", {
            monitorIndex: 0,
        });

        // Fire load on both bg image and weather icon so readiness completes.
        Object.defineProperty(bgImg, "naturalWidth", { value: 1920 });
        bgImg.dispatchEvent(new Event("load"));
        const iconImg = container.querySelector(
            'img[src*="openweathermap.org"]',
        );
        iconImg?.dispatchEvent(new Event("load"));

        await waitFor(() => {
            expect(spy).toHaveBeenCalledWith("notify_render_ready", {
                monitorIndex: 0,
            });
        });

        spy.mockRestore();
    });
});
