import { MOVABLE } from './data/addons';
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
}

const isError = (i: Issue) => i.severity === 'error';
const keyOf = (i: Issue) => JSON.stringify([i.message, i.slots]);
const noticesOf = (issues: Issue[]) => issues.filter((i) => i.legal).map(keyOf).sort().join('\n');

/** How sure a part is to be bought at the price shown: 0 a price read or checked by hand, 1 an estimate, 2 sold out, 3 no price. */
function availability(part: Part): number {
  const o = bestOffer(part);
  return !o ? 3 : isLiveOutOfStock(o) ? 2 : isEstimate(o) ? 1 : 0;
}

/** Which of two equally long lists of numbers comes first: the one that's lower where they first differ. */
function compareRanks(a: number[], b: number[]): number {
  const i = a.findIndex((n, k) => n !== b[k]);
  return i < 0 ? 0 : a[i] - b[i];
}

/**
 * The smallest set of other part changes that lets `option` go in the build with no conflict left anywhere in it, or
 * null when this search has none to offer: the option already fits, or it brings a legal notice, or no such set was
 * found. Null never means no fix exists.
 *
 * It only changes parts that a conflict names, swapping one or filling the empty slot, never emptying one. It never
 * changes a part marked owned, a slot holding the builder's own unlisted part, a serialized part, a part a legal notice
 * names, or where an accessory sits on the rail; never swaps a stock for a brace or a brace for a stock; and never adds,
 * removes or changes a legal notice (owner decisions, 2026-12-21).
 *
 * Between answers with equally few changes: fewest new Checks, the same Glock model, the surest availability, the
 * lowest total, the most brands kept, then catalog order. The store never counts.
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
  const listed = new Map<string, Part[]>();
  const swapsFor = (s: string) => {
    let parts = listed.get(s);
    if (!parts) {
      const from = build[s];
      parts = listedParts(platform, s).filter((p) => p.id !== from?.id && !p.serialized && (!from || !p.attrs.brace === !from.attrs.brace));
      listed.set(s, parts);
    }
    return parts;
  };

  // One round per change: every way to clear the first conflict of every build the round before left with conflicts.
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
          else if (noticesOf(issues) === notices) answers.push({ build: trial, changed, issues });
        }
      }
    }
    if (answers.length) return bestOf(answers);
    open = next;
  }
  return null;

  function bestOf(answers: typeof open): Fit {
    const model = JSON.stringify(platform.modelOf?.(start));
    const ranked = answers.map((a) => {
      const changes: FitChange[] = platform.slots.filter((s) => a.changed.includes(s.id)).map((s) => ({ slot: s.id, from: build[s.id], to: a.build[s.id]! }));
      const stock = changes.map((c) => availability(c.to));
      const rank = [
        a.issues.filter((i) => i.severity === 'warn' && !before.has(keyOf(i))).length,
        Number(JSON.stringify(platform.modelOf?.(a.build)) !== model),
        Math.max(...stock),
        // A total that leaves out a part with no price isn't a lower one. Owned parts never change, so they add the same to every answer.
        stock.filter((n) => n === 3).length,
        Math.round(totalOf(platform, a.build) * 100),
        -changes.filter((c) => c.from?.brand === c.to.brand).length,
        ...changes.flatMap((c) => [platform.slots.findIndex((s) => s.id === c.slot), platform.parts.indexOf(c.to)]),
      ];
      return { rank, fit: { changes, build: a.build, issues: a.issues } };
    });
    return ranked.reduce((best, r) => (compareRanks(r.rank, best.rank) < 0 ? r : best)).fit;
  }
}
