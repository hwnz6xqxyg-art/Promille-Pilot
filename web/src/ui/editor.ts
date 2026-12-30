/**
 * Edit-drink bottom sheet — tap a logged drink to adjust its time, amount and
 * strength via the same +/− steppers as the add-sheet, or swap its type from the
 * preset list. Every change is applied live (store.updateDrink → invalidate), so
 * the list and BAC behind the sheet update immediately; no Save/Cancel.
 */
import { drinkName } from '../data/drinknames';
import { PRESETS } from '../data/presets';
import type { Store } from '../state/store';
import { qs, setText } from '../lib/dom';
import type { StoredDrink } from '../state/persistence';
import { fmtAbv, fmtClock, fmtDrinkDetail, fmtVol } from '../lib/format';
import { ABV_MAX, ABV_MIN, clamp, stepAbv, stepVolume, TIME_STEP_MIN } from '../lib/steps';
import { presetRow } from './presetRow';
import { closeOverlay, openOverlay } from './overlay';
import { attachSwipeToDismiss } from './sheetSwipe';

/** Sane time bounds: reopened evenings can be weeks old; future capped like the add-sheet. */
const PAST_MAX_MS = 60 * 24 * 3600 * 1000;
const FUTURE_MAX_MS = 3 * 3600 * 1000;

export class DrinkEditor {
  private sheet = qs<HTMLElement>('#editSheet');
  private backdrop = qs<HTMLElement>('#editBackdrop');
  private emoji = qs<HTMLElement>('#editEmoji');
  private name = qs<HTMLElement>('#editName');
  private timeLabel = qs<HTMLElement>('#editTimeLabel');
  private timeMinus = qs<HTMLButtonElement>('#editTimeMinus');
  private timePlus = qs<HTMLButtonElement>('#editTimePlus');
  private volLabel = qs<HTMLElement>('#editVolLabel');
  private volMinus = qs<HTMLButtonElement>('#editVolMinus');
  private volPlus = qs<HTMLButtonElement>('#editVolPlus');
  private abvLabel = qs<HTMLElement>('#editAbvLabel');
  private abvMinus = qs<HTMLButtonElement>('#editAbvMinus');
  private abvPlus = qs<HTMLButtonElement>('#editAbvPlus');
  private doneBtn = qs<HTMLButtonElement>('#editDone');
  private deleteBtn = qs<HTMLButtonElement>('#editDelete');
  private editingId: string | null = null;

  private swapList = qs<HTMLElement>('#editPresetList');

  constructor(
    private store: Store,
    private onDelete: (id: string) => void,
  ) {
    this.timeMinus.addEventListener('click', () => this.stepTime(-TIME_STEP_MIN));
    this.timePlus.addEventListener('click', () => this.stepTime(TIME_STEP_MIN));
    this.volMinus.addEventListener('click', () => this.stepVol(-1));
    this.volPlus.addEventListener('click', () => this.stepVol(1));
    this.abvMinus.addEventListener('click', () => this.stepAbv(-1));
    this.abvPlus.addEventListener('click', () => this.stepAbv(1));

    this.deleteBtn.addEventListener('click', () => {
      const id = this.editingId;
      this.close();
      if (id) this.onDelete(id);
    });
    this.doneBtn.addEventListener('click', () => this.close());
    this.backdrop.addEventListener('click', () => this.close());
    attachSwipeToDismiss(this.sheet, this.backdrop, () => this.close());
  }

  /** Build the "swap type" list: built-ins then the user's custom drinks. */
  private renderSwapList(): void {
    this.swapList.replaceChildren(
      ...[...PRESETS, ...this.store.customDrinks].map((p) =>
        presetRow(p, () =>
          this.patch({ e: p.e, label: p.name, volumeMl: p.vol, abvPercent: p.abv }),
        ),
      ),
    );
  }

  open(id: string): void {
    this.editingId = id;
    if (!this.syncFields()) return; // drink vanished — nothing to edit
    this.renderSwapList();
    this.swapList.scrollTop = 0;
    openOverlay(this.sheet, () => this.close(), this.doneBtn);
  }

  close(): void {
    this.editingId = null;
    closeOverlay(this.sheet);
  }

  private current(): StoredDrink | undefined {
    return this.editingId ? this.store.drinks.find((d) => d.id === this.editingId) : undefined;
  }

  private patch(fields: { e?: string; label?: string; volumeMl?: number; abvPercent?: number; timestamp?: number }): void {
    const d = this.current();
    if (!d) return;
    const volumeMl = fields.volumeMl ?? d.volumeMl;
    const abvPercent = fields.abvPercent ?? d.abvPercent;
    this.store.updateDrink(d.id, { ...fields, detail: fmtDrinkDetail(volumeMl, abvPercent) });
    this.syncFields();
  }

  private stepTime(deltaMin: number): void {
    const d = this.current();
    if (!d) return;
    const now = Date.now();
    const next = clamp(d.timestamp + deltaMin * 60000, now - PAST_MAX_MS, now + FUTURE_MAX_MS);
    this.patch({ timestamp: next });
  }

  private stepVol(dir: 1 | -1): void {
    const d = this.current();
    if (!d) return;
    this.patch({ volumeMl: stepVolume(d.volumeMl, dir) });
  }

  private stepAbv(dir: 1 | -1): void {
    const d = this.current();
    if (!d) return;
    this.patch({ abvPercent: stepAbv(d.abvPercent, dir) });
  }

  /** Reflect the drink's current values into the sheet; returns false if it's gone. */
  private syncFields(): boolean {
    const d = this.current();
    if (!d) return false;
    setText(this.emoji, d.e);
    setText(this.name, drinkName(d.label));
    setText(this.timeLabel, fmtClock(d.timestamp));
    setText(this.volLabel, fmtVol(d.volumeMl));
    setText(this.abvLabel, fmtAbv(d.abvPercent));
    const now = Date.now();
    this.timeMinus.disabled = d.timestamp <= now - PAST_MAX_MS;
    this.timePlus.disabled = d.timestamp >= now + FUTURE_MAX_MS;
    this.volMinus.disabled = stepVolume(d.volumeMl, -1) === d.volumeMl;
    this.volPlus.disabled = stepVolume(d.volumeMl, 1) === d.volumeMl;
    this.abvMinus.disabled = d.abvPercent <= ABV_MIN;
    this.abvPlus.disabled = d.abvPercent >= ABV_MAX;
    return true;
  }
}
