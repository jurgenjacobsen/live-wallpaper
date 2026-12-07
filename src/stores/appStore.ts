import { invoke } from "@tauri-apps/api/core";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AppConfig, MonitorInfo } from "@/types/config";

export async function safeInvoke<T>(
    cmd: string,
    args?: Record<string, unknown>,
    onError?: (message: string) => void,
): Promise<T | null> {
    try {
        return await invoke<T>(cmd, args);
    } catch (err) {
        onError?.(err instanceof Error ? err.message : String(err));
        return null;
    }
}

interface AppState {
    theme: "light" | "dark";
    config: AppConfig | null;
    monitors: MonitorInfo[];
    paused: boolean;
    loading: boolean;
    saveError: string | null;
    setTheme: (theme: "light" | "dark") => void;
    loadInitialState: () => Promise<void>;
    saveConfig: (next: AppConfig) => Promise<AppConfig | null>;
    togglePaused: () => Promise<void>;
    setRunOnStartup: (enabled: boolean) => Promise<void>;
}

export const useAppStore = create<AppState>()(
    persist(
        (set, get) => ({
            theme: "light",
            config: null,
            monitors: [],
            paused: false,
            loading: false,
            saveError: null,
            setTheme: (theme) => {
                if (typeof document !== "undefined") {
                    document.documentElement.classList.toggle(
                        "dark",
                        theme === "dark",
                    );
                }
                set({ theme });
            },
            loadInitialState: async () => {
                set({ loading: true });
                const [config, monitors, paused] = await Promise.all([
                    safeInvoke<AppConfig>("get_config"),
                    safeInvoke<MonitorInfo[]>("get_monitors"),
                    safeInvoke<boolean>("get_paused"),
                ]);
                set({
                    config: config ?? get().config,
                    monitors: monitors ?? [],
                    paused: paused ?? false,
                    loading: false,
                });
            },
            saveConfig: async (next) => {
                set({ saveError: null });
                const saved = await safeInvoke<AppConfig>(
                    "save_config",
                    { newConfig: next },
                    (msg) => set({ saveError: msg }),
                );
                if (saved) {
                    set({ config: saved });
                }
                return saved;
            },
            togglePaused: async () => {
                const next = !get().paused;
                await safeInvoke("set_paused", { paused: next });
                set({ paused: next });
            },
            setRunOnStartup: async (enabled) => {
                const result = await safeInvoke<boolean>("set_run_on_startup", {
                    enabled,
                });
                const current = get().config;
                if (current) {
                    set({
                        config: {
                            ...current,
                            runOnStartup: result ?? enabled,
                        },
                    });
                }
            },
        }),
        {
            name: "live-wallpaper-store",
            partialize: (state) => ({ theme: state.theme }),
        },
    ),
);
