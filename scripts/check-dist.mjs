// The built-site check, run last in `npm run build` (through scripts/check-dist-run.ts, which passes the site address
// the pages are rendered with). Local files only: no network, no clock, no prices.
//
// It starts from the pages this build writes and the sitemap lists, plus index.html, 404.html and feedback/, and
// follows links from there. It never scans every file in dist: the local dist isn't emptied between builds, so it holds
// leftovers from older builds that nothing links to any more (CI builds from a clean checkout and has none).
//
// On every page reached it checks that each internal href and src (pages, scripts, stylesheets, icons, images), each
// url() in its <style> blocks and linked stylesheets (fonts) and each og:image on the site's own address is a file in
// dist. og/c/ cards are skipped: the Worker serves those. External addresses, mailto:, tel:, javascript: and data:
// are ignored. Then every sitemap URL must be a page in dist whose canonical is that URL and which is not noindex.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const ROOT_PAGES = ['/', '/404.html', '/feedback/'];
const SKIPPED = '/og/c/';

/** The text with its character references decoded, or null when one names no code point (&#x110000; and up). */
const decodeEntities = (s) => {
  try {
    return s.replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt);/gi, (m, e) => {
      const k = e.toLowerCase();
      if (k[0] === '#') return String.fromCodePoint(k[1] === 'x' ? parseInt(k.slice(2), 16) : Number(k.slice(1)));
      return { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>' }[k];
    });
  } catch {
    return null;
  }
};

/** Every tag's name and attributes, outside comments and script bodies, plus attributes that wouldn't decode. */
const tags = (html) => {
  const clean = html.replace(/<!--[\s\S]*?-->/g, '').replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/gi, '$1</script>');
  const out = [];
  for (const t of clean.matchAll(/<([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g)) {
    const attrs = {};
    const bad = [];
    for (const a of t[2].matchAll(/([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      const raw = a[2] ?? a[3] ?? a[4];
      const value = decodeEntities(raw);
      if (value === null) bad.push(`${a[1].toLowerCase()}="${raw}"`);
      else attrs[a[1].toLowerCase()] = value;
    }
    out.push({ name: t[1].toLowerCase(), attrs, bad });
  }
  return out;
};

const styleUrls = (css) => [...css.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/g)].map((m) => m[1] ?? m[2] ?? m[3]);

/** Checks the built site in `dist`, rendered for `site` (the address in canonicals, og:images and the sitemap). */
export function checkDist({ dist, site }) {
  const root = resolve(dist);
  const origin = new URL(site).origin;
  const problems = [];
  const seen = new Set();
  const queue = [];
  const sheets = new Set();
  let links = 0;
  let ogImages = 0;

  /** The dist file for a site path, and whether it is there ("/x/" means x/index.html; "/x" may be a folder). */
  const fileFor = (path) => {
    let decoded;
    try {
      decoded = decodeURIComponent(path);
    } catch {
      return { error: 'has a bad escape' };
    }
    const want = resolve(root, `.${decoded.endsWith('/') ? `${decoded}index.html` : decoded}`);
    if (want !== root && !want.startsWith(root + sep)) return { error: 'points outside dist' };
    const shown = `dist/${relative(root, want).split(sep).join('/')}`;
    if (isFile(want)) return { file: want, shown };
    const index = join(want, 'index.html');
    if (isFile(index)) return { file: index, shown };
    return { error: `has no file at ${shown}` };
  };

  /**
   * Whether a file under dist is there with every folder and file name in the same letter case. GitHub Pages is case
   * sensitive, Windows isn't, so the check compares names itself.
   */
  const names = new Map();
  const isFile = (file) => {
    if (!existsSync(file) || !statSync(file).isFile()) return false;
    let dir = root;
    for (const part of relative(root, file).split(sep)) {
      if (!names.has(dir)) names.set(dir, new Set(readdirSync(dir)));
      if (!names.get(dir).has(part)) return false;
      dir = join(dir, part);
    }
    return true;
  };

  /** The site path a reference points to, or null when it isn't on this site (or is an og/c/ card). */
  const ownPath = (ref, base) => {
    let url;
    try {
      url = new URL(ref, base);
    } catch {
      return { error: 'is not a valid address' };
    }
    if (url.origin !== origin) return null;
    if (url.pathname.startsWith(SKIPPED)) return { skipped: true };
    return { path: url.pathname };
  };

  /** Queues a page file (once) for checking. */
  const visit = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    queue.push(file);
  };

  const checkRef = (where, ref, base, follow) => {
    const own = ownPath(ref, base);
    if (!own || own.skipped) return;
    links += 1;
    const found = own.error ? own : fileFor(own.path);
    if (found.error) {
      problems.push(`Broken link on ${where}: "${ref}" ${found.error}`);
      return;
    }
    if (follow && found.file.endsWith('.html')) visit(found.file);
  };

  const pathOf = (file) => {
    const rel = relative(root, file).split(sep).join('/');
    return rel === 'index.html' ? '/' : rel.endsWith('/index.html') ? `/${rel.slice(0, -'index.html'.length)}` : `/${rel}`;
  };

  const checkSheet = (path) => {
    if (sheets.has(path)) return;
    sheets.add(path);
    const found = fileFor(path);
    if (found.error) return; // reported by the page that links it
    for (const ref of styleUrls(readFileSync(found.file, 'utf8'))) checkRef(path, ref, origin + path, false);
  };

  const sitemapFile = join(root, 'sitemap.xml');
  let sitemap = null;
  if (existsSync(sitemapFile)) {
    sitemap = [];
    for (const m of readFileSync(sitemapFile, 'utf8').matchAll(/<loc>\s*([^<]*?)\s*<\/loc>/g)) {
      const loc = decodeEntities(m[1]);
      if (loc === null) problems.push(`Bad character reference in dist/sitemap.xml: "${m[1]}"`);
      else sitemap.push(loc);
    }
  } else problems.push('No dist/sitemap.xml');

  for (const p of ROOT_PAGES) {
    const found = fileFor(p);
    if (!found.error) visit(found.file);
  }
  const sitemapPages = new Map();
  for (const loc of sitemap ?? []) {
    const own = ownPath(loc, origin);
    const found = own?.path ? fileFor(own.path) : { error: 'not on this site' };
    if (!found.error) {
      sitemapPages.set(loc, found.file);
      visit(found.file);
    }
  }

  const heads = new Map();
  for (let i = 0; i < queue.length; i += 1) {
    const file = queue[i];
    const path = pathOf(file);
    const html = readFileSync(file, 'utf8');
    const base = origin + path;
    const head = { canonical: null, noindex: false };
    const images = [];
    for (const { name, attrs, bad } of tags(html)) {
      for (const b of bad) problems.push(`Bad character reference on ${path}: ${b}`);
      const rel = (attrs.rel ?? '').toLowerCase().split(/\s+/);
      if (name === 'link' && rel.includes('canonical')) {
        head.canonical = attrs.href ?? '';
        continue;
      }
      if (name === 'meta' && (attrs.name ?? '').toLowerCase() === 'robots' && /\bnoindex\b/i.test(attrs.content ?? '')) head.noindex = true;
      if (name === 'meta' && (attrs.property ?? '').toLowerCase() === 'og:image' && attrs.content) images.push(attrs.content);
      for (const key of ['href', 'src']) {
        if (attrs[key] === undefined) continue;
        checkRef(path, attrs[key], base, name === 'a' || name === 'area');
        if (name === 'link' && key === 'href' && rel.includes('stylesheet')) {
          const own = ownPath(attrs.href, base);
          if (own?.path) checkSheet(own.path);
        }
      }
      if (attrs.style) for (const ref of styleUrls(attrs.style)) checkRef(path, ref, base, false);
    }
    for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) for (const ref of styleUrls(m[1])) checkRef(path, ref, base, false);
    for (const image of images) {
      const own = ownPath(image, base);
      if (!own) continue;
      ogImages += 1;
      if (own.skipped) continue;
      const img = own.error ? own : fileFor(own.path);
      if (img.error) problems.push(`Missing og:image on ${path}: "${image}" ${img.error}`);
    }
    heads.set(file, head);
  }

  for (const loc of sitemap ?? []) {
    const file = sitemapPages.get(loc);
    if (!file) {
      const own = ownPath(loc, origin);
      if (!own?.path) problems.push(`Sitemap URL ${loc} is not a page on ${origin}`);
      else problems.push(`Sitemap URL ${loc} has no page: ${fileFor(own.path).error.replace(/^has /, '')}`);
      continue;
    }
    // Every sitemap page was queued above and read in the loop, so its head is there.
    const head = heads.get(file) ?? { canonical: null, noindex: false };
    if (!head.canonical) problems.push(`Sitemap URL ${loc} has no canonical link`);
    else if (head.canonical !== loc) problems.push(`Sitemap URL ${loc} has canonical ${head.canonical}, not itself`);
    if (head.noindex) problems.push(`Sitemap URL ${loc} is marked noindex`);
  }

  // A page that links the same missing file twice (a font preloaded and used in its <style>) lists it once.
  return { problems: [...new Set(problems)], pages: [...seen].map(pathOf).sort(), links, ogImages, sitemapUrls: sitemap?.length ?? 0 };
}

/** The text to print and the exit code. */
export function report(result) {
  const { problems } = result;
  if (problems.length === 0) {
    return { code: 0, text: `check-dist: OK, ${result.pages.length} pages, ${result.links} links, ${result.ogImages} og:images, ${result.sitemapUrls} sitemap URLs` };
  }
  return {
    code: 1,
    text: [`check-dist: ${problems.length} problem${problems.length === 1 ? '' : 's'} in the built site (dist/):`, ...problems.map((p) => `  - ${p}`)].join('\n'),
  };
}
