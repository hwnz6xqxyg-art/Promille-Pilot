/** Number, time and date formatting in the app's language. */
import { LOCALE, tr } from './lang';
import { ML_PER_FL_OZ, units } from './units';

const nf2 = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf1 = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 });

const CLOCK_12H = new Intl.DateTimeFormat(LOCALE, { hour: 'numeric' }).resolvedOptions().hour12 === true;

/** "0,52" (clamped at 0, always 2 decimals). */
export function fmtP(v: number): string {
  return nf2.format(Math.max(0, v || 0));
}

/** "0,7" — always one decimal, for factors and limits. */
const nfDec = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export function fmtDec(v: number): string {
  return nfDec.format(v);
}

/** "500" / "5,4" — one decimal max. */
export function fmtN1(v: number): string {
  return nf1.format(v);
}

/**
 * Preset-style volume·strength subtitle: liters for clean 100 ml multiples
 * ("0,5 l · 5 %"), cl for clean shots ("2 cl · 40 %"), else exact ml
 * ("250 ml · 9,5 %") — never rounds the volume misleadingly. US: "16,9 fl oz · 5 %".
 */
export function fmtDrinkDetail(vol: number, abv: number): string {
  let volStr: string;
  if (units() === 'us') volStr = fmtVol(vol);
  else if (vol >= 100 && vol % 100 === 0) volStr = `${fmtN1(vol / 1000)} l`;
  else if (vol < 100 && vol % 10 === 0) volStr = `${fmtN1(vol / 10)} cl`;
  else volStr = `${fmtN1(vol)} ml`;
  return `${volStr} · ${fmtAbv(abv)}`;
}

/** "vor 30 min" / "30 min ago" */
export function ago(ms: number): string {
  return tr(`vor ${fmtDur(ms)}`, `${fmtDur(ms)} ago`);
}

/** "5,4 %" / "5.4%" */
export function fmtAbv(abv: number): string {
  return `${fmtN1(abv)}${tr(' %', '%')}`;
}

/** "500 ml" or "16,9 fl oz", for steppers and water. */
export function fmtVol(ml: number): string {
  return units() === 'us' ? `${fmtN1(ml / ML_PER_FL_OZ)} fl oz` : `${fmtN1(ml)} ml`;
}

/** "23:41"; English follows the region: "23:41" or "11:41 PM". */
export function fmtClock(ms: number): string {
  const hour = CLOCK_12H ? 'numeric' : '2-digit';
  // No break between "11:41" and "PM" (some systems put a narrow space there).
  return new Date(ms).toLocaleTimeString(LOCALE, { hour, minute: '2-digit' }).replace(/\s/g, '\u00a0');
}

/** "Sa., 12.07." / "Sat, 12 Jul" — weekday + short date for the session history. */
export function fmtDate(ms: number): string {
  return new Date(ms).toLocaleDateString(
    LOCALE,
    tr<Intl.DateTimeFormatOptions>({ weekday: 'short', day: '2-digit', month: '2-digit' }, { weekday: 'short', day: 'numeric', month: 'short' }),
  );
}

/** "45 min" / "2 h" / "2 h 10 min" (clamped at 0). */
export function fmtDur(ms: number): string {
  const m = Math.round(Math.max(0, ms) / 60000);
  const h = Math.floor(m / 60);
  const mm = m % 60;
  if (h <= 0) return `${mm} min`;
  if (mm === 0) return `${h} h`;
  return `${h} h ${mm} min`;
}

export const TOMORROW = tr('morgen', 'tomorrow');

/** "morgen" / "übermorgen" / "Do." when `ms` falls on a later calendar day than `now`, else "". */
export function fmtDayHint(ms: number, now: number): string {
  const day = (t: number) => {
    const d = new Date(t);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
  };
  const diff = day(ms) - day(now);
  if (diff <= 0) return '';
  if (diff === 1) return TOMORROW;
  if (diff === 2) return tr('übermorgen', 'in 2 days');
  return fmtWeekday(ms);
}

/** "Donnerstag" / "Thursday" */
export function fmtWeekday(ms: number): string {
  return new Date(ms).toLocaleDateString(LOCALE, { weekday: 'long' });
}

/** "20:15 Uhr" / "20:15" */
export function fmtClockLong(ms: number): string {
  return `${fmtClock(ms)}${tr(' Uhr', '')}`;
}

/** "1 Drink" / "3 Drinks" */
export function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function fmtDrinks(n: number): string {
  return count(n, tr('Drink', 'drink'), tr('Drinks', 'drinks'));
}
