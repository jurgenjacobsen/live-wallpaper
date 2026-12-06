import React from "react";

export interface SegmentedControlOption<T extends string | number = string> {
    value: T;
    label: React.ReactNode;
    icon?: React.ReactNode;
    disabled?: boolean;
}

export interface SegmentedControlProps<T extends string | number = string> {
    value: T;
    onChange: (value: T) => void;
    options: readonly SegmentedControlOption<T>[];
    ariaLabel?: string;
    fullWidth?: boolean;
    className?: string;
    buttonClassName?: string;
}

export function SegmentedControl<T extends string | number = string>({
    value,
    onChange,
    options,
    ariaLabel,
    fullWidth = false,
    className = "",
    buttonClassName = "",
}: SegmentedControlProps<T>) {
    const layoutClass = fullWidth ? "grid w-full" : "inline-flex items-center";

    return (
        <div
            role="radiogroup"
            aria-label={ariaLabel}
            style={
                fullWidth
                    ? {
                          gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
                      }
                    : undefined
            }
            className={`${layoutClass} rounded-sm overflow-hidden bg-neutral-100 dark:bg-[#222222] border border-neutral-300 dark:border-geist-hairline p-0.5 gap-1 ${className}`.trim()}
        >
            {options.map((opt) => {
                const isActive = value === opt.value;
                return (
                    <button
                        key={String(opt.value)}
                        type="button"
                        role="radio"
                        aria-checked={isActive}
                        disabled={opt.disabled}
                        onClick={() => onChange(opt.value)}
                        className={`flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-400 disabled:opacity-50 disabled:cursor-default ${
                            isActive
                                ? "bg-neutral-900 text-white dark:bg-white dark:text-black shadow-xs"
                                : "text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white"
                        } ${buttonClassName}`.trim()}
                    >
                        {opt.icon}
                        <span>{opt.label}</span>
                    </button>
                );
            })}
        </div>
    );
}
