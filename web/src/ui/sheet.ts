/**
 * Add sheet: water, presets, own drinks and the built-in drinks list (search, categories), with a time stepper for "forgot to log it".
 * Live evening: relative to the real clock ("vor 30 min"). Past evening being edited:
 * starts at that evening's last drink and shows clock times.
 */
import { tr } from '../lib/lang';
import { drinkName, searchDrinks } from '../data/drinknames';
import { PRESETS, type DrinkPreset } from '../data/presets';
import { CATALOG, CATEGORIES, type Category } from '../data/catalog';
import { WATER_ML, type Store } from '../state/store';
import { el, qs, setText } from '../lib/dom';
import { ago, count, fmtClockLong, fmtDrinkDetail, fmtDur } from '../lib/format';
import { score } from '../lib/search';
import { clamp, TIME_STEP_MIN } from '../lib/steps';
import { attachSwipeToDismiss } from './sheetSwipe';
import { CreatePanel } from './customform';
import { ICON_EDIT, ICON_PLUS } from './icons';
import { presetRow } from './presetRow';
import { closeOverlay, openOverlay } from './overlay';

/** Stepper range in minutes: up to 10 h into the past, 3 h into the future. */
const PAST_MAX_MIN = 600;
const FUTURE_MAX_MIN = 180;

const HINT = tr(
  'Typische Werte. Jede Bar mixt anders: Mit dem Stift passt du Menge und Stärke an.',
  'Typical values. Every bar mixes differently: use the pencil to adjust amount and strength.',
);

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
  private searchInput = qs<HTMLInputElement>('#drinkSearch');
  private searchClear = qs<HTMLButtonElement>('#drinkSearchClear');
  private status = qs<HTMLElement>('#searchStatus');
  /** Category whose drinks are listed; null = start view. */
  private category: Category | null = null;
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
    this.searchInput.addEventListener('input', () => {
      this.category = null;
      this.refreshList();
    });
    this.searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.searchInput.blur(); // done typing: give the list the room
    });
    this.searchClear.addEventListener('click', () => {
      this.resetFilter();
      this.refreshList();
      this.searchInput.focus({ preventScroll: true });
    });
    // iOS lays the keyboard over the page; this keeps the end of the list reachable above it.
    const vv = window.visualViewport;
    vv?.addEventListener('resize', () => {
      const covered = Math.max(0, window.innerHeight - vv.height);
      this.sheet.style.setProperty('--keyboard', `${covered > 120 ? Math.round(covered) : 0}px`);
    });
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

  private resetFilter(): void {
    this.searchInput.value = '';
    this.category = null;
  }

  private refreshList(): void {
    this.renderPresets();
    this.presetList.scrollTop = 0;
  }

  private group(label: string, rows: HTMLElement[]): void {
    const box = el('div', 'preset-group');
    box.append(...rows);
    this.presetList.append(el('div', 'group-label', label), box);
  }

  /** One tap logs the drink; the pencil opens it as an own drink to adjust first. */
  private catalogRow(p: DrinkPreset): HTMLElement {
    const wrap = el('div', 'preset-row');
    const adjust = el('button', 'preset-edit');
    adjust.type = 'button';
    adjust.setAttribute('aria-label', `${tr('Anpassen und als eigenen Drink speichern', 'Adjust and save as own drink')}: ${drinkName(p.name)}, ${fmtDrinkDetail(p.vol, p.abv)}`);
    adjust.innerHTML = ICON_EDIT;
    adjust.addEventListener('click', () => this.showCreate(() => this.create.loadNew({ ...p, name: drinkName(p.name) })));
    wrap.append(presetRow(p, () => this.pick((t) => this.actions.addDrink(p, t))), adjust);
    return wrap;
  }

  private renderCategories(): void {
    const chips = el('div', 'cat-chips');
    for (const c of CATEGORIES) {
      const chip = el('button', 'cat-chip', c.label);
      chip.type = 'button';
      chip.setAttribute('aria-pressed', String(this.category === c.id));
      chip.addEventListener('click', () => {
        this.category = this.category === c.id ? null : c.id;
        this.refreshList();
        this.presetList.querySelector<HTMLElement>(`.cat-chip:nth-child(${CATEGORIES.indexOf(c) + 1})`)?.focus({ preventScroll: true });
      });
      chips.append(chip);
    }
    this.presetList.append(chips);
  }

  private renderPresets(): void {
    this.presetList.textContent = '';
    const query = this.searchInput.value.trim();
    this.searchClear.hidden = query === '';
    this.sheet.classList.toggle('is-searching', query !== '' || this.category !== null);
    setText(this.status, '');
    if (!query) this.renderCategories();
    if (this.category) {
      const cat = this.category;
      const main = CATALOG.filter((d) => d.cat === cat && d.main);
      this.presetList.append(el('p', 'list-hint', HINT));
      this.group(CATEGORIES.find((c) => c.id === cat)!.label, main.map((d) => this.catalogRow(d)));
      return;
    }
    const plus = (row: HTMLButtonElement): HTMLButtonElement => {
      row.insertAdjacentHTML('beforeend', `<span class="preset-plus">${ICON_PLUS}</span>`);
      return row;
    };

    const water = plus(
      presetRow({ e: '💧', name: tr('Wasser', 'Water'), vol: WATER_ML }, () => this.pick((t) => this.actions.addWater(t))),
    );
    const waterBox = el('div', 'preset-group is-water');
    waterBox.append(water);
    if (!query || score(query, { name: 'Wasser', alias: 'water h2o' }) !== null) this.presetList.append(waterBox);

    const ownDrinks = query ? searchDrinks(query, this.store.customDrinks) : this.store.customDrinks;
    const own = ownDrinks.map((c) => {
      const wrap = el('div', 'preset-row');
      const edit = el('button', 'preset-edit');
      edit.type = 'button';
      edit.setAttribute('aria-label', `${tr('Eigenen Drink bearbeiten', 'Edit own drink')}: ${drinkName(c.name)}`);
      edit.innerHTML = ICON_EDIT;
      edit.addEventListener('click', () => this.showCreate(() => this.create.loadEdit(c.id)));
      wrap.append(
        presetRow(c, () =>
          this.pick((t) => this.actions.addDrink(c, t)),
        ),
        edit,
      );
      return wrap;
    });
    const create = el('button', 'preset-create');
    create.type = 'button';
    create.innerHTML = `${ICON_PLUS}<span>${tr('Eigenen Drink anlegen', 'Create own drink')}</span>`;
    create.addEventListener('click', () => this.showCreate(() => this.create.loadNew({ name: query })));

    if (query) {
      // PRESETS hold the generic names ("Bier", "Longdrink") that the list spells out by kind.
      const found = searchDrinks<DrinkPreset>(query, [...PRESETS, ...CATALOG]);
      const total = own.length + found.length;
      setText(this.status, total === 0 ? tr('Nichts gefunden', 'Nothing found') : count(total, tr('Treffer', 'result'), tr('Treffer', 'results')));
      if (own.length) this.group(tr('Eigene Drinks', 'Own drinks'), own);
      if (found.length) {
        this.group(tr('Gefunden', 'Found'), found.map((d) => this.catalogRow(d)));
        this.presetList.append(el('p', 'list-hint', HINT));
      } else if (!own.length) {
        this.presetList.append(el('p', 'list-hint', tr('Den kennt der Pilot noch nicht. Leg ihn an, dann merkt er ihn sich.', 'The pilot doesn’t know that one yet. Create it and he’ll remember.')));
      }
      const box = el('div', 'preset-group');
      box.append(create);
      this.presetList.append(box);
      return;
    }

    this.group('Drinks', PRESETS.map((p) => plus(presetRow(p, () => this.pick((t) => this.actions.addDrink(p, t))))));
    this.group(tr('Eigene Drinks', 'Own drinks'), [...own, create]);
  }

  /** Swap this sheet to the create/edit form view. */
  private showCreate(load: () => void): void {
    this.searchInput.blur();
    load();
    this.sheet.classList.add('is-creating');
    this.create.focusStart(); // focus the back button, not the name input (no auto keyboard)
  }

  /** Swap back to the full drink list, where a just-saved own drink is in sight. */
  private showBrowse(): void {
    this.resetFilter();
    this.sheet.classList.remove('is-creating');
    this.renderPresets();
    this.agoMinus.focus({ preventScroll: true });
  }

  private setAgo(v: number): void {
    const m = clamp(v, -FUTURE_MAX_MIN, PAST_MAX_MIN);
    this.ago = m;
    if (this.store.editingPast) setText(this.agoLabel, fmtClockLong(this.timestamp()));
    else setText(this.agoLabel, m === 0 ? tr('jetzt', 'now') : m > 0 ? ago(m * 60000) : `in ${fmtDur(-m * 60000)}`);
    this.agoMinus.disabled = m === PAST_MAX_MIN;
    this.agoPlus.disabled = m === -FUTURE_MAX_MIN;
  }

  open(): void {
    this.sheet.classList.remove('is-creating'); // always open on the browse view
    this.resetFilter();
    this.refreshList();
    this.setAgo(0);
    openOverlay(this.sheet, () => this.close(), qs<HTMLElement>('#sheetTitle'));
  }

  private close(): void {
    this.searchInput.blur(); // closes the keyboard with the sheet
    closeOverlay(this.sheet);
  }
}
