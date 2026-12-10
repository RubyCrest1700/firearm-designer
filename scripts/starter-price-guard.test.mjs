// The check-data guard that every part of every starter build has a price written in src/data, or is on the pinned
// list of parts priced by a live price alone. Nothing it fails on may come from data/prices.json, which the nightly
// job rewrites before `npm test` runs again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LIVE_ONLY_STARTERS, catalogPriced, starterPriceProblems } from './starter-price-guard.mjs';

const STORES = ['BRN', 'GS', 'PA', 'OP'];
/** Made-up data in the shape of each source: GS and BRN are shown, PA is paused, OP is links only, NOPE is no store. */
const data = (more = {}) => ({
  retailers: STORES,
  paused: ['PA'],
  inline: {},
  listPrices: { from: [], factory: [], parts: {} },
  allowed: [],
  prices: { updatedAt: 'x', offers: {} },
  sources: { parts: {}, linksOnly: { OP: { since: '2026-11-18', reason: 'r' } } },
  ...more,
});
const NAME = 'ar15/AR-15/budget';
const build = (...parts) => [{ name: NAME, parts: parts.map((p) => (typeof p === 'string' ? { id: p } : p)) }];
const missing = (id, name = NAME) => `${name}: ${id} has no price written in src/data (an estimate, or a list or factory price, at a store the site shows) and isn't on the live-only list`;
const CLEAN = { problems: [], liveOnly: [], noLiveTonight: [] };

test('the live-only list is exactly the ten starter parts priced by a live price alone (2026-12-10)', () => {
  assert.deepEqual([...LIVE_ONLY_STARTERS], ['a9-stock-b5', 'a9-trig-angstadt', 'ar-stock-b5', 'g-mag-pmag12', 'g-plate-rmr', 'gl-mag-20', 'gl-mag-20ets', 'mp-mag-15', 'p-sight-si', 'p365-sight-nf']);
  assert.ok(Object.isFrozen(LIVE_ONLY_STARTERS));
});

test('a part with an estimate or a list price at a store the site shows passes, whatever the price files say', () => {
  const d = data({ inline: { a: [['BRN', 10]], b: [['PA', 5], ['GS', 20, false]] }, listPrices: { parts: { c: { basis: 'factory', retailer: 'GS', price: 20, asOf: '2026-10-09' } } } });
  for (const prices of [undefined, null, {}, { offers: null }, { offers: { a: {} } }, { offers: { a: { PA: { price: 9 } } } }])
    assert.deepEqual(starterPriceProblems(build('a', 'b', 'c'), { ...d, prices }), CLEAN, JSON.stringify(prices));
  for (const id of ['a', 'b', 'c']) assert.equal(catalogPriced({ id }, d), true, id);
});

test('a part with no estimate or list price at a shown store fails, live price or not, unless it is on the list', () => {
  const live = { prices: { offers: { a: { GS: { price: 10, inStock: true } } } }, sources: { parts: { a: { GS: 'https://example.com/a' } } } };
  const cases = [
    [{}, 'no data at all'],
    [{ inline: { a: [] } }, 'no estimates'],
    [{ inline: { a: [['PA', 144.99]] } }, 'an estimate at a paused store only'],
    [{ inline: { a: [['NOPE', 10]] } }, 'an estimate at an unknown store only'],
    [{ inline: { a: [['BRN', 0], ['GS', -1], ['GS', Number.NaN], ['BRN', '10']] } }, 'estimates that are no price'],
    [{ listPrices: { parts: { a: { basis: 'list', retailer: 'PA', price: 20, asOf: '2026-10-09' } } } }, 'a list price at a paused store'],
    [{ listPrices: { parts: { a: { basis: 'list', retailer: 'GS', price: 0, asOf: '2026-10-09' } } } }, 'a list price of nothing'],
    [{ inline: { b: [['BRN', 10]] } }, "another part's estimate"],
    [live, 'a live price, linked, at a shown store: still not enough off the list'],
  ];
  for (const [more, why] of cases) {
    const d = data(more);
    assert.deepEqual(starterPriceProblems(build('a'), d).problems, [missing('a')], why);
    assert.equal(catalogPriced({ id: 'a' }, d), false, why);
  }
  // Another part on the list doesn't cover this one.
  assert.deepEqual(starterPriceProblems(build('a', 'b'), data({ ...live, allowed: ['b'] })).problems, [missing('a')]);
});

test('a part on the list passes with or without a live price tonight, and the note says which', () => {
  const linked = { parts: { a: { GS: 'https://example.com/a', OP: 'https://example.com/a2', PA: 'https://example.com/a3' } }, linksOnly: { OP: { since: '2026-11-18', reason: 'r' } } };
  const d = data({ allowed: ['a'], sources: linked, prices: { offers: { a: { GS: { price: 11, inStock: false } } } } });
  assert.deepEqual(starterPriceProblems(build('a'), d), { problems: [], liveOnly: ['a'], noLiveTonight: [] });
  // Every live row gone (the nightly job dropped them): nothing fails, and the note names it.
  for (const prices of [{ offers: {} }, { offers: { a: {} } }, undefined, {}])
    assert.deepEqual(starterPriceProblems(build('a'), { ...d, prices }), { problems: [], liveOnly: [], noLiveTonight: ['a'] }, JSON.stringify(prices));
  // A live row counts for the note only with a tracked link, at a store that is known, not paused and not links only.
  const rows = [
    [{ OP: { price: 11 } }, 'links-only store'],
    [{ PA: { price: 11 } }, 'paused store'],
    [{ BRN: { price: 11 } }, 'no link at that store'],
    [{ NOPE: { price: 11 } }, 'unknown store'],
    [{ GS: { price: 0 } }, 'no price'],
  ];
  for (const [offers, why] of rows)
    assert.deepEqual(starterPriceProblems(build('a'), { ...d, prices: { offers: { a: offers } } }), { problems: [], liveOnly: [], noLiveTonight: ['a'] }, why);
});

test('the list stays exact: an entry in no starter build, or with a price in src/data now, fails', () => {
  const d = data({ allowed: ['a', 'gone'], inline: { a: [['BRN', 10]] } });
  assert.deepEqual(starterPriceProblems(build('a'), d).problems, [
    'live-only list: a has a price written in src/data now, so take it off LIVE_ONLY_STARTERS',
    'live-only list: gone is in no starter build, so take it off LIVE_ONLY_STARTERS',
  ]);
});

test('a copy (sameAs) reads list prices and live rows under its main copy, and its estimates under its own id', () => {
  const copy = { id: 'c', sameAs: 'main' };
  assert.deepEqual(starterPriceProblems(build(copy), data({ listPrices: { parts: { main: { basis: 'list', retailer: 'GS', price: 20, asOf: '2026-10-09' } } } })), CLEAN);
  assert.deepEqual(starterPriceProblems(build(copy), data({ inline: { c: [['BRN', 10]] } })), CLEAN);
  assert.deepEqual(starterPriceProblems(build(copy), data({ inline: { main: [['BRN', 10]] } })).problems, [missing('c')]);
  assert.deepEqual(starterPriceProblems(build(copy), data({ listPrices: { parts: { c: { basis: 'list', retailer: 'GS', price: 20, asOf: '2026-10-09' } } } })).problems, [missing('c')]);
  const live = (key) => data({ allowed: ['c'], sources: { parts: { [key]: { GS: 'https://example.com/m' } } }, prices: { offers: { [key]: { GS: { price: 11 } } } } });
  assert.deepEqual(starterPriceProblems(build(copy), live('main')).liveOnly, ['c']);
  assert.deepEqual(starterPriceProblems(build(copy), live('c')).noLiveTonight, ['c']);
});

test('every unpriced part of every build is named, in build order; the notes list each part once, in id order', () => {
  const builds = [
    { name: NAME, parts: [{ id: 'a' }, { id: 'b' }, { id: 'z' }, { id: 'c' }] },
    { name: 'glock9/Glock 19/value', parts: [{ id: 'c' }, { id: 'd' }, { id: 'z' }, { id: 'y' }] },
  ];
  const d = data({ allowed: ['z', 'y'], inline: { b: [['BRN', 10]], d: [['GS', 10]] }, sources: { parts: { z: { GS: 'u' } } }, prices: { offers: { z: { GS: { price: 3 } } } } });
  assert.deepEqual(starterPriceProblems(builds, d), { problems: [missing('a'), missing('c'), missing('c', 'glock9/Glock 19/value')], liveOnly: ['z'], noLiveTonight: ['y'] });
  assert.deepEqual(starterPriceProblems([], data()), CLEAN);
});

test('check-data fails on every problem the guard reports, and passes it the pinned list', () => {
  // check-presets.ts runs as a whole script (it exits), so its wiring is pinned as written.
  const src = readFileSync(new URL('./check-presets.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(src, /import \{ LIVE_ONLY_STARTERS, starterPriceProblems \} from '\.\/starter-price-guard\.mjs';/);
  const call = src.indexOf('starterPriceProblems(builds, {');
  assert.ok(call > 0);
  const block = src.slice(call, src.indexOf('\n}\n', call));
  assert.match(block, /allowed: LIVE_ONLY_STARTERS/);
  assert.match(block, /paused: PAUSED/);
  assert.match(block, /inline: INLINE_OFFERS/);
  assert.match(block, /\n  for \(const problem of problems\) \{ console\.log\(problem\); bad\+\+; \}\n/);
  // Every tier of every builder and model.
  assert.match(src.slice(src.lastIndexOf('const builds', call), call), /\[\{ name: p\.name, presets: p\.presets \}, \.\.\.\(p\.models \?\? \[\]\)\][\s\S]*\['budget', 'value', 'premium'\]/);
  // And the script exits non-zero when anything failed.
  assert.match(src, /process\.exit\(bad \? 1 : 0\);\s*$/);
});
