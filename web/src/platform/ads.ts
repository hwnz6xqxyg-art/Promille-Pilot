/**
 * Web ads: a clearly labelled placeholder where the iOS banner will sit. No ad
 * SDK, no network request. The native build swaps this module for ads.native.ts.
 */
import { tr } from '../lib/lang';
import { AD_GAP_PX, type AdHost } from './ad-host';

export type { AdHost };
export { AD_GAP_PX };

const PLACEHOLDER_PX = 60;
const listeners: Array<(px: number) => void> = [];
let height = 0;

function emit(px: number): void {
  if (px === height) return;
  height = px;
  for (const cb of listeners) cb(px);
}

export const ads: AdHost = {
  async init() {},
  async setVisible(v) {
    const slot = document.getElementById('adSlot');
    if (!slot) {
      if (v) console.error('ads: #adSlot missing');
      return;
    }
    if (v && !slot.firstChild) {
      const box = document.createElement('div');
      box.className = 'ad-placeholder';
      const label = document.createElement('b');
      label.textContent = tr('Anzeige · Beispiel', 'Ad · example');
      const text = document.createElement('span');
      text.textContent = tr('Hier erscheint später Werbung', 'Ads will appear here later');
      box.append(label, text);
      slot.appendChild(box);
    }
    slot.hidden = !v;
    emit(v ? PLACEHOLDER_PX + AD_GAP_PX : 0);
  },
  async stop() {
    await ads.setVisible(false);
  },
  async openPrivacyOptions() {},
  privacyOptionsAvailable: () => false,
  onHeight(cb) {
    listeners.push(cb);
    cb(height);
  },
};
