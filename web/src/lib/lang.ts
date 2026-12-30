/**
 * German or English. Follows the device until the user picks one in the app. Fixed for
 * the life of the page: switching stores the choice and reloads, so every text, also
 * those built once at start, is in the same language.
 */
import { storageKey } from '../platform/channel';

export type Lang = 'de' | 'en';

const KEY = storageKey('lang');

function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'de' || saved === 'en') return saved;
  } catch {
    // private mode: follow the device
  }
  return /^de\b/i.test(navigator.language) ? 'de' : 'en';
}

export const LANG: Lang = detect();

/** For numbers, dates and the 12/24 h clock: English follows the device's region. */
export const LOCALE: string =
  LANG === 'de' ? 'de-DE' : [navigator.language, ...(navigator.languages ?? [])].find((l) => /^en-/i.test(l)) ?? 'en-GB';

/** A device set to US English, with the app in English. */
export const US_DEVICE: boolean = LANG === 'en' && /^en-US\b/i.test(navigator.language);

/** The text in the app's language. Both versions stand side by side so neither is forgotten. */
export function tr<T>(de: T, en: T): T {
  return LANG === 'de' ? de : en;
}

/** Stores the choice; the caller reloads the page. False if it could not be stored. */
export function saveLang(lang: Lang): boolean {
  try {
    localStorage.setItem(KEY, lang);
    return true;
  } catch (err) {
    console.error('lang: could not store the choice', err);
    return false;
  }
}

/**
 * Puts the English texts of index.html in place: data-en (content, may hold markup),
 * data-en-label (aria-label), data-en-placeholder. The template is ours, never user input.
 */
export function translatePage(): void {
  if (LANG === 'de') return;
  document.documentElement.lang = 'en';
  document.querySelectorAll<HTMLElement>('[data-en]').forEach((n) => (n.innerHTML = n.dataset.en!));
  document.querySelectorAll<HTMLElement>('[data-en-label]').forEach((n) => n.setAttribute('aria-label', n.dataset.enLabel!));
  document.querySelectorAll<HTMLElement>('[data-en-placeholder]').forEach((n) => n.setAttribute('placeholder', n.dataset.enPlaceholder!));
}
