/**
 * Verlauf card — BAC curve with drink and water marks.
 *
 * Geometry (paths, limit line, hour labels, marks) is rebuilt only when the log or
 * profile changes — detected by object identity, since the store replaces them
 * wholesale on every mutation. Per-recompute updates touch only the now-cursor, the
 * per-cluster future dimming and the aria label. Dragging the SVG scrubs time
 * absolutely (tap = jump), back to the first drink as well as into the future.
 */
import { tr } from '../lib/lang';
import type { Store } from '../state/store';
import type { StoredDrink, StoredWater } from '../state/persistence';
import { applicableLimit, simulate, type BacPoint, type Profile } from '../engine';
import { qs, setText } from '../lib/dom';
import { anchors, monotonePathD, sampleAt } from '../lib/curve';
import { fmtClock, fmtDec, fmtP, fmtWeekday } from '../lib/format';
import { MAX_SHIFT, type ScrubHooks } from './timeline';

// SVG user units; the viewBox is 370 × 272.
const W = 370;
const PADL = 18;
const PADR = 18;
const PADT = 16;
const PLOT_W = W - PADL - PADR;
const PLOT_H = 180;
const BASE_Y = PADT + PLOT_H;
const X_MAX = W - PADR;
// Lanes below the axis, so that nothing in them ever meets the curve or the limit line.
const EMOJI_Y = BASE_Y + 25;
const COUNT_Y = BASE_Y + 38;
const WATER_Y = BASE_Y + 43;
const HOUR_Y = BASE_Y + 69;
const LABEL_W = 78;
const CLUSTER_GAP = 24; // svg px: drinks this close to a marker's first drink join it
const HOUR = 3600 * 1000;
/** Hour-label spacing; the first one that leaves at most five labels is used. */
const LABEL_HOURS = [1, 2, 3, 4, 6, 8, 12, 24, 48];

const SVGNS = 'http://www.w3.org/2000/svg';

interface Geom {
  points: BacPoint[];
  tMin: number;
  tMax: number;
  tSpan: number;
  yMax: number;
  limit: number;
  peakBac: number;
  peakTime: number;
}

interface Cluster {
  g: SVGGElement;
  t: number; // anchor (earliest) timestamp, for future dimming
}

const xOf = (t: number, g: Geom): number => PADL + ((t - g.tMin) / g.tSpan) * PLOT_W;
const yOf = (v: number, g: Geom): number => PADT + (1 - Math.max(0, v) / g.yMax) * PLOT_H;

export function svgEl(tag: string, attrs: Record<string, string | number>, text?: string): SVGElement {
  const n = document.createElementNS(SVGNS, tag);
  for (const k in attrs) n.setAttribute(k, String(attrs[k]));
  if (text !== undefined) n.textContent = text;
  return n;
}

export class Chart {
  private body = qs<HTMLElement>('#chartBody');
  private empty = qs<HTMLElement>('#chartEmpty');
  private svg = qs<SVGSVGElement>('#chartSvg');
  private area = qs<SVGPathElement>('#chartArea');
  private curve = qs<SVGPathElement>('#chartCurve');
  private limitLine = qs<SVGLineElement>('#chartLimitLine');
  private limitLabel = qs<SVGTextElement>('#chartLimitLabel');
  private marks = qs<SVGGElement>('#chartMarks');
  private nowLine = qs<SVGLineElement>('#chartNowLine');
  private nowDot = qs<SVGCircleElement>('#chartNowDot');
  private hours = qs<SVGGElement>('#chartHours');

  private cachedDrinks: StoredDrink[] | null = null;
  private cachedWaters: StoredWater[] | null = null;
  private cachedProfile: Profile | null = null;
  private geom: Geom | null = null;
  private clusters: Cluster[] = [];
  private lastAria = '';
  private drag: { rect: DOMRect } | null = null;

  get dragging(): boolean {
    return this.drag !== null;
  }

  constructor(
    private store: Store,
    private hooks: ScrubHooks,
  ) {
    this.svg.addEventListener('pointerdown', (e) => {
      if (!this.geom) return;
      this.svg.setPointerCapture(e.pointerId);
      this.drag = { rect: this.svg.getBoundingClientRect() };
      this.hooks.cancelShiftAnim();
      this.jumpTo(e.clientX);
    });
    this.svg.addEventListener('pointermove', (e) => {
      if (this.drag) this.jumpTo(e.clientX);
    });
    const release = (): void => {
      const g = this.geom;
      if (!this.drag || !g) {
        this.drag = null;
        return;
      }
      this.drag = null;
      const now = Date.now();
      const lo = Math.min(0, (g.tMin - now) / 60000);
      const hi = Math.min(MAX_SHIFT, (g.tMax - now) / 60000);
      const s = this.store.shiftMin;
      const c = Math.max(lo, Math.min(hi, s));
      if (Math.abs(c - s) > 0.01) this.hooks.springShiftTo(c);
    };
    this.svg.addEventListener('pointerup', release);
    this.svg.addEventListener('pointercancel', release);
  }

  /** Redraw for this moment; returns the curve's value there (0 without drinks). */
  update(effectiveNow: number): number {
    const { drinks, waters, profile } = this.store;
    if (drinks.length === 0) {
      this.showEmpty();
      return 0;
    }
    if (drinks !== this.cachedDrinks || waters !== this.cachedWaters || profile !== this.cachedProfile) {
      const geom = this.computeGeom(drinks, profile);
      if (!geom) {
        this.showEmpty();
        return 0;
      }
      this.geom = geom;
      this.cachedDrinks = drinks;
      this.cachedWaters = waters;
      this.cachedProfile = profile;
      this.renderGeom(geom, drinks, waters);
      this.body.hidden = false;
      this.empty.hidden = true;
    }
    return this.geom ? this.renderNow(this.geom, effectiveNow) : 0;
  }

  private showEmpty(): void {
    if (!this.body.hidden) this.body.hidden = true;
    if (this.empty.hidden) this.empty.hidden = false;
    this.geom = null;
    this.cachedDrinks = null;
    this.cachedProfile = null;
  }

  private computeGeom(drinks: StoredDrink[], profile: Profile): Geom | null {
    const limit = applicableLimit(profile);
    const sim = simulate(drinks, profile);
    if (sim.points.length < 2) return null;
    const pts = sim.points;
    const tMin = pts[0].t;
    const tMax = pts[pts.length - 1].t;
    return {
      points: pts,
      tMin,
      tMax,
      tSpan: tMax - tMin || 1,
      yMax: Math.max(limit, sim.peakBac, 0.1) * 1.18,
      limit,
      peakBac: sim.peakBac,
      peakTime: sim.peakTime,
    };
  }

  private renderGeom(g: Geom, drinks: StoredDrink[], waters: StoredWater[]): void {
    const seg = anchors(g.points, g.peakTime, g.peakBac);
    const curveD = monotonePathD(
      seg.map((pt) => xOf(pt.t, g)),
      seg.map((pt) => yOf(pt.bac, g)),
    );
    this.curve.setAttribute('d', curveD);
    this.area.setAttribute(
      'd',
      `${curveD} L${xOf(g.tMax, g).toFixed(1)},${BASE_Y} L${PADL},${BASE_Y} Z`,
    );

    const limitY = yOf(g.limit, g);
    this.limitLine.setAttribute('y1', limitY.toFixed(1));
    this.limitLine.setAttribute('y2', limitY.toFixed(1));
    setText(this.limitLabel, `Limit ${fmtDec(g.limit)} ‰`);
    const at = this.freeLabelSpot(limitY, g);
    this.limitLabel.setAttribute('x', at.x.toFixed(1));
    this.limitLabel.setAttribute('y', at.y.toFixed(1));
    this.renderHours(g);
    this.buildMarkers(drinks, waters, g);
  }

  /**
   * Where the limit label (right end x, baseline y) keeps clear of the curve: as far right
   * as possible, above the line before below it. Its halo covers the curve if nothing is free.
   */
  private freeLabelSpot(limitY: number, g: Geom): { x: number; y: number } {
    const right = X_MAX - 2;
    const curveY = (x: number): number => yOf(sampleAt(g.points, g.tMin + ((x - PADL) / PLOT_W) * g.tSpan), g);
    for (let x = right; x - LABEL_W >= PADL; x -= 4) {
      for (const y of [limitY - 6, limitY + 16]) {
        if (y - 12 < 0 || y > BASE_Y - 4) continue;
        let above = true; // curve runs entirely above / below the label box
        let below = true;
        for (let cx = x - LABEL_W - 4; cx <= x + 4; cx += 2) {
          const cy = curveY(Math.max(PADL, Math.min(X_MAX, cx)));
          if (cy > y - 15) above = false;
          if (cy < y + 5) below = false;
        }
        if (above || below) return { x, y };
      }
    }
    return { x: right, y: limitY - 6 };
  }

  /** Full hours along the bottom, spaced so that at most five labels fit. */
  private renderHours(g: Geom): void {
    const step = LABEL_HOURS.find((h) => g.tSpan / (h * HOUR) <= 5) ?? 48;
    const nodes: SVGElement[] = [];
    const at = new Date(g.tMin);
    at.setMinutes(0, 0, 0);
    at.setHours(Math.ceil((at.getHours() + 0.01) / step) * step); // local time, so DST shifts stay on full hours
    for (; at.getTime() <= g.tMax; at.setHours(at.getHours() + step)) {
      const x = xOf(at.getTime(), g);
      nodes.push(svgEl('line', { x1: x.toFixed(1), x2: x.toFixed(1), y1: PADT, y2: BASE_Y, class: 'chart-grid' }));
      if (x < PADL + 4 || x > X_MAX - 4) continue;
      nodes.push(svgEl('text', { x: x.toFixed(1), y: HOUR_Y, 'text-anchor': 'middle', class: 'chart-hour num' }, step < 24 ? fmtClock(at.getTime()) : fmtWeekday(at.getTime())));
    }
    this.hours.replaceChildren(...nodes);
  }

  private buildMarkers(drinks: StoredDrink[], waters: StoredWater[], g: Geom): void {
    const sorted = drinks.slice().sort((a, b) => a.timestamp - b.timestamp);
    interface Group {
      members: StoredDrink[];
      x: number;
    }
    const groups: Group[] = [];
    for (const d of sorted) {
      const x = xOf(d.timestamp, g);
      const last = groups[groups.length - 1];
      if (last && x - last.x < CLUSTER_GAP) {
        last.members.push(d);
      } else {
        groups.push({ members: [d], x });
      }
    }

    const clamp = (x: number): number => Math.max(PADL, Math.min(X_MAX, x));
    const nodes: SVGGElement[] = [];
    const clusters: Cluster[] = [];
    for (const group of groups) {
      const anchor = group.members[0];
      const ax = clamp(xOf(anchor.timestamp, g));
      const el = document.createElementNS(SVGNS, 'g');
      el.setAttribute('class', 'chart-mark');
      // Honest per-drink baseline ticks (exact times survive clustering).
      for (const m of group.members) {
        const mx = clamp(xOf(m.timestamp, g));
        el.appendChild(
          svgEl('line', {
            x1: mx.toFixed(1),
            x2: mx.toFixed(1),
            y1: BASE_Y,
            y2: BASE_Y + 4,
            class: 'chart-tick',
          }),
        );
      }
      el.appendChild(
        svgEl('text', { x: ax.toFixed(1), y: EMOJI_Y, 'text-anchor': 'middle', 'font-size': 14 }, anchor.e),
      );
      if (group.members.length > 1) {
        const badge = svgEl(
          'text',
          {
            x: ax.toFixed(1),
            y: COUNT_Y,
            'text-anchor': 'middle',
            class: 'chart-badge num',
          },
          `×${group.members.length}`,
        );
        el.appendChild(badge);
      }
      nodes.push(el);
      clusters.push({ g: el, t: anchor.timestamp });
    }
    // Water has its own lane: it accompanies the curve but never moves it.
    for (const w of waters) {
      const x = clamp(xOf(w.timestamp, g));
      const drop = svgEl('path', { d: `M${x.toFixed(1)} ${WATER_Y}q-5 7 0 9.5q5 -2.5 0 -9.5z`, class: 'chart-drop' });
      const wrap = document.createElementNS(SVGNS, 'g');
      wrap.setAttribute('class', 'chart-mark');
      wrap.appendChild(drop);
      nodes.push(wrap);
      clusters.push({ g: wrap, t: w.timestamp });
    }
    this.marks.replaceChildren(...nodes);
    this.clusters = clusters;
  }

  private renderNow(g: Geom, effectiveNow: number): number {
    const clampedNow = Math.max(g.tMin, Math.min(g.tMax, effectiveNow));
    const nowX = xOf(clampedNow, g);
    // Value from the true (unclamped) time so the dot matches the readout:
    // scrubbing before the first drink / past sober reads 0, not the clamped curve edge.
    const bacNow = sampleAt(g.points, effectiveNow);
    const nowY = yOf(bacNow, g);
    this.nowLine.setAttribute('x1', nowX.toFixed(1));
    this.nowLine.setAttribute('x2', nowX.toFixed(1));
    this.nowDot.setAttribute('cx', nowX.toFixed(1));
    this.nowDot.setAttribute('cy', nowY.toFixed(1));
    this.nowDot.classList.toggle('is-over', bacNow > g.limit + 1e-6);

    for (const c of this.clusters) c.g.classList.toggle('is-future', c.t > effectiveNow);

    let aria = `${tr('Promilleverlauf', 'Blood alcohol curve')}: ${fmtP(bacNow)} ‰ ${tr('um', 'at')} ${fmtClock(effectiveNow)}`;
    if (g.peakBac > 0.004 && isFinite(g.peakTime)) {
      aria += `, ${tr('Höchstwert', 'peak')} ${fmtP(g.peakBac)} ‰ ${tr('um', 'at')} ${fmtClock(g.peakTime)}`;
    }
    if (aria !== this.lastAria) {
      this.lastAria = aria;
      this.svg.setAttribute('aria-label', aria);
    }
    return bacNow;
  }

  private jumpTo(clientX: number): void {
    const g = this.geom;
    const d = this.drag;
    if (!g || !d) return;
    const xsvg = ((clientX - d.rect.left) / Math.max(1, d.rect.width)) * W;
    const t = g.tMin + ((xsvg - PADL) / PLOT_W) * g.tSpan;
    const now = Date.now();
    let raw = (t - now) / 60000;
    const lo = Math.min(0, (g.tMin - now) / 60000);
    const hi = Math.min(MAX_SHIFT, (g.tMax - now) / 60000);
    if (raw < lo) raw = lo + (raw - lo) * 0.3;
    if (raw > hi) raw = hi + (raw - hi) * 0.3;
    this.store.shiftMin = raw;
    this.hooks.onChange();
  }
}
