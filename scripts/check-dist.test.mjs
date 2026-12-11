// The built-site check (scripts/check-dist.mjs), run last in `npm run build`: every internal link, script, stylesheet,
// font and og:image on the built pages points to a file in dist, and every sitemap URL is a page whose canonical is that
// URL and which is not noindex. The dists here are made up, in a temp folder, on a made-up site address.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkDist, report } from './check-dist.mjs';

const SITE = 'https://example.test';

const page = ({ canonical, image, noindex = false, body = '', head = '' }) => `<!doctype html>
<html><head>
<meta charset="utf-8" />
${noindex ? '<meta name="robots" content="noindex" />' : ''}
${canonical ? `<link rel="canonical" href="${canonical}" />` : ''}
${image ? `<meta property="og:image" content="${image}" />` : ''}
<link rel="icon" href="/favicon.svg" />
<link rel="stylesheet" href="/assets/style.css" />
<link rel="preload" href="/fonts/a.woff2" as="font" type="font/woff2" crossorigin />
<style>@font-face{font-family:A;src:url(/fonts/a.woff2) format("woff2")}</style>
${head}
</head><body>
<a href="#main">Skip</a>
<main id="main">${body}</main>
<script src="/feedback.js"></script>
</body></html>`;

/**
 * A good dist: every link resolves, the sitemap lists /, /build/, /faq/ and /privacy/, and a stale folder nothing links
 * to. Nothing links to /404.html, /feedback/ or /privacy/: the check reaches the first two as start pages and /privacy/
 * through the sitemap.
 */
const goodFiles = () => ({
  'index.html': page({
    canonical: `${SITE}/`,
    image: `${SITE}/og/site.png`,
    body: [
      '<a href="/build/">Builders</a>',
      '<a href="./faq/">FAQ</a>',
      '<a href="/?b=glock19~a.b&amp;part=c">Open in builder</a>',
      '<a href="/#community">Community</a>',
      '<a href="/build?from=home#top">Builders, no slash</a>',
      '<a href="/faq/a%2Db/">Encoded</a>',
      '<a href="/faq&#47;a-b/">Entity-encoded</a>',
      "<a href='/build/'>Single quotes</a>",
      '<!-- <a href="/nope/">An old link, commented out</a> -->',
      '<script>document.body.insertAdjacentHTML("beforeend", \'<a href="/nope/">Made in the browser</a>\');</script>',
      '<div style="background:url(\'/images/drawing.svg\')"></div>',
      `<a href="${SITE}/faq/">Absolute own link</a>`,
      '<a href="mailto:someone@example.com">Mail</a>',
      '<a href="tel:5550100">Call</a>',
      '<a href="javascript:void(0)">Nothing</a>',
      '<img src="data:image/png;base64,AAAA" alt="" />',
      '<a href="https://store.example/part">Store</a>',
      '<a href="//cdn.example/x.js">Other host</a>',
      '<script src="https://insights.example/beacon.js"></script>',
      '<img src="/images/drawing.svg" alt="" />',
    ].join('\n'),
  }),
  'build/index.html': page({ canonical: `${SITE}/build/`, image: `${SITE}/og/c/community-build.png`, body: '<a href="/">Home</a>' }),
  'faq/index.html': page({ canonical: `${SITE}/faq/`, image: 'https://elsewhere.example/og/missing.png', body: '<a href="a-b/">Guide</a>' }),
  'faq/a-b/index.html': page({ canonical: `${SITE}/faq/a-b/`, image: `${SITE}/og/site.png`, body: '<a href="../">FAQ</a>' }),
  'feedback/index.html': page({ canonical: `${SITE}/feedback/`, noindex: true }),
  '404.html': page({ canonical: `${SITE}/404.html`, noindex: true }),
  'privacy/index.html': page({ canonical: `${SITE}/privacy/`, image: `${SITE}/og/site.png` }),
  'sitemap.xml': `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE}/</loc></url>
  <url><loc>${SITE}/build/</loc></url>
  <url><loc>${SITE}/faq/</loc></url>
  <url><loc>${SITE}/privacy/</loc></url>
</urlset>
`,
  'og/site.png': 'png',
  'assets/style.css': 'body{background:url(../images/drawing.svg)}',
  'fonts/a.woff2': 'font',
  'feedback.js': '',
  'favicon.svg': '<svg/>',
  'images/drawing.svg': '<svg/>',
  // A leftover from an older build: nothing current links to it, and it is broken in every way the check knows.
  'guides/old-guide/index.html': page({ canonical: `${SITE}/guides/elsewhere/`, image: `${SITE}/og/gone.png`, noindex: true, body: '<a href="/nope/">Gone</a><script src="/assets/gone.js"></script>' }),
});

const temps = [];
const makeDist = (files) => {
  const dir = mkdtempSync(join(tmpdir(), 'check-dist-'));
  temps.push(dir);
  for (const [name, text] of Object.entries(files)) {
    if (text === undefined) continue;
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  return dir;
};
test.after(async () => {
  for (const dir of temps) await rm(dir, { recursive: true, force: true });
});

const problemsFor = (change) => {
  const files = goodFiles();
  change(files);
  return checkDist({ dist: makeDist(files), site: SITE }).problems;
};

test('a good dist passes and reports what it checked', () => {
  const result = checkDist({ dist: makeDist(goodFiles()), site: SITE });
  assert.deepEqual(result.problems, []);
  // index.html, 404.html, feedback/, the four sitemap pages and faq/a-b/ (linked from faq/); never the stale guides/ page.
  assert.deepEqual(result.pages, ['/', '/404.html', '/build/', '/faq/', '/faq/a-b/', '/feedback/', '/privacy/']);
  assert.equal(result.sitemapUrls, 4);
  assert.equal(result.ogImages, 4); // site.png on /, faq/a-b/ and privacy/, plus the og/c/ card skipped on /build/
  assert.ok(result.links > 20);
  const { code, text } = report(result);
  assert.equal(code, 0);
  assert.match(text, /^check-dist: OK, 7 pages, \d+ links, 4 og:images, 4 sitemap URLs$/);
});

test('the start pages and sitemap-only pages are checked even though nothing links to them', () => {
  const broken = (name) => (f) => { f[name] = f[name].replace('<main id="main">', '<main id="main"><a href="/nope/">x</a>'); };
  assert.deepEqual(problemsFor(broken('404.html')), ['Broken link on /404.html: "/nope/" has no file at dist/nope/index.html']);
  assert.deepEqual(problemsFor(broken('feedback/index.html')), ['Broken link on /feedback/: "/nope/" has no file at dist/nope/index.html']);
  assert.deepEqual(problemsFor(broken('privacy/index.html')), ['Broken link on /privacy/: "/nope/" has no file at dist/nope/index.html']);
  // A sitemap page nothing links to, with no canonical, is reported, not a crash.
  assert.deepEqual(problemsFor((f) => { f['privacy/index.html'] = f['privacy/index.html'].replace(/<link rel="canonical"[^>]*>/, ''); }), [
    `Sitemap URL ${SITE}/privacy/ has no canonical link`,
  ]);
});

test('commented-out links and links inside script text are not checked; single-quoted and entity-encoded ones are', () => {
  // The good dist has <a href="/nope/"> in a comment and in a script string, and passes (above). These are real links:
  assert.deepEqual(problemsFor((f) => { f['index.html'] = f['index.html'].replace("<a href='/build/'>", "<a href='/missing/'>"); }), [
    'Broken link on /: "/missing/" has no file at dist/missing/index.html',
  ]);
  assert.deepEqual(problemsFor((f) => { f['index.html'] = f['index.html'].replace('/faq&#47;a-b/', '/faq&#47;a&#45;c/'); }), [
    'Broken link on /: "/faq/a-c/" has no file at dist/faq/a-c/index.html',
  ]);
  assert.deepEqual(problemsFor((f) => { f['index.html'] = f['index.html'].replace("url('/images/drawing.svg')", "url('/images/gone.svg')"); }), [
    'Broken link on /: "/images/gone.svg" has no file at dist/images/gone.svg',
  ]);
});

test('a character reference no code point has is reported, not thrown', () => {
  assert.deepEqual(problemsFor((f) => { f['index.html'] = f['index.html'].replace('<a href="/build/">', '<a href="/build&#x110000;/">'); }), [
    'Bad character reference on /: href="/build&#x110000;/"',
  ]);
  assert.deepEqual(problemsFor((f) => { f['sitemap.xml'] = f['sitemap.xml'].replace('</urlset>', `  <url><loc>${SITE}/x&#99999999;/</loc></url>\n</urlset>`); }), [
    `Bad character reference in dist/sitemap.xml: "${SITE}/x&#99999999;/"`,
  ]);
});

test('a link in the wrong letter case fails, as it would on GitHub Pages, on every system', () => {
  assert.deepEqual(problemsFor((f) => { f['index.html'] = f['index.html'].replace('<a href="/build/">', '<a href="/Build/">'); }), [
    'Broken link on /: "/Build/" has no file at dist/Build/index.html',
  ]);
  assert.deepEqual(problemsFor((f) => { f['index.html'] = f['index.html'].replace('src="/images/drawing.svg"', 'src="/images/Drawing.svg"'); }), [
    'Broken link on /: "/images/Drawing.svg" has no file at dist/images/Drawing.svg',
  ]);
});

test('a page that links the same missing file twice lists it once', () => {
  // Every page preloads the font and uses it in its <style>.
  const problems = problemsFor((f) => { delete f['fonts/a.woff2']; });
  assert.deepEqual(problems.filter((p) => p.startsWith('Broken link on /: ')), ['Broken link on /: "/fonts/a.woff2" has no file at dist/fonts/a.woff2']);
  assert.equal(problems.length, 7, 'once on each of the seven pages');
});

test('a broken internal link fails, naming the page and the link', () => {
  assert.deepEqual(problemsFor((f) => { f['index.html'] = f['index.html'].replace('<a href="/build/">', '<a href="/build/missing/">'); }), [
    'Broken link on /: "/build/missing/" has no file at dist/build/missing/index.html',
  ]);
});

test('a missing script, stylesheet, font or image fails too', () => {
  assert.deepEqual(problemsFor((f) => { delete f['feedback.js']; }).length, 7, 'feedback.js is on all seven pages');
  assert.ok(problemsFor((f) => { delete f['fonts/a.woff2']; }).includes('Broken link on /: "/fonts/a.woff2" has no file at dist/fonts/a.woff2'));
  assert.ok(problemsFor((f) => { delete f['images/drawing.svg']; }).includes('Broken link on /assets/style.css: "../images/drawing.svg" has no file at dist/images/drawing.svg'));
  assert.ok(problemsFor((f) => { delete f['assets/style.css']; }).includes('Broken link on /: "/assets/style.css" has no file at dist/assets/style.css'));
});

test('a missing og card on the site fails; og/c/ community cards and other domains are skipped', () => {
  assert.deepEqual(problemsFor((f) => { f['faq/a-b/index.html'] = f['faq/a-b/index.html'].replace('/og/site.png', '/og/a-b.png'); }), [
    `Missing og:image on /faq/a-b/: "${SITE}/og/a-b.png" has no file at dist/og/a-b.png`,
  ]);
});

test('a sitemap URL with no page fails', () => {
  assert.deepEqual(problemsFor((f) => { f['sitemap.xml'] = f['sitemap.xml'].replace('</urlset>', `  <url><loc>${SITE}/terms/</loc></url>\n</urlset>`); }), [
    `Sitemap URL ${SITE}/terms/ has no page: no file at dist/terms/index.html`,
  ]);
});

test("a sitemap page whose canonical isn't its URL fails, and so does one with no canonical", () => {
  assert.deepEqual(problemsFor((f) => { f['build/index.html'] = f['build/index.html'].replace(`${SITE}/build/"`, `${SITE}/builds/"`); }), [
    `Sitemap URL ${SITE}/build/ has canonical ${SITE}/builds/, not itself`,
  ]);
  assert.deepEqual(problemsFor((f) => { f['build/index.html'] = f['build/index.html'].replace(/<link rel="canonical"[^>]*>/, ''); }), [
    `Sitemap URL ${SITE}/build/ has no canonical link`,
  ]);
});

test('a noindex page in the sitemap fails', () => {
  assert.deepEqual(problemsFor((f) => { f['faq/index.html'] = f['faq/index.html'].replace('<meta charset="utf-8" />', '<meta charset="utf-8" /><meta content="noindex, follow" name="robots" />'); }), [
    `Sitemap URL ${SITE}/faq/ is marked noindex`,
  ]);
});

test('all five problems together are each listed, and the report exits 1', () => {
  const files = goodFiles();
  files['index.html'] = files['index.html'].replace('<a href="/build/">', '<a href="/build/missing/">');
  files['faq/a-b/index.html'] = files['faq/a-b/index.html'].replace('/og/site.png', '/og/a-b.png');
  files['sitemap.xml'] = files['sitemap.xml'].replace('</urlset>', `  <url><loc>${SITE}/terms/</loc></url>\n</urlset>`);
  files['build/index.html'] = files['build/index.html'].replace(`${SITE}/build/"`, `${SITE}/builds/"`);
  files['faq/index.html'] = files['faq/index.html'].replace('<meta charset="utf-8" />', '<meta charset="utf-8" /><meta name="robots" content="noindex" />');
  const { code, text } = report(checkDist({ dist: makeDist(files), site: SITE }));
  assert.equal(code, 1);
  assert.equal(text, [
    'check-dist: 5 problems in the built site (dist/):',
    '  - Broken link on /: "/build/missing/" has no file at dist/build/missing/index.html',
    `  - Missing og:image on /faq/a-b/: "${SITE}/og/a-b.png" has no file at dist/og/a-b.png`,
    `  - Sitemap URL ${SITE}/build/ has canonical ${SITE}/builds/, not itself`,
    `  - Sitemap URL ${SITE}/faq/ is marked noindex`,
    `  - Sitemap URL ${SITE}/terms/ has no page: no file at dist/terms/index.html`,
  ].join('\n'));
});

test('links on a page the current pages link to are followed; stale pages nothing links to are not', () => {
  // The stale guides/ page is broken four ways and passes untouched (the good dist above); once a current page links
  // to it, its own broken link and script count.
  const problems = problemsFor((f) => { f['faq/index.html'] = f['faq/index.html'].replace('<a href="a-b/">', '<a href="a-b/"></a><a href="/guides/old-guide/">'); });
  assert.deepEqual(problems, [
    'Broken link on /guides/old-guide/: "/nope/" has no file at dist/nope/index.html',
    'Broken link on /guides/old-guide/: "/assets/gone.js" has no file at dist/assets/gone.js',
    `Missing og:image on /guides/old-guide/: "${SITE}/og/gone.png" has no file at dist/og/gone.png`,
  ]);
});

test('a link that climbs out of dist or carries a broken escape fails instead of reading outside', () => {
  assert.deepEqual(problemsFor((f) => { f['index.html'] = f['index.html'].replace('<a href="/build/">', '<a href="/..%2F..%2Fsecret.txt">'); }), [
    'Broken link on /: "/..%2F..%2Fsecret.txt" points outside dist',
  ]);
  assert.deepEqual(problemsFor((f) => { f['index.html'] = f['index.html'].replace('<a href="/build/">', '<a href="/build/%E0%A4%A/">'); }), [
    'Broken link on /: "/build/%E0%A4%A/" has a bad escape',
  ]);
});

test('a dist with no sitemap fails', () => {
  assert.deepEqual(problemsFor((f) => { delete f['sitemap.xml']; }), ['No dist/sitemap.xml']);
});

test('npm run build runs check-dist last, with the site address the pages use', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.match(pkg.scripts.build, /&& npm run check-dist$/);
  assert.match(pkg.scripts['check-dist'], /^esbuild scripts\/check-dist-run\.ts --bundle --platform=node .*--outfile=node_modules\/\.cache\/check-dist\.cjs && node node_modules\/\.cache\/check-dist\.cjs$/);
  const run = readFileSync(new URL('./check-dist-run.ts', import.meta.url), 'utf8');
  assert.match(run, /import \{ SITE \} from '\.\.\/src\/guides\/render';/);
  assert.match(run, /checkDist\(\{ dist: 'dist', site: SITE \}\)/);
  assert.doesNotMatch(run, /https?:\/\//, 'no site address written into the runner');
});
