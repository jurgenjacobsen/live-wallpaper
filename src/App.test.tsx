import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import App from "./App";
import * as appStore from "@/stores/appStore";

describe("App", () => {
    it("renders Live Wallpaper header, monitor selection, and live preview", () => {
        render(<App />);
        expect(screen.getByText("Live Wallpaper")).toBeInTheDocument();
        expect(screen.getByText("Connected Monitors")).toBeInTheDocument();
        expect(screen.getByText("Monitor 1")).toBeInTheDocument();
        expect(screen.getByTestId("monitor-preview-frame")).toBeInTheDocument();

        const identifySpy = vi.spyOn(appStore, "safeInvoke");
        fireEvent.click(screen.getByText("Identify Monitors"));
        expect(identifySpy).toHaveBeenCalledWith("set_identify_monitors", {
            enabled: true,
        });
        expect(screen.getByText("Hide Numbers")).toBeInTheDocument();
        identifySpy.mockRestore();
    });

    it("lets users toggle run on startup and choose date/time formats in Settings", () => {
        render(<App />);
        fireEvent.click(screen.getByText("Settings"));
        const startupSwitch = screen.getByRole("switch", {
            name: "Run Live Wallpaper on system startup",
        });
        expect(startupSwitch).toHaveAttribute("aria-checked", "false");
        fireEvent.click(startupSwitch);
        expect(startupSwitch).toHaveAttribute("aria-checked", "true");

        const dateSelect = screen.getByLabelText("Date Format");
        expect(dateSelect).toHaveTextContent("Thursday, 03 December");
        fireEvent.click(dateSelect);
        fireEvent.click(screen.getByRole("option", { name: "YYYY-MM-DD" }));
        expect(dateSelect).toHaveTextContent("YYYY-MM-DD");

        const timeSelect = screen.getByLabelText("Time Format");
        expect(timeSelect).toHaveTextContent("24-hour (22:30)");
        fireEvent.click(timeSelect);
        fireEvent.click(
            screen.getByRole("option", { name: "12-hour (10:30 PM)" }),
        );
        expect(timeSelect).toHaveTextContent("12-hour (10:30 PM)");

        fireEvent.click(screen.getByText("Weather & Aviation"));
        const apiKeyInput = screen.getByPlaceholderText(
            "OpenWeatherMap API key",
        );
        expect(apiKeyInput).toHaveAttribute("type", "password");
        fireEvent.click(screen.getByLabelText("Show API key"));
        expect(apiKeyInput).toHaveAttribute("type", "text");

        const weatherInterval = screen.getByLabelText(
            "Weather Update Interval",
        );
        expect(weatherInterval).toHaveTextContent("Every 30 min");
        fireEvent.click(weatherInterval);
        fireEvent.click(screen.getByRole("option", { name: "Every 15 min" }));
        expect(weatherInterval).toHaveTextContent("Every 15 min");

        fireEvent.click(screen.getByRole("button", { name: /Currency/i }));
        expect(screen.getByLabelText("Remove EUR")).toBeInTheDocument();

        fireEvent.click(screen.getByText("Add Currency"));
        expect(screen.getByLabelText("Target currency 4")).toBeInTheDocument();

        fireEvent.click(screen.getByLabelText("Remove currency 4"));
        const confirmBtn = screen.getByLabelText("Click again to confirm");
        expect(confirmBtn).toBeInTheDocument();
        fireEvent.click(confirmBtn);
        expect(
            screen.queryByLabelText("Target currency 4"),
        ).not.toBeInTheDocument();
    });

    it("adds picked background image to the per-monitor select menu", async () => {
        const spy = vi
            .spyOn(appStore, "safeInvoke")
            .mockImplementation(async (cmd) => {
                if (cmd === "pick_background_image") {
                    return "C:\\wallpapers\\mountains.jpg";
                }
                return null;
            });

        render(<App />);
        fireEvent.click(screen.getByText("Browse"));

        await waitFor(() => {
            const select = screen.getByLabelText("Background Image");
            expect(select).toHaveTextContent("mountains.jpg");
        });

        const bgSelect = screen.getByLabelText("Background Image");
        fireEvent.click(bgSelect);
        const option = screen.getByRole("option", { name: /mountains\.jpg/i });
        fireEvent.contextMenu(option);
        expect(
            screen.queryByRole("option", { name: /mountains\.jpg/i }),
        ).not.toBeInTheDocument();
        expect(bgSelect).toHaveTextContent("None");

        spy.mockRestore();
    });
});
