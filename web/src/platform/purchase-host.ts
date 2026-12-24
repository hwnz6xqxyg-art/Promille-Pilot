/** Shared contract of the two purchase implementations (purchases.ts = web, purchases.native.ts = iOS). */

/** 'unknown' until the store has answered; no ad may show in that state. */
export type Ownership = 'unknown' | 'none' | 'owned';
export type BuyResult = 'bought' | 'cancelled' | 'pending' | 'failed';
export type RestoreResult = 'restored' | 'nothing' | 'failed';

export interface PurchaseHost {
  /** False on the web: there is nothing to buy, so nothing is offered. */
  readonly supported: boolean;
  /** Finds out whether "remove ads" was bought. Never rejects. */
  init(): Promise<void>;
  ownership(): Ownership;
  /** Localised price from the App Store, null while the product cannot be bought. */
  price(): Promise<string | null>;
  buy(): Promise<BuyResult>;
  restore(): Promise<RestoreResult>;
  /** Called on every change, also for refunds and purchases approved later. */
  onChange(cb: () => void): void;
}
