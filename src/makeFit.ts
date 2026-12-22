import { MOVABLE, mountsFor, railLength } from './data/addons';
import { bestOffer, isEstimate, isLiveOutOfStock, issuesFor, listedParts, type Owned } from './engine';
import { totalOf } from './store';
import type { Build, Issue, Part, Placement, Platform } from './types';

/** The most other parts one fix may change. */
export const FIT_MAX_CHANGES = 3;
/** The most times one search may run the platform's rules. A count, not a time, so every device gives the same answer. */
export const FIT_MAX_CHECKS = 1500;

/** One part a fix changes, besides the option itself. No `from`: the slot was empty and gets filled. */
export interface FitChange { slot: string; from?: Part; to: Part }

export interface Fit {
  /** The other parts that change, 1 to FIT_MAX_CHANGES of them, in the platform's slot order. */
  changes: FitChange[];
  /** The whole build with the option and the changes in it. */
  build: Build;
  /** Everything the rules say about that build. None of it is a conflict. */
  issues: Issue[];
  /** The Checks among them that the build doesn't show today. */
  newChecks: Issue[];
  /** The Heads Ups among them that the build doesn't show today, without the legal ones, which have their own notice. */
  newNotes: Issue[];
}

const isError = (i: Issue) => i.severity === 'error';
const keyOf = (i: Issue) => JSON.stringify([i.message, i.slots]);
const noticesOf = (issues: Issue[]) => issues.filter((i) => i.legal).map(keyOf).sort().join('\n');

/** How sure a part is to be bought at the price shown: 0 a price read or checked by hand, 1 an estimate, 2 sold out, 3 no price. */
function availability(part: Part): number {
  const o = bestOffer(part);
  return !o ? 3 : isLiveOutOfStock(o) ? 2 : isEstimate(o) ? 1 : 0;
}

/** Barrels that fire the same cartridge under another name. Any other name is its own cartridge (6mm ARC isn't 6.5 Grendel, though they share a bolt). */
const SAME_CARTRIDGE: Record<string, string> = { '.223 Wylde': '5.56' };

/** The cartridge a part is made for, where the catalog says: what a barrel fires, or what a slide, magazine or grip takes. */
function cartridgeOf(part: Part): string | undefined {
  const c = part.attrs.fires ?? part.attrs.caliber ?? part.attrs.cal;
  return c === undefined ? undefined : SAME_CARTRIDGE[String(c)] ?? String(c);
}

/** Which of two equally long lists of numbers comes first: the one that's lower where they first differ. */
function compareRanks(a: number[], b: number[]): number {
  const i = a.findIndex((n, k) => n !== b[k]);
  return i < 0 ? 0 : a[i] - b[i];
}

/**
 * The smallest set of other part changes this search finds that lets `option` go in the build with no conflict left
 * anywhere in it. Null when it has none to offer: the option already fits, or it brings a legal notice, or nothing was
 * found. Null never means no fix exists: the search follows one conflict at a time and gives up early (see below).
 *
 * It only changes parts that a conflict names, swapping one or filling the empty slot, never emptying one. It never
 * changes a part marked owned, a slot holding the builder's own unlisted part, a serialized part or a part a legal notice
 * names; never swaps a stock for a brace or a brace for a stock; and never adds, removes or changes a legal notice.
 * Unless the option is a barrel, it never changes the cartridge (`keepsCartridge`). It never moves an accessory that was
 * put somewhere by hand: a handguard that would slide one along, or snap it to other slots, isn't offered. (Owner
 * decisions, 2026-12-21.)
 *
 * Between answers with equally few changes: fewest new Checks, the model the option is made for, the surest
 * availability, the lowest total, the most brands kept, then catalog order. The store never counts. Bringing in a
 * stripped slide counts as one new Check there, as the total leaves out the parts it still needs. (Owner decision,
 * 2026-12-21.)
 */
export function findFit(platform: Platform, build: Build, place: Placement, owned: Owned, option: Part): Fit | null {
  const slot = option.slot;
  if (build[slot]?.id === option.id) return null;
  // Picking the option replaces whatever own part its slot was marked with (choose in BuilderPage.tsx).
  const other = new Set([...owned.other].filter((s) => s !== slot));

  const now = issuesFor(platform, build, place, owned.other);
  const start: Build = { ...build, [slot]: option };
  const alone = issuesFor(platform, start, place, other);
  let checks = 2;
  if (!alone.some((i) => isError(i) && i.slots.includes(slot))) return null;

  // The option brings a legal notice when there's one now that wasn't there before, or one that names the option.
  const before = new Set(now.map(keyOf));
  if (alone.some((i) => i.legal && (i.slots.includes(slot) || !before.has(keyOf(i))))) return null;
  const notices = noticesOf(alone);

  // What's left are notices the build has already, so those are the parts to leave alone.
  const fixed = new Set([slot, ...owned.owned, ...other, ...now.filter((i) => i.legal).flatMap((i) => i.slots)]);
  const mayChange = (s: string) => !fixed.has(s) && !build[s]?.serialized;
  /** The slots a conflict names that may still change. None when only accessories overlap: dragging one clears that. */
  const waysOut = (i: Issue, changed: string[]) =>
    i.slots.every((s) => s in MOVABLE) ? [] : i.slots.filter((s) => mayChange(s) && !changed.includes(s));
  /**
   * Picking a barrel picks the cartridge, and the rules hold the rest to it. Any other option leaves it alone, so no part
   * is swapped for one of another cartridge, and an empty slot isn't filled with a part that would settle it.
   */
  const keepsCartridge = (p: Part, from?: Part) => slot === 'barrel' || cartridgeOf(p) === (from && cartridgeOf(from));
  const listed = new Map<string, Part[]>();
  const swapsFor = (s: string) => {
    let parts = listed.get(s);
    if (!parts) {
      const from = build[s];
      parts = listedParts(platform, s).filter((p) => p.id !== from?.id && !p.serialized && keepsCartridge(p, from) && (!from || !p.attrs.brace === !from.attrs.brace));
      listed.set(s, parts);
    }
    return parts;
  };

  /** Where the accessories that were put somewhere by hand sit on the rail in a build. */
  const spotsIn = (b: Build) => {
    const mounts = mountsFor(b, place, railLength(b, platform.id === 'ar10'));
    return JSON.stringify(Object.keys(MOVABLE).filter((s) => place[s] && start[s]).map((s) => [mounts[s].side, mounts[s].at]));
  };
  const spots = spotsIn(start);

  // One round per change: every way to change a part the first conflict names, in every build the round before left with
  // conflicts. A build is given up as soon as one of its conflicts names no part that may change. That can miss a fix, as
  // a change made for another conflict may clear that one too, but going on costs about 10 times the rule checks: many
  // Glock searches then reach the limit and lose the fixes they had (measured 2026-12-21).
  let open = [{ build: start, changed: [] as string[], issues: alone }];
  for (let round = 1; round <= FIT_MAX_CHANGES; round++) {
    const next: typeof open = [];
    const answers: typeof open = [];
    const seen = new Set<string>();
    for (const at of open) {
      const ways = at.issues.filter(isError).map((i) => waysOut(i, at.changed));
      if (ways.some((w) => !w.length)) continue;
      for (const s of ways[0]) {
        const changed = [...at.changed, s];
        for (const part of swapsFor(s)) {
          const trial: Build = { ...at.build, [s]: part };
          // The same changes reached in another order are the same build.
          const key = changed.map((c) => trial[c]!.id).sort().join();
          if (seen.has(key)) continue;
          seen.add(key);
          if (++checks > FIT_MAX_CHECKS) return null;
          const issues = issuesFor(platform, trial, place, other);
          if (issues.some(isError)) next.push({ build: trial, changed, issues });
          else if (noticesOf(issues) === notices && spotsIn(trial) === spots) answers.push({ build: trial, changed, issues });
        }
      }
    }
    if (answers.length) return bestOf(answers);
    open = next;
  }
  return null;

  function bestOf(answers: typeof open): Fit {
    // The models the option is made for. A part every model lists says nothing about which one is meant.
    const all = platform.models ?? [];
    const lists = all.filter((m) => !m.parts || m.parts(option)).map((m) => m.id);
    const madeFor = lists.length < all.length ? lists : [];
    const own = JSON.stringify(platform.modelOf?.(build));
    const ranked = answers.map((a) => {
      const changes: FitChange[] = platform.slots.filter((s) => a.changed.includes(s.id)).map((s) => ({ slot: s.id, from: build[s.id], to: a.build[s.id]! }));
      const added = a.issues.filter((i) => !before.has(keyOf(i)));
      const newChecks = added.filter((i) => i.severity === 'warn');
      const newNotes = added.filter((i) => i.severity === 'info' && !i.legal);
      const model = platform.modelOf?.(a.build);
      const listedAt = madeFor.indexOf(model?.id ?? '');
      const stock = changes.map((c) => availability(c.to));
      const rank = [
        newChecks.length + added.filter((i) => i.stripped).length,
        // A model the option is made for, then the build's own model, then the first of the option's models: a G17 frame
        // is listed for the G34 too, and on a G26 build it should make a G17.
        Number(madeFor.length > 0 && listedAt < 0),
        Number(JSON.stringify(model) !== own),
        listedAt,
        Math.max(...stock),
        // A total that leaves out a part with no price isn't a lower one. Owned parts never change, so they add the same to every answer.
        stock.filter((n) => n === 3).length,
        Math.round(totalOf(platform, a.build) * 100),
        -changes.filter((c) => c.from?.brand === c.to.brand).length,
        ...changes.flatMap((c) => [platform.slots.findIndex((s) => s.id === c.slot), platform.parts.indexOf(c.to)]),
      ];
      return { rank, fit: { changes, build: a.build, issues: a.issues, newChecks, newNotes } };
    });
    return ranked.reduce((best, r) => (compareRanks(r.rank, best.rank) < 0 ? r : best)).fit;
  }
}
