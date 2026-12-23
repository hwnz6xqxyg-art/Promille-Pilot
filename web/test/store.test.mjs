/** Water, archive, reopen and stash: nothing logged may get lost or end up in the wrong evening. */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { fakeStorage, load } from './helpers.mjs';

const H = 3600 * 1000;
const NOW = Date.UTC(2026, 5, 12, 21, 20);
const BEER = { e: '🍺', name: 'Bier', detail: '0,5 l · 5 %', vol: 500, abv: 5 };
const { Store } = await load("export { Store } from './state/store';", 'stable');
const { currentBac } = await load("export { currentBac } from './engine';", 'stable');

beforeEach(() => {
  globalThis.localStorage = fakeStorage();
});
const seed = (key, value) => localStorage.setItem(`pp.web.v1.${key}`, JSON.stringify(value));
const ids = (list) => list.map((x) => x.id);

test('water survives a reload and never changes the level', () => {
  const s = new Store(NOW);
  s.addDrink(BEER, NOW - H);
  const before = currentBac(s.drinks, s.profile, NOW);
  const w = s.addWater(NOW - H / 2);
  assert.equal(currentBac(s.drinks, s.profile, NOW), before);
  assert.deepEqual(new Store(NOW).waters, [w]);
  s.removeWater(w.id);
  assert.equal(new Store(NOW).waters.length, 0);
  s.restoreWater(w);
  s.restoreWater(w); // a second undo must not duplicate it
  assert.deepEqual(s.waters, [w]);
});

test('closing an evening takes the water along and freezes peak and 0,0 time', () => {
  const s = new Store(NOW);
  s.addDrink(BEER, NOW - 2 * H);
  s.addWater(NOW - H);
  s.closeSession(NOW);
  assert.equal(s.drinks.length + s.waters.length, 0);
  const [e] = new Store(NOW).sessions;
  assert.equal(e.waters.length, 1);
  assert.ok(e.peakBac > 0.2 && e.soberAt > NOW - 2 * H);
  const frozen = { ...e };
  s.setProfile({ weightKg: 50 });
  assert.deepEqual(s.sessions[0], frozen);
});

test('v1 evenings without water load with an empty list; bad entries are dropped', () => {
  const drink = { id: 'd', timestamp: NOW - 48 * H, volumeMl: 500, abvPercent: 5, label: 'Bier', detail: '', e: '🍺' };
  const v1 = { id: 's', startedAt: drink.timestamp, endedAt: drink.timestamp, closedAt: NOW - 30 * H, peakBac: 0.31, drinks: [drink] };
  seed('sessions', [v1, { ...v1, id: 's2', waters: [{ id: 'w', timestamp: 1, volumeMl: 250 }, { id: 'w', timestamp: 'x' }, null] }]);
  const s = new Store(NOW);
  assert.deepEqual(s.sessions[0].waters, []);
  assert.equal(s.sessions[1].waters.length, 1);
});

test('reopen: the live evening (with water) is stashed, survives a reload and comes back', () => {
  const s = new Store(NOW);
  s.addDrink(BEER, NOW - 30 * H);
  s.addWater(NOW - 29 * H);
  s.closeSession(NOW - 20 * H);
  const live = s.addDrink(BEER, NOW - H);
  const liveWater = s.addWater(NOW - H / 2);
  const pastId = s.sessions[0].id;

  s.reopenSession(pastId);
  assert.equal(s.waters.length, 1);
  assert.notEqual(s.waters[0].id, liveWater.id);

  const again = new Store(NOW); // reload in the middle of the edit
  assert.ok(again.editingPast);
  again.addWater(NOW - 28 * H);
  again.finishEditing(NOW);
  assert.deepEqual(ids(again.drinks), [live.id]);
  assert.deepEqual(ids(again.waters), [liveWater.id]);
  assert.equal(again.sessions.length, 1);
  assert.equal(again.sessions[0].id, pastId);
  assert.equal(again.sessions[0].waters.length, 2);
});

test('an edit started in v1 (no stashed water) can still be finished', () => {
  const drink = { id: 'd', timestamp: NOW - 48 * H, volumeMl: 500, abvPercent: 5, label: 'Bier', detail: '', e: '🍺' };
  seed('drinks', [drink]);
  seed('editing', { session: { id: 's', startedAt: 1, endedAt: 2, closedAt: 3, peakBac: 0.3, drinks: [drink] }, stash: [{ ...drink, id: 'live', timestamp: NOW }] });
  const s = new Store(NOW);
  s.finishEditing(NOW);
  assert.deepEqual(ids(s.drinks), ['live']);
  assert.deepEqual(s.waters, []);
  assert.equal(s.sessions[0].id, 's');
});

test('auto-archive after 12 h, but never while the estimate is above 0,0', () => {
  const light = new Store(NOW);
  light.addDrink(BEER, NOW);
  light.addWater(NOW);
  assert.equal(new Store(NOW + 11.9 * H).drinks.length, 1);
  const later = new Store(NOW + 12 * H);
  assert.equal(later.drinks.length + later.waters.length, 0);
  assert.equal(later.sessions[0].waters.length, 1);

  globalThis.localStorage = fakeStorage();
  const heavy = new Store(NOW);
  for (let i = 0; i < 8; i++) heavy.addDrink(BEER, NOW - i * H / 4);
  const next = new Store(NOW + 12 * H);
  assert.equal(next.drinks.length, 8);
  assert.ok(currentBac(next.drinks, next.profile, NOW + 12 * H) > 0.5);
  assert.equal(new Store(NOW + 40 * H).sessions.length, 1);
});

test('water without drinks is dropped after 12 h, not archived', () => {
  new Store(NOW).addWater(NOW);
  assert.equal(new Store(NOW + H).waters.length, 1);
  const s = new Store(NOW + 12 * H);
  assert.equal(s.waters.length + s.sessions.length, 0);
});

test('clearing the log removes drinks, water and the dismissed hint', () => {
  const s = new Store(NOW);
  s.addDrink(BEER, NOW);
  s.addWater(NOW);
  s.dismissNudge();
  s.clearLog();
  const r = new Store(NOW);
  assert.deepEqual([r.drinks.length, r.waters.length, r.nudgeDismissed], [0, 0, false]);
});

test('a dismissed water hint ends with the next logged drink, whatever was deleted before', () => {
  const s = new Store(NOW);
  const first = s.addDrink(BEER, NOW - H);
  s.addDrink(BEER, NOW);
  s.dismissNudge();
  s.removeDrink(first.id);
  assert.equal(s.nudgeDismissed, true);
  s.restoreDrink(first); // undoing the deletion is not a new drink
  assert.equal(new Store(NOW).nudgeDismissed, true);
  s.removeDrink(first.id);
  s.addDrink(BEER, NOW);
  assert.equal(new Store(NOW).nudgeDismissed, false);
});

test('undoing an add brings the dismissal back; adding to a past evening keeps it', () => {
  const s = new Store(NOW);
  s.addDrink(BEER, NOW - 30 * H);
  s.closeSession(NOW - 10 * H);
  s.addDrink(BEER, NOW);
  s.dismissNudge();
  const { recentDrinks, customDrinks, nudgeDismissed } = s;
  const extra = s.addDrink({ ...BEER, name: 'Pils' }, NOW);
  s.undoAdd(extra.id, { recentDrinks, customDrinks, nudgeDismissed });
  assert.equal(s.nudgeDismissed, true);
  assert.equal(s.recentDrinks, recentDrinks);
  s.reopenSession(s.sessions[0].id);
  s.addDrink(BEER, NOW - 29 * H);
  s.finishEditing(NOW);
  assert.equal(s.nudgeDismissed, true);
});

test('set up by v1 without an age confirmation: not ready until confirmed, data kept', () => {
  localStorage.setItem('pp.web.v1.onboarded', '1');
  seed('profile', { weightKg: 61, heightCm: 170, sex: 'female' });
  const s = new Store(NOW);
  s.addDrink(BEER, NOW);
  assert.equal(s.onboarded, true);
  assert.equal(s.ready, false);
  s.finishOnboarding();
  const r = new Store(NOW);
  assert.deepEqual([r.ready, r.profile.weightKg, r.drinks.length], [true, 61, 1]);
});

test('correcting or deleting an own drink reaches the quick-log row', () => {
  const s = new Store(NOW);
  const bowl = { e: '🍹', name: 'Hausbowle', detail: '0,2 l · 10 %', vol: 200, abv: 10 };
  const own = s.addCustomDrink(bowl);
  s.addDrink(BEER, NOW - H);
  s.addDrink(own, NOW);
  s.updateCustomDrink(own.id, { abv: 18, detail: '0,2 l · 18 %' });
  assert.deepEqual(s.recentDrinks.map((d) => [d.name, d.abv]), [['Hausbowle', 18], ['Bier', 5]]);
  assert.deepEqual(new Store(NOW).recentDrinks, s.recentDrinks);
  assert.equal(s.drinks.at(-1).abvPercent, 10); // already logged entries stay as they were
  s.removeCustomDrink(own.id);
  assert.deepEqual(new Store(NOW).recentDrinks.map((d) => d.name), ['Bier']);
});

test('undoing an add after a correction does not bring the old strength back', () => {
  const s = new Store(NOW);
  const own = s.addCustomDrink({ e: '🍹', name: 'Hausbowle', detail: '', vol: 200, abv: 10 });
  s.addDrink(own, NOW - H);
  const { recentDrinks, customDrinks, nudgeDismissed } = s;
  const again = s.addDrink(own, NOW);
  s.updateCustomDrink(own.id, { abv: 18 });
  s.undoAdd(again.id, { recentDrinks, customDrinks, nudgeDismissed });
  assert.deepEqual(s.recentDrinks.map((d) => d.abv), [18]);
  assert.equal(s.drinks.length, 1);
});

test('an own drink identical to a preset does not take the preset out of the row', () => {
  const s = new Store(NOW);
  const own = s.addCustomDrink(BEER);
  s.addDrink(own, NOW);
  s.removeCustomDrink(own.id);
  assert.deepEqual(s.recentDrinks.map((d) => d.name), ['Bier']);
});

test('a deleted own drink does not come back from the log after a reload', () => {
  const s = new Store(NOW);
  const own = s.addCustomDrink({ e: '🍹', name: 'Hausbowle', detail: '', vol: 200, abv: 10 });
  s.addDrink(own, NOW);
  s.removeCustomDrink(own.id);
  assert.deepEqual(new Store(NOW).recentDrinks, []);
  localStorage.removeItem('pp.web.v1.recentDrinks'); // no list yet (old v1 data): seeded from the log
  assert.deepEqual(new Store(NOW).recentDrinks.map((d) => d.name), ['Hausbowle']);
});
