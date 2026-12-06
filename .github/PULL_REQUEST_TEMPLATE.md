## Summary of Changes

A concise description of what this pull request changes and why.

- 

## Related Issue

Closes #<!-- issue number if applicable -->

## Type of Change

- [ ] **Bug fix** (non-breaking change which fixes an issue)
- [ ] **New feature** (non-breaking change which adds functionality)
- [ ] **Performance improvement** (optimizations to capture, caching, or UI rendering)
- [ ] **UI / UX enhancement** (visual design, layout adjustments, dark/light theme polish)
- [ ] **Providers & Config** (weather, currency, or `config.json` schema/migration updates)
- [ ] **Documentation** (updates to guides, README, or `APP_SPEC.md`)

## Verification & Testing

### Desktop Environment
- **OS:**
  - [ ] Windows 11 / 10
  - [ ] macOS
  - [ ] Linux
  - [ ] Standalone frontend (`pnpm dev` / `vitest`)
- **Monitor Setup:** <!-- e.g., Single 1080p @ 100%, Dual 1440p + 4K @ 150% -->

### Manual Test Steps
1. 
2. 
3. 

## Screenshots or Screen Recordings (if applicable)

<!-- Add before/after screenshots or GIFs for UI or widget changes -->

## Pre-Merge Checklist

- [ ] My code adheres to the project's coding and style guidelines.
- [ ] I have tested changes in both **Dark Mode** and **Light Mode**.
- [ ] `pnpm run typecheck` and `pnpm run lint` pass with 0 errors.
- [ ] `pnpm test` passes.
- [ ] `cargo check --manifest-path src-tauri/Cargo.toml --all-targets` passes with 0 errors.
- [ ] Existing `config.json` settings and cached provider data remain compatible.
- [ ] No extraneous console logs, sensitive API keys, or temporary files are left in the codebase.
