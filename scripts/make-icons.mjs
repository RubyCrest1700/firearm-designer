// Draws the two PNG icons from public/favicon.svg with the repo's own SVG renderer (@resvg/resvg-js, already a
// devDependency, used by scripts/og-cards.tsx). Run it with `npm run icons` after changing the SVG, and commit the
// PNGs. Reads public/favicon.svg; writes public/favicon-32.png and public/apple-touch-icon.png. No network.
// scripts/make-icons.test.mjs fails while the PNGs in public/ are not what this draws.
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { Resvg } from '@resvg/resvg-js';

/**
 * The icons, each `width` pixels square. The tab icon is the mark exactly as the SVG draws it, on a clear
 * background. The home-screen icon is the same mark on the site's page colour (--bg in src/styles.css): iOS paints a
 * clear background black, so that one is filled.
 */
export const ICONS = [
  { file: 'favicon-32.png', width: 32 },
  { file: 'apple-touch-icon.png', width: 180, background: '#f2f3f0' },
];

/** One icon's PNG bytes, drawn from the SVG's text. */
export const drawIcon = (svg, icon) =>
  new Resvg(svg, { fitTo: { mode: 'width', value: icon.width }, ...(icon.background ? { background: icon.background } : {}) }).render().asPng();

if (basename(process.argv[1] ?? '') === 'make-icons.mjs') {
  const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
  for (const icon of ICONS) {
    writeFileSync(new URL(`../public/${icon.file}`, import.meta.url), drawIcon(svg, icon));
    console.log(`${icon.file} ${icon.width}x${icon.width}`);
  }
}
