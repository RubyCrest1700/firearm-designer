import { PLATFORMS } from './data';
import { productKey } from './data/helpers';
import type { Part, Platform } from './types';

/**
 * Finding a part the builder already owns. They can type what's on the box (brand, model, a part number or a
 * spec like "RMR cut"), or paste the product link from any store we track, which finds the exact part. Typed words
 * are matched as typed first; plurals, a few short names and the platform's own name widen the search after that. Only
 * when none of that finds anything, a word with one wrong letter is read as the word it is one letter off (see misspelt).
 */

export interface Found { part: Part; platform: Platform; byLink: boolean }

/** The most typed text the word search reads; anything after it is ignored. No part's name and number come near it. */
export const QUERY_MAX = 200;
/** The longest pasted link that is looked up. A longer one finds nothing. */
export const LINK_MAX = 2000;

/**
 * Query parameters that only say where a visitor came from (our own "View" links add utm_source and utm_medium). They
 * never pick a product, even if a tracked link carries one. Any other parameter counts only where the tracked links
 * for that page use it (see byLink), so this list need not be complete.
 */
const TRACKING = /^(utm_.*|gclid|fbclid|msclkid|mc_cid|mc_eid|srsltid)$/i;

/**
 * A product link in the two parts that are compared. `path` is the host and path alone, so http or https, a leading
 * "www." and a trailing slash don't matter. `params` are its query parameters with tracking codes left out. The
 * fragment is ignored.
 */
interface Link { path: string; params: [string, string][] }

function parseLink(raw: string): Link | null {
  try {
    const u = new URL(raw.trim());
    return { path: (u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/+$/, '')).toLowerCase(), params: [...u.searchParams].filter(([k]) => !TRACKING.test(k)) };
  } catch {
    return null;
  }
}

/** A link's values for the named parameters, in a fixed order, so the order they were written in doesn't matter. */
const valuesFor = (link: Link, names: Set<string>) =>
  link.params.filter(([k]) => names.has(k)).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).sort().join('&');

/**
 * The parts a pasted product link names. The host and path pick the store page. A parameter on the pasted link counts
 * only when a tracked link for that page uses a parameter of that name (Brownells' ?sku=); every other one is ignored,
 * so an advert or referral code we have never seen can't hide the part. Where no tracked link for the page has a
 * parameter, every part tracked there is found. Where some do, the pasted link finds the parts whose link has the same
 * values; if none has, the page finds its parts only when they are a single product (a main copy and its copies), and
 * otherwise nothing rather than the wrong part.
 */
function byLink(pasted: Link): Found[] {
  const onPage: { found: Found; links: Link[] }[] = [];
  for (const platform of PLATFORMS)
    for (const part of platform.parts) {
      const links = part.offers.flatMap((o) => { const l = o.url ? parseLink(o.url) : null; return l && l.path === pasted.path ? [l] : []; });
      if (links.length) onPage.push({ found: { part, platform, byLink: true }, links });
    }
  const names = new Set(onPage.flatMap((x) => x.links.flatMap((l) => l.params.map(([k]) => k))));
  const wanted = valuesFor(pasted, names);
  const same = onPage.filter((x) => x.links.some((l) => valuesFor(l, names) === wanted));
  if (same.length) return same.map((x) => x.found);
  return new Set(onPage.map((x) => productKey(x.found.part))).size <= 1 ? onPage.map((x) => x.found) : [];
}

/**
 * A fully quoted query without its quotes: "glock 19" is glock 19, so its closing quote need not be an inch mark.
 * Only when no quote of that kind is inside: in "16" barrel" the first mark is a real one, and the query is read as
 * typed, which already ignores a quote that follows no number. Null when the query is not quoted.
 */
function unquoted(s: string): string | null {
  const m = /^(?:["“”]([^"“”]*)["“”]|['‘’]([^'‘’]*)['‘’])$/.exec(s.trim());
  return m ? (m[1] ?? m[2]).trim() : null;
}

/** The mark a length in inches is kept under while matching, in the query and in the part's text alike. */
const INCH = '″';
/*
 * Three ways to read a length, widest first. Each starts at a number that is not part of a fraction or a longer
 * figure (the 16 in 1-7/16" is left alone) and has at most 4 digits and 3 decimal places, so no input can make the
 * pattern slow. Curly and double-prime marks are turned into a straight one first, so the three marks read alike.
 */
/** A number and an inch mark (16", 16 "). The only form read in a part's own text. */
const MARK = /(^|[^\d./])(\d{1,4}(?:\.\d{1,3})?|\.\d{1,3})\s*"/g;
/** The same, and "inch" or "inches", or "in" written against the number (16 inch, 16-inch, 16in, 16in.). */
const ATTACHED = /(^|[^\d./])(\d{1,4}(?:\.\d{1,3})?|\.\d{1,3})(?:\s*"|\s*-?\s*inch(?:es)?\.?(?![a-z0-9])|in\.?(?![a-z0-9]))/g;
/** The same, and "in" after a space or dash too (16 in, 16-in), which can also be the plain word "in". */
const SPACED = /(^|[^\d./])(\d{1,4}(?:\.\d{1,3})?|\.\d{1,3})(?:\s*"|\s*-?\s*(?:inch(?:es)?|in)\.?(?![a-z0-9]))/g;

/**
 * Lower-case text with the lengths in inches that `form` reads written one way: 16", 16 ", 16” and 16″ always become
 * 16″ (and 10.3" becomes 10.3″); in a query 16in, 16 in, 16in., 16 inch, 16-inch and 16 inches do too. An "in" that
 * doesn't follow a number (Drop-In, built in) is left alone.
 */
function inches(s: string, form: RegExp): string {
  return s.toLowerCase().replace(/[”″]/g, '"').replace(form, (_, before: string, n: string) => `${before}${parseFloat(n)}${INCH} `);
}

const words = (s: string) => s.split(/[^a-z0-9.″]+/).filter(Boolean);
/** The lengths in normalised text: 16″, 10.3″. */
const lengths = (s: string): string[] => s.match(/[\d.]+″/g) ?? [];
const isLength = (w: string) => /^[\d.]+″$/.test(w);
/**
 * How well text carries a typed length: 2 for the whole figure (6" is not 16"), 1 when the length was typed with a
 * decimal and starts a longer figure (4.6" for 4.61"), 0 when it isn't there.
 */
function lengthFit(text: string, w: string): number {
  const all = lengths(text);
  if (all.includes(w)) return 2;
  return w.includes('.') && all.some((l) => l.startsWith(w.slice(0, -1))) ? 1 : 0;
}

/**
 * A part's text as the search reads it. Only a marked length (16") is read as one: "in" or "inch" inside a part's own
 * name, specs or part number stays as written, so "Glock 19 in FDE" is not 19 inches and BAR16IN556 typed bare is still found. Typed with its dashes and no brand,
 * such a part number is read as a length first and is only found when no part matches that length.
 */
function haystack(platform: Platform, part: Part): string {
  const slot = platform.slots.find((s) => s.id === part.slot)?.name ?? '';
  return inches([part.brand, part.name, slot, part.mpn ?? '', ...part.specs].join(' '), MARK);
}

/** A part's own text, read once for a search: all of it, the same without dashes and spaces, and its brand and name alone. */
interface Text { hay: string; compact: string; named: string }

function textOf(platform: Platform, part: Part): Text {
  const hay = haystack(platform, part);
  return { hay, compact: hay.replace(/[^a-z0-9]/g, ''), named: `${part.brand} ${part.name}`.toLowerCase() };
}

/** How well a part's own text carries one typed word, as typed: 0 when it doesn't. Brand and name hits count double. */
function wordFit(t: Text, w: string): number {
  if (isLength(w)) {
    const inName = lengthFit(inches(t.named, MARK), w);
    const fit = inName || lengthFit(t.hay, w);
    if (!fit) return 0;
    // The exact figure comes before a longer one it starts (9.2" before 9.25"), without moving anything else.
    return (inName ? 2 : 1) - (fit === 1 ? 0.01 : 0);
  }
  if (t.hay.includes(w)) return t.named.includes(w) ? 2 : 1;
  // Part numbers are typed with or without dashes and spaces.
  const bare = w.replace(/[^a-z0-9]/g, '');
  return bare.length >= 3 && t.compact.includes(bare) ? 1 : 0;
}

/** Every query word appears, as typed, in the part's brand, name, slot, part number or specs. Brand and name hits rank first. */
function score(t: Text, q: string[]): number {
  let total = 0;
  for (const w of q) {
    const fit = wordFit(t, w);
    if (!fit) return 0;
    total += fit;
  }
  return total;
}

/**
 * The singular forms a typed plural may stand for: triggers is trigger, boxes is box, batteries is battery. Only a
 * word of letters, four or more, that ends in one s (not glass), so a part number or a model like 19s is left alone.
 */
function singulars(w: string): string[] {
  if (!/^[a-z]{3,}s$/.test(w) || w.endsWith('ss')) return [];
  const out = [w.slice(0, -1)];
  if (/(?:s|x|z|ch|sh)es$/.test(w)) out.push(w.slice(0, -2));
  if (w.endsWith('ies')) out.push(`${w.slice(0, -3)}y`);
  return out;
}

/**
 * Short names builders type for something the catalog calls by another name. Kept short on purpose: add one only when
 * it is plainly the same thing and names something already in the catalog. Nothing here for "brace" (the owner's
 * decision): it finds the parts whose own text or slot name says it (the AR-9 slot is "Stock or brace"), as before.
 */
const ALIASES: { typed: string[]; fits: (part: Part) => boolean }[] = [
  { typed: ['red', 'dot'], fits: (part) => part.slot === 'optic' },
  { typed: ['dot'], fits: (part) => part.slot === 'optic' },
  { typed: ['bcm'], fits: (part) => part.brand === 'Bravo Company' },
];

/**
 * The names a part is also found under: its platform's, or on a platform with models (the Glock 17, 19 and 26 share
 * one builder) the names and short names of the models that list it, so "glock 19 barrel" is not every barrel there.
 */
function namesOf(platform: Platform, part: Part): string[] {
  const names = platform.models ? platform.models.filter((m) => !m.parts || m.parts(part)).flatMap((m) => [m.name, m.short]) : [platform.name];
  return names.map((n) => n.toLowerCase());
}

/** A bare number or a single letter. In a name it says too little alone: the 15 of AR-15, the s of S&W. */
const lone = (w: string) => w.length === 1 || /^[\d.]+$/.test(w);

/**
 * True when the typed word at `i` names the part's platform or model: a whole word of one of its names (or that word's
 * plural), or a whole name run together (ar15, glock19; never a start of one). A bare number or single letter counts
 * only beside another word of the same name ("ar 15", "glock 19"), so "15 handguard" is still a 15 and not the AR-15.
 */
function inName(names: string[], q: string[], i: number): boolean {
  const forms = [q[i], ...singulars(q[i])];
  const near = [q[i - 1], q[i + 1]].flatMap((w) => (w === undefined ? [] : [w, ...singulars(w)])).filter((w) => !lone(w));
  const bare = q[i].replace(/[^a-z0-9]/g, '');
  return names.some((n) => {
    if (!lone(q[i]) && bare.length >= 3 && n.replace(/[^a-z0-9]/g, '') === bare) return true;
    const inside = words(n);
    return forms.some((f) => inside.includes(f) && (!lone(f) || near.some((w) => inside.includes(w))));
  });
}

/**
 * Words that get no wider read at all: a query with one of them finds exactly the parts that carry every word as
 * typed, in their own text or slot name (the AR-9 slot is "Stock or brace"), as it always did. This is the owner's
 * decision: the search must not offer anything as a brace beyond that. That is any word that starts with "brac" (the
 * word typed part way) or has "brace" anywhere in it (braces, or run into another word as in "stockorbrace"), with any
 * punctuation against it; ask the owner before widening or narrowing this.
 */
const neverWider = (w: string) => {
  // The words keep a dot (5.56, .308), so the check reads letters and digits only: "brace." and ".braces" count too.
  const bare = w.replace(/[^a-z0-9]/g, '');
  return bare.startsWith('brac') || bare.includes('brace');
};

/** A typed word the misspelt read may take as one letter off: five letters or more and nothing else, so never a number, length or part number. */
const misspellable = (w: string) => /^[a-z]{5,}$/.test(w);

/** True when a and b differ by one letter left out, added or changed, or by two neighbouring letters swapped. */
function oneOff(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  return long.slice(i + 1) === short.slice(i);
}

/**
 * True when the word, or a word one letter off it (brase, breace, braec, and also bravo and brake), is one neverWider
 * covers. Such a word is only ever read as typed, so a mistyped brace can't find anything the typed one doesn't (owner's
 * decision); the other words beside it may still be misspelt ("bravo compny", "muzle brake").
 */
function nearNeverWider(w: string): boolean {
  const bare = w.replace(/[^a-z0-9]/g, '');
  if (neverWider(bare)) return true;
  const at = (i: number, put: string, skip: number) => neverWider(bare.slice(0, i) + put + bare.slice(i + skip));
  for (let i = 0; i <= bare.length; i += 1) {
    if (i < bare.length && at(i, '', 1)) return true;
    if (i + 1 < bare.length && at(i, bare[i + 1] + bare[i], 2)) return true;
    for (const c of 'abcdefghijklmnopqrstuvwxyz') if (at(i, c, 0) || (i < bare.length && at(i, c, 1))) return true;
  }
  return false;
}

/**
 * The whole words of a name a misspelt word may stand for: five letters or more like the typed word (so "glass" is not
 * read as a part's "Glas"), letters only, and never one with "brac" in it (brace).
 */
const misspeltTargets = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => misspellable(w) && !w.includes('brac'));

/**
 * The misspelt read of one part: every word carries as typed, or is one of the `loose` words (see misspelt) one letter
 * off a whole word of the part's brand, name (counting double, as typed hits do) or slot name. Specs and part numbers
 * are never read so. A part marked as a brace, or whose text says brace anywhere (the AR-9 "Stock or brace" slot
 * included), is never found this way.
 */
function misspeltScore(platform: Platform, part: Part, t: Text, q: string[], loose: Set<string>): number {
  if (part.attrs.brace || t.hay.includes('brac')) return 0;
  let named: string[] | undefined;
  let slot: string[] | undefined;
  let total = 0;
  for (const w of q) {
    const typed = wordFit(t, w);
    if (typed) { total += typed; continue; }
    if (!loose.has(w)) return 0;
    named ??= misspeltTargets(t.named);
    slot ??= misspeltTargets(platform.slots.find((s) => s.id === part.slot)?.name ?? '');
    if (named.some((o) => oneOff(w, o))) total += 2;
    else if (slot.some((o) => oneOff(w, o))) total += 1;
    else return 0;
  }
  return total;
}

/**
 * The wider read, for a part that does not carry every word as typed. A word it lacks may be a short name (red dot,
 * bcm), a plural of a whole word in its text (triggers for "Trigger group"; never "len" for "length"), or a whole word
 * of its platform or model name (see inName). A length is never widened. These parts are listed after the ones that
 * carry every word as typed, so nothing that was found before moves down.
 */
function wideScore(platform: Platform, part: Part, t: Text, q: string[]): number {
  let own: string[] | undefined;
  let names: string[] | undefined;
  let total = 0;
  for (let i = 0; i < q.length; ) {
    const typed = wordFit(t, q[i]);
    if (typed) { total += typed; i += 1; continue; }
    if (isLength(q[i])) return 0;
    const alias = ALIASES.find((a) => a.typed.every((word, k) => q[i + k] === word || (q[i + k] !== undefined && singulars(q[i + k]).includes(word))) && a.fits(part));
    if (alias) { total += 1; i += alias.typed.length; continue; }
    const w = q[i];
    const one = singulars(w);
    own ??= words(t.hay);
    if (one.some((s) => own!.includes(s))) total += one.some((s) => words(t.named).includes(s)) ? 2 : 1;
    else {
      names ??= namesOf(platform, part);
      if (inName(names, q, i)) total += 1;
      else return 0;
    }
    i += 1;
  }
  return total;
}

/** Parts on `platform` that match, best first. Other platforms' matches come back separately. */
export function findParts(query: string, platform: Platform): { here: Found[]; elsewhere: Found[] } {
  const text = query.trim();
  if (isLink(text)) {
    if (text.length > LINK_MAX) return { here: [], elsewhere: [] };
    const link = parseLink(text);
    if (link) {
      const hits = byLink(link);
      return { here: hits.filter((h) => h.platform.id === platform.id), elsewhere: hits.filter((h) => h.platform.id !== platform.id) };
    }
  }
  const typed = text.slice(0, QUERY_MAX);
  const asTyped = search(typed, platform);
  const inner = unquoted(typed);
  let found = asTyped.found;
  if (inner !== null && asTyped.wider) {
    // A fully quoted query ("glock 19") is also read without its quotes, so its closing quote need not be an inch mark.
    // What the query finds as typed stays first, as it always was; what the unquoted read adds comes after it.
    const bare = search(inner, platform).found;
    const lists = asTyped.typed ? [asTyped.found, bare] : [bare, asTyped.found];
    const here = [...new Map(lists.flatMap((l) => l.here).map((f) => [f.part.id, f])).values()];
    const shown = new Set(here.map((h) => `${h.part.brand} ${h.part.name}`));
    const elsewhere = [...new Map(lists.flatMap((l) => l.elsewhere).map((f) => [`${f.platform.id} ${f.part.id}`, f])).values()].filter((h) => !shown.has(`${h.part.brand} ${h.part.name}`));
    found = { here, elsewhere };
  }
  return found.here.length || found.elsewhere.length ? found : misspelt(inner ?? typed, platform);
}

/**
 * The last read, only for a query nothing else finds anywhere, so no search that finds something changes. Every word
 * must still match: as typed, or for a loose word (five letters or more, letters only, not one letter off a brace word:
 * see nearNeverWider), one letter off a whole word of a part's brand, name or slot name (glcok slide, holosn 507,
 * trjicon rmr). Nothing at all for a query with a brace word in it (see neverWider).
 */
function misspelt(s: string, platform: Platform): { here: Found[]; elsewhere: Found[] } {
  const reads = readsOf(s);
  if (!reads.some((q) => q.some(neverWider)))
    for (const q of reads) {
      const loose = new Set(q.filter((w) => misspellable(w) && !nearNeverWider(w)));
      if (!loose.size) continue;
      const found = byWords(q, platform, 'misspelt', loose);
      if (found.here.length || found.elsewhere.length) return found;
    }
  return { here: [], elsewhere: [] };
}

/** The ways typed text is read, one list of words each, without repeats: see search. */
function readsOf(s: string): string[][] {
  const reads: string[][] = [];
  for (const form of [SPACED, ATTACHED, MARK]) {
    const q = words(inches(s, form));
    if (!reads.some((r) => r.join(' ') === q.join(' '))) reads.push(q);
  }
  return reads;
}

/**
 * One reading of typed words. `typed` says the parts were found with every word as typed; `wider` is false for a query
 * that is never widened (see neverWider).
 */
function search(s: string, platform: Platform): { found: { here: Found[]; elsewhere: Found[] }; typed: boolean; wider: boolean } {
  // "19 in black" reads as a 19" length first. When nothing has that length, "in" is taken as the plain word it may be,
  // and last the text is read as typed, for a part whose own name or number says "16 inch" or "16IN".
  const reads = readsOf(s);
  const wider = !reads.some((q) => q.some(neverWider));
  // Every read is tried with the words as typed before any is tried with the wider read (plurals, short names, platform
  // names). A read that finds parts as typed lists them first, as it always has, and the wider read's parts after them.
  for (const q of reads) {
    const found = byWords(q, platform, 'typed');
    if (found.here.length || found.elsewhere.length) return { found: wider ? byWords(q, platform, 'wide') : found, typed: true, wider };
  }
  if (wider)
    for (const q of reads) {
      const found = byWords(q, platform, 'wide');
      if (found.here.length || found.elsewhere.length) return { found, typed: false, wider };
    }
  return { found: { here: [], elsewhere: [] }, typed: false, wider };
}

/**
 * Parts carrying the words: as typed; as typed, then the wider read after them; or by the misspelt read alone, where
 * only the `loose` words may be one letter off.
 */
function byWords(q: string[], platform: Platform, how: 'typed' | 'wide' | 'misspelt', loose = new Set<string>()): { here: Found[]; elsewhere: Found[] } {
  if (!q.length) return { here: [], elsewhere: [] };
  const rank = (p: Platform) => {
    const read = p.parts.map((part) => { const t = textOf(p, part); return { part, platform: p, byLink: false, t, s: how === 'misspelt' ? misspeltScore(p, part, t, q, loose) : score(t, q) }; });
    const best = (list: typeof read) => list.filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map(({ t: _, ...found }) => found);
    const typed = best(read);
    return how === 'wide' ? [...typed, ...best(read.filter((x) => x.s === 0).map((x) => ({ ...x, s: wideScore(p, x.part, x.t, q) })))] : typed;
  };
  const here = rank(platform);
  // Glock frames, slides and many accessories are listed under each model, so only count other platforms' parts we don't already show.
  const shown = new Set(here.map((h) => `${h.part.brand} ${h.part.name}`));
  const elsewhere = PLATFORMS.filter((p) => p.id !== platform.id).flatMap(rank).filter((h) => !shown.has(`${h.part.brand} ${h.part.name}`));
  return { here, elsewhere };
}

/** True when the text looks like a link but no store we track has that product page. */
export const isLink = (query: string) => /^https?:\/\//i.test(query.trim());
