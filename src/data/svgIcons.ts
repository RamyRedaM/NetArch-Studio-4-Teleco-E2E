/**
 * Inline SVG element icons (viewBox="0 0 64 64"): navy tiles with white symbols,
 * and dashed outlines for zones. Supports 2D flat and 2.5D isometric styling.
 * Pure vector markup — zero external dependencies.
 */

import { escapeSvgText, safeHexColor } from './../io/security';

/**
 * Navy tile with a white symbol, the usual look of operator HLD slides.
 * Symbols are drawn in the area x 14..50, y 9..39; the short code sits below.
 */
const TILE_SYMBOLS: Record<string, string> = {
  // Loop with traffic in and out: mobility, session and gateway functions
  'tile-gateway': '<circle cx="32" cy="24" r="10.5"/><path d="M32 13.5h17m-4.5-4 4.5 4-4.5 4M32 34.5H15m4.5-4-4.5 4 4.5 4"/>',
  // Subscriber data and registries
  'tile-database': '<ellipse cx="32" cy="13.5" rx="10.5" ry="4"/><path d="M21.5 13.5v21c0 2.2 4.7 4 10.5 4s10.5-1.8 10.5-4v-21"/>',
  // Two arrows in, two arrows out: switching, routing and selection
  'tile-router': '<path d="M29 21 19 11m0 7v-7h7M35 27l10 10m0-7v7h-7M46 10 36 20m0-7v7h7M18 38l10-10m0 7v-7h-7"/>',
  // Rack: baseband, controllers, orchestration and applications
  'tile-server': '<path d="M22 10h20v28H22ZM22 19.3h20M22 28.7h20M26.5 14.7h11M26.5 24h11M26.5 33.3h11"/>',
  // Cloud platforms
  'tile-cloud': '<path d="M22 36h21a7 7 0 0 0 1.3-13.9A10.5 10.5 0 0 0 24 19.5 8.3 8.3 0 0 0 22 36Z"/>',
  // Antenna with radio waves
  tower: '<circle cx="32" cy="19" r="2.2" fill="#ffffff"/><path d="M32 22 27 39M32 22l5 17M29 32.5h6M26.8 24.2a7.4 7.4 0 0 1 0-10.4M37.2 24.2a7.4 7.4 0 0 0 0-10.4M22.6 28.4a13.3 13.3 0 0 1 0-18.8M41.4 28.4a13.3 13.3 0 0 0 0-18.8"/>',
  'radio-unit': '<path d="M24 9h16v30H24ZM29 14v14M35 14v14M29 39v-5h6v5"/>',
  endpoint: '<path d="M25 9h14a2 2 0 0 1 2 2v26a2 2 0 0 1-2 2H25a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2ZM30 34.5h4M23 30h18"/>',
  switch: '<path d="M16 17h32m-5-5 5 5-5 5M48 31H16m5-5-5 5 5 5"/>',
  firewall: '<path d="M16 11h32v26H16ZM16 19.7h32M16 28.3h32M27 11v8.7M38 11v8.7M21.5 19.7v8.6M32 19.7v8.6M42.5 19.7v8.6M27 28.3V37M38 28.3V37"/>',
  optical: '<path d="M32 11 44 35H20ZM12 25h13M39.5 25 52 17M40 27h12M41 30l11 6"/>',
  clock: '<circle cx="32" cy="24" r="14"/><path d="M32 15v9l6 4"/>',
  mef: '<path d="M16 14h22l10 10-10 10H16ZM24 20l4 4-4 4M31 20l4 4-4 4"/>',
  microwave: '<path d="M22 11a18 18 0 0 0 17 23ZM30.500 22.500 38 15M27 31l-5 8M18 39h16"/><circle cx="39" cy="14" r="1.6" fill="#ffffff"/>',
  gpu: '<path d="M21 13h22v22H21ZM27 19h10v10H27ZM26 13V9M32 13V9M38 13V9M26 39v-4M32 39v-4M38 39v-4M21 18h-4M21 24h-4M21 30h-4M47 18h-4M47 24h-4M47 30h-4"/>',
  // Handset: IMS voice functions
  ims: '<path d="M24 11l5 1.500 1.500 7-3.500 2.500a17 17 0 0 0 7 8l3-3 7 2 1 5.500c-1 2.700-3.500 3.500-6 3C29.500 35.800 21.500 27 20.500 17c-.2-2.600 1-5 3.500-6Z"/>',
  satellite: '<path d="M27 19h10v10H27ZM12 20h11v8H12ZM41 20h11v8H41ZM23 24h4M37 24h4M17.500 20v8M46.500 20v8M32 29v4M27 36a7 4 0 0 0 10 0"/>',
  ris: '<path d="M19 11h26v26H19ZM27.700 11v26M36.300 11v26M19 19.700h26M19 28.300h26"/>',
};

const TILE_ALIAS: Record<string, string> = {
  router: 'tile-router',
  storage: 'tile-database',
  server: 'tile-server',
  cloud: 'tile-cloud',
  'core-up': 'tile-gateway',
  'tower-ai': 'tower',
};

function tileMarkup(symbol: string, accent: string, code: string): string {
  return `
        <rect x="6" y="4" width="52" height="54" rx="3" fill="#0a1a3f" stroke="${accent}" stroke-width="1.6"/>
        <g fill="none" stroke="#ffffff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${symbol}</g>
        <text x="32" y="52" text-anchor="middle" font-size="9" font-weight="700" fill="#ffffff" font-family="ui-monospace,monospace">${code}</text>
      `;
}

export function getElementSvgMarkup(
  iconKey: string,
  accent: string,
  shortCode: string,
  isometric = false,
  isDark = true
): string {
  const textFill = isDark ? '#f8fafc' : '#0f172a';
  const isoTransform = isometric ? 'transform="translate(0,2) scale(1,0.92)"' : '';
  const shadow = isometric
    ? `<ellipse cx="32" cy="56" rx="22" ry="5" fill="${isDark ? 'rgba(0,0,0,0.45)' : 'rgba(15,23,42,0.14)'}"/>`
    : '';
  const code = escapeSvgText(shortCode.slice(0, 7));
  const safeAccent = safeHexColor(accent, '#38bdf8');
  const symbol = TILE_SYMBOLS[TILE_ALIAS[iconKey] ?? iconKey] ?? '';
  const body = iconKey === 'zone'
    ? `
        <rect x="8" y="12" width="48" height="40" rx="6" fill="${safeAccent}" fill-opacity="0.1" stroke="${safeAccent}" stroke-width="2" stroke-dasharray="5 3"/>
        <rect x="14" y="18" width="18" height="6" rx="2" fill="${safeAccent}" fill-opacity="0.45"/>
        <text x="32" y="38" text-anchor="middle" font-size="8.2" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `
    : tileMarkup(symbol, safeAccent, code);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="100%" height="100%">${shadow}<g ${isoTransform}>${body}</g></svg>`;
}
