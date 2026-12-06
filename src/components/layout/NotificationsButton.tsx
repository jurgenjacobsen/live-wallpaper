import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
    Bell,
    CheckCircle2,
    Download,
    RefreshCw,
    RotateCcw,
} from "lucide-react";
import { Button, Tooltip } from "@/components/ui";
import { CHANGELOG } from "@/data/changelog";
import type { UseUpdaterResult } from "@/hooks/useUpdater";

export function NotificationsButton({
    updater,
    appVersion,
}: {
    updater: UseUpdaterResult;
    appVersion: string;
}) {
    const [isOpen, setIsOpen] = useState(false);
    const [coords, setCoords] = useState<{ top: number; right: number }>({
        top: 0,
        right: 0,
    });
    const containerRef = useRef<HTMLDivElement>(null);
    const popoverRef = useRef<HTMLDivElement>(null);

    const {
        status,
        updateInfo,
        progress,
        error,
        checkForUpdates,
        installUpdate,
        restartApp,
    } = updater;

    const hasUpdateNotification =
        status === "available" ||
        status === "downloading" ||
        status === "installing" ||
        status === "installed";

    const updatePosition = useCallback(() => {
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return;
        setCoords({
            top: rect.bottom + 6,
            right: Math.max(8, window.innerWidth - rect.right),
        });
    }, []);

    useEffect(() => {
        if (!isOpen) return;
        updatePosition();
        const handleOutside = (e: MouseEvent) => {
            const target = e.target as Node;
            if (
                containerRef.current &&
                !containerRef.current.contains(target) &&
                (!popoverRef.current || !popoverRef.current.contains(target))
            ) {
                setIsOpen(false);
            }
        };
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                setIsOpen(false);
            }
        };
        document.addEventListener("mousedown", handleOutside);
        document.addEventListener("keydown", handleKey);
        window.addEventListener("resize", updatePosition);
        window.addEventListener("scroll", updatePosition, true);
        return () => {
            document.removeEventListener("mousedown", handleOutside);
            document.removeEventListener("keydown", handleKey);
            window.removeEventListener("resize", updatePosition);
            window.removeEventListener("scroll", updatePosition, true);
        };
    }, [isOpen, updatePosition]);

    return (
        <div ref={containerRef} className="relative">
            <Tooltip
                content={
                    hasUpdateNotification
                        ? "Update available & changelog"
                        : "Updates & changelog"
                }
                disabled={isOpen}
                placement="bottom"
            >
                <Button
                    variant="outline"
                    size="icon"
                    aria-label="Notifications and changelog"
                    aria-expanded={isOpen}
                    onClick={() => setIsOpen((v) => !v)}
                    className="relative"
                >
                    <Bell className="w-3.5 h-3.5 shrink-0" />
                    {hasUpdateNotification && (
                        <span
                            data-testid="update-notification-dot"
                            className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-brand-accent ring-2 ring-white dark:ring-black"
                        />
                    )}
                </Button>
            </Tooltip>

            {isOpen &&
                createPortal(
                    <div
                        ref={popoverRef}
                        role="dialog"
                        aria-label="Notifications and changelog"
                        style={{ top: coords.top, right: coords.right }}
                        className="fixed z-9999 w-80 sm:w-96 bg-white dark:bg-[#161616] border border-neutral-200 dark:border-[#2a2a2a] rounded-sm shadow-xl text-left text-neutral-900 dark:text-neutral-100 select-none overflow-hidden"
                    >
                        <div className="px-3.5 py-2.5 border-b border-neutral-200 dark:border-[#242424] flex items-center justify-between gap-2">
                            <div>
                                <h3 className="text-xs font-semibold tracking-tight">
                                    Updates & Changelog
                                </h3>
                                <p className="text-[11px] text-neutral-500 dark:text-geist-muted tabular-nums">
                                    Current version v{appVersion}
                                </p>
                            </div>
                            <Button
                                variant="ghost"
                                size="sm"
                                disabled={
                                    status === "checking" ||
                                    status === "downloading" ||
                                    status === "installing"
                                }
                                onClick={() => void checkForUpdates(true)}
                            >
                                <RefreshCw
                                    className={`w-3 h-3 ${status === "checking" ? "animate-spin" : ""}`}
                                />
                                <span>
                                    {status === "checking"
                                        ? "Checking..."
                                        : "Check"}
                                </span>
                            </Button>
                        </div>

                        <div className="px-3.5 py-3 border-b border-neutral-200 dark:border-[#242424] bg-neutral-50/80 dark:bg-[#121212]">
                            {status === "available" && updateInfo && (
                                <div className="space-y-2">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <p className="text-xs font-semibold text-ink dark:text-white">
                                                Update available: v
                                                {updateInfo.version}
                                            </p>
                                            {updateInfo.date && (
                                                <p className="text-[10px] text-neutral-500 dark:text-geist-muted">
                                                    {updateInfo.date}
                                                </p>
                                            )}
                                        </div>
                                        <Button
                                            variant="primary"
                                            size="sm"
                                            onClick={() => void installUpdate()}
                                        >
                                            <Download className="w-3 h-3" />
                                            <span>Update Now</span>
                                        </Button>
                                    </div>
                                    {updateInfo.body && (
                                        <p className="text-[11px] text-neutral-600 dark:text-neutral-300 whitespace-pre-line leading-relaxed">
                                            {updateInfo.body}
                                        </p>
                                    )}
                                </div>
                            )}

                            {status === "downloading" && (
                                <div className="space-y-1.5">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="font-medium">
                                            Downloading update
                                            {updateInfo
                                                ? ` v${updateInfo.version}`
                                                : ""}
                                            ...
                                        </span>
                                        <span className="tabular-nums text-[11px] text-neutral-500 dark:text-geist-muted">
                                            {progress.percent !== null
                                                ? `${progress.percent}%`
                                                : "..."}
                                        </span>
                                    </div>
                                    <div className="w-full h-1.5 rounded-full bg-neutral-200 dark:bg-neutral-800 overflow-hidden">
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
                                <p className="text-xs font-medium">
                                    Installing update...
                                </p>
                            )}

                            {status === "installed" && (
                                <div className="flex items-center justify-between gap-2">
                                    <p className="text-xs font-medium">
                                        Update installed. Restart to apply.
                                    </p>
                                    <Button
                                        variant="primary"
                                        size="sm"
                                        onClick={() => void restartApp()}
                                    >
                                        <RotateCcw className="w-3 h-3" />
                                        <span>Restart</span>
                                    </Button>
                                </div>
                            )}

                            {status === "error" && (
                                <p className="text-xs text-rose-600 dark:text-rose-400">
                                    {error || "Failed to check for updates."}
                                </p>
                            )}

                            {(status === "idle" ||
                                status === "checking" ||
                                status === "up-to-date") && (
                                <div className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                    <span>
                                        {status === "checking"
                                            ? "Checking for updates..."
                                            : "You are on the latest version."}
                                    </span>
                                </div>
                            )}
                        </div>

                        <div className="max-h-64 overflow-y-auto px-3.5 py-3 space-y-4">
                            {CHANGELOG.map((entry) => (
                                <div
                                    key={entry.version}
                                    className="space-y-1.5"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-semibold text-ink dark:text-white">
                                            v{entry.version} — {entry.title}
                                        </span>
                                        <span className="text-[10px] tabular-nums text-neutral-400 dark:text-neutral-500 shrink-0">
                                            {entry.date}
                                        </span>
                                    </div>
                                    <ul className="space-y-1 text-[11px] text-neutral-600 dark:text-neutral-400 list-disc pl-4 leading-relaxed">
                                        {entry.changes.map((change) => (
                                            <li key={change}>{change}</li>
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </div>
                    </div>,
                    document.body,
                )}
        </div>
    );
}
