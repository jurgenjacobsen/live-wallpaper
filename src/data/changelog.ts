export interface ChangelogEntry {
    version: string;
    date: string;
    title: string;
    changes: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
    {
        version: "3.0.0",
        date: "2026-12-05",
        title: "Tauri v2 & Rust Rewrite",
        changes: [
            "Rebuilt desktop runtime on Tauri v2 and Rust for lower memory usage and cross-platform support (Windows, macOS, Linux).",
            "Added per-monitor customization with independent background images, image fit modes, and widget corner placement.",
            "Added live Weather & Aviation (METAR/TAF) and Currency widgets with configurable refresh intervals.",
            "Added automatic pause guards for fullscreen apps, battery saver, and locked sessions.",
            "Added signed in-app auto-updates, system tray controls, and daily rotating diagnostic logs.",
        ],
    },
];
