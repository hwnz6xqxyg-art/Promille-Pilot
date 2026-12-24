/** "Remove ads" against a fake StoreKit plugin; a real purchase needs a device. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { platformPlugin } from '../scripts/platform-plugin.mjs';
import { bundle, fakeStorage, web } from './helpers.mjs';

const ID = JSON.parse(readFileSync(join(web, 'ads.config.json'), 'utf8')).iosRemoveAdsProductId;
const KEY = 'pp.web.v1.adsRemoved';
const fakePlugin = {
  name: 'fake-purchases',
  setup(build) {
    build.onResolve({ filter: /^@capgo\/native-purchases$/ }, () => ({ path: 'iap', namespace: 'fake' }));
    build.onLoad({ filter: /.*/, namespace: 'fake' }, () => ({
      contents: 'export const NativePurchases = globalThis.fakeStore;',
    }));
  },
};

async function store(plugin = {}, saved = {}) {
  const events = {};
  const owned = [];
  globalThis.localStorage = fakeStorage(saved);
  const storage = globalThis.localStorage;
  globalThis.fakeStore = {
    addListener: async (name, cb) => void (events[name] = cb),
    getPurchases: async () => ({ purchases: [...owned] }),
    getProduct: async () => ({ product: { priceString: '2,99 €' } }),
    purchaseProduct: async () => ({ productIdentifier: ID }),
    restorePurchases: async () => {},
    ...plugin,
  };
  const code = await bundle("export { purchases } from './platform/purchases';", 'native', {
    plugins: [fakePlugin, platformPlugin('native', join(web, 'src'))],
  });
  const { purchases } = await import('data:text/javascript,' + encodeURIComponent(`${code}\n//${Math.random()}`));
  return { purchases, events, owned, storage };
}
const settle = () => new Promise((r) => setImmediate(r));
const fail = (message) => async () => {
  throw new Error(message);
};

test('unknown until Apple answers, then none or owned', async () => {
  const s = await store();
  assert.equal(s.purchases.ownership(), 'unknown');
  await s.purchases.init();
  assert.equal(s.purchases.ownership(), 'none');
  const b = await store();
  b.owned.push({ productIdentifier: 'something.else' }, { productIdentifier: ID });
  await b.purchases.init();
  assert.equal(b.purchases.ownership(), 'owned');
  assert.equal(b.storage.getItem(KEY), '1');
});

test('Apple wins over the saved copy; the copy only helps when Apple cannot answer', async (t) => {
  t.mock.method(console, 'error', () => {});
  const refunded = await store({}, { [KEY]: '1' });
  await refunded.purchases.init();
  assert.equal(refunded.purchases.ownership(), 'none');
  assert.equal(refunded.storage.getItem(KEY), null);
  const broken = await store({ getPurchases: fail('store down') }, { [KEY]: '1' });
  await broken.purchases.init();
  assert.equal(broken.purchases.ownership(), 'owned');
  const fresh = await store({ getPurchases: fail('store down') });
  await fresh.purchases.init();
  assert.equal(fresh.purchases.ownership(), 'none');
});

test('buying takes effect at once, even with an older answer still on its way', async () => {
  let answer;
  const s = await store({ getPurchases: () => new Promise((r) => (answer = r)) });
  let changes = 0;
  s.purchases.onChange(() => changes++);
  const init = s.purchases.init();
  await settle();
  assert.equal(await s.purchases.buy(), 'bought');
  answer({ purchases: [] });
  await init;
  assert.equal(s.purchases.ownership(), 'owned');
  assert.equal(changes, 1);
});

test('cancelled, pending and failed purchases grant nothing', async (t) => {
  t.mock.method(console, 'error', () => {});
  for (const [message, expected] of [
    ['User cancelled', 'cancelled'],
    ['Transaction pending', 'pending'],
    ['Cannot find product', 'failed'],
  ]) {
    const s = await store({ purchaseProduct: fail(message) });
    await s.purchases.init();
    assert.equal(await s.purchases.buy(), expected);
    assert.equal(s.purchases.ownership(), 'none');
  }
});

test('later approval and refund arrive through the update event', async () => {
  const s = await store();
  await s.purchases.init();
  s.owned.push({ productIdentifier: ID });
  s.events.transactionUpdated();
  await settle();
  assert.equal(s.purchases.ownership(), 'owned');
  s.owned.length = 0;
  s.events.transactionUpdated();
  await settle();
  assert.equal(s.purchases.ownership(), 'none');
});

test('restore: found, nothing to restore, store error; price missing', async (t) => {
  t.mock.method(console, 'error', () => {});
  const s = await store();
  await s.purchases.init();
  assert.equal(await s.purchases.restore(), 'nothing');
  s.owned.push({ productIdentifier: ID });
  assert.equal(await s.purchases.restore(), 'restored');
  const broken = await store({ restorePurchases: fail('offline'), getProduct: fail('offline') });
  await broken.purchases.init();
  assert.equal(await broken.purchases.restore(), 'failed');
  assert.equal(await broken.purchases.price(), null);
});
