/**
 * Profile controls, used by onboarding and settings. Each instance builds its own
 * markup into a container, writes through to the store on every change and follows
 * the store, so two instances never disagree.
 */
import { LANG, saveLang, tr, type Lang } from '../lib/lang';
import type { Sex } from '../engine';
import type { Units } from '../lib/units';
import type { Store } from '../state/store';
import { el, setText } from '../lib/dom';
import { fmtDec } from '../lib/format';
import { clamp } from '../lib/steps';

interface SliderCfg {
  label: string;
  unit: string;
  min: number;
  max: number;
  get: () => number;
  set: (v: number) => void;
}

/** Weight, height, sex. */
export function bodyControls(root: HTMLElement, store: Store): void {
  slider(root, store, {
    label: tr('Gewicht', 'Weight'), unit: 'kg', min: 40, max: 160,
    get: () => store.profile.weightKg,
    set: (weightKg) => store.setProfile({ weightKg }),
  });
  slider(root, store, {
    label: tr('Größe', 'Height'), unit: 'cm', min: 140, max: 210,
    get: () => store.profile.heightCm ?? 180,
    set: (heightCm) => store.setProfile({ heightCm }),
  });
  segment(root, store, tr('Geschlecht (biologisch)', 'Sex (biological)'), [['male', tr('Männlich', 'Male')], ['female', tr('Weiblich', 'Female')]],
    () => store.profile.sex, (v) => store.setProfile({ sex: v as Sex }));
}

/** Display of amounts; weight and height stay metric. */
export function unitControls(root: HTMLElement, store: Store): void {
  segment(root, store, tr('Mengen anzeigen in', 'Show amounts in'), [['metric', tr('Liter, ml', 'Litres, ml')], ['us', 'US (fl oz)']],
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
  track.setAttribute('aria-valuemin', String(cfg.min));
  track.setAttribute('aria-valuemax', String(cfg.max));
  const fill = el('div', 'pp-slider-fill');
  const thumb = el('div', 'pp-slider-thumb');
  track.append(el('div', 'pp-slider-track'), fill, thumb);

  const set = (v: number) => cfg.set(clamp(Math.round(v), cfg.min, cfg.max));
  const nudge = (dir: 1 | -1, label: string, text: string) => {
    const b = el('button', 'step-btn', text);
    b.type = 'button';
    b.setAttribute('aria-label', label);
    b.addEventListener('click', () => set(cfg.get() + dir));
    return b;
  };
  const row = el('div', 'slider-row');
  row.append(nudge(-1, `${cfg.label}: 1 ${cfg.unit} ${tr('weniger', 'less')}`, '−'), track, nudge(1, `${cfg.label}: 1 ${cfg.unit} ${tr('mehr', 'more')}`, '+'));
  block.append(head, row);
  root.append(block);

  const fromX = (x: number) => {
    const rect = track.getBoundingClientRect();
    set(cfg.min + clamp((x - rect.left) / Math.max(1, rect.width), 0, 1) * (cfg.max - cfg.min));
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
    set(cfg.get() + step);
  });

  const sync = () => {
    const v = clamp(cfg.get(), cfg.min, cfg.max);
    const pct = `${(((v - cfg.min) / (cfg.max - cfg.min)) * 100).toFixed(2)}%`;
    fill.style.width = pct;
    thumb.style.left = pct;
    track.setAttribute('aria-valuenow', String(v));
    track.setAttribute('aria-valuetext', `${v} ${cfg.unit}`);
    setText(value, `${v} ${cfg.unit}`);
  };
  store.onInvalidate(sync);
  sync();
}
