import { useState } from "react";
import {
    AppWindow,
    CloudSun,
    Coins,
    Download,
    Eye,
    EyeOff,
    Info,
    Plus,
    RefreshCw,
    RotateCcw,
    Settings,
} from "lucide-react";
import {
    Button,
    Checkbox,
    ConfirmDeleteButton,
    Select,
    Switch,
    Tooltip,
} from "@/components/ui";
import type { UseUpdaterResult } from "@/hooks/useUpdater";
import type { AppConfig, DateFormat, TimeFormat } from "@/types/config";

type SettingsTabId = "general" | "weather" | "currency" | "about";

const WEATHER_INTERVAL_PRESETS = [1, 5, 10, 15, 30, 60, 120];

function formatIntervalLabel(minutes: number): string {
    if (minutes === 60) return "Every 1 hour";
    if (minutes > 60 && minutes % 60 === 0) {
        return `Every ${minutes / 60} hours`;
    }
    return `Every ${minutes} min`;
}

const SETTINGS_SECTIONS: {
    id: SettingsTabId;
    label: string;
    shortLabel: string;
    description: string;
    icon: React.ComponentType<{ className?: string }>;
}[] = [
    {
        id: "general",
        label: "General & Power Behavior",
        shortLabel: "General",
        description: "Startup, system tray, date/time formats, and pause rules",
        icon: AppWindow,
    },
    {
        id: "weather",
        label: "Weather & Aviation",
        shortLabel: "Weather & Aviation",
        description:
            "OpenWeatherMap city, API key, METAR/TAF, and sync interval",
        icon: CloudSun,
    },
    {
        id: "currency",
        label: "Currency Rates",
        shortLabel: "Currency",
        description: "Base currency and target exchange rate pairs",
        icon: Coins,
    },
    {
        id: "about",
        label: "About & Updates",
        shortLabel: "About & Updates",
        description: "Version details and application updates",
        icon: Info,
    },
];

const SECTION_CARD_CLASS =
    "bg-white dark:bg-geist-surface border border-neutral-200 dark:border-geist-hairline rounded-sm divide-y divide-neutral-200 dark:divide-geist-hairline shadow-xs";
const ROW_CLASS =
    "p-4 sm:p-5 flex flex-col @xl:flex-row @xl:items-center justify-between gap-3 @xl:gap-6";

function SettingRow({
    title,
    description,
    children,
}: {
    title: string;
    description: string;
    children: React.ReactNode;
}) {
    return (
        <div className={ROW_CLASS}>
            <div className="space-y-1 max-w-xl min-w-0">
                <h3 className="text-xs sm:text-sm font-medium text-neutral-900 dark:text-white">
                    {title}
                </h3>
                <p className="text-xs text-neutral-500 dark:text-geist-muted leading-relaxed">
                    {description}
                </p>
            </div>
            <div className="w-full @xl:w-auto @xl:shrink-0 min-w-0 flex items-center">
                {children}
            </div>
        </div>
    );
}

export function ProviderSettings({
    draft,
    onChange,
    onToggleStartup,
    updater,
    appVersion,
}: {
    draft: AppConfig;
    onChange: (next: AppConfig) => void;
    onToggleStartup: (enabled: boolean) => void;
    updater?: UseUpdaterResult;
    appVersion?: string;
}) {
    const [activeSection, setActiveSection] =
        useState<SettingsTabId>("general");
    const [showApiKey, setShowApiKey] = useState(false);

    const activeSectionObj =
        SETTINGS_SECTIONS.find((s) => s.id === activeSection) ??
        SETTINGS_SECTIONS[0];
    const ActiveSectionIcon = activeSectionObj.icon;

    return (
        <div className="flex-1 flex flex-col min-h-0 space-y-4 select-none">
            {/* Page Header */}
            <div className="flex items-center gap-3 pb-4 border-b border-neutral-200 dark:border-geist-hairline">
                <div className="p-2 rounded-sm bg-neutral-100 dark:bg-geist-card border border-neutral-200 dark:border-geist-hairline">
                    <Settings className="w-5 h-5 text-neutral-500 dark:text-neutral-300" />
                </div>
                <div>
                    <h1 className="text-base font-semibold text-neutral-900 dark:text-white tracking-tight">
                        Settings & Preferences
                    </h1>
                    <p className="text-xs text-neutral-500 dark:text-geist-muted mt-0.5">
                        Configure startup behavior, date formats, weather feeds,
                        and currency pairs
                    </p>
                </div>
            </div>

            {/* Split Master-Detail Layout */}
            <div className="flex-1 flex flex-col lg:flex-row min-h-0 border border-neutral-200 dark:border-geist-hairline rounded-sm overflow-hidden bg-white dark:bg-geist-surface shadow-xs">
                {/* Left Sub-Sidebar */}
                <div className="w-full lg:w-64 border-b lg:border-b-0 lg:border-r border-neutral-200 dark:border-geist-hairline flex flex-col bg-neutral-50/60 dark:bg-[#0c0c0c] shrink-0">
                    <div className="hidden lg:block px-3 py-2 border-b border-neutral-200 dark:border-geist-hairline">
                        <span className="text-xs font-medium uppercase text-neutral-400 dark:text-neutral-500 px-1">
                            Configuration Sections
                        </span>
                    </div>

                    <nav
                        aria-label="Settings sections"
                        className="flex items-center justify-between lg:items-stretch lg:justify-start lg:flex-col lg:overflow-y-auto p-2 gap-1 lg:space-y-1 lg:gap-0"
                    >
                        {SETTINGS_SECTIONS.map((sec) => {
                            const Icon = sec.icon;
                            const isActive = activeSection === sec.id;
                            return (
                                <button
                                    key={sec.id}
                                    type="button"
                                    aria-label={sec.shortLabel}
                                    title={sec.shortLabel}
                                    onClick={() => setActiveSection(sec.id)}
                                    className={`lg:w-full flex items-center justify-center lg:justify-start gap-3 p-2 lg:p-2.5 rounded-sm text-left transition-colors cursor-pointer ${
                                        isActive
                                            ? "bg-white dark:bg-geist-surface text-neutral-900 dark:text-white shadow-xs border border-neutral-200/80 dark:border-geist-hairline font-medium"
                                            : "text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100/70 dark:hover:bg-[#161616] border border-transparent"
                                    }`}
                                >
                                    <div
                                        className={`w-8 h-8 flex items-center justify-center rounded-sm shrink-0 ${
                                            isActive
                                                ? "bg-neutral-900 text-white dark:bg-white dark:text-black shadow-xs"
                                                : "bg-neutral-200/60 dark:bg-neutral-800 text-neutral-500 dark:text-neutral-400"
                                        }`}
                                    >
                                        <Icon className="w-4 h-4" />
                                    </div>
                                    <div className="hidden lg:block min-w-0 flex-1">
                                        <div className="text-xs font-medium truncate">
                                            {sec.shortLabel}
                                        </div>
                                        <p className="text-[11px] text-neutral-400 dark:text-neutral-500 line-clamp-1 mt-0.5 leading-snug">
                                            {sec.description}
                                        </p>
                                    </div>
                                </button>
                            );
                        })}
                    </nav>
                </div>

                {/* Right Section Content Pane */}
                <div className="@container flex-1 min-w-0 overflow-y-auto p-4 sm:p-6 bg-white dark:bg-geist-surface select-text">
                    <div className="w-full space-y-6">
                        <div className="flex items-center gap-3 pb-4 border-b border-neutral-200 dark:border-geist-hairline">
                            <div className="p-2 rounded-sm bg-neutral-100 dark:bg-geist-card border border-neutral-200 dark:border-geist-hairline text-neutral-700 dark:text-neutral-300">
                                <ActiveSectionIcon className="w-5 h-5" />
                            </div>
                            <div>
                                <h2 className="text-sm sm:text-base font-semibold text-neutral-900 dark:text-white tracking-tight">
                                    {activeSectionObj.label}
                                </h2>
                                <p className="text-xs text-neutral-500 dark:text-geist-muted mt-0.5">
                                    {activeSectionObj.description}
                                </p>
                            </div>
                        </div>

                        {activeSection === "general" && (
                            <div className={SECTION_CARD_CLASS}>
                                <SettingRow
                                    title="Date Format"
                                    description="Choose how dates appear on wallpaper widgets and forecast rows."
                                >
                                    <Select<DateFormat>
                                        ariaLabel="Date Format"
                                        className="w-full @xl:w-48"
                                        value={draft.dateFormat ?? "FULL"}
                                        onChange={(val) =>
                                            onChange({
                                                ...draft,
                                                dateFormat: val,
                                            })
                                        }
                                        options={[
                                            {
                                                value: "FULL",
                                                label: "Thursday, 03 December",
                                            },
                                            {
                                                value: "DD-MM-YYYY",
                                                label: "DD-MM-YYYY",
                                            },
                                            {
                                                value: "YYYY-MM-DD",
                                                label: "YYYY-MM-DD",
                                            },
                                        ]}
                                    />
                                </SettingRow>
                                <SettingRow
                                    title="Time Format"
                                    description="Display widget timestamps in 24-hour or 12-hour clock format."
                                >
                                    <Select<TimeFormat>
                                        ariaLabel="Time Format"
                                        className="w-full @xl:w-48"
                                        value={draft.timeFormat ?? "24h"}
                                        onChange={(val) =>
                                            onChange({
                                                ...draft,
                                                timeFormat: val,
                                            })
                                        }
                                        options={[
                                            {
                                                value: "24h",
                                                label: "24-hour (22:30)",
                                            },
                                            {
                                                value: "12h",
                                                label: "12-hour (10:30 PM)",
                                            },
                                        ]}
                                    />
                                </SettingRow>
                                <SettingRow
                                    title="Run on System Startup"
                                    description="Automatically launch Live Wallpaper in the background when you sign in."
                                >
                                    <Switch
                                        ariaLabel="Run Live Wallpaper on system startup"
                                        checked={draft.runOnStartup}
                                        onChange={onToggleStartup}
                                    />
                                </SettingRow>
                                <SettingRow
                                    title="Close to System Tray"
                                    description="Minimize the Settings window to the system tray instead of exiting the background engine."
                                >
                                    <Switch
                                        ariaLabel="Close window to system tray"
                                        checked={draft.closeToTray}
                                        onChange={(checked) =>
                                            onChange({
                                                ...draft,
                                                closeToTray: checked,
                                            })
                                        }
                                    />
                                </SettingRow>
                                <SettingRow
                                    title="Pause on Fullscreen App"
                                    description="Suspend wallpaper captures automatically while a fullscreen game or media player is focused."
                                >
                                    <Switch
                                        ariaLabel="Pause when fullscreen app is active"
                                        checked={draft.pauseOnFullscreen}
                                        onChange={(checked) =>
                                            onChange({
                                                ...draft,
                                                pauseOnFullscreen: checked,
                                            })
                                        }
                                    />
                                </SettingRow>
                                <SettingRow
                                    title="Pause on Battery Saver"
                                    description="Conserve battery by skipping scheduled updates while OS power saver mode is active."
                                >
                                    <Switch
                                        ariaLabel="Pause on battery saver"
                                        checked={draft.pauseOnBattery}
                                        onChange={(checked) =>
                                            onChange({
                                                ...draft,
                                                pauseOnBattery: checked,
                                            })
                                        }
                                    />
                                </SettingRow>
                                <SettingRow
                                    title="Pause When Workstation is Locked"
                                    description="Pause wallpaper rendering while your desktop session is locked."
                                >
                                    <Switch
                                        ariaLabel="Pause when workstation is locked"
                                        checked={draft.pauseOnLock}
                                        onChange={(checked) =>
                                            onChange({
                                                ...draft,
                                                pauseOnLock: checked,
                                            })
                                        }
                                    />
                                </SettingRow>
                            </div>
                        )}

                        {activeSection === "weather" && (
                            <div className={SECTION_CARD_CLASS}>
                                <SettingRow
                                    title="City & Units"
                                    description="Location and temperature/wind measurement units for OpenWeatherMap."
                                >
                                    <div className="flex flex-wrap @sm:flex-nowrap items-center gap-2 w-full @xl:w-72">
                                        <input
                                            type="text"
                                            placeholder="City"
                                            value={draft.weather.city}
                                            onChange={(e) =>
                                                onChange({
                                                    ...draft,
                                                    weather: {
                                                        ...draft.weather,
                                                        city: e.target.value,
                                                    },
                                                })
                                            }
                                            className="flex-1 min-w-30 h-8 px-2.5 rounded-sm border border-[#ebebeb] dark:border-geist-hairline bg-white dark:bg-geist-surface text-xs"
                                        />
                                        <Select<"metric" | "imperial">
                                            ariaLabel="Weather Units"
                                            className="w-32 shrink-0"
                                            value={draft.weather.units}
                                            onChange={(val) =>
                                                onChange({
                                                    ...draft,
                                                    weather: {
                                                        ...draft.weather,
                                                        units: val,
                                                    },
                                                })
                                            }
                                            options={[
                                                {
                                                    value: "metric",
                                                    label: "Metric",
                                                },
                                                {
                                                    value: "imperial",
                                                    label: "Imperial",
                                                },
                                            ]}
                                        />
                                    </div>
                                </SettingRow>
                                <SettingRow
                                    title="OpenWeatherMap API Key"
                                    description="Personal API key used to fetch current conditions and 5-day forecasts."
                                >
                                    <div className="relative w-full @xl:w-72">
                                        <input
                                            type={
                                                showApiKey ? "text" : "password"
                                            }
                                            placeholder="OpenWeatherMap API key"
                                            value={draft.weather.apiKey}
                                            onChange={(e) =>
                                                onChange({
                                                    ...draft,
                                                    weather: {
                                                        ...draft.weather,
                                                        apiKey: e.target.value,
                                                    },
                                                })
                                            }
                                            className="w-full h-8 pl-2.5 pr-8 rounded-sm border border-[#ebebeb] dark:border-geist-hairline bg-white dark:bg-geist-surface text-xs"
                                        />
                                        <Tooltip
                                            content={
                                                showApiKey
                                                    ? "Hide API key"
                                                    : "Show API key"
                                            }
                                            placement="bottom"
                                        >
                                            <button
                                                type="button"
                                                aria-label={
                                                    showApiKey
                                                        ? "Hide API key"
                                                        : "Show API key"
                                                }
                                                onClick={() =>
                                                    setShowApiKey((v) => !v)
                                                }
                                                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-xs text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
                                            >
                                                {showApiKey ? (
                                                    <EyeOff className="w-3.5 h-3.5" />
                                                ) : (
                                                    <Eye className="w-3.5 h-3.5" />
                                                )}
                                            </button>
                                        </Tooltip>
                                    </div>
                                </SettingRow>
                                <div className="p-4 sm:p-5 space-y-3">
                                    <div className="flex flex-col @xl:flex-row @xl:items-center justify-between gap-3">
                                        <div className="space-y-1 max-w-xl">
                                            <h3 className="text-xs sm:text-sm font-medium text-neutral-900 dark:text-white">
                                                Aviation Weather (METAR / TAF)
                                            </h3>
                                            <p className="text-xs text-neutral-500 dark:text-geist-muted leading-relaxed">
                                                Enable ICAO METAR and TAF
                                                reports from
                                                aviationweather.gov.
                                            </p>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-3 shrink-0">
                                            <Checkbox
                                                checked={
                                                    draft.weather.enableMetar
                                                }
                                                onChange={(checked) =>
                                                    onChange({
                                                        ...draft,
                                                        weather: {
                                                            ...draft.weather,
                                                            enableMetar:
                                                                checked,
                                                        },
                                                    })
                                                }
                                                label="METAR"
                                            />
                                            <Checkbox
                                                checked={
                                                    draft.weather.enableTaf
                                                }
                                                onChange={(checked) =>
                                                    onChange({
                                                        ...draft,
                                                        weather: {
                                                            ...draft.weather,
                                                            enableTaf: checked,
                                                        },
                                                    })
                                                }
                                                label="TAF"
                                            />
                                            <Button
                                                variant="secondary"
                                                size="sm"
                                                onClick={() => {
                                                    const current = draft
                                                        .weather.airports
                                                        ? draft.weather.airports.split(
                                                              ",",
                                                          )
                                                        : [""];
                                                    onChange({
                                                        ...draft,
                                                        weather: {
                                                            ...draft.weather,
                                                            airports: [
                                                                ...current,
                                                                "",
                                                            ].join(","),
                                                        },
                                                    });
                                                }}
                                            >
                                                <Plus className="w-3.5 h-3.5" />
                                                <span>Add Airport</span>
                                            </Button>
                                        </div>
                                    </div>
                                    <div className="space-y-2 pt-1">
                                        {(draft.weather.airports
                                            ? draft.weather.airports.split(",")
                                            : [""]
                                        ).map((airport, idx, arr) => (
                                            <div
                                                key={idx}
                                                className="flex items-center gap-2"
                                            >
                                                <input
                                                    type="text"
                                                    aria-label={`Airport ICAO ${idx + 1}`}
                                                    placeholder="ICAO (e.g. EGLL)"
                                                    value={airport}
                                                    onChange={(e) => {
                                                        const next = [...arr];
                                                        next[idx] =
                                                            e.target.value
                                                                .trim()
                                                                .toUpperCase();
                                                        onChange({
                                                            ...draft,
                                                            weather: {
                                                                ...draft.weather,
                                                                airports:
                                                                    next.join(
                                                                        ",",
                                                                    ),
                                                            },
                                                        });
                                                    }}
                                                    className="flex-1 h-8 px-2.5 rounded-sm border border-[#ebebeb] dark:border-geist-hairline bg-white dark:bg-geist-surface text-xs"
                                                />
                                                {arr.length > 1 && (
                                                    <ConfirmDeleteButton
                                                        title={
                                                            airport
                                                                ? `Remove ${airport}`
                                                                : `Remove airport ${idx + 1}`
                                                        }
                                                        tooltipPlacement="bottom"
                                                        onConfirm={() => {
                                                            const next =
                                                                arr.filter(
                                                                    (_, i) =>
                                                                        i !==
                                                                        idx,
                                                                );
                                                            onChange({
                                                                ...draft,
                                                                weather: {
                                                                    ...draft.weather,
                                                                    airports:
                                                                        next.join(
                                                                            ",",
                                                                        ),
                                                                },
                                                            });
                                                        }}
                                                    />
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                                <SettingRow
                                    title="Update Interval"
                                    description="How often weather and aviation data are refreshed before re-rendering wallpapers."
                                >
                                    <Select<number>
                                        ariaLabel="Weather Update Interval"
                                        className="w-full @xl:w-40"
                                        value={draft.intervals.weatherMinutes}
                                        onChange={(val) =>
                                            onChange({
                                                ...draft,
                                                intervals: {
                                                    ...draft.intervals,
                                                    weatherMinutes: val,
                                                },
                                            })
                                        }
                                        options={(WEATHER_INTERVAL_PRESETS.includes(
                                            draft.intervals.weatherMinutes,
                                        )
                                            ? WEATHER_INTERVAL_PRESETS
                                            : [
                                                  ...WEATHER_INTERVAL_PRESETS,
                                                  draft.intervals
                                                      .weatherMinutes,
                                              ].sort((a, b) => a - b)
                                        ).map((mins) => ({
                                            value: mins,
                                            label: formatIntervalLabel(mins),
                                        }))}
                                    />
                                </SettingRow>
                            </div>
                        )}

                        {activeSection === "currency" && (
                            <div className={SECTION_CARD_CLASS}>
                                <SettingRow
                                    title="Base Currency"
                                    description="Primary ISO 4217 currency code used as the reference rate (e.g. EUR, USD)."
                                >
                                    <input
                                        type="text"
                                        placeholder="Base currency (e.g. EUR)"
                                        value={draft.currency.baseCurrency}
                                        onChange={(e) =>
                                            onChange({
                                                ...draft,
                                                currency: {
                                                    ...draft.currency,
                                                    baseCurrency:
                                                        e.target.value.toUpperCase(),
                                                },
                                            })
                                        }
                                        className="w-full @xl:w-48 h-8 px-2.5 rounded-sm border border-[#ebebeb] dark:border-geist-hairline bg-white dark:bg-geist-surface text-xs"
                                    />
                                </SettingRow>
                                <div className="p-4 sm:p-5 space-y-3">
                                    <div className="flex flex-col @xl:flex-row @xl:items-center justify-between gap-3">
                                        <div className="space-y-1 max-w-xl">
                                            <h3 className="text-xs sm:text-sm font-medium text-neutral-900 dark:text-white">
                                                Target Currencies
                                            </h3>
                                            <p className="text-xs text-neutral-500 dark:text-geist-muted leading-relaxed">
                                                Exchange rates and 7-day trend
                                                sparklines displayed in the
                                                Currency widget.
                                            </p>
                                        </div>
                                        <Button
                                            variant="secondary"
                                            size="sm"
                                            className="shrink-0 self-start sm:self-center"
                                            onClick={() =>
                                                onChange({
                                                    ...draft,
                                                    currency: {
                                                        ...draft.currency,
                                                        targets: [
                                                            ...draft.currency
                                                                .targets,
                                                            "",
                                                        ],
                                                    },
                                                })
                                            }
                                        >
                                            <Plus className="w-3.5 h-3.5" />
                                            <span>Add Currency</span>
                                        </Button>
                                    </div>
                                    <div className="space-y-2 pt-1">
                                        {draft.currency.targets.map(
                                            (target, idx) => (
                                                <div
                                                    key={idx}
                                                    className="flex items-center gap-2"
                                                >
                                                    <input
                                                        type="text"
                                                        aria-label={`Target currency ${idx + 1}`}
                                                        placeholder="Currency code (e.g. EUR)"
                                                        value={target}
                                                        onChange={(e) => {
                                                            const next = [
                                                                ...draft
                                                                    .currency
                                                                    .targets,
                                                            ];
                                                            next[idx] =
                                                                e.target.value
                                                                    .trim()
                                                                    .toUpperCase();
                                                            onChange({
                                                                ...draft,
                                                                currency: {
                                                                    ...draft.currency,
                                                                    targets:
                                                                        next,
                                                                },
                                                            });
                                                        }}
                                                        className="flex-1 h-8 px-2.5 rounded-sm border border-[#ebebeb] dark:border-geist-hairline bg-white dark:bg-geist-surface text-xs"
                                                    />
                                                    {draft.currency.targets
                                                        .length > 1 && (
                                                        <ConfirmDeleteButton
                                                            title={
                                                                target
                                                                    ? `Remove ${target}`
                                                                    : `Remove currency ${idx + 1}`
                                                            }
                                                            tooltipPlacement="bottom"
                                                            onConfirm={() => {
                                                                const next =
                                                                    draft.currency.targets.filter(
                                                                        (
                                                                            _,
                                                                            i,
                                                                        ) =>
                                                                            i !==
                                                                            idx,
                                                                    );
                                                                onChange({
                                                                    ...draft,
                                                                    currency: {
                                                                        ...draft.currency,
                                                                        targets:
                                                                            next,
                                                                    },
                                                                });
                                                            }}
                                                        />
                                                    )}
                                                </div>
                                            ),
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeSection === "about" && (
                            <div className={SECTION_CARD_CLASS}>
                                <div className={ROW_CLASS}>
                                    <div className="space-y-1 max-w-xl">
                                        <h3 className="text-xs sm:text-sm font-medium text-neutral-900 dark:text-white">
                                            Live Wallpaper v
                                            {appVersion ?? "0.0.1"}
                                        </h3>
                                        <p className="text-xs text-neutral-500 dark:text-geist-muted leading-relaxed">
                                            {updater?.status === "up-to-date" &&
                                                "You are on the latest release."}
                                            {updater?.status === "available" &&
                                                updater.updateInfo &&
                                                `Version ${updater.updateInfo.version} is available.`}
                                            {updater?.status === "checking" &&
                                                "Checking GitHub Releases..."}
                                            {updater?.status ===
                                                "downloading" &&
                                                `Downloading${updater.progress.percent !== null ? ` (${updater.progress.percent}%)` : "..."}`}
                                            {updater?.status === "installing" &&
                                                "Installing update..."}
                                            {updater?.status === "installed" &&
                                                "Update installed. Restart to apply."}
                                            {updater?.status === "error" &&
                                                updater.error}
                                            {(!updater ||
                                                updater.status === "idle") &&
                                                "Check GitHub Releases for newer desktop builds."}
                                        </p>
                                    </div>
                                    {updater && (
                                        <div className="shrink-0 flex flex-wrap items-center gap-2">
                                            {updater.status === "available" && (
                                                <Button
                                                    variant="primary"
                                                    size="sm"
                                                    onClick={() =>
                                                        void updater.installUpdate()
                                                    }
                                                >
                                                    <Download className="w-3.5 h-3.5" />
                                                    <span>
                                                        Install v
                                                        {
                                                            updater.updateInfo
                                                                ?.version
                                                        }
                                                    </span>
                                                </Button>
                                            )}
                                            {updater.status === "installed" && (
                                                <Button
                                                    variant="primary"
                                                    size="sm"
                                                    onClick={() =>
                                                        void updater.restartApp()
                                                    }
                                                >
                                                    <RotateCcw className="w-3.5 h-3.5" />
                                                    <span>Restart Now</span>
                                                </Button>
                                            )}
                                            <Button
                                                variant="secondary"
                                                size="sm"
                                                disabled={
                                                    updater.status ===
                                                        "checking" ||
                                                    updater.status ===
                                                        "downloading" ||
                                                    updater.status ===
                                                        "installing"
                                                }
                                                onClick={() =>
                                                    void updater.checkForUpdates(
                                                        true,
                                                    )
                                                }
                                            >
                                                <RefreshCw
                                                    className={`w-3.5 h-3.5 ${updater.status === "checking" ? "animate-spin" : ""}`}
                                                />
                                                <span>Check for Updates</span>
                                            </Button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
