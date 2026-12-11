// The check-data guard for kept part ids (scripts/part-ids-guard.mjs): every current part id, plus retired ones, is in
// data/part-ids.json, and an id that leaves the catalog needs a stand-in in RETIRED_IDS (src/data/index.ts), because
// saved builds, share links, community builds and price alerts still carry it. The ids here are made up;
// `npm run check-data` runs the same guard over the real catalog, list and RETIRED_IDS.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { partIdProblems, withNewIds } from './part-ids-guard.mjs';

const CATALOG = ['a-grip', 'b-light', 'c-slide'];
const LIST = ['a-grip', 'b-light', 'c-slide'];

test('a list that matches the catalog passes', () => {
  assert.deepEqual(partIdProblems(CATALOG, LIST, {}), []);
  // An id listed on several platforms appears more than once in the catalog; that is one id.
  assert.deepEqual(partIdProblems([...CATALOG, 'b-light'], LIST, {}), []);
});

test('a listed id the catalog dropped fails, saying to add a RETIRED_IDS stand-in or restore it', () => {
  assert.deepEqual(partIdProblems(['a-grip', 'c-slide'], LIST, {}), [
    "Part id 'b-light' is in data/part-ids.json but no longer in the catalog (src/data). Saved builds, share links and price alerts may still carry it: add a RETIRED_IDS entry for it in src/data/index.ts pointing to its replacement, or restore the part, or ask the owner. Keep it in data/part-ids.json either way, so the id is never reused for a different part.",
  ]);
});

test('a dropped id with a RETIRED_IDS stand-in passes, and stays in the list', () => {
  assert.deepEqual(partIdProblems(['a-grip', 'c-slide'], LIST, { 'b-light': 'a-grip' }), []);
});

test('a catalog id missing from the list fails, saying to add it', () => {
  assert.deepEqual(partIdProblems([...CATALOG, 'd-optic'], LIST, {}), [
    "Part id 'd-optic' is in the catalog (src/data) but not in data/part-ids.json: add 'd-optic' to data/part-ids.json (npm run part-ids adds every new id in order and never removes one).",
  ]);
});

test('a RETIRED_IDS key missing from the list fails too', () => {
  assert.deepEqual(partIdProblems(['a-grip', 'c-slide'], ['a-grip', 'c-slide'], { 'b-light': 'a-grip' }), [
    "Part id 'b-light' is a RETIRED_IDS key (src/data/index.ts) but not in data/part-ids.json: add 'b-light' to data/part-ids.json (npm run part-ids adds every new id in order and never removes one).",
  ]);
});

test('a duplicate or out-of-order id in the list fails', () => {
  assert.deepEqual(partIdProblems(CATALOG, ['a-grip', 'b-light', 'b-light', 'c-slide'], {}), [
    "data/part-ids.json lists 'b-light' more than once: keep one line for it.",
  ]);
  assert.deepEqual(partIdProblems(CATALOG, ['a-grip', 'c-slide', 'b-light'], {}), [
    "data/part-ids.json is not sorted: 'b-light' should come before 'c-slide' (npm run part-ids rewrites it in order).",
  ]);
});

test('a list that is not an array of strings fails', () => {
  for (const bad of [undefined, null, {}, 'a-grip', [1], ['a-grip', null]]) {
    const out = partIdProblems(CATALOG, bad, {});
    assert.ok(out.length >= 1, JSON.stringify(bad));
    assert.match(out[0], /^data\/part-ids\.json must be a JSON array of part id strings/);
  }
});

test('a RETIRED_IDS key that is still a catalog id fails, and so does a stand-in that is not a part', () => {
  assert.deepEqual(partIdProblems(CATALOG, LIST, { 'b-light': 'a-grip' }), [
    "RETIRED_IDS key 'b-light' (src/data/index.ts) is still a catalog part id: a retired id must not be reused. Give the part a new id, or remove the RETIRED_IDS entry if the part came back.",
  ]);
  assert.deepEqual(partIdProblems(['a-grip', 'c-slide'], LIST, { 'b-light': 'z-gone' }), [
    "RETIRED_IDS entry 'b-light' (src/data/index.ts) points to 'z-gone', which is not a catalog part id: point it to the part that replaced it.",
  ]);
});

test('withNewIds adds new catalog ids and RETIRED_IDS keys in order and never removes an id', () => {
  assert.deepEqual(withNewIds(['a-grip', 'z-old'], ['c-slide', 'a-grip', 'c-slide'], { 'b-light': 'a-grip' }), ['a-grip', 'b-light', 'c-slide', 'z-old']);
  // Duplicates and order in the old list are tidied; every id it had is kept.
  assert.deepEqual(withNewIds(['c-slide', 'a-grip', 'a-grip'], [], {}), ['a-grip', 'c-slide']);
  assert.throws(() => withNewIds({}, CATALOG, {}), /data\/part-ids\.json must be a JSON array of part id strings/);
});

test('check-data runs the guard on the real catalog, list and RETIRED_IDS, and the nightly job never names the list', () => {
  const check = readFileSync('scripts/check-presets.ts', 'utf8');
  assert.ok(check.includes("import PART_IDS from '../data/part-ids.json';"));
  assert.ok(check.includes("import { PLATFORMS, RETIRED_IDS, canonicalPlatform } from '../src/data/index';"));
  assert.match(check, /const problems = partIdProblems\(PLATFORMS\.flatMap\(\(p\) => p\.parts\.map\(\(part\) => part\.id\)\), PART_IDS, RETIRED_IDS\);\r?\n  for \(const problem of problems\) \{ console\.log\(problem\); bad\+\+; \}/);
  // The real list is a JSON array of strings (its contents are checked by check-data, not here, so a stale list can't
  // stop the nightly job's first npm test).
  const real = JSON.parse(readFileSync('data/part-ids.json', 'utf8'));
  assert.ok(Array.isArray(real) && real.length > 0 && real.every((id) => typeof id === 'string'));
  // The scripts the nightly job runs don't name the file.
  for (const script of ['scripts/update-prices.mjs', 'scripts/retailer-list.mjs', 'scripts/estimates.mjs', 'scripts/price-history.mjs'])
    assert.ok(!readFileSync(script, 'utf8').includes('part-ids'), script);
  assert.ok(!readFileSync('.github/workflows/deploy.yml', 'utf8').includes('part-ids'));
  // The README lists the command.
  assert.match(readFileSync('README.md', 'utf8'), /npm run part-ids +# /);
});
