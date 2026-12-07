import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { Sidebar, type TabId } from "@/components/layout/Sidebar";
import { TopHeader } from "@/components/layout/TopHeader";
import { UpdateBanner } from "@/components/layout/UpdateBanner";
import { LogsPanel } from "@/components/pages/LogsPanel";
import { MonitorWorkspace } from "@/components/pages/MonitorWorkspace";
import { ProviderSettings } from "@/components/pages/ProviderSettings";
import { isTauriRuntime, useUpdater } from "@/hooks/useUpdater";
import { safeInvoke, useAppStore } from "@/stores/appStore";
import type { AppConfig } from "@/types/config";

const DEFAULT_CONFIG: AppConfig = {
    configVersion: 3,
    runOnStartup: false,
    closeToTray: true,
    theme: "light",
    dateFormat: "FULL",
    timeFormat: "24h",
    pauseOnFullscreen: true,
    pauseOnBattery: true,
    pauseOnLock: true,
    intervals: {
        weatherMinutes: 30,
        currencyMinutes: 60,
    },
    weather: {
        apiKey: "",
        city: "London",
        units: "metric",
        corner: "top-right",
        backgroundImagePath: "",
        imageFit: "cover",
        enableMetar: false,
        enableTaf: false,
        airports: "",
    },
    currency: {
        baseCurrency: "USD",
        targets: ["EUR", "GBP", "JPY"],
    },
    backgroundImages: [],
    monitors: [
        {
            monitorIndex: 0,
            widgets: [],
            widgetPositions: [],
            stackWidgets: true,
            iconSafeMarginPx: 160,
            backgroundImagePath: "",
            imageFit: "cover",
        },
    ],
};

export function App() {
    const {
        theme,
        setTheme,
        config,
        monitors,
        loading,
        loadInitialState,
        saveConfig,
        setRunOnStartup,
    } = useAppStore();

    const [tab, setTab] = useState<TabId>("workspace");
    const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
    const [draft, setDraft] = useState<AppConfig>(DEFAULT_CONFIG);
    const [dirty, setDirty] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [appVersion, setAppVersion] = useState("0.0.1");
    const updater = useUpdater();

    useEffect(() => {
        void loadInitialState();
    }, [loadInitialState]);

    useEffect(() => {
        if (!isTauriRuntime()) {
            return;
        }
        void getVersion()
            .then((ver) => {
                if (ver) {
                    setAppVersion(ver);
                }
            })
            .catch(() => {});
    }, []);

    useEffect(() => {
        if (config) {
            setDraft(config);
            setDirty(false);
        }
    }, [config]);

    const handleDraftChange = (next: AppConfig) => {
        setDraft(next);
        setDirty(true);
        setSaveError(null);
    };

    const handleSaveAndApply = async () => {
        setSaving(true);
        setSaveError(null);
        const saved = await saveConfig({ ...draft, theme });
        if (saved) {
            await safeInvoke("refresh_wallpapers");
            setDirty(false);
        } else if (isTauriRuntime()) {
            setSaveError(
                useAppStore.getState().saveError ??
                    "Could not save settings. Check required fields and try again.",
            );
        }
        setSaving(false);
    };

    const handleToggleStartup = (enabled: boolean) => {
        setDraft((prev) => ({ ...prev, runOnStartup: enabled }));
        void setRunOnStartup(enabled);
    };

    return (
        <div className="flex h-screen w-screen bg-neutral-50 dark:bg-black text-ink dark:text-geist-foreground overflow-hidden">
            <Sidebar
                activeTab={tab}
                onSelectTab={setTab}
                collapsed={sidebarCollapsed}
                onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
                appVersion={appVersion}
            />

            <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
                <TopHeader
                    onRefresh={() => void safeInvoke("refresh_wallpapers")}
                    onSaveAndApply={() => void handleSaveAndApply()}
                    saving={saving}
                    dirty={dirty}
                    theme={theme}
                    onToggleTheme={() =>
                        setTheme(theme === "dark" ? "light" : "dark")
                    }
                    updater={updater}
                    appVersion={appVersion}
                />

                <UpdateBanner updater={updater} />

                {saveError && (
                    <div
                        role="alert"
                        className="mx-4 sm:mx-6 mt-3 px-3 py-2 rounded-sm border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300"
                    >
                        {saveError}
                    </div>
                )}

                <main className="flex-1 flex flex-col p-4 sm:p-6 w-full overflow-y-auto min-h-0">
                    {tab === "workspace" && (
                        <MonitorWorkspace
                            monitors={monitors}
                            draft={draft}
                            loading={loading}
                            onChange={handleDraftChange}
                        />
                    )}
                    {tab === "settings" && (
                        <ProviderSettings
                            draft={draft}
                            onChange={handleDraftChange}
                            onToggleStartup={handleToggleStartup}
                            updater={updater}
                            appVersion={appVersion}
                        />
                    )}
                    {tab === "logs" && <LogsPanel />}
                </main>
            </div>
        </div>
    );
}

export default App;
