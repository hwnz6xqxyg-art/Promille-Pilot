/**
 * Time control of the "Verlauf" tab: a large readout, a draggable tick strip
 * (0.85 min per px, left = future) and three buttons that do the same without a
 * gesture. Range: the evening's first drink up to 12 h ahead. The past side scales so
 * ONE comfortable stroke (~200 px) reaches the first drink no matter how long ago it was.
 */
import { tr } from '../lib/lang';
import type { Store } from '../state/store';
import { qs, setText } from '../lib/dom';
import { ago, fmtClockLong, fmtDayHint, fmtDur, fmtP } from '../lib/format';
import { TIME_STEP_MIN } from '../lib/steps';

export const MAX_SHIFT = 720;
/** Base-minutes covered by one comfortable stroke (200 px × 0.85 min/px). */
const STROKE_MIN = 170;

export interface ScrubHooks {
  onChange(): void;
  springShiftTo(target: number): void;
  cancelShiftAnim(): void;
}

export class Timeline {
  private strip = qs<HTMLElement>('#tickStrip');
  private value = qs<HTMLElement>('#scrubValue');
  private when = qs<HTMLElement>('#scrubWhen');
  private back = qs<HTMLButtonElement>('#scrubBack');
  private reset = qs<HTMLButtonElement>('#scrubNow');
  private ahead = qs<HTMLButtonElement>('#scrubAhead');
  private drag: { x: number; s: number } | null = null;

  get dragging(): boolean {
    return this.drag !== null;
  }

  constructor(
    private store: Store,
    private hooks: ScrubHooks,
  ) {
    const area = qs<HTMLElement>('#tickWrap');
    area.addEventListener('pointerdown', (e) => {
      area.setPointerCapture(e.pointerId);
      this.drag = { x: e.clientX, s: this.store.shiftMin };
      this.hooks.cancelShiftAnim();
    });
    area.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      let raw = this.drag.s - (e.clientX - this.drag.x) * 0.85;
      if (raw < 0) {
        const lo = this.lowerBound();
        // Dividing the rubber by the same boost keeps the overshoot stretch
        // constant in SCREEN terms (same feel as the future side).
        const boost = Math.max(1, lo / -STROKE_MIN);
        raw *= boost;
        if (raw < lo) raw = lo + ((raw - lo) * 0.3) / boost;
      } else if (raw > MAX_SHIFT) {
        raw = MAX_SHIFT + (raw - MAX_SHIFT) * 0.3;
      }
      this.store.shiftMin = raw;
      this.hooks.onChange();
    });
    const release = () => {
      if (!this.drag) return;
      this.drag = null;
      const s = this.store.shiftMin;
      const clamped = this.clamp(s);
      if (Math.abs(clamped - s) > 0.01) this.hooks.springShiftTo(clamped);
    };
    area.addEventListener('pointerup', release);
    area.addEventListener('pointercancel', release);

    this.back.addEventListener('click', () => this.step(-1));
    this.ahead.addEventListener('click', () => this.step(1));
    this.reset.addEventListener('click', () => this.hooks.springShiftTo(0));
  }

  private lowerBound(): number {
    const { drinks } = this.store;
    if (drinks.length === 0) return 0;
    return Math.min(0, (Math.min(...drinks.map((d) => d.timestamp)) - Date.now()) / 60000);
  }

  private clamp(s: number): number {
    return Math.max(this.lowerBound(), Math.min(MAX_SHIFT, s));
  }

  /** Jump by one step without animation, so quick repeated taps add up exactly. */
  private step(dir: 1 | -1): void {
    this.hooks.cancelShiftAnim();
    this.store.shiftMin = this.clamp(this.store.shiftMin + dir * TIME_STEP_MIN);
    this.hooks.onChange();
  }

  update(effectiveNow: number, bac: number): void {
    const sh = this.store.shiftMin;
    const live = Math.abs(sh) < 0.5;
    const day = fmtDayHint(effectiveNow, Date.now());
    const rel = live ? tr('jetzt', 'now') : sh > 0 ? `in ${fmtDur(sh * 60000)}` : ago(-sh * 60000);
    setText(this.value, fmtP(bac));
    setText(this.when, `${fmtClockLong(effectiveNow)} · ${day ? `${day}, ` : ''}${rel}`);
    this.strip.style.backgroundPosition = `calc(50% + ${(-sh * (11 / 15)).toFixed(1)}px) 0`;
    this.reset.disabled = live;
    this.back.disabled = sh <= this.lowerBound();
    this.ahead.disabled = sh >= MAX_SHIFT;
  }
}
