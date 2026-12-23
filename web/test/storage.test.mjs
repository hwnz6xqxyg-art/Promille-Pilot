/** Stable, beta and native share code; the beta must never touch the live app's keys. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fakeStorage, load, web } from './helpers.mjs';

const PERSISTENCE = "export * from './state/persistence';";

async function writeEverything(channel) {
  const p = await load(PERSISTENCE, channel);
  p.saveProfile(p.defaultProfile());
  p.saveDrinks([]);
  p.saveWaters([]);
  p.saveNudgeDismissed(true);
  p.saveCustomDrinks([]);
  p.saveRecentDrinks([]);
  p.saveSessions([]);
  p.saveEditing({ session: {}, stash: [], stashWaters: [] });
  p.saveOnboarded();
  p.saveAgeConfirmed();
  return [...globalThis.localStorage.map.keys()];
}

for (const [channel, prefix] of [['stable', 'pp.web.v1.'], ['native', 'pp.web.v1.'], ['beta', 'pp.beta.v2.']]) {
  test(`${channel}: every stored key starts with ${prefix}`, async () => {
    globalThis.localStorage = fakeStorage();
    const keys = await writeEverything(channel);
    assert.equal(keys.length, 10);
    for (const k of keys) assert.ok(k.startsWith(prefix), k);
  });
}

test('beta does not read the live data; stable keeps reading v1 data', async () => {
  globalThis.localStorage = fakeStorage({ 'pp.web.v1.onboarded': '1' });
  assert.equal((await load(PERSISTENCE, 'beta')).loadOnboarded(), false);
  assert.equal((await load(PERSISTENCE, 'stable')).loadOnboarded(), true);
});

test('no hard-coded storage keys outside channel.ts', () => {
  const src = join(web, 'src');
  for (const file of readdirSync(src, { recursive: true })) {
    if (!file.endsWith('.ts') || file === join('platform', 'channel.ts')) continue;
    assert.doesNotMatch(readFileSync(join(src, file), 'utf8'), /['"`]pp\.(web|beta)\./, file);
  }
});
