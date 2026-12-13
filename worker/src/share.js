// Share links with picture cards. Reddit, Discord, forums and text messages don't run the site's
// JavaScript, so a plain dropinbuilds.com/?b=… link only ever shows the site-wide card. These links
// answer with a small page whose preview tags name the build, its parts and its best-price total,
// then send people straight on to the build on the site.
//   GET /c/<id>                  a community build
//   GET /b/<platform>~<parts>    any build, in the same form as the site's ?b= links
// The pictures and the price index are drawn when the site is built (scripts/og-cards.tsx).

import { LIVE_PLATFORMS, canonical, isPlatform } from './api.js';

export const SITE = 'https://dropinbuilds.com';
/** Owner-approved wording (2026-10-26). Same text as NFA_SHORT_NOTICE in src/data/helpers.ts. */
export const NFA_SHORT_NOTICE = 'May be regulated under the NFA. Not legal advice: check federal, state and local law.';
/** The AR builders, where a build can pair a short barrel with a stock. Their share pages and alert emails carry the notice. */
const NOTICE_PLATFORMS = new Set(['ar15', 'ar9', 'ar10']);
/** The short NFA notice for a build on this platform (any id, old or current), or '' for none. */
export const nfaNoticeFor = (platform) => (NOTICE_PLATFORMS.has(canonical(platform)) ? NFA_SHORT_NOTICE : '');
/** Shown next to a best-price total. */
const CONFIRM_PRICE = 'Prices change; confirm at the retailer.';
/** The parts whose best price on this platform is an estimate. An older or cached index has no list: none are marked. */
export const estimateIds = (platform) => new Set(Array.isArray(platform?.estimates) ? platform.estimates : []);
/** A part's [name, price] in the price index. Own keys only: `constructor` is a valid part id and would find Object's built-in. */
export const indexPart = (platform, id) => (platform?.parts && Object.hasOwn(platform.parts, id) ? platform.parts[id] : undefined);
/** Follows a best-price total that includes estimates, or '' when it includes none. */
export const includingEstimates = (n) => (n > 0 ? `, including ${n} estimate${n === 1 ? '' : 's'}` : '');
const PART_ID = /^[a-z0-9][a-z0-9-]{0,47}$/;
const MAX_PARTS = 40;
/** Used when the price index can't be reached. */
export const PLATFORM_NAMES = { ar15: 'AR-15', ar10: 'AR-10', ar9: 'AR-9', glock9: 'Glock 17 / 19 / 19X / 26 / 34 / 45 / 47', glock43x: 'Glock 43X / 48', glock20: 'Glock 20 / 21', p320: 'Sig P320', p365: 'Sig P365', mp2: 'S&W M&P 2.0', hellcat: 'Springfield Hellcat' };
/**
 * A platform or model name with its article, the name's own capitals kept: "an AR-15", "an S&W M&P 2.0", "a Glock 19".
 * The same rule as nameWithArticle in src/text.ts (owner-approved D10, 2026-11-27), which this can't import; a drift
 * test in scripts/unit.test.ts runs both on every name. `sentenceStart` capitalises the article: "An AR-15".
 */
export const nameWithArticle = (name, sentenceStart = false) => {
  const spelledOut = /^[A-Z](?![a-z])/.test(name);
  const an = spelledOut ? /^[AEFHILMNORSX]/.test(name) : /^[aeiou]/i.test(name);
  return `${sentenceStart ? 'A' : 'a'}${an ? 'n' : ''} ${name}`;
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const money = (n) => `$${Math.round(n).toLocaleString('en-US')}`;

/** Part names and best prices, published with the site and cached here for an hour. */
async function priceIndex() {
  try {
    const res = await fetch(`${SITE}/og/index.json`, { cf: { cacheTtl: 3600, cacheEverything: true } });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

async function exists(url) {
  try {
    const res = await fetch(url, { method: 'HEAD', cf: { cacheTtl: 600, cacheEverything: true } });
    return res.ok;
  } catch {
    return false;
  }
}

/** Parses `<platform>~<part>.<part>…`; returns null for anything malformed. */
export function parseCode(code) {
  const [platform, ids = ''] = code.split('~');
  const parts = ids.split('.').filter(Boolean);
  if (!isPlatform(platform) || parts.length > MAX_PARTS || !parts.every((p) => PART_ID.test(p))) return null;
  // A repeated part counts once (owner decision, 2026-11-16); the length limit is on the link as written.
  return { platform: canonical(platform), parts: [...new Set(parts)] };
}

/** Title and description for a build, from the price index when it's reachable. */
export function describe(index, platform, parts, name, note) {
  const p = index?.platforms?.[platform];
  const platformName = p?.name ?? PLATFORM_NAMES[platform] ?? platform;
  const known = parts.map((id) => indexPart(p, id)).filter(Boolean);
  const total = known.reduce((sum, [, price]) => sum + price, 0);
  // Counted as the total is: only parts with a price.
  const estimates = estimateIds(p);
  const estimated = includingEstimates(parts.filter((id) => indexPart(p, id) && estimates.has(id)).length);
  const title = name || `${platformName} build${total ? ` · ${money(total)}${estimated}` : ''}`;
  const facts = known.length ? `${platformName} · ${known.length === 1 ? '1 part' : `${known.length} parts`} · ${money(total)} at the best prices we found${estimated}. ${CONFIRM_PRICE}` : `${nameWithArticle(platformName, true)} build.`;
  const names = known.map(([label]) => label);
  const highlights = names.length ? ` Includes ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}.` : '';
  const notice = nfaNoticeFor(platform);
  // On AR builds the notice opens the description, so link previews that cut it short still show it (owner, 2026-10-26).
  const description = `${notice ? `${notice} ` : ''}${note ? `${note} ` : ''}${facts}${highlights} Open it to check the fit and compare retailers.`;
  // `priced`: the page shows the total (in the default title), so the price line goes next to it there too.
  return { title, description, priced: !name && total > 0, notice };
}

const redirect = (target) => `location.replace(${JSON.stringify(target).replace(/</g, '\\u003c')})`;

function page({ title, description, image, url, target, priced = false, notice = '' }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} | Drop-In Builds</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#0e2a47">
<meta name="robots" content="noindex">
<meta property="og:site_name" content="Drop-In Builds">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(`Blueprint drawing of ${title}`)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${esc(image)}">
<meta http-equiv="refresh" content="0; url=${esc(target)}">
<link rel="icon" type="image/png" sizes="32x32" href="${SITE}/favicon-32.png">
<link rel="icon" type="image/svg+xml" href="${SITE}/favicon.svg">
<link rel="apple-touch-icon" href="${SITE}/apple-touch-icon.png">
</head>
<body style="font-family: system-ui, sans-serif; background: #0e2a47; color: #e8eef5; padding: 32px;">
<p>Opening <a style="color: #ec8a45" href="${esc(target)}">${esc(title)}</a> on Drop-In Builds…</p>
${priced ? `<p>${esc(CONFIRM_PRICE)}</p>\n` : ''}${notice ? `<p>${esc(notice)}</p>\n` : ''}<script>${redirect(target)}</script>
</body>
</html>`;
}

/**
 * The page's only script is its redirect, allowed by its hash; the meta refresh covers browsers that block it.
 * Styles are inline attributes; the only outside files are the site's icons.
 */
async function html(args, status = 200) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(redirect(args.target)));
  const hash = btoa(String.fromCharCode(...new Uint8Array(digest)));
  return new Response(page(args), {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': status === 200 ? 'public, max-age=300' : 'no-store',
      'content-security-policy': `default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; img-src ${SITE}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    },
  });
}

/** Answers a share link, or returns null when the path isn't one. */
export async function sharePage(request, env) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');

  const community = path.match(/^\/c\/([a-z0-9]{10})$/);
  const custom = path.match(/^\/b\/([^/]+)$/);
  if (!community && !custom) return null;

  let platform, parts, name = '', note = '', image;
  if (community) {
    const row = await env.DB.prepare(`SELECT platform, name, note, parts FROM builds WHERE id = ? AND hidden = 0 AND platform IN (${LIVE_PLATFORMS})`).bind(community[1]).first();
    if (!row) return html({ title: 'Build Not Found', description: 'This shared build was removed.', image: `${SITE}/og/site.png`, url: url.href, target: SITE }, 404);
    ({ name, note } = row);
    platform = canonical(row.platform);
    parts = JSON.parse(row.parts);
    const own = `${SITE}/og/c/${community[1]}.png`;
    image = (await exists(own)) ? own : `${SITE}/og/${platform}.png`;
  } else {
    let parsed = null;
    try {
      parsed = parseCode(decodeURIComponent(custom[1]));
    } catch {} // malformed percent-encoding, e.g. /b/%E0
    if (!parsed) return html({ title: 'Drop-In Builds', description: 'Plan a firearm build part by part.', image: `${SITE}/og/site.png`, url: url.href, target: SITE }, 404);
    ({ platform, parts } = parsed);
    image = `${SITE}/og/${platform}.png`;
  }

  const index = await priceIndex();
  const { title, description, priced, notice } = describe(index, platform, parts, name, note);
  // A /c/ link also names its Community build, so the site can open it as that build (linkedCommunityId in
  // src/draft.ts). The id is the path's own 10 letters or digits; page() escapes the & in its attributes.
  const target = `${SITE}/?b=${encodeURIComponent(`${platform}~${parts.join('.')}`)}${community ? `&c=${community[1]}` : ''}`;
  return html({ title, description, image, url: url.href, target, priced, notice });
}
