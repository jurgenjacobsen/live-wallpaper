import { formatDateTime } from "@/lib/dateFormat";
import type { DateFormat, TimeFormat } from "@/types/config";

export function formatUpdatedAt(
    iso?: string,
    dateFormat: DateFormat = "FULL",
    timeFormat: TimeFormat = "24h",
): string {
    if (!iso) return "Waiting for sync";
    const formatted = formatDateTime(iso, dateFormat, timeFormat);
    return formatted ? `Last updated on ${formatted}` : "Waiting for sync";
}
