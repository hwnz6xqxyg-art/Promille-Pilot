/**
 * Composition root: wires store, engine and UI; runs the animation/update loop.
 *
 * Loop design: requestAnimationFrame runs only while something animates (level
 * spring, shift spring, pointer scrubbing). A 1 Hz interval keeps the live decay
 * ticking — the real-time change per second is far below the spring's snap
 * threshold, so it snaps silently without waking the rAF loop. The physics is
 * simulated on data changes and once per second, never per animation frame.
 */
import { tr } from './lib/lang';
import { drinkName } from './data/drinknames';
import { adsAllowed } from './ads-policy';
import { applicableLimit } from './engine';
import { Store } from './state/store';
import { bacSpring, shiftSpring, type SpringValue } from './lib/springs';
import { bindPressStates, reducedMotion } from './lib/motion';
import { qs, setText } from './lib/dom';
import { count, fmtAbv, fmtClock, fmtClockLong, fmtDrinks, fmtP } from './lib/format';
import { assess, type Mood } from './mood';
import type { DrinkPreset } from './data/presets';
import { ads } from './platform/ads';
import { CHANNEL } from './platform/channel';
import * as haptics from './platform/haptics';
import { purchases } from './platform/purchases';
import { Chart } from './ui/chart';
import { Confirm } from './ui/confirm';
import { DrinkEditor } from './ui/editor';
import { LogList, type LogActions } from './ui/log';
import { Now } from './ui/now';
import { Onboarding } from './ui/onboarding';
import { onOverlayChange, overlayOpen } from './ui/overlay';
import { pilotSvg } from './ui/pilot';
import { Recap } from './ui/recap';
import { Settings } from './ui/settings';
import { Sheet } from './ui/sheet';
import { Tabs, type Tab } from './ui/tabs';
import { Timeline, type ScrubHooks } from './ui/timeline';
import { Toast } from './ui/toast';

export class App {
  private store = new Store(Date.now());
  private bac = bacSpring(0);
  private shiftAnim: SpringValue | null = null;
  private lastMood: Mood | null = null;
  private rafId: number | null = null;
  private lastTs = 0;

  private toast = new Toast();
  private confirm = new Confirm();
  private tabs: Tabs;
  private now: Now;
  private log: LogList;
  private timeline: Timeline;
  private chart: Chart;

  constructor() {
    const { store } = this;
    const scrubHooks: ScrubHooks = {
      onChange: () => this.renderTimeline(),
      springShiftTo: (target) => {
        this.shiftAnim = shiftSpring(store.shiftMin);
        if (reducedMotion()) this.shiftAnim.snap(target);
        else this.shiftAnim.target = target;
        this.wake();
      },
      cancelShiftAnim: () => {
        this.shiftAnim = null;
      },
    };
    this.timeline = new Timeline(store, scrubHooks);
    this.chart = new Chart(store, scrubHooks);

    const editor = new DrinkEditor(store, (id) => this.deleteDrink(id));
    const sheet = new Sheet(store, {
      addDrink: (p, t) => this.addDrink(p, t),
      addWater: (t) => this.addWater(t),
    });
    const logActions: LogActions = {
      editDrink: (id) => editor.open(id),
      deleteDrink: (id) => this.deleteDrink(id),
      deleteWater: (id) => this.deleteWater(id),
    };
    this.log = new LogList(qs('#logList'), store, logActions);
    this.now = new Now(store, {
      logDrink: (p) => this.addDrink(p, Date.now()),
      logWater: () => this.addWater(Date.now()),
      more: () => sheet.open(),
    });
    new Recap(store, {
      ...logActions,
      reopen: (id) => {
        this.toast.hide();
        store.reopenSession(id);
        window.scrollTo(0, 0);
      },
      deleteSession: (s) => {
        store.removeSession(s.id);
        this.toast.show(tr('Abend gelöscht', 'Evening deleted'), tr('Rückgängig', 'Undo'), () => store.restoreSession(s));
      },
    });
    qs('#editAdd').addEventListener('click', () => sheet.open());
    qs('#editFinish').addEventListener('click', () => this.finishEditing());
    qs('#closeSession').addEventListener('click', () => this.askClose());
    qs('#recapClose').addEventListener('click', () => this.askClose());
    qs('#clearAll').addEventListener('click', () => this.askClear());
    qs('#verlaufPilot').innerHTML = pilotSvg('ready');

    this.tabs = new Tabs((to, from) => this.onTab(to, from));
    if (store.editingPast) this.tabs.go('rueckblick'); // reloaded in the middle of an edit

    new Settings(store);
    new Onboarding(store, () => void this.startAds());
    purchases.onChange(() => {
      if (purchases.ownership() === 'owned') void ads.stop();
      this.syncAds();
    });
    if (store.ready) void this.startAds();
    onOverlayChange(() => this.syncAds());
    this.syncAds();
    qs<HTMLElement>('#betaTag').hidden = CHANNEL !== 'beta';
    bindPressStates();

    store.onInvalidate(() => this.renderAll());
    setInterval(() => this.tick(), 1000);
    window.addEventListener(
      'scroll',
      () => document.documentElement.classList.toggle('is-scrolled', window.scrollY > 8),
      { passive: true },
    );
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') this.tick();
    });

    this.renderAll();
    this.bac.snap(); // initial render without roll-up from 0 on reload
    this.now.setLevel(this.bac.value);
  }

  // ---- actions ----------------------------------------------------------

  private addDrink(p: DrinkPreset, t: number): void {
    const { store } = this;
    const { recentDrinks, customDrinks, nudgeDismissed } = store;
    const drink = store.addDrink(p, t);
    haptics.tap();
    this.now.react('drink');
    this.toast.show(`${p.e} ${drinkName(p.name)} (${fmtAbv(p.abv)}) ${tr('notiert', 'logged')}, ${fmtClockLong(t)}`, tr('Rückgängig', 'Undo'), () =>
      store.undoAdd(drink.id, { recentDrinks, customDrinks, nudgeDismissed }),
    );
  }

  private addWater(t: number): void {
    const water = this.store.addWater(t);
    haptics.success();
    this.now.react('water');
    this.toast.show(`💧 ${tr('Wasser notiert', 'Water logged')}, ${fmtClockLong(t)}`, tr('Rückgängig', 'Undo'), () => this.store.removeWater(water.id));
  }

  private deleteDrink(id: string): void {
    const drink = this.store.drinks.find((d) => d.id === id);
    if (!drink) return;
    this.store.removeDrink(id);
    haptics.tap();
    this.toast.show(`${drink.e} ${drinkName(drink.label)} ${tr('gelöscht', 'deleted')}`, tr('Rückgängig', 'Undo'), () => this.store.restoreDrink(drink));
  }

  private deleteWater(id: string): void {
    const water = this.store.waters.find((w) => w.id === id);
    if (!water) return;
    this.store.removeWater(id);
    haptics.tap();
    this.toast.show(tr('💧 Wasser gelöscht', '💧 Water deleted'), tr('Rückgängig', 'Undo'), () => this.store.restoreWater(water));
  }

  /** Closing resets the live value, so ask first while alcohol is still being broken down. */
  private askClose(): void {
    const close = () => {
      this.store.closeSession(Date.now());
      this.toast.show(tr('Abend im Logbuch', 'Evening saved to logbook'), tr('Ansehen', 'View'), () => this.tabs.go('rueckblick'));
    };
    const s = assess(this.store.drinks, this.store.profile, Date.now());
    if (s.mood === 'landed') {
      close();
      return;
    }
    const until = s.soberForecast?.time;
    this.confirm.ask(
      {
        title: tr('Jetzt schon abschließen?', 'Close it already?'),
        text: tr(
          `Geschätzt sind noch ${fmtP(s.bac)} ‰ unterwegs${until ? `, 0,0 ‰ erst gegen ${fmtClock(until)} Uhr` : ''}. Nach dem Abschließen zeigt „Jetzt“ wieder 0,00 an, obwohl der Alkohol noch da ist.`,
          `There is still an estimated ${fmtP(s.bac)} ‰ in your blood${until ? `, back at 0.0 ‰ only around ${fmtClock(until)}` : ''}. Once closed, “Now” shows 0.00 again although the alcohol is still there.`,
        ),
        cancel: tr('Offen lassen', 'Keep open'),
        ok: tr('Abschließen', 'Close'),
      },
      close,
    );
  }

  private askClear(): void {
    const { drinks, waters } = this.store;
    const parts = [
      drinks.length ? fmtDrinks(drinks.length) : '',
      waters.length ? count(waters.length, tr('Glas Wasser', 'glass of water'), tr('Gläser Wasser', 'glasses of water')) : '',
    ].filter(Boolean);
    this.confirm.ask(
      {
        title: tr('Alles löschen?', 'Delete everything?'),
        text: tr(
          `Gelöscht wird der heutige Abend: ${parts.join(' und ')}. Das lässt sich nicht rückgängig machen.`,
          `This deletes tonight’s log: ${parts.join(' and ')}. It can’t be undone.`,
        ),
        cancel: tr('Abbrechen', 'Cancel'),
        ok: tr('Löschen', 'Delete'),
      },
      () => {
        this.toast.hide(); // its undo would bring a single entry back into an empty log
        this.store.clearLog();
        haptics.warn();
      },
    );
  }

  private finishEditing(): void {
    this.toast.hide(); // its undo belongs to the evening being left
    this.store.finishEditing(Date.now());
  }

  private onTab(to: Tab, from: Tab): void {
    // Edits are saved as they are made, so leaving the tab simply ends the edit.
    if (from === 'rueckblick' && this.store.editingPast) this.finishEditing();
    if (from === 'verlauf') {
      this.shiftAnim = null;
      this.store.shiftMin = 0; // other tabs and the next visit start at the real now
    }
    if (to === 'verlauf') this.renderTimeline();
    this.updateHeader();
    this.syncAds();
  }

  /** Whoever bought "remove ads" gets no consent dialog and no ad SDK either. */
  private async startAds(): Promise<void> {
    await purchases.init();
    if (purchases.ownership() === 'none') await ads.init();
    this.syncAds();
  }

  private syncAds(): void {
    void ads.setVisible(
      adsAllowed({ tab: this.tabs.current, overlayOpen: overlayOpen(), onboarded: this.store.ready, adsOwed: purchases.ownership() === 'none' }),
    );
  }

  // ---- rendering --------------------------------------------------------

  private tick(): void {
    if (!overlayOpen() && this.store.archiveIfFinished(Date.now())) {
      this.toast.hide();
      this.store.invalidate();
      return;
    }
    this.renderLive();
    if (this.tabs.current === 'verlauf' && !this.shiftAnim) this.renderTimeline();
  }

  private renderAll(): void {
    if (!this.store.editingPast) {
      this.log.render();
      const { drinks, waters } = this.store;
      qs<HTMLElement>('#logCard').hidden = drinks.length + waters.length === 0;
      qs<HTMLElement>('#closeSession').hidden = drinks.length === 0;
      setText(
        qs('#logCount'),
        [drinks.length ? fmtDrinks(drinks.length) : '', waters.length ? `${waters.length} ${tr('Wasser', 'water')}` : '']
          .filter(Boolean)
          .join(' · '),
      );
    }
    this.now.renderQuick();
    this.renderLive();
    this.updateHeader();
    if (this.tabs.current === 'verlauf') this.renderTimeline();
  }

  /** The live level. Skipped while a past evening is open: `store.drinks` is not tonight then. */
  private renderLive(): void {
    if (this.store.editingPast) return;
    const s = this.now.update(Date.now());
    if (this.lastMood !== null && this.lastMood !== 'grounded' && s.mood === 'grounded') haptics.warn();
    if (this.lastMood !== null && this.lastMood !== 'ready' && s.mood === 'landed') haptics.success();
    this.lastMood = s.mood;
    this.bac.target = s.bac;
    if (reducedMotion() || Math.abs(this.bac.target - this.bac.value) < 0.002) this.bac.snap();
    else this.wake();
    this.now.setLevel(this.bac.value);
  }

  private renderTimeline(): void {
    const at = Date.now() + this.store.shiftMin * 60000;
    const bac = this.chart.update(at);
    this.timeline.update(at, bac);
    qs('#scrubReadout').classList.toggle('is-over', bac > applicableLimit(this.store.profile) + 1e-6);
  }

  private updateHeader(): void {
    const { drinks } = this.store;
    const tab = this.tabs.current;
    let title = tab === 'verlauf' ? tr('Verlauf', 'Chart') : tr('Rückblick', 'Recap');
    if (tab === 'jetzt') {
      const h = new Date().getHours();
      title = drinks.length
        ? `${tr('An Bord seit', 'On board since')} ${fmtClock(Math.min(...drinks.map((d) => d.timestamp)))}`
        : h >= 5 && h < 11 ? tr('Guten Morgen', 'Good morning')
          : h >= 11 && h < 18 ? tr('Guten Tag', h < 12 ? 'Good morning' : 'Good afternoon')
          : tr('Guten Abend', 'Good evening');
    }
    setText(qs('#title'), title);
  }

  private wake(): void {
    if (this.rafId != null) return;
    this.lastTs = performance.now();
    this.rafId = requestAnimationFrame((ts) => this.frame(ts));
  }

  private frame(ts: number): void {
    const dt = Math.min(50, ts - this.lastTs);
    this.lastTs = ts;
    const bacAnimating = this.bac.tick(dt);
    this.now.setLevel(this.bac.value);

    let shiftAnimating = false;
    if (this.shiftAnim && !this.timeline.dragging && !this.chart.dragging) {
      shiftAnimating = this.shiftAnim.tick(dt);
      this.store.shiftMin = this.shiftAnim.value;
      if (!shiftAnimating) this.shiftAnim = null;
      this.renderTimeline();
    }
    this.rafId = bacAnimating || shiftAnimating ? requestAnimationFrame((t) => this.frame(t)) : null;
  }
}
