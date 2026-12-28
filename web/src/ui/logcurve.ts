/**
 * The logbook's curve and wheel: both choose a moment and show its time, the estimated
 * level and what was logged then. They stick to the entries; the curve is for the rough
 * place, the wheel for the exact one, also where the curve's marks overlap.
 */
import { simulate, type BacPoint, type Profile } from '../engine';
import type { DrinkSession } from '../state/persistence';
import { anchors, monotonePathD, sampleAt } from '../lib/curve';
import { el, qs, setText } from '../lib/dom';
import { fmtClock, fmtP } from '../lib/format';
import { groupStops, magnet, stepStop, type Moment, type Stop } from '../lib/moments';
import * as haptics from '../platform/haptics';
import { svgEl } from './chart';

export interface LogEntry {
  t: number;
  e: string;
  label: string;
  detail: string;
  water: boolean;
}

// SVG user units; the viewBox is 300 × 116.
const W = 300;
const PAD = 10;
const BASE_Y = 78;
const CLUSTER_GAP = 26;

const MIN = 60000;
/** Entries this close together share one stop. */
const STOP_GAP = 2 * MIN;
/** Wheel: 1.2 px per minute, so a tick (18 px) is a quarter of an hour. */
const WHEEL_MS = MIN / 1.2;
const TICK = 18;
/** Reach of the magnet: px on the wheel, svg units on the curve. */
const WHEEL_PULL = 26;
const CURVE_PULL = 12;

/** "🍺 Bier, 0,5 l · 5 %", "2 × 🍺 Bier, …" or "🍺 Bier + 🥃 Shot". */
function describe(items: LogEntry[]): string {
  const kinds = new Map<string, number>();
  for (const i of items) {
    const name = `${i.e} ${i.label}, ${i.detail}`;
    kinds.set(name, (kinds.get(name) ?? 0) + 1);
  }
  const times = (n: number) => (n > 1 ? `${n} × ` : '');
  if (kinds.size === 1) return [...kinds].map(([name, n]) => times(n) + name)[0];
  const short = new Map<string, number>();
  for (const i of items) short.set(`${i.e} ${i.label}`, (short.get(`${i.e} ${i.label}`) ?? 0) + 1);
  return [...short].map(([name, n]) => times(n) + name).join(' + ');
}

export class LogCurve {
  private root = qs<HTMLElement>('#lbChart');
  private svg = qs<SVGSVGElement>('#lbSvg');
  private when = qs<HTMLElement>('#lbWhen');
  private what = qs<HTMLElement>('#lbWhat');
  private cursor = qs<SVGGElement>('#lbCursor');
  private line = qs<SVGLineElement>('#lbLine');
  private dot = qs<SVGCircleElement>('#lbDot');
  private wheel = qs<HTMLElement>('#lbWheel');
  private strip = qs<HTMLElement>('#lbStrip');
  private belt = qs<HTMLElement>('#lbBelt');

  private points: BacPoint[] = [];
  private peak = 1;
  private entries: LogEntry[] = [];
  private stops: Array<Stop<LogEntry>> = [];
  private at: Moment = { t: 0, index: 0 };
  private dragging = false;
  private turn: { x: number; t: number } | null = null;

  constructor() {
    // Sideways drags scrub; vertical ones scroll the page (touch-action: pan-y).
    this.svg.addEventListener('pointerdown', (e) => {
      this.svg.setPointerCapture(e.pointerId);
      this.dragging = true;
      this.jumpTo(e.clientX);
    });
    this.svg.addEventListener('pointermove', (e) => {
      if (this.dragging) this.jumpTo(e.clientX);
    });
    const release = () => (this.dragging = false);
    this.svg.addEventListener('pointerup', release);
    this.svg.addEventListener('pointercancel', release);

    this.wheel.addEventListener('pointerdown', (e) => {
      this.wheel.setPointerCapture(e.pointerId);
      this.turn = { x: e.clientX, t: this.at.t };
    });
    this.wheel.addEventListener('pointermove', (e) => {
      if (!this.turn) return;
      const t = this.turn.t - (e.clientX - this.turn.x) * WHEEL_MS;
      this.show(magnet(this.stops, Math.max(this.first, Math.min(this.last, t)), WHEEL_PULL * WHEEL_MS));
    });
    const stop = () => (this.turn = null);
    this.wheel.addEventListener('pointerup', stop);
    this.wheel.addEventListener('pointercancel', stop);
    this.wheel.addEventListener('keydown', (e) => {
      const dir = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      const index = stepStop(this.stops, this.at, dir);
      this.show(index === null ? this.at : { t: this.stops[index].t, index });
    });
  }

  render(s: DrinkSession, profile: Profile, entries: LogEntry[]): void {
    const sim = simulate(s.drinks, profile);
    this.root.hidden = sim.points.length < 2;
    if (this.root.hidden) return;
    // The simulation runs on long after 0.0 ‰; that empty tail would squeeze the evening.
    const end = Math.max(sim.soberTime ?? Infinity, ...entries.map((e) => e.t));
    const shown = sim.points.filter((p) => p.t < end);
    this.points = shown.length < sim.points.length ? [...shown, { t: end, bac: sampleAt(sim.points, end) }] : sim.points;
    this.peak = sim.peakBac || 1;
    this.entries = entries;
    this.stops = groupStops(entries, STOP_GAP);
    this.dragging = false;
    this.turn = null;

    const seg = anchors(this.points, sim.peakTime, sim.peakBac);
    const d = monotonePathD(seg.map((p) => this.x(p.t)), seg.map((p) => this.y(p.bac)));
    qs('#lbCurve').setAttribute('d', d);
    qs('#lbArea').setAttribute('d', `${d} L${W - PAD},${BASE_Y} L${PAD},${BASE_Y} Z`);
    qs('#lbMarks').replaceChildren(...this.marks());
    this.belt.replaceChildren(
      ...this.stops.map((stop) => {
        const mark = el('span', '', (stop.items.find((i) => !i.water) ?? stop.items[0]).e);
        mark.style.left = `${this.wheelX(stop.t).toFixed(1)}px`;
        return mark;
      }),
    );
    this.wheel.setAttribute('aria-valuemax', String(this.stops.length));
    this.at = { t: this.stops[0].t, index: 0 };
    this.place();
    setText(this.when, 'Was gab’s wann?');
    setText(this.what, 'Dreh am Rad oder zieh über die Kurve.');
    this.cursor.toggleAttribute('hidden', true);
  }

  private get first(): number {
    return Math.min(this.points[0].t, this.stops[0].t);
  }

  private get last(): number {
    return this.points[this.points.length - 1].t;
  }

  private wheelX(t: number): number {
    return (t - this.first) / WHEEL_MS;
  }

  private x(t: number): number {
    const t0 = this.points[0].t;
    const span = this.points[this.points.length - 1].t - t0 || 1;
    return Math.max(PAD, Math.min(W - PAD, PAD + ((t - t0) / span) * (W - 2 * PAD)));
  }

  private y(bac: number): number {
    return BASE_Y - (Math.max(0, bac) / this.peak) * 66;
  }

  /** Drinks right below the axis (close ones share a symbol), water in its own lane. */
  private marks(): SVGElement[] {
    const nodes: SVGElement[] = [];
    const groups: Array<{ x: number; e: string; n: number }> = [];
    for (const entry of this.entries) {
      const x = this.x(entry.t);
      if (entry.water) {
        nodes.push(svgEl('path', { class: 'logbook-drop', d: `M${x.toFixed(1)} 104q-4 5.5 0 7.5q4-2 0-7.5z` }));
        continue;
      }
      nodes.push(svgEl('path', { class: 'logbook-tick', d: `M${x.toFixed(1)} ${BASE_Y}v4` }));
      const last = groups[groups.length - 1];
      if (last && x - last.x < CLUSTER_GAP) last.n++;
      else groups.push({ x, e: entry.e, n: 1 });
    }
    for (const { x, e, n } of groups) {
      nodes.push(svgEl('text', { class: 'logbook-emoji', x: x.toFixed(1), y: 97 }, e));
      if (n > 1) nodes.push(svgEl('text', { class: 'logbook-count num', x: (x + 10).toFixed(1), y: 96 }, `×${n}`));
    }
    return nodes;
  }

  private jumpTo(clientX: number): void {
    const rect = this.svg.getBoundingClientRect();
    const t0 = this.points[0].t;
    const msPerUnit = (this.points[this.points.length - 1].t - t0) / (W - 2 * PAD);
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * W;
    const inside = Math.max(PAD, Math.min(W - PAD, x));
    this.show(magnet(this.stops, t0 + (inside - PAD) * msPerUnit, CURVE_PULL * msPerUnit));
  }

  /** Turns the wheel and moves the cursor to the chosen moment. */
  private place(): void {
    const { t, index } = this.at;
    const turned = this.wheelX(t);
    this.belt.style.transform = `translateX(${(-turned).toFixed(1)}px)`;
    this.strip.style.backgroundPosition = `calc(50% + ${(TICK / 2 - 1 - turned).toFixed(1)}px) 0`;
    const x = this.x(t).toFixed(1);
    this.line.setAttribute('x1', x);
    this.line.setAttribute('x2', x);
    this.dot.setAttribute('cx', x);
    this.dot.setAttribute('cy', this.y(sampleAt(this.points, t)).toFixed(1));
    const stop = this.stops[index];
    const text = `${stop.t === t ? '' : `zuletzt ${fmtClock(stop.t)}: `}${describe(stop.items)}`;
    const when = `${fmtClock(t)} Uhr · geschätzt ${fmtP(sampleAt(this.points, t))} ‰`;
    setText(this.when, when);
    setText(this.what, text);
    this.wheel.setAttribute('aria-valuenow', String(index + 1));
    this.wheel.setAttribute('aria-valuetext', `${when}, ${text}`);
  }

  private show(at: Moment): void {
    const landed = at.t === this.stops[at.index].t && at.t !== this.at.t;
    this.at = at;
    this.cursor.toggleAttribute('hidden', false);
    this.place();
    if (landed) haptics.tap();
  }
}
