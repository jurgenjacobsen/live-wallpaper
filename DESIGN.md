# Live Wallpaper Design Specification & Token Reference

## 1. Brand Identity & Core Principles

### Brand Palette & Surfaces
- **App Name:** Live Wallpaper (Live Desktop Status Board & Dynamic Wallpaper Studio)
- **Primary Surface:** `#171717` (Dark Ink) / `#ffffff` (Clean Canvas Light)
- **Brand Accent:** `#4B9AD5` (Sky Blue)
- **Accent Soft:** `#EEF6FC` (Pale Blue Wash)
- **Interactive & Links:** `#0070F3` (Classic Link Blue)
- **Borders & Dividers:**
  - Light mode: `#EBEBEB` (`--geist-hairline`), `#E5E5E5`
  - Dark mode: `#262626` (`--geist-hairline`), `#171717`

### Typography Standards
- **Display & UI Sans:** `Geist` (weights 400, 500, 600) with tight negative tracking (`-0.02em`) on display headings. Display weights cap at weight 600; avoid 700+ extra-bold weights.
- **Data, Weather & Currency Figures:** Geist Sans with `tabular-nums` for crisp column and readout alignment.
- **Technical Monospace:** `Geist Mono` reserved for METAR/TAF aviation bulletins, monitor bounds/DPI coordinates, API slugs, and log entries.

### Component Radii System
- **In-App Controls:** `6px` (`rounded-sm` / `--geist-radius`) for buttons, inputs, selects, and table borders.
- **Card Containers:** `8px` (`rounded-md` / `--geist-marketing-radius`) for monitor previews, widget cards, and provider panels.
- **Pill Badges:** `100px` (`rounded-full`) for status indicators, flight categories (`VFR`/`IFR`), and sync chips.

---

## 2. Token Specifications (Geist & Ink System)

### Colors
```yaml
colors:
  primary: "#171717"
  accent: "#4B9AD5"
  accent-soft: "#eef6fc"
  on-primary: "#ffffff"
  ink: "#171717"
  body: "#4d4d4d"
  mute: "#888888"
  hairline: "#ebebeb"
  hairline-strong: "#a1a1a1"
  canvas: "#ffffff"
  canvas-soft: "#fafafa"
  canvas-soft-2: "#f5f5f5"
  link: "#0070f3"
  success: "#00dfa2"
  error: "#ee0000"
  warning: "#f5a623"
```

### Widget Preservation Rules
- **Weather & Currency Widgets:** Maintain clean high-contrast legibility over custom photography and dark/light Kanban backdrops, using subtle translucent surfaces, crisp hairline borders, `tabular-nums`, and directional sparkline coloring (green upward, red downward).
- **Desktop Icon Margin:** Primary desktop layouts preserve a configurable left-hand safe zone (`120px`–`240px`) so Windows desktop icons never overlap Kanban columns or corner widgets.
