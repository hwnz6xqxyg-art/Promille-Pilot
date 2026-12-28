/** Finding the logged entry that belongs to a moment on a past evening's curve. */
export interface Moment {
  t: number;
  /** Entry at `t`, or the last one before it. */
  index: number;
}

/** `entries` sorted by time. A moment within `snapMs` of an entry lands exactly on it. */
export function momentAt(entries: Array<{ t: number }>, t: number, snapMs: number): Moment {
  let near = -1;
  let before = 0;
  entries.forEach((e, i) => {
    if (e.t <= t) before = i;
    if (Math.abs(e.t - t) <= snapMs && (near < 0 || Math.abs(e.t - t) < Math.abs(entries[near].t - t))) near = i;
  });
  return near >= 0 ? { t: entries[near].t, index: near } : { t, index: before };
}

/** Index of the entry one step away, or null at the end. Null `from` = nothing chosen yet. */
export function stepEntry(entries: Array<{ t: number }>, from: Moment | null, dir: 1 | -1): number | null {
  if (!from) return dir > 0 && entries.length ? 0 : null;
  // Between two entries, "back" first goes to the one just passed.
  const i = dir < 0 && from.t > entries[from.index].t ? from.index : from.index + dir;
  return i >= 0 && i < entries.length ? i : null;
}
