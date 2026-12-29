# Security Policy

## Production URL

- Hosted app: `https://netarch-studio-e2e.ai.studio/`
- Distribution model: **100% client-side static single-page app** (no backend server, no database, no user accounts, no telemetry, and no external API calls).

## Built-In Protections

### 1. Browser & Transport Security (`nginx.conf`, `security-headers.conf`)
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

## Reporting a Security Issue

Please report suspected security issues privately via a GitHub Security Advisory on the repository or by contacting the maintainer directly instead of opening a public issue with exploit details.
