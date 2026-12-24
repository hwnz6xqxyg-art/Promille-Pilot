/**
 * iOS: the one-time purchase "remove ads" (non-consumable, StoreKit 2). Apple is
 * the only source of truth; the copy in localStorage is used only when StoreKit
 * cannot be asked, so a buyer never gets ads because of a store error.
 */
import { NativePurchases } from '@capgo/native-purchases';
import config from '../../ads.config.json';
import { storageKey } from './channel';
import type { Ownership, PurchaseHost } from './purchase-host';

const productIdentifier = config.iosRemoveAdsProductId;
const KEY = storageKey('adsRemoved');

let state: Ownership = 'unknown';
let initPromise: Promise<void> | null = null;
/** Counts purchases, so an answer requested before a purchase cannot undo it. */
let bought = 0;
const listeners: Array<() => void> = [];

function set(next: Ownership): void {
  try {
    if (next === 'owned') localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch (err) {
    console.error('purchases: could not store the state', err);
  }
  if (next === state) return;
  state = next;
  for (const cb of listeners) cb();
}

/** Asks StoreKit. Refunded purchases are not among the current entitlements. */
async function refresh(): Promise<void> {
  const before = bought;
  const { purchases: list } = await NativePurchases.getPurchases({ onlyCurrentEntitlements: true });
  if (before !== bought) return;
  set(list.some((p) => p.productIdentifier === productIdentifier && !p.revocationDate) ? 'owned' : 'none');
}

async function start(): Promise<void> {
  try {
    // Refunds, purchases on another device and "Ask to Buy" approvals arrive here.
    await NativePurchases.addListener('transactionUpdated', () => {
      refresh().catch((err) => console.error('purchases: refresh failed', err));
    });
  } catch (err) {
    console.error('purchases: no update listener', err);
  }
  try {
    await refresh();
  } catch (err) {
    console.error('purchases: could not read purchases', err);
    if (state === 'unknown') set(localStorage.getItem(KEY) === '1' ? 'owned' : 'none');
  }
}

export const purchases: PurchaseHost = {
  supported: true,
  init: () => (initPromise ??= start()),
  ownership: () => state,
  async price() {
    try {
      const { product } = await NativePurchases.getProduct({ productIdentifier });
      return product.priceString;
    } catch (err) {
      console.error('purchases: product not available', err);
      return null;
    }
  },
  async buy() {
    try {
      const t = await NativePurchases.purchaseProduct({ productIdentifier });
      if (t.productIdentifier !== productIdentifier) throw new Error(`unexpected product ${t.productIdentifier}`);
      bought++;
      set('owned');
      return 'bought';
    } catch (err) {
      // The plugin reports these two only through its message text.
      const text = err instanceof Error ? err.message : String(err);
      if (/cancel/i.test(text)) return 'cancelled';
      if (/pending/i.test(text)) return 'pending';
      console.error('purchases: purchase failed', err);
      return 'failed';
    }
  },
  async restore() {
    try {
      await NativePurchases.restorePurchases();
      await refresh();
      return state === 'owned' ? 'restored' : 'nothing';
    } catch (err) {
      console.error('purchases: restore failed', err);
      return 'failed';
    }
  },
  onChange(cb) {
    listeners.push(cb);
  },
};
