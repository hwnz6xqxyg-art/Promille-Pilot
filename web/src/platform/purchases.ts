/** Web: no purchases. The native build swaps this module for purchases.native.ts. */
import type { PurchaseHost } from './purchase-host';

export const purchases: PurchaseHost = {
  supported: false,
  async init() {},
  ownership: () => 'none',
  price: async () => null,
  buy: async () => 'failed',
  restore: async () => 'nothing',
  onChange() {},
};
