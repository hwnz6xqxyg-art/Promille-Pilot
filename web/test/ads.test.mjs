/** Where ads may appear, and that ad SDK code only exists in the native build. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { platformPlugin } from '../scripts/platform-plugin.mjs';
import { bundle, load, web } from './helpers.mjs';

test('ads only on Verlauf and Rückblick, after onboarding, with nothing open, unless bought away', async () => {
  const { adsAllowed } = await load("export * from './ads-policy';", 'stable');
  for (const tab of ['jetzt', 'verlauf', 'rueckblick']) {
    for (const overlayOpen of [false, true]) {
      for (const onboarded of [false, true]) {
        for (const adsOwed of [false, true]) {
          const c = { tab, overlayOpen, onboarded, adsOwed };
          const expected = tab !== 'jetzt' && !overlayOpen && onboarded && adsOwed;
          assert.equal(adsAllowed(c), expected, JSON.stringify(c));
        }
      }
    }
  }
});

const PLATFORM = "export { ads } from './platform/ads'; export * as haptics from './platform/haptics'; export { purchases } from './platform/purchases';";

test('web bundles contain no ad SDK or Capacitor code; native does', async () => {
  for (const channel of ['stable', 'beta']) {
    assert.doesNotMatch(await bundle(PLATFORM, channel), /admob|googlesyndication|doubleclick|capacitor|NativePurchases/i, channel);
  }
  const native = await bundle(PLATFORM, 'native');
  assert.match(native, /AdMob/);
  assert.match(native, /Haptics/);
  assert.match(native, /NativePurchases/);
});

/**
 * The native module against a fake plugin: it cannot run on a device here, but
 * the order of plugin calls is what keeps a banner off the wrong screen.
 */
const fakePlugin = {
  name: 'fake-admob',
  setup(build) {
    build.onResolve({ filter: /^@capacitor-community\/admob$/ }, () => ({ path: 'admob', namespace: 'fake' }));
    build.onLoad({ filter: /.*/, namespace: 'fake' }, () => ({
      contents: `export const AdMob = globalThis.fakeAdMob;
        export const AdmobConsentStatus = { REQUIRED: 'REQUIRED' };
        export const BannerAdPluginEvents = { SizeChanged: 'size', Loaded: 'loaded', FailedToLoad: 'failed' };
        export const BannerAdPosition = {}, BannerAdSize = {}, MaxAdContentRating = {};`,
    }));
  },
};

async function nativeAds({ canRequestAds = true } = {}) {
  const calls = [];
  const events = {};
  const consent = { status: 'OBTAINED', canRequestAds, privacyOptionsRequirementStatus: 'REQUIRED' };
  const reply = { requestConsentInfo: consent, getBannerSize: { width: 390, height: 50 } };
  globalThis.fakeAdMob = new Proxy(
    {},
    {
      get: (_, name) => async (...args) => {
        if (name === 'addListener') return void (events[args[0]] = args[1]);
        calls.push(name);
        return reply[name];
      },
    },
  );
  globalThis.document = { documentElement: {} };
  globalThis.getComputedStyle = () => ({ getPropertyValue: () => '56px' });
  const code = await bundle("export { ads } from './platform/ads';", 'native', {
    plugins: [fakePlugin, platformPlugin('native', join(web, 'src'))],
  });
  const { ads } = await import('data:text/javascript,' + encodeURIComponent(`${code}\n//${Math.random()}`));
  let height = null;
  ads.onHeight((px) => (height = px));
  const bannerCalls = () => calls.filter((c) => /Banner$/.test(c) && c !== 'getBannerSize');
  const load = async () => {
    events.loaded();
    await new Promise((r) => setImmediate(r));
  };
  return { ads, calls, events, bannerCalls, load, height: () => height };
}

test('native: no banner without consent', async () => {
  const a = await nativeAds({ canRequestAds: false });
  await a.ads.setVisible(true);
  assert.deepEqual(a.calls, ['requestConsentInfo']);
});

test('native: consent before SDK start before banner; hide and resume', async () => {
  const a = await nativeAds();
  await a.ads.setVisible(true);
  assert.deepEqual(a.calls, ['requestConsentInfo', 'initialize', 'showBanner']);
  await a.load();
  assert.equal(a.height(), 62);
  assert.equal(a.ads.privacyOptionsAvailable(), true);
  await a.ads.setVisible(false);
  assert.equal(a.height(), 0);
  await a.ads.setVisible(true);
  assert.equal(a.height(), 62);
  assert.deepEqual(a.bannerCalls(), ['showBanner', 'hideBanner', 'resumeBanner']);
});

test('native: a banner still loading is removed, and quick switching ends hidden', async () => {
  const a = await nativeAds();
  await a.ads.setVisible(true);
  await a.ads.setVisible(false);
  assert.deepEqual(a.bannerCalls(), ['showBanner', 'removeBanner']);
  await a.load(); // a late event must not reserve space for a removed banner
  assert.equal(a.height(), 0);
  a.ads.setVisible(true);
  a.ads.setVisible(false);
  a.ads.setVisible(true);
  await a.ads.setVisible(false);
  assert.equal(a.height(), 0);
  assert.equal(a.bannerCalls().filter((c) => c === 'showBanner').length, 1);
});

test('native: a failed load detaches the banner and is not retried by repeated calls', async (t) => {
  t.mock.method(console, 'error', () => {});
  const a = await nativeAds();
  await a.ads.setVisible(true);
  a.events.failed({ message: 'no fill' });
  await a.ads.setVisible(true);
  assert.deepEqual(a.bannerCalls(), ['showBanner', 'removeBanner']);
  assert.equal(a.height(), 0);
});

test('native: stop takes even a hidden banner down for good', async () => {
  const a = await nativeAds();
  await a.ads.setVisible(true);
  await a.load();
  await a.ads.setVisible(false);
  await a.ads.stop();
  await a.ads.stop();
  assert.deepEqual(a.bannerCalls(), ['showBanner', 'hideBanner', 'removeBanner']);
  assert.equal(a.height(), 0);
});
