/** Finding what was logged at a moment on a past evening's curve. */
export interface Moment {
  t: number;
  /** Stop at `t`, or the last one before it. */
  index: number;
}

export interface Stop<T> {
  t: number;
  items: T[];
}

/** Entries (sorted by time) logged within `gapMs` of each other become one stop. */
export function groupStops<T extends { t: number }>(entries: T[], gapMs: number): Array<Stop<T>> {
  const stops: Array<Stop<T>> = [];
  for (const e of entries) {
    const last = stops[stops.length - 1];
    if (last && e.t - last.t <= gapMs) last.items.push(e);
    else stops.push({ t: e.t, items: [e] });
  }
  return stops;
}

/**
 * Magnetic: within half of `pullMs` a moment sticks to the nearest stop, then lets go
 * smoothly. The pull shrinks between close stops, so each one can be reached.
 */
export function magnet(stops: Array<{ t: number }>, t: number, pullMs: number): Moment {
  let near = 0;
  stops.forEach((s, i) => {
    if (Math.abs(s.t - t) < Math.abs(stops[near].t - t)) near = i;
  });
  const at = stops[near].t;
  const side = t < at ? near - 1 : near + 1;
  const pull = side >= 0 && side < stops.length ? Math.min(pullMs, Math.abs(stops[side].t - at) / 2) : pullMs;
  const dist = Math.abs(t - at);
  if (dist <= pull / 2) return { t: at, index: near };
  const eased = dist >= pull ? t : at + Math.sign(t - at) * (dist - pull / 2) * 2;
  return { t: eased, index: eased < at ? Math.max(0, near - 1) : near };
}

/** The stop one step away from a moment, or null at the end. */
export function stepStop(stops: Array<{ t: number }>, from: Moment, dir: 1 | -1): number | null {
  // Between two stops, "back" first goes to the one just passed.
  const i = dir < 0 && from.t > stops[from.index].t ? from.index : from.index + dir;
  return i >= 0 && i < stops.length ? i : null;
}
