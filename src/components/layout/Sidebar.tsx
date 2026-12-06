import React from "react";
import {
    Bug,
    ChevronLeft,
    ChevronRight,
    Settings,
    SquarePen,
} from "lucide-react";
import { Tooltip } from "@/components/ui";

export type TabId = "workspace" | "settings" | "logs";

interface NavItem {
    id: TabId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
}

const NAV_SECTIONS: { label: string; items: NavItem[] }[] = [
    {
        label: "Workspace",
        items: [{ id: "workspace", label: "Customize", icon: SquarePen }],
    },
    {
        label: "Control",
        items: [
            { id: "settings", label: "Settings", icon: Settings },
            { id: "logs", label: "Logs & Diagnostics", icon: Bug },
        ],
    },
];

export function Sidebar({
    activeTab,
    onSelectTab,
    collapsed,
    onToggleCollapse,
    appVersion,
}: {
    activeTab: TabId;
    onSelectTab: (tab: TabId) => void;
    collapsed: boolean;
    onToggleCollapse: () => void;
    appVersion: string;
}) {
    return (
        <aside
            className={`${
                collapsed ? "w-16" : "w-64"
            } bg-white dark:bg-geist-surface border-r border-neutral-200 dark:border-geist-hairline flex flex-col justify-between select-none z-20 shrink-0 transition-[width] duration-300 ease-[cubic-bezier(0.2,0,0,1)] overflow-hidden`}
        >
            <div>
                <div className="py-2 px-3 border-b border-neutral-200 dark:border-geist-hairline">
                    <div className="flex items-center gap-2.5 w-full">
                        <Tooltip
                            content="Live Wallpaper"
                            placement="right"
                            disabled={!collapsed}
                        >
                            <button
                                type="button"
                                onClick={() => onSelectTab("workspace")}
                                className="w-10 h-10 shrink-0 flex items-center justify-center rounded-sm hover:bg-neutral-100 dark:hover:bg-[#181818] transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-neutral-400 cursor-pointer"
                            >
                                <img
                                    src="/Icon.svg"
                                    alt="Live Wallpaper"
                                    className="w-8 h-8 object-contain shrink-0"
                                />
                            </button>
                        </Tooltip>
                        <div
                            className={`flex flex-col min-w-0 transition-all duration-300 ${
                                collapsed
                                    ? "max-w-0 opacity-0 -translate-x-3 pointer-events-none"
                                    : "max-w-40 opacity-100 translate-x-0"
                            }`}
                        >
                            <span className="font-semibold text-sm tracking-tight text-neutral-900 dark:text-white truncate">
                                Live Wallpaper
                            </span>
                            <span className="text-[10px] tabular-nums text-neutral-500 dark:text-geist-muted truncate">
                                {appVersion}
                            </span>
                        </div>
                    </div>
                </div>

                <div className="py-3 px-2.5 space-y-3">
                    {NAV_SECTIONS.map((section, idx) => (
                        <div key={section.label} className="space-y-1">
                            <div
                                className={`px-2 pb-0.5 text-[11px] font-medium text-neutral-400 dark:text-geist-muted whitespace-nowrap overflow-hidden transition-all duration-200 ${
                                    collapsed
                                        ? "max-h-0 opacity-0 pointer-events-none"
                                        : "max-h-6 opacity-100"
                                }`}
                            >
                                {section.label}
                            </div>
                            {idx > 0 && collapsed && (
                                <div className="my-2 mx-auto w-5 h-px bg-neutral-200 dark:bg-[#262626]" />
                            )}
                            <div className="space-y-0.5">
                                {section.items.map((item) => {
                                    const Icon = item.icon;
                                    const isActive = activeTab === item.id;
                                    return (
                                        <Tooltip
                                            key={item.id}
                                            content={item.label}
                                            placement="right"
                                            disabled={!collapsed}
                                        >
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    onSelectTab(item.id)
                                                }
                                                className={`w-full h-9 flex items-center rounded-sm transition-colors cursor-pointer ${
                                                    collapsed
                                                        ? "px-0 justify-center"
                                                        : "px-2.5 justify-start gap-2.5"
                                                } ${
                                                    isActive
                                                        ? "bg-neutral-900 text-white font-medium dark:bg-[#1f1f1f] dark:text-white dark:border dark:border-[#383838] shadow-xs"
                                                        : "text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 dark:text-neutral-400 dark:hover:text-white dark:hover:bg-[#151515]"
                                                }`}
                                            >
                                                <Icon
                                                    className={`w-4 h-4 shrink-0 ${
                                                        isActive
                                                            ? "text-white"
                                                            : "text-neutral-400 dark:text-neutral-500"
                                                    }`}
                                                />
                                                <span
                                                    className={`text-xs truncate whitespace-nowrap overflow-hidden transition-all duration-300 ${
                                                        collapsed
                                                            ? "max-w-0 opacity-0 pointer-events-none"
                                                            : "max-w-38 opacity-100"
                                                    }`}
                                                >
                                                    {item.label}
                                                </span>
                                            </button>
                                        </Tooltip>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            <div className="p-2.5 border-t border-neutral-200 dark:border-geist-hairline">
                <Tooltip
                    content={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                    placement="right"
                    disabled={!collapsed}
                >
                    <button
                        type="button"
                        aria-label={
                            collapsed ? "Expand sidebar" : "Collapse sidebar"
                        }
                        onClick={onToggleCollapse}
                        className={`w-full h-8 flex items-center rounded-sm text-xs text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#151515] transition-colors cursor-pointer ${
                            collapsed ? "justify-center" : "px-2.5 gap-2"
                        }`}
                    >
                        {collapsed ? (
                            <ChevronRight className="w-4 h-4 shrink-0" />
                        ) : (
                            <>
                                <ChevronLeft className="w-4 h-4 shrink-0" />
                                <span>Collapse</span>
                            </>
                        )}
                    </button>
                </Tooltip>
            </div>
        </aside>
    );
}
