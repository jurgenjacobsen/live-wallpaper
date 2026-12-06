import { describe, expect, it } from "vitest";
import { formatDateTime, formatForecastDate } from "./dateFormat";

describe("dateFormat", () => {
    it("formats full date with 24h and 12h time", () => {
        const localIso = "2026-12-03T22:30:00";
        expect(formatDateTime(localIso, "FULL", "24h")).toBe(
            "Thursday, 03 December, 22:30",
        );
        expect(formatDateTime(localIso, "FULL", "12h")).toBe(
            "Thursday, 03 December, 10:30 PM",
        );
        expect(formatDateTime(localIso, "DD-MM-YYYY", "24h")).toBe(
            "03-12-2026, 22:30",
        );
    });

    it("formats forecast dates for FULL and numeric modes", () => {
        expect(formatForecastDate("2026-12-04", "", "FULL")).toBe(
            "Fri, 04 Dec",
        );
        expect(formatForecastDate("2026-12-04", "", "YYYY-MM-DD")).toBe(
            "2026-12-04",
        );
    });
});
