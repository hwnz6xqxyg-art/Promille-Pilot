/** German and English: which one is used, that nothing is left untranslated, and that stored data stays as it is. */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { device, fakeStorage, load, web } from './helpers.mjs';

const KEY = 'pp.web.v1.lang';
const ENTRY = `export * from './lib/lang'; export * from './lib/format'; export * from './data/catalog'; export * from './data/presets';
  export * from './data/drinknames'; export * from './data/copy'; export * from './data/info'; export { Store } from './state/store';`;
const on = (languages, stored) => {
  device(...languages);
  globalThis.localStorage = fakeStorage(stored ? { [KEY]: stored } : {});
  return load(ENTRY, 'stable');
};
afterEach(() => device('de-DE'));

test('follows the device, German for German, English for everyone else; a choice wins', async () => {
  assert.equal((await on(['de-AT'])).LANG, 'de');
  assert.equal((await on(['en-US', 'de-DE'])).LANG, 'en');
  assert.equal((await on(['fr-FR'])).LANG, 'en');
  assert.equal((await on(['de-DE'], 'en')).LANG, 'en');
  assert.equal((await on(['en-US'], 'de')).LANG, 'de');
  assert.equal((await on(['de-DE'], 'klingon')).LANG, 'de');
  const m = await on(['de-DE']);
  assert.ok(m.saveLang('en'));
  assert.equal((await load(ENTRY, 'stable')).LANG, 'en');
});

test('numbers, amounts and clock follow language and region', async () => {
  const t = new Date(2026, 6, 12, 23, 41).getTime();
  const de = await on(['de-DE']);
  assert.deepEqual([de.fmtP(0.52), de.fmtDrinkDetail(500, 5.4), de.fmtClock(t), de.fmtClockLong(t)], ['0,52', '0,5 l · 5,4 %', '23:41', '23:41 Uhr']);
  const us = await on(['en-US']);
  assert.deepEqual([us.fmtP(0.52), us.fmtDrinkDetail(500, 5.4), us.fmtClock(t)], ['0.52', '0.5 l · 5.4%', '11:41\u00a0PM']);
  const gb = await on(['en-GB']);
  assert.equal(gb.fmtClock(t), '23:41');
  assert.equal(gb.fmtClock(new Date(2026, 6, 12, 2, 5).getTime()), '02:05');
  assert.equal((await on(['de-DE'], 'en')).fmtClock(t), '23:41');
});

test('English drink names: complete, unique, short enough and each one is found', async () => {
  const m = await on(['en-US']);
  const all = [...m.PRESETS, ...m.CATALOG];
  const german = new Map();
  for (const d of all) {
    const name = m.drinkName(d.name);
    assert.ok(name.length <= 24, name);
    assert.ok((german.get(name) ?? d.name) === d.name, `${name} stands for two drinks`);
    german.set(name, d.name);
    assert.equal(m.searchDrinks(name, all)[0].name, d.name, name);
    assert.equal(m.searchDrinks(d.name, all)[0].name, d.name, `German name ${d.name}`);
  }
  for (const [q, want] of [['beer', 'Bier'], ['red wine', 'Rotwein'], ['mulled wine', 'Glühwein'], ['vodka', 'Wodka'], ['lager', 'Helles'], ['jagerbomb', 'Kräuterlikör Energy'], ['shandy', 'Radler']]) {
    assert.equal(m.searchDrinks(q, all)[0]?.name, want, q);
  }
});

test('a drink logged in English is stored exactly as in German', async () => {
  const seen = [];
  for (const l of ['de-DE', 'en-US']) {
    const m = await on([l]);
    const { label, volumeMl, abvPercent, e } = new m.Store(Date.now()).addDrink(m.PRESETS[0], Date.now());
    seen.push({ label, volumeMl, abvPercent, e });
  }
  assert.deepEqual(seen[0], seen[1]);
  assert.equal(seen[0].label, 'Bier');
});

test('co-pilot and info texts have no German left, and the info pages match in structure', async () => {
  const de = await on(['de-DE']);
  const en = await on(['en-US']);
  const status = (mood, extra) => ({ mood, bac: 0.8, limit: 0.5, over: true, ...extra });
  const say = (m) => [
    ...['ready', 'climbing', 'cruising', 'landed'].flatMap((mood) => [0, 1, 2].map((i) => m.bubbleLine(status(mood), i))),
    ...[{}, { bac: 2 }, { limit: 0 }, { over: false }].map((x) => m.bubbleLine(status('grounded', x), 0)),
    ...['ready', 'climbing', 'cruising', 'grounded', 'landed'].flatMap((mood) => [m.statusWord(status(mood)), m.statusDetail(status(mood))]),
    m.nudgeLine(3),
    ...m.CATEGORIES.map((c) => c.label),
  ];
  const shape = (m) => m.INFO.map((s) => s.blocks.map((b) => Object.keys(b).join()));
  assert.deepEqual(shape(en), shape(de));
  const [g, e] = [say(de), say(en)];
  g.forEach((text, i) => text !== 'Cocktails' && assert.notEqual(e[i], text));
  for (const text of [...e, ...JSON.stringify(en.INFO).split('","')]) {
    assert.doesNotMatch(text.replace(/Bußgeldkatalog/, ''), /[äöüß]|\b(und|der|die|das|nicht|oder|mit|dein|ist)\b/i, text);
  }
  assert.match(en.bubbleLine(status('grounded', { bac: 2 }), 0), /112.*911/);
});

test('every text in index.html has its English version', () => {
  const html = readFileSync(join(web, 'src/index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '').split('<body>')[1];
  const SAME = /^(Promille-Pilot|Beta)$/;
  const VOID = /^(input|br|img|path|circle|line|stop)$/;
  const missing = [];
  const stack = [];
  for (const [, close, tag, attrs, text] of html.matchAll(/<(?:(\/)([a-z0-9]+)|([a-z0-9]+)((?:\s+[a-z0-9-]+(?:="[^"]*")?)*)\s*\/?)>|([^<]+)/gi)
    .map((m) => [m[0], m[1], m[2] ?? m[3], m[4] ?? '', m[5]])) {
    if (text !== undefined) {
      const t = text.trim();
      if (/[a-zäöüß]{2,}/i.test(t.replace(/&\w+;|\bmin\b/g, '')) && !SAME.test(t) && !stack.some((s) => s.translated)) missing.push(t);
    } else if (close) {
      while (stack.length && stack.pop().tag !== tag);
    } else {
      for (const [attr, en] of [['aria-label', 'data-en-label'], ['placeholder', 'data-en-placeholder']]) {
        if (new RegExp(`\\s${attr}="`).test(attrs) && !attrs.includes(`${en}="`)) missing.push(`<${tag}${attrs}>`);
      }
      if (!VOID.test(tag) && !/\/$/.test(attrs)) stack.push({ tag, translated: attrs.includes('data-en="') });
    }
  }
  assert.deepEqual(missing, []);
});
