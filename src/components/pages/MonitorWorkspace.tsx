import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { FolderOpen, Hash, Monitor } from "lucide-react";
import { RenderViewport } from "@/components/pages/RenderViewport";
import { Button, Checkbox, Select, Switch, Tooltip } from "@/components/ui";
import { safeInvoke } from "@/stores/appStore";
import type {
    AppConfig,
    ImageFit,
    MonitorAssignment,
    MonitorInfo,
    WallpaperProvider,
    WidgetCorner,
} from "@/types/config";

const WIDGETS: WallpaperProvider[] = ["weather", "currency"];
const CORNER_OPTIONS: { value: WidgetCorner; label: string }[] = [
    { value: "top-left", label: "Top Left" },
    { value: "top-center", label: "Top Center" },
    { value: "top-right", label: "Top Right" },
    { value: "bottom-left", label: "Bottom Left" },
    { value: "bottom-center", label: "Bottom Center" },
    { value: "bottom-right", label: "Bottom Right" },
];

function createDefaultAssignment(monitorIndex: number): MonitorAssignment {
    return {
        monitorIndex,
        widgets: [],
        widgetPositions: [],
        stackWidgets: true,
        iconSafeMarginPx: 160,
        backgroundImagePath: "",
        imageFit: "cover",
    };
}

export function MonitorWorkspace({
    monitors,
    draft,
    loading,
    onChange,
}: {
    monitors: MonitorInfo[];
    draft: AppConfig;
    loading: boolean;
    onChange: (next: AppConfig) => void;
}) {
    const displayMonitors: MonitorInfo[] =
        monitors.length > 0
            ? monitors
            : [
                  {
                      index: 0,
                      name: "Display 1 (Preview)",
                      width: 1920,
                      height: 1080,
                      x: 0,
                      y: 0,
                      scaleFactor: 1,
                      isPrimary: true,
                  },
              ];

    const [selectedIndex, setSelectedIndex] = useState<number>(
        displayMonitors[0]?.index ?? 0,
    );
    const [identifying, setIdentifying] = useState(false);

    useEffect(() => {
        let unlisten: (() => void) | undefined;
        let cancelled = false;
        if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
            void listen<boolean>("identify-monitors-changed", (e) => {
                if (!cancelled) setIdentifying(Boolean(e.payload));
            }).then((fn) => {
                if (cancelled) fn();
                else unlisten = fn;
            });
        }
        return () => {
            cancelled = true;
            unlisten?.();
            void safeInvoke("set_identify_monitors", { enabled: false });
        };
    }, []);

    const toggleIdentify = () => {
        const next = !identifying;
        setIdentifying(next);
        void safeInvoke("set_identify_monitors", { enabled: next });
    };

    const activeMonitor =
        displayMonitors.find((m) => m.index === selectedIndex) ??
        displayMonitors[0];
    const assignment = draft.monitors.find(
        (m) => m.monitorIndex === activeMonitor.index,
    );
    const isCustomized = assignment !== undefined;

    const toggleMonitorCustomized = (monitorIndex: number) => {
        const exists = draft.monitors.some(
            (m) => m.monitorIndex === monitorIndex,
        );
        const nextMonitors = exists
            ? draft.monitors.filter((m) => m.monitorIndex !== monitorIndex)
            : [...draft.monitors, createDefaultAssignment(monitorIndex)];
        onChange({ ...draft, monitors: nextMonitors });
        setSelectedIndex(monitorIndex);
    };

    const updateAssignment = (
        updater: (prev: MonitorAssignment) => MonitorAssignment,
    ) => {
        const current =
            assignment ?? createDefaultAssignment(activeMonitor.index);
        const updated = updater(current);
        const exists = draft.monitors.some(
            (m) => m.monitorIndex === activeMonitor.index,
        );
        const nextMonitors = exists
            ? draft.monitors.map((m) =>
                  m.monitorIndex === activeMonitor.index ? updated : m,
              )
            : [...draft.monitors, updated];
        onChange({ ...draft, monitors: nextMonitors });
    };

    const toggleWidget = (widget: WallpaperProvider) => {
        updateAssignment((prev) => {
            const has = prev.widgets.includes(widget);
            const widgets = has
                ? prev.widgets.filter((w) => w !== widget)
                : [...prev.widgets, widget];
            const widgetPositions = has
                ? prev.widgetPositions.filter((p) => p.widget !== widget)
                : [
                      ...prev.widgetPositions.filter(
                          (p) => p.widget !== widget,
                      ),
                      { widget, corner: "top-right" as WidgetCorner },
                  ];
            return { ...prev, widgets, widgetPositions };
        });
    };

    const setWidgetCorner = (
        widget: WallpaperProvider,
        corner: WidgetCorner,
    ) => {
        updateAssignment((prev) => ({
            ...prev,
            widgetPositions: [
                ...prev.widgetPositions.filter((p) => p.widget !== widget),
                { widget, corner },
            ],
        }));
    };

    const imageOptions = Array.from(
        new Set(
            [
                ...(draft.backgroundImages ?? []),
                ...draft.monitors.map((m) => m.backgroundImagePath ?? ""),
                draft.weather.backgroundImagePath,
            ].filter(Boolean),
        ),
    );

    const handleBrowseImage = () => {
        void safeInvoke<string | null>("pick_background_image").then(
            (picked) => {
                if (!picked) return;
                const nextImages = Array.from(
                    new Set([...imageOptions, picked]),
                );
                const current =
                    assignment ?? createDefaultAssignment(activeMonitor.index);
                const updated: MonitorAssignment = {
                    ...current,
                    backgroundImagePath: picked,
                };
                const exists = draft.monitors.some(
                    (m) => m.monitorIndex === activeMonitor.index,
                );
                const nextMonitors = exists
                    ? draft.monitors.map((m) =>
                          m.monitorIndex === activeMonitor.index ? updated : m,
                      )
                    : [...draft.monitors, updated];
                onChange({
                    ...draft,
                    backgroundImages: nextImages,
                    monitors: nextMonitors,
                });
            },
        );
    };

    const handleRemoveImage = (img: string) => {
        onChange({
            ...draft,
            backgroundImages: imageOptions.filter((p) => p !== img),
            weather:
                draft.weather.backgroundImagePath === img
                    ? { ...draft.weather, backgroundImagePath: "" }
                    : draft.weather,
            monitors: draft.monitors.map((m) =>
                m.backgroundImagePath === img
                    ? { ...m, backgroundImagePath: "" }
                    : m,
            ),
        });
    };

    return (
        <div className="space-y-5">
            <section className="rounded-md border border-[#ebebeb] dark:border-geist-hairline bg-white dark:bg-geist-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <h2 className="text-sm font-semibold tracking-tight flex items-center gap-2">
                        <span>Connected Monitors</span>
                    </h2>
                    <div className="flex items-center gap-3">
                        <span className="text-xs text-neutral-500 dark:text-geist-muted tabular-nums">
                            {loading
                                ? "Loading..."
                                : `${monitors.length} detected • ${draft.monitors.length} customized`}
                        </span>
                        <Tooltip content="Show monitor numbers on each display">
                            <Button
                                variant={identifying ? "primary" : "secondary"}
                                size="sm"
                                aria-pressed={identifying}
                                onClick={toggleIdentify}
                            >
                                <Hash className="w-3.5 h-3.5" />
                                <span>
                                    {identifying
                                        ? "Hide Numbers"
                                        : "Identify Monitors"}
                                </span>
                            </Button>
                        </Tooltip>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                    {displayMonitors.map((m) => {
                        const enabled = draft.monitors.some(
                            (a) => a.monitorIndex === m.index,
                        );
                        const selected = activeMonitor.index === m.index;
                        return (
                            <div
                                key={m.index}
                                onClick={() => setSelectedIndex(m.index)}
                                className={`cursor-pointer rounded-sm border p-3 transition-colors ${
                                    selected
                                        ? "border-ink dark:border-white bg-neutral-50 dark:bg-geist-surface"
                                        : "border-[#ebebeb] dark:border-geist-hairline bg-white dark:bg-geist-card"
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-medium truncate">
                                        Monitor {m.index + 1}
                                    </span>
                                    {m.isPrimary && (
                                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-soft text-brand-accent font-medium shrink-0">
                                            Primary
                                        </span>
                                    )}
                                </div>
                                <p className="text-[11px] text-neutral-500 dark:text-geist-muted mt-1 tabular-nums">
                                    {m.width}x{m.height}
                                </p>
                                <div
                                    className="mt-2.5"
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    <Checkbox
                                        checked={enabled}
                                        onChange={() =>
                                            toggleMonitorCustomized(m.index)
                                        }
                                        label="Customize"
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            </section>

            <div className="grid grid-cols-1 lg:grid-cols-6 gap-5">
                <section className="lg:col-span-2 rounded-md border border-[#ebebeb] dark:border-geist-hairline bg-white dark:bg-geist-card p-5 space-y-4">
                    <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold tracking-tight">
                            Monitor {activeMonitor.index + 1} Layout
                        </h3>
                        <span className="text-[11px] text-neutral-500 dark:text-geist-muted">
                            {isCustomized ? "Customized" : "Not customized"}
                        </span>
                    </div>

                    {!isCustomized ? (
                        <p className="text-xs text-neutral-500 dark:text-geist-muted">
                            Enable <strong>Customize this monitor</strong> above
                            to assign a background image and widgets. Unselected
                            monitors are left untouched.
                        </p>
                    ) : (
                        <>
                            <div className="space-y-1.5">
                                <label className="block text-xs font-medium">
                                    Background Image
                                </label>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Select<string>
                                        ariaLabel="Background Image"
                                        className="flex-1 min-w-0"
                                        value={
                                            assignment.backgroundImagePath ?? ""
                                        }
                                        onChange={(val) =>
                                            updateAssignment((prev) => ({
                                                ...prev,
                                                backgroundImagePath: val,
                                            }))
                                        }
                                        options={[
                                            { value: "", label: "None" },
                                            ...imageOptions.map((img) => ({
                                                value: img,
                                                label:
                                                    img.split(/[\\/]/).pop() ||
                                                    img,
                                                description: img,
                                                onContextMenu: () =>
                                                    handleRemoveImage(img),
                                            })),
                                        ]}
                                    />
                                    <Button
                                        variant="secondary"
                                        onClick={handleBrowseImage}
                                        className="h-8 shrink-0"
                                    >
                                        <FolderOpen className="w-3.5 h-3.5" />
                                        <span>Browse</span>
                                    </Button>
                                    <Select<ImageFit>
                                        ariaLabel="Image Fit"
                                        className="w-28 shrink-0"
                                        value={assignment.imageFit ?? "cover"}
                                        onChange={(val) =>
                                            updateAssignment((prev) => ({
                                                ...prev,
                                                imageFit: val,
                                            }))
                                        }
                                        options={[
                                            { value: "cover", label: "Cover" },
                                            {
                                                value: "contain",
                                                label: "Contain",
                                            },
                                        ]}
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-medium">
                                        Overlay Widgets
                                    </span>
                                    <Tooltip content="Stack multiple widgets in the same corner instead of overlapping">
                                        <label className="inline-flex items-center gap-2 cursor-pointer">
                                            <Switch
                                                ariaLabel="Stack corner widgets"
                                                checked={
                                                    assignment.stackWidgets
                                                }
                                                onChange={(checked) =>
                                                    updateAssignment(
                                                        (prev) => ({
                                                            ...prev,
                                                            stackWidgets:
                                                                checked,
                                                        }),
                                                    )
                                                }
                                            />
                                            <span className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
                                                Stack corner widgets
                                            </span>
                                        </label>
                                    </Tooltip>
                                </div>

                                <div className="space-y-2">
                                    {WIDGETS.map((w) => {
                                        const active =
                                            assignment.widgets.includes(w);
                                        const corner =
                                            assignment.widgetPositions.find(
                                                (p) => p.widget === w,
                                            )?.corner ?? "top-right";
                                        return (
                                            <div
                                                key={w}
                                                className="flex items-center justify-between gap-2 rounded-sm border border-[#ebebeb] dark:border-geist-hairline px-2.5 py-2"
                                            >
                                                <Checkbox
                                                    checked={active}
                                                    onChange={() =>
                                                        toggleWidget(w)
                                                    }
                                                    label={
                                                        <span className="capitalize">
                                                            {w}
                                                        </span>
                                                    }
                                                />
                                                {active && (
                                                    <Select<WidgetCorner>
                                                        ariaLabel={`${w} corner`}
                                                        className="w-36"
                                                        value={corner}
                                                        onChange={(val) =>
                                                            setWidgetCorner(
                                                                w,
                                                                val,
                                                            )
                                                        }
                                                        options={CORNER_OPTIONS}
                                                    />
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </>
                    )}
                </section>

                <section className="lg:col-span-4 rounded-md border border-[#ebebeb] dark:border-geist-hairline bg-white dark:bg-geist-card p-5 space-y-3">
                    <div className="flex items-center justify-between">
                        <h3 className="text-sm font-semibold tracking-tight">
                            Live Preview — Monitor {activeMonitor.index + 1}
                        </h3>
                        <span className="text-[11px] text-neutral-500 dark:text-geist-muted tabular-nums">
                            {activeMonitor.width}x{activeMonitor.height}
                        </span>
                    </div>
                    <div
                        data-testid="monitor-preview-frame"
                        className="relative w-full overflow-hidden rounded-sm border border-[#ebebeb] dark:border-geist-hairline bg-neutral-100 dark:bg-black"
                        style={{
                            aspectRatio: `${activeMonitor.width} / ${activeMonitor.height}`,
                        }}
                    >
                        <div className="w-[200%] h-[200%] origin-top-left scale-50 pointer-events-none">
                            <RenderViewport
                                monitorIndex={activeMonitor.index}
                                configOverride={draft}
                            />
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
}
