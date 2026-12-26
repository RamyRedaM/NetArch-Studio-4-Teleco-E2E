/**
 * Standards-recognized inline SVG silhouettes (viewBox="0 0 64 64")
 * Supporting both 2D Engineering Flat and 2.5D Isometric styling.
 * Pure vector markup — zero external dependencies, 100% offline.
 */

export function getElementSvgMarkup(
  iconKey: string,
  accent: string,
  shortCode: string,
  isometric = false,
  isDark = true
): string {
  const stroke = isDark ? '#e2e8f0' : '#0f172a';
  const fillDark = isDark ? '#162235' : '#ffffff';
  const fillMid = isDark ? '#1f304a' : '#eef2f7';
  const textFill = isDark ? '#f8fafc' : '#0f172a';
  const isoTransform = isometric ? 'transform="translate(0,2) scale(1,0.92)"' : '';
  const shadow = isometric
    ? `<ellipse cx="32" cy="56" rx="22" ry="5" fill="${isDark ? 'rgba(0,0,0,0.45)' : 'rgba(15,23,42,0.14)'}"/>`
    : '';
  const code = shortCode.slice(0, 7);

  let body = '';
  switch (iconKey) {
    case 'router':
      body = `
        <path d="M10 22a22 9 0 0 1 44 0v20a22 9 0 0 1-44 0Z" fill="${fillDark}" stroke="${accent}" stroke-width="2.2"/>
        <ellipse cx="32" cy="22" rx="22" ry="9" fill="${fillMid}" stroke="${accent}" stroke-width="2"/>
        <path d="M21 20h9m-3-3 3 3-3 3M43 24h-9m3-3-3 3 3 3M32 15v5m-2.5-2.5L32 15l2.5 2.5M32 29v-5m-2.5 2.5L32 29l2.5-2.5" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <text x="32" y="42" text-anchor="middle" font-size="9.5" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'switch':
      body = `
        <polygon points="8,24 22,15 56,15 44,24" fill="${fillMid}" stroke="${accent}" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="8,24 44,24 44,44 8,44" fill="${fillDark}" stroke="${accent}" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="44,24 56,15 56,35 44,44" fill="${fillMid}" stroke="${accent}" stroke-width="2" stroke-linejoin="round"/>
        <path d="M15 30h16m-3-2.5 3 2.5-3 2.5M37 36H21m3-2.5-3 2.5 3 2.5" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <text x="31" y="21.5" text-anchor="middle" font-size="7.2" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'firewall':
      body = `
        <rect x="10" y="14" width="44" height="36" rx="4" fill="${fillDark}" stroke="${accent}" stroke-width="2.2"/>
        <path d="M10 26h44M10 38h44M25 14v12M40 14v12M18 26v12M32 26v12M46 26v12M25 38v12M40 38v12" stroke="${accent}" stroke-width="1.2" opacity="0.6"/>
        <path d="M32 19l9 3.5v7.5c0 5.5-4 9.5-9 11.5-5-2-9-6-9-11.5v-7.5Z" fill="${accent}" fill-opacity="0.22" stroke="${stroke}" stroke-width="1.6"/>
        <text x="32" y="34" text-anchor="middle" font-size="7.5" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'optical':
      body = `
        <polygon points="32,10 55,46 9,46" fill="${fillDark}" stroke="${accent}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M6 31h15M43 24l15-3M46 31l12 0M43 38l15 4" stroke="${accent}" stroke-width="2" stroke-linecap="round"/>
        <path d="M21 31h22" stroke="${stroke}" stroke-width="1.5" stroke-dasharray="2 2"/>
        <text x="32" y="42" text-anchor="middle" font-size="7.8" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'clock':
      body = `
        <circle cx="32" cy="31" r="21" fill="${fillDark}" stroke="${accent}" stroke-width="2.2"/>
        <circle cx="32" cy="31" r="15.5" fill="none" stroke="${accent}" stroke-width="1.2" stroke-dasharray="3 2.5"/>
        <path d="M32 19v12l8 5" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <path d="M18 46l5-4 5 8 5-8 5 4" stroke="${accent}" stroke-width="1.6" fill="none" stroke-linecap="round"/>
        <text x="32" y="59" text-anchor="middle" font-size="7.2" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'mef':
      body = `
        <polygon points="10,20 42,20 54,32 42,44 10,44 20,32" fill="${fillDark}" stroke="${accent}" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M22 28l6 4-6 4M32 28l6 4-6 4" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        <text x="32" y="55" text-anchor="middle" font-size="7.5" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'microwave':
      body = `
        <path d="M18 14c12 0 22 10 22 22" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round"/>
        <path d="M18 22c7.5 0 14 6.5 14 14" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/>
        <line x1="25" y1="29" x2="12" y2="50" stroke="${accent}" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="8" y1="50" x2="26" y2="50" stroke="${stroke}" stroke-width="2"/>
        <path d="M36 16c6 2 10 6 12 12M41 11c8 3 13 8 15 16" fill="none" stroke="${accent}" stroke-width="1.6" stroke-linecap="round"/>
        <text x="41" y="48" text-anchor="middle" font-size="8" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'tower':
      body = `
        <path d="M32 18L20 52h24L32 18Z" fill="${fillDark}" stroke="${accent}" stroke-width="2.1" stroke-linejoin="round"/>
        <path d="M24 41h16M27 31h10M21 50l19-16M43 50L24 34" stroke="${accent}" stroke-width="1.2" opacity="0.7"/>
        <circle cx="32" cy="17" r="3.2" fill="${accent}"/>
        <path d="M23 12c-3 3-3 7 0 10M41 12c3 3 3 7 0 10M17 8c-5 5-5 13 0 18M47 8c5 5 5 13 0 18" fill="none" stroke="${accent}" stroke-width="1.8" stroke-linecap="round"/>
        <text x="32" y="61" text-anchor="middle" font-size="7.5" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'tower-ai':
      body = `
        <path d="M32 18L21 50h22L32 18Z" fill="${fillDark}" stroke="${accent}" stroke-width="2.1" stroke-linejoin="round"/>
        <polygon points="32,8 39,14 32,20 25,14" fill="${accent}" fill-opacity="0.3" stroke="${stroke}" stroke-width="1.5"/>
        <path d="M18 11c-4 4-4 10 0 14M46 11c4 4 4 10 0 14" fill="none" stroke="${accent}" stroke-width="1.8" stroke-linecap="round"/>
        <circle cx="27" cy="36" r="2.2" fill="${stroke}"/>
        <circle cx="37" cy="36" r="2.2" fill="${stroke}"/>
        <circle cx="32" cy="43" r="2.2" fill="${accent}"/>
        <path d="M27 36l10 0M27 36l5 7M37 36l-5 7" stroke="${stroke}" stroke-width="1.2"/>
        <text x="32" y="60" text-anchor="middle" font-size="7.8" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'radio-unit':
      body = `
        <rect x="14" y="13" width="36" height="36" rx="5" fill="${fillDark}" stroke="${accent}" stroke-width="2.2"/>
        <line x1="22" y1="20" x2="22" y2="42" stroke="${accent}" stroke-width="2.2"/>
        <line x1="30" y1="20" x2="30" y2="42" stroke="${accent}" stroke-width="2.2"/>
        <line x1="38" y1="20" x2="38" y2="42" stroke="${accent}" stroke-width="2.2"/>
        <line x1="46" y1="20" x2="46" y2="42" stroke="${stroke}" stroke-width="1.4" opacity="0.5"/>
        <text x="32" y="59" text-anchor="middle" font-size="7.6" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'satellite':
      body = `
        <rect x="24" y="22" width="16" height="18" rx="3" fill="${fillDark}" stroke="${accent}" stroke-width="2"/>
        <rect x="6" y="25" width="16" height="12" rx="1.5" fill="${accent}" fill-opacity="0.25" stroke="${accent}" stroke-width="1.6"/>
        <rect x="42" y="25" width="16" height="12" rx="1.5" fill="${accent}" fill-opacity="0.25" stroke="${accent}" stroke-width="1.6"/>
        <path d="M11 25v12M16 25v12M47 25v12M52 25v12" stroke="${stroke}" stroke-width="1" opacity="0.6"/>
        <path d="M32 40v8M26 48c3 3 9 3 12 0" fill="none" stroke="${stroke}" stroke-width="1.7" stroke-linecap="round"/>
        <text x="32" y="60" text-anchor="middle" font-size="7.5" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'cloud':
      body = `
        <path d="M17 44h30a10 10 0 0 0 2-19.8A13 13 0 0 0 24.5 18 11 11 0 0 0 10 29a10 10 0 0 0 7 15Z" fill="${fillDark}" stroke="${accent}" stroke-width="2.2" stroke-linejoin="round"/>
        <text x="32" y="36" text-anchor="middle" font-size="8.6" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'server':
      body = `
        <rect x="12" y="10" width="40" height="13" rx="2.5" fill="${fillDark}" stroke="${accent}" stroke-width="1.9"/>
        <rect x="12" y="26" width="40" height="13" rx="2.5" fill="${fillMid}" stroke="${accent}" stroke-width="1.9"/>
        <rect x="12" y="42" width="40" height="13" rx="2.5" fill="${fillDark}" stroke="${accent}" stroke-width="1.9"/>
        <circle cx="19" cy="16.5" r="2" fill="${accent}"/>
        <circle cx="19" cy="32.5" r="2" fill="${accent}"/>
        <circle cx="19" cy="48.5" r="2" fill="${accent}"/>
        <path d="M26 16.5h18M26 32.5h18M26 48.5h18" stroke="${stroke}" stroke-width="1.6" opacity="0.65"/>
        <text x="32" y="62.5" text-anchor="middle" font-size="6.8" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'gpu':
      body = `
        <rect x="11" y="11" width="42" height="40" rx="5" fill="${fillDark}" stroke="${accent}" stroke-width="2.2"/>
        <rect x="18" y="18" width="12" height="12" rx="1.5" fill="${accent}" fill-opacity="0.3" stroke="${accent}" stroke-width="1.5"/>
        <rect x="34" y="18" width="12" height="12" rx="1.5" fill="${accent}" fill-opacity="0.3" stroke="${accent}" stroke-width="1.5"/>
        <rect x="18" y="34" width="12" height="12" rx="1.5" fill="${accent}" fill-opacity="0.2" stroke="${stroke}" stroke-width="1.2"/>
        <rect x="34" y="34" width="12" height="12" rx="1.5" fill="${accent}" fill-opacity="0.2" stroke="${stroke}" stroke-width="1.2"/>
        <path d="M20 7v4M32 7v4M44 7v4M20 51v4M32 51v4M44 51v4" stroke="${stroke}" stroke-width="1.5"/>
        <text x="32" y="62.5" text-anchor="middle" font-size="6.8" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'k8s':
      body = `
        <polygon points="32,8 52,19 52,41 32,52 12,41 12,19" fill="${fillDark}" stroke="${accent}" stroke-width="2.2" stroke-linejoin="round"/>
        <circle cx="32" cy="30" r="10" fill="none" stroke="${accent}" stroke-width="1.8"/>
        <path d="M32 16v28M19 23l26 14M45 23L19 37" stroke="${stroke}" stroke-width="1.3" opacity="0.7"/>
        <text x="32" y="62" text-anchor="middle" font-size="7.2" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'storage':
      body = `
        <ellipse cx="32" cy="15" rx="20" ry="7" fill="${fillMid}" stroke="${accent}" stroke-width="2"/>
        <path d="M12 15v12a20 7 0 0 0 40 0V15" fill="${fillDark}" stroke="${accent}" stroke-width="2"/>
        <path d="M12 27v12a20 7 0 0 0 40 0V27" fill="${fillDark}" stroke="${accent}" stroke-width="2"/>
        <path d="M12 39v10a20 7 0 0 0 40 0V39" fill="${fillDark}" stroke="${accent}" stroke-width="2"/>
        <text x="32" y="61" text-anchor="middle" font-size="7.2" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'core-cp':
      body = `
        <polygon points="32,7 54,19 54,43 32,55 10,43 10,19" fill="${fillDark}" stroke="${accent}" stroke-width="2.2" stroke-linejoin="round"/>
        <polygon points="32,12 49,21.5 49,40.5 32,50 15,40.5 15,21.5" fill="none" stroke="${accent}" stroke-width="1" opacity="0.5"/>
        <text x="32" y="34" text-anchor="middle" font-size="10.2" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'core-up':
      body = `
        <rect x="9" y="13" width="46" height="36" rx="8" fill="${fillDark}" stroke="${accent}" stroke-width="2.3"/>
        <path d="M16 41h32m-5-3.5 5 3.5-5 3.5" stroke="${accent}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="32" y="31" text-anchor="middle" font-size="10.2" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'ims':
      body = `
        <rect x="10" y="14" width="44" height="34" rx="17" fill="${fillDark}" stroke="${accent}" stroke-width="2.2"/>
        <path d="M22 21c2 4 4 4 6 2" stroke="${accent}" stroke-width="1.5" fill="none" opacity="0.7"/>
        <text x="32" y="35" text-anchor="middle" font-size="9.5" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'ric':
      body = `
        <polygon points="18,12 46,12 56,31 46,50 18,50 8,31" fill="${fillDark}" stroke="${accent}" stroke-width="2.2" stroke-linejoin="round"/>
        <circle cx="32" cy="23" r="3" fill="${accent}"/>
        <circle cx="23" cy="37" r="3" fill="${stroke}"/>
        <circle cx="41" cy="37" r="3" fill="${stroke}"/>
        <path d="M32 23l-9 14M32 23l9 14M23 37h18" stroke="${accent}" stroke-width="1.5"/>
        <text x="32" y="61" text-anchor="middle" font-size="7.2" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'endpoint':
      body = `
        <rect x="20" y="9" width="24" height="42" rx="4" fill="${fillDark}" stroke="${accent}" stroke-width="2.2"/>
        <rect x="23.5" y="14" width="17" height="28" rx="1.5" fill="${accent}" fill-opacity="0.16"/>
        <circle cx="32" cy="46.5" r="2" fill="${stroke}"/>
        <text x="32" y="31" text-anchor="middle" font-size="7.6" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'ris':
      body = `
        <rect x="12" y="10" width="40" height="40" rx="3" fill="${fillDark}" stroke="${accent}" stroke-width="2.2"/>
        <path d="M22 10v40M32 10v40M42 10v40M12 20h40M12 30h40M12 40h40" stroke="${accent}" stroke-width="1.1" opacity="0.65"/>
        <rect x="22" y="20" width="10" height="10" fill="${accent}" fill-opacity="0.35"/>
        <rect x="32" y="30" width="10" height="10" fill="${accent}" fill-opacity="0.35"/>
        <text x="32" y="61" text-anchor="middle" font-size="7.5" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    case 'zone':
      body = `
        <rect x="8" y="12" width="48" height="40" rx="6" fill="${accent}" fill-opacity="0.1" stroke="${accent}" stroke-width="2" stroke-dasharray="5 3"/>
        <rect x="14" y="18" width="18" height="6" rx="2" fill="${accent}" fill-opacity="0.45"/>
        <text x="32" y="38" text-anchor="middle" font-size="8.2" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
      break;
    default:
      body = `
        <rect x="10" y="13" width="44" height="36" rx="6" fill="${fillDark}" stroke="${accent}" stroke-width="2.2"/>
        <text x="32" y="35" text-anchor="middle" font-size="9.5" font-weight="700" fill="${textFill}" font-family="ui-monospace,monospace">${code}</text>
      `;
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="100%" height="100%">${shadow}<g ${isoTransform}>${body}</g></svg>`;
}
