// Interface audit for check-data (scripts/check-presets.ts). For every pair of parts that meet at a measured interface,
// the platform's rules must report a conflict exactly when this file's own statement of the interface says they don't
// fit. Every combination is tried. A second check makes sure each part carries the values those rules read, from the
// known set, since several rules pass silently when a value is missing (ar10.ts reads `part.attrs.family &&`).
// It reads only what it is given: part attrs and the platform's rules. It imports no data file, so a nightly price
// update can never change its result (scripts/unit.test.ts checks both).
import { issuesFor, presetSelection, toBuild } from '../src/engine';
import type { Part, Platform } from '../src/types';

export interface Iface {
  platform: string;
  a: string;
  b: string;
  /** What meets, for the report. */
  label: string;
  /** Whether a part in slot a and a part in slot b should be a hard conflict. */
  conflict: (a: Part, b: Part) => boolean;
}

/** A plain measured interface: the two values must be the same. */
const eq = (platform: string, a: string, ka: string, b: string, kb: string): Iface =>
  ({ platform, a, b, label: `${a}.${ka} = ${b}.${kb}`, conflict: (x, y) => String(x.attrs[ka]) !== String(y.attrs[kb]) });

// AR-10: DPMS uppers come high or low profile; both are the DPMS family. Armalite is its own family.
const AR10_FAMILY: Record<string, string> = { 'dpms-high': 'DPMS', 'dpms-low': 'DPMS', armalite: 'Armalite' };
const ar10Family = (p: Part) => AR10_FAMILY[String(p.attrs.pattern)];
const AR10_FAMILIES = ['DPMS', 'Armalite'];
// Glock 9mm frames: Gen5 frames take Gen5 trigger parts, Gen3 and Gen4 frames the Gen3/4 parts.
const GLOCK_FCG: Record<string, string> = { gen3: 'Gen3/4', gen4: 'Gen3/4', gen5: 'Gen5' };
// P320: the grip module's dust cover length, and the slide lengths in order.
const P320_DUST: Record<string, string> = { full: 'full', carry: 'compact', compact: 'compact', subcompact: 'subcompact' };
const P320_LEN: Record<string, number> = { subcompact: 1, compact: 2, full: 3 };
const P320_CALIBERS = ['9mm', '.45 ACP'];
// AR-9 lowers' last-round hold-open designs (the bolts list which they work with).
const AR9_LRBHO = ['psa', 'aero', 'nfa', 'fm', 'jp'];
const AR_GAS = ['pistol', 'carbine', 'midlength', 'rifle'];
const AR_TUBES = ['carbine', 'a5', 'rifle'];

export const IFACES: Iface[] = [
  eq('ar15', 'barrel', 'thread', 'muzzle', 'thread'),
  eq('ar15', 'barrel', 'journal', 'gasblock', 'journal'),
  eq('ar15', 'barrel', 'gas', 'gastube', 'length'),
  eq('ar15', 'barrel', 'bolt', 'bcg', 'bolt'),
  eq('ar10', 'barrel', 'thread', 'muzzle', 'thread'),
  eq('ar9', 'lower', 'mag', 'mag', 'family'),
  eq('ar10', 'barrel', 'journal', 'gasblock', 'journal'),
  eq('ar10', 'barrel', 'gas', 'gastube', 'length'),
  eq('glock9', 'barrel', 'thread', 'muzzle', 'thread'),
  eq('glock9', 'slide', 'family', 'barrel', 'family'),
  eq('glock9', 'slide', 'bbl', 'barrel', 'len'),
  eq('glock9', 'slide', 'family', 'spk', 'family'),
  eq('glock9', 'slide', 'rsa', 'rsa', 'rsa'),
  eq('glock43x', 'slide', 'len', 'barrel', 'len'),
  eq('p320', 'slide', 'length', 'barrel', 'length'),
  eq('p320', 'slide', 'caliber', 'barrel', 'caliber'),
  eq('p320', 'slide', 'length', 'spring', 'length'),
  eq('glock20', 'barrel', 'thread', 'muzzle', 'thread'),
  eq('glock20', 'slide', 'cal', 'barrel', 'cal'),
  eq('glock20', 'slide', 'rsa', 'rsa', 'rsa'),
  eq('glock20', 'slide', 'cal', 'mag', 'cal'),
  eq('p365', 'slide', 'barrelLen', 'barrel', 'len'),
  eq('p365', 'slide', 'springLen', 'spring', 'len'),
  eq('mp2', 'slide', 'size', 'barrel', 'size'),
  eq('mp2', 'slide', 'size', 'rsa', 'size'),
  eq('mp2', 'barrel', 'thread', 'muzzle', 'thread'),
  eq('hellcat', 'slide', 'size', 'barrel', 'size'),
  eq('hellcat', 'slide', 'size', 'rsa', 'size'),
  eq('hellcat', 'barrel', 'thread', 'muzzle', 'thread'),
  // AR-10 pattern rules (ar10.ts rules()). Same family, different profile, is a warning, not a conflict.
  { platform: 'ar10', a: 'lower', b: 'upper', label: 'lower and upper pattern family', conflict: (l, u) => ar10Family(l) !== ar10Family(u) },
  { platform: 'ar10', a: 'lower', b: 'lpk', label: 'lower pattern family = parts kit family', conflict: (l, k) => ar10Family(l) !== k.attrs.family },
  { platform: 'ar10', a: 'upper', b: 'handguard', label: 'upper and handguard pattern family', conflict: (u, h) => ar10Family(u) !== ar10Family(h) },
  { platform: 'ar10', a: 'upper', b: 'barrel', label: 'upper pattern family = barrel family', conflict: (u, x) => ar10Family(u) !== x.attrs.family },
  { platform: 'ar10', a: 'upper', b: 'bcg', label: 'upper pattern family = BCG family', conflict: (u, x) => ar10Family(u) !== x.attrs.family },
  { platform: 'ar10', a: 'upper', b: 'gastube', label: 'upper pattern family = gas tube family', conflict: (u, x) => ar10Family(u) !== x.attrs.family },
  { platform: 'ar10', a: 'upper', b: 'charging', label: 'upper pattern family = charging handle family', conflict: (u, x) => ar10Family(u) !== x.attrs.family },
  { platform: 'ar10', a: 'lower', b: 'mag', label: 'lower takes SR-25 magazines', conflict: (_l, m) => m.attrs.family !== 'SR-25' },
  // AR-9 (ar9.ts rules()): the EPC-9 lower needs Aero's EPC kit; any other lower takes either kit (the EPC kit on
  // another lower is a warning).
  { platform: 'ar9', a: 'lower', b: 'lpk', label: 'EPC-9 lower needs the EPC parts kit', conflict: (l, k) => l.attrs.lrbho === 'aero' && k.attrs.epc !== true },
  eq('ar9', 'barrel', 'thread', 'muzzle', 'thread'),
  // AR-15 (ar15.ts rules()): free-float rails need a low-profile gas block, drop-in handguards the A2 front sight base
  // and the barrel's gas length; the stock must fit the buffer kit's tube.
  { platform: 'ar15', a: 'handguard', b: 'gasblock', label: 'free-float rail with low gas block, drop-in with A2 base', conflict: (h, g) => (h.attrs.freeFloat === true ? g.attrs.profile === 'fsb' : g.attrs.profile === 'low') },
  { platform: 'ar15', a: 'handguard', b: 'barrel', label: 'drop-in handguard length = barrel gas length', conflict: (h, x) => h.attrs.freeFloat !== true && h.attrs.dropIn !== x.attrs.gas },
  { platform: 'ar15', a: 'stock', b: 'buffer', label: 'stock fits the buffer tube', conflict: (s, x) => !(Array.isArray(s.attrs.fits) && s.attrs.fits.includes(String(x.attrs.tube))) },
  // Glock 9mm (glock.ts rules()): trigger and frame parts follow the frame generation.
  { platform: 'glock9', a: 'frame', b: 'fcg', label: 'frame generation = trigger parts family', conflict: (f, t) => GLOCK_FCG[String(f.attrs.gen)] !== t.attrs.family },
  // Glock 20/21 (glocklarge.ts rules()): a Gen4 slide doesn't fit a Gen3 frame; a Gen3 slide fits a Gen4 frame.
  { platform: 'glock20', a: 'frame', b: 'slide', label: 'Gen4 slide on a Gen3 frame', conflict: (f, s) => f.attrs.gen === 'gen3' && s.attrs.gen === 'gen4' },
  // P320 (p320.ts rules()): the grip's dust cover can't stick out past the slide, .45 slides need the .45 grip, and the
  // magazine's caliber must be the slide's.
  {
    platform: 'p320', a: 'grip', b: 'slide', label: 'grip dust cover within the slide, .45 grip for a .45 slide',
    conflict: (g, s) => P320_LEN[P320_DUST[String(g.attrs.size)]] > P320_LEN[String(s.attrs.length)] || (g.attrs.caliber === '45') !== (s.attrs.caliber === '.45 ACP'),
  },
  eq('p320', 'slide', 'caliber', 'mag', 'caliber'),
];

/** A few conflicts outside the plain interfaces above, for the pairs they join. */
function extraConflict(platform: string, sa: string, sb: string, a: Part, b: Part): boolean {
  if (platform === 'p365' && sa === 'slide' && sb === 'barrel' && !!a.attrs.comp && !!b.attrs.threaded) return true; // a comp slide can't clear a threaded barrel
  if (sa === 'barrel' && sb === 'muzzle' && (b.attrs.bore as number) < (a.attrs.bullet as number)) return true; // device bore smaller than the bullet
  return false;
}

export interface Need {
  platform: string;
  slot: string;
  attr: string;
  /** The values allowed, for the report. */
  what: string;
  ok: (value: unknown, part: Part) => boolean;
}
const oneOf = (platform: string, slot: string, attr: string, values: string[]): Need =>
  ({ platform, slot, attr, what: `one of ${values.join(', ')}`, ok: (v) => typeof v === 'string' && values.includes(v) });
const isBoolean = (platform: string, slot: string, attr: string): Need =>
  ({ platform, slot, attr, what: 'true or false', ok: (v) => typeof v === 'boolean' });

/**
 * Values the rules read where a missing or unknown value would pass silently (or crash the rule) instead of showing
 * as a conflict. The plain equal-value interfaces need no entry: a missing value there conflicts with every part.
 */
export const NEEDS: Need[] = [
  oneOf('ar10', 'lower', 'pattern', Object.keys(AR10_FAMILY)),
  oneOf('ar10', 'upper', 'pattern', Object.keys(AR10_FAMILY)),
  oneOf('ar10', 'handguard', 'pattern', Object.keys(AR10_FAMILY)),
  oneOf('ar10', 'lpk', 'family', AR10_FAMILIES),
  oneOf('ar10', 'barrel', 'family', AR10_FAMILIES),
  oneOf('ar10', 'bcg', 'family', AR10_FAMILIES),
  oneOf('ar10', 'gastube', 'family', AR10_FAMILIES),
  oneOf('ar10', 'charging', 'family', AR10_FAMILIES),
  { platform: 'ar10', slot: 'mag', attr: 'family', what: 'a magazine pattern', ok: (v) => typeof v === 'string' && v !== '' },
  isBoolean('ar9', 'lpk', 'epc'),
  // The EPC-9 rule tests lrbho === 'aero'. A lower with no hold-open of its own (a9-lower-spikes) carries none.
  { platform: 'ar9', slot: 'lower', attr: 'lrbho', what: `none, or one of ${AR9_LRBHO.join(', ')}`, ok: (v) => v === undefined || AR9_LRBHO.includes(String(v)) },
  { platform: 'ar9', slot: 'buffer', attr: 'oz', what: 'a weight in ounces', ok: (v) => typeof v === 'number' && v > 0 },
  isBoolean('ar15', 'handguard', 'freeFloat'),
  { platform: 'ar15', slot: 'handguard', attr: 'dropIn', what: `on a drop-in handguard, one of ${AR_GAS.join(', ')}`, ok: (v, p) => p.attrs.freeFloat === true || AR_GAS.includes(String(v)) },
  oneOf('ar15', 'gasblock', 'profile', ['low', 'fsb']),
  { platform: 'ar15', slot: 'stock', attr: 'fits', what: `a list of ${AR_TUBES.join(', ')}`, ok: (v) => Array.isArray(v) && v.length > 0 && v.every((t) => AR_TUBES.includes(t)) },
  oneOf('ar15', 'buffer', 'tube', AR_TUBES),
  oneOf('glock9', 'frame', 'gen', Object.keys(GLOCK_FCG)),
  oneOf('glock9', 'fcg', 'family', [...new Set(Object.values(GLOCK_FCG))]),
  oneOf('glock20', 'frame', 'gen', ['gen3', 'gen4']),
  oneOf('glock20', 'slide', 'gen', ['gen3', 'gen4']),
  oneOf('p320', 'grip', 'size', Object.keys(P320_DUST)),
  oneOf('p320', 'grip', 'caliber', ['9', '45']),
  oneOf('p320', 'slide', 'length', Object.keys(P320_LEN)),
  // The grip rule tests slide caliber === '.45 ACP'; any other spelling would take the 9mm grip.
  oneOf('p320', 'slide', 'caliber', P320_CALIBERS),
];

const samePair = (x: Iface, platform: string, sa: string, sb: string) =>
  x.platform === platform && ((x.a === sa && x.b === sb) || (x.a === sb && x.b === sa));

/** Every combination at every interface; a problem line for each pair the rules get wrong. */
export function auditInterfaces(platforms: Platform[], ifaces: Iface[] = IFACES): { combos: number; problems: string[] } {
  const problems: string[] = [];
  let combos = 0;
  for (const f of ifaces) {
    const p = platforms.find((x) => x.id === f.platform);
    if (!p) { problems.push(`${f.platform}: no such builder (${f.label})`); continue; }
    const as = p.parts.filter((x) => x.slot === f.a);
    const bs = p.parts.filter((x) => x.slot === f.b);
    if (!as.length || !bs.length) { problems.push(`${p.id}: no parts in ${as.length ? f.b : f.a} (${f.label})`); continue; }
    const base = presetSelection(p, 'value');
    for (const a of as)
      for (const b of bs) {
        combos++;
        let flagged: boolean;
        try {
          flagged = issuesFor(p, toBuild(p, { ...base, [f.a]: a.id, [f.b]: b.id })).some((i) => i.severity === 'error' && i.slots.includes(f.a) && i.slots.includes(f.b));
        } catch (e) {
          problems.push(`${p.id}: ${a.id} + ${b.id}: the rules failed (${(e as Error).message}) (${f.label})`);
          continue;
        }
        // Several interfaces can join the same two slots (P320 slide and barrel: length and caliber).
        const differ = ifaces.some((x) => samePair(x, p.id, f.a, f.b) && (x.a === f.a ? x.conflict(a, b) : x.conflict(b, a))) || extraConflict(p.id, f.a, f.b, a, b);
        if (flagged !== differ) problems.push(`${p.id}: ${a.id} + ${b.id} ${flagged ? 'flagged but match' : 'NOT flagged'} (${f.label})`);
      }
  }
  return { combos, problems };
}

/** Parts missing a value their rules read, or carrying one outside the known set. */
export function interfaceValueProblems(platforms: Platform[], needs: Need[] = NEEDS): string[] {
  const problems: string[] = [];
  for (const n of needs) {
    const p = platforms.find((x) => x.id === n.platform);
    if (!p) { problems.push(`${n.platform}: no such builder (${n.slot}.${n.attr})`); continue; }
    const parts = p.parts.filter((x) => x.slot === n.slot);
    if (!parts.length) problems.push(`${p.id}: no parts in ${n.slot} (${n.slot}.${n.attr})`);
    for (const part of parts)
      if (!n.ok(part.attrs[n.attr], part)) problems.push(`${p.id}: ${part.id} has ${n.attr}=${JSON.stringify(part.attrs[n.attr])}; its rules need ${n.what}`);
  }
  return problems;
}
