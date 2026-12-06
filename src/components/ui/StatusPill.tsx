import React from "react";
import { useAppStore } from "@/stores/appStore";
import { Tooltip } from "./Tooltip";

export interface StatusPillProps {
    className?: string;
}

export const StatusPill: React.FC<StatusPillProps> = ({ className = "" }) => {
    const paused = useAppStore((s) => s.paused);

    const info = paused
        ? {
              label: "Paused",
              dotColor: "bg-amber-500",
              badgeClasses:
                  "bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/50 text-amber-700 dark:text-amber-300 shadow-xs",
              tooltip: "Wallpaper refreshes are paused",
          }
        : {
              label: "Active",
              dotColor: "bg-emerald-500",
              badgeClasses:
                  "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-300 shadow-xs",
              tooltip: "Wallpaper engine active",
          };

    return (
        <Tooltip content={info.tooltip}>
            <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border text-xs font-medium whitespace-nowrap select-none transition-colors duration-150 ${info.badgeClasses} ${className}`.trim()}
            >
                <span
                    className={`w-1.5 h-1.5 rounded-full ${info.dotColor} shrink-0`}
                />
                <span>{info.label}</span>
            </div>
        </Tooltip>
    );
};
