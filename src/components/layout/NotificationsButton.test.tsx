import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NotificationsButton } from "./NotificationsButton";
import type { UseUpdaterResult } from "@/hooks/useUpdater";

function createMockUpdater(
    overrides: Partial<UseUpdaterResult> = {},
): UseUpdaterResult {
    return {
        status: "up-to-date",
        updateInfo: null,
        progress: { downloaded: 0, total: null, percent: null },
        error: null,
        manualCheck: false,
        dismissed: false,
        checkForUpdates: vi.fn(async () => {}),
        installUpdate: vi.fn(async () => {}),
        restartApp: vi.fn(async () => {}),
        dismissBanner: vi.fn(),
        ...overrides,
    };
}

describe("NotificationsButton", () => {
    it("opens popover with changelog and triggers manual update check", () => {
        const updater = createMockUpdater();
        render(<NotificationsButton updater={updater} appVersion="3.0.0" />);

        expect(
            screen.queryByTestId("update-notification-dot"),
        ).not.toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", { name: "Notifications and changelog" }),
        );

        expect(screen.getByText("Updates & Changelog")).toBeInTheDocument();
        expect(screen.getByText("Current version v3.0.0")).toBeInTheDocument();
        expect(
            screen.getByText("v3.0.0 — Tauri v2 & Rust Rewrite"),
        ).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Check" }));
        expect(updater.checkForUpdates).toHaveBeenCalledWith(true);
    });

    it("shows notification dot and update action when an update is available", () => {
        const updater = createMockUpdater({
            status: "available",
            updateInfo: {
                version: "3.1.0",
                currentVersion: "3.0.0",
                date: "2026-12-10",
                body: "Performance improvements and bug fixes.",
            },
        });

        render(<NotificationsButton updater={updater} appVersion="3.0.0" />);

        expect(
            screen.getByTestId("update-notification-dot"),
        ).toBeInTheDocument();

        fireEvent.click(
            screen.getByRole("button", { name: "Notifications and changelog" }),
        );

        expect(
            screen.getByText("Update available: v3.1.0"),
        ).toBeInTheDocument();
        expect(
            screen.getByText("Performance improvements and bug fixes."),
        ).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Update Now" }));
        expect(updater.installUpdate).toHaveBeenCalledTimes(1);
    });
});
