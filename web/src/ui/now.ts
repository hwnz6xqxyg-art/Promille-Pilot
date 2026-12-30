/**
 * "Jetzt": the live level with the co-pilot, his speech bubble (plus water hint), the
 * two forecast tiles and the quick-log row. Always shows the real present.
 */
import { tr } from '../lib/lang';
import { drinkName } from '../data/drinknames';
import { assess, drinksSinceWater, waterNudgeDue, type Mood, type Status } from '../mood';
import { FORECAST_THRESHOLDS, type ThresholdForecast } from '../engine';
import { bubbleLine, nudgeLine, statusDetail, statusWord } from '../data/copy';
import { PRESETS, type DrinkPreset } from '../data/presets';
import { recentKey, type Store } from '../state/store';
import { el, qs, setText } from '../lib/dom';
import { fmtClock, fmtDayHint, fmtDec, fmtDrinkDetail, fmtDur, fmtP } from '../lib/format';
import type { Units } from '../lib/units';
import { bindPressStates } from '../lib/motion';
import { storageKey } from '../platform/channel';
import { pilotSvg } from './pilot';
import { skySvg } from './sky';

const FC_OPEN_KEY = storageKey('fcOpen');
const SLOTS = 3;
/** Shown until enough own drinks are known: Bier 0,5 l, Wein, Radler. */
const FALLBACK: DrinkPreset[] = [PRESETS[0], PRESETS[4], PRESETS[3]];

export interface NowActions {
  logDrink(p: DrinkPreset): void;
  logWater(): void;
  more(): void;
}

interface TileEls {
  root: HTMLElement;
  label: HTMLElement;
  main: HTMLElement;
  sub: HTMLElement;
}

export class Now {
  private pilot = qs<HTMLElement>('#pilot');
  private sky = qs<HTMLElement>('#sky');
  private value = qs<HTMLElement>('#bacValue');
  private word = qs<HTMLElement>('#statusWord');
  private detail = qs<HTMLElement>('#statusDetail');
  private bubble = qs<HTMLElement>('#bubbleText');
  private nudge = qs<HTMLElement>('#nudge');
  private nudgeText = qs<HTMLElement>('#nudgeText');
  private forecast = qs<HTMLElement>('#forecast');
  private preflight = qs<HTMLElement>('#preflight');
  private fcRows = qs<HTMLElement>('#fcRows');
  private fcToggle = qs<HTMLButtonElement>('#fcToggle');
  private quick = qs<HTMLElement>('#quickDrinks');
  private limitTile = this.tile('#tileLimit');
  private soberTile = this.tile('#tileSober');
  private rows: Array<{ main: HTMLElement; sub: HTMLElement }> = [];
  private mood: Mood | null = null;
  private slots: DrinkPreset[] = [];
  /** The units the quick drinks were last drawn in. */
  private slotUnits: Units | null = null;
  private fcOpen = false;
  /** Varies the first line from day to day, then moves on with every entry. */
  private seedBase = new Date().getDate();

  constructor(
    private store: Store,
    private actions: NowActions,
  ) {
    for (const limit of FORECAST_THRESHOLDS) {
      const row = el('div', 'fc-row');
      const value = el('span', 'fc-value');
      const main = el('b', 'num');
      const sub = el('span', 'num');
      value.append(main, sub);
      row.append(el('span', '', limit === 0 ? `${fmtDec(0)} ‰` : `${tr('unter', 'below')} ${fmtDec(limit)} ‰`), value);
      this.fcRows.appendChild(row);
      this.rows.push({ main, sub });
    }
    try {
      this.fcOpen = localStorage.getItem(FC_OPEN_KEY) === '1';
    } catch {
      // private mode — stay with the collapsed default
    }
    this.applyFcOpen();
    this.fcToggle.addEventListener('click', () => {
      this.fcOpen = !this.fcOpen;
      try {
        localStorage.setItem(FC_OPEN_KEY, this.fcOpen ? '1' : '0');
      } catch {
        // ignore
      }
      this.applyFcOpen();
    });

    qs('#quickWater').addEventListener('click', () => this.actions.logWater());
    qs('#quickMore').addEventListener('click', () => this.actions.more());
    qs('#nudgeWater').addEventListener('click', () => this.actions.logWater());
    qs('#nudgeLater').addEventListener('click', () => this.store.dismissNudge());
  }

  private tile(sel: string): TileEls {
    const root = qs<HTMLElement>(sel);
    const part = (c: string) => root.querySelector<HTMLElement>(c)!;
    return { root, label: part('.tile-label'), main: part('.tile-main'), sub: part('.tile-sub') };
  }

  private applyFcOpen(): void {
    this.fcRows.hidden = !this.fcOpen;
    this.fcToggle.setAttribute('aria-expanded', String(this.fcOpen));
  }

  /** Everything except the animated number (see setLevel). Returns the status it is based on. */
  update(now: number): Status {
    const { drinks, waters, profile } = this.store;
    const s = assess(drinks, profile, now);
    this.setMood(s.mood);
    setText(this.word, statusWord(s));
    setText(this.detail, statusDetail(s));
    setText(this.bubble, bubbleLine(s, this.seedBase + drinks.length + waters.length));

    const nudge =
      s.mood !== 'ready' && s.mood !== 'landed' && waterNudgeDue(drinks, waters, this.store.nudgeDismissed);
    this.nudge.hidden = !nudge;
    if (nudge) setText(this.nudgeText, nudgeLine(drinksSinceWater(drinks, waters)));
    // One message at a time; only the over-limit advice stays above the water hint.
    this.bubble.hidden = nudge && s.mood !== 'grounded';

    this.forecast.hidden = s.mood === 'ready';
    this.preflight.hidden = s.mood !== 'ready';
    if (s.limitForecast && s.soberForecast) {
      // With a limit of 0,0 both tiles would say the same: keep the one.
      this.limitTile.root.hidden = s.limit === 0;
      setText(this.limitTile.label, `${tr('geschätzt unter', 'estimated below')} ${fmtDec(s.limit)}\u00a0‰`);
      this.fillTile(this.limitTile, s.limitForecast, now);
      this.fillTile(this.soberTile, s.soberForecast, now);
      s.forecasts.forEach((f, i) => this.fill(this.rows[i].main, this.rows[i].sub, f, now));
    }
    return s;
  }

  private fillTile(t: TileEls, f: ThresholdForecast, now: number): void {
    this.fill(t.main, t.sub, f, now);
    t.root.classList.toggle('is-reached', f.alreadyBelow);
  }

  private fill(main: HTMLElement, sub: HTMLElement, f: ThresholdForecast, now: number): void {
    if (f.time !== null) {
      const day = fmtDayHint(f.time, now);
      setText(main, fmtClock(f.time));
      setText(sub, `${day ? `${day}, ` : ''}${`in ${fmtDur(f.time - now)}`.replace(/ /g, '\u00a0')}`);
    } else {
      setText(main, f.alreadyBelow ? tr('jetzt', 'now') : '–');
      setText(sub, !f.alreadyBelow ? '' : f.limit === 0 ? tr('laut Schätzung', 'by estimate') : tr('Restrisiko bleibt', 'some risk remains'));
    }
  }

  setLevel(displayed: number): void {
    setText(this.value, fmtP(displayed));
  }

  private setMood(mood: Mood): void {
    if (mood === this.mood) return;
    const first = this.mood === null;
    this.mood = mood;
    document.documentElement.dataset.mood = mood;
    this.pilot.innerHTML = pilotSvg(mood);
    if (!first) this.play('is-entering');

    // Cross-fade: the new sky fades in over the old one, which then goes.
    const layer = el('div', `sky-layer sky-${mood}${first ? '' : ' is-fading'}`);
    layer.innerHTML = skySvg(mood);
    const old = [...this.sky.children];
    this.sky.appendChild(layer);
    if (first) return;
    const drop = () => old.forEach((n) => n.remove());
    layer.addEventListener('animationend', (e) => {
      if (e.target === layer) drop();
    });
    window.setTimeout(drop, 1500); // in case the animation never runs (hidden tab)
  }

  /** The co-pilot's reaction: a nod for a drink, a splash for water. */
  react(kind: 'drink' | 'water'): void {
    this.play(kind === 'water' ? 'is-splash' : 'is-nod');
  }

  private play(cls: string): void {
    this.pilot.classList.remove('is-entering', 'is-splash', 'is-nod');
    void this.pilot.offsetWidth; // restart the animation
    this.pilot.classList.add(cls);
  }

  /**
   * The three quick drinks. Slots keep their place: a new recent drink takes the slot
   * of the one that dropped out, so nothing jumps under a thumb that taps twice.
   */
  renderQuick(): void {
    const known = new Set<string>();
    const wanted = [...this.store.recentDrinks.slice(0, SLOTS), ...FALLBACK].filter((p) => {
      const k = recentKey(p);
      if (known.has(k)) return false;
      known.add(k);
      return true;
    }).slice(0, SLOTS);
    const keys = new Set(wanted.map(recentKey));
    const placed = new Set(this.slots.map(recentKey));
    const incoming = wanted.filter((p) => !placed.has(recentKey(p)));
    const next = this.slots.length
      ? this.slots.map((p) => (keys.has(recentKey(p)) ? p : incoming.shift()!))
      : wanted;
    if (this.slotUnits === this.store.units && this.slots.length && next.every((p, i) => p === this.slots[i])) return;
    this.slots = next;
    this.slotUnits = this.store.units;

    this.quick.replaceChildren(
      ...next.map((p) => {
        const name = drinkName(p.name);
        const btn = el('button', 'quick-btn');
        btn.type = 'button';
        btn.dataset.press = 'button';
        btn.setAttribute('aria-label', `${name}, ${fmtDrinkDetail(p.vol, p.abv)}, ${tr('jetzt eintragen', 'log now')}`);
        if (name.length > 8) btn.classList.add('is-long');
        btn.append(
          el('span', 'quick-emoji', p.e),
          el('span', 'quick-name', name),
          // With the strength: an own "Bier" at 10 % must not look like the 5 % preset.
          el('span', 'quick-detail num', fmtDrinkDetail(p.vol, p.abv)),
        );
        btn.addEventListener('click', () => this.actions.logDrink(p));
        return btn;
      }),
    );
    bindPressStates(this.quick);
  }
}
