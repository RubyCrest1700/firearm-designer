// Every part of every starter build must have a price, so no starter card, platform page or home page tile says
// "1 part has no price" and no "from $X" leaves a part out. check-data runs this and fails, naming the build and part.
//
// What it fails on comes from src/data alone: a part needs an estimate written in src/data or a list or factory price
// (data/list-prices.json), at a store in RETAILERS that isn't paused, or must be on LIVE_ONLY_STARTERS below. It never
// fails on data/prices.json, which the nightly job rewrites before the next `npm test` and check-data: a failure there
// would stop every later price run. Live prices feed only the notes check-data prints.

/**
 * Starter parts priced by a live price alone, allowed on purpose (2026-12-10). Their only estimates are at paused
 * stores, so on a night without a live price their starter build shows "1 part has no price". A new starter part with
 * no price in src/data fails until it gets an estimate or is added here on purpose; an entry that is in no starter
 * build, or that has a price in src/data now, fails too, so the list stays exact.
 */
export const LIVE_ONLY_STARTERS = Object.freeze(['a9-stock-b5', 'a9-trig-angstadt', 'ar-stock-b5', 'g-mag-pmag12', 'g-plate-rmr', 'gl-mag-20', 'gl-mag-20ets', 'mp-mag-15', 'p-sight-si', 'p365-sight-nf']);

const isPlainObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isPrice = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
const own = (o, k) => (isPlainObject(o) && Object.hasOwn(o, k) ? o[k] : undefined);

/** A store the site shows: in RETAILERS and not paused. */
const shownStores = (data) => {
  const known = new Set(data?.retailers ?? []);
  const paused = new Set(data?.paused ?? []);
  return (retailer) => known.has(retailer) && !paused.has(retailer);
};

/**
 * Whether a part has a price written in src/data (an estimate, by its own id) or in data/list-prices.json (under its
 * main copy's id), at a store the site shows. parts() (src/data/helpers.ts) shows a price for every such part,
 * whatever data/prices.json says.
 */
export function catalogPriced(part, data, shown = shownStores(data)) {
  const inline = Array.isArray(data?.inline?.[part.id]) ? data.inline[part.id] : [];
  if (inline.some((o) => Array.isArray(o) && shown(o[0]) && isPrice(o[1]))) return true;
  const listed = own(data?.listPrices?.parts, part.sameAs ?? part.id);
  return isPlainObject(listed) && shown(listed.retailer) && isPrice(listed.price);
}

/**
 * `builds`: [{ name, parts: [{ id, sameAs? }] }]. `data`: what catalogPriced reads, `allowed` (LIVE_ONLY_STARTERS),
 * and for the notes only `prices` (data/prices.json) and `sources` (data/sources.json). Returns the problems as plain
 * sentences (none means every starter part is priced or allowed), and, of the allowed parts in a starter build, those
 * with a live price tonight (`liveOnly`) and those without one (`noLiveTonight`), each sorted. A live row counts only
 * with a tracked link at that store, and only at a store that is shown and not links only.
 */
export function starterPriceProblems(builds, data) {
  const shown = shownStores(data);
  const allowed = [...(data?.allowed ?? [])];
  const isAllowed = new Set(allowed);
  const linksOnly = isPlainObject(data?.sources?.linksOnly) ? data.sources.linksOnly : {};
  const liveRow = (key) => Object.entries(isPlainObject(own(data?.prices?.offers, key)) ? own(data.prices.offers, key) : {})
    .some(([retailer, o]) => shown(retailer) && !Object.hasOwn(linksOnly, retailer) && typeof own(own(data?.sources?.parts, key), retailer) === 'string' && isPlainObject(o) && isPrice(o.price));
  const problems = [];
  const starters = new Map();
  for (const build of builds ?? [])
    for (const part of build?.parts ?? []) {
      starters.set(part.id, part);
      if (!catalogPriced(part, data, shown) && !isAllowed.has(part.id))
        problems.push(`${build.name}: ${part.id} has no price written in src/data (an estimate, or a list or factory price, at a store the site shows) and isn't on the live-only list`);
    }
  const liveOnly = [];
  const noLiveTonight = [];
  for (const id of allowed) {
    const part = starters.get(id);
    if (!part) problems.push(`live-only list: ${id} is in no starter build, so take it off LIVE_ONLY_STARTERS`);
    else if (catalogPriced(part, data, shown)) problems.push(`live-only list: ${id} has a price written in src/data now, so take it off LIVE_ONLY_STARTERS`);
    else (liveRow(part.sameAs ?? part.id) ? liveOnly : noLiveTonight).push(id);
  }
  return { problems, liveOnly: liveOnly.sort(), noLiveTonight: noLiveTonight.sort() };
}
