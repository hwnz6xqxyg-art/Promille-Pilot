/** The co-pilot's mood, the water hint, and the limits of what he may say. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './helpers.mjs';

const M = 60000;
const NOW = Date.UTC(2026, 5, 12, 21, 20);
const profile = {
  weightKg: 80, heightCm: 180, sex: 'male', distributionMode: 'seidl',
  eliminationRate: 0.1, targetLimitPromille: 0.5, isNovice: false,
};
const beer = (minAgo, extra = {}) => ({ id: `b${minAgo}`, timestamp: NOW - minAgo * M, volumeMl: 500, abvPercent: 5, ...extra });
const at = (minAgo) => ({ timestamp: NOW - minAgo * M });

const m = await load("export * from './mood'; export * from './data/copy';", 'stable');
const mood = (drinks, p = {}) => m.assess(drinks, { ...profile, ...p }, NOW).mood;

test('moods follow level, direction and personal limit', () => {
  assert.equal(mood([]), 'ready');
  assert.equal(mood([beer(5)]), 'climbing');
  assert.equal(mood([beer(60)]), 'cruising');
  assert.equal(mood([beer(120), beer(90), beer(60)]), 'grounded');
  assert.equal(mood([beer(600)]), 'landed');
});

test('grounded already when the curve will still cross the limit', () => {
  const s = m.assess([beer(1, { volumeMl: 1000 }), beer(0, { id: 'x' })], profile, NOW);
  assert.ok(s.bac < 0.5);
  assert.equal(s.over, false);
  assert.equal(s.mood, 'grounded');
  assert.ok(s.peakAhead.bac > 0.5 && s.peakAhead.t > NOW);
});

test('limit 0,0 (chosen or novice): grounded until back at zero, from the first sip', () => {
  for (const p of [{ targetLimitPromille: 0 }, { isNovice: true }]) {
    assert.equal(mood([beer(0)], p), 'grounded');
    assert.equal(mood([beer(60)], p), 'grounded');
    assert.equal(mood([beer(600)], p), 'landed');
  }
});

test('water hint: after two drinks without water, gone after water or a dismissal', () => {
  const two = [at(60), at(30)];
  assert.equal(m.waterNudgeDue([at(60)], [], false), false);
  assert.equal(m.waterNudgeDue(two, [], false), true);
  assert.equal(m.waterNudgeDue(two, [at(45)], false), false);
  assert.equal(m.waterNudgeDue(two, [at(90)], false), true);
  assert.equal(m.waterNudgeDue(two, [], true), false);
});

test('no line ever suggests driving is fine, in any mood', () => {
  const nights = [[], [beer(5)], [beer(60)], [beer(120), beer(90), beer(60)], [beer(1), beer(0)], Array.from({ length: 9 }, (_, i) => beer(i * 15)), [beer(600)]];
  for (const drinks of nights) {
    for (const p of [{}, { isNovice: true }]) {
      const s = m.assess(drinks, { ...profile, ...p }, NOW);
      for (let seed = 0; seed < 6; seed++) {
        const said = `${m.statusWord(s)} ${m.statusDetail(s)} ${m.bubbleLine(s, seed)}`;
        assert.doesNotMatch(said, /fahrtüchtig|kannst .*fahren|darfst|nüchtern(?!es)|sicher|undefined|NaN/i, said);
      }
    }
  }
});

test('from 1,5 ‰ on the emergency number is always shown', () => {
  const s = m.assess(Array.from({ length: 9 }, (_, i) => beer(i * 15)), { ...profile, isNovice: true }, NOW);
  assert.ok(s.bac >= 1.5);
  assert.match(m.bubbleLine(s, 0), /112/);
});
