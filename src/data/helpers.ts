import type { Issue, Offer, OfferTuple, Part, Tier } from '../types';
import prices from '../../data/prices.json';
import sources from '../../data/sources.json';
import weights from '../../data/weights.json';
import listPrices from '../../data/list-prices.json';
import { knownRetailer } from './retailers';

type PartInput = Omit<Part, 'offers'> & { offers: OfferTuple[] };

/**
 * The id a part's per-product data is filed under: store links, live and list prices and price history. A copy
 * (Part.sameAs) uses its main copy's id, and every other part its own. Saved builds, share links and the price index
 * the share service reads go by the part's own id.
 */
export const productKey = (part: Pick<Part, 'id' | 'sameAs'>) => part.sameAs ?? part.id;

/** Live prices written by scripts/update-prices.mjs, keyed by part id, then retailer id. */
const LIVE = (prices as unknown as { offers: Record<string, Record<string, Offer>> }).offers;
/** Known product page URLs, so "View" links go to the product even before a live price exists. */
const URLS = (sources as unknown as { parts: Record<string, Record<string, string>> }).parts;
/**
 * Retailers paused in data/sources.json ("paused"), while we review their terms on automated price collection.
 * Their prices, live or sample, are left out of every part here, so no page shows them or counts them in a best
 * price or total. The price scripts skip the same list (scripts/sources.mjs). Delete an entry there to resume.
 */
const PAUSED_SINCE: Record<string, string> = Object.fromEntries(
  Object.entries((sources as unknown as { paused?: Record<string, { since: string }> }).paused ?? {}).map(([id, e]) => [id, e.since]),
);
export const PAUSED = new Set(Object.keys(PAUSED_SINCE));
/**
 * Catalog offers, as written in src/data, that name a store missing from RETAILERS (src/data/retailers.ts). parts()
 * notes each one here as it drops it, and `npm run check-data` fails while this list has anything in it.
 */
export const UNKNOWN_RETAILER_OFFERS: { part: string; retailer: string }[] = [];
/**
 * Each part's estimate offers as written in src/data, by part id, before parts() drops or replaces any. check-data
 * compares a copy's with its main copy's (scripts/same-product-guard.mjs).
 */
export const INLINE_OFFERS: Record<string, OfferTuple[]> = {};
/** An offer the site can show: its store is in RETAILERS and isn't paused. */
const shown = (retailer: string) => knownRetailer(retailer) && !PAUSED.has(retailer);
/**
 * When each live price the site can show was read: every row of data/prices.json at a store parts() keeps (in
 * RETAILERS and not paused), one entry per row. A row with no date gives ''.
 */
export const liveCheckedAts = (): string[] =>
  Object.values(LIVE).flatMap((byRetailer) => Object.entries(byRetailer).filter(([retailer]) => shown(retailer)).map(([, o]) => o.checkedAt ?? ''));
/**
 * Parts no tracked store sells or prices: holsters whose live price is the base page's ("From"), Glock factory parts
 * with only an estimate ("Factory Part"), and hand-checked list prices, each shown with its label and the day it was checked.
 */
const LISTED = listPrices as unknown as {
  from: string[];
  factory: string[];
  parts: Record<string, { basis: 'list' | 'factory'; retailer: string; price: number; url?: string; asOf: string }>;
};
const FROM = new Set(LISTED.from);
const FACTORY = new Set(LISTED.factory);
/** Part weights in ounces: the maker's or a retailer's listed figure where found, otherwise a typical-figure estimate. */
const WEIGHTS = (weights as unknown as { parts: Record<string, { oz: number; basis: 'published' | 'estimate'; src: string | null }> }).parts;

/**
 * Builds parts from inline sample offers, then overlays any live prices from data/prices.json.
 * A live price replaces the sample price for the same retailer; new retailers are added. Once a part has any live
 * price, its remaining sample prices are dropped, so a made-up figure never undercuts a real one. A part with no live
 * price but a hand-checked list price (data/list-prices.json) shows that instead of its samples. Paused retailers'
 * offers are dropped first, so a part sold only there has no offers and shows no price; so are offers from a store
 * that isn't in RETAILERS, which check-data refuses, so that one never reaches a page. A part any paused retailer
 * priced (a sample, live or list price, or a tracked link) gets `pausedThrough`, so its older price history is ignored.
 * A copy (Part.sameAs) reads its links and its live and list prices under its main copy's id (productKey); its sample
 * offers are its own. Its weight is its own entry in data/weights.json when it has one (check-data wants that equal to
 * its main copy's), and otherwise its main copy's.
 */
export function parts(slot: string, list: Omit<PartInput, 'slot'>[]): Part[] {
  return list.map((p) => {
    for (const [retailer] of p.offers) if (!knownRetailer(retailer)) UNKNOWN_RETAILER_OFFERS.push({ part: p.id, retailer });
    INLINE_OFFERS[p.id] = p.offers;
    const key = productKey(p);
    const byRetailer = new Map<string, Offer>(
      p.offers.filter(([retailer]) => shown(retailer)).map(([retailer, price, inStock]) => [retailer, { retailer, price, inStock: inStock ?? true, url: URLS[key]?.[retailer] }]),
    );
    const live = Object.entries(LIVE[key] ?? {}).filter(([retailer]) => shown(retailer));
    const listed = LISTED.parts[key] && shown(LISTED.parts[key].retailer) ? LISTED.parts[key] : undefined;
    if (live.length || listed) byRetailer.clear();
    for (const [retailer, offer] of live) byRetailer.set(retailer, { ...offer, retailer, ...(FROM.has(key) ? { basis: 'from' as const } : {}) });
    if (!live.length && listed) byRetailer.set(listed.retailer, { retailer: listed.retailer, price: listed.price, inStock: true, url: listed.url, basis: listed.basis, asOf: listed.asOf });
    else if (!live.length && FACTORY.has(key)) for (const o of byRetailer.values()) o.basis = 'factory';
    const w = WEIGHTS[p.id] ?? WEIGHTS[key];
    const pausedThrough = pausedDate([...p.offers.map(([r]) => r), ...Object.keys(LIVE[key] ?? {}), ...Object.keys(URLS[key] ?? {}), LISTED.parts[key]?.retailer ?? '']);
    return {
      ...p, slot, offers: [...byRetailer.values()],
      ...(w ? { weight: { oz: w.oz, published: w.basis === 'published', src: w.src ?? undefined } } : {}),
      ...(pausedThrough ? { pausedThrough } : {}),
    };
  });
}

/** The latest pause date among these retailers, or undefined when none is paused. */
const pausedDate = (retailers: string[]) => retailers.map((r) => PAUSED_SINCE[r]).filter(Boolean).sort().pop();

export const pick = (tier: Tier, note: string) => ({ tier, note });

/** Owner-approved wording (2026-10-22). */
export const SBR_MESSAGE = 'A barrel under 16" with a stock may be regulated under the National Firearms Act and can require ATF approval before assembly. Some states ban it. Not legal advice: check federal, state and local law before you build.';
/** Owner-approved wording (2026-10-23). */
export const VERTICAL_GRIP_MESSAGE = 'A vertical foregrip on a pistol with a barrel under 16" may be regulated under the National Firearms Act and can require ATF approval. Not legal advice: check federal, state and local law before you build.';
// The short form, for places with little room (link-preview descriptions are cut off at about 150-200 characters).
// The full messages above stay wherever there is room.
/** Owner-approved wording (2026-10-26). */
export const NFA_SHORT_NOTICE = 'May be regulated under the NFA. Not legal advice: check federal, state and local law.';

/**
 * A rifle barrel under 16" with a stock is a legal warning (Issue.legal), not a conflict: the site is a planning
 * tool, so the build can still be complete and posted to Community, and it shows a "Legal notice" (owner decision,
 * 2026-10-23). A brace is not a stock. Used by the AR-15, AR-9 and AR-10.
 */
export function shortBarrelStockIssue(barrel?: Part, stock?: Part): Issue | undefined {
  // A barrel with no listed length isn't treated as short.
  const len = barrel?.attrs.length;
  if (!barrel || !stock || stock.attrs.brace || typeof len !== 'number' || len >= 16) return undefined;
  return { severity: 'warn', slots: ['barrel', 'stock'], message: SBR_MESSAGE, legal: true };
}

/** For a slide with `stripped` in its attrs. Used by the P320 and P365. */
export const STRIPPED_SLIDE_ISSUE: Issue = { severity: 'info', slots: ['slide'], message: 'This slide comes stripped. Move the striker, extractor and other slide parts over from a factory slide, and add sights.', stripped: true };

/** An AR gas system length for a sentence: "carbine-length", but "midlength" already says it. */
export const gasLength = (len: unknown) => (len === 'midlength' ? 'midlength' : `${len}-length`);

/**
 * Muzzle threads must match exactly: diameter, pitch and hand. A 1/2x28 device will not go on a
 * 5/8x24 or an M13.5x1 left-hand barrel, even when both parts are sold for the same gun.
 */
/**
 * A muzzle device's bore must be bigger than the bullet. A 5.56 device (.224") on a .30 caliber barrel can
 * thread on when both are 5/8x24, and the bullet then strikes the device.
 */
export function boreIssue(barrel?: Part, muzzle?: Part): Issue | undefined {
  const bullet = barrel?.attrs.bullet as number | undefined;
  const bore = muzzle?.attrs.bore as number | undefined;
  if (bullet === undefined || bore === undefined || bore >= bullet) return undefined;
  return { severity: 'error', slots: ['muzzle', 'barrel'], message: `This muzzle device is made for ${bore.toFixed(3).slice(1)}" bullets but the barrel fires ${bullet.toFixed(3).slice(1)}" bullets. The bullet would strike the device.` };
}

/**
 * Iron sights too short to aim with once a red dot or a suppressor is on, shared by every pistol. An empty sights slot
 * means the slide's own factory sights, which are standard height. A threaded barrel only gets a note: the builder has
 * no suppressors to pick, so it can't know one is coming. `stripped`: the slides come without sights (the Glocks),
 * so an empty slot means no sights yet and there's nothing to check.
 */
export function sightHeightIssues(sights: Part | undefined, optic: Part | undefined, threaded: { slot: string } | false, stripped = false): Issue[] {
  if (sights?.attrs.height === 'suppressor' || (stripped && !sights)) return [];
  const what = sights ? 'standard-height sights' : 'factory sights';
  const out: Issue[] = [];
  if (optic)
    out.push({ severity: 'warn', slots: ['optic', 'sights'], message: `The ${what} sit below the red dot, so you can't aim with them if it fails. Choose suppressor-height sights to see them through the window.` });
  if (threaded)
    out.push({ severity: 'info', slots: [threaded.slot, 'sights'], message: `A suppressor on this threaded barrel will block the ${what}. Choose suppressor-height sights if you plan to run one.` });
  return out;
}

export function threadIssue(barrel?: Part, muzzle?: Part): Issue | undefined {
  if (!barrel || !muzzle) return undefined;
  const bt = barrel.attrs.thread as string | undefined;
  const mt = muzzle.attrs.thread as string;
  if (!bt)
    return { severity: 'error', slots: ['muzzle', 'barrel'], message: `This barrel isn't threaded, so the ${mt} muzzle device has nothing to screw onto. Choose a threaded barrel.` };
  if (bt !== mt)
    return { severity: 'error', slots: ['muzzle', 'barrel'], message: `The barrel is threaded ${bt} but the muzzle device is ${mt}. They won't screw together.` };
  return undefined;
}
