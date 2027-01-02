# Security Policy

## Production URL

- Hosted app: `https://netarch-studio-e2e.ai.studio/`
- Distribution model: **100% client-side static single-page app** (no backend server, no database, no user accounts, no telemetry, and no external API calls).

## What Protects Which Copy

| Protection | Hosted site (AI Studio) | Docker package | Single HTML file |
| :--- | :---: | :---: | :---: |
| Only the tool's own scripts run (CSP) | Yes, inside the page | Yes, header and page | Yes, inside the page |
| The page cannot send data out (`connect-src 'none'`) | Yes | Yes | Yes |
| Import, rendering and export safety | Yes | Yes | Yes |
| HSTS, `nosniff`, `Permissions-Policy`, framing restriction | No, AI Studio controls the response headers | Yes, except that HSTS needs HTTPS in front | Not applicable |

## Built-In Protections

### 1. Browser & Transport Security (`vite.config.ts` for the hosted site; `nginx.conf`, `security-headers.conf` for Docker)
- **Strict Content Security Policy (CSP)** with **exact SHA-256 script hashes** generated on every `npm run build:offline` — no `'unsafe-inline'` for scripts.
- **Zero outbound connections** in the standalone offline file (`connect-src 'none'`).
- **HSTS** (`max-age=63072000; includeSubDomains; preload`) to enforce HTTPS.
- **`X-Content-Type-Options: nosniff`** to prevent MIME-type sniffing.
- **`Referrer-Policy: strict-origin-when-cross-origin`** (`no-referrer` inside exported HTML reports).
- **`Permissions-Policy`** disabling camera, microphone, geolocation, payment, USB, and FLoC.
- **Cross-origin isolation headers** (`Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Resource-Policy: same-origin`).
- **Framing restriction** via `frame-ancestors 'self' https://*.ai.studio https://aistudio.google.com`.
- **Server hardening** in Docker: non-root `nginx-unprivileged` container, `server_tokens off`, `GET`/`HEAD` only (`405` on other methods), dotfile blocking (`404`), and `1m` max request body.

### 2. Untrusted File & Import Safety (`src/io/security.ts`, `src/io/zipUtils.ts`, `src/io/importers.ts`, `src/io/visioReader.ts`)
- **Upload size guard:** Imports over `100 MB` are rejected before parsing.
- **Archive & ZIP safety:** Caps archive entries (`2,000`), enforces cumulative extracted size (`256 MB`), checks header/payload bounds, and rejects traversal paths (`..`, leading `/`, backslashes, null bytes).
- **XML safety:** Blocks oversized XML payloads (`> 25 MB`) and `<!ENTITY` entity expansion declarations in XML, Draw.io, PPTX, and Visio imports.
- **Safe image URIs:** Trace underlay and imported image data URLs are strictly restricted to base64 image types (`png`, `jpeg`, `webp`, `gif`, `svg+xml`), blocking `javascript:`, `data:text/html`, and remote tracking URLs.

### 3. Safe Rendering & Export Hygiene (`src/io/tables.ts`, `src/data/svgIcons.ts`, `src/io/exporters.ts`)
- **Inline SVG escaping:** Text shortcodes and accent colors are escaped/validated before SVG markup generation.
- **Spreadsheet formula protection:** CSV exports neutralize leading `=`, `+`, `@`, `\t`, `\r`, and formula-like `-` values (preserving plain negative numbers and standalone `-`), and strip the guard on safe round-trip imports.
- **Exported HTML report CSP:** Reports remove inline event attributes (`onclick`) and embed a strict SHA-256 CSP header with `connect-src 'none'` and `no-referrer`.

## Production Deployment Checklist

1. Run `npm run lint` and `npm run build:offline` so `NetArch-Studio-Pro-Offline.html` and `security-headers.conf` are regenerated together with matching script hashes.
2. Run `npm test` (including `tests/security.test.ts`) before tagging a release.
3. Verify no secrets or `.env` files are committed to the repository.
4. Keep HTTPS enabled at the edge/host and confirm HTTP responses include the headers from `security-headers.conf`.

## Automatic Checks on GitHub

- **Security workflow** (`.github/workflows/security.yml`): type check, all tests, library audit, a check that the built page carries its security policy, and a CodeQL code scan. Runs on every change to `main`, on pull requests and every week.
- **Dependabot** (`.github/dependabot.yml`): proposes updates for libraries and GitHub Actions every month.
- GitHub Actions are pinned to exact commits, so a changed tag cannot bring in other code.

## Limits

No website can promise that it cannot be hacked. Designs are stored unencrypted in the user's own browser, so anyone who can use that browser profile, and some browser extensions, can read them. On a shared computer, export the design and clear the site data afterwards. The source code is public under the Apache License 2.0, so it can be copied by design.

## Reporting a Security Issue

Please report suspected security issues privately via a GitHub Security Advisory on the repository or by contacting the maintainer directly instead of opening a public issue with exploit details.
