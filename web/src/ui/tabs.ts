/** Bottom tab bar: tablist semantics, arrow keys, and one remembered scroll position per tab. */
import type { AdContext } from '../ads-policy';
import { qs } from '../lib/dom';

export type Tab = AdContext['tab'];
const TABS: Tab[] = ['jetzt', 'verlauf', 'rueckblick'];

export class Tabs {
  current: Tab = 'jetzt';
  private scroll: Record<Tab, number> = { jetzt: 0, verlauf: 0, rueckblick: 0 };

  constructor(private onChange: (to: Tab, from: Tab) => void) {
    for (const tab of TABS) {
      const btn = this.btn(tab);
      btn.addEventListener('click', () => this.go(tab));
      btn.addEventListener('keydown', (e) => {
        const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length];
        this.go(next);
        this.btn(next).focus();
      });
    }
    this.apply();
  }

  private btn(tab: Tab): HTMLButtonElement {
    return qs(`#tab-${tab}`);
  }

  go(tab: Tab): void {
    const from = this.current;
    if (tab === from) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    this.scroll[from] = window.scrollY;
    this.current = tab;
    this.apply();
    this.onChange(tab, from);
    window.scrollTo(0, this.scroll[tab]);
  }

  private apply(): void {
    document.documentElement.dataset.tab = this.current;
    for (const tab of TABS) {
      const on = tab === this.current;
      const btn = this.btn(tab);
      btn.setAttribute('aria-selected', String(on));
      btn.tabIndex = on ? 0 : -1;
      qs<HTMLElement>(`#panel-${tab}`).hidden = !on;
    }
  }
}
