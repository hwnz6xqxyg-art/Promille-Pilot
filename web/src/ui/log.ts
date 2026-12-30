/**
 * The evening's log: drinks and water in one list, newest first. Used on "Jetzt" for
 * the live evening and on "Rückblick" while a past one is being edited. Every action
 * has a visible button; swiping a row left is only the shortcut.
 */
import { tr } from '../lib/lang';
import { drinkName } from '../data/drinknames';
import type { Store } from '../state/store';
import type { StoredDrink, StoredWater } from '../state/persistence';
import { el } from '../lib/dom';
import { fmtClock, fmtDrinkDetail, fmtVol } from '../lib/format';
import { ICON_EDIT, ICON_TRASH } from './icons';
import { attachSwipeActions } from './rowSwipe';

export interface LogActions {
  editDrink(id: string): void;
  deleteDrink(id: string): void;
  deleteWater(id: string): void;
}

type Entry = { t: number; drink: StoredDrink } | { t: number; water: StoredWater };

export class LogList {
  private knownIds: Set<string> | null = null;

  constructor(
    private list: HTMLElement,
    private store: Store,
    private actions: LogActions,
  ) {}

  /** Re-render on log mutation (not per frame). */
  render(): void {
    const entries: Entry[] = [
      ...this.store.drinks.map((drink) => ({ t: drink.timestamp, drink })),
      ...this.store.waters.map((water) => ({ t: water.timestamp, water })),
    ].sort((a, b) => b.t - a.t);

    const ids = new Set<string>();
    const rows = entries.map((entry) => {
      const item = 'drink' in entry ? entry.drink : entry.water;
      const row = 'drink' in entry ? this.drinkRow(entry.drink) : this.waterRow(entry.water);
      ids.add(item.id);
      if (this.knownIds && !this.knownIds.has(item.id)) row.classList.add('is-new');
      return row;
    });
    this.list.replaceChildren(...rows);
    this.knownIds = ids;
  }

  private drinkRow(d: StoredDrink): HTMLElement {
    const when = fmtClock(d.timestamp);
    const name = drinkName(d.label);
    const edit = this.blob('is-edit', ICON_EDIT, `${tr('Bearbeiten', 'Edit')}: ${name}, ${when}`, () => this.actions.editDrink(d.id));
    const del = this.blob('is-delete', ICON_TRASH, `${tr('Löschen', 'Delete')}: ${name}, ${when}`, () => this.actions.deleteDrink(d.id));
    const main = el('button', 'log-main');
    main.type = 'button';
    main.setAttribute('aria-label', `${name}, ${fmtDrinkDetail(d.volumeMl, d.abvPercent)}, ${when}. ${tr('Bearbeiten', 'Edit')}`);
    main.append(this.text(d.e, name, fmtDrinkDetail(d.volumeMl, d.abvPercent)), el('span', 'log-time num', when));
    main.insertAdjacentHTML('beforeend', `<span class="log-act">${ICON_EDIT}</span>`);
    main.addEventListener('click', () => this.actions.editDrink(d.id));
    return this.row([main], [edit, del]);
  }

  private waterRow(w: StoredWater): HTMLElement {
    const when = fmtClock(w.timestamp);
    const label = `${tr('Löschen: Wasser', 'Delete: water')}, ${when}`;
    const main = el('div', 'log-main');
    main.append(this.text('💧', tr('Wasser', 'Water'), fmtVol(w.volumeMl)), el('span', 'log-time num', when));
    const trash = el('button', 'log-act is-button');
    trash.type = 'button';
    trash.innerHTML = ICON_TRASH;
    trash.setAttribute('aria-label', label);
    trash.addEventListener('click', () => this.actions.deleteWater(w.id));
    const row = this.row([main, trash], [this.blob('is-delete', ICON_TRASH, label, () => this.actions.deleteWater(w.id))]);
    row.classList.add('is-water');
    return row;
  }

  private text(emoji: string, label: string, detail: string): DocumentFragment {
    const f = document.createDocumentFragment();
    const info = el('span', 'log-info');
    info.append(el('span', 'log-label', label), el('span', 'log-detail num', detail));
    f.append(el('span', 'log-emoji', emoji), info);
    return f;
  }

  /** Swipe shortcut; not in the tab order because the row offers the same action visibly. */
  private blob(cls: string, icon: string, label: string, run: () => void): HTMLButtonElement {
    const b = el('button', `row-act ${cls}`);
    b.type = 'button';
    b.tabIndex = -1;
    b.innerHTML = icon;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', run);
    return b;
  }

  private row(parts: HTMLElement[], blobs: HTMLElement[]): HTMLElement {
    const row = el('div', 'log-row swipe-row');
    const actions = el('div', 'row-actions');
    actions.append(...blobs);
    const content = el('div', 'row-content');
    content.append(...parts);
    row.append(actions, content);
    attachSwipeActions(row, content, actions);
    return row;
  }
}
