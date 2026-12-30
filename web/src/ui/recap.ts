/**
 * "Rückblick": the latest finished evening as a logbook page, older evenings as a
 * list, and the editor for a reopened evening. While editing, this tab shows only the
 * reopened evening; the live one stays untouched on "Jetzt".
 */
import { LOCALE, tr } from '../lib/lang';
import { drinkName } from '../data/drinknames';
import { simulate, type Profile } from '../engine';
import type { DrinkSession } from '../state/persistence';
import type { Units } from '../lib/units';
import type { Store } from '../state/store';
import { logbookRemark } from '../data/copy';
import { el, qs, setText } from '../lib/dom';
import { fmtClock, fmtDate, fmtDayHint, fmtDrinkDetail, fmtDrinks, fmtP, fmtVol, fmtWeekday, TOMORROW } from '../lib/format';
import { ICON_CHEVRON, ICON_EDIT, ICON_TRASH } from './icons';
import { LogCurve, type LogEntry } from './logcurve';
import { LogList, type LogActions } from './log';
import { pilotSvg } from './pilot';
import { attachSwipeActions } from './rowSwipe';

export interface RecapActions extends LogActions {
  reopen(id: string): void;
  deleteSession(s: DrinkSession): void;
}

/** 0.0 time of an evening; v1 evenings have none stored, so it is derived from today's profile. */
function soberAt(s: DrinkSession, profile: Profile): number | null {
  return s.soberAt ?? simulate(s.drinks, profile).soberTime;
}

/** Drinks and water of an evening in the order they were logged. */
function entriesOf(s: DrinkSession): LogEntry[] {
  return [
    ...s.drinks.map((d) => ({ t: d.timestamp, e: d.e, label: drinkName(d.label), detail: fmtDrinkDetail(d.volumeMl, d.abvPercent), water: false })),
    ...s.waters.map((w) => ({ t: w.timestamp, e: '💧', label: tr('Wasser', 'Water'), detail: fmtVol(w.volumeMl), water: true })),
  ].sort((a, b) => a.t - b.t);
}

export class Recap {
  private view = qs<HTMLElement>('#recapView');
  private editView = qs<HTMLElement>('#editView');
  private card = qs<HTMLElement>('#logbook');
  private empty = qs<HTMLElement>('#recapEmpty');
  private older = qs<HTMLElement>('#olderCard');
  private list = qs<HTMLElement>('#historyList');
  private log: LogList;
  private curve = new LogCurve();
  private expanded = new Set<string>();
  private drawn: { sessions: DrinkSession[]; profile: Profile; units: Units } | null = null;

  constructor(
    private store: Store,
    private actions: RecapActions,
  ) {
    this.log = new LogList(qs('#editLog'), store, actions);
    qs('#recapPilot').innerHTML = pilotSvg('landed');
    qs('#recapEmptyPilot').innerHTML = pilotSvg('landed');
    this.store.onInvalidate(() => this.render());
    this.render();
  }

  render(): void {
    const { editing, drinks, profile, units } = this.store;
    this.editView.hidden = editing === null;
    this.view.hidden = editing !== null;
    if (editing) {
      setText(qs('#editViewDate'), fmtDate(editing.session.startedAt));
      setText(
        qs('#editViewPeak'),
        drinks.length ? `${tr('Höchstwert geschätzt', 'Estimated peak')} ${fmtP(simulate(drinks, profile).peakBac)} ‰` : tr('Ohne Drinks verschwindet dieser Abend.', 'Without drinks this evening disappears.'),
      );
      this.log.render();
      return;
    }
    qs<HTMLElement>('#recapRunning').hidden = drinks.length === 0;
    const last = this.drawn;
    if (last && last.sessions === this.store.sessions && last.profile === profile && last.units === units) return;
    this.drawn = { sessions: this.store.sessions, profile, units };

    // Chronological (a reopened and re-closed evening keeps its place).
    const [latest, ...rest] = this.store.sessions.slice().sort((a, b) => b.startedAt - a.startedAt);
    this.empty.hidden = latest !== undefined;
    this.card.hidden = latest === undefined;
    if (latest) this.renderLogbook(latest);
    this.older.hidden = rest.length === 0;
    this.list.replaceChildren(...rest.map((s) => this.historyRow(s)));
  }

  private renderLogbook(s: DrinkSession): void {
    const start = new Date(s.startedAt);
    setText(qs('#lbDate'), start.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }));
    setText(qs('#lbFrom'), fmtClock(s.startedAt));
    setText(qs('#lbTo'), fmtClock(s.endedAt));
    setText(qs('#lbDrinks'), String(s.drinks.length));
    setText(qs('#lbWater'), String(s.waters.length));
    setText(qs('#lbPeak'), `${fmtP(s.peakBac)} ‰`);
    const sober = soberAt(s, this.store.profile);
    setText(qs('#lbSober'), sober === null ? '–' : fmtClock(sober));
    setText(qs('#lbSoberSub'), sober === null ? '' : nextDay(s.startedAt, sober));
    setText(qs('#lbRemark'), logbookRemark(s));
    this.curve.render(s, this.store.profile, entriesOf(s));
    qs('#lbEntries').replaceChildren(this.entries(s));
    qs('#lbActions').replaceChildren(...this.buttons(s));
  }

  private entries(s: DrinkSession): HTMLElement {
    const box = el('div', 'entry-list');
    for (const r of entriesOf(s)) {
      const row = el('div', 'entry');
      row.append(
        el('span', 'entry-emoji', r.e),
        el('span', 'entry-label', r.label),
        el('span', 'entry-detail num', r.detail),
        el('span', 'entry-time num', fmtClock(r.t)),
      );
      box.append(row);
    }
    return box;
  }

  private buttons(s: DrinkSession): HTMLElement[] {
    const when = fmtDate(s.startedAt);
    const edit = el('button', 'btn btn-quiet');
    edit.type = 'button';
    edit.innerHTML = `${ICON_EDIT}<span>${tr('Bearbeiten', 'Edit')}</span>`;
    edit.setAttribute('aria-label', tr(`Bearbeiten: Abend vom ${when}`, `Edit: evening of ${when}`));
    edit.addEventListener('click', () => this.actions.reopen(s.id));
    const del = el('button', 'btn btn-quiet is-danger');
    del.type = 'button';
    del.innerHTML = `${ICON_TRASH}<span>${tr('Löschen', 'Delete')}</span>`;
    del.setAttribute('aria-label', tr(`Löschen: Abend vom ${when}`, `Delete: evening of ${when}`));
    del.addEventListener('click', () => this.actions.deleteSession(s));
    return [edit, del];
  }

  private historyRow(s: DrinkSession): HTMLElement {
    const when = fmtDate(s.startedAt);
    const row = el('div', 'history-row');
    const swipe = el('div', 'swipe-row');
    const blobs = el('div', 'row-actions');
    for (const [cls, icon, label, run] of [
      ['is-edit', ICON_EDIT, tr(`Abend vom ${when} bearbeiten`, `Edit evening of ${when}`), () => this.actions.reopen(s.id)],
      ['is-delete', ICON_TRASH, tr(`Abend vom ${when} löschen`, `Delete evening of ${when}`), () => this.actions.deleteSession(s)],
    ] as Array<[string, string, string, () => void]>) {
      const b = el('button', `row-act ${cls}`);
      b.type = 'button';
      b.tabIndex = -1; // shortcut: the opened row shows the same actions as buttons
      b.innerHTML = icon;
      b.setAttribute('aria-label', label);
      b.addEventListener('click', run);
      blobs.append(b);
    }

    const content = el('div', 'row-content');
    const head = el('button', 'history-head');
    head.type = 'button';
    const left = el('span', 'history-col');
    left.append(el('span', 'history-main', when), el('span', 'history-sub num', `${fmtClock(s.startedAt)} ${tr('bis', 'to')} ${fmtClock(s.endedAt)}`));
    const right = el('span', 'history-col is-right');
    right.append(
      el('span', 'history-main num', fmtDrinks(s.drinks.length)),
      el('span', 'history-sub num', `${s.waters.length} ${tr('Wasser', 'water')} · max. ${fmtP(s.peakBac)} ‰`),
    );
    head.append(left, right);
    head.insertAdjacentHTML('beforeend', `<span class="chevron">${ICON_CHEVRON}</span>`);
    content.append(head);
    swipe.append(blobs, content);
    attachSwipeActions(swipe, content, blobs);

    const more = el('div', 'history-more');
    const actions = el('div', 'btn-row');
    actions.append(...this.buttons(s));
    more.append(this.entries(s), actions);
    const apply = () => {
      const open = this.expanded.has(s.id);
      head.setAttribute('aria-expanded', String(open));
      more.hidden = !open;
    };
    head.addEventListener('click', () => {
      if (!this.expanded.delete(s.id)) this.expanded.add(s.id);
      apply();
    });
    apply();
    row.append(swipe, more);
    return row;
  }
}

/** "am nächsten Tag" etc. for a time that falls after the evening's own date. */
function nextDay(start: number, t: number): string {
  const hint = fmtDayHint(t, start);
  if (!hint) return tr('am selben Tag', 'the same day');
  return hint === TOMORROW ? tr('am nächsten Tag', 'the next day') : `${tr('am', 'on')} ${fmtWeekday(t)}`;
}
