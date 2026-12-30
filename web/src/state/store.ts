/**
 * App state + mutations. BAC is never stored — always derived from drinks + profile.
 * Mutations persist synchronously and notify the app loop via onInvalidate.
 */
import { simulate, type Profile } from '../engine';
import { units, useUnits, type Units } from '../lib/units';
import { PRESETS, type CustomDrink, type DrinkPreset } from '../data/presets';
import {
  DrinkSession,
  EditingState,
  MAX_RECENT,
  MAX_SESSIONS,
  StoredDrink,
  StoredWater,
  loadAgeConfirmed,
  hasRecentDrinks,
  loadCustomDrinks,
  loadDrinks,
  loadEditing,
  loadNudgeDismissed,
  loadOnboarded,
  loadProfile,
  loadRecentDrinks,
  loadSessions,
  loadUnits,
  loadWaters,
  saveAgeConfirmed,
  saveCustomDrinks,
  saveDrinks,
  saveEditing,
  saveNudgeDismissed,
  saveOnboarded,
  saveProfile,
  saveRecentDrinks,
  saveSessions,
  saveUnits,
  saveWaters,
} from './persistence';

/** A finished evening auto-archives once the newest drink is this old (and the level is 0.0). */
const AUTO_CLOSE_MS = 12 * 3600 * 1000;
/** One tap on "Wasser". */
export const WATER_ML = 250;

/** Identity of a drink template for de-duping the recent list (ignores label text drift). */
export function recentKey(p: DrinkPreset): string {
  return `${p.e}|${p.name}|${p.vol}|${p.abv}`;
}

function newId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `d${Date.now()}_${Math.floor(Math.random() * 1e9)}`;
  }
}

export class Store {
  profile: Profile;
  drinks: StoredDrink[];
  waters: StoredWater[];
  customDrinks: CustomDrink[];
  sessions: DrinkSession[];
  /** Drink templates in most-recently-added order — powers the quick-log row. */
  recentDrinks: DrinkPreset[];
  /** Non-null while editing a reopened past evening; holds the stashed live evening. */
  editing: EditingState | null;
  onboarded: boolean;
  ageConfirmed: boolean;
  /** The water hint is dismissed until the next drink is logged. */
  nudgeDismissed: boolean;

  /** Transient: minutes from real now on the Verlauf tab (0..720 future, negative = past). */
  shiftMin = 0;

  private listeners: Array<() => void> = [];

  constructor(now: number) {
    useUnits(loadUnits());
    this.profile = loadProfile();
    this.drinks = loadDrinks();
    this.waters = loadWaters();
    this.customDrinks = loadCustomDrinks();
    this.sessions = loadSessions();
    this.recentDrinks = loadRecentDrinks();
    this.editing = loadEditing();
    this.onboarded = loadOnboarded();
    this.ageConfirmed = loadAgeConfirmed();
    this.nudgeDismissed = loadNudgeDismissed();
    // Cold start for a returning user (no MRU yet): seed the row from tonight's
    // log, newest first, so it offers real drinks right away.
    if (!hasRecentDrinks() && this.drinks.length > 0) {
      const seed = new Map<string, DrinkPreset>();
      for (const d of this.drinks.slice().reverse()) {
        const p: DrinkPreset = { e: d.e, name: d.label, detail: d.detail, vol: d.volumeMl, abv: d.abvPercent };
        if (!seed.has(recentKey(p))) seed.set(recentKey(p), p);
      }
      this.recentDrinks = [...seed.values()].slice(0, MAX_RECENT);
      saveRecentDrinks(this.recentDrinks);
    }
    this.archiveIfFinished(now);
  }

  /** True while a reopened past evening is being edited (the live evening is stashed). */
  get editingPast(): boolean {
    return this.editing !== null;
  }

  /** Set up and confirmed to be 18 or older: only then the app may be used and show ads. */
  get ready(): boolean {
    return this.onboarded && this.ageConfirmed;
  }

  onInvalidate(fn: () => void): void {
    this.listeners.push(fn);
  }

  invalidate(): void {
    for (const fn of this.listeners) fn();
  }

  get units(): Units {
    return units();
  }

  /** Changes the display only; everything stored stays in ml, kg and cm. */
  setUnits(u: Units): void {
    useUnits(u);
    saveUnits(u);
    this.invalidate();
  }

  addDrink(p: DrinkPreset, timestamp: number): StoredDrink {
    const drink: StoredDrink = {
      id: newId(),
      timestamp,
      volumeMl: p.vol,
      abvPercent: p.abv,
      label: p.name,
      detail: p.detail,
      e: p.e,
    };
    this.rememberRecent(p);
    if (!this.editing) this.setNudge(false); // the hint is about tonight, not a reopened evening
    this.setDrinks(this.drinks.concat(drink));
    return drink;
  }

  /** Move a just-added drink template to the front of the quick-log memory. */
  private rememberRecent(p: DrinkPreset): void {
    const entry: DrinkPreset = { e: p.e, name: p.name, detail: p.detail, vol: p.vol, abv: p.abv };
    const k = recentKey(entry);
    this.recentDrinks = [entry, ...this.recentDrinks.filter((d) => recentKey(d) !== k)].slice(0, MAX_RECENT);
    saveRecentDrinks(this.recentDrinks);
  }

  /** Undo of an add: the quick-log row and a dismissed water hint go back to what they were. */
  undoAdd(id: string, before: { recentDrinks: DrinkPreset[]; customDrinks: CustomDrink[]; nudgeDismissed: boolean }): void {
    // An own drink was corrected or deleted in between: the older row would bring its old values back.
    if (before.customDrinks === this.customDrinks) {
      this.recentDrinks = before.recentDrinks;
      saveRecentDrinks(before.recentDrinks);
    }
    if (before.nudgeDismissed) this.setNudge(true);
    this.removeDrink(id);
  }

  removeDrink(id: string): void {
    this.setDrinks(this.drinks.filter((d) => d.id !== id));
  }

  /** Undo of a removal: the same entry comes back with its id and time. */
  restoreDrink(d: StoredDrink): void {
    if (!this.drinks.some((x) => x.id === d.id)) this.setDrinks(this.drinks.concat(d));
  }

  /** Patch a logged drink in place (time, amount, strength, or type) and persist. */
  updateDrink(id: string, patch: Partial<Omit<StoredDrink, 'id'>>): void {
    this.setDrinks(this.drinks.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  }

  addWater(timestamp: number): StoredWater {
    const water: StoredWater = { id: newId(), timestamp, volumeMl: WATER_ML };
    this.setWaters(this.waters.concat(water));
    return water;
  }

  removeWater(id: string): void {
    this.setWaters(this.waters.filter((w) => w.id !== id));
  }

  restoreWater(w: StoredWater): void {
    if (!this.waters.some((x) => x.id === w.id)) this.setWaters(this.waters.concat(w));
  }

  private setDrinks(drinks: StoredDrink[]): void {
    this.drinks = drinks;
    saveDrinks(drinks);
    this.invalidate();
  }

  private setWaters(waters: StoredWater[]): void {
    this.waters = waters;
    saveWaters(waters);
    this.invalidate();
  }

  /** Hide the water hint until another drink is logged. */
  dismissNudge(): void {
    this.setNudge(true);
    this.invalidate();
  }

  private setNudge(dismissed: boolean): void {
    this.nudgeDismissed = dismissed;
    saveNudgeDismissed(dismissed);
  }

  /** Remove tonight's whole log: drinks and water. */
  clearLog(): void {
    this.replaceLog([], []);
    this.setNudge(false);
    this.invalidate();
  }

  private replaceLog(drinks: StoredDrink[], waters: StoredWater[]): void {
    this.drinks = drinks;
    this.waters = waters;
    saveDrinks(drinks);
    saveWaters(waters);
  }

  addCustomDrink(fields: Omit<CustomDrink, 'id'>): CustomDrink {
    const drink: CustomDrink = { ...fields, id: newId() };
    this.customDrinks = this.customDrinks.concat(drink);
    saveCustomDrinks(this.customDrinks);
    this.invalidate();
    return drink;
  }

  updateCustomDrink(id: string, patch: Partial<Omit<CustomDrink, 'id'>>): void {
    const old = this.customDrinks.find((d) => d.id === id);
    if (!old) return;
    const next: CustomDrink = { ...old, ...patch };
    this.customDrinks = this.customDrinks.map((d) => (d.id === id ? next : d));
    saveCustomDrinks(this.customDrinks);
    this.replaceRecent(old, next);
    this.invalidate();
  }

  removeCustomDrink(id: string): void {
    const old = this.customDrinks.find((d) => d.id === id);
    if (!old) return;
    this.customDrinks = this.customDrinks.filter((d) => d.id !== id);
    saveCustomDrinks(this.customDrinks);
    this.replaceRecent(old, null);
    this.invalidate();
  }

  /**
   * The quick-log row holds copies of drinks. When an own drink is corrected or
   * deleted its copy must follow, or one tap would keep logging the old strength.
   */
  private replaceRecent(old: DrinkPreset, next: DrinkPreset | null): void {
    const k = recentKey(old);
    // The same drink still exists as a preset or a second own drink: leave its copy alone.
    if ([...PRESETS, ...this.customDrinks].some((d) => recentKey(d) === k)) return;
    const seen = new Set<string>();
    this.recentDrinks = this.recentDrinks
      .flatMap((d): DrinkPreset[] => {
        if (recentKey(d) !== k) return [d];
        return next ? [{ e: next.e, name: next.name, detail: next.detail, vol: next.vol, abv: next.abv }] : [];
      })
      .filter((d) => !seen.has(recentKey(d)) && !!seen.add(recentKey(d)));
    saveRecentDrinks(this.recentDrinks);
  }

  /** Close the current evening into history and reset the log. No-op without drinks. */
  closeSession(now: number): void {
    if (this.editing) {
      this.finishEditing(now); // a reopened past evening is never re-archived as a new session
      return;
    }
    if (this.drinks.length === 0) return;
    this.archiveLog(now);
    this.invalidate();
  }

  removeSession(id: string): void {
    this.sessions = this.sessions.filter((s) => s.id !== id);
    saveSessions(this.sessions);
    this.invalidate();
  }

  restoreSession(session: DrinkSession): void {
    if (this.sessions.some((s) => s.id === session.id)) return;
    this.sessions = [session, ...this.sessions].slice(0, MAX_SESSIONS);
    saveSessions(this.sessions);
    this.invalidate();
  }

  /**
   * Reopen an archived evening for editing WITHOUT touching the live evening:
   * the ongoing evening is stashed (never archived), the past evening becomes the
   * editable log. finishEditing() writes the edits back to history and restores
   * the stashed live evening intact.
   */
  reopenSession(id: string): void {
    const session = this.sessions.find((s) => s.id === id);
    if (!session) return;
    // Preserve the LIVE evening across successive past edits; commit prior edits first.
    const stash = this.editing ? this.editing.stash : this.drinks;
    const stashWaters = this.editing ? this.editing.stashWaters : this.waters;
    if (this.editing) this.commitEditing();
    this.sessions = this.sessions.filter((s) => s.id !== id);
    this.editing = { session, stash, stashWaters };
    saveEditing(this.editing);
    saveSessions(this.sessions);
    this.replaceLog(session.drinks, session.waters);
    this.invalidate();
  }

  /** Leave editing mode: save the edited past evening back to history, restore the live evening. */
  finishEditing(now: number): void {
    if (!this.editing) return;
    this.commitEditing();
    const { stash, stashWaters } = this.editing;
    this.editing = null;
    saveSessions(this.sessions);
    this.replaceLog(stash, stashWaters);
    saveEditing(null);
    // The stashed evening may itself have gone stale while we were in the past
    // (e.g. editing started at night, finished days later) — same rule as at boot.
    this.archiveIfFinished(now);
    this.invalidate();
  }

  /** Rebuild the edited past evening back into `sessions` (dropped if emptied). No stash/log side effects. */
  private commitEditing(): void {
    const e = this.editing;
    if (!e || this.drinks.length === 0) return;
    this.sessions = [this.summarize(e.session.id, e.session.closedAt), ...this.sessions].slice(0, MAX_SESSIONS);
  }

  /** The current log as a closed evening, with peak and 0.0 time frozen at today's profile. */
  private summarize(id: string, closedAt: number): DrinkSession {
    const sim = simulate(this.drinks, this.profile);
    const times = this.drinks.map((d) => d.timestamp);
    const session: DrinkSession = {
      id,
      startedAt: Math.min(...times),
      endedAt: Math.max(...times),
      closedAt,
      peakBac: sim.peakBac,
      drinks: this.drinks,
      waters: this.waters,
    };
    if (sim.soberTime !== null) session.soberAt = sim.soberTime;
    return session;
  }

  private archiveLog(now: number): void {
    this.sessions = [this.summarize(newId(), now), ...this.sessions].slice(0, MAX_SESSIONS);
    saveSessions(this.sessions);
    this.replaceLog([], []);
    this.setNudge(false);
  }

  /**
   * Move a finished evening into history: last drink ≥ 12 h ago AND the estimate is
   * back at 0.0. The second condition matters after a heavy evening: archiving resets
   * the live value, which must never show 0,00 ‰ while alcohol is still being broken
   * down. Water without any drinks is no evening; it is dropped after the same time.
   * Skipped while editing a past evening (its drinks are old by definition).
   * Returns true when something changed; does not notify.
   */
  archiveIfFinished(now: number): boolean {
    if (this.editing) return false;
    const log = this.drinks.length > 0 ? this.drinks : this.waters;
    if (log.length === 0 || now - Math.max(...log.map((d) => d.timestamp)) < AUTO_CLOSE_MS) return false;
    if (this.drinks.length === 0) {
      this.replaceLog([], []);
      return true;
    }
    const sober = simulate(this.drinks, this.profile).soberTime;
    if (sober !== null && now < sober) return false;
    this.archiveLog(now);
    return true;
  }

  // Note: targetLimitPromille keeps the user's choice even while isNovice is on —
  // the engine's applicableLimit() enforces 0.0 for novices, so toggling the
  // switch off restores the previously selected limit (prototype behavior).
  setProfile(patch: Partial<Profile>): void {
    this.profile = { ...this.profile, ...patch };
    saveProfile(this.profile);
    this.invalidate();
  }

  finishOnboarding(): void {
    this.onboarded = true;
    this.ageConfirmed = true;
    saveOnboarded();
    saveAgeConfirmed();
    saveUnits(units()); // the starting units become this user's own
    saveProfile(this.profile); // persist even when the user accepted all defaults
    this.invalidate();
  }
}
