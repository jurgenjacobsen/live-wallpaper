import React, { useState, useRef, useEffect } from "react";
import { ChevronDown } from "lucide-react";
import { Tooltip } from "./Tooltip";

export type ButtonVariant =
    "primary" | "secondary" | "outline" | "success" | "danger" | "ghost";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: ButtonVariant;
    size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
    primary:
        "bg-neutral-900 enabled:hover:bg-neutral-800 dark:bg-white dark:enabled:hover:bg-neutral-200 text-white dark:text-black shadow-xs focus-visible:ring-neutral-400",
    secondary:
        "bg-neutral-100 enabled:hover:bg-neutral-200 dark:bg-[#202020] dark:enabled:hover:bg-[#2a2a2a] text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-geist-hairline focus-visible:ring-neutral-400",
    outline:
        "border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300 enabled:hover:bg-neutral-100 dark:enabled:hover:bg-neutral-800 focus-visible:ring-neutral-400",
    success:
        "bg-emerald-600 enabled:hover:bg-emerald-500 text-white shadow-xs focus-visible:ring-emerald-400",
    danger: "bg-rose-600 enabled:hover:bg-rose-500 text-white shadow-xs focus-visible:ring-rose-400",
    ghost: "text-neutral-600 dark:text-neutral-400 enabled:hover:text-neutral-900 dark:enabled:hover:text-white enabled:hover:bg-neutral-100 dark:enabled:hover:bg-neutral-800 focus-visible:ring-neutral-400",
};

const SPLIT_CONTAINER_CLASSES: Record<ButtonVariant, string> = {
    primary:
        "bg-neutral-900 dark:bg-white text-white dark:text-black shadow-xs",
    secondary:
        "bg-neutral-100 dark:bg-[#202020] text-neutral-800 dark:text-neutral-200 border border-neutral-300 dark:border-geist-hairline",
    outline:
        "border border-neutral-300 dark:border-neutral-700 text-neutral-700 dark:text-neutral-300",
    success: "bg-emerald-600 text-white shadow-xs",
    danger: "bg-rose-600 text-white shadow-xs",
    ghost: "text-neutral-600 dark:text-neutral-400",
};

const SPLIT_HOVER_CLASSES: Record<ButtonVariant, string> = {
    primary: "enabled:hover:bg-neutral-800 dark:enabled:hover:bg-neutral-200",
    secondary: "enabled:hover:bg-neutral-200 dark:enabled:hover:bg-[#2a2a2a]",
    outline: "enabled:hover:bg-neutral-100 dark:enabled:hover:bg-neutral-800",
    success: "enabled:hover:bg-emerald-500",
    danger: "enabled:hover:bg-rose-500",
    ghost: "enabled:hover:text-neutral-900 dark:enabled:hover:text-white enabled:hover:bg-neutral-100 dark:enabled:hover:bg-neutral-800",
};

const SPLIT_DIVIDER_CLASSES: Record<ButtonVariant, string> = {
    primary: "bg-neutral-700 dark:bg-neutral-300",
    secondary: "bg-neutral-300 dark:bg-neutral-700",
    outline: "bg-neutral-300 dark:bg-neutral-700",
    success: "bg-emerald-500",
    danger: "bg-rose-500",
    ghost: "bg-neutral-200 dark:bg-neutral-800",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
    sm: "px-2.5 py-1 text-[11px]",
    md: "px-3 py-1.5 text-xs",
    lg: "px-3.5 py-2 text-xs",
    icon: "h-8 w-8 p-0 shrink-0",
};

export const Button: React.FC<ButtonProps> = ({
    variant = "secondary",
    size = "md",
    type = "button",
    className = "",
    children,
    ...props
}) => {
    return (
        <button
            type={type}
            className={`inline-flex items-center justify-center gap-1.5 rounded-sm font-medium transition-colors cursor-pointer disabled:cursor-default disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 select-none ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`.trim()}
            {...props}
        >
            {children}
        </button>
    );
};

export interface SplitButtonOption {
    id: string;
    label: string;
    description?: string;
    icon?: React.ReactNode;
    onClick: () => void;
    disabled?: boolean;
}

export interface SplitButtonProps {
    variant?: ButtonVariant;
    size?: ButtonSize;
    disabled?: boolean;
    onClick: () => void;
    children: React.ReactNode;
    options: SplitButtonOption[];
    menuTitle?: string;
    tooltip?: string;
    menuTooltip?: string;
    align?: "left" | "right";
    className?: string;
}

export const SplitButton: React.FC<SplitButtonProps> = ({
    variant = "primary",
    size = "md",
    disabled = false,
    onClick,
    children,
    options,
    menuTitle,
    tooltip,
    menuTooltip,
    align = "right",
    className = "",
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!isOpen) return;
        const handleOutside = (e: MouseEvent) => {
            if (
                containerRef.current &&
                !containerRef.current.contains(e.target as Node)
            ) {
                setIsOpen(false);
            }
        };
        const handleKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") setIsOpen(false);
        };
        document.addEventListener("mousedown", handleOutside);
        document.addEventListener("keydown", handleKey);
        return () => {
            document.removeEventListener("mousedown", handleOutside);
            document.removeEventListener("keydown", handleKey);
        };
    }, [isOpen]);

    const hoverClass = SPLIT_HOVER_CLASSES[variant];
    const sizeClass = SIZE_CLASSES[size];

    return (
        <div
            ref={containerRef}
            className={`relative inline-flex items-center rounded-sm ${SPLIT_CONTAINER_CLASSES[variant]} ${className}`.trim()}
        >
            <Tooltip content={tooltip} disabled={!tooltip || isOpen}>
                <button
                    type="button"
                    disabled={disabled}
                    onClick={onClick}
                    className={`flex items-center gap-1.5 font-medium rounded-l-sm transition-colors cursor-pointer disabled:cursor-default disabled:opacity-50 select-none ${sizeClass} ${hoverClass}`}
                >
                    {children}
                </button>
            </Tooltip>

            <div className={`h-4 w-px ${SPLIT_DIVIDER_CLASSES[variant]}`} />

            <Tooltip content={menuTooltip} disabled={!menuTooltip || isOpen}>
                <button
                    type="button"
                    disabled={disabled}
                    onClick={() => setIsOpen((v) => !v)}
                    aria-expanded={isOpen}
                    className={`px-2 py-1.5 text-xs font-medium rounded-r-sm transition-colors cursor-pointer disabled:cursor-default disabled:opacity-50 flex items-center justify-center ${hoverClass}`}
                >
                    <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`}
                    />
                </button>
            </Tooltip>

            {isOpen && (
                <div
                    className={`absolute ${align === "left" ? "left-0" : "right-0"} top-full mt-1 z-50 w-52 bg-white dark:bg-[#161616] border border-neutral-200 dark:border-[#2a2a2a] rounded-sm shadow-xl p-1 text-left text-neutral-900 dark:text-neutral-100 select-none animate-dropdown-smooth`}
                >
                    {menuTitle && (
                        <div className="px-2.5 pb-1.5 border-b border-neutral-100 dark:border-[#222222] mb-1">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                                {menuTitle}
                            </span>
                        </div>
                    )}
                    {options.map((opt) => (
                        <button
                            key={opt.id}
                            type="button"
                            disabled={opt.disabled}
                            onClick={() => {
                                setIsOpen(false);
                                opt.onClick();
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xs text-xs font-medium text-neutral-800 dark:text-neutral-200 enabled:hover:bg-neutral-100 dark:enabled:hover:bg-[#222222] transition-colors disabled:opacity-50 cursor-pointer disabled:cursor-default"
                        >
                            {opt.icon && (
                                <span className="shrink-0 text-neutral-500">
                                    {opt.icon}
                                </span>
                            )}
                            <div className="flex-1 text-left">
                                <div>{opt.label}</div>
                                {opt.description && (
                                    <div className="text-[10px] text-neutral-400 dark:text-neutral-500 font-normal">
                                        {opt.description}
                                    </div>
                                )}
                            </div>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};
