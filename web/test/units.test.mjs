/** Metric/US display of amounts: only what is shown changes, never what is stored. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { device, fakeStorage, load } from './helpers.mjs';

const ENTRY = `export { Store } from './state/store'; export * from './lib/format'; export * from './lib/steps';
  export { PRESETS } from './data/presets';`;
const KEY = 'pp.web.v1.units';

test('switching changes the text, survives a reload and leaves the log alone', async () => {
  globalThis.localStorage = fakeStorage();
  const m = await load(ENTRY, 'stable');
  const store = new m.Store(Date.now());
  assert.equal(m.fmtDrinkDetail(500, 5), '0,5 l · 5 %');
  store.addDrink(m.PRESETS[0], Date.now());
  const before = JSON.stringify(store.drinks);
  let redraws = 0;
  store.onInvalidate(() => redraws++);
  store.setUnits('us');
  assert.equal(redraws, 1);
  assert.equal(m.fmtDrinkDetail(500, 5), '16,9 fl oz · 5 %');
  assert.equal(m.fmtDrinkDetail(20, 40), '0,7 fl oz · 40 %');
  assert.equal(m.fmtVol(250), '8,5 fl oz');
  assert.equal(JSON.stringify(store.drinks), before);

  const again = await load(ENTRY, 'stable');
  assert.equal(new again.Store(Date.now()).units, 'us');
  assert.equal(again.fmtVol(330), '11,2 fl oz');
  store.setUnits('metric');
  assert.equal(m.fmtDrinkDetail(20, 40), '2 cl · 40 %');
});

test('an unknown stored value means metric', async () => {
  globalThis.localStorage = fakeStorage({ [KEY]: '"stone"' });
  const m = await load(ENTRY, 'stable');
  assert.equal(new m.Store(Date.now()).units, 'metric');
});

test('US steps land on round ounces, every tap moves, both ends stop', async () => {
  globalThis.localStorage = fakeStorage({ [KEY]: '"us"' });
  const m = await load(ENTRY, 'stable');
  new m.Store(Date.now());
  assert.equal(m.fmtVol(m.stepVolume(500, 1)), '17 fl oz');
  assert.equal(m.fmtVol(m.stepVolume(500, -1)), '16 fl oz');
  assert.equal(m.fmtVol(m.stepVolume(20, 1)), '1 fl oz');
  for (const [start, dir, end] of [[m.VOL_MIN, 1, '67 fl oz'], [m.VOL_MAX, -1, '0,5 fl oz']]) {
    let v = start;
    for (let i = 0; i < 200; i++) {
      const next = m.stepVolume(v, dir);
      if (next === v) break;
      assert.ok((next - v) * dir > 0 && m.fmtVol(next) !== m.fmtVol(v), `${v} -> ${next}`);
      assert.match(m.fmtVol(next), /^\d+(,5)? fl oz$/);
      v = next;
    }
    assert.equal(m.fmtVol(v), end);
  }
  assert.equal(m.stepVolume(m.VOL_MIN, -1), m.VOL_MIN);
  assert.equal(m.stepVolume(m.VOL_MAX, 1), m.VOL_MAX);
});

test('new users on a US device start in US units and keep them; everyone else stays metric', async () => {
  const start = async (language, stored = {}) => {
    device(language);
    globalThis.localStorage = fakeStorage(stored);
    const m = await load(ENTRY, 'stable');
    return new m.Store(Date.now());
  };
  try {
    const us = await start('en-US');
    assert.equal(us.units, 'us');
    us.finishOnboarding();
    assert.equal((await start('en-US', Object.fromEntries(localStorage.map))).units, 'us');
    for (const l of ['en-GB', 'de-DE', 'fr-FR']) assert.equal((await start(l)).units, 'metric', l);
    // German chosen on a US phone, an existing user without a choice, and an explicit choice
    assert.equal((await start('en-US', { 'pp.web.v1.lang': 'de' })).units, 'metric');
    assert.equal((await start('en-US', { 'pp.web.v1.onboarded': '1' })).units, 'metric');
    assert.equal((await start('en-US', { [KEY]: '"metric"' })).units, 'metric');
  } finally {
    device('de-DE');
  }
});

test('weight and height entered in pounds and inches survive a reload unrounded', async () => {
  globalThis.localStorage = fakeStorage();
  const m = await load(ENTRY, 'stable');
  const store = new m.Store(Date.now());
  for (const [weightKg, heightCm] of [[89 * 0.45359237, 56 * 2.54], [352 * 0.45359237, 82 * 2.54]]) {
    store.setProfile({ weightKg, heightCm });
    const { profile } = new m.Store(Date.now());
    assert.deepEqual([profile.weightKg, profile.heightCm], [weightKg, heightCm]);
  }
});
