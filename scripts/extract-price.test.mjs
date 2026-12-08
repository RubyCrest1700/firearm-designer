import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractPrice, extractWeight, implausiblePrice } from './extract-price.mjs';
import * as extract from './extract-price.mjs';
import { parseRobots, isAllowed } from './robots.mjs';

test('reads a JSON-LD Product offer', () => {
  const html = `<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"M4E1 Lower",
    "offers":{"@type":"Offer","price":"109.99","priceCurrency":"USD","availability":"https://schema.org/InStock"}}</script>`;
  assert.deepEqual(extractPrice(html), { price: 109.99, inStock: true, via: 'jsonld' });
});

test('reads Product inside @graph with AggregateOffer and out-of-stock', () => {
  const html = `<script type="application/ld+json">{"@graph":[{"@type":"WebPage"},{"@type":["Product"],
    "offers":{"@type":"AggregateOffer","lowPrice":"64.99","availability":"http://schema.org/OutOfStock"}}]}</script>`;
  assert.deepEqual(extractPrice(html), { price: 64.99, inStock: false, via: 'jsonld', availability: 'http://schema.org/OutOfStock' });
});

test('prefers the cheapest in-stock offer', () => {
  const html = `<script type="application/ld+json">{"@type":"Product","offers":[
    {"price":"50","availability":"OutOfStock"},{"price":"60","availability":"InStock"},{"price":"55","availability":"InStock"}]}</script>`;
  assert.deepEqual(extractPrice(html), { price: 55, inStock: true, via: 'jsonld' });
});

test('falls back to price meta tags', () => {
  const html = `<meta property="product:price:amount" content="$1,249.00">`;
  assert.deepEqual(extractPrice(html), { price: 1249, inStock: true, via: 'meta' });
});

test('falls back to a Twitter card price label', () => {
  const html = `<meta property="twitter:data1" content="$124.99 USD"><meta property="twitter:label1" content="PRICE"><meta property="twitter:data2" content="OutOfStock"><meta property="twitter:label2" content="AVAILABILITY">`;
  assert.deepEqual(extractPrice(html), { price: 124.99, inStock: false, via: 'twitter', availability: 'OutOfStock' });
  const range = `<meta name="twitter:label1" content="Price" /><meta name="twitter:data1" content="&#036;432.18 - &#036;457.66" />`;
  assert.equal(extractPrice(range), null);
});

test('returns null when there is no price', () => {
  assert.equal(extractPrice('<html><body>Hello</body></html>'), null);
});

// Nuxt payload fallback (2026-12-07). Some Nuxt stores ship an empty JSON-LD tag and no price meta tags; the price is
// only in the page's __NUXT_DATA__ payload, a flat array whose objects hold INDEXES into the same array. Everything
// below is made up for the tests: no store's page is copied here.
const EMPTY_LD = '<script nonce="t" type="application/ld+json" data-nuxt-schema-org="true" data-hid="schema-org-graph"></script>';
const NUXT_OPEN = '<script nonce="t" type="application/json" data-nuxt-data="nuxt-app" data-ssr="true" id="__NUXT_DATA__">';
const nuxtPage = (payload, open = NUXT_OPEN) =>
  `<html><head>${EMPTY_LD}</head><body><h1>Example Widget</h1>${open}${typeof payload === 'string' ? payload : JSON.stringify(payload)}</script></body></html>`;
/** Slots: 2 the product, 4 its price, 5 false, 6 true. `fields` replaces product fields, `slots` replaces whole slots. */
const widget = (fields = {}, slots = {}) => {
  const list = [{ data: 1 }, { product: 2 }, { name: 3, regularPrice: 4, price: 4, isOnSale: 5, isInStock: 6, quantity: 7, orderType: 8, ...fields }, 'Example Widget', 23.99, false, true, 3, 'Notify'];
  for (const [i, v] of Object.entries(slots)) list[i] = v;
  return list;
};

test('reads a Nuxt payload when the page has no other price', () => {
  assert.deepEqual(extractPrice(nuxtPage(widget())), { price: 23.99, inStock: true, via: 'nuxt' });
  assert.deepEqual(extractPrice(nuxtPage(widget({ isInStock: 5 }))), { price: 23.99, inStock: false, via: 'nuxt', availability: 'isInStock: false' });
  // Attribute order and quotes on the script tag don't matter.
  assert.deepEqual(extractPrice(nuxtPage(widget(), "<script id='__NUXT_DATA__' type='application/json'>")), { price: 23.99, inStock: true, via: 'nuxt' });
  // Only `price` and `isInStock` are read: quantity 0 and an order type of "Notify" change nothing.
  assert.deepEqual(extractPrice(nuxtPage(widget({}, { 7: 0 }))), { price: 23.99, inStock: true, via: 'nuxt' });
  assert.deepEqual(extractPrice(nuxtPage(widget({}, { 4: 1249 }))), { price: 1249, inStock: true, via: 'nuxt' });
});

test('a Nuxt payload that is not one clear product gives no price', () => {
  const none = (payload, why) => assert.equal(extractPrice(nuxtPage(payload)), null, why);
  // Two objects with both fields: no telling which is the product on the page.
  none([...widget(), { price: 4, isInStock: 6 }], 'two products');
  none([...widget({ price: 99 }), { price: 4, isInStock: 6 }], 'two products, one with a bad index');
  none([{ data: 1 }, { price: 2 }, 23.99, { isInStock: 4 }, true], 'the two fields on different objects');
  none([{ data: 1 }, 'no product here'], 'no product');
  none('[{"price":1,"isInStock":2},23.99,tru', 'cut-off JSON');
  none('', 'empty payload');
  none({ price: 1, isInStock: 2, 1: 23.99, 2: true }, 'an object, not an array');
  none('"23.99"', 'a string, not an array');
  for (const index of [99, 9, -1, 1.5, '4', null, true, [4], { at: 4 }]) {
    none(widget({ price: index }), `price index ${JSON.stringify(index)}`);
    none(widget({ isInStock: index }), `stock index ${JSON.stringify(index)}`);
  }
  for (const price of [0, -23.99, 'call for price', '23.99', '$23.99', { amount: 23.99 }, [23.99], null, true]) none(widget({}, { 4: price }), `price ${JSON.stringify(price)}`);
  none(JSON.stringify(widget()).replace('23.99', '1e999'), 'a price too big to be a number');
  for (const stock of ['true', 'InStock', 1, 0, null, { yes: true }, [true]]) none(widget({}, { 6: stock }), `stock ${JSON.stringify(stock)}`);
  // The script tag has to be the payload itself, by id.
  assert.equal(extractPrice(nuxtPage(widget(), '<script type="application/json" data-id="__NUXT_DATA__">')), null);
  assert.equal(extractPrice(nuxtPage(widget(), '<script type="application/json" id="__OTHER_DATA__">')), null);
});

test('the Nuxt payload is the last resort and never overrides another source', () => {
  const page = nuxtPage(widget());
  const ld = '<script type="application/ld+json">{"@type":"Product","offers":{"price":"50","availability":"https://schema.org/OutOfStock"}}</script>';
  assert.deepEqual(extractPrice(ld + page), { price: 50, inStock: false, via: 'jsonld', availability: 'https://schema.org/OutOfStock' });
  assert.deepEqual(extractPrice(page + ld), { price: 50, inStock: false, via: 'jsonld', availability: 'https://schema.org/OutOfStock' });
  assert.deepEqual(extractPrice('<meta property="product:price:amount" content="61.00">' + page), { price: 61, inStock: true, via: 'meta' });
  assert.deepEqual(extractPrice('<meta property="twitter:label1" content="Price"><meta property="twitter:data1" content="$9.99">' + page), { price: 9.99, inStock: true, via: 'twitter' });
});

// Review round (2026-12-08).

test('a Nuxt payload is read only when exactly one object has a price, and that object says its stock', () => {
  // The page's own product has no stock field, and a related item has both fields: the related item's price is not the page's.
  const related = [{ data: 1 }, { product: 2, related: 5 }, { name: 3, price: 4 }, 'Example Widget', 23.99, { name: 6, price: 7, isInStock: 8 }, 'Other Widget', 12.5, true];
  assert.equal(extractPrice(nuxtPage(related)), null);
  assert.equal(extractPrice(nuxtPage([...widget(), { price: 4 }])), null, 'a second object with only a price');
  // A second object with only a stock field is no second price.
  assert.deepEqual(extractPrice(nuxtPage([...widget(), { isInStock: 5 }])), { price: 23.99, inStock: true, via: 'nuxt' });
});

test('a Nuxt price is rounded to cents first, and must still be a real price after that', () => {
  const priced = (price) => extractPrice(nuxtPage(widget({}, { 4: price })));
  assert.deepEqual(priced(23.994), { price: 23.99, inStock: true, via: 'nuxt' });
  assert.deepEqual(priced(23.996), { price: 24, inStock: true, via: 'nuxt' });
  assert.deepEqual(priced(0.01), { price: 0.01, inStock: true, via: 'nuxt' });
  assert.equal(priced(0.004), null, 'rounds to nothing');
  assert.equal(priced(1e308), null, 'too big to round');
  assert.equal(priced(-0.004), null);
});

test('a Nuxt index never counts back from the end, and the payload has to be a real array', () => {
  // The last slot holds a good value, so an index of -1 read from the end would give a price.
  assert.equal(extractPrice(nuxtPage([...widget({ price: -1 }), 19.99])), null);
  assert.equal(extractPrice(nuxtPage([...widget({ isInStock: -1 }), true])), null);
  assert.equal(extractPrice(nuxtPage([...widget({ price: -1, isInStock: -2 }), true, 19.99])), null);
  // An object with the array's own slots under the same numbers is not the payload.
  assert.equal(extractPrice(nuxtPage({ ...widget() })), null);
  assert.equal(extractPrice(nuxtPage({ ...widget(), length: 9 })), null);
});

test('the Nuxt script tag is found whatever the case of the tag, but the id is exact', () => {
  const upper = `<html><body><SCRIPT TYPE="application/json" ID="__NUXT_DATA__">${JSON.stringify(widget())}</SCRIPT></body></html>`;
  assert.deepEqual(extractPrice(upper), { price: 23.99, inStock: true, via: 'nuxt' });
  assert.equal(extractPrice(nuxtPage(widget(), '<script type="application/json" id="__nuxt_data__">')), null);
  assert.equal(extractPrice(nuxtPage(widget(), '<script type="application/json" id="x__NUXT_DATA__">')), null);
  // The first payload tag is the one read; an unclosed one reads as nothing.
  assert.equal(extractPrice(`${NUXT_OPEN}${JSON.stringify(widget())}`), null);
  assert.equal(extractPrice(`<p>__NUXT_DATA__</p>${nuxtPage(widget())}`)?.price, 23.99);
});

test('a page built to stall the Nuxt lookup is answered at once', () => {
  // Never-closed copies of the payload's own opening tag. The lookup is timed by itself: the older extractors have their
  // own cost on a page of unclosed script tags, which is not this fallback's to add to.
  const fragment = '<script id="__NUXT_DATA__" ';
  const hostile = fragment.repeat(Math.ceil(200_000 / fragment.length));
  assert.equal(typeof extract.fromNuxtData, 'function');
  for (const body of [hostile, `${hostile}>`, '<script '.repeat(25_000), `${'<script '.repeat(25_000)}__NUXT_DATA__`, `${'<script >'.repeat(22_000)}__NUXT_DATA__`]) {
    const start = performance.now();
    assert.equal(extract.fromNuxtData(body), null);
    const took = performance.now() - start;
    assert.ok(took < 500, `${Math.round(took)} ms for ${body.length} characters`);
  }
  assert.equal(extractPrice(fragment.repeat(1500)), null);
});

test('an empty JSON-LD tag alone gives no price and does not throw', () => {
  assert.equal(extractPrice(EMPTY_LD), null);
  assert.equal(extractPrice(`<html><head>${EMPTY_LD}</head><body><h1>Example Widget</h1></body></html>`), null);
});

// Stock-decision logging (2026-11-28, log only). `via` and `availability` say which path decided the stock and what it
// saw; they must not move a single price or stock result. Each page below is read for price and stock exactly as it
// was before they were added. The last five are the reads the 2026-11-28 always-out-of-stock diagnosis suspects
// (scripts/extract-price.mjs reads them as out of stock today): a fix to the stock reading changes those rows on
// purpose, and this logging change must not.
const jsonLd = (offers) => `<script type="application/ld+json">${JSON.stringify({ '@type': 'Product', offers })}</script>`;
/** An availability nested 5,000 objects deep: JSON.parse reads it, but JSON.stringify runs out of stack on it. */
const DEEP = `${'{"a":'.repeat(5000)}1${'}'.repeat(5000)}`;
const deepPage = (offers) => `<script type="application/ld+json">{"@type":"Product","offers":[${offers.join(',')}]}</script>`;
const DEEP_THEN_IN_STOCK = deepPage([`{"price":"10","availability":${DEEP}}`, '{"price":"20","availability":"InStock"}']);
const DEEP_ONLY = deepPage([`{"price":"10","availability":${DEEP}}`]);
const READ_BEFORE = [
  [`<script type="application/ld+json">{"@context":"https://schema.org","@type":"Product","name":"M4E1 Lower",
    "offers":{"@type":"Offer","price":"109.99","priceCurrency":"USD","availability":"https://schema.org/InStock"}}</script>`, { price: 109.99, inStock: true }],
  [`<script type="application/ld+json">{"@graph":[{"@type":"WebPage"},{"@type":["Product"],
    "offers":{"@type":"AggregateOffer","lowPrice":"64.99","availability":"http://schema.org/OutOfStock"}}]}</script>`, { price: 64.99, inStock: false }],
  [`<script type="application/ld+json">{"@type":"Product","offers":[
    {"price":"50","availability":"OutOfStock"},{"price":"60","availability":"InStock"},{"price":"55","availability":"InStock"}]}</script>`, { price: 55, inStock: true }],
  ['<meta property="product:price:amount" content="$1,249.00">', { price: 1249, inStock: true }],
  ['<meta property="twitter:data1" content="$124.99 USD"><meta property="twitter:label1" content="PRICE"><meta property="twitter:data2" content="OutOfStock"><meta property="twitter:label2" content="AVAILABILITY">', { price: 124.99, inStock: false }],
  ['<meta name="twitter:label1" content="Price" /><meta name="twitter:data1" content="&#036;432.18 - &#036;457.66" />', null],
  ['<html><body>Hello</body></html>', null],
  [jsonLd({ price: '40', availability: 'OutOfStock' }), { price: 40, inStock: false }],
  [jsonLd([{ price: '50', availability: 'OutOfStock' }, { price: '45', availability: 'SoldOut' }]), { price: 45, inStock: false }],
  [jsonLd({ price: '30' }), { price: 30, inStock: true }],
  ['<meta property="og:price:amount" content="12.50"><link itemprop="availability" href="https://schema.org/SoldOut">', { price: 12.5, inStock: false }],
  ['<meta content="8" property="product:price:amount"><meta property="product:availability" content="out of stock">', { price: 8, inStock: false }],
  ['<meta property="twitter:label1" content="Price"><meta property="twitter:data1" content="$9.99"><meta property="twitter:label2" content="Availability"><meta property="twitter:data2" content="In Stock">', { price: 9.99, inStock: true }],
  [jsonLd({ price: '19.95', availability: { '@id': 'https://schema.org/InStock' } }), { price: 19.95, inStock: false }],
  [jsonLd({ price: '19.95', availability: 'in stock' }), { price: 19.95, inStock: false }],
  [jsonLd({ price: '19.95', availability: 'in_stock' }), { price: 19.95, inStock: false }],
  [jsonLd({ price: '19.95', availability: '' }), { price: 19.95, inStock: false }],
  ['<meta property="product:price:amount" content="19.95"><div class="related"><link itemprop="availability" href="https://schema.org/OutOfStock"></div>', { price: 19.95, inStock: false }],
  // A hostile availability can't break the read: the in-stock offer still wins, and a lone one still reads out of stock.
  [DEEP_THEN_IN_STOCK, { price: 20, inStock: true }],
  [DEEP_ONLY, { price: 10, inStock: false }],
];

test('stock-decision logging leaves every price and stock result as it was', () => {
  for (const [html, before] of READ_BEFORE) {
    const found = extractPrice(html);
    assert.deepEqual(found && { price: found.price, inStock: found.inStock }, before, html);
  }
});

test('says which path decided the stock, and the raw availability only when it reads out of stock', () => {
  const via = (html) => {
    const { via: v, availability } = extractPrice(html);
    return availability === undefined ? [v] : [v, availability];
  };
  assert.deepEqual(via(jsonLd({ price: '40', availability: 'https://schema.org/InStock' })), ['jsonld']);
  assert.deepEqual(via(jsonLd({ price: '30' })), ['jsonld']);
  assert.deepEqual(via(jsonLd({ price: '40', availability: 'OutOfStock' })), ['jsonld', 'OutOfStock']);
  // The offer the price came from: the cheaper of two out-of-stock offers.
  assert.deepEqual(via(jsonLd([{ price: '50', availability: 'OutOfStock' }, { price: '45', availability: 'SoldOut' }])), ['jsonld', 'SoldOut']);
  // What the check saw, as text: an object shows its fields, and an empty value shows as empty.
  assert.deepEqual(via(jsonLd({ price: '19.95', availability: { '@id': 'https://schema.org/InStock' } })), ['jsonld', '{"@id":"https://schema.org/InStock"}']);
  assert.deepEqual(via(jsonLd({ price: '19.95', availability: 'in stock' })), ['jsonld', 'in stock']);
  assert.deepEqual(via(jsonLd({ price: '19.95', availability: '' })), ['jsonld', '']);
  assert.deepEqual(via(jsonLd({ price: '19.95', availability: 7 })), ['jsonld', '7']);
  // A value too deep to write out as JSON shows as its type, and only when it decided an out-of-stock read.
  assert.throws(() => JSON.stringify(JSON.parse(DEEP)), RangeError, 'DEEP is no longer too deep for JSON.stringify');
  assert.deepEqual(extractPrice(DEEP_THEN_IN_STOCK), { price: 20, inStock: true, via: 'jsonld' });
  assert.deepEqual(extractPrice(DEEP_ONLY), { price: 10, inStock: false, via: 'jsonld', availability: 'object' });

  assert.deepEqual(via('<meta property="product:price:amount" content="19.95">'), ['meta']);
  // The meta path checks the whole page, so it shows the markup that decided it, wherever on the page that was.
  assert.deepEqual(via('<meta property="product:price:amount" content="19.95"><div class="related"><link itemprop="availability" href="https://schema.org/OutOfStock"></div>'),
    ['meta', 'itemprop="availability" href="https://schema.org/OutOfStock']);
  assert.deepEqual(via('<meta content="8" property="product:price:amount"><meta property="product:availability" content="out of stock">'),
    ['meta', 'product:availability" content="out of stock']);

  assert.deepEqual(via('<meta property="twitter:label1" content="Price"><meta property="twitter:data1" content="$9.99"><meta property="twitter:label2" content="Availability"><meta property="twitter:data2" content="In Stock">'), ['twitter']);
  assert.deepEqual(via('<meta property="twitter:label1" content="Price"><meta property="twitter:data1" content="$9.99">'), ['twitter']);
  assert.deepEqual(via('<meta property="twitter:label1" content="Price"><meta property="twitter:data1" content="$9.99"><meta property="twitter:label2" content="Availability"><meta property="twitter:data2" content="Backorder">'), ['twitter', 'Backorder']);
});

test('robots.txt: longest rule wins, wildcards work', () => {
  const rules = parseRobots(`User-agent: *\nDisallow: /catalogsearch/\nDisallow: /*?price=\nAllow: /media/\n\nUser-agent: BadBot\nDisallow: /`, 'FirearmDesignerPriceBot/0.1');
  assert.equal(isAllowed(rules, '/aero-precision-m4e1-stripped-lower.html'), true);
  assert.equal(isAllowed(rules, '/catalogsearch/result/?q=lower'), false);
  assert.equal(isAllowed(rules, '/rifles.html?price=100-200'), false);
});

test('reads a listed weight from JSON-LD and spec tables', () => {
  assert.equal(extractWeight('<script type="application/ld+json">{"@type":"Product","weight":{"@type":"QuantitativeValue","value":"8.6","unitCode":"ONZ"}}</script>'), 8.6);
  assert.equal(extractWeight('<script type="application/ld+json">{"@type":"Product","additionalProperty":[{"name":"Weight","value":"1.25 lbs"}]}</script>'), 20);
  assert.equal(extractWeight('<table><tr><th>Weight</th><td>1 lb 10 oz</td></tr></table>'), 26);
  assert.equal(extractWeight('<dl><dt>Weight:</dt><dd><span>312 g</span></dd></dl>'), 11);
  assert.equal(extractWeight('<table><tr><th>Shipping Weight</th><td>3 lbs</td></tr></table>'), null);
});

test('flags prices that are probably misreads', () => {
  assert.equal(implausiblePrice(129.99, { last: 139.99 }), null);
  assert.equal(implausiblePrice(69.99, { last: 139.99 }), null); // a real half-price sale gets through
  assert.match(implausiblePrice(12.99, { last: 139.99 }), /too far/);
  assert.match(implausiblePrice(899, { last: 139.99 }), /too far/);
  assert.match(implausiblePrice(0, {}), /under \$1/);
  assert.match(implausiblePrice(15, { others: [140, 150, 160] }), /too far/); // new store, compared with the rest
  assert.equal(implausiblePrice(15, {}), null); // nothing to compare with
  assert.match(implausiblePrice(6543.21, {}), /sold-out/); // Bud's stand-in price
});
