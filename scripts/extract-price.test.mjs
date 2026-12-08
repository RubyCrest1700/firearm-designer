import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractPrice, extractWeight, implausiblePrice } from './extract-price.mjs';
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
