/**
 * Security helpers for offline & production browser execution.
 * Protects against untrusted files, formula injection, unsafe URIs, and XML/ZIP abuse.
 */

export const MAX_IMPORT_BYTES = 100 * 1024 * 1024; // 100 MB raw upload guard
export const MAX_XML_BYTES = 25 * 1024 * 1024; // 25 MB XML document guard
export const MAX_DATA_URL_BYTES = 25 * 1024 * 1024; // 25 MB inline image guard

const SAFE_IMAGE_DATA_URL = /^data:image\/(?:png|jpe?g|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=\s]+$/i;
const SAFE_HEX_COLOR = /^#[0-9a-f]{3,8}$/i;

/**
 * Validates that an image URL is a base64-encoded raster/SVG data URI.
 * Blocks javascript:, file:, data:text/html, and outbound http(s): tracking pixels.
 */
export function safeImageDataUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > MAX_DATA_URL_BYTES) return '';
  return SAFE_IMAGE_DATA_URL.test(trimmed) ? trimmed : '';
}

/**
 * Neutralizes spreadsheet formula injection in CSV cells.
 * Keeps plain negative numbers (e.g. -12.5) and the standalone "-" placeholder intact.
 */
export function neutralizeCsvCell(value: unknown): string {
  const s = String(value ?? '');
  const needsGuard =
    /^[=+@\t\r]/.test(s) ||
    (/^-(?!\d+(?:\.\d+)?$)/.test(s) && s.length > 1);
  return needsGuard ? `'${s}` : s;
}

/** Removes the leading apostrophe guard added by neutralizeCsvCell when importing CSV back. */
export function stripCsvFormulaGuard(value: string): string {
  if (value.startsWith("'") && value.length > 1) {
    const rest = value.slice(1);
    if (/^[=+@\t\r]/.test(rest) || (/^-(?!\d+(?:\.\d+)?$)/.test(rest) && rest.length > 1)) {
      return rest;
    }
  }
  return value;
}

/** Rejects oversized XML inputs and entity expansion declarations (e.g. <!ENTITY). */
export function assertSafeXml(text: string, what: string): void {
  if (text.length > MAX_XML_BYTES) {
    throw new Error(`${what} is too large to import safely (limit: 25 MB of XML).`);
  }
  if (/<!\s*ENTITY\b/i.test(text)) {
    throw new Error(`${what} contains unsupported XML entity declarations and was blocked for safety.`);
  }
}

/** Rejects ZIP entry paths containing null bytes, backslashes, absolute roots, or ".." segments. */
export function isSafeZipEntryName(name: string): boolean {
  if (!name || name.includes('\0') || name.includes('\\')) return false;
  if (name.startsWith('/') || /^[A-Za-z]:/.test(name)) return false;
  const parts = name.split('/');
  return !parts.some((p) => p === '..');
}

/** Escapes text interpolated into inline SVG markup. */
export function escapeSvgText(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Allows only CSS hex colors; falls back otherwise. */
export function safeHexColor(color: unknown, fallback = '#38bdf8'): string {
  return typeof color === 'string' && SAFE_HEX_COLOR.test(color.trim()) ? color.trim() : fallback;
}
