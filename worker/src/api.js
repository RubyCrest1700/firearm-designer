// Community builds API. Runs as a Cloudflare Worker with a D1 database bound as `DB`.
// Everything is anonymous: visitors are identified only by a salted hash of their IP address (IPv6: its /64),
// which limits each person to one vote, one report and one counted buy click per build.
// Share links with picture cards (/c/<id> and /b/<code>) are answered by share.js.
// Writes on /api/* are taken only from the site's own pages (an allowed Origin) and, except for the bodyless
// vote, unvote, click and report, only as JSON; anything else is refused before the database is touched.

import { sharePage } from './share.js';
import { alertsRoute } from './alerts.js';
import { feedbackRoute } from './feedback.js';

/** Keep in sync with the platform ids in src/data. */
export const PLATFORM_IDS = ['ar15', 'ar10', 'ar9', 'glock9', 'glock43x', 'glock20', 'p320', 'p365', 'mp2', 'hellcat'];
/**
 * Model ids that open in another builder (src/data PLATFORM_ALIASES): the double-stack 9mm Glocks are models of
 * one builder. Builds and links made before the merge, and model links, carry them.
 */
export const PLATFORM_ALIASES = Object.fromEntries(['glock17', 'glock19', 'glock19x', 'glock26', 'glock34', 'glock45', 'glock47'].map((m) => [m, 'glock9']));
export const canonical = (platform) => (Object.hasOwn(PLATFORM_ALIASES, platform) ? PLATFORM_ALIASES[platform] : platform);
export const isPlatform = (platform) => PLATFORM_IDS.includes(canonical(platform));
/** A platform's id and the old ids that now open in it, for database queries. */
const idsFor = (platform) => [platform, ...Object.keys(PLATFORM_ALIASES).filter((k) => PLATFORM_ALIASES[k] === platform)];
/**
 * SQL list of the live platforms, old ids included. Builds for a shelved platform stay in the database but
 * aren't listed or opened.
 */
export const LIVE_PLATFORMS = [...PLATFORM_IDS, ...Object.keys(PLATFORM_ALIASES)].map((p) => `'${p}'`).join(', ');

const ALLOWED_ORIGINS = ['https://rubycrest1700.github.io', 'https://dropinbuilds.com', 'https://www.dropinbuilds.com'];
/** Local Vite dev and preview servers, allowed only when the DEV variable is set (e.g. `wrangler dev --var DEV:1`). */
const DEV_ORIGINS = ['http://localhost:5173', 'http://localhost:4173'];
const DAY = 86_400_000;
const WEEK = 7 * DAY;
const MAX_SHARES_PER_DAY = 10;
/** The same build posted again by the same visitor within this long is answered with the first one. */
const REPEAT_WINDOW = 10 * 60_000;
/**
 * A build is hidden once people on at least this many different networks report it, and at least as many
 * as voted for it. Reports from one network (a home, an office, a phone carrier's block) count once, so one
 * person switching between Wi-Fi and their phone can't hide builds, and a popular build needs more reports.
 */
const HIDE_AFTER_REPORTS = 5;
const PART_ID = /^[a-z0-9][a-z0-9-]{0,47}$/;
const BUILD_ID = /^[a-z0-9]{10}$/;
/** Up to 32 parts plus a few `at-<slot>-<code>` accessory placement tokens, which match PART_ID too. */
const MAX_PARTS = 40;

const JSON_TYPE = 'application/json; charset=utf-8';
/** A JSON answer from its text, with this request's CORS headers. */
const jsonText = (text, status, origin) =>
  new Response(text, {
    status,
    headers: {
      'content-type': JSON_TYPE,
      'cache-control': 'no-store',
      ...cors(origin),
    },
  });
const json = (data, status, origin) => jsonText(JSON.stringify(data), status, origin);

/**
 * How long the build list and featured answers are kept in Cloudflare's Cache API (owner decision, 2026-12-09:
 * vote counts, new builds and newly hidden builds may be up to this old there).
 */
const READ_CACHE_MS = 60_000;

/**
 * The JSON text for `key` from `caches.default` if it was stored less than READ_CACHE_MS ago, otherwise
 * `make()`'s, which is then stored. Only the text and its type are kept: the caller adds the CORS headers for
 * each request. Without a `caches` global (tests, local runs) it is just `make()`. A cache that fails is
 * logged and skipped, never failing the request; `make()` throwing stores nothing.
 */
async function readThrough(key, now, ctx, make) {
  const cache = globalThis.caches?.default;
  if (!cache) return make();
  const skip = (err) => console.error('Read cache:', errorText(err));
  try {
    const hit = await cache.match(key);
    const age = now - Number(hit?.headers.get('x-read-cache-at'));
    if (hit && age >= 0 && age < READ_CACHE_MS) return await hit.text();
  } catch (err) {
    skip(err);
  }
  const text = await make();
  const stored = new Response(text, {
    headers: { 'content-type': JSON_TYPE, 'cache-control': `public, max-age=${READ_CACHE_MS / 1000}`, 'x-read-cache-at': String(now) },
  });
  const put = Promise.resolve().then(() => cache.put(key, stored)).catch(skip);
  if (ctx?.waitUntil) ctx.waitUntil(put);
  else await put;
  return text;
}

/** Whether this exact Origin header is one of the site's (local dev servers only when DEV is set). */
const isAllowedOrigin = (origin, env) => ALLOWED_ORIGINS.includes(origin) || !!(env.DEV && DEV_ORIGINS.includes(origin));
/** The caller's origin when it's allowed, otherwise the site's. */
const allowedOrigin = (origin, env) => (isAllowedOrigin(origin, env) ? origin : ALLOWED_ORIGINS[0]);

/** Owner-approved wording (2026-11-16). */
const NOT_ALLOWED = 'This request isn\'t allowed.';
/** Owner-approved wording (2026-11-16). */
const NOT_JSON = 'This request isn\'t in a format we accept.';
/** Everything else is a write, whatever its case: fetch upper-cases only the standard methods, so 'patch' or PROPFIND arrive as sent. */
const READ_METHODS = ['GET', 'HEAD', 'OPTIONS'];
/** The only writes on /api/* that carry no body, so need no content type. */
const BODYLESS = /^\/api\/builds\/[^/]+\/(vote|unvote|click|report)$/;

/**
 * Why a write on /api/* is refused, as its answer, or null to go on. A write needs the Origin header of one of
 * the site's pages, compared as an exact string, so a missing or "null" Origin is refused. Every write but the
 * four bodyless ones must say it is JSON as well, which a plain form or a no-cors fetch from another site can't
 * do without a preflight. Pages outside /api/ (the alert pages, which mail apps and the Worker's own forms post
 * to) and reads aren't checked. No query and no log line.
 */
function writeRefusal(request, path, env, origin) {
  if (READ_METHODS.includes(request.method) ||!(path === '/api' || path.startsWith('/api/'))) return null;
  if (!isAllowedOrigin(request.headers.get('origin') ?? '', env)) return json({ error: NOT_ALLOWED }, 403, origin);
  if (BODYLESS.test(path)) return null;
  const type = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  return type === 'application/json' ? null : json({ error: NOT_JSON }, 415, origin);
}

function cors(origin) {
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
    'access-control-allow-headers': 'content-type',
    vary: 'origin',
  };
}

/**
 * An error as one short line for the logs: its name and message, with anything shaped like an email address
 * or a signup token (32 hex characters) blanked out in case one ever slips into a message. Never the stack,
 * request or response bodies.
 */
export const errorText = (err) => `${err?.name ?? 'Error'}: ${String(err?.message ?? err).replace(/[^\s@]*@[^\s@]*/g, '<address>').replace(/\b[a-f0-9]{32}\b/g, '<token>').slice(0, 200)}`;

/**
 * Plain text only: no invisible format characters (right-to-left overrides, zero-width spaces, byte-order marks,
 * soft hyphens), no control characters, collapsed whitespace, length-capped.
 */
export function cleanText(s, max) {
  if (typeof s !== 'string') return '';
  return s.replace(/\p{Cf}/gu, '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

async function visitorHash(request, salt) {
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  const bytes = new TextEncoder().encode(`${salt}:${visitorOf(ip)}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** An IPv4 address (IPv4-mapped IPv6 included) as plain IPv4, or an IPv6 address as its eight groups. */
function parseIp(ip) {
  const v4 = ip.match(/^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/i);
  if (v4) return { v4: v4[1] };
  const [head, tail = ''] = ip.split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const groups = [...h, ...Array(Math.max(8 - h.length - t.length, 0)).fill('0'), ...t];
  return { groups: groups.map((g) => g.toLowerCase().replace(/^0+(?=.)/, '')) };
}

/**
 * Who counts as one visitor: a full IPv4 address, or an IPv6 /64 network (the first four groups). One home or
 * phone gets a whole /64 and can switch addresses inside it freely.
 */
export function visitorOf(ip) {
  const { v4, groups } = parseIp(ip);
  return v4 ?? `${groups.slice(0, 4).join(':')}::/64`;
}

/** The visitor's network: the first three parts of an IPv4 address, or the first 48 bits of an IPv6 one. */
export function networkOf(ip) {
  const { v4, groups } = parseIp(ip);
  if (v4) return v4.split('.').slice(0, 3).join('.');
  return groups.slice(0, 3).join(':');
}

async function networkHash(request, salt) {
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:net:${networkOf(ip)}`));
  return [...new Uint8Array(digest)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function newBuildId() {
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join('');
}

const toBuild = (row) => ({
  id: row.id,
  platform: canonical(row.platform),
  name: row.name,
  note: row.note,
  parts: JSON.parse(row.parts),
  createdAt: new Date(row.created_at).toISOString(),
  votes: row.votes,
  clicks: row.clicks,
});

const SORTS = {
  top: 'votes DESC, clicks DESC, created_at DESC',
  new: 'created_at DESC',
  bought: 'clicks DESC, votes DESC, created_at DESC',
};

/** `ctx` is the Worker's execution context; without one (tests), work it would hand to waitUntil is awaited instead. */
export async function handle(request, env, now = Date.now(), ctx = null) {
  const origin = allowedOrigin(request.headers.get('origin') ?? '', env);
  // Browsers may reuse a preflight for up to two hours (Chrome's cap), so repeat writes skip it.
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors(origin), 'access-control-max-age': '7200' } });
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const refused = writeRefusal(request, path, env, origin);
  if (refused) return refused;
  const db = env.DB;
  // The private salt for hashing visitor IPs and addresses. Without it the hashes could be reversed, so
  // nothing is written until it's set.
  const salt = env.SALT;
  if (!salt && (request.method === 'POST' || request.method === 'PUT') && path.startsWith('/api/')) {
    return json({ error: 'This isn\'t available right now. Please try again later.' }, 503, origin);
  }

  try {
    const shared = await sharePage(request, env);
    if (shared) return shared;

    // GET /health: lets the site check that share links work before handing them out
    if (request.method === 'GET' && path === '/health') return json({ ok: true }, 200, origin);

    // GET /api/builds?platform=glock9&sort=top|new|bought&limit=24 (platform may list several, comma-separated)
    // Kept for 60 s (readThrough), keyed only on the cleaned-up platforms, sort and limit, so other query text
    // and the order of the parameters or platforms can't get around it.
    if (request.method === 'GET' && path === '/api/builds') {
      const platform = url.searchParams.get('platform');
      // Own keys only: `constructor` or `__proto__` would find Object's built-ins. A whole number of builds.
      const asked = url.searchParams.get('sort') ?? 'top';
      const sortKey = Object.hasOwn(SORTS, asked) ? asked : 'top';
      const sort = SORTS[sortKey];
      const limit = Math.min(Math.max(Math.trunc(Number(url.searchParams.get('limit')) || 24), 1), 60);
      const wanted = platform ? [...new Set(platform.split(',').filter(isPlatform).map(canonical))].sort() : [];
      if (platform && !wanted.length) return json({ builds: [] }, 200, origin);
      const key = `${url.origin}/__read-cache/v1/builds?platform=${wanted.join(',')}&sort=${sortKey}&limit=${limit}`;
      const text = await readThrough(key, now, ctx, async () => {
        const ids = wanted.length ? wanted.flatMap(idsFor) : null;
        const where = ids ? `WHERE hidden = 0 AND platform IN (${ids.map(() => '?').join(', ')})` : `WHERE hidden = 0 AND platform IN (${LIVE_PLATFORMS})`;
        const stmt = db.prepare(`SELECT * FROM builds ${where} ORDER BY ${sort} LIMIT ${limit}`);
        const { results } = await (ids ? stmt.bind(...ids) : stmt).all();
        return JSON.stringify({ builds: results.map(toBuild) });
      });
      return jsonText(text, 200, origin);
    }

    // GET /api/featured: the week's best, by votes plus half-weight buy clicks in the last 7 days. Kept for 60 s,
    // whatever the query.
    if (request.method === 'GET' && path === '/api/featured') {
      const text = await readThrough(`${url.origin}/__read-cache/v1/featured`, now, ctx, async () => {
        const since = now - WEEK;
        const { results } = await db.prepare(
          `SELECT b.*,
             (SELECT COUNT(*) FROM votes v WHERE v.build_id = b.id AND v.created_at > ?1)
             + 0.5 * (SELECT COUNT(*) FROM clicks c WHERE c.build_id = b.id AND c.day > ?2) AS score
           FROM builds b WHERE b.hidden = 0 AND b.platform IN (${LIVE_PLATFORMS}) ORDER BY score DESC, b.votes DESC LIMIT 3`,
        ).bind(since, Math.floor(since / DAY)).all();
        return JSON.stringify({ builds: results.filter((r) => r.score > 0).map(toBuild) });
      });
      return jsonText(text, 200, origin);
    }

    // GET /api/builds/:id
    const one = path.match(/^\/api\/builds\/([a-z0-9]+)$/);
    if (request.method === 'GET' && one) {
      const row = await db.prepare(`SELECT * FROM builds WHERE id = ? AND hidden = 0 AND platform IN (${LIVE_PLATFORMS})`).bind(one[1]).first();
      return row ? json({ build: toBuild(row) }, 200, origin) : json({ error: 'Not found' }, 404, origin);
    }

    // POST /api/builds { platform, name, note, parts }
    if (request.method === 'POST' && path === '/api/builds') {
      const body = await request.json().catch(() => null);
      const platform = canonical(body?.platform);
      const name = cleanText(body?.name, 60);
      const note = cleanText(body?.note, 280);
      const parts = Array.isArray(body?.parts) ? body.parts : [];
      if (!PLATFORM_IDS.includes(platform)) return json({ error: 'Unknown platform' }, 400, origin);
      if (name.length < 3) return json({ error: 'Give the build a name of at least 3 characters.' }, 400, origin);
      if (parts.length < 3 || parts.length > MAX_PARTS || !parts.every((p) => typeof p === 'string' && PART_ID.test(p)))
        return json({ error: 'That parts list is not valid.' }, 400, origin);
      const who = await visitorHash(request, salt);
      const stored = JSON.stringify([...new Set(parts)]);
      // One query for both: today's count, and the same visitor's visible build with this platform, name, note and
      // parts from the last 10 minutes. A repeat (a double tap, a retry) gets that build back, even at the daily limit.
      const recent = await db.prepare(
        `SELECT COUNT(*) AS n,
           (SELECT id FROM builds WHERE ip_hash = ?1 AND created_at > ?3 AND hidden = 0 AND platform = ?4 AND parts = ?5 AND name = ?6 AND note = ?7
            ORDER BY created_at DESC LIMIT 1) AS same
         FROM builds WHERE ip_hash = ?1 AND created_at > ?2`,
      ).bind(who, now - DAY, now - REPEAT_WINDOW, platform, stored, name, note).first();
      if (recent.same) {
        const row = await db.prepare('SELECT * FROM builds WHERE id = ?').bind(recent.same).first();
        if (row) return json({ build: toBuild(row) }, 200, origin);
      }
      if (recent.n >= MAX_SHARES_PER_DAY) return json({ error: 'You have shared a lot of builds today. Try again tomorrow.' }, 429, origin);
      const id = newBuildId();
      await db.prepare('INSERT INTO builds (id, platform, name, note, parts, created_at, ip_hash) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(id, platform, name, note, stored, now, who).run();
      const row = await db.prepare('SELECT * FROM builds WHERE id = ?').bind(id).first();
      return json({ build: toBuild(row) }, 201, origin);
    }

    // POST /api/builds/:id/vote | /unvote | /click | /report
    const act = path.match(/^\/api\/builds\/([a-z0-9]+)\/(vote|unvote|click|report)$/);
    if (request.method === 'POST' && act) {
      const [, id, action] = act;
      if (!BUILD_ID.test(id)) return json({ error: 'Not found' }, 404, origin);
      const exists = await db.prepare('SELECT id FROM builds WHERE id = ? AND hidden = 0').bind(id).first();
      if (!exists) return json({ error: 'Not found' }, 404, origin);
      const who = await visitorHash(request, salt);
      if (action === 'vote') {
        const r = await db.prepare('INSERT OR IGNORE INTO votes (build_id, voter, created_at) VALUES (?, ?, ?)').bind(id, who, now).run();
        if (r.meta.changes) await db.prepare('UPDATE builds SET votes = votes + 1 WHERE id = ?').bind(id).run();
      } else if (action === 'unvote') {
        const r = await db.prepare('DELETE FROM votes WHERE build_id = ? AND voter = ?').bind(id, who).run();
        if (r.meta.changes) await db.prepare('UPDATE builds SET votes = MAX(votes - 1, 0) WHERE id = ?').bind(id).run();
      } else if (action === 'click') {
        const r = await db.prepare('INSERT OR IGNORE INTO clicks (build_id, voter, day) VALUES (?, ?, ?)').bind(id, who, Math.floor(now / DAY)).run();
        if (r.meta.changes) await db.prepare('UPDATE builds SET clicks = clicks + 1 WHERE id = ?').bind(id).run();
      } else {
        const net = await networkHash(request, salt);
        const r = await db.prepare('INSERT OR IGNORE INTO reports (build_id, voter) VALUES (?, ?)').bind(id, net).run();
        if (r.meta.changes) await db.prepare(`UPDATE builds SET reports = reports + 1, hidden = CASE WHEN reports + 1 >= ${HIDE_AFTER_REPORTS} AND reports + 1 >= votes THEN 1 ELSE hidden END WHERE id = ?`).bind(id).run();
      }
      const row = await db.prepare('SELECT * FROM builds WHERE id = ?').bind(id).first();
      return json({ build: toBuild(row), hidden: !!row.hidden }, 200, origin);
    }

    const wait = (p) => (ctx?.waitUntil ? ctx.waitUntil(p) : p);
    const alerts = await alertsRoute(request, env, { path, url, now, salt, wait, json: (d, s) => json(d, s, origin), noContent: () => new Response(null, { status: 204, headers: cors(origin) }), who: () => visitorHash(request, salt) });
    if (alerts) return alerts;

    // POST /api/feedback { message, email, page }
    const feedback = await feedbackRoute(request, env, { path, now, json: (d, s) => json(d, s, origin), who: () => visitorHash(request, salt) });
    if (feedback) return feedback;

    return json({ error: 'Not found' }, 404, origin);
  } catch (err) {
    console.error(errorText(err));
    return json({ error: 'Something went wrong. Please try again.' }, 500, origin);
  }
}
