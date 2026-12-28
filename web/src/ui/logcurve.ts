/**
 * The logbook's curve. Drag or tap to see the time, the estimated level and what was
 * logged then; two buttons step from entry to entry, also where marks overlap.
 */
import { simulate, type BacPoint, type Profile } from '../engine';
import type { DrinkSession } from '../state/persistence';
import { anchors, monotonePathD, sampleAt } from '../lib/curve';
import { qs, setText } from '../lib/dom';
import { fmtClock, fmtP } from '../lib/format';
import { momentAt, stepEntry, type Moment } from '../lib/moments';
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
const SNAP = 7;
const CLUSTER_GAP = 26;

export class LogCurve {
  private root = qs<HTMLElement>('#lbChart');
  private svg = qs<SVGSVGElement>('#lbSvg');
  private when = qs<HTMLElement>('#lbWhen');
  private what = qs<HTMLElement>('#lbWhat');
  private cursor = qs<SVGGElement>('#lbCursor');
  private line = qs<SVGLineElement>('#lbLine');
  private dot = qs<SVGCircleElement>('#lbDot');
  private prev = qs<HTMLButtonElement>('#lbPrev');
  private next = qs<HTMLButtonElement>('#lbNext');

  private points: BacPoint[] = [];
  private peak = 1;
  private entries: LogEntry[] = [];
  private at: Moment | null = null;
  private dragging = false;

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
    this.prev.addEventListener('click', () => this.step(-1));
    this.next.addEventListener('click', () => this.step(1));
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

    const seg = anchors(this.points, sim.peakTime, sim.peakBac);
    const d = monotonePathD(seg.map((p) => this.x(p.t)), seg.map((p) => this.y(p.bac)));
    qs('#lbCurve').setAttribute('d', d);
    qs('#lbArea').setAttribute('d', `${d} L${W - PAD},${BASE_Y} L${PAD},${BASE_Y} Z`);
    qs('#lbMarks').replaceChildren(...this.marks());
    this.show(null);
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
    this.show(momentAt(this.entries, t0 + (inside - PAD) * msPerUnit, SNAP * msPerUnit));
  }

  private step(dir: 1 | -1): void {
    const index = stepEntry(this.entries, this.at, dir);
    if (index !== null) this.show({ t: this.entries[index].t, index });
  }

  private show(at: Moment | null): void {
    this.at = at;
    this.cursor.toggleAttribute('hidden', at === null);
    this.prev.disabled = stepEntry(this.entries, at, -1) === null;
    this.next.disabled = stepEntry(this.entries, at, 1) === null;
    if (!at) {
      setText(this.when, 'Was gab’s wann?');
      setText(this.what, 'Zieh mit dem Finger über die Kurve.');
      return;
    }
    const bac = sampleAt(this.points, at.t);
    const x = this.x(at.t).toFixed(1);
    this.line.setAttribute('x1', x);
    this.line.setAttribute('x2', x);
    this.dot.setAttribute('cx', x);
    this.dot.setAttribute('cy', this.y(bac).toFixed(1));
    const entry = this.entries[at.index];
    const text = `${entry.e} ${entry.label}, ${entry.detail}`;
    setText(this.when, `${fmtClock(at.t)} Uhr · geschätzt ${fmtP(bac)} ‰`);
    setText(this.what, entry.t === at.t ? text : `zuletzt ${fmtClock(entry.t)}: ${text}`);
  }
}
