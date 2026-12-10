// Every part of every starter build must have a price the site can show, so no starter card, platform page or home
// page tile says "1 part has no price" and no "from $X" leaves a part out. check-data runs this and fails, naming the
// build and the part.
//
// It reads what parts() (src/data/helpers.ts) reads, and counts a price where parts() would show one: an estimate
// written in src/data, a list or factory price (data/list-prices.json) or a live price (data/prices.json), each at a
// store in RETAILERS that isn't paused. An estimate counts whatever the price files say, since a live price only ever
// replaces it, so a nightly price run can't fail a part that has one. A part priced by a live price alone could lose
// it on a night; those are returned in `liveOnly` for check-data to note.

const isPlainObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isPrice = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;

/**
 * `builds`: [{ name, parts: [{ id, sameAs? }] }]. `data.retailers`: the ids in RETAILERS. `data.paused`: the paused
 * stores. `data.inline`: each part's estimate offers as written, by its own id (INLINE_OFFERS). `data.listPrices` and
 * `data.prices`: data/list-prices.json and data/prices.json, read under the part's main copy's id (productKey).
 * Returns the problems as plain sentences (none means every starter part is priced) and the ids of starter parts
 * priced by a live price alone, sorted.
 */
export function starterPriceProblems(builds, data) {
  const known = new Set(data?.retailers ?? []);
  const paused = new Set(data?.paused ?? []);
  const shown = (retailer) => known.has(retailer) && !paused.has(retailer);
  const listed = isPlainObject(data?.listPrices?.parts) ? data.listPrices.parts : {};
  const live = isPlainObject(data?.prices?.offers) ? data.prices.offers : {};
  const problems = [];
  const liveOnly = new Set();
  for (const build of builds ?? [])
    for (const part of build?.parts ?? []) {
      const key = part.sameAs ?? part.id;
      const inline = Array.isArray(data?.inline?.[part.id]) ? data.inline[part.id] : [];
      const estimate = inline.some((o) => Array.isArray(o) && shown(o[0]) && isPrice(o[1]));
      const list = Object.hasOwn(listed, key) && isPlainObject(listed[key]) && shown(listed[key].retailer) && isPrice(listed[key].price);
      const rows = Object.hasOwn(live, key) && isPlainObject(live[key]) ? Object.entries(live[key]) : [];
      const livePrice = rows.some(([retailer, o]) => shown(retailer) && isPlainObject(o) && isPrice(o.price));
      if (!estimate && !list && !livePrice) problems.push(`${build.name}: ${part.id} has no price (no estimate, list price or live price at a store the site shows)`);
      else if (!estimate && !list) liveOnly.add(part.id);
    }
  return { problems, liveOnly: [...liveOnly].sort() };
}
