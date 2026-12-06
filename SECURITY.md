# Security Policy

Live Wallpaper is committed to ensuring the safety, integrity, and privacy of users running our desktop software. This policy outlines how vulnerabilities are handled, supported versions, and responsible disclosure procedures.

---

## Supported Versions

Security updates are actively applied to the latest release series:

| Version | Supported          |
| ------- | ------------------ |
| 3.0.x   | :white_check_mark: |
| < 3.0.0 | :x:                |

We strongly encourage all users to update to the latest release to ensure you have the latest security patches, bug fixes, and runtime improvements.

---

## Reporting a Vulnerability

If you discover a security vulnerability or security-related bug in Live Wallpaper:

1. **Do not open a public issue.** Public disclosure puts users at risk before a fix can be prepared and released.
2. **Submit a Private Vulnerability Report:**
   - Use [GitHub Security Advisories](https://github.com/jurgenjacobsen/live-wallpaper/security/advisories/new) to report the vulnerability privately.

### What to Include in Your Report
To help us triage and resolve the issue quickly, please provide:
- A clear description of the vulnerability.
- Steps to reproduce or a minimal proof-of-concept (PoC).
- Affected version(s) of Live Wallpaper.
- Operating system environment (e.g., Windows 11 64-bit, macOS, Linux).
- Any potential impact on local files, WebView isolation, or OS desktop APIs.

---

## Response & Resolution Process

- **Acknowledgment:** We aim to acknowledge vulnerability reports as soon as possible.
- **Assessment:** We will verify the issue and determine its severity and blast radius.
- **Remediation:** A patch will be developed, tested, and released as a hotfix or in the next minor version.
- **Credit:** We gladly credit security researchers and community contributors in release notes and security advisories (unless you prefer anonymity).

---

## Security Architecture & Boundaries

Live Wallpaper is built on **Tauri v2** with a strict security model:

1. **Principle of Least Privilege:**
   - The WebView runs with minimal system access.
   - Native system capabilities (shell opening, updater) are explicitly defined in `src-tauri/capabilities/default.json`.
2. **Backend-Managed Provider Requests:**
   - External API requests (OpenWeatherMap, Aviation Weather Center, Frankfurter) are performed in the Rust backend (`src-tauri/src/providers.rs`) with input validation and rate-limit awareness.
3. **Signed Application Updates:**
   - Auto-updates via `tauri-plugin-updater` verify cryptographic minisign signatures against the bundled public key before installing any update binary.
4. **Local-Only Storage:**
   - Configuration (`config.json`) and logs are stored locally under the user's OS application data directory with standard user file permissions; no listening network sockets or external servers are opened by the application.
