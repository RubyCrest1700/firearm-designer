import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PLATFORMS, canonicalPlatform } from './data';
import type { RegionState } from './Blueprint';
import { Blueprint } from './drawings';
import { ESTIMATE_LABEL, OUT_OF_STOCK_LABEL, bestOffer, estimateNote, isEstimate, isLiveOutOfStock, money, noPriceNote, ownedOf, totalNotes, type Selection } from './engine';
import { FEATURED, buildOf, estimatedOf, isRecord, isSelection, isText, selectionFromParts, storedSelection, totalOf, unlistedNote, unlistedParts, unpricedOf, type SavedBuild } from './store';
import { COMMUNITY_ID, TAB_COMPARE_KEY, linkedCommunity, sameSelection } from './draft';
import { getBuild, listBuilds, type CommunityBuild } from './community';
import { buildStatus, partsCount, partsCountText, statesFor } from './status';
import { OFF_GUN, buildWeight, formatWeight } from './weight';
import type { Issue, Part, Slot } from './types';
import { LegalNotice, focusById, issueClass } from './ui';
import { OPEN_IN_BUILDER } from './nav';
import { nameWithArticle } from './text';

/**
 * One side of the comparison: where the build came from, its name, and its parts. `savedId` and `communityId` are
 * the saved build or Community build it was put here from, when that is known, so Open in Builder can open it as
 * that build (compareOpen). Kept for the tab only, never put in a link.
 */
export interface CompareItem { kind: string; name: string; platform: string; selection: Selection; savedId?: string; communityId?: string }

/** The ids of what a side was put here from, only those it has: a side without them is written as before. */
export const sourceIds = (savedId?: string | null, communityId?: string | null) => ({ ...(savedId ? { savedId } : {}), ...(communityId ? { communityId } : {}) });

const KEY = TAB_COMPARE_KEY;

/**
 * One stored side as a build to compare, or null when it's damaged (the page can't draw it) or for a platform the site
 * doesn't have. An id that isn't the shape the app writes is dropped on its own, and the side is kept (the saved id by
 * the rule the tab's open saved build is read by, keptOpen).
 */
function compareEntry(x: unknown): CompareItem | null {
  if (!isRecord(x) || !isText(x.kind) || !isText(x.name) || !isText(x.platform) || !isSelection(x.selection)) return null;
  const platform = canonicalPlatform(x.platform);
  if (!PLATFORMS.some((p) => p.id === platform)) return null;
  const savedId = isText(x.savedId) && x.savedId.length > 0 && x.savedId.length <= 100 ? x.savedId : null;
  const communityId = isText(x.communityId) && COMMUNITY_ID.test(x.communityId) ? x.communityId : null;
  return { kind: x.kind, name: x.name, platform, selection: storedSelection(platform, x.selection), ...sourceIds(savedId, communityId) };
}

/**
 * What Open in Builder opens for a side. A side put here from a saved build that is still in My Builds exactly as it
 * was (the same platform and parts) opens as that saved build, under its name there, as My Builds opens it: Save then
 * updates it. Anything else opens as a plain build, as before: a saved build changed or deleted since (never Save
 * Changes over a newer version), or a side from anywhere else. A Community side's id comes back to be checked with
 * the service (comparedCommunity).
 */
export function compareOpen(item: CompareItem, saved: SavedBuild[]): { platform: string; selection: Selection; name: string; savedId: string | null; communityId: string | null } {
  const s = item.savedId ? saved.find((x) => x.id === item.savedId) : undefined;
  if (s && s.platform === item.platform && sameSelection(s.selection, item.selection)) return { platform: s.platform, selection: s.selection, name: s.name, savedId: s.id, communityId: null };
  return { platform: item.platform, selection: item.selection, name: item.name, savedId: null, communityId: item.communityId ?? null };
}

/**
 * The Community build a side opened from Compare is, by the same check as a Community link (linkedCommunity: the
 * service's answer, the same platform and parts, its 10-second limit), and only while the builder hasn't changed since
 * (`still`, asked when the answer comes). Anything else is null, and the build stays a plain one. No id asks nothing.
 */
export async function comparedCommunity(id: string | null, opened: { platform: string; selection: Selection }, still: () => boolean, get = getBuild): Promise<CommunityBuild | null> {
  if (!id) return null;
  const build = await linkedCommunity(id, opened, get);
  return build && still() ? build : null;
}

export function loadCompare(): (CompareItem | null)[] {
  try {
    const raw = sessionStorage.getItem(KEY);
    const list: unknown = raw ? JSON.parse(raw) : [];
    // Each side is checked on its own, so a damaged one can't take the other with it.
    return Array.isArray(list) ? [compareEntry(list[0]), compareEntry(list[1])] : [null, null];
  } catch {
    return [null, null];
  }
}
export function storeCompare(list: (CompareItem | null)[]) {
  try { sessionStorage.setItem(KEY, JSON.stringify(list)); } catch { /* this page only */ }
}

/**
 * Reads a build link from this site or its share service: `?b=` and `/b/` links directly, `/c/` community links by id.
 * `unlisted` is how many parts the link names that the site no longer lists.
 */
export function parseBuildLink(text: string): { platform: string; selection: Selection; unlisted: number } | { communityId: string } | null {
  let url: URL;
  try { url = new URL(text.trim()); } catch { return null; }
  const c = url.pathname.match(/\/c\/([a-z0-9]{10})\/?$/);
  if (c) return { communityId: c[1] };
  const b = url.pathname.match(/\/b\/([^/]+)\/?$/);
  let raw: string | null;
  try { raw = url.searchParams.get('b') ?? (b ? decodeURIComponent(b[1]) : null); } catch { return null; } // a broken %-escape
  if (!raw) return null;
  const [old, ids = ''] = raw.split('~');
  const pid = canonicalPlatform(old);
  return PLATFORMS.some((p) => p.id === pid) ? { platform: pid, selection: selectionFromParts(pid, ids.split('.')), unlisted: unlistedParts(ids.split('.')) } : null;
}

/** Everything the comparison shows about one build. */
export function factsOf(item: CompareItem) {
  const { platform, build, place } = buildOf(item.platform, item.selection);
  const owned = ownedOf(item.selection);
  const { issues, states } = statesFor(platform, build, place, owned.other);
  const count = partsCount(platform, build, owned.other);
  const weight = buildWeight(platform, build);
  /** Slots of this platform holding the builder's own unlisted part (a stray mark for another slot doesn't count). */
  const ownOther = platform.slots.map((s) => s.id).filter((id) => owned.other.has(id));
  return {
    item, platform, build, place, owned, issues, states,
    status: buildStatus(platform, build, issues, owned.other),
    toBuy: totalOf(platform, build, owned.owned),
    full: totalOf(platform, build),
    toBuyNote: totalNotes(estimateNote(estimatedOf(platform, build, owned.owned)), noPriceNote(unpricedOf(platform, build, owned.owned))),
    fullNote: totalNotes(estimateNote(estimatedOf(platform, build)), noPriceNote(unpricedOf(platform, build))),
    weight,
    partsText: partsCountText(platform, build, owned.other),
    /** Every required part is in (an own unlisted part counts): only then can its total be called cheaper. */
    allRequired: count.filled === count.required,
    /** Every part on the gun has a weight: none unweighed, and no own unlisted part, which has none. */
    allWeighed: weight.missing === 0 && !ownOther.some((s) => !OFF_GUN.has(s)),
    /** No own unlisted part on the gun's slots: such a part has no price, so a full price new leaves it out. */
    noOwnUnlisted: ownOther.length === 0,
    ownedCount: owned.owned.size + owned.other.size,
    errors: issues.filter((i) => i.severity === 'error').length,
    checks: issues.filter((i) => i.severity === 'warn').length,
  };
}
type Facts = ReturnType<typeof factsOf>;

/** The id of a side's "Choose a Build" heading (0 is A, 1 is B), which takes the focus after Change. */
export const chooserTitleId = (i: number) => `cmp-choose-title-${'ab'[i]}`;
/** The id of a side's build card, which takes the focus after a pick. */
export const cardId = (i: number) => `cmp-card-${'ab'[i]}`;

/**
 * After a swap has drawn: when the focus is on nothing (the pressed button went with the swap), it goes to this
 * element. Anywhere else, the visitor has moved on, and it stays.
 */
export function focusIfLost(doc: Pick<Document, 'activeElement' | 'body' | 'getElementById'>, id: string) {
  if (doc.activeElement && doc.activeElement !== doc.body) return;
  focusById(doc, [id]);
}

/**
 * After a pasted link fails: disabling the Compare button while it was checked dropped the focus on the page, so it
 * goes back to that button, found as the submit button of the link box's own form. Only when the focus is on nothing.
 */
export function focusLinkButtonIfLost(doc: Pick<Document, 'activeElement' | 'body' | 'getElementById'>, inputId: string) {
  if (doc.activeElement && doc.activeElement !== doc.body) return;
  (doc.getElementById(inputId) as HTMLInputElement | null)?.form?.querySelector<HTMLButtonElement>('button[type="submit"]')?.focus();
}

/** The build in the builder, as Compare offers it: with the saved build or Community build open in the builder, if any. */
type CurrentBuild = { platform: string; selection: Selection; name?: string; savedId?: string; communityId?: string };

export function ComparePage({ items, onSet, saved, current, lastPlatform, onOpen, onNote }: {
  items: (CompareItem | null)[]; onSet: (i: number, item: CompareItem | null) => void; saved: SavedBuild[];
  current: CurrentBuild | null; lastPlatform: string; onOpen: (item: CompareItem) => void;
  /** Shows a short note (the app's toast): a pasted link that named parts the site no longer lists. */
  onNote?: (text: string) => void;
}) {
  const [a, b] = items;
  const fa = useMemo(() => (a ? factsOf(a) : null), [a]);
  const fb = useMemo(() => (b ? factsOf(b) : null), [b]);
  const [onlyDiff, setOnlyDiff] = useState(false);
  /** The heading to focus once a swap has drawn (focusIfLost). None on first load. */
  const [focusTo, setFocusTo] = useState<string | null>(null);
  useEffect(() => { if (focusTo === null) return; focusIfLost(document, focusTo); setFocusTo(null); }, [focusTo]);

  const side = (i: number, f: Facts | null) => f ? (
    <div className="cmp-head card" key={i} id={cardId(i)} tabIndex={-1} role="group">
      <p className="kicker">{'AB'[i]} · {f.item.kind}</p>
      <h2>{f.item.name}</h2>
      <p className="meta">{f.platform.name}</p>
      <LegalNotice issues={f.issues} compact />
      <div className="thumb"><Blueprint platform={f.platform} build={f.build} place={f.place} states={f.states} compact /></div>
      <div className="build-card-actions">
        <button className="btn primary" onClick={() => onOpen(f.item)}>{OPEN_IN_BUILDER}</button>
        <button className="btn ghost" onClick={() => { onSet(i, null); setFocusTo(chooserTitleId(i)); }}>Change</button>
      </div>
    </div>
  ) : (
    <Chooser key={i} label={'AB'[i]} titleId={chooserTitleId(i)} saved={saved} current={current} other={i === 0 ? b : a} lastPlatform={lastPlatform}
      skipCurrent={i === 1 || (i === 0 ? b : a)?.kind === 'Current Build'} onPick={(item) => { onSet(i, item); setFocusTo(cardId(i)); }} onNote={onNote} />
  );

  return (
    <div className="wrap page compare-page">
      <div className="page-head">
        <p className="kicker">Compare</p>
        <h1>Compare Two Builds</h1>
        <p className="lede">Put two builds side by side to see what each costs, what it weighs, whether everything fits, and which parts differ. Pick from your saved builds, our starter builds, the Community page, or paste a build link.</p>
      </div>

      <div className="cmp-grid cmp-heads">
        <span className="cmp-label" aria-hidden="true" />
        {side(0, fa)}
        {side(1, fb)}
      </div>

      {fa && fb && (
        <>
          <section className="card cmp-table" aria-label="Totals">
            <h2 className="card-title" id={GLANCE_TITLE}>At a Glance</h2>
            <CmpTable title={GLANCE_TITLE} fa={fa} fb={fb}>
              <FactRow label={fa.ownedCount || fb.ownedCount ? 'Left to Buy' : 'Total at Best Prices'} a={withNote(fa.toBuy, fa.toBuyNote)} b={withNote(fb.toBuy, fb.toBuyNote)} diff={priceDiff(fa, fb, fa.toBuy, fb.toBuy)} />
              {(fa.ownedCount > 0 || fb.ownedCount > 0) && (
                <FactRow label="Full Price, New" a={withNote(fa.full, fa.fullNote)} b={withNote(fb.full, fb.fullNote)} diff={fullPriceDiff(fa, fb)} />
              )}
              {(fa.ownedCount > 0 || fb.ownedCount > 0) && <FactRow label="Parts You Own" a={String(fa.ownedCount)} b={String(fb.ownedCount)} />}
              <FactRow label="Weight, Unloaded" a={weightText(fa, fb)} b={weightText(fb, fa)} diff={weightDiff(fa, fb)} />
              <FactRow label="Parts" a={fa.partsText} b={fb.partsText} />
              <FactRow label="Fit" a={<StatusText f={fa} />} b={<StatusText f={fb} />} />
              {(fa.issues.length > 0 || fb.issues.length > 0) && (
                <FactRow label="Fit Notes" a={<IssueList issues={fa.issues} />} b={<IssueList issues={fb.issues} />} />
              )}
            </CmpTable>
          </section>

          <section className="card cmp-table" aria-label="Parts">
            <div className="cmp-table-head">
              <h2 className="card-title" id={PARTS_TITLE}>Part by Part</h2>
              <label className="toggle" htmlFor="cmp-diff">
                <input id="cmp-diff" type="checkbox" checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} />
                <span>Only Show Differences</span>
              </label>
            </div>
            <PartRows fa={fa} fb={fb} onlyDiff={onlyDiff} />
          </section>
        </>
      )}
    </div>
  );
}

const GLANCE_TITLE = 'cmp-glance-title';
const PARTS_TITLE = 'cmp-parts-title';

/**
 * A comparison grid read as a table: a hidden first row names each column for its build, so a screen reader says
 * which build a figure belongs to. The wrapper has no class, so the card and the rows' grid look as they did.
 */
function CmpTable({ title, fa, fb, children }: { title: string; fa: Facts; fb: Facts; children: ReactNode }) {
  return (
    <div role="table" aria-labelledby={title}>
      <div className="sr" role="row">
        <span role="cell" />
        <span role="columnheader">{`Build A: ${fa.item.name}`}</span>
        <span role="columnheader">{`Build B: ${fb.item.name}`}</span>
      </div>
      {children}
    </div>
  );
}

/** A lower price wins: it says how much less that build costs. */
function moneyDiff(x: number, y: number): [ReactNode, ReactNode] | undefined {
  if (Math.abs(x - y) < 0.5) return undefined;
  return x < y ? [`${money(y - x)} less`, null] : [null, `${money(x - y)} less`];
}
/**
 * Whether the two builds can be called cheaper or lighter at all: the same platform, every required part in on both
 * sides, and no conflict on either. An unfinished or unbuildable build, or a rifle against a pistol, wins nothing.
 * Warnings (checks, legal notices) don't hold a verdict back.
 */
const comparable = (fa: Facts, fb: Facts) => fa.platform.id === fb.platform.id && fa.allRequired && fb.allRequired && fa.errors === 0 && fb.errors === 0;
/** The price verdict, only between comparable builds. */
const priceDiff = (fa: Facts, fb: Facts, x: number, y: number) => (comparable(fa, fb) ? moneyDiff(x, y) : undefined);
/** Full Price, New also leaves out an own unlisted part, which has no price, so neither side may hold one. */
const fullPriceDiff = (fa: Facts, fb: Facts) => (fa.noOwnUnlisted && fb.noOwnUnlisted ? priceDiff(fa, fb, fa.full, fb.full) : undefined);

const rifleUnits = (f: Facts, g: Facts) => f.platform.family === 'Rifle' || g.platform.family === 'Rifle';
const weightText = (f: Facts, g: Facts) => (f.weight.counted ? `${f.weight.estimated ? '≈ ' : ''}${formatWeight(f.weight.oz, rifleUnits(f, g))}` : '—');
function weightDiff(fa: Facts, fb: Facts): [ReactNode, ReactNode] | undefined {
  const d = fa.weight.oz - fb.weight.oz;
  // Only between comparable builds with a weight for every part on the gun.
  if (!comparable(fa, fb) || !fa.allWeighed || !fb.allWeighed) return undefined;
  if (!fa.weight.counted || !fb.weight.counted || Math.abs(d) < 0.5) return undefined;
  const t = `${formatWeight(Math.abs(d), rifleUnits(fa, fb))} lighter`;
  return d < 0 ? [t, null] : [null, t];
}

/** A total, with its notes when some of its prices are estimates or some of its parts have no price. */
const withNote = (total: number, note: string): ReactNode => (note ? <>{money(total)} <small className="dim">{note}</small></> : money(total));

function FactRow({ label, a, b, diff }: { label: string; a: ReactNode; b: ReactNode; diff?: [ReactNode, ReactNode] }) {
  return (
    <div className="cmp-grid cmp-row" role="row">
      <span className="cmp-label" role="rowheader">{label}</span>
      <span className={'cmp-cell' + (diff?.[0] ? ' better' : '')} role="cell">{a}{diff?.[0] && <span className="cmp-diff">{diff[0]}</span>}</span>
      <span className={'cmp-cell' + (diff?.[1] ? ' better' : '')} role="cell">{b}{diff?.[1] && <span className="cmp-diff">{diff[1]}</span>}</span>
    </div>
  );
}

function StatusText({ f }: { f: Facts }) {
  return <span className={'status small ' + f.status.cls}>{f.status.text}{f.checks > 0 && !f.status.complete && f.status.cls !== 'error' ? `, ${f.checks} to check` : ''}</span>;
}

function IssueList({ issues }: { issues: Issue[] }) {
  const shown = issues.filter((i) => i.severity !== 'info');
  if (!shown.length) return <span className="dim">None</span>;
  return <ul className="cmp-issues">{shown.map((i, n) => <li key={n} className={issueClass('row-issue', i)}>{i.message}</li>)}</ul>;
}

/** Owner-approved wording (2026-12-13). */
export const SAME_JOB_JOIN = ' / ';

const GLOCKS = ['glock9', 'glock43x', 'glock20'];
const SIGS = ['p320', 'p365'];
/** The pistols bought whole, with upgrade parts on top. */
const BASE_PISTOLS = ['mp2', 'hellcat'];

/**
 * Slots that do the same job on different pistols under different ids, so Part by Part puts them on one row. Each
 * group lists, per set of platforms, the slot id that does that job there. Only slots that clearly do one job.
 * A Sig's fire control unit stays on its own row on purpose (owner decision, 2026-12-13): it is the serialized
 * chassis, not a trigger alone, so it pairs with neither a Glock's trigger and frame parts nor an M&P's trigger.
 */
export const SAME_JOB: { platforms: string[]; slot: string }[][] = [
  // The part you hold that the rest is built on: a Glock's frame, a Sig's grip module.
  [{ platforms: GLOCKS, slot: 'frame' }, { platforms: SIGS, slot: 'grip' }],
  // The recoil spring (a Glock's comes as an assembly).
  [{ platforms: [...GLOCKS, ...BASE_PISTOLS], slot: 'rsa' }, { platforms: SIGS, slot: 'spring' }],
  // The trigger: a Glock's comes with its frame parts.
  [{ platforms: GLOCKS, slot: 'fcg' }, { platforms: BASE_PISTOLS, slot: 'trigger' }],
];
const jobOf = (platform: string, slot: string) => SAME_JOB.findIndex((g) => g.some((x) => x.slot === slot && x.platforms.includes(platform)));

/**
 * Slot ids that a rifle and a pistol use for different parts: an AR's pistol grip is not a pistol's grip module, and
 * an AR's trigger group is not a pistol's drop-in trigger.
 */
const NOT_ACROSS_FAMILIES = new Set(['grip', 'trigger']);

/** The slot on B's platform that does the job of A's slot, if any: the same id, or a same-job pair. */
function matchingSlot(pa: Facts['platform'], slot: Slot, pb: Facts['platform']): Slot | undefined {
  const same = pb.slots.find((s) => s.id === slot.id);
  if (same) return pa.family !== pb.family && NOT_ACROSS_FAMILIES.has(slot.id) ? undefined : same;
  const job = jobOf(pa.id, slot.id);
  return job < 0 ? undefined : pb.slots.find((s) => jobOf(pb.id, s.id) === job);
}

export function PartRows({ fa, fb, onlyDiff }: { fa: Facts; fb: Facts; onlyDiff: boolean }) {
  // Slots line up by id, so an AR-15 and an AR-10, or two Glocks, compare part for part; a pistol's same-job slots
  // under other ids share a row too.
  const used = new Set<string>();
  const paired: { a?: Slot; b?: Slot }[] = fa.platform.slots.map((a) => {
    const b = matchingSlot(fa.platform, a, fb.platform);
    if (!b || used.has(b.id)) return { a };
    used.add(b.id);
    return { a, b };
  });
  const pairs = [...paired, ...fb.platform.slots.filter((s) => !used.has(s.id)).map((b): { a?: Slot; b?: Slot } => ({ b }))];
  const rows = pairs.map(({ a, b }) => {
    const pa = a && fa.build[a.id];
    const pb = b && fb.build[b.id];
    // A side without the slot holds nothing: no part, no own part, nothing owned.
    const has = (f: Facts, s: Slot | undefined, mark: 'other' | 'owned') => !!s && f.owned[mark].has(s.id);
    const same = (pa?.id ?? '') === (pb?.id ?? '') && has(fa, a, 'other') === has(fb, b, 'other') && has(fa, a, 'owned') === has(fb, b, 'owned');
    const label = a && b && a.name !== b.name && a.id !== b.id ? `${a.name}${SAME_JOB_JOIN}${b.name}` : (a ?? b)!.name;
    return { key: a ? a.id : `b-${b!.id}`, a, b, label, same };
  }).filter((r) => !onlyDiff || !r.same);
  if (!rows.length) return <p className="dim cmp-none">These two builds use the same parts.</p>;
  return (
    <CmpTable title={PARTS_TITLE} fa={fa} fb={fb}>
      {rows.map(({ key, a, b, label, same }) => (
        <div key={key} className={'cmp-grid cmp-row' + (same ? ' same' : ' differs')} role="row">
          <span className="cmp-label" role="rowheader">{label}</span>
          <PartCell f={fa} slot={a} />
          <PartCell f={fb} slot={b} />
        </div>
      ))}
    </CmpTable>
  );
}

const FIT_TEXT: Partial<Record<RegionState, string>> = { warn: 'Check', error: 'Conflict' };

/** One build's cell in a Part by Part row: no slot means the row's job has no slot on that build's platform. */
function PartCell({ f, slot }: { f: Facts; slot: Slot | undefined }) {
  if (!slot) return <span className="cmp-cell dim" role="cell">Not on {nameWithArticle(f.platform.name)}</span>;
  const part: Part | undefined = f.build[slot.id];
  if (f.owned.other.has(slot.id)) return <span className="cmp-cell" role="cell"><span className="dim">Your own part, not in our list</span><span className="cmp-price owned-note">You Own It</span></span>;
  if (!part) return <span className="cmp-cell dim" role="cell">{slot.required ? 'Not chosen yet' : 'None'}</span>;
  const best = bestOffer(part);
  const fit = FIT_TEXT[f.states[slot.id]];
  return (
    <span className="cmp-cell" role="cell">
      <span><span className="brand-dim">{part.brand}</span> {part.name}</span>
      <span className="cmp-price">
        {f.owned.owned.has(slot.id) ? <span className="owned-note">You Own It</span> : best ? <span>{money(best.price)}{isEstimate(best) && <small className="to-buy"> {ESTIMATE_LABEL}</small>}{isLiveOutOfStock(best) && <>{' '}<small className="to-buy oos">{OUT_OF_STOCK_LABEL}</small></>}</span> : '—'}
        {fit && <span className={'fit-tag ' + f.states[slot.id]}>{fit}</span>}
      </span>
    </span>
  );
}

/* ----------------------------------------------------------------- chooser */

type Source = 'saved' | 'current' | 'starter' | 'community' | 'link';

/** Owner-approved wording (2026-11-27). */
export const COMMUNITY_LOAD_FAILED = "Community builds couldn't load right now. Please try again later.";

/**
 * The chooser's community builds: loading, the list (the first 40), none yet, or that they couldn't be loaded.
 * A failed load is never shown as "none yet". The error block is the Community page's (src/CommunityPage.tsx).
 */
export function CommunityChoices({ community, failed, onRetry, row }: {
  community: CommunityBuild[] | null; failed: boolean; onRetry: () => void; row: (c: CommunityBuild) => ReactNode;
}) {
  if (failed) return (
    <div className="load-error">
      <p className="form-error" role="alert">{COMMUNITY_LOAD_FAILED}</p>
      <button className="btn" onClick={onRetry}>Try Again</button>
    </div>
  );
  if (community === null) return <p className="dim">Loading community builds…</p>;
  if (community.length === 0) return <p className="dim">No community builds to show yet.</p>;
  return <ul className="cmp-options scroll">{community.slice(0, 40).map(row)}</ul>;
}

/**
 * The community build a pasted `/c/` link names: from the chooser's loaded list when it's there, else asked for by id.
 * "May have been removed" is said only when the service answers that the build isn't there, or it's for a platform
 * the site doesn't have. A service that can't be reached or doesn't answer properly says so in its own words (src/community.ts).
 */
export async function linkedCommunityBuild(id: string, loaded: CommunityBuild[] | null): Promise<{ build: CommunityBuild } | { error: string }> {
  let hit: CommunityBuild | undefined;
  try { hit = loaded?.find((x) => x.id === id) ?? await getBuild(id); } catch (e) { return { error: (e as Error).message }; }
  if (!hit || !PLATFORMS.some((p) => p.id === canonicalPlatform(hit.platform))) return { error: "We couldn't find that community build. It may have been removed." };
  return { build: hit };
}

/** Marks a form busy while `work` runs, and clears the mark however it ends: an answer or an error. */
export async function whileBusy<T>(setBusy: (busy: boolean) => void, work: () => Promise<T>): Promise<T> {
  setBusy(true);
  try { return await work(); } finally { setBusy(false); }
}

/** `skipCurrent`: open on another source than the build in progress, so both sides don't start on the same build. */
function Chooser({ label, titleId, saved, current, other, lastPlatform, skipCurrent, onPick, onNote }: {
  label: string; titleId: string; saved: SavedBuild[]; current: CurrentBuild | null;
  other: CompareItem | null; lastPlatform: string; skipCurrent: boolean; onPick: (item: CompareItem) => void; onNote?: (text: string) => void;
}) {
  const sources: [Source, string][] = [
    ...(saved.length ? [['saved', 'My Builds'] as [Source, string]] : []),
    ...(current ? [['current', 'Current Build'] as [Source, string]] : []),
    ['starter', 'Starter Builds'], ['community', 'Community'], ['link', 'Paste a Link'],
  ];
  const [src, setSrc] = useState<Source>((sources.find(([k]) => !skipCurrent || k !== 'current') ?? sources[0])[0]);
  const [platform, setPlatform] = useState(other?.platform ?? current?.platform ?? lastPlatform);
  const [community, setCommunity] = useState<CommunityBuild[] | null>(null);
  /** The community builds couldn't be loaded. Try Again clears it, which asks for them again. */
  const [failed, setFailed] = useState(false);
  const [link, setLink] = useState('');
  const [error, setError] = useState<string | null>(null);
  /** A pasted community link is being checked (up to 10 seconds): the form says it's busy and Compare waits. */
  const [busy, setBusy] = useState(false);
  /** A failed check asks for the Compare button to get the focus back, once the page has drawn it enabled again. */
  const [refocus, setRefocus] = useState(false);
  useEffect(() => { if (!refocus) return; focusLinkButtonIfLost(document, `cmp-link-${label}`); setRefocus(false); }, [refocus, label]);
  /** Counts every change of the link box or the tab, so a slow answer can tell the visitor has moved on. */
  const changed = useRef({ link, src, n: 0 });
  if (changed.current.link !== link || changed.current.src !== src) changed.current = { link, src, n: changed.current.n + 1 };
  useEffect(() => {
    if (src !== 'community' || community || failed) return;
    listBuilds(null, 'top').then(setCommunity).catch(() => setFailed(true));
  }, [src, community, failed]);

  const option = (key: string, name: string, meta: string, item: CompareItem) => (
    <li key={key}>
      <button className="cmp-option" onClick={() => onPick(item)}>
        <span className="cmp-option-name">{name}</span>
        <span className="cmp-option-meta">{meta}</span>
      </button>
    </li>
  );
  const totalText = (pid: string, sel: Selection) => {
    const { platform: p, build } = buildOf(pid, sel);
    const note = totalNotes(estimateNote(estimatedOf(p, build, ownedOf(sel).owned)), noPriceNote(unpricedOf(p, build, ownedOf(sel).owned)));
    return `${p.name} · ${money(totalOf(p, build, ownedOf(sel).owned))}${note ? ` (${note})` : ''}`;
  };

  /** Says so when a pasted link named parts the site no longer lists. */
  const leftOut = (n: number) => { const note = unlistedNote(n); if (note) onNote?.(note); };
  const pasteLink = async () => {
    if (busy) return;
    setError(null);
    const got = parseBuildLink(link);
    if (!got) { setError("That doesn't look like a Drop-In Builds link. Use Copy Link on a build, then paste it here."); return; }
    if ('communityId' in got) {
      const asked = changed.current.n;
      const found = await whileBusy(setBusy, async () => await linkedCommunityBuild(got.communityId, community));
      // The visitor changed the link or the tab while it was checked: the answer is for a box they have left.
      if (changed.current.n !== asked) return;
      if ('error' in found) { setError(found.error); setRefocus(true); return; }
      const hit = found.build;
      onPick({ kind: 'Community', name: hit.name, ...sourceIds(null, hit.id), platform: canonicalPlatform(hit.platform), selection: selectionFromParts(hit.platform, hit.parts) });
      leftOut(unlistedParts(hit.parts));
      return;
    }
    const p = PLATFORMS.find((x) => x.id === got.platform)!;
    onPick({ kind: 'Shared Link', name: `Shared ${p.name} build`, platform: got.platform, selection: got.selection });
    leftOut(got.unlisted);
  };

  return (
    <div className="cmp-chooser card">
      <p className="kicker">Build {label}</p>
      <h2 id={titleId} tabIndex={-1}>Choose a Build</h2>
      <div className="filters" role="group" aria-label="Where the build comes from">
        {sources.map(([k, name]) => (
          <button key={k} aria-pressed={src === k} className={'chip' + (src === k ? ' on' : '')} onClick={() => setSrc(k)}>{name}</button>
        ))}
      </div>
      {src === 'saved' && (
        <ul className="cmp-options">
          {saved.map((s) => option(s.id, s.name, totalText(s.platform, s.selection), { kind: 'My Builds', name: s.name, platform: s.platform, selection: s.selection, ...sourceIds(s.id) }))}
        </ul>
      )}
      {src === 'current' && current && (
        <ul className="cmp-options">
          {option('current', current.name ?? 'The build in the builder', totalText(current.platform, current.selection),
            { kind: 'Current Build', name: current.name ?? (({ platform: p, build }) => `Your ${p.modelOf?.(build)?.name ?? p.name} build`)(buildOf(current.platform, current.selection)), platform: current.platform, selection: { ...current.selection }, ...sourceIds(current.savedId, current.communityId) })}
        </ul>
      )}
      {src === 'starter' && (
        <>
          <label className="sr" htmlFor={`cmp-platform-${label}`}>Platform</label>
          <select id={`cmp-platform-${label}`} className="cmp-select" value={platform} onChange={(e) => setPlatform(e.target.value)}>
            {PLATFORMS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <ul className="cmp-options">
            {FEATURED.filter((fb) => fb.platform.id === platform).map((fb) => option(fb.id, fb.name, totalText(fb.platform.id, fb.selection),
              { kind: 'Starter Build', name: fb.name, platform: fb.platform.id, selection: fb.selection }))}
          </ul>
        </>
      )}
      {src === 'community' && (
        <CommunityChoices community={community} failed={failed} onRetry={() => setFailed(false)} row={(c) => {
          const sel = selectionFromParts(c.platform, c.parts);
          return option(c.id, c.name, `${totalText(c.platform, sel)} · ${c.votes} vote${c.votes === 1 ? '' : 's'}`, { kind: 'Community', name: c.name, platform: c.platform, selection: sel, ...sourceIds(null, c.id) });
        }} />
      )}
      {src === 'link' && (
        <form className="cmp-link" aria-busy={busy || undefined} onSubmit={(e) => { e.preventDefault(); void pasteLink(); }}>
          <label className="sr" htmlFor={`cmp-link-${label}`}>Build link</label>
          <input id={`cmp-link-${label}`} type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://dropinbuilds.com/?b=…" />
          <button className="btn primary" type="submit" disabled={busy || !link.trim()}>Compare</button>
          {error && <p className="form-error" role="alert">{error}</p>}
        </form>
      )}
    </div>
  );
}
