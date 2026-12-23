/** Curve helpers shared by the live status, the chart and the logbook card. */
import type { BacPoint } from '../engine';

/** Linear interpolation over a simulated curve — mirrors the engine's private sampleAt. */
export function sampleAt(points: BacPoint[], t: number): number {
  if (points.length === 0) return 0;
  if (t <= points[0].t) return t < points[0].t ? 0 : points[0].bac;
  const last = points[points.length - 1];
  if (t >= last.t) return 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    if (t >= a.t && t <= b.t) {
      const span = b.t - a.t;
      if (span <= 0) return a.bac;
      return a.bac + ((t - a.t) / span) * (b.bac - a.bac);
    }
  }
  return 0;
}

/**
 * Coarse anchors on purpose: a monotone spline can only round corners within one
 * segment, so ~48 anchors give the visibly soft, "estimate, not measurement" look.
 * The exact peak is spliced back in, so the crest is never understated.
 */
export function anchors(points: BacPoint[], peakTime: number, peakBac: number): BacPoint[] {
  const step = Math.max(1, Math.floor(points.length / 48));
  const seg: BacPoint[] = [];
  for (let i = 0; i < points.length; i += step) seg.push(points[i]);
  if (seg[seg.length - 1] !== points[points.length - 1]) seg.push(points[points.length - 1]);
  if (isFinite(peakTime) && !seg.some((pt) => pt.t === peakTime)) {
    const at = seg.findIndex((pt) => pt.t > peakTime);
    if (at > 0) seg.splice(at, 0, { t: peakTime, bac: peakBac });
  }
  return seg;
}

/**
 * Smooth path through all points via monotone cubic interpolation
 * (Fritsch–Carlson tangents, à la d3 curveMonotoneX). Rounds the corners of the
 * estimate curve WITHOUT overshooting: it passes through every sample, never
 * bulges above the true peak or below zero, and keeps rising/falling segments
 * monotone — soft, but never claims more than the data.
 */
export function monotonePathD(xs: number[], ys: number[]): string {
  const n = xs.length;
  if (n === 0) return '';
  if (n === 1) return `M${xs[0].toFixed(1)},${ys[0].toFixed(1)}`;

  // Secant slopes, then Fritsch–Carlson tangents.
  const dx: number[] = [];
  const s: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx.push(Math.max(1e-9, xs[i + 1] - xs[i]));
    s.push((ys[i + 1] - ys[i]) / dx[i]);
  }
  const m: number[] = new Array(n);
  m[0] = s[0];
  m[n - 1] = s[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (s[i - 1] * s[i] <= 0) {
      m[i] = 0; // local extremum → flat tangent (rounded crest at exact height)
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      m[i] = (w1 + w2) / (w1 / s[i - 1] + w2 / s[i]); // weighted harmonic mean — no overshoot
    }
  }

  let d = `M${xs[0].toFixed(1)},${ys[0].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d +=
      ` C${(xs[i] + h).toFixed(1)},${(ys[i] + m[i] * h).toFixed(1)}` +
      ` ${(xs[i + 1] - h).toFixed(1)},${(ys[i + 1] - m[i + 1] * h).toFixed(1)}` +
      ` ${xs[i + 1].toFixed(1)},${ys[i + 1].toFixed(1)}`;
  }
  return d;
}
