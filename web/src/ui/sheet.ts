/**
 * Add sheet: water, presets and own drinks, with a time stepper for "forgot to log it".
 * Live evening: relative to the real clock ("vor 30 min"). Past evening being edited:
 * starts at that evening's last drink and shows clock times.
 */
import { PRESETS, type DrinkPreset } from '../data/presets';
import { WATER_ML, type Store } from '../state/store';
import { el, qs, setText } from '../lib/dom';
import { fmtClock, fmtDrinkDetail, fmtDur, fmtN1 } from '../lib/format';
import { clamp, TIME_STEP_MIN } from '../lib/steps';
import { attachSwipeToDismiss } from './sheetSwipe';
import { CreatePanel, type CustomMode } from './customform';
import { ICON_EDIT, ICON_PLUS } from './icons';
import { presetRow } from './presetRow';
import { closeOverlay, openOverlay } from './overlay';

/** Stepper range in minutes: up to 10 h into the past, 3 h into the future. */
const PAST_MAX_MIN = 600;
const FUTURE_MAX_MIN = 180;

export interface SheetActions {
  addDrink(p: DrinkPreset, timestamp: number): void;
  addWater(timestamp: number): void;
}

export class Sheet {
  private sheet = qs<HTMLElement>('#sheet');
  private agoLabel = qs<HTMLElement>('#agoLabel');
  private agoMinus = qs<HTMLButtonElement>('#agoMinus');
  private agoPlus = qs<HTMLButtonElement>('#agoPlus');
  private presetList = qs<HTMLElement>('#presetList');
  // The "create custom drink" view lives inside this same sheet (#sheet.is-creating).
  private create = new CreatePanel(this.store, () => this.showBrowse());
  /** Minutes before the base time (negative = after). */
  private ago = 0;

  constructor(
    private store: Store,
    private actions: SheetActions,
  ) {
    const backdrop = qs<HTMLElement>('#backdrop');
    backdrop.addEventListener('click', () => this.close());
    qs('#sheetClose').addEventListener('click', () => this.close());
    this.agoMinus.addEventListener('click', () => this.setAgo(this.ago + TIME_STEP_MIN));
    this.agoPlus.addEventListener('click', () => this.setAgo(this.ago - TIME_STEP_MIN));
    attachSwipeToDismiss(this.sheet, backdrop, () => this.close());
  }

  private timestamp(): number {
    const base = this.store.editingPast
      ? Math.max(this.store.editing!.session.startedAt, ...this.store.drinks.map((d) => d.timestamp))
      : Date.now();
    return base - this.ago * 60000;
  }

  private pick(run: (timestamp: number) => void): void {
    const t = this.timestamp();
    this.close();
    run(t);
  }

  private group(label: string, rows: HTMLElement[]): void {
    const box = el('div', 'preset-group');
    box.append(...rows);
    this.presetList.append(el('div', 'group-label', label), box);
  }

  private renderPresets(): void {
    this.presetList.textContent = '';
    const plus = (row: HTMLButtonElement): HTMLButtonElement => {
      row.insertAdjacentHTML('beforeend', `<span class="preset-plus">${ICON_PLUS}</span>`);
      return row;
    };

    const water = plus(
      presetRow({ e: '💧', name: 'Wasser', detail: `${fmtN1(WATER_ML)} ml` }, () => this.pick((t) => this.actions.addWater(t))),
    );
    const waterBox = el('div', 'preset-group is-water');
    waterBox.append(water);
    this.presetList.append(waterBox);

    const own = this.store.customDrinks.map((c) => {
      const wrap = el('div', 'preset-row');
      const edit = el('button', 'preset-edit');
      edit.type = 'button';
      edit.setAttribute('aria-label', `Eigenen Drink bearbeiten: ${c.name}`);
      edit.innerHTML = ICON_EDIT;
      edit.addEventListener('click', () => this.showCreate('edit', c.id));
      wrap.append(
        presetRow({ e: c.e, name: c.name, detail: fmtDrinkDetail(c.vol, c.abv) }, () =>
          this.pick((t) => this.actions.addDrink(c, t)),
        ),
        edit,
      );
      return wrap;
    });
    const create = el('button', 'preset-create');
    create.type = 'button';
    create.innerHTML = `${ICON_PLUS}<span>Eigenen Drink anlegen</span>`;
    create.addEventListener('click', () => this.showCreate('create'));

    this.group('Drinks', PRESETS.map((p) => plus(presetRow(p, () => this.pick((t) => this.actions.addDrink(p, t))))));
    this.group('Eigene Drinks', [...own, create]);
  }

  /** Swap this sheet to the create/edit form view. */
  private showCreate(mode: CustomMode, id?: string): void {
    this.create.load(mode, id);
    this.sheet.classList.add('is-creating');
    this.create.focusStart(); // focus the back button, not the name input (no auto keyboard)
  }

  /** Swap back to the drink list (also refreshes it after a custom change). */
  private showBrowse(): void {
    this.sheet.classList.remove('is-creating');
    this.renderPresets();
    this.agoMinus.focus({ preventScroll: true });
  }

  private setAgo(v: number): void {
    const m = clamp(v, -FUTURE_MAX_MIN, PAST_MAX_MIN);
    this.ago = m;
    if (this.store.editingPast) setText(this.agoLabel, `${fmtClock(this.timestamp())} Uhr`);
    else setText(this.agoLabel, m === 0 ? 'jetzt' : m > 0 ? `vor ${fmtDur(m * 60000)}` : `in ${fmtDur(-m * 60000)}`);
    this.agoMinus.disabled = m === PAST_MAX_MIN;
    this.agoPlus.disabled = m === -FUTURE_MAX_MIN;
  }

  open(): void {
    this.sheet.classList.remove('is-creating'); // always open on the browse view
    this.renderPresets();
    this.presetList.scrollTop = 0;
    this.setAgo(0);
    openOverlay(this.sheet, () => this.close(), qs<HTMLElement>('#sheetTitle'));
  }

  private close(): void {
    closeOverlay(this.sheet);
  }
}
