import { Download, RefreshCw, RotateCcw, X } from "lucide-react";
import { Button, Tooltip } from "@/components/ui";
import type { UseUpdaterResult } from "@/hooks/useUpdater";

function formatBytes(bytes: number): string {
    if (bytes < 1024 * 1024) {
        return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function UpdateBanner({ updater }: { updater: UseUpdaterResult }) {
    const {
        status,
        updateInfo,
        progress,
        error,
        manualCheck,
        dismissed,
        installUpdate,
        restartApp,
        dismissBanner,
        checkForUpdates,
    } = updater;

    if (dismissed) {
        return null;
    }

    const showBanner =
        status === "available" ||
        status === "downloading" ||
        status === "installing" ||
        status === "installed" ||
        (manualCheck && (status === "up-to-date" || status === "error"));

    if (!showBanner) {
        return null;
    }

    return (
        <div
            role="status"
            aria-live="polite"
            className="border-b border-[#ebebeb] dark:border-geist-hairline bg-brand-soft/60 dark:bg-geist-card px-6 py-2.5 flex items-center justify-between gap-4"
        >
            <div className="flex items-center gap-3 min-w-0">
                <div className="min-w-0">
                    {status === "available" && updateInfo && (
                        <div className="text-xs">
                            <span className="font-semibold text-ink dark:text-white">
                                Update available: v{updateInfo.version}
                            </span>
                            <span className="text-neutral-600 dark:text-geist-muted ml-2">
                                (current v{updateInfo.currentVersion})
                            </span>
                            {updateInfo.body && (
                                <p className="text-[11px] text-neutral-600 dark:text-geist-muted truncate mt-0.5">
                                    {updateInfo.body}
                                </p>
                            )}
                        </div>
                    )}

                    {status === "downloading" && (
                        <div className="text-xs space-y-1">
                            <div className="flex items-center gap-2">
                                <span className="font-medium text-ink dark:text-white">
                                    Downloading update
                                    {updateInfo
                                        ? ` v${updateInfo.version}`
                                        : ""}
                                    ...
                                </span>
                                <span className="tabular-nums text-[11px] text-neutral-600 dark:text-geist-muted">
                                    {progress.percent !== null
                                        ? `${progress.percent}%`
                                        : formatBytes(progress.downloaded)}
                                    {progress.total
                                        ? ` (${formatBytes(progress.downloaded)} / ${formatBytes(progress.total)})`
                                        : ""}
                                </span>
                            </div>
                            <div className="w-64 h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
                                <div
                                    className="h-full bg-brand-accent transition-all duration-150"
                                    style={{
                                        width: `${progress.percent ?? 15}%`,
                                    }}
                                />
                            </div>
                        </div>
                    )}

                    {status === "installing" && (
                        <span className="text-xs font-medium text-ink dark:text-white">
                            Installing update...
                        </span>
                    )}

                    {status === "installed" && (
                        <span className="text-xs font-medium text-ink dark:text-white">
                            Update installed. Restart Live Wallpaper to apply
                            the new version.
                        </span>
                    )}

                    {status === "up-to-date" && (
                        <span className="text-xs text-neutral-700 dark:text-neutral-300">
                            Live Wallpaper is up to date.
                        </span>
                    )}

                    {status === "error" && (
                        <span className="text-xs text-rose-600 dark:text-rose-400">
                            Update check failed: {error}
                        </span>
                    )}
                </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
                {status === "available" && (
                    <Button
                        variant="primary"
                        size="sm"
                        onClick={() => void installUpdate()}
                    >
                        <Download className="w-3.5 h-3.5" />
                        <span>Update Now</span>
                    </Button>
                )}

                {status === "installed" && (
                    <Button
                        variant="primary"
                        size="sm"
                        onClick={() => void restartApp()}
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restart Now</span>
                    </Button>
                )}

                {status === "error" && (
                    <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void checkForUpdates(true)}
                    >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry</span>
                    </Button>
                )}

                {status !== "downloading" && status !== "installing" && (
                    <Tooltip content="Dismiss">
                        <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Dismiss update notification"
                            onClick={dismissBanner}
                        >
                            <X className="w-3.5 h-3.5" />
                        </Button>
                    </Tooltip>
                )}
            </div>
        </div>
    );
}
