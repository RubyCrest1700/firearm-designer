// The two PNG icons in public/ are public/favicon.svg as scripts/make-icons.mjs draws it (`npm run icons`): a change
// to the SVG, or a PNG put there some other way, fails here until the icons are made again. Reads files only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { ICONS, drawIcon } from './make-icons.mjs';

/** A PNG's size and pixels (8-bit RGBA, not interlaced: what the icon script writes), so two files compare by picture. */
function pixelsOf(png, name) {
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${name}: PNG signature`);
  let width = 0;
  let height = 0;
  const data = [];
  for (let at = 8; at < png.length;) {
    const length = png.readUInt32BE(at);
    const type = png.subarray(at + 4, at + 8).toString('latin1');
    const body = png.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      assert.deepEqual([...body.subarray(8, 13)], [8, 6, 0, 0, 0], `${name}: 8-bit RGBA, not interlaced`);
    }
    if (type === 'IDAT') data.push(body);
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(data));
  const row = width * 4;
  assert.equal(raw.length, (row + 1) * height, `${name}: pixel data length`);
  const out = Buffer.alloc(row * height);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (row + 1)];
    assert.ok(filter <= 4, `${name}: row filter ${filter}`);
    for (let x = 0; x < row; x++) {
      const left = x >= 4 ? out[y * row + x - 4] : 0;
      const up = y > 0 ? out[(y - 1) * row + x] : 0;
      const upLeft = x >= 4 && y > 0 ? out[(y - 1) * row + x - 4] : 0;
      const add = [0, left, up, (left + up) >> 1, paeth(left, up, upLeft)][filter];
      out[y * row + x] = (raw[y * (row + 1) + 1 + x] + add) & 255;
    }
  }
  return { width, height, pixels: out };
}

// The comparison is by pixel, with a small tolerance. Why: the tests run on Windows here and on Linux in CI (every
// deploy and the nightly), and the mark's arc goes through each system's own maths library, so the same renderer can
// land a few edge pixels of the arc a shade apart. A real change to the mark moves far more than this: one step of
// the bar's orange changes 36 channel values in the 32px icon (more than 0.8%), and moving the bar one unit changes
// values by 99 or more. Size and format get no tolerance: they must match exactly.
/** The largest share of channel values (red, green, blue and alpha of each pixel) that may differ: 0.2%. */
const MAX_CHANGED_SHARE = 0.002;
/** The furthest any one channel value (0 to 255) may differ. */
const MAX_CHANNEL_STEP = 32;

/** How two pictures of one size differ: how many channel values, and the largest step between two of them. */
function difference(a, b) {
  assert.equal(a.length, b.length, 'the two pictures are the same size');
  let changed = 0;
  let largest = 0;
  for (let i = 0; i < a.length; i++) {
    const step = Math.abs(a[i] - b[i]);
    if (step > 0) changed++;
    if (step > largest) largest = step;
  }
  return { changed, largest, allowed: Math.floor(a.length * MAX_CHANGED_SHARE) };
}

/** Whether two pictures of one size are the same within the tolerance above. */
function samePicture(a, b) {
  const { changed, largest, allowed } = difference(a, b);
  return changed <= allowed && largest <= MAX_CHANNEL_STEP;
}

/** A copy of `pixels` with `count` channel values, spread across the picture, each moved by `step`. */
function nudged(pixels, count, step) {
  const out = Buffer.from(pixels);
  const gap = Math.floor(out.length / count);
  for (let n = 0; n < count; n++) out[n * gap] += out[n * gap] > 127 ? -step : step;
  return out;
}

test('the PNG icons are the favicon drawn again: same size, same pixels (within the small tolerance)', () => {
  const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
  assert.deepEqual(ICONS.map((i) => `${i.file}:${i.width}:${i.background ?? 'clear'}`), ['favicon-32.png:32:clear', 'apple-touch-icon.png:180:#f2f3f0']);
  for (const icon of ICONS) {
    const kept = pixelsOf(readFileSync(new URL(`../public/${icon.file}`, import.meta.url)), icon.file);
    const drawn = pixelsOf(drawIcon(svg, icon), `${icon.file} drawn again`);
    assert.deepEqual([kept.width, kept.height], [icon.width, icon.width], icon.file);
    assert.deepEqual([drawn.width, drawn.height], [icon.width, icon.width], `${icon.file} drawn again`);
    const { changed, largest, allowed } = difference(kept.pixels, drawn.pixels);
    assert.ok(samePicture(kept.pixels, drawn.pixels),
      `${icon.file} is not public/favicon.svg as drawn now (${changed} channel values differ, ${allowed} allowed; largest step ${largest}, ${MAX_CHANNEL_STEP} allowed): run "npm run icons" and commit the PNGs`);
  }
});

test('the home-screen icon is filled with the page colour and the tab icon is clear at its corners; a changed mark is noticed', () => {
  const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
  const [small, big] = ICONS.map((icon) => pixelsOf(drawIcon(svg, icon), icon.file));
  assert.deepEqual([...small.pixels.subarray(0, 4)], [0, 0, 0, 0]);
  assert.deepEqual([...big.pixels.subarray(0, 4)], [0xf2, 0xf3, 0xf0, 255]);
  // The page colour is the stylesheet's.
  assert.equal(ICONS[1].background, readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8').match(/--bg: (#[0-9a-f]{6});/)?.[1]);
  // A changed mark is past the tolerance at both sizes, so the comparison above can fail: the bar in another colour,
  // and the bar moved two units to the left.
  const recoloured = svg.replace('#d4691e', '#1e69d4');
  const moved = svg.replace('<rect x="36"', '<rect x="34"');
  for (const [what, other] of [['recoloured', recoloured], ['moved', moved]]) {
    assert.notEqual(other, svg, what);
    assert.ok(!samePicture(pixelsOf(drawIcon(other, ICONS[0]), what).pixels, small.pixels), `${what}, 32px`);
    assert.ok(!samePicture(pixelsOf(drawIcon(other, ICONS[1]), what).pixels, big.pixels), `${what}, 180px`);
  }
  // The script reads the SVG and writes the two PNGs, and nothing else: no network.
  const script = readFileSync(new URL('./make-icons.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(script, /fetch\(|https?:|node:https?|node:net|child_process/);
  assert.equal(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts.icons, 'node scripts/make-icons.mjs');
});

test('the tolerance: a few channel values a few units off pass; too many, or one too far, do not', () => {
  assert.deepEqual([MAX_CHANGED_SHARE, MAX_CHANNEL_STEP], [0.002, 32]);
  const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
  for (const icon of ICONS) {
    const { pixels } = pixelsOf(drawIcon(svg, icon), icon.file);
    const allowed = Math.floor(pixels.length * MAX_CHANGED_SHARE);
    assert.equal(allowed, { 32: 8, 180: 259 }[icon.width], icon.file);
    assert.deepEqual(difference(pixels, pixels), { changed: 0, largest: 0, allowed }, icon.file);
    // What another system's renderer might do: a handful of values, a few units each.
    assert.deepEqual(difference(pixels, nudged(pixels, 5, 3)), { changed: 5, largest: 3, allowed }, icon.file);
    assert.ok(samePicture(pixels, nudged(pixels, 5, 3)), `${icon.file}: 5 values off by 3`);
    // Right at both limits still passes; one value more, or one unit further, does not.
    assert.ok(samePicture(pixels, nudged(pixels, allowed, MAX_CHANNEL_STEP)), `${icon.file}: at both limits`);
    assert.ok(!samePicture(pixels, nudged(pixels, allowed + 1, 1)), `${icon.file}: one value too many`);
    assert.ok(!samePicture(pixels, nudged(pixels, 1, MAX_CHANNEL_STEP + 1)), `${icon.file}: one value too far`);
  }
});
