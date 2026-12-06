import type { DateFormat, TimeFormat } from "@/types/config";

function parseDateInput(input: string): Date | null {
    const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.trim());
    if (dateOnlyMatch) {
        const [, y, m, d] = dateOnlyMatch;
        return new Date(Number(y), Number(m) - 1, Number(d));
    }
    const parsed = new Date(input);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatDate(
    input?: string | null,
    format: DateFormat = "FULL",
): string {
    if (!input) return "";
    const d = parseDateInput(input);
    if (!d) return input;

    if (format === "FULL") {
        const weekday = d.toLocaleDateString("en-GB", { weekday: "long" });
        const day = String(d.getDate()).padStart(2, "0");
        const month = d.toLocaleDateString("en-GB", { month: "long" });
        return `${weekday}, ${day} ${month}`;
    }

    const year = String(d.getFullYear());
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return format === "YYYY-MM-DD"
        ? `${year}-${month}-${day}`
        : `${day}-${month}-${year}`;
}

export function formatForecastDate(
    dateStr?: string | null,
    fallbackLabel = "",
    format: DateFormat = "FULL",
): string {
    if (!dateStr) return fallbackLabel;
    const d = parseDateInput(dateStr);
    if (!d) return fallbackLabel || dateStr;

    if (format === "FULL") {
        const weekday = d.toLocaleDateString("en-GB", { weekday: "short" });
        const day = String(d.getDate()).padStart(2, "0");
        const month = d.toLocaleDateString("en-GB", { month: "short" });
        return `${weekday}, ${day} ${month}`;
    }
    return formatDate(dateStr, format);
}

export function formatDateTime(
    input?: string | null,
    format: DateFormat = "FULL",
    timeFormat: TimeFormat = "24h",
): string {
    if (!input) return "";
    const d = new Date(input);
    if (Number.isNaN(d.getTime())) return input;
    const datePart = formatDate(input, format);
    const is12h = timeFormat === "12h";
    const timePart = d.toLocaleTimeString(is12h ? "en-US" : "en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: is12h,
    });
    return `${datePart}, ${timePart}`;
}
