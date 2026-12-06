import { useId } from "react";
import type { AppConfig, CurrencyData } from "@/types/config";
import { formatUpdatedAt } from "./widgetUtils";

function Sparkline({ values, up }: { values: number[]; up: boolean }) {
    const gradId = useId();
    if (values.length < 2) return null;

    const width = 200;
    const height = 28;
    const padX = 4;
    const padY = 4;
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;

    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;

    const coords = values.map((v, i) => ({
        x: padX + (i / (values.length - 1)) * innerW,
        y: padY + innerH - ((v - min) / span) * innerH,
    }));

    let linePath = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 0; i < coords.length - 1; i++) {
        const p0 = coords[i];
        const p1 = coords[i + 1];
        const midX = ((p0.x + p1.x) / 2).toFixed(1);
        linePath += ` C ${midX} ${p0.y.toFixed(1)}, ${midX} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }

    const last = coords[coords.length - 1];
    const first = coords[0];
    const areaPath = `${linePath} L ${last.x.toFixed(1)} ${height} L ${first.x.toFixed(1)} ${height} Z`;
    const strokeColor = up ? "#34d399" : "#fb7185";

    return (
        <svg
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            className="shrink-0 overflow-visible"
            aria-hidden="true"
        >
            <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                    <stop
                        offset="0%"
                        stopColor={strokeColor}
                        stopOpacity="0.28"
                    />
                    <stop
                        offset="100%"
                        stopColor={strokeColor}
                        stopOpacity="0"
                    />
                </linearGradient>
            </defs>
            <line
                x1={padX}
                y1={first.y.toFixed(1)}
                x2={width - padX}
                y2={first.y.toFixed(1)}
                stroke="currentColor"
                strokeOpacity="0.12"
                strokeDasharray="2 2"
                strokeWidth="1"
            />
            <path d={areaPath} fill={`url(#${gradId})`} />
            <path
                d={linePath}
                fill="none"
                stroke={strokeColor}
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <circle
                cx={last.x.toFixed(1)}
                cy={last.y.toFixed(1)}
                r="2.5"
                fill={strokeColor}
            />
        </svg>
    );
}

export function CurrencyWidget({
    config,
    currency,
}: {
    config: AppConfig | null;
    currency: CurrencyData | null;
}) {
    const base = currency?.base || config?.currency.baseCurrency || "USD";
    const rates = currency?.rates ?? [];
    const targets = config?.currency.targets?.join(", ") || "EUR, GBP";

    return (
        <div className="w-105 max-w-[92vw] rounded-xl border border-white/15 bg-slate-900/80 text-white backdrop-blur-md p-4 space-y-3 shadow-xl">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <div className="text-xl font-medium tracking-tight text-white leading-tight">
                        Currency
                    </div>
                    <div className="text-[13px] text-sky-200/90 mt-0.5 tabular-nums">
                        Base: {base}
                    </div>
                    <div className="text-[11px] text-slate-300/75 mt-0.5">
                        {formatUpdatedAt(
                            currency?.fetchedAt,
                            config?.dateFormat ?? "FULL",
                            config?.timeFormat ?? "24h",
                        )}
                    </div>
                </div>
                <span className="px-2 py-0.5 rounded-xs border border-white/10 bg-slate-950/55 text-[11px] text-slate-200/90 tabular-nums shrink-0">
                    7 Day Trend
                </span>
            </div>

            {rates.length === 0 ? (
                <div className="rounded-lg border border-white/10 bg-slate-950/45 p-3 text-xs text-slate-300/80 tabular-nums">
                    Targets: {targets}
                </div>
            ) : (
                <div className="space-y-1.5">
                    {rates.map((r) => {
                        const up = r.changePct >= 0;
                        return (
                            <div
                                key={r.currency}
                                className="rounded-lg border border-white/10 bg-slate-950/45 px-3 py-2 flex items-center justify-between gap-3 tabular-nums"
                            >
                                <span className="text-sm font-semibold text-white w-11">
                                    {r.currency}
                                </span>
                                <Sparkline values={r.history} up={up} />
                                <div className="text-right">
                                    <div className="text-sm font-semibold text-white leading-tight">
                                        {r.rate.toFixed(3)}
                                    </div>
                                    <div
                                        className={`text-[10.5px] font-semibold ${
                                            up
                                                ? "text-emerald-400"
                                                : "text-rose-400"
                                        }`}
                                    >
                                        {up ? "+" : ""}
                                        {r.changePct.toFixed(2)}%
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
