import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    check,
    type DownloadEvent,
    type Update,
} from "@tauri-apps/plugin-updater";
import { listen } from "@tauri-apps/api/event";
import * as appStore from "@/stores/appStore";
import { useUpdater } from "./useUpdater";

vi.mock("@tauri-apps/plugin-updater", () => ({
    check: vi.fn(),
}));

vi.mock("@tauri-apps/api/event", () => ({
    listen: vi.fn(async () => () => {}),
}));

describe("useUpdater", () => {
    beforeEach(() => {
        (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
        vi.mocked(listen).mockResolvedValue(() => {});
    });

    afterEach(() => {
        delete (window as unknown as Record<string, unknown>)
            .__TAURI_INTERNALS__;
        vi.clearAllMocks();
    });

    it("checks for updates on mount and exposes available update metadata", async () => {
        const closeMock = vi.fn().mockResolvedValue(undefined);
        const fakeUpdate = {
            version: "0.2.0",
            currentVersion: "0.0.1",
            date: "2026-12-02T00:00:00Z",
            body: "Bug fixes and performance improvements.",
            downloadAndInstall: vi.fn(),
            close: closeMock,
        } as unknown as Update;

        vi.mocked(check).mockResolvedValueOnce(fakeUpdate);

        const { result, unmount } = renderHook(() => useUpdater());

        await waitFor(() => {
            expect(result.current.status).toBe("available");
        });

        expect(result.current.updateInfo).toEqual({
            version: "0.2.0",
            currentVersion: "0.0.1",
            date: "2026-12-02T00:00:00Z",
            body: "Bug fixes and performance improvements.",
        });
        expect(result.current.dismissed).toBe(false);

        unmount();
        await waitFor(() => {
            expect(closeMock).toHaveBeenCalledTimes(1);
        });
    });

    it("transitions to up-to-date when check returns null", async () => {
        vi.mocked(check).mockResolvedValueOnce(null);

        const { result } = renderHook(() => useUpdater());

        await waitFor(() => {
            expect(result.current.status).toBe("up-to-date");
        });
        expect(result.current.updateInfo).toBeNull();
    });

    it("tracks download progress and transitions to installed", async () => {
        const closeMock = vi.fn().mockResolvedValue(undefined);
        const downloadAndInstallMock = vi.fn(
            async (onEvent?: (event: DownloadEvent) => void) => {
                onEvent?.({ event: "Started", data: { contentLength: 1000 } });
                onEvent?.({ event: "Progress", data: { chunkLength: 500 } });
                onEvent?.({ event: "Progress", data: { chunkLength: 500 } });
                onEvent?.({ event: "Finished" });
            },
        );

        const fakeUpdate = {
            version: "0.2.0",
            currentVersion: "0.0.1",
            downloadAndInstall: downloadAndInstallMock,
            close: closeMock,
        } as unknown as Update;

        vi.mocked(check).mockResolvedValueOnce(fakeUpdate);

        const { result } = renderHook(() => useUpdater());

        await waitFor(() => {
            expect(result.current.status).toBe("available");
        });

        await act(async () => {
            await result.current.installUpdate();
        });

        expect(downloadAndInstallMock).toHaveBeenCalledTimes(1);
        expect(result.current.status).toBe("installed");
        expect(result.current.progress.percent).toBe(100);
    });

    it("invokes restart_app when restartApp is called", async () => {
        vi.mocked(check).mockResolvedValueOnce(null);
        const invokeSpy = vi
            .spyOn(appStore, "safeInvoke")
            .mockResolvedValue(null);

        const { result } = renderHook(() => useUpdater());
        await waitFor(() => {
            expect(result.current.status).toBe("up-to-date");
        });

        await act(async () => {
            await result.current.restartApp();
        });

        expect(invokeSpy).toHaveBeenCalledWith("restart_app");
        invokeSpy.mockRestore();
    });
});
