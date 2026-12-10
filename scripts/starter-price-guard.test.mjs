// The check-data guard that every part of every starter build has a price the site can show.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { starterPriceProblems } from './starter-price-guard.mjs';

const STORES = ['BRN', 'GS', 'PA'];
/** Made-up data in the shape of each source: GS and BRN are shown, PA is paused, NOPE is no store at all. */
const data = (more = {}) => ({
  retailers: STORES,
  paused: ['PA'],
  inline: {},
  listPrices: { from: [], factory: [], parts: {} },
  prices: { updatedAt: 'x', offers: {} },
  ...more,
});
const build = (...parts) => [{ name: 'ar15/AR-15/budget', parts: parts.map((p) => (typeof p === 'string' ? { id: p } : p)) }];
const missing = (id, name = 'ar15/AR-15/budget') => `${name}: ${id} has no price (no estimate, list price or live price at a store the site shows)`;

test('a part with an estimate at a store the site shows is priced, whatever the nightly price files say', () => {
  const d = data({ inline: { a: [['BRN', 10]], b: [['PA', 5], ['GS', 20, false]] } });
  assert.deepEqual(starterPriceProblems(build('a', 'b'), d), { problems: [], liveOnly: [] });
  // The price files missing, empty or odd change nothing for a part with an estimate.
  for (const prices of [undefined, null, {}, { offers: null }, { offers: { a: {} } }, { offers: { a: { PA: { price: 9 } } } }])
    assert.deepEqual(starterPriceProblems(build('a', 'b'), data({ ...d, prices })), { problems: [], liveOnly: [] }, JSON.stringify(prices));
  assert.deepEqual(starterPriceProblems(build('a'), { inline: d.inline, retailers: STORES, paused: ['PA'] }), { problems: [], liveOnly: [] });
});

test('a part with no estimate, list price or live price at a shown store fails, naming the build and the part', () => {
  const cases = [
    [{}, 'no data at all'],
    [{ inline: { a: [] } }, 'no estimates'],
    [{ inline: { a: [['PA', 144.99]] } }, 'an estimate at a paused store only'],
    [{ inline: { a: [['NOPE', 10]] } }, 'an estimate at an unknown store only'],
    [{ inline: { a: [['BRN', 0], ['GS', -1], ['GS', Number.NaN], ['BRN', '10']] } }, 'estimates that are no price'],
    [{ listPrices: { parts: { a: { basis: 'list', retailer: 'PA', price: 20, asOf: '2026-10-09' } } } }, 'a list price at a paused store'],
    [{ listPrices: { parts: { a: { basis: 'list', retailer: 'GS', price: 0, asOf: '2026-10-09' } } } }, 'a list price of nothing'],
    [{ prices: { offers: { a: { PA: { price: 10, inStock: true } } } } }, 'a live price at a paused store'],
    [{ prices: { offers: { a: { NOPE: { price: 10, inStock: true } } } } }, 'a live price at an unknown store'],
    [{ prices: { offers: { b: { BRN: { price: 10, inStock: true } } } } }, "another part's live price"],
    [{ inline: { b: [['BRN', 10]] } }, "another part's estimate"],
  ];
  for (const [more, why] of cases)
    assert.deepEqual(starterPriceProblems(build('a'), data(more)), { problems: [missing('a')], liveOnly: [] }, why);
});

test('a list price or a live price at a shown store also counts; parts priced by a live price alone are listed', () => {
  const list = data({ listPrices: { parts: { a: { basis: 'factory', retailer: 'GS', price: 20, asOf: '2026-10-09' } } } });
  assert.deepEqual(starterPriceProblems(build('a'), list), { problems: [], liveOnly: [] });
  const live = data({ inline: { a: [['PA', 9]] }, prices: { offers: { a: { PA: { price: 9 }, GS: { price: 11, inStock: false } } } } });
  assert.deepEqual(starterPriceProblems(build('a'), live), { problems: [], liveOnly: ['a'] });
  // Listed once however many builds hold it, in id order.
  const two = [...build('z', 'a'), { name: 'ar15/AR-15/value', parts: [{ id: 'a' }] }];
  const both = data({ prices: { offers: { a: { GS: { price: 11 } }, z: { BRN: { price: 3 } } } } });
  assert.deepEqual(starterPriceProblems(two, both), { problems: [], liveOnly: ['a', 'z'] });
});

test('a copy (sameAs) reads list and live prices under its main copy, and its estimates under its own id', () => {
  const copy = { id: 'c', sameAs: 'main' };
  assert.deepEqual(starterPriceProblems(build(copy), data({ prices: { offers: { main: { GS: { price: 11 } } } } })), { problems: [], liveOnly: ['c'] });
  assert.deepEqual(starterPriceProblems(build(copy), data({ listPrices: { parts: { main: { basis: 'list', retailer: 'GS', price: 20, asOf: '2026-10-09' } } } })), { problems: [], liveOnly: [] });
  assert.deepEqual(starterPriceProblems(build(copy), data({ inline: { c: [['BRN', 10]] } })), { problems: [], liveOnly: [] });
  // Its main copy's estimates aren't its own, and its own id's price rows are never read.
  assert.deepEqual(starterPriceProblems(build(copy), data({ inline: { main: [['BRN', 10]] } })).problems, [missing('c')]);
  assert.deepEqual(starterPriceProblems(build(copy), data({ prices: { offers: { c: { GS: { price: 11 } } } } })).problems, [missing('c')]);
});

test('every unpriced part of every build is named, in build order', () => {
  const builds = [
    { name: 'ar15/AR-15/budget', parts: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] },
    { name: 'glock9/Glock 19/value', parts: [{ id: 'c' }, { id: 'd' }] },
  ];
  const d = data({ inline: { b: [['BRN', 10]], d: [['GS', 10]] } });
  assert.deepEqual(starterPriceProblems(builds, d).problems, [missing('a'), missing('c'), missing('c', 'glock9/Glock 19/value')]);
  assert.deepEqual(starterPriceProblems([], d), { problems: [], liveOnly: [] });
});
