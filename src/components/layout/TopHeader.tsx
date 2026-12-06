import { Moon, RefreshCw, Save, Sun } from "lucide-react";
import { NotificationsButton } from "@/components/layout/NotificationsButton";
import { Button, Tooltip } from "@/components/ui";
import type { UseUpdaterResult } from "@/hooks/useUpdater";

export function TopHeader({
    onRefresh,
    onSaveAndApply,
    saving,
    dirty,
    theme,
    onToggleTheme,
    updater,
    appVersion,
}: {
    onRefresh: () => void;
    onSaveAndApply: () => void;
    saving: boolean;
    dirty: boolean;
    theme: "light" | "dark";
    onToggleTheme: () => void;
    updater: UseUpdaterResult;
    appVersion: string;
}) {
    return (
        <header className="py-3 bg-white/90 dark:bg-black/90 border-b border-neutral-200 dark:border-geist-hairline px-4 flex items-center justify-end gap-2 shrink-0 select-none backdrop-blur-xs">
            <Tooltip content="Fetch expired data & render all monitors">
                <Button variant="secondary" onClick={onRefresh}>
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh Wallpapers</span>
                </Button>
            </Tooltip>
            <Tooltip
                content="Save settings & update wallpapers"
                placement="bottom"
            >
                <Button
                    variant="primary"
                    disabled={saving}
                    onClick={onSaveAndApply}
                >
                    <Save className="w-3.5 h-3.5" />
                    <span>
                        {saving
                            ? "Applying..."
                            : dirty
                              ? "Save & Apply *"
                              : "Save & Apply"}
                    </span>
                </Button>
            </Tooltip>
            <NotificationsButton updater={updater} appVersion={appVersion} />
            <Tooltip
                content={
                    theme === "dark"
                        ? "Switch to light mode"
                        : "Switch to dark mode"
                }
            >
                <Button
                    variant="outline"
                    size="icon"
                    aria-label="Toggle theme"
                    onClick={onToggleTheme}
                >
                    {theme === "dark" ? (
                        <Sun className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                        <Moon className="w-3.5 h-3.5 shrink-0" />
                    )}
                </Button>
            </Tooltip>
        </header>
    );
}
