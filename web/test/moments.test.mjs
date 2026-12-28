/** Which logged entry the logbook curve names for a moment. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './helpers.mjs';

const E = [{ t: 0 }, { t: 100 }, { t: 100 }, { t: 200 }];

test('snaps to a near entry, else names the last one before', async () => {
  const { momentAt } = await load("export * from './lib/moments';", 'stable');
  assert.deepEqual(momentAt(E, 195, 10), { t: 200, index: 3 });
  assert.deepEqual(momentAt(E, 104, 10), { t: 100, index: 1 });
  assert.deepEqual(momentAt(E, 150, 10), { t: 150, index: 2 });
  assert.deepEqual(momentAt(E, 900, 10), { t: 900, index: 3 });
  assert.deepEqual(momentAt([{ t: 0 }], 5, 10), { t: 0, index: 0 });
});

test('stepping visits every entry once, also those logged at the same time', async () => {
  const { momentAt, stepEntry } = await load("export * from './lib/moments';", 'stable');
  const walk = (dir, at) => {
    const seen = [];
    for (let i = stepEntry(E, at, dir); i !== null; i = stepEntry(E, at, dir)) {
      seen.push(i);
      at = { t: E[i].t, index: i };
    }
    return seen;
  };
  assert.deepEqual(walk(1, null), [0, 1, 2, 3]);
  assert.deepEqual(walk(-1, null), []);
  assert.deepEqual(walk(-1, momentAt(E, 900, 10)), [3, 2, 1, 0]);
  assert.deepEqual(walk(1, momentAt(E, 150, 10)), [3]);
});
