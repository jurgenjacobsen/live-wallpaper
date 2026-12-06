import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
    check,
    type DownloadEvent,
    type Update,
} from "@tauri-apps/plugin-updater";
import { safeInvoke } from "@/stores/appStore";

export type UpdaterStatus =
    | "idle"
    | "checking"
    | "available"
    | "up-to-date"
    | "downloading"
    | "installing"
    | "installed"
    | "error";

export interface UpdateMetadata {
    version: string;
    currentVersion: string;
    date?: string;
    body?: string;
}

export interface UpdateProgress {
    downloaded: number;
    total: number | null;
    percent: number | null;
}

export interface UseUpdaterResult {
    status: UpdaterStatus;
    updateInfo: UpdateMetadata | null;
    progress: UpdateProgress;
    error: string | null;
    manualCheck: boolean;
    dismissed: boolean;
    checkForUpdates: (manual?: boolean) => Promise<void>;
    installUpdate: () => Promise<void>;
    restartApp: () => Promise<void>;
    dismissBanner: () => void;
}

const INITIAL_PROGRESS: UpdateProgress = {
    downloaded: 0,
    total: null,
    percent: null,
};

export function isTauriRuntime(): boolean {
    return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function formatUpdaterError(err: unknown): string {
    if (err instanceof Error && err.message) {
        return err.message;
    }
    if (typeof err === "string" && err.length > 0) {
        return err;
    }
    return "Failed to check for updates.";
}

export function useUpdater(): UseUpdaterResult {
    const [status, setStatus] = useState<UpdaterStatus>("idle");
    const [updateInfo, setUpdateInfo] = useState<UpdateMetadata | null>(null);
    const [progress, setProgress] = useState<UpdateProgress>(INITIAL_PROGRESS);
    const [error, setError] = useState<string | null>(null);
    const [manualCheck, setManualCheck] = useState(false);
    const [dismissed, setDismissed] = useState(false);

    const updateRef = useRef<Update | null>(null);
    const checkingRef = useRef(false);

    const releaseHeldUpdate = useCallback(async () => {
        const current = updateRef.current;
        if (current) {
            updateRef.current = null;
            try {
                await current.close();
            } catch {
                // Ignore resource cleanup errors if already closed
            }
        }
    }, []);

    const checkForUpdates = useCallback(
        async (manual = false) => {
            if (checkingRef.current || !isTauriRuntime()) {
                return;
            }
            checkingRef.current = true;
            setManualCheck(manual);
            setError(null);
            setStatus("checking");
            if (manual) {
                setDismissed(false);
            }

            try {
                await releaseHeldUpdate();
                const update = await check();
                if (update) {
                    updateRef.current = update;
                    setUpdateInfo({
                        version: update.version,
                        currentVersion: update.currentVersion,
                        date: update.date,
                        body: update.body,
                    });
                    setProgress(INITIAL_PROGRESS);
                    setDismissed(false);
                    setStatus("available");
                } else {
                    setUpdateInfo(null);
                    setStatus("up-to-date");
                }
            } catch (err) {
                setError(formatUpdaterError(err));
                setStatus("error");
            } finally {
                checkingRef.current = false;
            }
        },
        [releaseHeldUpdate],
    );

    const installUpdate = useCallback(async () => {
        const update = updateRef.current;
        if (!update) {
            return;
        }

        setError(null);
        setProgress(INITIAL_PROGRESS);
        setStatus("downloading");

        let totalBytes: number | null = null;
        let downloadedBytes = 0;

        try {
            await update.downloadAndInstall((event: DownloadEvent) => {
                if (event.event === "Started") {
                    totalBytes = event.data.contentLength ?? null;
                    downloadedBytes = 0;
                    setProgress({
                        downloaded: 0,
                        total: totalBytes,
                        percent: totalBytes ? 0 : null,
                    });
                } else if (event.event === "Progress") {
                    downloadedBytes += event.data.chunkLength;
                    const percent =
                        totalBytes && totalBytes > 0
                            ? Math.min(
                                  100,
                                  Math.round(
                                      (downloadedBytes / totalBytes) * 100,
                                  ),
                              )
                            : null;
                    setProgress({
                        downloaded: downloadedBytes,
                        total: totalBytes,
                        percent,
                    });
                } else if (event.event === "Finished") {
                    setProgress((prev) => ({
                        ...prev,
                        percent: 100,
                    }));
                    setStatus("installing");
                }
            });

            await releaseHeldUpdate();
            setStatus("installed");
        } catch (err) {
            setError(formatUpdaterError(err));
            setStatus("error");
        }
    }, [releaseHeldUpdate]);

    const restartApp = useCallback(async () => {
        await safeInvoke("restart_app");
    }, []);

    const dismissBanner = useCallback(() => {
        setDismissed(true);
    }, []);

    useEffect(() => {
        if (!isTauriRuntime()) {
            return;
        }

        void checkForUpdates(false);

        let active = true;
        let unlisten: (() => void) | null = null;

        void listen("updater://check-requested", () => {
            if (active) {
                void checkForUpdates(true);
            }
        }).then((fn) => {
            if (active) {
                unlisten = fn;
            } else {
                fn();
            }
        });

        return () => {
            active = false;
            if (unlisten) {
                unlisten();
            }
            void releaseHeldUpdate();
        };
    }, [checkForUpdates, releaseHeldUpdate]);

    return {
        status,
        updateInfo,
        progress,
        error,
        manualCheck,
        dismissed,
        checkForUpdates,
        installUpdate,
        restartApp,
        dismissBanner,
    };
}
