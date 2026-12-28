/** German number, time and date formatting. */
import { ML_PER_FL_OZ, units } from './units';

const nf2 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf1 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });

/** "0,52" (clamped at 0, always 2 decimals). */
export function fmtP(v: number): string {
  return nf2.format(Math.max(0, v || 0));
}

/** "0,7" — always one decimal, for factors and limits. */
const nfDec = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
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
  return `${volStr} · ${fmtN1(abv)} %`;
}

/** "500 ml" or "16,9 fl oz", for steppers and water. */
export function fmtVol(ml: number): string {
  return units() === 'us' ? `${fmtN1(ml / ML_PER_FL_OZ)} fl oz` : `${fmtN1(ml)} ml`;
}

/** "23:41" (24h). */
export function fmtClock(ms: number): string {
  return new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
}

/** "Sa., 12.07." — weekday + short date for the session history. */
export function fmtDate(ms: number): string {
  return new Date(ms).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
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

/** "morgen" / "übermorgen" / "Do." when `ms` falls on a later calendar day than `now`, else "". */
export function fmtDayHint(ms: number, now: number): string {
  const day = (t: number) => {
    const d = new Date(t);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
  };
  const diff = day(ms) - day(now);
  if (diff <= 0) return '';
  if (diff === 1) return 'morgen';
  if (diff === 2) return 'übermorgen';
  return new Date(ms).toLocaleDateString('de-DE', { weekday: 'long' });
}

/** "1 Drink" / "3 Drinks" */
export function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}
