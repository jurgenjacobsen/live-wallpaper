import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { RenderViewport } from "./components/pages/RenderViewport";
import { ErrorBoundary } from "./components/ui/ErrorBoundary";
import { safeInvoke } from "./stores/appStore";
import "./index.css";

document.addEventListener("contextmenu", (e) => {
    e.preventDefault();
});

const params = new URLSearchParams(window.location.search);
const mode = params.get("mode");
const monitorIndex = Number(params.get("monitor") ?? 0) || 0;
const forceRefresh = params.get("force") === "1";
const cacheOnly = params.get("cached") === "1";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
    <React.StrictMode>
        <ErrorBoundary fallbackTitle="Live Wallpaper encountered an unexpected error">
            {mode === "render" ? (
                <RenderViewport
                    monitorIndex={monitorIndex}
                    forceRefresh={forceRefresh}
                    cacheOnly={cacheOnly}
                />
            ) : mode === "identify" ? (
                <button
                    type="button"
                    title="Click to hide monitor numbers"
                    onClick={() =>
                        void safeInvoke("set_identify_monitors", {
                            enabled: false,
                        })
                    }
                    style={{
                        backgroundColor: "#0a0a0a",
                        color: "#ffffff",
                    }}
                    className="w-screen h-screen flex flex-col items-center justify-center select-none cursor-pointer"
                >
                    <span className="text-[11px] uppercase tracking-widest text-neutral-400">
                        Monitor
                    </span>
                    <span className="text-5xl font-bold tabular-nums leading-none mt-1">
                        {monitorIndex + 1}
                    </span>
                </button>
            ) : (
                <App />
            )}
        </ErrorBoundary>
    </React.StrictMode>,
);
