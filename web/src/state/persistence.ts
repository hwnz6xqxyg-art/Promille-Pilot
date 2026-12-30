/**
 * localStorage persistence — versioned keys, validated on load, defaults on any failure.
 * Key names come from storageKey(), so the beta never touches the live app's data.
 */
import type { Units } from '../lib/units';
import { US_DEVICE } from '../lib/lang';
import type { Profile } from '../engine';
import { BETA_CONSERVATIVE, LIMIT_GENERAL } from '../engine';
import type { CustomDrink, DrinkPreset } from '../data/presets';
import { storageKey } from '../platform/channel';

export interface StoredDrink {
  id: string;
  timestamp: number;
  volumeMl: number;
  abvPercent: number;
  label: string;
  detail: string;
  e: string;
}

/** A glass of water. Listed and counted, but it never enters the ‰ calculation. */
export interface StoredWater {
  id: string;
  timestamp: number;
  volumeMl: number;
}

/** A closed evening: its drinks plus a summary frozen at close time. */
export interface DrinkSession {
  id: string;
  startedAt: number;
  endedAt: number;
  closedAt: number;
  /** Peak ‰ computed with the profile at close time — later profile edits don't rewrite history. */
  peakBac: number;
  /** Estimated return to 0.0, frozen like the peak. Absent in evenings closed by v1. */
  soberAt?: number;
  drinks: StoredDrink[];
  /** Always set after loading; v1 evenings were stored without it and load as []. */
  waters: StoredWater[];
}

const KEY_PROFILE = storageKey('profile');
const KEY_DRINKS = storageKey('drinks');
const KEY_WATERS = storageKey('waters');
const KEY_NUDGE = storageKey('nudgeDismissed');
const KEY_UNITS = storageKey('units');
const KEY_ONBOARDED = storageKey('onboarded');
const KEY_AGE = storageKey('ageConfirmed');
const KEY_CUSTOM = storageKey('customDrinks');
const KEY_SESSIONS = storageKey('sessions');
const KEY_EDITING = storageKey('editing');
const KEY_RECENT = storageKey('recentDrinks');

/** How many recently-added drink templates the quick-log row remembers. */
export const MAX_RECENT = 12;

/** An archived evening reopened for editing, with the live evening set aside. */
export interface EditingState {
  session: DrinkSession;
  stash: StoredDrink[];
  stashWaters: StoredWater[];
}

/** History cap — newest first; the oldest evenings fall off. */
export const MAX_SESSIONS = 30;

// Note: drinks are NOT age-pruned — the store's auto-archive moves finished evenings
// into the session history instead (nothing silently vanishes, and a reopened old
// evening survives reloads).

export function defaultProfile(): Profile {
  return {
    weightKg: 80,
    heightCm: 180,
    sex: 'male',
    distributionMode: 'seidl',
    eliminationRate: BETA_CONSERVATIVE,
    targetLimitPromille: LIMIT_GENERAL,
    isNovice: false,
  };
}

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full / private mode — the app still works, just without persistence
  }
}

/** Without a choice, new users on a US device start with US units; existing users keep metric. */
export function loadUnits(): Units {
  const saved = read(KEY_UNITS);
  if (saved === null && US_DEVICE && !loadOnboarded()) return 'us';
  return saved === 'us' ? 'us' : 'metric';
}

export function saveUnits(u: Units): void {
  write(KEY_UNITS, u);
}

export function loadProfile(): Profile {
  const p = read(KEY_PROFILE) as Partial<Profile> | null;
  const d = defaultProfile();
  if (!p || typeof p !== 'object') return d;
  const weightKg = typeof p.weightKg === 'number' && p.weightKg >= 40 && p.weightKg <= 160 ? p.weightKg : d.weightKg;
  const heightCm = typeof p.heightCm === 'number' && p.heightCm >= 140 && p.heightCm <= 210 ? p.heightCm : d.heightCm;
  const sex = p.sex === 'male' || p.sex === 'female' ? p.sex : d.sex;
  const limit = p.targetLimitPromille === 0 || p.targetLimitPromille === 0.3 || p.targetLimitPromille === 0.5
    ? p.targetLimitPromille
    : d.targetLimitPromille;
  const isNovice = typeof p.isNovice === 'boolean' ? p.isNovice : d.isNovice;
  // targetLimitPromille keeps the stored choice even for novices — the engine's
  // applicableLimit() enforces 0.0 while isNovice is set.
  return {
    ...d,
    weightKg,
    heightCm,
    sex,
    targetLimitPromille: limit,
    isNovice,
  };
}

export function saveProfile(p: Profile): void {
  write(KEY_PROFILE, p);
}

export function loadDrinks(): StoredDrink[] {
  return list(read(KEY_DRINKS), sanitizeDrink);
}

export function saveDrinks(drinks: StoredDrink[]): void {
  write(KEY_DRINKS, drinks);
}

export function loadWaters(): StoredWater[] {
  return list(read(KEY_WATERS), sanitizeWater);
}

export function saveWaters(waters: StoredWater[]): void {
  write(KEY_WATERS, waters);
}

/** Whether the water hint is dismissed until the next drink. */
export function loadNudgeDismissed(): boolean {
  return read(KEY_NUDGE) === true;
}

export function saveNudgeDismissed(dismissed: boolean): void {
  write(KEY_NUDGE, dismissed);
}

export function loadCustomDrinks(): CustomDrink[] {
  const arr = read(KEY_CUSTOM);
  if (!Array.isArray(arr)) return [];
  return arr
    .filter(
      (x): x is CustomDrink =>
        !!x &&
        typeof x === 'object' &&
        typeof (x as CustomDrink).id === 'string' &&
        typeof (x as CustomDrink).e === 'string' &&
        typeof (x as CustomDrink).name === 'string' &&
        typeof (x as CustomDrink).vol === 'number' &&
        (x as CustomDrink).vol > 0 &&
        typeof (x as CustomDrink).abv === 'number' &&
        (x as CustomDrink).abv > 0,
    )
    .map((x) => ({
      id: x.id,
      e: x.e,
      name: x.name,
      detail: typeof x.detail === 'string' ? x.detail : '',
      vol: x.vol,
      abv: x.abv,
    }));
}

export function saveCustomDrinks(drinks: CustomDrink[]): void {
  write(KEY_CUSTOM, drinks);
}

/**
 * The quick-log row's memory: drink templates in most-recently-added order.
 * Same field shape as a preset — enough to re-log the drink with one tap.
 */
export function loadRecentDrinks(): DrinkPreset[] {
  const arr = read(KEY_RECENT);
  if (!Array.isArray(arr)) return [];
  return arr
    .filter(
      (x): x is DrinkPreset =>
        !!x &&
        typeof x === 'object' &&
        typeof (x as DrinkPreset).e === 'string' &&
        typeof (x as DrinkPreset).name === 'string' &&
        typeof (x as DrinkPreset).vol === 'number' &&
        (x as DrinkPreset).vol > 0 &&
        typeof (x as DrinkPreset).abv === 'number' &&
        (x as DrinkPreset).abv > 0,
    )
    .map((x) => ({
      e: x.e,
      name: x.name,
      detail: typeof x.detail === 'string' ? x.detail : '',
      vol: x.vol,
      abv: x.abv,
    }))
    .slice(0, MAX_RECENT);
}

/** False only before the first save: an emptied list is a choice, not a missing one. */
export function hasRecentDrinks(): boolean {
  return read(KEY_RECENT) !== null;
}

export function saveRecentDrinks(list: DrinkPreset[]): void {
  write(KEY_RECENT, list.slice(0, MAX_RECENT));
}

/** Keep the valid entries of a stored array. */
function list<T>(v: unknown, sanitize: (x: unknown) => T | null): T[] {
  if (!Array.isArray(v)) return [];
  return v.map(sanitize).filter((x): x is T => x !== null);
}

function sanitizeWater(x: unknown): StoredWater | null {
  const w = x as StoredWater;
  if (
    !w ||
    typeof w !== 'object' ||
    typeof w.id !== 'string' ||
    typeof w.timestamp !== 'number' ||
    !isFinite(w.timestamp) ||
    typeof w.volumeMl !== 'number' ||
    !(w.volumeMl > 0)
  ) {
    return null;
  }
  return { id: w.id, timestamp: w.timestamp, volumeMl: w.volumeMl };
}

function sanitizeDrink(x: unknown): StoredDrink | null {
  const d = x as StoredDrink;
  if (
    !d ||
    typeof d !== 'object' ||
    typeof d.id !== 'string' ||
    typeof d.timestamp !== 'number' ||
    !isFinite(d.timestamp) ||
    typeof d.volumeMl !== 'number' ||
    !(d.volumeMl > 0) ||
    typeof d.abvPercent !== 'number' ||
    !(d.abvPercent > 0)
  ) {
    return null;
  }
  return {
    id: d.id,
    timestamp: d.timestamp,
    volumeMl: d.volumeMl,
    abvPercent: d.abvPercent,
    label: typeof d.label === 'string' ? d.label : 'Getränk',
    detail: typeof d.detail === 'string' ? d.detail : '',
    e: typeof d.e === 'string' ? d.e : '🥤',
  };
}

function sanitizeSession(x: unknown): DrinkSession | null {
  const s = x as DrinkSession;
  if (
    !s ||
    typeof s !== 'object' ||
    typeof s.id !== 'string' ||
    typeof s.startedAt !== 'number' ||
    !isFinite(s.startedAt) ||
    typeof s.endedAt !== 'number' ||
    !isFinite(s.endedAt) ||
    typeof s.closedAt !== 'number' ||
    !isFinite(s.closedAt) ||
    typeof s.peakBac !== 'number' ||
    !isFinite(s.peakBac) ||
    !Array.isArray(s.drinks)
  ) {
    return null;
  }
  const drinks = list(s.drinks, sanitizeDrink);
  if (drinks.length === 0) return null;
  const session: DrinkSession = {
    id: s.id,
    startedAt: s.startedAt,
    endedAt: s.endedAt,
    closedAt: s.closedAt,
    peakBac: s.peakBac,
    drinks,
    waters: list(s.waters, sanitizeWater),
  };
  if (typeof s.soberAt === 'number' && isFinite(s.soberAt)) session.soberAt = s.soberAt;
  return session;
}

export function loadSessions(): DrinkSession[] {
  return list(read(KEY_SESSIONS), sanitizeSession).slice(0, MAX_SESSIONS);
}

export function saveSessions(sessions: DrinkSession[]): void {
  write(KEY_SESSIONS, sessions.slice(0, MAX_SESSIONS));
}

export function loadEditing(): EditingState | null {
  const v = read(KEY_EDITING) as EditingState | null;
  if (!v || typeof v !== 'object') return null;
  const session = sanitizeSession(v.session);
  if (!session || !Array.isArray(v.stash)) return null;
  return { session, stash: list(v.stash, sanitizeDrink), stashWaters: list(v.stashWaters, sanitizeWater) };
}

export function saveEditing(v: EditingState | null): void {
  if (v === null) {
    try {
      localStorage.removeItem(KEY_EDITING);
    } catch {
      // ignore
    }
    return;
  }
  write(KEY_EDITING, v);
}

export function loadOnboarded(): boolean {
  return read(KEY_ONBOARDED) === 1;
}

export function saveOnboarded(): void {
  write(KEY_ONBOARDED, 1);
}

/** "I am 18 or older". Separate from `onboarded`, which v1 set without asking for it. */
export function loadAgeConfirmed(): boolean {
  return read(KEY_AGE) === 1;
}

export function saveAgeConfirmed(): void {
  write(KEY_AGE, 1);
}
