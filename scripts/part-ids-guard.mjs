// Kept part ids. Saved builds, share links, community builds and price alerts store part ids, so an id that leaves the
// catalog breaks them quietly unless RETIRED_IDS (src/data/index.ts) names the part that stands in for it.
// data/part-ids.json lists every current part id, plus retired ones, sorted, one entry each. check-data runs this guard and
// fails, saying what to do, when:
// - a listed id is no longer in the catalog and is not a RETIRED_IDS key;
// - a catalog id or a RETIRED_IDS key is not listed (so every new id gets recorded);
// - the list is not a sorted array of unique strings;
// - a RETIRED_IDS key is still a catalog id, or its stand-in is not one.
// An id is never removed from the list, retired ones included, so it can't be reused for a different part.
// It reads only the catalog's ids, the list and RETIRED_IDS: never prices, holds or the network, so a nightly price
// run can't trip it. `npm run part-ids` adds new ids with withNewIds.
// Limit: the check is catalog-wide, but the site reads a part id within one platform. An id shared by several platforms
// (an add-on such as a light) that is dropped from one of them still passes while another platform keeps it, so builds
// on the platform that dropped it lose that part with no failure here.

const FILE = 'data/part-ids.json';
const NOT_A_LIST = `${FILE} must be a JSON array of part id strings, sorted, one entry per id.`;
const isList = (v) => Array.isArray(v) && v.every((id) => typeof id === 'string');
const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const sorted = (ids) => [...ids].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
const addIt = (id) => `add '${id}' to ${FILE} (npm run part-ids adds every new id in order and never removes one).`;

/**
 * Problems as plain sentences; an empty list means the list is sound and every id is accounted for.
 * `catalogIds`: every catalog part id (an id may repeat when a part is on several platforms). `list`: data/part-ids.json
 * as parsed. `retired`: RETIRED_IDS (old id to the id that stands in for it).
 */
export function partIdProblems(catalogIds, list, retired) {
  if (!isList(list)) return [NOT_A_LIST];
  const out = [];
  const live = new Set(catalogIds);
  const old = retired && typeof retired === 'object' ? retired : {};
  const listed = new Set();
  for (let i = 0; i < list.length; i++) {
    const id = list[i];
    if (listed.has(id)) { out.push(`${FILE} lists '${id}' more than once: keep one line for it.`); continue; }
    listed.add(id);
    if (i > 0 && list[i - 1] > id) out.push(`${FILE} is not sorted: '${id}' should come before '${list[i - 1]}' (npm run part-ids rewrites it in order).`);
  }
  for (const id of listed) {
    if (!live.has(id) && !own(old, id)) {
      out.push(`Part id '${id}' is in ${FILE} but no longer in the catalog (src/data). Saved builds, share links and price alerts may still carry it: add a RETIRED_IDS entry for it in src/data/index.ts pointing to its replacement, or restore the part, or ask the owner. Keep it in ${FILE} either way, so the id is never reused for a different part.`);
    }
  }
  for (const id of sorted(live)) if (!listed.has(id)) out.push(`Part id '${id}' is in the catalog (src/data) but not in ${FILE}: ${addIt(id)}`);
  for (const [id, now] of Object.entries(old)) {
    if (live.has(id)) out.push(`RETIRED_IDS key '${id}' (src/data/index.ts) is still a catalog part id: a retired id must not be reused. Give the part a new id, or remove the RETIRED_IDS entry if the part came back.`);
    else if (!listed.has(id)) out.push(`Part id '${id}' is a RETIRED_IDS key (src/data/index.ts) but not in ${FILE}: ${addIt(id)}`);
    if (!live.has(now)) out.push(`RETIRED_IDS entry '${id}' (src/data/index.ts) points to '${now}', which is not a catalog part id: point it to the part that replaced it.`);
  }
  return out;
}

/** The list with every catalog id and RETIRED_IDS key added, sorted, each once. Never drops an id the list had. */
export function withNewIds(list, catalogIds, retired) {
  if (!isList(list)) throw new Error(NOT_A_LIST);
  return sorted(new Set([...list, ...catalogIds, ...Object.keys(retired ?? {})]));
}
