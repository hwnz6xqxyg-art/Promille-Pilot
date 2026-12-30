/**
 * Profile controls, used by onboarding and settings. Each instance builds its own
 * markup into a container, writes through to the store on every change and follows
 * the store, so two instances never disagree.
 */
import { LANG, saveLang, tr, type Lang } from '../lib/lang';
import type { Sex } from '../engine';
import { CM_PER_IN, KG_PER_LB, type Units } from '../lib/units';
import type { Store } from '../state/store';
import { el, setText } from '../lib/dom';
import { fmtDec } from '../lib/format';
import { clamp } from '../lib/steps';

/** One unit system of a slider: its whole steps lie inside the range the store accepts. */
interface Scale {
  /** Size of one step in the stored unit (kg or cm). */
  size: number;
  /** One step in words, for the − / + buttons. */
  step: string;
  min: number;
  max: number;
  text: (v: number) => string;
}

interface SliderCfg {
  label: string;
  scales: Record<Units, Scale>;
  /** In kg or cm. */
  get: () => number;
  set: (v: number) => void;
}

/** Weight, height, sex. */
export function bodyControls(root: HTMLElement, store: Store): void {
  slider(root, store, {
    label: tr('Gewicht', 'Weight'),
    scales: {
      metric: { size: 1, step: '1 kg', min: 40, max: 160, text: (v) => `${v} kg` },
      us: { size: KG_PER_LB, step: '1 lb', min: 89, max: 352, text: (v) => `${v} lb` },
    },
    get: () => store.profile.weightKg,
    set: (weightKg) => store.setProfile({ weightKg }),
  });
  slider(root, store, {
    label: tr('Größe', 'Height'),
    scales: {
      metric: { size: 1, step: '1 cm', min: 140, max: 210, text: (v) => `${v} cm` },
      us: { size: CM_PER_IN, step: '1 in', min: 56, max: 82, text: (v) => `${Math.floor(v / 12)} ft ${v % 12} in` },
    },
    get: () => store.profile.heightCm ?? 180,
    set: (heightCm) => store.setProfile({ heightCm }),
  });
  segment(root, store, tr('Geschlecht (biologisch)', 'Sex (biological)'), [['male', tr('Männlich', 'Male')], ['female', tr('Weiblich', 'Female')]],
    () => store.profile.sex, (v) => store.setProfile({ sex: v as Sex }));
}

/** Display of amounts, weight and height. */
export function unitControls(root: HTMLElement, store: Store): void {
  segment(root, store, tr('Einheiten', 'Units'), [['metric', 'kg, cm, ml'], ['us', 'lb, ft, fl oz']],
    () => store.units, (v) => store.setUnits(v as Units));
}

/** The switch reloads the page, which rebuilds every text in the new language. */
export function langControls(root: HTMLElement, store: Store, beforeReload: () => void): void {
  segment(root, store, 'Sprache / Language', [['de', 'Deutsch'], ['en', 'English']], () => LANG, (v) => {
    if (v === LANG || !saveLang(v as Lang)) return;
    beforeReload();
    window.location.reload();
  });
}

/** Personal limit and the novice switch that overrides it. */
export function limitControls(root: HTMLElement, store: Store): void {
  const block = segment(root, store, tr('Dein Limit', 'Your limit'), [0, 0.3, 0.5].map((v) => [String(v), `${fmtDec(v)} ‰`]),
    () => String(store.profile.targetLimitPromille),
    (v) => store.setProfile({ targetLimitPromille: Number(v) }));

  const row = el('button', 'switch-row');
  row.type = 'button';
  row.setAttribute('role', 'switch');
  const text = el('span', 'switch-text');
  text.append(el('span', 'row-title', tr('Probezeit oder unter 21', 'New driver or under 21')), el('span', 'row-detail', tr('Dann gilt für dich immer 0,0\u00a0‰.', 'In Germany the limit is then always 0.0\u00a0‰.')));
  row.append(text, el('span', 'switch'));
  row.addEventListener('click', () => store.setProfile({ isNovice: !store.profile.isNovice }));
  root.append(row);

  const sync = () => {
    const { isNovice } = store.profile;
    row.setAttribute('aria-checked', String(isNovice));
    block.classList.toggle('is-dimmed', isNovice);
    block.querySelectorAll('button').forEach((b) => (b.disabled = isNovice));
  };
  store.onInvalidate(sync);
  sync();
}

function segment(
  root: HTMLElement, store: Store, label: string, options: string[][],
  get: () => string, set: (v: string) => void,
): HTMLElement {
  const block = el('div', 'control');
  block.append(el('div', 'control-label', label));
  const group = el('div', 'segment');
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', label);
  const thumb = el('div', 'segment-thumb');
  thumb.style.width = `calc((100% - 6px) / ${options.length})`;
  group.append(thumb);
  const btns = options.map(([value, text], i) => {
    const b = el('button', 'segment-opt num', text);
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.addEventListener('click', () => set(value));
    b.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      const next = (i + step + options.length) % options.length;
      set(options[next][0]);
      btns[next].focus();
    });
    group.append(b);
    return b;
  });
  block.append(group);
  root.append(block);

  const sync = () => {
    const at = Math.max(0, options.findIndex(([v]) => v === get()));
    thumb.style.transform = `translateX(${at * 100}%)`;
    btns.forEach((b, i) => {
      b.setAttribute('aria-checked', String(i === at));
      b.tabIndex = i === at ? 0 : -1;
    });
  };
  store.onInvalidate(sync);
  sync();
  return block;
}

/** Slider for the rough value, − / + for the exact one. */
function slider(root: HTMLElement, store: Store, cfg: SliderCfg): void {
  const block = el('div', 'control');
  const head = el('div', 'slider-head');
  const value = el('span', 'slider-value num');
  head.append(el('span', 'row-title', cfg.label), value);

  const track = el('div', 'pp-slider');
  track.setAttribute('role', 'slider');
  track.tabIndex = 0;
  track.setAttribute('aria-label', cfg.label);
  const fill = el('div', 'pp-slider-fill');
  const thumb = el('div', 'pp-slider-thumb');
  track.append(el('div', 'pp-slider-track'), fill, thumb);

  const scale = () => cfg.scales[store.units];
  /** The stored value as whole steps of the shown unit. */
  const shown = () => clamp(Math.round(cfg.get() / scale().size), scale().min, scale().max);
  const set = (v: number) => {
    const next = clamp(Math.round(v), scale().min, scale().max);
    // Touching the slider without moving it must not round a value entered in the other unit.
    if (next !== shown()) cfg.set(next * scale().size);
  };
  const nudge = (dir: 1 | -1, text: string) => {
    const b = el('button', 'step-btn', text);
    b.type = 'button';
    b.addEventListener('click', () => set(shown() + dir));
    return b;
  };
  const less = nudge(-1, '−');
  const more = nudge(1, '+');
  const row = el('div', 'slider-row');
  row.append(less, track, more);
  block.append(head, row);
  root.append(block);

  const fromX = (x: number) => {
    const rect = track.getBoundingClientRect();
    const { min, max } = scale();
    set(min + clamp((x - rect.left) / Math.max(1, rect.width), 0, 1) * (max - min));
  };
  let dragging = false;
  track.addEventListener('pointerdown', (e) => {
    track.setPointerCapture(e.pointerId);
    dragging = true;
    fromX(e.clientX);
  });
  track.addEventListener('pointermove', (e) => {
    if (dragging) fromX(e.clientX);
  });
  const stop = () => {
    dragging = false;
  };
  track.addEventListener('pointerup', stop);
  track.addEventListener('pointercancel', stop);
  track.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    set(shown() + step);
  });

  const sync = () => {
    const { min, max, step, text } = scale();
    const v = shown();
    const pct = `${(((v - min) / (max - min)) * 100).toFixed(2)}%`;
    fill.style.width = pct;
    thumb.style.left = pct;
    track.setAttribute('aria-valuemin', String(min));
    track.setAttribute('aria-valuemax', String(max));
    track.setAttribute('aria-valuenow', String(v));
    track.setAttribute('aria-valuetext', text(v));
    less.setAttribute('aria-label', `${cfg.label}: ${step} ${tr('weniger', 'less')}`);
    more.setAttribute('aria-label', `${cfg.label}: ${step} ${tr('mehr', 'more')}`);
    setText(value, text(v));
  };
  store.onInvalidate(sync);
  sync();
}
