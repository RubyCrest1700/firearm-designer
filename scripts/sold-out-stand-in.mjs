// Bud's Gun Shop (BUDS) lists a sold-out item at a stand-in price of $6,543.21, with OutOfStock beside it in its JSON-LD.
// The misread check (implausiblePrice in scripts/extract-price.mjs) still rejects that price everywhere. Only for Bud's,
// only on that exact figure and only with an explicit out-of-stock signal, the price job keeps the last real price it
// read there, marked out of stock, with that read's own checkedAt (owner decision, 2026-12-09). So the row still drops
// 7 days after the last real price, as any kept row does, and nothing here counts as a fresh read: no read date, hold or
// first-read check moves. With no previous row, nothing is kept and no price is made up. Pure, since update-prices.mjs
// runs on import.

/** Each store's sold-out stand-in price. The misread check names the same figures (tested together). */
export const SOLD_OUT_STAND_INS = Object.freeze({ BUDS: 6543.21 });

/** An explicit sold-out signal: schema.org's OutOfStock or SoldOut. PreOrder, BackOrder, Discontinued and the like are not. */
const SOLD_OUT = /\b(?:OutOfStock|SoldOut)\b/i;

/** Whether a stored row was read less than `keepDays` ago: the price job's own 7-day keep, which this shares. */
export function recentOffer(old, now, keepDays) {
  return Boolean(old) && now - new Date(old.checkedAt) < keepDays * 864e5;
}

/**
 * The row to keep for a read that gave a store's sold-out stand-in and said out of stock, with its log text, or null when
 * the usual rules apply (another store or price, no out-of-stock signal, no previous row, or one too old to keep).
 * `found`: extractPrice's result. `old`: this pair's row in the previous data/prices.json.
 */
export function keepSoldOut({ store, found, old, now, keepDays }) {
  if (!Object.hasOwn(SOLD_OUT_STAND_INS, store ?? '') || found?.price !== SOLD_OUT_STAND_INS[store]) return null;
  if (found.inStock !== false || !SOLD_OUT.test(String(found.availability ?? ''))) return null;
  if (!recentOffer(old, now, keepDays)) return null;
  return {
    entry: { ...old, inStock: false },
    line: `sold out (stand-in price), kept $${old.price} from ${String(old.checkedAt).slice(0, 10)} as out of stock`,
  };
}
