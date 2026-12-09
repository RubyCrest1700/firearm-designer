// keepSoldOut (scripts/sold-out-stand-in.mjs): Bud's Gun Shop (BUDS) lists a sold-out item at a stand-in price of
// $6,543.21 and says OutOfStock beside it. The price job keeps the last real price, marked out of stock, with its old
// checkedAt, so it still drops 7 days after that real read. Made-up pages and addresses only: the page below is a
// trimmed, synthetic copy of the JSON-LD shape such a page carries, nothing more.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { extractPrice, implausiblePrice } from './extract-price.mjs';
import { SOLD_OUT_STAND_INS, keepSoldOut, recentOffer } from './sold-out-stand-in.mjs';

const KEEP_DAYS = 7;
const NOW = new Date('2026-12-10T08:17:00.000Z');
const DAY_MS = 864e5;
const ago = (ms) => new Date(NOW.getTime() - ms).toISOString();
const URL_ = 'https://store.example/p/made-up-part';

/** A made-up product page with one JSON-LD offer, in the shape Bud's uses. `availability` left out means none given. */
const page = (price, availability) => `<html><head><script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'Product',
  name: 'Made-up part',
  offers: { '@type': 'Offer', ...(availability === undefined ? {} : { availability }), price, priceCurrency: 'USD' },
})}</script></head><body></body></html>`;

const SOLD_OUT = extractPrice(page('6543.21', 'https://schema.org/OutOfStock'));
const old = (checkedAt, inStock = true, price = 89.99) => ({ price, inStock, url: URL_, checkedAt });
const keep = (over = {}) => keepSoldOut({ store: 'BUDS', found: SOLD_OUT, old: old(ago(3 * DAY_MS)), now: NOW, keepDays: KEEP_DAYS, ...over });

test('the made-up page reads as the stand-in, out of stock, and the stand-in is still a misread on its own', () => {
  assert.deepEqual(SOLD_OUT, { price: 6543.21, inStock: false, via: 'jsonld', availability: 'https://schema.org/OutOfStock' });
  assert.deepEqual(SOLD_OUT_STAND_INS, { BUDS: 6543.21 });
  assert.ok(Object.isFrozen(SOLD_OUT_STAND_INS));
  // The figure here is the one the misread check names as a stand-in, so the two can't drift apart.
  assert.match(implausiblePrice(SOLD_OUT_STAND_INS.BUDS, {}), /stand-in for a sold-out item/);
  assert.match(implausiblePrice(SOLD_OUT_STAND_INS.BUDS, { last: 89.99 }), /stand-in for a sold-out item/);
});

test('a Bud\'s stand-in that says out of stock keeps the last real price, out of stock, with its old date and link', () => {
  const at = ago(3 * DAY_MS);
  const got = keep({ old: old(at) });
  assert.deepEqual(got, {
    entry: { price: 89.99, inStock: false, url: URL_, checkedAt: at },
    line: 'sold out (stand-in price), kept $89.99 from 2026-12-07 as out of stock',
  });
  // The same key order as a fresh read's row, so the nightly diff shows only the stock flag.
  assert.deepEqual(Object.keys(got.entry), ['price', 'inStock', 'url', 'checkedAt']);
});

test('a row already kept as out of stock is kept again, still with its first date, never a new one', () => {
  const at = ago(6 * DAY_MS);
  const got = keep({ old: old(at, false, 120) });
  assert.deepEqual(got.entry, { price: 120, inStock: false, url: URL_, checkedAt: at });
  assert.equal(got.line, 'sold out (stand-in price), kept $120 from 2026-12-04 as out of stock');
});

test('the previous row is never changed in place', () => {
  const before = old(ago(DAY_MS));
  const copy = structuredClone(before);
  const got = keep({ old: before });
  assert.deepEqual(before, copy);
  assert.notEqual(got.entry, before);
});

test('no previous row: nothing is kept and no price is made up', () => {
  assert.equal(keep({ old: undefined }), null);
  assert.equal(keep({ old: null }), null);
});

test('the 7-day keep ends where the price job\'s own keep ends: exactly 7 days old is dropped', () => {
  assert.notEqual(keep({ old: old(ago(KEEP_DAYS * DAY_MS - 1)) }), null);
  assert.equal(keep({ old: old(ago(KEEP_DAYS * DAY_MS)) }), null);
  assert.equal(keep({ old: old(ago(30 * DAY_MS)) }), null);
  assert.equal(recentOffer(old(ago(KEEP_DAYS * DAY_MS - 1)), NOW, KEEP_DAYS), true);
  assert.equal(recentOffer(old(ago(KEEP_DAYS * DAY_MS)), NOW, KEEP_DAYS), false);
  assert.equal(recentOffer(undefined, NOW, KEEP_DAYS), false);
});

test('a previous row with no usable date is never kept', () => {
  for (const checkedAt of [undefined, '', 'not a date']) {
    assert.equal(keep({ old: old(checkedAt) }), null, String(checkedAt));
    assert.equal(recentOffer(old(checkedAt), NOW, KEEP_DAYS), false, String(checkedAt));
  }
});

test('the stand-in without an out-of-stock signal is left to the misread check, as before', () => {
  for (const availability of [undefined, 'https://schema.org/InStock', 'InStock']) {
    const found = extractPrice(page('6543.21', availability));
    assert.equal(found.price, 6543.21);
    assert.equal(keep({ found }), null, String(availability));
  }
});

test('other not-in-stock words are not a sold-out signal: only OutOfStock or SoldOut is', () => {
  for (const availability of ['https://schema.org/PreOrder', 'https://schema.org/BackOrder', 'https://schema.org/Discontinued', 'https://schema.org/InStoreOnly', 'Out of stockish']) {
    const found = extractPrice(page('6543.21', availability));
    assert.equal(found.inStock, false, availability);
    assert.equal(keep({ found }), null, availability);
  }
  for (const availability of ['http://schema.org/OutOfStock', 'OutOfStock', 'https://schema.org/SoldOut', 'outofstock']) {
    assert.notEqual(keep({ found: extractPrice(page('6543.21', availability)) }), null, availability);
  }
});

test('a read claiming in stock is never kept, whatever its availability text says', () => {
  assert.equal(keep({ found: { ...SOLD_OUT, inStock: true } }), null);
  assert.equal(keep({ found: { price: 6543.21, inStock: true, via: 'jsonld' } }), null);
});

test('any other store, even with the same figure and out of stock, is left as before', () => {
  for (const store of ['KYG', 'buds', 'BUD', 'SHA', '', undefined]) assert.equal(keep({ store }), null, String(store));
});

test('any other Bud\'s price, out of stock or not, is left to the normal read', () => {
  for (const price of ['6543.20', '6543.22', '654.32', '89.99', '6543.21.5']) {
    const found = extractPrice(page(price, 'https://schema.org/OutOfStock'));
    assert.equal(keep({ found }), null, price);
  }
  assert.equal(keep({ found: null }), null);
});

test('sold-out-stand-in.mjs is pure: it imports nothing and never fetches, reads or writes a file', () => {
  const text = readFileSync(new URL('sold-out-stand-in.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(text, /^\s*import\b|\bfetch\(|readFileSync|writeFileSync|process\./m);
});
