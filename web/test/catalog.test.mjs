import test from 'node:test';
import assert from 'node:assert/strict';
import { load } from './helpers.mjs';

const { CATALOG, CATEGORIES, PRESETS, search, normalize, ABV_MIN, ABV_MAX, VOL_MIN, VOL_MAX, stepAbv } = await load(`
  export * from './data/catalog'; export * from './data/presets';
  export * from './lib/search'; export * from './lib/steps';
`);
const top = (q) => search(q, [...PRESETS, ...CATALOG])[0]?.name;
const get = (name) => CATALOG.find((d) => d.name === name);

test('every catalogue drink is complete, in range and unique', () => {
  const keys = new Set();
  for (const d of CATALOG) {
    assert.ok(d.e && d.name && d.detail, d.name);
    assert.ok(d.name.length <= 24, `${d.name} is too long for the own-drink form`);
    assert.ok(d.vol >= VOL_MIN && d.vol <= VOL_MAX && d.vol % 10 === 0, `${d.name} ${d.vol}`);
    assert.ok(d.abv >= ABV_MIN && d.abv <= ABV_MAX, `${d.name} ${d.abv}`);
    const key = `${d.name}|${d.vol}`;
    assert.ok(!keys.has(key), `duplicate ${key}`);
    keys.add(key);
  }
  for (const c of CATEGORIES) assert.ok(CATALOG.some((d) => d.cat === c.id && d.main), c.id);
});

test('mixed drinks carry the alcohol of their recipe', () => {
  const ml = (d) => (d.vol * d.abv) / 100;
  // 50 ml vodka at 40 % + 30 ml coffee liqueur at 20 % = 26 ml alcohol
  assert.equal(get('Espresso Martini').vol, 120);
  assert.equal(get('Espresso Martini').abv, 21.7);
  assert.ok(Math.abs(ml(get('Gin Tonic')) - 20) < 0.3);
  assert.ok(Math.abs(ml(get('Negroni')) - 24.9) < 0.3);
  assert.ok(Math.abs(ml(get('Aperol Spritz')) - 17.4) < 0.3);
  // IBA: 120 ml rum plus falernum, the strongest drink in the list
  assert.ok(Math.abs(ml(get('Zombie')) - 49.65) < 0.3);
  for (const d of CATALOG.filter((x) => x.cat === 'cocktail' || x.cat === 'longdrink')) {
    assert.ok(ml(d) >= 7 && ml(d) <= 50, `${d.name}: ${ml(d)} ml alcohol`);
  }
});

test('every drink is found by its own name', () => {
  for (const d of CATALOG) assert.equal(top(d.name), d.name);
});

test('search forgives typos, umlauts, spacing and half words', () => {
  for (const [q, name] of [
    ['espresso', 'Espresso Martini'], ['espreso martni', 'Espresso Martini'], ['Expresso Martini', 'Espresso Martini'],
    ['espressomartini', 'Espresso Martini'], ['moijto', 'Mojito'], ['caipi', 'Caipirinha'], ['jager', 'Jägermeister'],
    ['Gluhwein', 'Glühwein'], ['gluehwein', 'Glühwein'], ['pina colada', 'Piña Colada'], ['aperol', 'Aperol Spritz'],
    ['vodka', 'Wodka'], ['longisland', 'Long Island Iced Tea'], ['tonic', 'Gin Tonic'], ['raki', 'Raki'], ['bier', 'Bier'],
  ]) assert.equal(top(q), name, q);
});

test('nonsense and empty input find nothing', () => {
  for (const q of ['', '   ', 'xqzv', '%%%', 'omas geheimtrank']) assert.equal(top(q), undefined, q);
  assert.equal(normalize('  Crème de Cassis! '), 'creme de cassis');
});

test('strong absinthe can be entered, up to 80 % and no further', () => {
  assert.equal(get('Absinth').abv, 66);
  assert.equal(stepAbv(66, 1), 66.5);
  assert.equal(stepAbv(79.5, 1), 80);
  assert.equal(stepAbv(80, 1), 80);
});
