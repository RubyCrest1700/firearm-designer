// What makes two drawings the same drawing. A drawing is made from a platform, the parts in its slots and where the
// rail accessories sit, so it only needs making again when one of those changes. These checks are strict on purpose:
// when in doubt they say "different", which costs a redraw; saying "same" wrongly would show an old drawing.
import type { Build, Mount, Placement } from './types';

/**
 * Whether two records hold the same keys, in the same order, with the same values. A value is the same when it is
 * the very same thing (the catalog's own part object, the same text or number), unless `same` says how to compare.
 */
export function sameRecord<T>(a: Record<string, T>, b: Record<string, T>, same: (x: T, y: T) => boolean = Object.is): boolean {
  if (a === b) return true;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && same(a[k], b[k]));
}

/** The same parts in the same slots: each the very same catalog part, not just one with the same id. */
export const sameBuild = (a: Build, b: Build) => sameRecord(a, b);

const sameMount = (a: Mount, b: Mount) => sameRecord(a as unknown as Record<string, unknown>, b as unknown as Record<string, unknown>);

/** The same accessories on the same side at the same distance. No placement at all and an empty one count as different. */
export const samePlace = (a: Placement | undefined, b: Placement | undefined) => a === b || (!!a && !!b && sameRecord(a, b, sameMount));
