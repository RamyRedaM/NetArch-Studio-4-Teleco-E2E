import { AR, AR_PATTERNS } from './ar';

export type Lang = 'en' | 'ar';
const KEY = 'netarch-studio-lang';

function saved(): Lang {
  try {
    return localStorage.getItem(KEY) === 'ar' ? 'ar' : 'en';
  } catch {
    return 'en';
  }
}

let lang: Lang = typeof localStorage === 'undefined' ? 'en' : saved();
export const getLang = () => lang;
export const isRtl = () => lang === 'ar';
export function setLang(next: Lang) {
  lang = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // the choice then lasts for this visit only
  }
}

/** Translates one piece of interface text. Text that is not in the dictionary stays as it is. */
export function t(text: string): string {
  if (lang === 'en') return text;
  const key = text.trim();
  if (!key) return text;
  const hit = AR[key] ?? fromPattern(key);
  if (hit === undefined) return text;
  const at = text.indexOf(key);
  return text.slice(0, at) + hit + text.slice(at + key.length);
}

function fromPattern(key: string): string | undefined {
  for (const [rx, out] of AR_PATTERNS) if (rx.test(key)) return key.replace(rx, out);
  return undefined;
}
