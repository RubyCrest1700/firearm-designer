import type { RegionState } from './Blueprint';
import { issuesFor, worst } from './engine';
import { withArticle } from './text';
import type { Build, Issue, Placement, Platform, Slot } from './types';

/* Fit state of each slot and of the whole build, shared by the builder, build cards and the Compare page. */

function slotState(build: Build, issues: Issue[], slotId: string): RegionState {
  if (!build[slotId]) return 'empty';
  const w = worst(issues.filter((i) => i.slots.includes(slotId)));
  return w === 'error' ? 'error' : w === 'warn' ? 'warn' : 'ok';
}

export function statesFor(platform: Platform, build: Build, place: Placement = {}, other?: ReadonlySet<string>) {
  const issues = issuesFor(platform, build, place, other);
  const states = Object.fromEntries(platform.slots.map((s) => [s.id, slotState(build, issues, s.id)])) as Record<string, RegionState>;
  return { issues, states };
}

/**
 * How many required parts the build still lacks. A slot filled with the builder's own unlisted part (`other`) counts
 * as filled. The status line and the builder summary's weight and total lines all count with this.
 */
export function missingCount(platform: Platform, build: Build, other?: Set<string>): number {
  return platform.slots.filter((s) => s.required && !build[s.id] && !other?.has(s.id)).length;
}

/** "1 required part missing", "3 required parts missing". */
export const missingText = (missing: number) => `${missing} required part${missing > 1 ? 's' : ''} missing`;

/**
 * `other` holds slots filled with the builder's own part that isn't in our catalog: present, but not checked.
 * `complete` means every required part is in and nothing conflicts; open Checks still show amber.
 */
export function buildStatus(platform: Platform, build: Build, issues: Issue[], other?: Set<string>) {
  const missing = missingCount(platform, build, other);
  const errors = issues.filter((i) => i.severity === 'error').length;
  const checks = issues.filter((i) => i.severity === 'warn').length;
  if (errors) return { cls: 'error', text: `${errors} conflict${errors > 1 ? 's' : ''} to fix`, complete: false };
  if (missing) return { cls: 'warn', text: missingText(missing), complete: false };
  if (checks) return { cls: 'warn', text: `Complete · ${checks} check${checks > 1 ? 's' : ''} to review`, complete: true };
  return { cls: 'ok', text: 'Complete and compatible', complete: true };
}

/**
 * The first required slot, in build order, that is still empty, or null when none is. A slot filled with the
 * builder's own unlisted part (`other`) counts as filled, as it does in buildStatus.
 */
export function nextRequired(platform: Platform, build: Build, other?: Set<string>): Slot | null {
  return platform.slots.find((s) => s.required && !build[s.id] && !other?.has(s.id)) ?? null;
}

/**
 * How many of the platform's required slots are filled (`filled` of `required`), and how many optional ones.
 * A slot filled with the builder's own unlisted part (`other`) counts as filled, as it does in buildStatus.
 */
export function partsCount(platform: Platform, build: Build, other?: Set<string>) {
  const has = (s: Slot) => !!build[s.id] || !!other?.has(s.id);
  const required = platform.slots.filter((s) => s.required);
  return { filled: required.filter(has).length, required: required.length, optional: platform.slots.filter((s) => !s.required && has(s)).length };
}

/** Owner-approved wording (2026-12-11). */
export const PARTS_COUNT_WORDS = { of: 'of', required: 'required', between: ' · ', optional: 'optional' } as const;

/** "13 of 13 required", or "13 of 13 required · 2 optional" when optional parts are chosen. */
export function partsCountText(platform: Platform, build: Build, other?: Set<string>): string {
  const { filled, required, optional } = partsCount(platform, build, other);
  const w = PARTS_COUNT_WORDS;
  return `${filled} ${w.of} ${required} ${w.required}${optional ? `${w.between}${optional} ${w.optional}` : ''}`;
}

/** Owner-approved wording (2026-11-27). */
export const NEXT_PART_LEAD = 'Next: choose';
/** The button that opens the next required part's picker: "Next: choose a barrel", "Next: choose an optic plate". */
export const nextPartLabel = (slot: Slot) => `${NEXT_PART_LEAD} ${withArticle(slot.name)}`;
