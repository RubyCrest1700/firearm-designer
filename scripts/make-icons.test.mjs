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

test('the PNG icons are the favicon drawn again: same size, same pixels', () => {
  const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
  assert.deepEqual(ICONS.map((i) => `${i.file}:${i.width}:${i.background ?? 'clear'}`), ['favicon-32.png:32:clear', 'apple-touch-icon.png:180:#f2f3f0']);
  for (const icon of ICONS) {
    const kept = pixelsOf(readFileSync(new URL(`../public/${icon.file}`, import.meta.url)), icon.file);
    const drawn = pixelsOf(drawIcon(svg, icon), `${icon.file} drawn again`);
    assert.deepEqual([kept.width, kept.height], [icon.width, icon.width], icon.file);
    assert.deepEqual([drawn.width, drawn.height], [icon.width, icon.width], `${icon.file} drawn again`);
    assert.ok(kept.pixels.equals(drawn.pixels), `${icon.file} is not public/favicon.svg as drawn now: run "npm run icons" and commit the PNGs`);
  }
});

test('the home-screen icon is filled with the page colour and the tab icon is clear at its corners; a changed mark is noticed', () => {
  const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
  const [small, big] = ICONS.map((icon) => pixelsOf(drawIcon(svg, icon), icon.file));
  assert.deepEqual([...small.pixels.subarray(0, 4)], [0, 0, 0, 0]);
  assert.deepEqual([...big.pixels.subarray(0, 4)], [0xf2, 0xf3, 0xf0, 255]);
  // The page colour is the stylesheet's.
  assert.equal(ICONS[1].background, readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8').match(/--bg: (#[0-9a-f]{6});/)?.[1]);
  // A different colour in the mark gives different pixels, so the comparison above can fail.
  const other = svg.replace('#d4691e', '#d4691f');
  assert.notEqual(other, svg);
  assert.ok(!pixelsOf(drawIcon(other, ICONS[0]), 'changed').pixels.equals(small.pixels));
  // The script reads the SVG and writes the two PNGs, and nothing else: no network.
  const script = readFileSync(new URL('./make-icons.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(script, /fetch\(|https?:|node:https?|node:net|child_process/);
  assert.equal(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts.icons, 'node scripts/make-icons.mjs');
});
