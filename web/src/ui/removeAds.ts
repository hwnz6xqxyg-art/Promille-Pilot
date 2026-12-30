/** "Remove ads" card in the settings (iOS app only): price, buy, restore, and what came of it. */
import { tr } from '../lib/lang';
import { purchases } from '../platform/purchases';
import { qs, setText } from '../lib/dom';

const BUY_TEXT = {
  bought: '',
  cancelled: '',
  pending: tr('Der Kauf wartet noch auf eine Freigabe. Danach verschwindet die Werbung von selbst.', 'The purchase is waiting for approval. The ads then disappear by themselves.'),
  failed: tr('Das hat nicht geklappt. Bitte versuch es später noch einmal.', 'That didn’t work. Please try again later.'),
};
const RESTORE_TEXT = {
  restored: '',
  nothing: tr('Für diesen Apple-Account gibt es keinen Kauf.', 'There is no purchase for this Apple Account.'),
  failed: tr('Das hat nicht geklappt. Bitte versuch es später noch einmal.', 'That didn’t work. Please try again later.'),
};

export class RemoveAds {
  private card = qs<HTMLElement>('#removeAds');
  private text = qs<HTMLElement>('#removeAdsText');
  private status = qs<HTMLElement>('#removeAdsStatus');
  private buyBtn = qs<HTMLButtonElement>('#removeAdsBuy');
  private restoreBtn = qs<HTMLButtonElement>('#removeAdsRestore');
  private price: string | null = null;
  private busy = false;

  constructor() {
    if (!purchases.supported) return;
    this.card.hidden = false;
    this.buyBtn.addEventListener('click', () => void this.run(async () => BUY_TEXT[await purchases.buy()]));
    this.restoreBtn.addEventListener('click', () => void this.run(async () => RESTORE_TEXT[await purchases.restore()]));
    purchases.onChange(() => this.render());
    this.render();
  }

  /** The settings page opens: forget old messages and ask for today's price. */
  async open(): Promise<void> {
    if (!purchases.supported) return;
    if (!this.busy) setText(this.status, '');
    this.render();
    if (purchases.ownership() === 'owned') return;
    this.price = await purchases.price();
    this.render();
  }

  private async run(action: () => Promise<string>): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    setText(this.status, '');
    this.render();
    const message = await action();
    this.busy = false;
    setText(this.status, message);
    this.render();
  }

  private render(): void {
    const owned = purchases.ownership() === 'owned';
    setText(
      this.text,
      owned
        ? tr('Danke! Deine App ist werbefrei.', 'Thank you! Your app is ad-free.')
        : tr('Einmal zahlen, dauerhaft ohne Werbung. Alles andere kann die App auch so.', 'Pay once, no ads for good. Everything else works without it.'),
    );
    this.buyBtn.hidden = owned;
    this.restoreBtn.hidden = owned;
    this.buyBtn.disabled = this.busy || this.price === null;
    this.restoreBtn.disabled = this.busy;
    setText(this.buyBtn, this.price === null ? tr('Gerade nicht verfügbar', 'Not available right now') : `${tr('Werbung entfernen', 'Remove ads')} · ${this.price}`);
  }
}
