// Pulls a product's price and stock status out of a retailer's product page HTML.
// Most retailers publish schema.org Product data (JSON-LD) for search engines; we read
// that first and fall back to common price meta tags, then to a Nuxt page's own payload.
// For the log only (2026-11-28): `via` names the path that decided the stock, and `availability`, on an out-of-stock
// read only, is the raw value or markup that decided it. Neither is stored, and neither changes the price or stock.
// The text came from the store's page: print it through logSafe (scripts/log-safe.mjs).

/** @returns {{ price: number, inStock: boolean, via: 'jsonld' | 'meta' | 'twitter' | 'nuxt', availability?: string } | null} */
export function extractPrice(html) {
  return fromJsonLd(html) ?? fromMeta(html) ?? fromTwitterCard(html) ?? fromNuxtData(html);
}

function fromJsonLd(html) {
  const blocks = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const [, raw] of blocks) {
    let data;
    try {
      data = JSON.parse(raw.trim());
    } catch {
      continue;
    }
    for (const node of walk(data)) {
      const type = [].concat(node['@type'] ?? []);
      if (!type.includes('Product')) continue;
      const result = readOffers(node.offers);
      if (result) return { price: result.price, inStock: result.inStock, via: 'jsonld', ...(result.inStock ? {} : { availability: rawText(result.availability) }) };
    }
  }
  return null;
}

function* walk(node) {
  if (Array.isArray(node)) {
    for (const n of node) yield* walk(n);
  } else if (node && typeof node === 'object') {
    yield node;
    if (node['@graph']) yield* walk(node['@graph']);
  }
}

function readOffers(offers) {
  if (!offers) return null;
  const list = [].concat(offers).flatMap((o) => (o?.['@type'] === 'AggregateOffer' && o.offers ? [].concat(o.offers) : [o]));
  let best = null;
  for (const o of list) {
    const price = toNumber(o?.price ?? o?.lowPrice ?? o?.priceSpecification?.price);
    if (price == null) continue;
    const inStock = /InStock|LimitedAvailability|OnlineOnly/i.test(String(o.availability ?? 'InStock'));
    if (!best || (inStock && !best.inStock) || (inStock === best.inStock && price < best.price)) best = { price, inStock, availability: o.availability };
  }
  return best;
}

function fromMeta(html) {
  const patterns = [
    /<meta[^>]+(?:property|name)=["'](?:product:price:amount|og:price:amount)["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:product:price:amount|og:price:amount)["']/i,
    /itemprop=["']price["'][^>]+content=["']([^"']+)["']/i,
  ];
  for (const re of patterns) {
    const m = html.match(re);
    const price = m && toNumber(m[1]);
    if (price != null) {
      const oos = html.match(/itemprop=["']availability["'][^>]+(?:OutOfStock|SoldOut)/i) ?? html.match(/product:availability["'][^>]+content=["']out of stock/i);
      return oos ? { price, inStock: false, via: 'meta', availability: oos[0] } : { price, inStock: true, via: 'meta' };
    }
  }
  return null;
}

/** Some stores (Primary Arms) list the price only as a Twitter card pair: label1 "PRICE", data1 "$124.99 USD". */
function fromTwitterCard(html) {
  const meta = {};
  for (const [, k, v] of html.matchAll(/<meta[^>]+(?:name|property)=["']twitter:(label\d|data\d)["'][^>]+content=["']([^"']*)["']/gi)) meta[k.toLowerCase()] = v;
  for (const n of ['1', '2', '3', '4']) {
    if (!/^price$/i.test(meta[`label${n}`] ?? '')) continue;
    const value = meta[`data${n}`] ?? '';
    if (/[-–]/.test(value)) return null; // a price range covers several variants
    const price = toNumber(value);
    if (price == null) return null;
    const avail = Object.keys(meta).find((k) => k.startsWith('label') && /^availability$/i.test(meta[k]));
    const seen = avail ? meta[`data${avail.slice(5)}`] ?? '' : '';
    const oos = avail && /out ?of ?stock|soldout|backorder/i.test(seen);
    return oos ? { price, inStock: false, via: 'twitter', availability: seen } : { price, inStock: true, via: 'twitter' };
  }
  return null;
}

/**
 * Last resort (2026-12-07): some Nuxt stores (KYGunCo) ship an empty JSON-LD tag and no price meta tags. The price is
 * then only in the page's __NUXT_DATA__ payload, a flat JSON array in which an object's field values are indexes into
 * the same array. Strict on purpose: exactly one object in the payload may have a `price`, that same object must have
 * `isInStock`, the price must still be a positive number once rounded to cents, and the stock must be true or false, or
 * nothing is read. Only those two fields are used. Exported for its timing test only.
 */
export function fromNuxtData(html) {
  const raw = nuxtPayload(html);
  if (raw === null) return null;
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(data)) return null;
  const priced = data.filter((o) => o && typeof o === 'object' && !Array.isArray(o) && Object.hasOwn(o, 'price'));
  if (priced.length !== 1 || !Object.hasOwn(priced[0], 'isInStock')) return null;
  const slot = (i) => (Number.isInteger(i) && i >= 0 && i < data.length ? data[i] : undefined);
  const read = slot(priced[0].price);
  const inStock = slot(priced[0].isInStock);
  if (typeof read !== 'number' || typeof inStock !== 'boolean') return null;
  const price = Math.round(read * 100) / 100;
  if (!Number.isFinite(price) || !(price > 0)) return null;
  return inStock ? { price, inStock, via: 'nuxt' } : { price, inStock, via: 'nuxt', availability: 'isInStock: false' };
}

/**
 * The text inside the first <script ... id="__NUXT_DATA__" ...> tag, or null. One pass over the page, whatever it holds:
 * each step starts where the last one ended, and a page with no ">" or no closing tag left ends the search. The tag and
 * attribute names may be in any case; the id itself is exact.
 */
function nuxtPayload(html) {
  if (!html.includes('__NUXT_DATA__')) return null;
  const open = /<script\s/gi;
  while (open.test(html)) {
    const end = html.indexOf('>', open.lastIndex);
    if (end < 0) return null;
    if (/\s[iI][dD]=["']__NUXT_DATA__["']/.test(html.slice(open.lastIndex - 1, end))) {
      const close = /<\/script>/gi;
      close.lastIndex = end + 1;
      const found = close.exec(html);
      return found ? html.slice(end + 1, found.index) : null;
    }
    open.lastIndex = end + 1;
  }
  return null;
}

/**
 * A JSON-LD availability as the log shows it: text as it is, anything else (an object, a number) as JSON. Only an
 * out-of-stock result is written out, after the offer is chosen. A value JSON can't write out (nested too deep, say)
 * shows as its type, so it can never break the read.
 */
function rawText(v) {
  if (typeof v === 'string') return v;
  try {
    return JSON.stringify(v);
  } catch {
    return typeof v;
  }
}

function toNumber(v) {
  if (v == null) return null;
  const n = Number(String(v).replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

/**
 * Pulls a product's listed weight, in ounces, from schema.org Product data (`weight` or an `additionalProperty`
 * named Weight) or a spec-table row labeled exactly "Weight". Shipping weights are ignored.
 * @returns {number | null}
 */
export function extractWeight(html) {
  const blocks = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const [, raw] of blocks) {
    let data;
    try {
      data = JSON.parse(raw.trim());
    } catch {
      continue;
    }
    for (const node of walk(data)) {
      if (![].concat(node['@type'] ?? []).includes('Product')) continue;
      const w = node.weight ?? [].concat(node.additionalProperty ?? []).find((p) => /^(product |item )?weight$/i.test(String(p?.name ?? '')));
      const oz = w && (typeof w === 'object' ? toOunces(w.value, w.unitCode ?? w.unitText) : toOunces(w));
      if (oz) return oz;
    }
  }
  const row = html.match(/>\s*(?:Product |Item )?Weight:?\s*<\/(?:th|td|dt|span|strong|b|div)>\s*(?:<[^>]+>\s*)*([\d.,]+\s*(?:oz|ounces?|lbs?|pounds?|g|grams?|kg)\b[^<]{0,30})/i);
  return row ? toOunces(row[1]) : null;
}

/** "1 lb 4 oz", "7.5 lbs", "312 g", value + unit code (LBR, ONZ, GRM, KGM). */
function toOunces(value, unit) {
  const text = `${value ?? ''} ${unit ?? ''}`.toLowerCase().replace(/,/g, '');
  const lbOz = text.match(/([\d.]+)\s*(?:lbs?|pounds?)\s*([\d.]+)\s*(?:oz|ounces?)/);
  let oz = null;
  if (lbOz) oz = Number(lbOz[1]) * 16 + Number(lbOz[2]);
  else {
    const m = text.match(/([\d.]+)\s*(oz|ounces?|onz|lbs?|pounds?|lbr|kgm|kg|kilograms?|grm|g|grams?)?\b/);
    if (!m) return null;
    const n = Number(m[1]);
    const u = m[2] ?? '';
    oz = /^(lb|pound|lbr)/.test(u) ? n * 16 : /^(kg|kgm|kilogram)/.test(u) ? n * 35.274 : /^(g|grm|gram)/.test(u) ? n / 28.3495 : /^(oz|ounce|onz)/.test(u) ? n : null;
  }
  return oz && oz > 0 && oz < 1000 ? Math.round(oz * 10) / 10 : null;
}

/** Prices stores show in place of a real one. Bud's Gun Shop lists sold-out items at $6,543.21. */
const PLACEHOLDER_PRICES = [6543.21];

/**
 * Sanity check for a freshly read price. A read far from what the same store charged last time (or, for a
 * store we haven't read before, from what the other stores charge) is far more likely a misread, such as a
 * bundle, a single-part variant or a placeholder, than a real change, and would otherwise reach the site,
 * the price charts and the alert emails. Returns why the price looks wrong, or null when it's fine.
 * A store whose price really did move that far is measured against this no longer once its old price ages out (7 days):
 * the next read is then a first read, and scripts/first-read-guard.mjs may hold it for the owner.
 */
export const MAX_PRICE_MOVE = 2.5;
export function implausiblePrice(price, { last, others = [] } = {}) {
  if (!(price >= 1)) return `price $${price} is under $1`;
  if (PLACEHOLDER_PRICES.includes(price)) return `$${price} is a store's stand-in for a sold-out item`;
  const sorted = others.filter((n) => n > 0).sort((a, b) => a - b);
  const ref = last ?? (sorted.length ? sorted[Math.floor(sorted.length / 2)] : null);
  if (!ref) return null;
  if (price > ref * MAX_PRICE_MOVE || price < ref / MAX_PRICE_MOVE) return `$${price} is too far from the usual $${ref}`;
  return null;
}
