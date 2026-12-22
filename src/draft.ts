import { PLATFORMS, canonicalPlatform } from './data';
import { baseSelection, issuesFor, ownedOf, placementOf, presetSelection, toBuild, type Selection } from './engine';
import type { Fit } from './makeFit';
import type { Build, Part, Platform, Tier } from './types';
import { isRecord, isSelection, isText, linkNamesNoParts, selectionFromParts, storedSelection, type SavedBuild } from './store';
import { getBuild, type CommunityBuild } from './community';

/**
 * The builder's state for this tab: the platform on screen, each platform's build in progress, and the saved build
 * or community build the one on screen was opened from.
 */
export interface Draft {
  platform: string;
  selections: Record<string, Selection>;
  openSavedId: string | null;
  community: CommunityBuild | null;
}

/** Owner-approved wording (2026-11-27). The Undo toast after a starter chip: Base, Budget, Best Value or Premium. */
export const startedOverText = (starter: string) => `Started over from ${starter}.`;
/** Owner-approved wording (2026-11-27). The Undo toast after Clear Build. */
export const CLEARED_TEXT = 'Cleared the build.';
/** Owner-approved wording (2026-11-27). The Undo toast after a link to a plain factory build replaced a build in progress. */
export const openedFactoryText = (platformName: string) => `Opened the ${platformName} factory build. Your earlier build is one tap away.`;
/** Owner-approved wording (2026-11-27): the pattern above, for a link to any other build. */
export const openedLinkText = (platformName: string) => `${openedFromLinkText(platformName)} Your earlier build is one tap away.`;
/** Owner-approved wording (2026-12-13). The toast after a build link that replaced nothing (arrivalText): the first sentence of openedLinkText. */
export const openedFromLinkText = (platformName: string) => `Opened the ${platformName} build from the link.`;
/** Owner-approved wording (2026-11-27): the same pattern for Open in Builder, with the build's name. */
export const openedText = (buildName: string) => `Opened ${buildName}.`;
/** Owner-approved wording (2026-11-27): the same pattern for a model chip, with the model's short name. */
export const switchedText = (model: string) => `Switched to ${model}.`;

/** Whether a selection holds anything a replace would lose: a part or an owned mark. Placements alone are nothing. */
export const hasBuild = (sel?: Selection) => !!sel && Object.keys(sel).some((k) => !k.startsWith('@'));

/** Owner-approved wording (2026-12-11). Follows "My Builds · <name>" in the builder's heading line while the open saved build has unsaved changes. */
export const UNSAVED_MARK = '· Unsaved changes';

/** Owner-approved wording (2026-12-11). The Undo toast after the parts list's × or the picker's Remove from Build, with the slot's name ("Removed the weapon light."). */
export const removedText = (slotName: string) => `Removed the ${slotName.toLowerCase()}.`;
/** Owner-approved wording (2026-12-11). The Undo toast after the picker's Use My Own, with the slot's name ("Marked your own weapon light."). */
export const markedOwnText = (slotName: string) => `Marked your own ${slotName.toLowerCase()}.`;

/**
 * The selection `now` with one slot put back as it was in `before`: its part, its rail position (@slot) and its owned
 * mark (+slot), each one there or not there as it was. Every other key stays as it is in `now`.
 */
export function slotPutBack(now: Selection, before: Selection, slot: string): Selection {
  const next = { ...now };
  for (const k of [slot, '@' + slot, '+' + slot]) if (before[k] !== undefined) next[k] = before[k]; else delete next[k];
  return next;
}

/** Owner-approved wording (2026-12-21). The Undo toast after Make These Changes, with the option's slot name and how many other parts changed. */
export const changedText = (slotName: string, others: number) => `Changed the ${slotName.toLowerCase()} and ${others} other part${others === 1 ? '' : 's'}.`;

/**
 * The selection with an option and the changes that clear its conflicts (findFit) in it. Each slot is written as Add to
 * Build writes one: its part goes in, its owned mark goes and its rail position stays. Null when the fix isn't for this
 * selection: the build it makes isn't the one that was shown, a part it changes is now marked as the builder's own, or a
 * conflict is left.
 */
export function applyFit(platform: Platform, now: Selection, option: Part, fit: Fit): Selection | null {
  if (fit.changes.some((c) => now['+' + c.slot])) return null;
  const next = { ...now };
  for (const part of [option, ...fit.changes.map((c) => c.to)]) { next[part.slot] = part.id; delete next['+' + part.slot]; }
  const made = toBuild(platform, next);
  const ids = (b: Build) => JSON.stringify(platform.slots.map((s) => b[s.id]?.id));
  if (ids(made) !== ids(fit.build)) return null;
  return issuesFor(platform, made, placementOf(next), ownedOf(next).other).some((i) => i.severity === 'error') ? null : next;
}

/** The same for several slots at once: Undo after Make These Changes. */
export const slotsPutBack = (now: Selection, before: Selection, slots: readonly string[]) => slots.reduce((sel, slot) => slotPutBack(sel, before, slot), now);

/** A selection's entries in key order, so two selections compare by what they hold, not the order they were written in. */
const entriesOf = (sel: Selection) => Object.keys(sel).filter((k) => sel[k] !== undefined).sort().map((k) => [k, sel[k]]);

/** Whether two selections hold the same parts, owned marks and rail positions, in any key order. */
export const sameSelection = (a: Selection, b: Selection) => JSON.stringify(entriesOf(a)) === JSON.stringify(entriesOf(b));

/**
 * Whether the builder has changes My Builds doesn't: the build open from My Builds differs from what was saved.
 * A new build that was never saved has none (it has nothing to differ from).
 */
export const unsavedEdits = (openSaved: Pick<SavedBuild, 'selection'> | null, selection: Selection) => !!openSaved && !sameSelection(openSaved.selection, selection);

/**
 * Shows another platform's builder: its build in progress is kept, and nothing is open from My Builds or the Community
 * page. Picking the platform already on screen changes nothing, so the very same draft comes back.
 */
export const switchPlatform = (d: Draft, pid: string): Draft => (pid === d.platform ? d : { ...d, platform: pid, openSavedId: null, community: null });

/**
 * Replaces the whole build on one platform and shows that platform. `savedId` and `community` say what the new build
 * was opened from. `undo` is offered when a build was lost: it puts back that build exactly (parts, owned marks,
 * placements) and, when it was the build on screen, the saved or community build it was. It takes the draft as it is
 * when Undo is pressed, so other platforms keep what they have gained since. `shown` is the build on screen when the
 * platform has none stored yet (a builder not touched starts on its factory build): Undo then leaves it untouched again.
 */
export function replaceDraft(d: Draft, pid: string, sel: Selection, savedId: string | null = null, community: CommunityBuild | null = null, shown?: Selection): { next: Draft; undo: ((now: Draft) => Draft) | null } {
  const next: Draft = { platform: pid, selections: { ...d.selections, [pid]: { ...sel } }, openSavedId: savedId, community };
  const stored = pid in d.selections;
  if (!hasBuild(stored ? d.selections[pid] : shown)) return { next, undo: null };
  const onScreen = d.platform === pid;
  const undo = (now: Draft): Draft => {
    const selections = { ...now.selections };
    if (stored) selections[pid] = d.selections[pid]; else delete selections[pid];
    return { platform: pid, selections, openSavedId: onScreen ? d.openSavedId : null, community: onScreen ? d.community : null };
  };
  return { next, undo };
}

/**
 * What Undo does after a replace made from draft `d`, whose own undo is `undo` (null when it lost nothing). `offered`
 * is the Undo still on offer from the replace before, with the draft that replace left; null once its toast has gone.
 * While the builder is exactly as that replace left it (nothing edited, saved, shared or switched since), Undo goes
 * all the way back to the build before the first replace: Budget, then Premium, then Undo is the visitor's own build,
 * not Budget. Otherwise it is one level.
 */
export function undoAfter(offered: { after: Draft; undo: (now: Draft) => Draft } | null, d: Draft, undo: ((now: Draft) => Draft) | null): ((now: Draft) => Draft) | null {
  const unedited = !!offered && d.platform === offered.after.platform && d.selections === offered.after.selections && d.openSavedId === offered.after.openSavedId && d.community === offered.after.community;
  if (!offered || !unedited) return undo;
  return (now) => offered.undo(undo ? undo(now) : now);
}

/** What the tab keeps of the open saved build and community build (see draftEntry). */
export interface KeptOpen { openSavedId: string | null; community: CommunityBuild | null }

/** What the tab stores (sessionStorage): the draft, with only the id, name and platform of an open community build. */
export const draftEntry = (d: Draft) => ({
  platform: d.platform,
  selections: d.selections,
  openSavedId: d.openSavedId,
  community: d.community && { id: d.community.id, name: d.community.name, platform: d.community.platform },
});

/** The shape of a community build's id (the same pattern Compare reads from a pasted link). */
export const COMMUNITY_ID = /^[a-z0-9]{10}$/;

/** Reads the open saved build and community build out of a stored entry. Anything that isn't what draftEntry stores reads as nothing open. */
export function keptOpen(entry: unknown): KeptOpen {
  const e = (entry && typeof entry === 'object' ? entry : {}) as { openSavedId?: unknown; community?: unknown };
  const openSavedId = typeof e.openSavedId === 'string' && e.openSavedId.length > 0 && e.openSavedId.length <= 100 ? e.openSavedId : null;
  const c = (e.community && typeof e.community === 'object' ? e.community : {}) as { id?: unknown; name?: unknown; platform?: unknown };
  const platform = typeof c.platform === 'string' ? canonicalPlatform(c.platform) : '';
  const community = typeof c.id === 'string' && COMMUNITY_ID.test(c.id) && typeof c.name === 'string' && PLATFORMS.some((p) => p.id === platform)
    ? { id: c.id, platform, name: c.name.slice(0, 200), note: '', parts: [], createdAt: '', votes: 0, clicks: 0 }
    : null;
  return { openSavedId, community };
}

/** The tab's two keys (sessionStorage): the build in progress, and the two builds on the Compare page. */
export const TAB_DRAFT_KEY = 'firearm-designer:v2';
export const TAB_COMPARE_KEY = 'firearm-designer:compare:v1';

/**
 * Forgets this tab's build in progress and its Compare list, for the error screen's Reload: if one of them is what
 * the page can't draw, the reload starts without it. Saved builds, alerts and everything else kept in the browser stay.
 */
export function clearTabBuilds() {
  try {
    sessionStorage.removeItem(TAB_DRAFT_KEY);
    sessionStorage.removeItem(TAB_COMPARE_KEY);
  } catch { /* nothing kept for the tab */ }
}

/**
 * Reads the platform on screen and each platform's build in progress out of a stored entry, or null when the entry
 * isn't a draft at all. A build that isn't a selection is dropped on its own (the page can't draw it), so the others
 * stay; a platform that isn't text reads as none named, which opens the first builder (openDraft).
 */
export function keptDraft(entry: unknown): { platform: string; selections: Record<string, Selection> } | null {
  if (!isRecord(entry)) return null;
  // Drafts from before the Glock 17, 19 and 26 became one builder keep their old platform ids.
  // The first sound build under a builder's ids is the one kept. Collected by name, so a name every object has is just a name.
  const kept = new Map<string, Selection>();
  for (const [k, v] of Object.entries(isRecord(entry.selections) ? entry.selections : {})) {
    const pid = canonicalPlatform(k);
    if (isSelection(v) && !kept.has(pid)) kept.set(pid, storedSelection(pid, v));
  }
  return { platform: isText(entry.platform) ? canonicalPlatform(entry.platform) : '', selections: Object.fromEntries(kept) };
}

/** The name to call a linked build by: its platform, or for a builder with models the model its parts make ("Glock 19"), else the maker. */
function linkedName(pid: string, sel: Selection) {
  const platform = PLATFORMS.find((p) => p.id === pid);
  if (!platform) return '';
  if (!platform.models) return platform.name;
  const made = platform.modelOf?.(toBuild(platform, sel));
  return made?.id ? made.name : platform.maker;
}

/** Whether a selection is exactly a plain factory build: the platform's, or one of its models'. */
function isFactoryBuild(pid: string, sel: Selection) {
  const platform = PLATFORMS.find((p) => p.id === pid);
  if (!platform) return false;
  const same = (a: Selection) => Object.keys(a).length === Object.keys(sel).length && Object.keys(a).every((k) => a[k] === sel[k]);
  return [platform, ...(platform.models ?? []).map((m) => ({ ...platform, presets: m.presets, base: m.base }))].some((p) => same(baseSelection(p)));
}

/**
 * The builder's state as the page opens. `kept` and `open` are what the tab stored; `shared` is the build a `?b=`
 * link names, and `bare` says the link names no parts (the guide and platform pages' builder buttons).
 *
 * The open saved build is kept only while it's still in My Builds for the platform on screen, and the open community
 * build only while it's for that platform. A bare link shows its platform's build in progress when there is one, and
 * its factory build otherwise. Any other link replaces the build in progress on its platform; when that loses a build,
 * `undo` puts it back and `said` is the toast's words. `match` is the one saved build the link is (linkedSaved): the
 * link then opens that saved build, its own parts, owned marks and rail positions, as My Builds' Open does.
 */
export function openDraft(
  kept: { platform: string; selections: Record<string, Selection> } | null,
  open: KeptOpen,
  shared: { platform: string; selection: Selection } | null,
  bare: boolean,
  saved: { id: string; platform: string }[],
  match: { id: string; name: string; selection: Selection } | null = null,
): { draft: Draft; undo: ((now: Draft) => Draft) | null; said: string } {
  const platform = kept && PLATFORMS.some((p) => p.id === kept.platform) ? kept.platform : PLATFORMS[0].id;
  const draft: Draft = {
    platform,
    selections: kept?.selections ?? {},
    openSavedId: saved.some((s) => s.id === open.openSavedId && s.platform === platform) ? open.openSavedId : null,
    community: open.community?.platform === platform ? open.community : null,
  };
  if (!shared) return { draft, undo: null, said: '' };
  if (bare && hasBuild(draft.selections[shared.platform])) {
    const same = shared.platform === platform;
    return { draft: { ...draft, platform: shared.platform, openSavedId: same ? draft.openSavedId : null, community: same ? draft.community : null }, undo: null, said: '' };
  }
  if (match) {
    // The one saved build the link is (linkedSaved): it opens as My Builds' Open does.
    const opened = replaceDraft(draft, shared.platform, match.selection, match.id);
    return { draft: opened.next, undo: opened.undo, said: opened.undo ? openedText(match.name) : '' };
  }
  const { next, undo } = replaceDraft(draft, shared.platform, shared.selection);
  if (!undo) return { draft: next, undo, said: '' };
  const name = linkedName(shared.platform, shared.selection);
  return { draft: next, undo, said: isFactoryBuild(shared.platform, shared.selection) ? openedFactoryText(name) : openedLinkText(name) };
}

/**
 * What a link that names parts says as the page opens when it replaced nothing (a first visit, or nothing in progress
 * on its platform): which build it opened, named as the Undo toast names it. '' for no link, a builder button link
 * (`bare`: it names no parts), or a link that replaced a build (`undo`): its Undo toast says it (openDraft). A link
 * that opened a saved build (`savedName`, linkedSaved) says that build's name, as Open in Builder does.
 */
export function arrivalText(shared: { platform: string; selection: Selection } | null, bare: boolean, undo: unknown, savedName?: string): string {
  if (!shared || bare || undo) return '';
  if (savedName) return openedText(savedName);
  const name = linkedName(shared.platform, shared.selection);
  return name ? openedFromLinkText(name) : '';
}

/** Whether a selection is exactly one of a platform's starters: any tier's or the factory build, the platform's or one of its models'. */
function isStarter(pid: string, sel: Selection) {
  const platform = PLATFORMS.find((p) => p.id === pid);
  if (!platform) return false;
  return [platform, ...(platform.models ?? []).map((m) => ({ ...platform, presets: m.presets, base: m.base }))]
    .some((p) => [baseSelection(p), ...(Object.keys(p.presets) as Tier[]).map((t) => presetSelection(p, t))].some((s) => sameSelection(s, sel)));
}

/** A selection without its rail positions (@slot). */
const withoutPlacements = (sel: Selection): Selection => Object.fromEntries(Object.entries(sel).filter(([k]) => !k.startsWith('@')));

/** A selection's parts still to buy, slot by slot: no owned parts, owned marks or rail positions (the alert email's form, toBuyIds). */
function toBuyOf(sel: Selection): Selection {
  const { owned } = ownedOf(sel);
  return Object.fromEntries(Object.entries(sel).filter(([k]) => !k.startsWith('@') && !k.startsWith('+') && !owned.has(k)));
}

/**
 * The one saved build in this browser that a link is, or null. A link that names parts (not a builder button, `bare`;
 * not a Community link, `community`; none we no longer list) is a saved build on its platform when it holds that
 * build's parts and owned marks, rail positions aside (the build's own Copy Link), or, with no owned marks of its own,
 * exactly that build's parts still to buy (the price alert email's Open This Build, which names only those). Only
 * when exactly one saved build is: Duplicate twins, or none at all (another device), leave it a plain link. A link
 * that is exactly a starter (isStarter) is never a saved build.
 */
export function linkedSaved<T extends { platform: string; selection: Selection }>(
  shared: { platform: string; selection: Selection; unlisted?: number } | null,
  bare: boolean,
  community: boolean,
  saved: T[],
): T | null {
  if (!shared || bare || community || (shared.unlisted ?? 0) > 0) return null;
  const link = withoutPlacements(shared.selection);
  // A link of rail positions alone names no build to find.
  if (!Object.keys(link).length) return null;
  // A starter's link (a platform page's Budget, Best Value or Premium, or a factory build) is never a saved build:
  // owner decision (2026-12-14). It opens as the starter, as before.
  if (isStarter(shared.platform, link)) return null;
  const linkOwns = Object.keys(link).some((k) => k.startsWith('+'));
  const found = saved.filter((s) => s.platform === shared.platform
    && (sameSelection(withoutPlacements(s.selection), link) || (!linkOwns && sameSelection(toBuyOf(s.selection), link))));
  return found.length === 1 ? found[0] : null;
}

/**
 * The Community build a link names beside its build (`?b=…&c=<id>`, from a `/c/` link), or null: only an id of the
 * shape community builds have, and only beside a link that names parts. Only the id is read: the build's name and
 * everything else come from the service (linkedCommunity), never from the address.
 */
export function linkedCommunityId(): string | null {
  try {
    const query = new URLSearchParams(location.search);
    const id = query.get('c');
    return query.get('b') && !linkNamesNoParts() && id && COMMUNITY_ID.test(id) ? id : null;
  } catch {
    return null;
  }
}

/**
 * The Community build `id`, when the service has it and it is the build the link opened: the same platform and the
 * same parts. Anything else is null, so the link stays a plain one: a build removed or for another build, a service
 * that can't be reached or doesn't answer properly (getBuild, 10-second limit), or an answer that isn't that build.
 */
export async function linkedCommunity(id: string, opened: { platform: string; selection: Selection }, get = getBuild): Promise<CommunityBuild | null> {
  let build: CommunityBuild | undefined;
  try { build = await get(id); } catch { return null; }
  if (!build || build.id !== id) return null;
  const platform = canonicalPlatform(build.platform);
  if (platform !== opened.platform || !PLATFORMS.some((p) => p.id === platform)) return null;
  return sameSelection(selectionFromParts(platform, build.parts), opened.selection) ? { ...build, platform } : null;
}

/**
 * Follows the builder's state draw by draw: a new count whenever anything about it changed (the platform on screen,
 * any build, the open saved or community build), so an answer asked for at one count can tell the visitor has moved
 * on since, even when they have come back to where they were (the same guard as Compare's Paste a Link).
 */
export const drawCount = (seen: { draft: Draft; n: number }, now: Draft) =>
  seen.draft.platform === now.platform && seen.draft.selections === now.selections && seen.draft.openSavedId === now.openSavedId && seen.draft.community === now.community
    ? seen
    : { draft: now, n: seen.n + 1 };
