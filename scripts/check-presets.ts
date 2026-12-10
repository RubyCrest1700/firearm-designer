// Verifies every preset build is complete and free of compatibility errors.
import { existsSync, readFileSync } from 'node:fs';
import { awarenessFor } from '../src/awareness';
import { PLATFORMS, canonicalPlatform } from '../src/data/index';
import { INLINE_OFFERS, PAUSED, SBR_MESSAGE, UNKNOWN_RETAILER_OFFERS, VERTICAL_GRIP_MESSAGE } from '../src/data/helpers';
import { RETAILERS } from '../src/data/retailers';
import { baseSelection, issuesFor, ownedOf, placementOf, presetSelection, selectionTokens, toBuild, toBuyIds } from '../src/engine';
import { GUIDES } from '../src/guides/content';
import { FAQ_PICKS, GUIDE_LINKS } from '../src/guides/picks';
import { selectionFromParts } from '../src/store';
import { buildWeight, formatWeight } from '../src/weight';
import type { Issue } from '../src/types';
import sources from '../data/sources.json';
import PRICES from '../data/prices.json';
import HISTORY from '../data/price-history.json';
import CHECKS from '../data/retailer-checks.json';
import APPROVALS from '../data/price-approvals.json';
import LIST_PRICES from '../data/list-prices.json';
import WEIGHTS from '../data/weights.json';
import SAME_NAME from '../data/same-name-parts.json';
import { approvalProblems } from './first-read-guard.mjs';
import { pausedPriceProblems } from './pause-guard.mjs';
import { unknownRetailerProblems } from './retailer-id-guard.mjs';
import { advanceChecks, renderRetailerList, retailerListProblems } from './retailer-list.mjs';
import { missingWeightProblem, sameProductLeftovers, sameProductProblems } from './same-product-guard.mjs';
import { sameNameCounts, sameNameProblems } from './same-name-guard.mjs';
import { LIVE_ONLY_STARTERS, starterPriceProblems } from './starter-price-guard.mjs';

const SOURCES = sources as unknown as { parts?: Record<string, Record<string, string>>; paused?: Record<string, { since: string; reason: string }>; linksOnly?: Record<string, { since: string; reason: string }> };

let bad = 0;
for (const p of PLATFORMS) {
  const ids = new Set<string>();
  for (const part of p.parts) {
    if (ids.has(part.id)) { console.log(`${p.id}: duplicate id ${part.id}`); bad++; }
    ids.add(part.id);
    if (!p.slots.some((s) => s.id === part.slot)) { console.log(`${p.id}: ${part.id} has unknown slot`); bad++; }
  }
  // A builder with models (the double-stack 9mm Glocks) has starter builds for each model as well as its own.
  for (const m of [{ name: p.name, presets: p.presets, base: p.base }, ...(p.models ?? [])]) {
    // The plain build each builder opens on: complete, conflict-free, and with no optic or other add-on.
    for (const id of m.base ?? []) if (!ids.has(id)) { console.log(`${p.id}/${m.name}/base: unknown part ${id}`); bad++; }
    const base = baseSelection({ ...p, presets: m.presets, base: m.base });
    const addons = ['optic', 'light', 'laser', 'foregrip', 'magnifier', 'rail', 'qdmount', 'sling', 'case', 'holster'].filter((s) => base[s]);
    const baseMissing = p.slots.filter((s) => s.required && !base[s.id]).map((s) => s.id);
    const baseErr = issuesFor(p, toBuild(p, base)).filter((i) => i.severity === 'error');
    if (addons.length || baseMissing.length || baseErr.length) { console.log(`${p.id}/${m.name}/base: add-ons=[${addons}] missing=[${baseMissing}] ${baseErr.map((i) => i.message).join(' | ')}`); bad++; }
    for (const tier of ['budget', 'value', 'premium'] as const) {
      for (const id of m.presets[tier]) if (!ids.has(id)) { console.log(`${p.id}/${m.name}/${tier}: unknown part ${id}`); bad++; }
      const sel = presetSelection({ ...p, presets: m.presets }, tier);
      const missing = p.slots.filter((s) => s.required && !sel[s.id]).map((s) => s.id);
      const issues = issuesFor(p, toBuild(p, sel));
      if (m.name !== p.name || !p.models) console.log(`${m.name} ${tier}: missing=[${missing}] ${issues.map((i) => `${i.severity}: ${i.message}`).join(' | ') || 'clean'}`);
      if (missing.length || issues.some((i) => i.severity === 'error')) bad++;
    }
  }
}

// Interface audit: for every pair of parts that meet at a measured interface, the rules must
// report a conflict exactly when the measurements differ. Every combination is tried.
type Iface = [platform: string, slotA: string, attrA: string, slotB: string, attrB: string];
const IFACES: Iface[] = [
  ['ar15', 'barrel', 'thread', 'muzzle', 'thread'],
  ['ar15', 'barrel', 'journal', 'gasblock', 'journal'],
  ['ar15', 'barrel', 'gas', 'gastube', 'length'],
  ['ar15', 'barrel', 'bolt', 'bcg', 'bolt'],
  ['ar10', 'barrel', 'thread', 'muzzle', 'thread'],
  ['ar9', 'lower', 'mag', 'mag', 'family'],
  ['ar10', 'barrel', 'journal', 'gasblock', 'journal'],
  ['ar10', 'barrel', 'gas', 'gastube', 'length'],
  ['glock9', 'barrel', 'thread', 'muzzle', 'thread'],
  ['glock9', 'slide', 'family', 'barrel', 'family'],
  ['glock9', 'slide', 'bbl', 'barrel', 'len'],
  ['glock9', 'slide', 'family', 'spk', 'family'],
  ['glock9', 'slide', 'rsa', 'rsa', 'rsa'],
  ['glock43x', 'slide', 'len', 'barrel', 'len'],
  ['p320', 'slide', 'length', 'barrel', 'length'],
  ['p320', 'slide', 'caliber', 'barrel', 'caliber'],
  ['p320', 'slide', 'length', 'spring', 'length'],
  ['glock20', 'barrel', 'thread', 'muzzle', 'thread'],
  ['glock20', 'slide', 'cal', 'barrel', 'cal'],
  ['glock20', 'slide', 'rsa', 'rsa', 'rsa'],
  ['glock20', 'slide', 'cal', 'mag', 'cal'],
  ['p365', 'slide', 'barrelLen', 'barrel', 'len'],
  ['p365', 'slide', 'springLen', 'spring', 'len'],
  ['mp2', 'slide', 'size', 'barrel', 'size'],
  ['mp2', 'slide', 'size', 'rsa', 'size'],
  ['mp2', 'barrel', 'thread', 'muzzle', 'thread'],
  ['hellcat', 'slide', 'size', 'barrel', 'size'],
  ['hellcat', 'slide', 'size', 'rsa', 'size'],
  ['hellcat', 'barrel', 'thread', 'muzzle', 'thread'],
];
let combos = 0;
for (const [pid, sa, ka, sb, kb] of IFACES) {
  const p = PLATFORMS.find((x) => x.id === pid)!;
  const base = presetSelection(p, 'value');
  for (const a of p.parts.filter((x) => x.slot === sa))
    for (const b of p.parts.filter((x) => x.slot === sb)) {
      combos++;
      const issues = issuesFor(p, toBuild(p, { ...base, [sa]: a.id, [sb]: b.id }));
      const flagged = issues.some((i) => i.severity === 'error' && i.slots.includes(sa) && i.slots.includes(sb));
      // Several interfaces can join the same two slots (P320 slide and barrel: length and caliber).
      const differ = IFACES.some(([p2, s2a, k2a, s2b, k2b]) => p2 === pid && s2a === sa && s2b === sb && String(a.attrs[k2a]) !== String(b.attrs[k2b]))
        || (pid === 'p365' && !!a.attrs.comp && !!b.attrs.threaded) // a comp slide can't clear a threaded barrel
        || (sa === 'barrel' && sb === 'muzzle' && (b.attrs.bore as number) < (a.attrs.bullet as number)); // device bore smaller than the bullet
      if (flagged !== differ) { console.log(`${pid}: ${a.id} (${ka}=${a.attrs[ka]}) + ${b.id} (${kb}=${b.attrs[kb]}) ${flagged ? 'flagged but match' : 'NOT flagged'}`); bad++; }
    }
}
// Any thread size named in a part's name or specs must be the one its attrs carry, and vice versa.
const THREAD = /(1\/2x28|5\/8x24|5\/8x32|9\/16x24|\.578x28|M13\.5x1 LH|M14x1 LH|M24x1\.5)/;
for (const p of PLATFORMS)
  for (const part of p.parts) {
    const named = `${part.name} ${part.specs.join(' ')}`.match(THREAD)?.[1];
    if ((part.slot === 'barrel' || part.slot === 'muzzle') && named !== part.attrs.thread && !(named === undefined && part.slot === 'barrel' && !p.slots.some((s) => s.id === 'muzzle') && !part.attrs.threaded)) {
      console.log(`${p.id}: ${part.id} names thread ${named} but attrs say ${part.attrs.thread}`); bad++;
    }
  }
// Every rifle barrel names its bullet diameter and every rifle muzzle device its bore, so the bore check can run.
for (const p of PLATFORMS.filter((x) => x.family === 'Rifle'))
  for (const part of p.parts)
    if ((part.slot === 'barrel' && part.attrs.bullet === undefined) || (part.slot === 'muzzle' && part.attrs.bore === undefined)) {
      console.log(`${p.id}: ${part.id} is missing its ${part.slot === 'barrel' ? 'bullet diameter' : 'bore'}`); bad++;
    }
{
  // A 5.56 device on a .308 barrel with matching threads must be a conflict.
  const ar = PLATFORMS.find((x) => x.id === 'ar10')!;
  const sel = { ...presetSelection(ar, 'value'), muzzle: 'a10-mz-a2' };
  const fake = toBuild(ar, sel);
  fake.muzzle = { ...fake.muzzle!, attrs: { ...fake.muzzle!.attrs, bore: 0.224 } };
  if (!ar.rules(fake).some((i) => i.severity === 'error' && /strike the device/.test(i.message))) { console.log('bore check: 5.56 device on .308 barrel not flagged'); bad++; }
}
// Full builds made from catalog parts beyond the presets come out free of conflicts. The short-barrel builds (9",
// 7.5", 10.3" and 11.5" barrels with the value preset's stock) raise exactly the short-barrel legal warning, and
// the long ones no short-barrel or foregrip warning.
{
  const ar = PLATFORMS.find((x) => x.id === 'ar15')!;
  const sbr = [`barrel+stock: ${SBR_MESSAGE}`];
  const builds: [Record<string, string>, string[]][] = [
    [{ barrel: 'ar-bbl-grendel18', bcg: 'ar-bcg-grendel', gastube: 'ar-gt-rifle', muzzle: 'ar-mz-a2-30' }, []],
    [{ barrel: 'ar-bbl-arc18', bcg: 'ar-bcg-grendel', gastube: 'ar-gt-rifle', muzzle: 'ar-mz-sf3p30' }, []],
    [{ barrel: 'ar-bbl-ba20', gastube: 'ar-gt-rifle', gasblock: 'ar-gb-fsb', handguard: 'ar-hg-moerifle', buffer: 'ar-buf-rifle', stock: 'ar-stock-moerifle' }, []],
    [{ barrel: 'ar-bbl-ba300-9', gastube: 'ar-gt-pistol', handguard: 'ar-hg-mi7', muzzle: 'ar-mz-sf3p30' }, sbr],
    [{ barrel: 'ar-bbl-ba75', gastube: 'ar-gt-pistol', handguard: 'ar-hg-mi7' }, sbr],
    [{ barrel: 'ar-bbl-ba10', gastube: 'ar-gt-carbine', handguard: 'ar-hg-bcm10' }, sbr],
    [{ barrel: 'ar-bbl-ba115', gastube: 'ar-gt-carbine', handguard: 'ar-hg-bcm10' }, sbr],
  ];
  for (const [over, want] of builds) {
    const issues = issuesFor(ar, toBuild(ar, { ...presetSelection(ar, 'value'), ...over }));
    const line = (i: Issue) => `${i.slots.join('+')}: ${i.message}`;
    const errs = issues.filter((i) => i.severity === 'error').map(line);
    if (errs.length) { console.log(`catalog build ${JSON.stringify(over)}: expected no conflicts, got [${errs.join(' | ')}]`); bad++; }
    const legal = issues.filter((i) => i.severity === 'warn' && (i.message === SBR_MESSAGE || i.message === VERTICAL_GRIP_MESSAGE)).map(line);
    if (JSON.stringify(legal) !== JSON.stringify(want)) { console.log(`catalog build ${JSON.stringify(over)}: expected [${want.join(' | ')}], got [${legal.join(' | ')}]`); bad++; }
  }
}
// No preset or factory build raises the short-barrel or vertical-foregrip message (or any legal issue): starter
// builds stay ones that need no legal notice.
for (const p of PLATFORMS)
  for (const m of [{ name: p.name, presets: p.presets, base: p.base }, ...(p.models ?? [])])
    for (const [tier, list] of Object.entries({ ...m.presets, base: m.base ?? [] })) {
      const sel = Object.fromEntries(list.flatMap((id) => p.parts.filter((x) => x.id === id).map((x) => [x.slot, x.id])));
      for (const i of issuesFor(p, toBuild(p, sel)))
        if (i.message === SBR_MESSAGE || i.message === VERTICAL_GRIP_MESSAGE || i.legal) { console.log(`${p.id}/${m.name}/${tier}: raises "${i.message}"`); bad++; }
    }
// Awareness warnings fire on the thresholds agreed in the Build Warnings Proposal.
{
  const ar = PLATFORMS.find((x) => x.id === 'ar15')!;
  const titles = (over: Record<string, string>) =>
    awarenessFor(ar, toBuild(ar, { ...presetSelection(ar, 'budget'), ...over })).map((w) => `${w.level}:${w.title}`);
  const expect = (over: Record<string, string>, want: string, present = true) => {
    if (titles(over).includes(want) !== present) { console.log(`awareness: expected ${present ? '' : 'no '}"${want}" for ${JSON.stringify(over)}`); bad++; }
  };
  expect({ barrel: 'ar-bbl-ba10' }, 'caution:Heavy flash and blast');
  expect({ barrel: 'ar-bbl-ba10' }, 'caution:Common ammo loses effectiveness');
  expect({ barrel: 'ar-bbl-psa16' }, 'caution:Heavy flash and blast', false);
  expect({ barrel: 'ar-bbl-psa16' }, 'note:Runs overgassed');
  expect({ muzzle: 'ar-mz-lantac' }, 'caution:Much louder beside you');
  expect({ barrel: 'ar-bbl-300', gastube: 'ar-gt-pistol', muzzle: 'ar-mz-pa' }, 'caution:Keep .300 BLK ammo separate');
  expect({}, 'note:Heavier than typical', false);
  // Heavier stock: +n oz on the stock moves a 6.1 lb budget rifle past the 7.5 and 9 lb lines.
  const heavy = (n: number) => {
    const b = toBuild(ar, presetSelection(ar, 'budget'));
    b.stock = { ...b.stock!, weight: { oz: b.stock!.weight!.oz + n, published: false } };
    return awarenessFor(ar, b).map((w) => `${w.level}:${w.title}`);
  };
  if (!heavy(30).includes('note:Heavier than typical')) { console.log('weight: 8 lb AR-15 should get a Note'); bad++; }
  if (!heavy(60).includes('caution:Heavier than typical')) { console.log('weight: 9.9 lb AR-15 should get a Caution'); bad++; }
}
// Add-on fit checks.
{
  const sev = (pid: string, tier: 'budget' | 'value' | 'premium', over: Record<string, string>, slot: string) => {
    const p = PLATFORMS.find((x) => x.id === pid)!;
    const sel = { ...presetSelection(p, tier), ...over };
    const issues = issuesFor(p, toBuild(p, sel), placementOf(sel)).filter((i) => i.slots.includes(slot));
    return issues.some((i) => i.severity === 'error') ? 'error' : issues.some((i) => i.severity === 'warn') ? 'warn' : issues.length ? 'info' : 'ok';
  };
  const cases: [string, 'budget' | 'value' | 'premium', Record<string, string>, string, string][] = [
    ['ar15', 'budget', { light: 'r-light-m600' }, 'light', 'warn'],
    ['ar15', 'budget', { light: 'r-light-m600', rail: 'r-rail-5' }, 'light', 'ok'],
    ['ar15', 'budget', { light: 'r-light-hlx' }, 'light', 'ok'],
    ['ar15', 'value', { magnifier: 'r-mag-hm3x' }, 'magnifier', 'error'],
    ['ar15', 'premium', { magnifier: 'r-mag-hm3x' }, 'magnifier', 'info'],
    ['ar15', 'budget', { stock: 'ar-stock-psa', sling: 'r-sling-ms4', qdmount: 'r-qd-magpul' }, 'sling', 'warn'],
    ['ar15', 'value', { sling: 'r-sling-ms4', qdmount: 'r-qd-magpul' }, 'sling', 'ok'],
    ['ar15', 'budget', { case: 'r-case-sav36' }, 'case', 'ok'],
    ['ar10', 'value', { case: 'r-case-sav36' }, 'case', 'warn'],
    ['ar10', 'value', { case: 'r-case-v730' }, 'case', 'ok'],
    ['glock9', 'value', { holster: 'g19-hol-g19-tlr7a' }, 'holster', 'error'],
    ['glock9', 'value', { holster: 'g19-hol-g19-tlr7a', light: 'p-light-tlr7a' }, 'holster', 'info'],
    ['glock9', 'value', { holster: 'g19-hol-g19', light: 'p-light-tlr7a' }, 'holster', 'error'],
    ['glock9', 'value', { holster: 'g17-hol-g17' }, 'holster', 'warn'],
    ['glock43x', 'budget', { light: 'p-light-tlr7sub-g' }, 'light', 'error'],
    ['glock43x', 'premium', { light: 'p-light-tlr7sub-g' }, 'light', 'ok'],
    ['p365', 'budget', { holster: 'p365-hol-xl' }, 'holster', 'warn'],
    ['p320', 'value', { light: 'p-light-tlr7a', holster: 'p320-hol-compact-tlr7a' }, 'holster', 'info'],
    // Foregrips and placement on the rail
    ['ar15', 'budget', { foregrip: 'r-fg-mvg' }, 'foregrip', 'ok'],
    ['ar15', 'budget', { foregrip: 'r-fg-afg2' }, 'foregrip', 'warn'],
    ['ar15', 'budget', { foregrip: 'r-fg-mvg', light: 'r-light-hlx', laser: 'r-laser-ls117', rail: 'r-rail-5' }, 'foregrip', 'ok'],
    ['ar15', 'budget', { foregrip: 'r-fg-mvg', light: 'r-light-hlx', '@light': 'b40', '@foregrip': 'b40' }, 'foregrip', 'error'],
    ['ar15', 'budget', { foregrip: 'r-fg-mvg', light: 'r-light-hlx', '@light': 'b90', '@foregrip': 'b20' }, 'foregrip', 'ok'],
    ['ar15', 'budget', { light: 'r-light-hlx', laser: 'r-laser-cmr301', '@light': 'l80', '@laser': 'l80' }, 'laser', 'error'],
    ['ar15', 'budget', { light: 'r-light-hlx', laser: 'r-laser-cmr301', '@light': 'l80', '@laser': 'r80' }, 'laser', 'ok'],
    ['ar15', 'budget', { light: 'r-light-m600', laser: 'r-laser-ls117', rail: 'r-rail-9', '@light': 'l80', '@laser': 'r80' }, 'rail', 'warn'],
    ['ar15', 'budget', { light: 'r-light-m600', laser: 'r-laser-ls117', rail: 'r-rail-9', '@light': 'r20', '@laser': 'r80' }, 'rail', 'ok'],
    ['ar10', 'value', { foregrip: 'r-fg-stop', light: 'r-light-rein', '@light': 'b130' }, 'foregrip', 'error'],
  ];
  for (const [pid, tier, over, slot, want] of cases) {
    const got = sev(pid, tier, over, slot);
    if (got !== want) { console.log(`add-ons: ${pid}/${tier} ${JSON.stringify(over)} on ${slot}: expected ${want}, got ${got}`); bad++; }
  }
}
// Every part has a weight, and preset builds land near factory rifle and pistol weights. A copy (sameAs) with no entry
// of its own carries its main copy's (scripts/same-product-guard.mjs), so it fails only when its main copy has none.
for (const p of PLATFORMS) {
  for (const part of p.parts) {
    const problem = missingWeightProblem(part, WEIGHTS) ?? (part.weight ? undefined : `${part.id} has no weight in data/weights.json`);
    if (problem) { console.log(`${p.id}: ${problem}`); bad++; }
  }
  const rifle = p.family === 'Rifle';
  console.log(`${p.name} weights: ${(['budget', 'value', 'premium'] as const).map((t) => {
    const b = toBuild(p, presetSelection(p, t));
    return `${t} ${formatWeight(buildWeight(p, b, true).oz, rifle)} bare / ${formatWeight(buildWeight(p, b).oz, rifle)} as built`;
  }).join(', ')}`);
}
// Placements survive a share link or community post.
{
  const sel = { ...presetSelection(PLATFORMS[0], 'value'), light: 'r-light-hlx', '@light': 'l85', foregrip: 'r-fg-kag', '@foregrip': 'b24' };
  const back = selectionFromParts(PLATFORMS[0].id, selectionTokens(sel));
  if (JSON.stringify(Object.entries(back).sort()) !== JSON.stringify(Object.entries(sel).sort())) { console.log('placement tokens did not round-trip', back); bad++; }
}
// Owned marks survive a share link, leave the total, and never name a part id.
{
  const p = PLATFORMS.find((x) => x.id === 'glock9')!;
  const base = presetSelection(p, 'value');
  const sel: Record<string, string> = { ...base, '+frame': 'own', '+sights': 'other' };
  delete sel.sights;
  const back = selectionFromParts(p.id, selectionTokens(sel));
  if (JSON.stringify(Object.entries(back).sort()) !== JSON.stringify(Object.entries(sel).sort())) { console.log('owned tokens did not round-trip', back); bad++; }
  const o = ownedOf(back);
  if (!o.owned.has('frame') || !o.other.has('sights') || toBuyIds(back).includes(base.frame) || !toBuild(p, back).frame) { console.log('owned marks read wrong', o); bad++; }
  // A stray mark that doesn't match its slot is dropped.
  const stray = selectionFromParts(p.id, ['own-optic', `has-frame`, base.frame]);
  if (stray['+optic'] || stray['+frame']) { console.log('stray owned marks kept', stray); bad++; }
}
// The double-stack 9mm Glock builder: frame size against slide length, and old Glock 17, 19 and 26 links.
{
  const p = PLATFORMS.find((x) => x.id === 'glock9')!;
  const base = presetSelection(p, 'premium'); // G19 Gen5
  const sev = (over: Record<string, string>, a: string, b: string) => {
    const hits = issuesFor(p, toBuild(p, { ...base, ...over })).filter((i) => i.slots.includes(a) && i.slots.includes(b));
    return hits.some((i) => i.severity === 'error') ? 'error' : hits.some((i) => i.severity === 'warn') ? 'warn' : hits.length ? 'info' : 'ok';
  };
  const g17 = { slide: 'g17-slide-mos', barrel: 'g17-bbl-oem5', rsa: 'g17-rsa-g45' };
  const g19 = { slide: 'g19-slide-mos', barrel: 'g19-bbl-oem5', rsa: 'g19-rsa-g45' };
  const g26 = { slide: 'g26-slide-mos', barrel: 'g26-bbl-oem5', rsa: 'g26-rsa-g45' };
  const g34 = { slide: 'g34-slide-mos', barrel: 'g34-bbl-oem5', rsa: 'g17-rsa-g45' };
  const g47 = { slide: 'g47-slide-mos', barrel: 'g17-bbl-oem5', rsa: 'g19-rsa-g45' };
  const cases: [Record<string, string>, string, string, string][] = [
    [{ frame: 'g19-frame-g5', ...g17 }, 'frame', 'slide', 'info'],
    [{ frame: 'g17-frame-g5', ...g19 }, 'frame', 'slide', 'warn'],
    [{ frame: 'g26-frame-g5', ...g19 }, 'frame', 'slide', 'warn'],
    [{ frame: 'g19-frame-g5', ...g26 }, 'frame', 'slide', 'error'],
    [{ frame: 'g17-frame-g5', ...g17 }, 'frame', 'slide', 'ok'],
    [{ frame: 'g19-frame-g5', ...g17, barrel: 'g19-bbl-oem5' }, 'slide', 'barrel', 'error'],
    [{ frame: 'g19-frame-g5', ...g17, rsa: 'g19-rsa-g45' }, 'slide', 'rsa', 'error'],
    [{ frame: 'g26-frame-g4', slide: 'g26-slide-g4', barrel: 'g26-bbl-oem34', rsa: 'g26-rsa-g45', fcg: 'g-fcg-oem34', spk: 'g-spk-oem34' }, 'frame', 'slide', 'ok'],
    [{ frame: 'g17-frame-g3', slide: 'g17-slide-g4', barrel: 'g17-bbl-oem34', rsa: 'g17-rsa-g4', fcg: 'g-fcg-oem34', spk: 'g-spk-oem34' }, 'frame', 'slide', 'error'],
    // The G34, G45, G19X and G47, and the crossovers between them.
    [{ frame: 'g17-frame-g5', ...g34 }, 'frame', 'slide', 'ok'],
    [{ frame: 'g19-frame-g5', ...g34 }, 'frame', 'slide', 'info'],
    [{ frame: 'g17-frame-g5', ...g34, rsa: 'g19-rsa-g45' }, 'slide', 'rsa', 'error'],
    [{ frame: 'g17-frame-g5', ...g34, barrel: 'g17-bbl-oem5' }, 'slide', 'barrel', 'error'],
    [{ frame: 'g45-frame-g5', ...g19 }, 'frame', 'slide', 'ok'],
    [{ frame: 'g19x-frame-g5', ...g19 }, 'frame', 'slide', 'ok'],
    [{ frame: 'g45-frame-g5', ...g47 }, 'frame', 'slide', 'ok'],
    [{ frame: 'g19-frame-g5', ...g47 }, 'frame', 'slide', 'info'],
    [{ frame: 'g17-frame-g5', ...g47 }, 'frame', 'slide', 'ok'],
    [{ frame: 'g45-frame-g5', ...g17 }, 'frame', 'slide', 'info'],
    [{ frame: 'g45-frame-g5', ...g26 }, 'frame', 'slide', 'error'],
    [{ frame: 'g45-frame-g5', ...g47, barrel: 'g19-bbl-oem5' }, 'slide', 'barrel', 'error'],
    [{ frame: 'g45-frame-g5', ...g47, rsa: 'g17-rsa-g45' }, 'slide', 'rsa', 'error'],
    [{ frame: 'g45-frame-g5', slide: 'g19-slide-g4', barrel: 'g19-bbl-oem34', rsa: 'g19-rsa-g4', fcg: 'g-fcg-oem34', spk: 'g-spk-oem34' }, 'frame', 'slide', 'error'],
  ];
  for (const [over, a, b, want] of cases) {
    const got = sev(over, a, b);
    if (got !== want) { console.log(`glock9: ${JSON.stringify(over)} ${a}/${b}: expected ${want}, got ${got}`); bad++; }
  }
  for (const old of ['glock17', 'glock19', 'glock26']) {
    const n = old.slice(5);
    const sel = selectionFromParts(old, [`g${n}-frame-g5`, `g${n}-slide-mos`, 'g-mag-oem17']);
    if (canonicalPlatform(old) !== 'glock9' || sel.frame !== `g${n}-frame-g5` || sel.slide !== `g${n}-slide-mos` || sel.mag !== 'g-mag-oem17') { console.log(`old ${old} link did not open in the double-stack 9mm Glock builder`, sel); bad++; }
  }
}
// Every paused retailer ("paused" in data/sources.json) is a real retailer id, and none of its prices reach a part.
for (const id of PAUSED) if (!RETAILERS[id]) { console.log(`data/sources.json paused: unknown retailer ${id}`); bad++; }
// So is every other retailer id in the data: links, links-only stores, live and list prices, price approvals, and the
// catalog's own offers as written, which parts() notes before it drops them (scripts/retailer-id-guard.mjs).
for (const problem of unknownRetailerProblems(Object.keys(RETAILERS), { sources: SOURCES, prices: PRICES, listPrices: LIST_PRICES, approvals: APPROVALS, catalog: UNKNOWN_RETAILER_OFFERS })) { console.log(problem); bad++; }
// Each has its pause date, which the site needs to drop the price history from before it (src/data/history.ts).
for (const [id, e] of Object.entries((sources as unknown as { paused?: Record<string, { since?: unknown }> }).paused ?? {}))
  if (typeof e?.since !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(e.since)) { console.log(`data/sources.json paused ${id}: needs "since": "YYYY-MM-DD"`); bad++; }
{
  const unpriced = new Set<string>();
  const pausedHistory = new Set<string>();
  for (const p of PLATFORMS)
    for (const part of p.parts) {
      if (part.offers.some((o) => PAUSED.has(o.retailer))) { console.log(`${p.id}: ${part.id} still shows a paused retailer's price`); bad++; }
      if (!part.offers.length) unpriced.add(part.id);
      if (part.pausedThrough) pausedHistory.add(part.id);
    }
  // No price was read from a paused store after its pause date (scripts/pause-guard.mjs): if one was, move "since" on.
  for (const problem of pausedPriceProblems(SOURCES.paused, PRICES, HISTORY)) { console.log(problem); bad++; }
  console.log(`Paused retailers: ${[...PAUSED].join(', ') || 'none'}. Parts with no price left: ${unpriced.size} (${[...unpriced].join(', ')}). Parts whose older price history is ignored: ${pausedHistory.size}.`);
}
// The owner's price approvals name real parts and links (scripts/first-read-guard.mjs).
for (const problem of approvalProblems(APPROVALS, { partIds: new Set(PLATFORMS.flatMap((p) => p.parts.map((part) => part.id))), links: SOURCES.parts })) { console.log(problem); bad++; }
// Every part of every starter build has a price written in src/data, or is on the pinned live-only list, so no starter
// total leaves a part out (scripts/starter-price-guard.mjs). Nothing here fails on data/prices.json, which the nightly
// job rewrites: live prices only feed the note.
{
  const builds = PLATFORMS.flatMap((p) => [{ name: p.name, presets: p.presets }, ...(p.models ?? [])].flatMap((m) =>
    (['budget', 'value', 'premium'] as const).map((tier) => ({ name: `${p.id}/${m.name}/${tier}`, parts: m.presets[tier].flatMap((id) => p.parts.filter((x) => x.id === id)) }))));
  const { problems, liveOnly, noLiveTonight } = starterPriceProblems(builds, { retailers: Object.keys(RETAILERS), paused: PAUSED, inline: INLINE_OFFERS, listPrices: LIST_PRICES, allowed: LIVE_ONLY_STARTERS, prices: PRICES, sources: SOURCES });
  for (const problem of problems) { console.log(problem); bad++; }
  console.log(`Starter builds checked for a price on every part: ${builds.length}. Note, not a failure: priced by a live price alone (LIVE_ONLY_STARTERS), ${liveOnly.length} with a live price tonight${noLiveTonight.length ? ` and ${noLiveTonight.length} without one, so their starter shows a part with no price: ${noLiveTonight.join(', ')}` : ''}.`);
}
// A part marked sameAs (a copy of another part, sharing its links, prices and history) is the same product as its main
// copy and keeps no price data of its own (scripts/same-product-guard.mjs). Rows the price bot left under a copy's id
// are only noted: the site never reads them.
{
  const catalog = PLATFORMS.flatMap((p) => p.parts.map((part) => ({ id: part.id, sameAs: part.sameAs, brand: part.brand, name: part.name, mpn: part.mpn, serialized: part.serialized, offers: INLINE_OFFERS[part.id] })));
  for (const problem of sameProductProblems(catalog, { sources: SOURCES, listPrices: LIST_PRICES, approvals: APPROVALS, weights: WEIGHTS })) { console.log(problem); bad++; }
  const copies = new Set(catalog.filter((part) => part.sameAs !== undefined).map((part) => part.id)).size;
  const leftovers = sameProductLeftovers(catalog, { 'data/prices.json': (PRICES as unknown as { offers?: unknown }).offers, 'data/price-history.json': (HISTORY as unknown as { parts?: unknown }).parts });
  console.log(`Same-product copies (sameAs): ${copies}.${leftovers.map((f) => ` Note, not a failure: ${f.file} still has rows the site ignores for ${f.parts.join(', ')}.`).join('')}`);
  // Parts that look like one product listed twice (same brand and name, or the same product link) are either grouped
  // with sameAs or on the owner's list, data/same-name-parts.json (scripts/same-name-guard.mjs).
  for (const problem of sameNameProblems(catalog, SOURCES, SAME_NAME)) { console.log(problem); bad++; }
  const listed = sameNameCounts(SAME_NAME);
  console.log(`Same-name sets listed in data/same-name-parts.json: ${listed.unchecked} unchecked, ${listed.different} different.`);
}
// The home page's FAQ links keep their own copy of each guide's question.
for (const pick of FAQ_PICKS) {
  const g = GUIDES.find((x) => x.slug === pick.slug);
  if (g?.h1 !== pick.h1) { console.log(`home FAQ link ${pick.slug}: ${g ? `guide question is now "${g.h1}"` : 'no such guide'} (src/guides/picks.ts)`); bad++; }
}
// The builder's guide links keep their own copy of every guide's address, question and platform, in the same order.
{
  const real = GUIDES.map((g) => ({ slug: g.slug, h1: g.h1, platform: g.platform }));
  if (JSON.stringify(GUIDE_LINKS) !== JSON.stringify(real)) {
    const at = real.findIndex((g, i) => JSON.stringify(g) !== JSON.stringify(GUIDE_LINKS[i]));
    console.log(`builder guide links: ${at < 0 ? `GUIDE_LINKS has ${GUIDE_LINKS.length - real.length} more than content.ts's ${real.length} guides` : `entry ${at + 1} should be ${JSON.stringify(real[at])}`} (GUIDE_LINKS in src/guides/picks.ts)`);
    bad++;
  }
}
// RETAILERS.md matches what `npm run retailers` would write, last column aside (scripts/retailer-list.mjs).
{
  const rendered = renderRetailerList(RETAILERS, SOURCES, advanceChecks(CHECKS, PRICES));
  const committed = existsSync('RETAILERS.md') ? readFileSync('RETAILERS.md', 'utf8') : null;
  for (const problem of retailerListProblems(rendered, committed)) { console.log(problem); bad++; }
}
console.log(`Interface audit: ${combos} part combinations checked across ${IFACES.length} measured interfaces.`);
process.exit(bad ? 1 : 0);
