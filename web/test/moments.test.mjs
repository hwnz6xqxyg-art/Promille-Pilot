/** The magnetic time control of the logbook. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './helpers.mjs';

const { groupStops, magnet, stepStop } = await load("export * from './lib/moments';", 'stable');
const S = [{ t: 0 }, { t: 100 }, { t: 108 }, { t: 300 }];

test('entries logged together become one stop, none is lost', () => {
  const stops = groupStops([{ t: 0 }, { t: 1 }, { t: 5 }, { t: 6 }, { t: 7 }], 2);
  assert.deepEqual(stops.map((s) => [s.t, s.items.length]), [[0, 2], [5, 3]]);
  // A long chain must not swallow the evening: the gap counts from the first entry.
  assert.equal(groupStops([{ t: 0 }, { t: 2 }, { t: 4 }], 2).length, 2);
});

test('sticks near a stop, is free elsewhere and names the last stop passed', () => {
  assert.deepEqual(magnet(S, 9, 20), { t: 0, index: 0 });
  assert.deepEqual(magnet(S, 50, 20), { t: 50, index: 0 });
  assert.deepEqual(magnet(S, 295, 20), { t: 300, index: 3 });
  assert.deepEqual(magnet(S, 270, 20), { t: 270, index: 2 });
  assert.deepEqual(magnet(S, 900, 20), { t: 900, index: 3 });
});

test('turning steadily never jumps or runs backwards and stops at every entry', () => {
  let last = magnet(S, 0, 20).t;
  const hit = new Set();
  for (let t = 0; t <= 400; t += 0.25) {
    const m = magnet(S, t, 20);
    assert.ok(m.t >= last && m.t - last <= 0.5 + 1e-9, `${t}: ${last} -> ${m.t}`);
    assert.ok(S[m.index].t <= m.t, `${t}: stop ${m.index} is still ahead`);
    if (m.t === S[m.index].t) hit.add(m.index);
    last = m.t;
  }
  assert.deepEqual([...hit], [0, 1, 2, 3]);
});

test('arrow keys go from stop to stop', () => {
  assert.equal(stepStop(S, { t: 0, index: 0 }, 1), 1);
  assert.equal(stepStop(S, { t: 0, index: 0 }, -1), null);
  assert.equal(stepStop(S, { t: 250, index: 2 }, -1), 2);
  assert.equal(stepStop(S, { t: 300, index: 3 }, 1), null);
});
