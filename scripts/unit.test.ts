// Unit tests for the fit engine, build status and saved builds / share links, run against the real catalog.
// Bundled with esbuild by `npm test` (like check-data), then run with node (node --test skips files under node_modules).
import { mock, test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { Fragment, createElement, isValidElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { awarenessFor } from '../src/awareness';
import { PLATFORMS } from '../src/data/index';
import { RETIRED_IDS, currentId, currentSelection } from '../src/data/index';
import { loadCompare } from '../src/Compare';
import { parseBuildLink } from '../src/Compare';
import { MARK_PREFIX, readSharedLink, unlistedNote, unlistedParts } from '../src/store';
import { NFA_SHORT_NOTICE, PAUSED, SBR_MESSAGE, VERTICAL_GRIP_MESSAGE, parts as buildParts, shortBarrelStockIssue } from '../src/data/helpers';
import { biggestDrops, daysAgo, firstLiveDay, hasHistory, partSeries, priceOn, recentChange, seriesOf } from '../src/data/history';
import { totalSeries } from '../src/data/history';
import { PriceChart } from '../src/PriceChart';
import { totalParts } from '../src/store';
import { baseSelection, bestOffer, candidateIssues, issuesFor, listedParts, noPriceNote, ownedOf, partsLabel, placementOf, presetSelection, priceRange, selectionTokens, singleRetailerCarts, toBuild, toBuyIds, unpricedCount, worst, type Selection } from '../src/engine';
import { estimateNote, estimatedCount, isEstimate, money, priceLabel, totalNotes } from '../src/engine';
import { pricedRetailerCount } from '../src/engine';
import { findParts } from '../src/find';
import { isLink, LINK_MAX, QUERY_MAX } from '../src/find';
import { Candidate } from '../src/Picker';
import { buildStatus, statesFor } from '../src/status';
import * as Status from '../src/status';
import * as DrawerBack from '../src/drawerHistory';
import * as Callouts from '../src/callouts';
import { isPlural as slotIsPlural } from '../src/text';
import { titleCase } from '../src/text';
import { droppedBuilds, savedPrices } from '../src/store';
import { loadSavedBuilds, priceChanges, priceSnapshot, readSharedBuild, selectionFromParts, storeSavedBuilds, totalOf, unpricedOf, type SavedBuild } from '../src/store';
import { Dock, PartsList, Summary, toLegalNotice } from '../src/BuilderPage';
import { ChipTotal } from '../src/BuilderPage';
import { FoundRow } from '../src/OwnedFinder';
import { FEATURED, estimatedOf } from '../src/store';
import { ComparePage, PartRows, factsOf } from '../src/Compare';
import { formatWeight } from '../src/weight';
import { HomePage } from '../src/HomePage';
import { FAQ_ALL, FAQ_HEADING, FAQ_PICKS, GUIDE_LINKS, MODEL_NEUTRAL_GUIDES, guideLinksFor } from '../src/guides/picks';
import { GuideLinks } from '../src/GuideLinks';
import { focusHeading, plainClick } from '../src/nav';
import { createHash } from 'node:crypto';
import { CommunityPage as CommunityPageView } from '../src/CommunityPage';
import { canonicalPlatform as builderIdOf } from '../src/data/index';
import { platformsIndexPage as allPlatformsPage } from '../src/guides/render';
import { BuildCard, ChangeChip, legalOnly } from '../src/ui';
import { PAGE_VIEWS, feedbackPage, guidePage, indexPage, notFoundPage, platformPage, privacyPage, sitemap, termsPage } from '../src/guides/render';
import { platformSlug, robots } from '../src/guides/render';
import { PRIVACY_MD, TERMS_MD, legalHtml } from '../src/guides/legal';
import { AlertsPanel } from '../src/SavedPage';
import { SavedPage } from '../src/SavedPage';
import { GUIDES, type FitChart } from '../src/guides/content';
import { RETAILERS } from '../src/data/retailers';
import { buyUrl, knownRetailer, offerUrl, retailerName, tagged } from '../src/data/retailers';
import * as Retailers from '../src/data/retailers';
import * as BuyList from '../src/partsList';
import * as Engine from '../src/engine';
import { LegalNotice } from '../src/ui';
import * as Builder from '../src/BuilderPage';
import * as Picking from '../src/Picker';
import { PHONE_QUERY, useMedia } from '../src/ui';
import { UNKNOWN_RETAILER_OFFERS } from '../src/data/helpers';
import * as Chart from '../src/PriceChart';
import { priceHtml } from '../src/guides/render';
import { ERROR_MESSAGE, ErrorBoundary } from '../src/ui';
import { COPY_LINK_LEAD, DRAWER_OPEN, TOAST_CLOSE, TOAST_LINK_ID, TOAST_MS, ToastView, toastAfterChange, toastHideMs } from '../src/ui';
import type { ReactElement } from 'react';
import * as SendLink from '../src/sendLink';
import PRICES_JSON from '../data/prices.json';
import { priceIndex } from './og-index';
import { publishedIndex } from './og-index';
import { loadPersisted } from '../src/App';
import { CLEARED_TEXT, draftEntry, keptOpen, openDraft, openedFactoryText, openedLinkText, openedText, replaceDraft, startedOverText, switchedText, undoAfter, type Draft } from '../src/draft';
import { loadKeptOpen } from '../src/App';
import { TIER_LABEL as STARTER_NAMES, linkNamesNoParts } from '../src/store';
import { TOAST_UNDO_TEXT_ID, UNDO_LABEL, UNDO_TOAST_MS, UndoToastBody, noteDue } from '../src/ui';
import { focusById, focusFree, nextFocus, titleId } from '../src/ui';
import * as SavedView from '../src/SavedPage';
import { recordHistory } from './price-history.mjs';
import { cardTotalWords } from './og-index';
import { retailersFrom } from './sources.mjs';
import { cardNotice } from './og-notice';
import MOVE_CASES from './price-move-cases.json';
import history from '../data/price-history.json';
import ESTIMATE_ERA from '../data/estimate-era-parts.json';
import sources from '../data/sources.json';
import type { Issue, Offer, Part, Platform } from '../src/types';
import { INLINE_OFFERS, productKey } from '../src/data/helpers';
import { missingWeightProblem, sameProductProblems } from './same-product-guard.mjs';
import { LIVE_ONLY_STARTERS, catalogPriced, starterPriceProblems } from './starter-price-guard.mjs';
import LIST_PRICES_JSON from '../data/list-prices.json';
import WEIGHTS_JSON from '../data/weights.json';
import APPROVALS_JSON from '../data/price-approvals.json';
import { PRICES_READ_AT, readAtInstant } from '../src/data/index';
import { mergeSavedBuilds } from '../src/store';
import { readAgainInto, signupAfter, storageChange } from '../src/App';
import { checkAlertSignup, loadAlertSignup, stopAlerts, storeAlertSignup, syncAlertBuilds, type AlertSignup } from '../src/alerts';
import { loadWithRetry } from '../src/drawings';
import { stockedRange } from '../src/engine';
import { featuredBuilds, getBuild, listBuilds, recordBuyClick, reportBuild, setVote, shareBuild } from '../src/community';
import { liveCheckedAts } from '../src/data/helpers';
import { STALE_AFTER_MS, STALE_OFFER_LABEL, STALE_PRICES_LABEL, isStale, offerAgeLabel, offerAgeText, priceStatus, shortDate } from '../src/ui';
import App from '../src/App';
import { runInNewContext } from 'node:vm';
import type { CommunityBuild } from '../src/community';
import { nameWithArticle } from '../src/text';
import { PLATFORM_NAMES as WORKER_PLATFORM_NAMES, nameWithArticle as workerNameWithArticle } from '../worker/src/share.js';
import { TIER_LABEL } from '../src/store';
import * as Store from '../src/store';
import * as Ui from '../src/ui';
import { ALERTS_BEHIND, ALERTS_UNREACHABLE, ALERTS_UNSENT_KEY, alertsAvailable, alertsBehindAfter, loadAlertsUnsent, signUpForAlerts, storeAlertsUnsent } from '../src/alerts';
import { COMMUNITY_LOAD_FAILED, CommunityChoices } from '../src/Compare';
import * as CommunityView from '../src/CommunityPage';
import * as Drafts from '../src/draft';
import * as compareModule from '../src/Compare';
import { myVotes } from '../src/community';
import * as Drawing from '../src/Blueprint';
import * as Drawings from '../src/drawings';
import { SIG_MODULE_PHOTOS } from '../src/data/sigModulePhotos';
import * as Nav from '../src/nav';
import * as Render from '../src/guides/render';

/** The catalog's offers from stores missing from RETAILERS, as noted while it was built: taken before any test adds its own. */
const CATALOG_UNKNOWN_AT_LOAD = [...UNKNOWN_RETAILER_OFFERS];
const platform = (id: string) => PLATFORMS.find((p) => p.id === id)!;
const ar15 = platform('ar15');
const glock = platform('glock9');
const part = (p: typeof ar15, id: string) => p.parts.find((x) => x.id === id)!;
const errors = (p: typeof ar15, sel: Selection) => issuesFor(p, toBuild(p, sel)).filter((i) => i.severity === 'error');

/* ------------------------------------------------------------------ fit engine and status */

test('the factory AR-15 is complete and compatible', () => {
  const sel = baseSelection(ar15);
  const build = toBuild(ar15, sel);
  assert.deepEqual(errors(ar15, sel), []);
  assert.deepEqual(buildStatus(ar15, build, issuesFor(ar15, build)), { cls: 'ok', text: 'Complete and compatible', complete: true });
});

test('a 5/8x24 brake on a 1/2x28 AR-15 barrel is a conflict on both parts', () => {
  const sel = { ...baseSelection(ar15), muzzle: 'ar-mz-pa' };
  const { issues, states } = statesFor(ar15, toBuild(ar15, sel));
  const conflict = issues.filter((i) => i.severity === 'error');
  assert.equal(conflict.length, 1);
  assert.deepEqual([...conflict[0].slots].sort(), ['barrel', 'muzzle']);
  assert.equal(states.muzzle, 'error');
  assert.equal(states.barrel, 'error');
  assert.equal(states.lower, 'ok');
  assert.equal(states.optic, 'empty');
  assert.deepEqual(buildStatus(ar15, toBuild(ar15, sel), issues), { cls: 'error', text: '1 conflict to fix', complete: false });
  // The picker flags the brake before it's added, and not a matching device.
  const build = toBuild(ar15, baseSelection(ar15));
  assert.ok(candidateIssues(ar15, build, part(ar15, 'ar-mz-pa')).some((i) => i.severity === 'error'));
  assert.deepEqual(candidateIssues(ar15, build, part(ar15, 'ar-mz-vg6')).filter((i) => i.severity === 'error'), []);
});

test('a Glock 17 barrel in a Glock 19 slide is a conflict', () => {
  const sel = { ...baseSelection(glock), barrel: 'g17-bbl-oem5' };
  assert.deepEqual(errors(glock, baseSelection(glock)), []);
  const conflict = errors(glock, sel);
  assert.ok(conflict.some((i) => i.slots.includes('slide') && i.slots.includes('barrel')));
  assert.equal(buildStatus(glock, toBuild(glock, sel), conflict).cls, 'error');
});

test('a missing required part counts unless the builder has their own', () => {
  const { barrel, ...sel } = baseSelection(ar15);
  assert.ok(barrel);
  const build = toBuild(ar15, sel);
  const issues = issuesFor(ar15, build);
  assert.deepEqual(buildStatus(ar15, build, issues), { cls: 'warn', text: '1 required part missing', complete: false });
  const { other } = ownedOf({ ...sel, '+barrel': 'other' });
  assert.deepEqual(buildStatus(ar15, build, issues, other), { cls: 'ok', text: 'Complete and compatible', complete: true });
  assert.equal(buildStatus(ar15, {}, []).text, `${ar15.slots.filter((s) => s.required).length} required parts missing`);
});

test('the status names the next required part in build order, and its button says "Next: choose a barrel"', () => {
  const noop = () => {};
  const required = ar15.slots.filter((s) => s.required);
  // Nothing chosen: the first required slot in build order.
  assert.equal(Status.nextRequired(ar15, {})?.id, required[0].id);
  // One missing: that one. The wording is the owner's pattern, the slot name in lower case.
  const { barrel, ...sel } = baseSelection(ar15);
  assert.ok(barrel);
  const build = toBuild(ar15, sel);
  assert.equal(Status.nextRequired(ar15, build)?.id, 'barrel');
  assert.equal(Status.nextPartLabel(Status.nextRequired(ar15, build)!), 'Next: choose a barrel');
  // Two missing: the earlier one in build order, whichever was removed first.
  const [first, second] = required;
  const two = { ...baseSelection(ar15) };
  delete two[second.id];
  delete two[first.id];
  assert.equal(Status.nextRequired(ar15, toBuild(ar15, two))?.id, first.id);
  // The builder's own unlisted part fills its slot, a missing optional part is never next, and a complete build has nothing next.
  assert.equal(Status.nextRequired(ar15, build, ownedOf({ ...sel, '+barrel': 'other' }).other), null);
  assert.equal(Status.nextRequired(ar15, toBuild(ar15, baseSelection(ar15))), null);
  assert.ok(ar15.slots.some((s) => !s.required && !baseSelection(ar15)[s.id]), 'the base build leaves an optional slot empty');
  // It still names the missing part while a conflict leads the status line.
  assert.equal(Status.nextRequired(ar15, build)?.id, 'barrel');
  // Every required slot on every platform: "a", or "an" before a vowel sound, and no article for a plural name.
  for (const p of PLATFORMS) for (const s of p.slots.filter((x) => x.required)) {
    const label = Status.nextPartLabel(s);
    const name = s.name.toLowerCase();
    const want = slotIsPlural(name) ? name : `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`;
    assert.equal(label, `Next: choose ${want}`, `${p.id} ${s.id}`);
  }
  assert.equal(Status.nextPartLabel({ ...required[0], name: 'Optic Plate' }), 'Next: choose an optic plate');
  assert.equal(Status.NEXT_PART_LEAD, 'Next: choose');

  // The phone dock and the summary each show it as a real button, and nothing when no required part is missing.
  const slot = Status.nextRequired(ar15, build)!;
  const opened: string[] = [];
  const dock = (next: typeof slot | null) => renderToStaticMarkup(createElement(Dock, { total: 100, status: { cls: 'warn', text: '1 required part missing' }, toBuy: false, noPrice: '', legal: false, next, onNext: (id: string) => opened.push(id) }));
  assert.ok(dock(slot).includes('<button type="button" class="btn next-part">Next: choose a barrel</button>'), dock(slot));
  assert.doesNotMatch(dock(null), /next-part/);
  assert.doesNotMatch(renderToStaticMarkup(createElement(Dock, { total: 100, status: { cls: 'ok', text: 'x' }, toBuy: false, noPrice: '', legal: false })), /next-part/);
  const summary = (b: typeof build) => {
    const { issues, states } = statesFor(ar15, b);
    return renderToStaticMarkup(createElement(Summary, {
      platform: ar15, build: b, issues, aware: [], states, status: buildStatus(ar15, b, issues), total: totalOf(ar15, b), owned: ownedOf({}), openSaved: null,
      onSave: noop, onShare: async () => {}, onCopyLink: noop, onOpen: noop, onCompare: noop, onFindOwned: noop, next: Status.nextRequired(ar15, b),
    }));
  };
  assert.ok(summary(build).includes('<p class="status warn">1 required part missing</p><button type="button" class="btn next-part">Next: choose a barrel</button>'), 'right under the status line');
  assert.doesNotMatch(summary(toBuild(ar15, baseSelection(ar15))), /next-part/);
  // The button opens that slot's picker (the piece both places share).
  const el = Builder.NextPart({ slot, onOpen: (id: string) => opened.push(id) })!;
  el.props.onClick();
  assert.deepEqual(opened, ['barrel']);
  assert.equal(Builder.NextPart({ slot: null, onOpen: noop }), null);
  // The builder works it out once, from the same build and own-part slots as the status, and hands it to both.
  const src = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.ok(src.includes('  const next = nextRequired(platform, build, owned.other);'));
  assert.equal(src.match(/nextRequired\(/g)?.length, 1);
  assert.match(src, /<Dock [^>]*\bnext=\{next\} onNext=\{setOpenSlot\}/);
  assert.ok(src.includes(' next={next}\n') || src.includes(' next={next}\r\n'), 'the summary gets it too');
  assert.equal(src.match(/<NextPart /g)?.length, 2);
});

/** Every element in a tree a component handed back, outermost first. It doesn't draw the components inside. */
function elementsIn(node: unknown, out: ReactElement[] = []): ReactElement[] {
  if (Array.isArray(node)) for (const n of node) elementsIn(n, out);
  else if (isValidElement(node)) { out.push(node); elementsIn((node.props as { children?: unknown }).children, out); }
  return out;
}

/**
 * Runs a component that keeps state as a plain function inside a throwaway render and hands back the last tree it
 * returned. Each step gets the tree as it stands and presses something in it; the state change that causes makes
 * React run the component again, and the next step sees the new tree. Effects don't run (there is no page).
 */
function treeAfter<P>(component: (props: P) => unknown, props: P, steps: ((tree: ReactElement[]) => void)[] = []): ReactElement[] {
  let tree: ReactElement[] = [];
  let step = 0;
  const Probe = () => {
    tree = elementsIn(component(props));
    if (step < steps.length) steps[step++](tree);
    return null;
  };
  renderToStaticMarkup(createElement(Probe));
  assert.equal(step, steps.length, 'every step ran');
  return tree;
}
const withClass = (tree: ReactElement[], name: string) => tree.filter((e) => typeof e.props.className === 'string' && e.props.className.split(' ').includes(name));

test('the Next button opens the picker for the first required part still missing, from the dock and from the summary; a row\'s chevron opens that row\'s picker', () => {
  const sel = { ...baseSelection(ar15) };
  delete sel.barrel;
  const build = toBuild(ar15, sel);
  const { issues, states } = statesFor(ar15, build);
  const slot = Status.nextRequired(ar15, build)!;
  assert.equal(slot.id, 'barrel');
  /** Presses the Next button a piece of the page drew, and says which picker it asked for. */
  const pressNext = (tree: ReactElement[]) => {
    const buttons = tree.filter((e) => e.type === Builder.NextPart);
    assert.equal(buttons.length, 1);
    Builder.NextPart(buttons[0].props)!.props.onClick();
  };
  // The dock's own button.
  let opened: string[] = [];
  pressNext(treeAfter(Dock, { total: 100, status: { cls: 'warn', text: '1 required part missing' }, toBuy: false, noPrice: '', legal: false, next: slot, onNext: (id: string) => opened.push(id) }));
  assert.deepEqual(opened, ['barrel']);
  // The summary's own button.
  opened = [];
  pressNext(treeAfter(Summary, {
    platform: ar15, build, issues, aware: [], states, status: buildStatus(ar15, build, issues), total: totalOf(ar15, build), owned: ownedOf({}), openSaved: null,
    onSave: noop, onShare: async () => {}, onCopyLink: noop, onOpen: (id: string) => opened.push(id), onCompare: noop, onFindOwned: noop, next: slot,
  }));
  assert.deepEqual(opened, ['barrel']);

  // The builder page hands both the same missing part, and pressing either opens that part's picker.
  const page = { platformId: 'ar15', startPart: null, setPlatformId: noop, selection: sel, setSelection: noop, startOver: noop, openSaved: null, communityOpen: null,
    onSave: noop, onShare: async () => {}, onCopyLink: noop, onBuyClick: noop, onBrowseFeatured: noop, onCompare: noop };
  const pickers = (tree: ReactElement[]) => tree.filter((e) => e.type === Picking.Picker).map((e) => e.props.slot.id);
  const one = <T,>(list: T[]) => { assert.equal(list.length, 1); return list[0]; };
  const first = treeAfter(Builder.BuilderPage, page);
  assert.deepEqual(pickers(first), [], 'no picker until something is pressed');
  assert.equal(one(first.filter((e) => e.type === Dock)).props.next.id, 'barrel');
  assert.equal(one(first.filter((e) => e.type === Summary)).props.next.id, 'barrel');
  assert.deepEqual(pickers(treeAfter(Builder.BuilderPage, page, [(tree) => { const dock = one(tree.filter((e) => e.type === Dock)); dock.props.onNext(dock.props.next.id); }])), ['barrel']);
  assert.deepEqual(pickers(treeAfter(Builder.BuilderPage, page, [(tree) => { const summary = one(tree.filter((e) => e.type === Summary)); summary.props.onOpen(summary.props.next.id); }])), ['barrel']);
  // A complete build has nothing next in either place.
  const full = treeAfter(Builder.BuilderPage, { ...page, selection: baseSelection(ar15) });
  assert.equal(one(full.filter((e) => e.type === Dock)).props.next, null);
  assert.equal(one(full.filter((e) => e.type === Summary)).props.next, null);

  // The chevron at the end of each row: a tap on it opens that row's own picker.
  opened = [];
  const rows = treeAfter(PartsList, { platform: ar15, build, issues, states, hover: null, onHover: noop, onOpen: (id: string) => opened.push(id), onRemove: noop, mounts: {}, onMount: noop, owned: ownedOf({}), onToggleOwn: noop, onBuyClick: noop });
  const chevrons = withClass(rows, 'part-chev');
  assert.equal(chevrons.length, ar15.slots.length);
  for (const c of chevrons) c.props.onClick();
  assert.deepEqual(opened, groupedSlotIds(ar15));
  assert.ok(opened.includes('barrel'));
});

/** A platform's slot ids in the order the parts list draws them (group by group). */
function groupedSlotIds(p: Platform) {
  const groups = [...new Set(p.slots.map((s) => s.group))];
  return groups.flatMap((g) => p.slots.filter((s) => s.group === g).map((s) => s.id));
}

test('the phone layout is asked for at 599px and below, and the page follows the screen as it changes', () => {
  assert.equal(PHONE_QUERY, '(max-width: 599px)');
  // No page (the pre-built home page, these tests): not a phone, and nothing is asked of a window that isn't there.
  let seen: boolean | null = null;
  treeAfter(() => { seen = useMedia(PHONE_QUERY); return null; }, {});
  assert.equal(seen, false);
  // Reading the screen needs a page, so the lines that do it are pinned: the answer is the query's own, read as the
  // page opens and again on every change, and the listener goes when the page does.
  const ui = readFileSync('src/ui.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(ui.includes(`export function useMedia(query: string) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const m = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query) : null;
    if (!m) return;
    const read = () => setOn(m.matches);
    read();
    m.addEventListener('change', read);
    return () => m.removeEventListener('change', read);
  }, [query]);
  return on;
}
`));
  // The style sheet's phone blocks use the same figure, and nothing else in it is keyed to a nearby width.
  const css = readFileSync('src/styles.css', 'utf8');
  assert.equal(css.match(/@media \(max-width: 599px\) \{/g)?.length, 2, 'the toolbar block and the parts list block');
  assert.equal(css.match(/@media \(min-width: 600px\)/g)?.length, 2, 'the tablet column widths, and the Next button\'s hide');
  assert.deepEqual([...new Set(css.match(/\b(59\d|60\d)px\)/g))].sort(), ['599px)', '600px)']);
});

test('placements and owned marks ride along without becoming parts', () => {
  const sel: Selection = { ...baseSelection(ar15), light: 'r-light-hlx', '@light': 'r45', '+lower': 'own' };
  const build = toBuild(ar15, sel);
  assert.deepEqual(Object.keys(build).sort(), Object.keys(sel).filter((k) => !'@+'.includes(k[0])).sort());
  assert.equal(build.light?.id, 'r-light-hlx');
  assert.deepEqual(placementOf(sel), { light: { side: 'right', at: 4.5 } });
  assert.ok(ownedOf(sel).owned.has('lower'));
  assert.ok(!toBuyIds(sel).includes(sel.lower));
  assert.ok(toBuyIds(sel).includes('r-light-hlx'));
});

/* ------------------------------------------------------------------ short barrels with a stock: a legal notice, not a conflict */

const ar9 = platform('ar9');
const ar10 = platform('ar10');
/** The owner-approved wording, byte for byte. */
const SBR_TEXT = 'A barrel under 16" with a stock may be regulated under the National Firearms Act and can require ATF approval before assembly. Some states ban it. Not legal advice: check federal, state and local law before you build.';
const GRIP_TEXT = 'A vertical foregrip on a pistol with a barrel under 16" may be regulated under the National Firearms Act and can require ATF approval. Not legal advice: check federal, state and local law before you build.';
const sbr = (issues: Issue[]) => issues.filter((i) => i.message === SBR_MESSAGE);
const SHORT_AR15 = ['ar-bbl-ba10', 'ar-bbl-ba115', 'ar-bbl-ba300-9', 'ar-bbl-ba75'];
/** One clean full build per short AR-15 barrel: the factory build with a gas tube, rail and muzzle device that suit it. */
const CLEAN_SHORT_AR15: Record<string, Selection> = {
  'ar-bbl-ba75': { barrel: 'ar-bbl-ba75', gastube: 'ar-gt-pistol', handguard: 'ar-hg-mi7' },
  'ar-bbl-ba300-9': { barrel: 'ar-bbl-ba300-9', gastube: 'ar-gt-pistol', handguard: 'ar-hg-mi7', muzzle: 'ar-mz-sf3p30' },
  'ar-bbl-ba10': { barrel: 'ar-bbl-ba10', handguard: 'ar-hg-bcm10' },
  'ar-bbl-ba115': { barrel: 'ar-bbl-ba115', handguard: 'ar-hg-bcm10' },
};
const SBR_WARN = { severity: 'warn', slots: ['barrel', 'stock'], message: SBR_TEXT, legal: true };
const GRIP_WARN = { severity: 'warn', slots: ['foregrip', 'barrel'], message: GRIP_TEXT, legal: true };

test('the short-barrel and vertical-foregrip messages are the approved wording', () => {
  assert.equal(SBR_MESSAGE, SBR_TEXT);
  assert.equal(VERTICAL_GRIP_MESSAGE, GRIP_TEXT);
});

test('an AR-15 barrel under 16" with any stock is a legal warning on both, and the build can still be complete', () => {
  const short = ar15.parts.filter((p) => p.slot === 'barrel' && (p.attrs.length as number) < 16);
  assert.deepEqual(short.map((p) => p.id).sort(), SHORT_AR15);
  const stocks = ar15.parts.filter((p) => p.slot === 'stock');
  assert.ok(stocks.length >= 5);
  for (const b of short)
    for (const s of stocks) {
      // Each barrel's clean build, with a rifle buffer for a rifle-tube stock, so the short-barrel warning is all that's left.
      const rifleTube = !(s.attrs.fits as string[]).includes('carbine');
      const build = toBuild(ar15, { ...baseSelection(ar15), ...CLEAN_SHORT_AR15[b.id], stock: s.id, ...(rifleTube ? { buffer: 'ar-buf-rifle' } : {}) });
      const issues = issuesFor(ar15, build);
      assert.deepEqual(sbr(issues).map((i) => [i.severity, [...i.slots].sort()]), [['warn', ['barrel', 'stock']]], `${b.id} + ${s.id}`);
      assert.deepEqual(sbr(issues).map((i) => i.legal), [true], `${b.id} + ${s.id}`);
      assert.deepEqual(issues.filter((i) => i.severity === 'error'), [], `${b.id} + ${s.id}`);
      assert.equal(statesFor(ar15, build).states.barrel, 'warn', `${b.id} + ${s.id}`);
      assert.equal(statesFor(ar15, build).states.stock, 'warn', `${b.id} + ${s.id}`);
      assert.equal(buildStatus(ar15, build, issues).complete, true, `${b.id} + ${s.id}`);
    }
  // A clean full build with each short barrel is complete, with the legal warning as its one check.
  for (const id of SHORT_AR15) {
    const build = toBuild(ar15, { ...baseSelection(ar15), ...CLEAN_SHORT_AR15[id] });
    assert.equal(build.barrel?.id, id);
    const issues = issuesFor(ar15, build);
    assert.deepEqual(issues.filter((i) => i.severity !== 'info'), [SBR_WARN], id);
    assert.deepEqual(buildStatus(ar15, build, issues), { cls: 'warn', text: 'Complete · 1 check to review', complete: true }, id);
  }
});

test('an AR-15 barrel of 16" or more with any stock raises no short-barrel issue', () => {
  const long = ar15.parts.filter((p) => p.slot === 'barrel' && (p.attrs.length as number) >= 16);
  assert.ok(long.length >= 10);
  for (const b of long)
    for (const s of ar15.parts.filter((p) => p.slot === 'stock'))
      assert.deepEqual(sbr(issuesFor(ar15, toBuild(ar15, { ...baseSelection(ar15), barrel: b.id, stock: s.id }))), [], `${b.id} + ${s.id}`);
});

test('the short AR-15 barrels are listed in the picker and search, and open from links and saved builds', (t) => {
  // A part shows a product link only at a store that prices it, and for these barrels that is a store the nightly job
  // reads. So the test files its own read at one store each barrel has a tracked link at (data/sources.json), and
  // builds the barrel again through parts(): the links below don't depend on which stores answered last night.
  for (const id of SHORT_AR15) {
    const x = part(ar15, id);
    const tracked = RAW_LINKS[productKey(x)] ?? {};
    const store = Object.keys(tracked).find((r) => knownRetailer(r) && !PAUSED.has(r));
    assert.ok(store, `${id} has a tracked link at a store the site shows`);
    fileRow(t, RAW_LIVE, productKey(x), { [store]: { retailer: store, price: 150, inStock: true, url: tracked[store], checkedAt: LIVE_AT } });
    refile(t, x);
    assert.deepEqual(x.offers, [{ retailer: store, price: 150, inStock: true, url: tracked[store], checkedAt: LIVE_AT }], id);
  }
  const listed = listedParts(ar15, 'barrel').map((p) => p.id);
  for (const id of SHORT_AR15) {
    assert.ok(!('hidden' in part(ar15, id)), `${id} has no hidden flag`);
    assert.ok(listed.includes(id), id);
    // The name exactly as listed, inch marks and all.
    assert.ok(findParts(part(ar15, id).name, ar15).here.some((f) => f.part.id === id), `${id} found by name`);
    const url = part(ar15, id).offers.find((o) => o.url)?.url;
    assert.ok(url, `${id} has a product link`);
    // The link above is on the test's own read. What makes it possible on any night is in data/sources.json: a
    // tracked link at a store that is neither paused nor links-only, so the nightly job can read a price there.
    const links = RAW_LINKS[productKey(part(ar15, id))] ?? {};
    const read = Object.keys(links).filter((r) => knownRetailer(r) && !PAUSED.has(r) && !LINKS_ONLY.has(r));
    assert.ok(read.length >= 1, `${id} has a tracked link at a store the nightly job reads`);
    for (const r of read) assert.match(links[r], /^https:\/\/[^\s/]+\/\S+$/, `${id} at ${r}`);
    assert.ok(findParts(url, ar15).here.some((f) => f.part.id === id), `${id} found by link`);
  }
  assert.ok(ar15.parts.every((p) => !('hidden' in p)));
  assert.deepEqual(listed, ar15.parts.filter((p) => p.slot === 'barrel').map((p) => p.id));
  // A share token and a ?b= link resolve the short barrel, and the build shows the short-barrel warning.
  const sel = { ...baseSelection(ar15), ...CLEAN_SHORT_AR15['ar-bbl-ba10'] };
  const back = selectionFromParts('ar15', selectionTokens(sel));
  assert.deepEqual(back, sel);
  Object.defineProperty(globalThis, 'location', { value: { search: `?b=${encodeURIComponent(`ar15~${selectionTokens(sel).join('.')}`)}`, origin: 'https://example.test', pathname: '/' }, configurable: true });
  assert.deepEqual(readSharedBuild(), { platform: 'ar15', selection: sel });
  const build = toBuild(ar15, back);
  assert.equal(build.barrel?.id, 'ar-bbl-ba10');
  const issues = issuesFor(ar15, build);
  assert.deepEqual(sbr(issues), [SBR_WARN]);
  assert.deepEqual(buildStatus(ar15, build, issues), { cls: 'warn', text: 'Complete · 1 check to review', complete: true });
});

test('AR-9: a stock on a short barrel is a legal warning; a brace, or a 16" barrel, is not', () => {
  const at = (over: Selection) => issuesFor(ar9, toBuild(ar9, { ...baseSelection(ar9), ...over }));
  const shortBarrels = ar9.parts.filter((p) => p.slot === 'barrel' && (p.attrs.length as number) < 16);
  const stocks = ar9.parts.filter((p) => p.slot === 'stock' && !p.attrs.brace);
  const braces = ar9.parts.filter((p) => p.slot === 'stock' && p.attrs.brace);
  assert.ok(shortBarrels.length && stocks.length && braces.length);
  for (const b of shortBarrels) {
    for (const s of stocks) assert.deepEqual(sbr(at({ barrel: b.id, stock: s.id })), [SBR_WARN], `${b.id} + ${s.id}`);
    for (const s of braces) {
      assert.deepEqual(sbr(at({ barrel: b.id, stock: s.id })), [], `${b.id} + ${s.id}`);
      assert.deepEqual(at({ barrel: b.id, stock: s.id }).filter((i) => i.severity === 'error' && i.slots.includes('stock')), [], `${b.id} + ${s.id}`);
    }
  }
  for (const s of [...stocks, ...braces]) assert.deepEqual(sbr(at({ barrel: 'a9-bbl-aero16', stock: s.id })), [], s.id);
  const sel = { ...baseSelection(ar9), barrel: 'a9-bbl-faxon85' };
  const issues = issuesFor(ar9, toBuild(ar9, sel));
  assert.deepEqual(issues.filter((i) => i.severity === 'error'), []);
  assert.equal(buildStatus(ar9, toBuild(ar9, sel), issues).complete, true);
});

test('AR-9: a vertical foregrip on a short braced or stockless build is a legal warning; an angled grip or hand stop is not', () => {
  const fgIssues = (sel: Selection) => issuesFor(ar9, toBuild(ar9, sel)).filter((i) => i.severity !== 'info' && i.slots.includes('foregrip'));
  const braced = { ...baseSelection(ar9), barrel: 'a9-bbl-faxon85', stock: 'a9-brace-sba3' };
  const legalPoints = (sel: Selection) => issuesFor(ar9, toBuild(ar9, sel)).filter((i) => i.legal || i.message === GRIP_TEXT);
  for (const fg of ['r-fg-mvg', 'r-fg-bcmvg']) {
    assert.deepEqual(fgIssues({ ...braced, foregrip: fg }), [GRIP_WARN], fg);
    assert.deepEqual(errors(ar9, { ...braced, foregrip: fg }), [], `${fg} braced: no conflicts`);
    const { stock, ...noStock } = { ...braced, foregrip: fg };
    assert.ok(stock);
    assert.deepEqual(fgIssues(noStock), [GRIP_WARN], `${fg} with no stock`);
    assert.deepEqual(errors(ar9, noStock), [], `${fg} with no stock: no conflicts`);
    assert.deepEqual(fgIssues({ ...braced, barrel: 'a9-bbl-aero16', foregrip: fg }), [], `${fg} on 16"`);
    assert.deepEqual(legalPoints({ ...braced, barrel: 'a9-bbl-aero16', foregrip: fg }), [], `${fg} on 16"`);
  }
  // Angled grips and hand stops raise no legal point (the AFG-2 still gets its Picatinny-on-M-LOK check).
  for (const fg of ['r-fg-kag', 'r-fg-afg2', 'r-fg-stop']) {
    assert.deepEqual(legalPoints({ ...braced, foregrip: fg }), [], fg);
    assert.deepEqual(errors(ar9, { ...braced, foregrip: fg }), [], fg);
  }
  // The braced Best Value AR-9 starter build is unchanged and still conflict-free.
  assert.ok(ar9.presets.value.includes('a9-brace-sba3'));
  assert.deepEqual(errors(ar9, presetSelection(ar9, 'value')), []);
});

test('AR-10: a barrel under 16" with a stock is flagged too, though none is listed today', () => {
  assert.ok(ar10.parts.filter((p) => p.slot === 'barrel').every((p) => (p.attrs.length as number) >= 16));
  const build = toBuild(ar10, presetSelection(ar10, 'value'));
  assert.ok(build.stock);
  assert.deepEqual(sbr(ar10.rules(build)), []);
  build.barrel = { ...build.barrel!, attrs: { ...build.barrel!.attrs, length: 14.5 } };
  assert.deepEqual(sbr(ar10.rules(build)), [SBR_WARN]);
  assert.ok(awarenessFor(ar10, build).some((w) => w.level === 'caution' && w.title === 'Short-barreled rifle'));
});

/* ------------------------------------------------------------------ rifle magazines over 10 rounds: a Check your state note */

/** The owner-approved wording (2026-12-10), byte for byte. */
const RIFLE_MAG_TEXT = 'Some states restrict magazines over 10 rounds. Check current law where you live.';
/** The pistol note, unchanged. */
const PISTOL_STATE_TEXT = 'Some states restrict threaded pistol barrels or magazines over 10 rounds. Check current law where you live.';
const rifleMagNotes = (p: ReturnType<typeof platform>, b: ReturnType<typeof toBuild>) => awarenessFor(p, b).filter((w) => w.message === RIFLE_MAG_TEXT);
const STARTER_TIERS = ['base', 'budget', 'value', 'premium'] as const;
const starterBuild = (p: ReturnType<typeof platform>, t: (typeof STARTER_TIERS)[number]) =>
  toBuild(p, t === 'base' ? baseSelection(p) : presetSelection(p, t));

test('rifle mag note: every AR-10 and AR-9 starter has a magazine over 10 rounds and shows the note once, exactly', () => {
  // Which starter pages gain the line: every AR-10 starter (PMAG 20 LR/SR) and every AR-9 starter (G17 17 or PMAG 21 GL9).
  const want: Record<string, Record<string, number>> = {
    ar10: { base: 20, budget: 20, value: 20, premium: 20 },
    ar9: { base: 17, budget: 21, value: 21, premium: 17 },
  };
  for (const p of [ar10, ar9])
    for (const t of STARTER_TIERS) {
      const notes = rifleMagNotes(p, starterBuild(p, t));
      assert.deepEqual(notes, [{ level: 'note', title: 'Check your state', basis: `${want[p.id][t]}-round magazine`, message: RIFLE_MAG_TEXT }], `${p.id} ${t}`);
    }
});

test('rifle mag note: every rifle magazine has a readable capacity, and the note follows it (over 10 shows, 10 or fewer and none do not)', () => {
  const rifles = PLATFORMS.filter((p) => p.family === 'Rifle');
  assert.deepEqual(rifles.map((p) => p.id).sort(), ['ar10', 'ar15', 'ar9']);
  const mags = rifles.flatMap((p) => p.parts.filter((x) => x.slot === 'mag').map((x) => [p, x] as const));
  assert.equal(mags.length, 7, 'AR-10 has 2, AR-9 has 5, AR-15 has none');
  for (const [p, mag] of mags) {
    const chip = mag.specs.map((s) => s.match(/^(\d+) rd$/)).find(Boolean);
    assert.ok(chip, `${mag.id} has an "N rd" capacity chip`);
    const rounds = Number(chip![1]);
    if (mag.attrs.rounds !== undefined) assert.equal(mag.attrs.rounds, rounds, `${mag.id} rounds attr agrees with its chip`);
    const b = toBuild(p, { ...baseSelection(p), mag: mag.id });
    assert.equal(rifleMagNotes(p, b).length, rounds > 10 ? 1 : 0, mag.id);
  }
  const at = (p: ReturnType<typeof platform>, rounds: number | undefined) => {
    const b = starterBuild(p, 'base');
    if (rounds === undefined) delete b.mag;
    else b.mag = { ...b.mag!, specs: b.mag!.specs.map((s) => (/^\d+ rd$/.test(s) ? `${rounds} rd` : s)), attrs: { ...b.mag!.attrs, ...(b.mag!.attrs.rounds !== undefined ? { rounds } : {}) } };
    return rifleMagNotes(p, b).length;
  };
  for (const p of [ar10, ar9]) {
    assert.equal(at(p, 10), 0, `${p.id} 10-round`);
    assert.equal(at(p, 5), 0, `${p.id} 5-round`);
    assert.equal(at(p, 11), 1, `${p.id} 11-round`);
    assert.equal(at(p, 30), 1, `${p.id} 30-round`);
    assert.equal(at(p, undefined), 0, `${p.id} no magazine chosen`);
  }
});

test('rifle mag note: nothing on the AR-15 (no magazine slot) or on pistols; the pistol note is unchanged', () => {
  assert.ok(!ar15.slots.some((s) => s.id === 'mag'));
  for (const t of STARTER_TIERS) assert.deepEqual(rifleMagNotes(ar15, starterBuild(ar15, t)), [], `ar15 ${t}`);
  for (const p of PLATFORMS.filter((x) => x.family === 'Pistol'))
    for (const t of STARTER_TIERS) assert.deepEqual(rifleMagNotes(p, starterBuild(p, t)), [], `${p.id} ${t}`);
  const glock = platform('glock9');
  const g = toBuild(glock, { ...baseSelection(glock), mag: 'g-mag-oem17' });
  const state = awarenessFor(glock, g).filter((w) => w.title === 'Check your state');
  assert.equal(state.length, 1);
  assert.equal(state[0].message, PISTOL_STATE_TEXT);
  assert.match(state[0].basis, /17-round magazine/);
});

test('rifle mag note is its own note, beside the muzzle-device note', () => {
  const b = starterBuild(ar10, 'budget');
  assert.ok(b.muzzle);
  const state = awarenessFor(ar10, b).filter((w) => w.title === 'Check your state');
  assert.deepEqual(state.map((w) => w.message), [
    'Some states restrict flash hiders and other muzzle devices on semi-auto rifles. Check current law where you live.',
    RIFLE_MAG_TEXT,
  ]);
});

test('rifle mag note wording appears in src exactly once, marked owner-approved', () => {
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(`${dir}/${e.name}`) : /\.(ts|tsx)$/.test(e.name) ? [`${dir}/${e.name}`] : []);
  const hits = files('src').flatMap((f) => {
    const text = readFileSync(f, 'utf8');
    return text.split(RIFLE_MAG_TEXT).length > 1 ? [[f, text] as const] : [];
  });
  assert.equal(hits.length, 1);
  const [f, text] = hits[0];
  assert.equal(f, 'src/awareness.ts');
  assert.equal(text.split(RIFLE_MAG_TEXT).length, 2, 'once');
  const lines = text.split(/\r?\n/);
  const at = lines.findIndex((l) => l.includes(RIFLE_MAG_TEXT));
  assert.equal(lines[at - 1].trim(), '/** Owner-approved wording (2026-12-10). */');
});

test('no rule, awareness, pick or hint text says something "is legal" or tells people to approve ATF forms', () => {
  const dir = 'src/data';
  const files = [...readdirSync(dir).filter((f) => f.endsWith('.ts')).map((f) => `${dir}/${f}`), 'src/awareness.ts'];
  assert.ok(files.length > 10);
  for (const f of files) assert.doesNotMatch(readFileSync(f, 'utf8'), /\bis legal\b|legal without|Approve an ATF/, f);
  // And at run time, across every platform's slot hints, pick notes and starter-build issues.
  const texts = PLATFORMS.flatMap((p) => [...p.slots.map((s) => s.hint), ...p.parts.map((x) => x.pick?.note ?? ''),
    ...(['budget', 'value', 'premium'] as const).flatMap((t) => issuesFor(p, toBuild(p, presetSelection(p, t))).map((i) => i.message))]);
  for (const t of texts) assert.doesNotMatch(t, /\bis legal\b|legal without|Approve an ATF/);
});

/* ------------------------------------------------------------------ share links */

test('share link tokens round-trip, placements and owned marks included', () => {
  const sel: Selection = { ...baseSelection(ar15), light: 'r-light-hlx', '@light': 'r45', '+lower': 'own', '+optic': 'other' };
  assert.deepEqual(selectionFromParts('ar15', selectionTokens(sel)), sel);
});

test('a share link skips part ids the catalog no longer has, and marks with nothing to mark', () => {
  const sel = selectionFromParts('glock9', ['g19-slide-g5', 'g19-slide-gone', 'g19-bbl-oem5', 'own-optic', 'has-slide', 'at-nope-r45']);
  assert.deepEqual(sel, { slide: 'g19-slide-g5', barrel: 'g19-bbl-oem5' });
});

test('an old Glock 19 link opens in the Glock builder; an unknown platform opens nothing', () => {
  const at = (search: string) => Object.defineProperty(globalThis, 'location', { value: { search, origin: 'https://example.test', pathname: '/' }, configurable: true });
  at(`?b=${encodeURIComponent('glock19~g19-slide-g5.made-up-part.g19-bbl-oem5')}`);
  assert.deepEqual(readSharedBuild(), { platform: 'glock9', selection: { slide: 'g19-slide-g5', barrel: 'g19-bbl-oem5' } });
  at('?b=unicorn~g19-slide-g5');
  assert.equal(readSharedBuild(), null);
  at('');
  assert.equal(readSharedBuild(), null);
});

/* ------------------------------------------------------------------ paused retailers */

const PAUSED_IDS = ['ARD', 'AT3', 'MID', 'PA', 'RA', 'VED'];

test('no part offers a paused retailer, so no best price, total or cart counts one', () => {
  assert.deepEqual([...PAUSED].sort(), PAUSED_IDS);
  for (const p of PLATFORMS)
    for (const x of p.parts) {
      assert.deepEqual(x.offers.filter((o) => PAUSED.has(o.retailer)).map((o) => o.retailer), [], `${p.id}/${x.id}`);
      const best = bestOffer(x);
      if (best) assert.ok(!PAUSED.has(best.retailer), `${p.id}/${x.id}`);
    }
  for (const p of PLATFORMS) {
    const parts = Object.values(toBuild(p, baseSelection(p))).filter((x): x is NonNullable<typeof x> => !!x);
    assert.ok(singleRetailerCarts(parts).every((c) => !PAUSED.has(c.retailer)), p.id);
  }
});

test('a part sold only by a paused retailer has no price and renders without one', () => {
  // The MI 9" handguard had only Primary Arms prices; it stays in the catalog with no offers.
  const hg = part(ar15, 'ar-hg-mi9');
  assert.deepEqual(hg.offers, []);
  assert.equal(bestOffer(hg), undefined);
  assert.deepEqual(priceRange(hg), [0, 0]);
  assert.equal(hasHistory(hg), false);
  assert.equal(recentChange(hg), undefined);
  assert.equal(priceOn(hg, '2026-10-01'), 0);
  const sel = { ...baseSelection(ar15), handguard: 'ar-hg-mi9' };
  assert.equal(priceSnapshot('ar15', sel)['ar-hg-mi9'], undefined);
  const build = toBuild(ar15, sel);
  const { handguard, ...rest } = build;
  assert.equal(handguard?.id, 'ar-hg-mi9');
  assert.ok(Number.isFinite(totalOf(ar15, build)) && totalOf(ar15, build) > 0);
  assert.equal(totalOf(ar15, build), totalOf(ar15, rest));
  // The total stays the same, and says the handguard isn't in it.
  assert.equal(unpricedOf(ar15, build), 1);
  assert.equal(unpricedOf(ar15, rest), 0);
  assert.equal(unpricedOf(ar15, build, new Set(['handguard'])), 0);
  assert.equal(noPriceNote(unpricedOf(ar15, build)), '1 part has no price');
  const html = renderToStaticMarkup(createElement(Candidate, { part: hg, open: true, issues: [], sev: 'ok', selected: false, owned: false, onChoose: () => {}, onBuyClick: () => {} }));
  assert.match(html, /<span class="amt dim">—<\/span>/);
  assert.doesNotMatch(html, /Compare|View Retailer|<table|NaN|Infinity|undefined/);
  // A part with prices still shows them.
  const priced = renderToStaticMarkup(createElement(Candidate, { part: part(ar15, 'ar-mz-vg6'), open: true, issues: [], sev: 'ok', selected: false, owned: false, onChoose: () => {}, onBuyClick: () => {} }));
  assert.match(priced, /<table class="offers">/);
  assert.doesNotMatch(priced, /Primary Arms|AR15Discounts|Vedder Holsters/);
});

/* ------------------------------------------------------------------ links-only retailers */

// Links only stops the scripts' requests and nothing else: to the site these stores are ordinary retailers.
const LINKS_ONLY_IDS = ['BRD', 'BRN', 'CTD', 'GRITR', 'OP', 'PSA', 'SIG'];
const RAW_LINKS = (sources as unknown as { parts: Record<string, Record<string, string>> }).parts;
/** The links-only stores as data/sources.json lists them tonight (the test below pins the list). The nightly job reads no price at these. */
const LINKS_ONLY = new Set(Object.keys((sources as unknown as { linksOnly: object }).linksOnly));

test('the links-only retailers are not paused, and one of them alone gives a part no pausedThrough', (t) => {
  assert.deepEqual(Object.keys((sources as unknown as { linksOnly: object }).linksOnly).sort(), LINKS_ONLY_IDS);
  for (const id of LINKS_ONLY_IDS) assert.ok(!PAUSED.has(id), id);
  const clean = Object.entries(RAW_LINKS).filter(([, b]) => LINKS_ONLY_IDS.some((r) => b[r]) && !Object.keys(b).some((r) => PAUSED.has(r)));
  assert.ok(clean.length > 50, `${clean.length} parts`);
  // Building a real id with a made-up offer puts that offer on record as the part's catalog estimate. Put the real
  // ones back, so the same-product guard further down still compares what src/data says.
  const written = Object.fromEntries(clean.map(([id]) => [id, INLINE_OFFERS[id]]));
  t.after(() => { for (const [id, offers] of Object.entries(written)) if (offers) INLINE_OFFERS[id] = offers; else delete INLINE_OFFERS[id]; });
  for (const [id, byRetailer] of clean) {
    const retailer = LINKS_ONLY_IDS.find((r) => byRetailer[r])!;
    const [built] = buildParts('slot', [{ id, offers: [[retailer, 100]] } as never]);
    assert.equal(built.pausedThrough, undefined, id);
  }
});

test('the links-only retailers\' sample offers are still shown, each with its tracked link', () => {
  const [built] = buildParts('slot', [{ id: 'no-such-part', offers: LINKS_ONLY_IDS.map((r) => [r, 100]) } as never]);
  assert.deepEqual(built.offers.map((o) => o.retailer), LINKS_ONLY_IDS);
  assert.equal(built.pausedThrough, undefined);
  const shown = PLATFORMS.flatMap((p) => p.parts).flatMap((x) => x.offers.filter((o) => LINKS_ONLY_IDS.includes(o.retailer) && o.url === RAW_LINKS[x.id]?.[o.retailer]));
  assert.ok(shown.length > 0);
});

// Black Rifle Depot had no estimates in src/data when it went links only, and a links-only store with none shows
// nowhere once its live prices drop. So every part with a tracked BRD link carries a BRD estimate (BRD's last live
// price). The test takes BRD's rows out of data/prices.json itself, so it reads the same before and after that night.
test('every part with a Black Rifle Depot link has a BRD estimate, and once BRD\'s live prices are gone it still has a price', (t) => {
  const linked = PLATFORMS.flatMap((p) => p.parts).filter((x) => RAW_LINKS[productKey(x)]?.BRD);
  assert.deepEqual([...new Set(linked.map(productKey))].sort(), Object.keys(RAW_LINKS).filter((id) => RAW_LINKS[id].BRD).sort(), 'every BRD link is on a catalog part');
  assert.ok(linked.length >= 30, `${linked.length} parts`);
  let shown = 0;
  for (const x of linked) {
    const key = productKey(x);
    const inline = (INLINE_OFFERS[x.id] ?? []).filter(([retailer]) => retailer === 'BRD');
    assert.equal(inline.length, 1, `${x.id} has one BRD estimate in src/data`);
    const [, price, inStock] = inline[0];
    assert.ok(Number.isFinite(price) && price > 0, x.id);
    const row = RAW_LIVE[key];
    if (row?.BRD) {
      const { BRD: _brd, ...rest } = row;
      fileRow(t, RAW_LIVE, key, Object.keys(rest).length ? rest : undefined);
    }
    const after = rebuilt(x);
    assert.ok((bestOffer(after)?.price ?? 0) > 0, `${x.id} still has a price`);
    const brd = after.offers.find((o) => o.retailer === 'BRD');
    // A live or list price from another store hides every estimate, BRD's included.
    if (after.offers.some((o) => !isEstimate(o))) { assert.equal(brd, undefined, x.id); continue; }
    assert.deepEqual(brd, { retailer: 'BRD', price, inStock: inStock ?? true, url: RAW_LINKS[key].BRD }, x.id);
    assert.equal(priceLabel(brd!), 'Estimate', x.id);
    shown++;
  }
  assert.ok(shown >= 15, `${shown} parts show the BRD estimate`);
});

// The metric Lone Wolf barrel's only Black Rifle Depot link was the same page as the 1/2x28 barrel, so it may be
// the wrong product. It carries no BRD link and no BRD estimate.
test('the M13.5x1 LH Lone Wolf G17 barrel has no Black Rifle Depot link or estimate', () => {
  assert.ok(RAW_LINKS['g17-bbl-lw']?.BRD);
  assert.equal(RAW_LINKS['g17-bbl-lwm']?.BRD, undefined);
  assert.deepEqual((INLINE_OFFERS['g17-bbl-lwm'] ?? []).filter(([retailer]) => retailer === 'BRD'), []);
});

// KYGunCo's link for the P320 Compact slide was a 3.6" coyote-brown assembly, a different product (removed 2026-11-28).
test('the P320 Compact slide has no KYGunCo link', () => {
  assert.ok(RAW_LINKS['p-slide-compact']?.SIG);
  assert.equal(RAW_LINKS['p-slide-compact']?.KYG, undefined);
  assert.deepEqual((INLINE_OFFERS['p-slide-compact'] ?? []).filter(([retailer]) => retailer === 'KYG'), []);
});

// Gritr's link for the P320 Compact slide was the X-Series slide (8900141), a different product (removed 2026-11-28).
test('the P320 Compact slide has no Gritr link or estimate', () => {
  assert.ok(RAW_LINKS['p-slide-compact']?.SIG);
  assert.equal(RAW_LINKS['p-slide-compact']?.GRITR, undefined);
  assert.deepEqual((INLINE_OFFERS['p-slide-compact'] ?? []).filter(([retailer]) => retailer === 'GRITR'), []);
});

/* ------------------------------------------------------------------ saved builds */

const storage = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v) },
  configurable: true,
});
const KEY = 'firearm-designer:saved:v1';
/** Gives a selection's estimate parts a live price until the test ends, for tests about live prices. Estimates have their own tests. */
function liveParts(t: TestContext, p: Platform, sel: Selection) {
  for (const id of Object.values(sel)) {
    const x = p.parts.find((q) => q.id === id);
    const best = x && bestOffer(x);
    if (!x || !best || !isEstimate(best)) continue;
    const offers = x.offers;
    t.after(() => { x.offers = offers; });
    x.offers = offers.map((o) => ({ ...o, checkedAt: '2026-10-30T00:00:00Z' }));
  }
}

test('saved builds store and load, with old platform ids and a price snapshot for older saves', (t) => {
  storage.clear();
  const sel = baseSelection(glock);
  liveParts(t, glock, sel);
  const builds: SavedBuild[] = [
    { id: 'a', name: 'My AR', platform: 'ar15', selection: baseSelection(ar15), savedAt: '2026-10-01T00:00:00Z', prices: priceSnapshot('ar15', baseSelection(ar15)) },
    { id: 'b', name: 'Old G19', platform: 'glock19', selection: sel, savedAt: '2026-09-01T00:00:00Z' },
  ];
  storeSavedBuilds(builds);
  const loaded = loadSavedBuilds();
  assert.deepEqual(loaded.map((s) => [s.id, s.platform]), [['a', 'ar15'], ['b', 'glock9']]);
  assert.deepEqual(loaded[0].prices, builds[0].prices);
  assert.deepEqual(Object.keys(loaded[1].prices!).sort(), Object.values(sel).sort());
  assert.deepEqual(priceChanges(loaded[1]), { changes: [], drop: 0 });
});

test('a build for a shelved platform stays stored but is not shown', () => {
  storage.clear();
  const shelved = { id: 'z', name: 'Shelved', platform: 'retired-platform', selection: {}, savedAt: '2026-01-01T00:00:00Z' };
  storage.set(KEY, JSON.stringify([shelved]));
  assert.deepEqual(loadSavedBuilds(), []);
  storeSavedBuilds([{ id: 'a', name: 'My AR', platform: 'ar15', selection: baseSelection(ar15), savedAt: '2026-10-01T00:00:00Z' }]);
  assert.deepEqual(JSON.parse(storage.get(KEY)!).map((s: SavedBuild) => s.id), ['a', 'z']);
});

test('a part that got cheaper since saving shows as a drop, owned parts left out', (t) => {
  const sel = baseSelection(ar15);
  liveParts(t, ar15, sel);
  const now = priceSnapshot('ar15', sel);
  const saved: SavedBuild = { id: 'a', name: 'AR', platform: 'ar15', selection: { ...sel, '+lower': 'own' }, savedAt: '', prices: { ...now, [sel.barrel]: now[sel.barrel] + 20, [sel.lower]: now[sel.lower] + 50 } };
  const { changes, drop } = priceChanges(saved);
  assert.deepEqual(changes.map((c) => c.part.id), [sel.barrel]);
  assert.equal(Math.round(drop * 100) / 100, 20);
  assert.equal(priceSnapshot('ar15', saved.selection)[sel.lower], undefined);
});

/* ------------------------------------------------------------------ saved builds with two tabs open */

const tabBuild = (id: string, name = `Build ${id}`): SavedBuild => ({ id, name, platform: 'ar15', selection: {}, savedAt: '2026-11-01T00:00:00Z' });
const ids = (list: { id: string }[]) => list.map((s) => s.id);
const storedList = () => JSON.parse(storage.get(KEY)!) as SavedBuild[];

test('the list to store keeps a stored build this tab has never had, and leaves out one it had and deleted', () => {
  const x = tabBuild('x');
  const y = tabBuild('y');
  // Saved in another tab since this one read the list: kept, first, as the other tab stored it.
  const merged = mergeSavedBuilds([y], [x, y], new Set(['y']));
  assert.deepEqual(ids(merged), ['x', 'y']);
  assert.equal(merged[0], x);
  // This tab had it and no longer does: deleted here, so it stays deleted.
  assert.deepEqual(ids(mergeSavedBuilds([y], [x, y], new Set(['x', 'y']))), ['y']);
  assert.deepEqual(ids(mergeSavedBuilds([], [x, y], new Set(['x', 'y']))), []);
  // A rename here and a new build there: both kept, and this tab's copy of its own build wins.
  const renamed = { ...y, name: 'Renamed' };
  assert.deepEqual(mergeSavedBuilds([renamed], [x, y], new Set(['y'])), [x, renamed]);
  // A build made here that isn't stored yet, and nothing stored at all.
  assert.deepEqual(ids(mergeSavedBuilds([tabBuild('n'), y], [y], new Set(['y']))), ['n', 'y']);
  assert.deepEqual(ids(mergeSavedBuilds([y], [], new Set())), ['y']);
  // Nothing is listed twice, and the lists passed in are left alone.
  const mine = [y];
  const stored = [x, y];
  assert.deepEqual(ids(mergeSavedBuilds(mine, stored, new Set())), ['x', 'y']);
  assert.deepEqual([ids(mine), ids(stored)], [['y'], ['x', 'y']]);
});

test('two tabs: a build saved in one is not erased by an edit in the other, and a deleted build stays deleted', () => {
  storage.clear();
  const shelved = { id: 'z', name: 'Shelved', platform: 'retired-platform', selection: {}, savedAt: '2026-01-01T00:00:00Z' };
  const broken = { id: 'q', name: 'No parts', platform: 'ar15', savedAt: 'x' };
  storage.set(KEY, JSON.stringify([tabBuild('y'), shelved, broken]));
  const tabA = new Set<string>();
  const tabB = new Set<string>();
  let a = loadSavedBuilds(tabA);
  let b = loadSavedBuilds(tabB);
  assert.deepEqual([ids(a), ids(b)], [['y'], ['y']]);

  // Tab A saves X. Before tab B hears of it, tab B renames Y: X is still stored, exactly as tab A stored it.
  a = [tabBuild('x'), ...a];
  storeSavedBuilds(a, tabA);
  const xStored = storedList()[0];
  b = b.map((s) => ({ ...s, name: 'Renamed in B' }));
  storeSavedBuilds(b, tabB);
  assert.deepEqual(storedList().map((s) => [s.id, s.name]), [['x', 'Build x'], ['y', 'Renamed in B'], ['z', 'Shelved'], ['q', 'No parts']]);
  assert.deepEqual(storedList()[0], xStored);
  // Storing again before the news arrives still keeps it: tab B has never had X, so it can't have deleted it.
  storeSavedBuilds(b, tabB);
  assert.deepEqual(ids(storedList()), ['x', 'y', 'z', 'q']);
  // Entries neither tab can read are kept as they are, as before.
  assert.deepEqual(storedList().slice(2), [shelved, broken]);

  // Each tab hears of the other's change (the storage event) and reads the list again.
  a = loadSavedBuilds(tabA);
  b = loadSavedBuilds(tabB);
  assert.deepEqual([a, b].map((list) => list.map((s) => [s.id, s.name])), Array(2).fill([['x', 'Build x'], ['y', 'Renamed in B']]));

  // Tab B deletes X, a build it has now had: it goes, and an unrelated store from tab B doesn't bring it back.
  b = b.filter((s) => s.id !== 'x');
  storeSavedBuilds(b, tabB);
  assert.deepEqual(ids(storedList()), ['y', 'z', 'q']);
  storeSavedBuilds(b.map((s) => ({ ...s, name: 'Renamed again' })), tabB);
  assert.deepEqual(ids(storedList()), ['y', 'z', 'q']);
  // Tab A follows the delete, and its next edit doesn't bring X back either.
  a = loadSavedBuilds(tabA);
  assert.deepEqual(ids(a), ['y']);
  storeSavedBuilds([tabBuild('w'), ...a], tabA);
  assert.deepEqual(ids(storedList()), ['w', 'y', 'z', 'q']);
  // The tab that made a build can delete it without ever reading it back.
  storeSavedBuilds(a, tabA);
  assert.deepEqual(ids(storedList()), ['y', 'z', 'q']);
});

test('the tab\'s own record of what it has had: a build stored elsewhere survives a save here until this tab has read it', () => {
  // `tab` is the record of one pretend tab, or undefined for the record the app itself keeps.
  const run = (here: string, elsewhere: string, tab?: Set<string>) => {
    storage.clear();
    storage.set(KEY, JSON.stringify([tabBuild(here)]));
    const mine = loadSavedBuilds(tab);
    storage.set(KEY, JSON.stringify([tabBuild(elsewhere), ...mine]));
    storeSavedBuilds(mine.map((s) => ({ ...s, name: 'Renamed' })), tab);
    assert.deepEqual(storedList().map((s) => [s.id, s.name]), [[elsewhere, `Build ${elsewhere}`], [here, 'Renamed']]);
    // Once read here, leaving it out of the list is a delete.
    assert.deepEqual(ids(loadSavedBuilds(tab)), [elsewhere, here]);
    storeSavedBuilds(mine, tab);
    assert.deepEqual(ids(storedList()), [here]);
  };
  // A record of this test's own: nothing an earlier test read or stored can be in it.
  const own = new Set<string>();
  run('here-1', 'elsewhere-1', own);
  assert.deepEqual([...own].sort(), ['elsewhere-1', 'here-1']);
  // The app's record behaves the same. These two ids are used nowhere else in this file, so it can't hold them yet.
  run('app-record-here', 'app-record-elsewhere');
  // The two records are separate: a tab with a fresh record keeps what the app's record has already had.
  storage.set(KEY, JSON.stringify([tabBuild('app-record-elsewhere'), tabBuild('app-record-here')]));
  storeSavedBuilds([], new Set());
  assert.deepEqual(ids(storedList()), ['app-record-elsewhere', 'app-record-here']);
  storeSavedBuilds([]);
  assert.deepEqual(ids(storedList()), []);
  storage.clear();
});

test('with storage switched off, saved builds load empty and storing does nothing, without throwing', () => {
  const local = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!;
  const off = () => { throw new Error('storage is off'); };
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: off, setItem: off, removeItem: off }, configurable: true });
  try {
    const tab = new Set<string>();
    assert.deepEqual(loadSavedBuilds(tab), []);
    storeSavedBuilds([tabBuild('x')], tab);
    assert.equal(tab.size, 0);
  } finally {
    Object.defineProperty(globalThis, 'localStorage', local);
  }
});

test('the app reads My Builds and the alert signup again when another tab changes them, and does not store or send that list back', () => {
  assert.deepEqual(storageChange('firearm-designer:saved:v1'), { saved: true, signup: false, unsent: false });
  assert.deepEqual(storageChange('firearm-designer:alerts:v1'), { saved: false, signup: true, unsent: false });
  assert.deepEqual(storageChange('firearm-designer:alerts-unsent:v1'), { saved: false, signup: false, unsent: true });
  // A null key is storage cleared: all three are read again.
  assert.deepEqual(storageChange(null), { saved: true, signup: true, unsent: true });
  for (const key of ['firearm-designer:v2', 'firearm-designer:drops-seen:v1', 'firearm-designer:votes:v1', 'firearm-designer:saved:v1:unreadable', 'firearm-designer:alerts-unsent:v1:x', ''])
    assert.deepEqual(storageChange(key), { saved: false, signup: false, unsent: false }, key);
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  // The listener, added once and removed with the page.
  assert.ok(app.includes([
    '    const readAgain = readAgainInto({',
    '      saved: (list) => { fromOtherTab.current = list; setSaved(list); },',
    '      signup: setSignup,',
    "      // Another tab's send: its success clears the note about changes not reaching price alerts, its failure shows it.",
    '      unsent: setBehindFor,',
    '    });',
    '    const onStorage = (e: StorageEvent) => readAgain(storageChange(e.key));',
    '    // A page brought back by Back or Forward as it was left heard of no change made while it was away: it reads both again.',
    '    const onPageShow = (e: PageTransitionEvent) => { if (e.persisted) readAgain(storageChange(null)); };',
    "    window.addEventListener('storage', onStorage);",
    "    window.addEventListener('pageshow', onPageShow);",
    "    return () => { window.removeEventListener('storage', onStorage); window.removeEventListener('pageshow', onPageShow); };",
    '  }, []);',
  ].join('\n')));
  // Back and Forward read through the same path, so that list isn't stored or sent back either; a first showing of the page reads nothing again.
  assert.equal(app.match(/readAgain\(/g)?.length, 2);
  assert.equal(app.match(/loadSavedBuilds\(\)/g)?.length, 1);
  assert.equal(app.match(/'pageshow'/g)?.length, 2);
  // The list another tab stored isn't stored again, and isn't sent to the alert service unless a change made here is still waiting.
  assert.ok(app.includes('useEffect(() => { if (saved !== fromOtherTab.current) storeSavedBuilds(saved); }, [saved]);'));
  assert.ok(app.includes([
    '    if (saved !== fromOtherTab.current) unsent.current = true;',
    '    if (!signup) { unsent.current = false; return; }',
    '    if (!unsent.current) return;',
    '    const t = setTimeout(() => {',
    '      unsent.current = false;',
    '      const send = ++sends.current;',
    '      void syncAlertBuilds(signup, saved).then((result) => {',
    "        if (result === 'gone') setSignup((cur) => signupAfter(cur, signup.token, null));",
  ].join('\n')));
  // Nothing else in the app stores the list or sets the marker.
  assert.equal(app.match(/storeSavedBuilds\(/g)?.length, 1);
  assert.equal(app.match(/fromOtherTab\.current = /g)?.length, 1);
});

/* ------------------------------------------------------------------ the alert signup kept in this browser */

const ALERTS = 'firearm-designer:alerts:v1';
const TOKEN_X = '0123456789abcdef0123456789abcdef';
const TOKEN_Y = 'fedcba9876543210fedcba9876543210';
const signupX: AlertSignup = { token: TOKEN_X, email: 'builder@example.com', confirmed: false };

test('an answer about a signup that has since been replaced or stopped changes nothing', () => {
  const signupY: AlertSignup = { token: TOKEN_Y, email: 'builder@example.com', confirmed: false };
  const confirmedX = { ...signupX, confirmed: true };
  // Still the current signup: the answer is taken, whether it is the signup's new state or that the service no longer has it.
  assert.equal(signupAfter(signupX, TOKEN_X, confirmedX), confirmedX);
  assert.equal(signupAfter(signupX, TOKEN_X, null), null);
  // Another tab stopped alerts and signed up again while the call was out: the new signup stays.
  assert.equal(signupAfter(signupY, TOKEN_X, null), signupY);
  assert.equal(signupAfter(signupY, TOKEN_X, confirmedX), signupY);
  // Stopped in another tab meanwhile: a late answer doesn't bring the old signup back.
  assert.equal(signupAfter(null, TOKEN_X, confirmedX), null);
  assert.equal(signupAfter(null, TOKEN_X, null), null);
  // Every place the app takes such an answer goes through it, and only Turn Off forgets the signup outright.
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(app.includes('    if (s) void checkAlertSignup(s).then((next) => setSignup((cur) => signupAfter(cur, s.token, next)));'));
  assert.ok(app.includes("void syncAlertBuilds(signup, saved).then((result) => {\n        if (result === 'gone') setSignup((cur) => signupAfter(cur, signup.token, null));"));
  assert.ok(app.includes('onRefresh={() => { if (signup) void checkAlertSignup(signup).then((next) => setSignup((cur) => signupAfter(cur, signup.token, next))); }}'));
  assert.doesNotMatch(app, /then\(setSignup\)/);
  assert.equal(app.match(/checkAlertSignup\(/g)?.length, 2);
  assert.equal(app.match(/syncAlertBuilds\(/g)?.length, 1);
  assert.equal(app.match(/setSignup\(null\)/g)?.length, 1);
  assert.ok(app.includes('onStop={async () => { const stopped = alertsStoppedText(signup); if (signup) await stopAlerts(signup); setSignup(null); setToast(stopped); }} />'));
});

test('a stored alert signup loads only when it has the shape the alert service gives one', (t) => {
  t.after(() => { storage.delete(ALERTS); });
  const load = (value: unknown) => { storage.set(ALERTS, typeof value === 'string' ? value : JSON.stringify(value)); return loadAlertSignup(); };
  // What the site stores: the service's answer to a signup, then the same with its confirmed state read again.
  storage.delete(ALERTS);
  storeAlertSignup(signupX);
  assert.deepEqual(loadAlertSignup(), signupX);
  storeAlertSignup({ ...signupX, confirmed: true });
  assert.deepEqual(loadAlertSignup(), { ...signupX, confirmed: true });
  for (const token of [TOKEN_Y, '0'.repeat(32), 'f'.repeat(32)]) assert.deepEqual(load({ ...signupX, token }), { ...signupX, token }, token);
  // A field the app doesn't know is left out, not a reason to drop the signup.
  assert.deepEqual(load({ ...signupX, extra: 'x' }), signupX);
  // Nothing stored.
  storage.delete(ALERTS);
  assert.equal(loadAlertSignup(), null);
  // A token that isn't 32 lowercase hex characters, the form the service makes and accepts.
  for (const token of ['', 'abc', TOKEN_X.slice(1), TOKEN_X + '0', TOKEN_X.toUpperCase(), 'g' + TOKEN_X.slice(1), '../builds/' + TOKEN_X.slice(10), TOKEN_X + '?x=1', TOKEN_X + '\n', ' ' + TOKEN_X, 5, null, undefined, [TOKEN_X], { length: 32 }])
    assert.equal(load({ ...signupX, token }), null, JSON.stringify(token));
  // An email or confirmed state of the wrong type.
  for (const email of [5, null, undefined, {}, ['builder@example.com'], true]) assert.equal(load({ ...signupX, email }), null, JSON.stringify(email));
  for (const confirmed of [1, 0, 'true', null, undefined, {}]) assert.equal(load({ ...signupX, confirmed }), null, JSON.stringify(confirmed));
  // Not an object at all, and text that isn't JSON.
  for (const value of [[signupX], [], 'null', '5', 'true', JSON.stringify(TOKEN_X), '{', 'not json', '{"token":']) assert.equal(load(value), null, JSON.stringify(value));
  // The same answers when another tab's change is read mid-visit: the app reads the signup only through this function.
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.equal(app.match(/loadAlertSignup/g)?.length, 4);
  assert.doesNotMatch(app, /getItem\(ALERTS_KEY/);
  // The pattern is the service's own.
  assert.ok(readFileSync('src/alerts.ts', 'utf8').includes('const TOKEN = /^[a-f0-9]{32}$/;'));
  assert.ok(readFileSync('worker/src/alerts.js', 'utf8').includes('const TOKEN = /^[a-f0-9]{32}$/;'));
});

test('with storage switched off, the alert signup loads as none, without throwing', () => {
  const local = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!;
  const off = () => { throw new Error('storage is off'); };
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: off, setItem: off, removeItem: off }, configurable: true });
  try {
    assert.equal(loadAlertSignup(), null);
    storeAlertSignup(signupX);
    storeAlertSignup(null);
  } finally {
    Object.defineProperty(globalThis, 'localStorage', local);
  }
});

/* ------------------------------------------------------------------ one slimline recoil spring, and its retired id */

const slim = platform('glock43x');
const SLIM_SPRING = 'gs-rsa-48';
const OLD_SLIM_SPRING = 'gs-rsa-43x';

test('the G43X and G48 slides both take the one slimline recoil spring, with no fit issue on it', () => {
  assert.deepEqual(listedParts(slim, 'rsa').map((p) => p.id), [SLIM_SPRING]);
  const slides = listedParts(slim, 'slide');
  assert.deepEqual([...new Set(slides.map((s) => s.attrs.len))].sort(), ['43X', '48']);
  for (const slide of slides) {
    const barrel = listedParts(slim, 'barrel').find((b) => b.attrs.len === slide.attrs.len)!;
    const sel = { ...baseSelection(slim), slide: slide.id, barrel: barrel.id, rsa: SLIM_SPRING };
    assert.deepEqual(issuesFor(slim, toBuild(slim, sel)).filter((i) => i.slots.includes('rsa')), [], slide.id);
    assert.deepEqual(errors(slim, sel), [], slide.id);
    assert.deepEqual(candidateIssues(slim, toBuild(slim, sel), slim.parts.find((p) => p.id === SLIM_SPRING)!), [], slide.id);
  }
  // The barrel still has to match the slide.
  assert.equal(errors(slim, { ...baseSelection(slim), slide: 'gs-slide-43x', barrel: 'gs-bbl-48' }).length, 1);
});

test('the retired G43X spring id is no longer a part, and every retired id stands for a real part', () => {
  const ids = new Set(PLATFORMS.flatMap((p) => p.parts.map((x) => x.id)));
  assert.equal(ids.has(OLD_SLIM_SPRING), false);
  assert.equal(RETIRED_IDS[OLD_SLIM_SPRING], SLIM_SPRING);
  for (const [old, now] of Object.entries(RETIRED_IDS)) {
    assert.equal(ids.has(old), false, `${old} is still in the catalog`);
    assert.equal(ids.has(now), true, `${old} stands for ${now}, which is not a part`);
    assert.equal(now in RETIRED_IDS, false, `${now} is retired too`);
  }
  assert.equal(currentId(OLD_SLIM_SPRING), SLIM_SPRING);
  assert.equal(currentId(SLIM_SPRING), SLIM_SPRING);
  assert.equal(currentId('constructor'), 'constructor');
});

test('a share link, community build or tab-kept build with the retired spring id opens with the current spring', () => {
  assert.deepEqual(selectionFromParts('glock43x', ['gs-slide-43x', OLD_SLIM_SPRING, 'own-rsa']), { slide: 'gs-slide-43x', rsa: SLIM_SPRING, '+rsa': 'own' });
  Object.defineProperty(globalThis, 'location', { value: { search: `?b=${encodeURIComponent(`glock43x~gs-slide-43x.gs-bbl-43x.${OLD_SLIM_SPRING}`)}`, origin: 'https://example.test', pathname: '/' }, configurable: true });
  assert.deepEqual(readSharedBuild(), { platform: 'glock43x', selection: { slide: 'gs-slide-43x', barrel: 'gs-bbl-43x', rsa: SLIM_SPRING } });
  // The build in progress and the Compare page's builds are kept for the tab as selections.
  assert.deepEqual(currentSelection({ slide: 'gs-slide-43x', rsa: OLD_SLIM_SPRING, '+rsa': 'own', light: 'r-light-hlx', '@light': 'r45' }),
    { slide: 'gs-slide-43x', rsa: SLIM_SPRING, '+rsa': 'own', light: 'r-light-hlx', '@light': 'r45' });
  const kept = JSON.stringify([{ kind: 'My Builds', name: 'Old 43X', platform: 'glock43x', selection: { slide: 'gs-slide-43x', rsa: OLD_SLIM_SPRING } }]);
  Object.defineProperty(globalThis, 'sessionStorage', { value: { getItem: () => kept }, configurable: true });
  try {
    assert.deepEqual(loadCompare()[0]?.selection, { slide: 'gs-slide-43x', rsa: SLIM_SPRING });
  } finally {
    delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
  }
});

/* ------------------------------------------------------------------ a link naming parts the site no longer lists */

const ONE_UNLISTED = 'This link had 1 part we no longer list, so it was left out.';
const THREE_UNLISTED = 'This link had 3 parts we no longer list, so they were left out.';

test('a link is told how many parts it named that the site no longer lists: not marks, placements, retired ids or repeats', () => {
  const good = ['g19-slide-g5', 'g19-bbl-oem5'];
  // Nothing unknown: real parts, owned marks (kept or dropped), placements (good or bad), a retired id, an empty token.
  assert.equal(unlistedParts([]), 0);
  assert.equal(unlistedParts(['']), 0);
  assert.equal(unlistedParts(good), 0);
  assert.equal(unlistedParts([...good, 'own-slide', 'has-optic', 'own-nope', 'has-nope', 'at-light-r45', 'at-nope-r45', 'at-light-zz9']), 0);
  assert.equal(unlistedParts(['gs-slide-43x', OLD_SLIM_SPRING, 'own-rsa']), 0, 'a retired id is its stand-in');
  assert.ok(!PLATFORMS.some((p) => p.parts.some((x) => x.id === OLD_SLIM_SPRING)), 'the retired id itself is no part');
  // A part listed for another platform is still listed (the link just can't place it here).
  const rifleOnly = ar15.parts.find((x) => !glock.parts.some((g) => g.id === x.id))!.id;
  assert.equal(selectionFromParts('glock9', [...good, rifleOnly])[part(ar15, rifleOnly).slot] === rifleOnly, false);
  assert.equal(unlistedParts([...good, rifleOnly]), 0);
  // Text that isn't shaped like a part id is not a part.
  assert.equal(unlistedParts([...good, 'Not A Part', '<b>', 'UPPER-CASE', 'a--b', '-a', 'a_b']), 0);
  // One, and three, unknown part ids; marks, placements and the retired id around them change nothing.
  assert.equal(unlistedParts([...good, 'g19-slide-gone']), 1);
  assert.equal(unlistedParts(['g19-slide-gone']), 1);
  assert.equal(unlistedParts([...good, 'g19-slide-gone', 'own-optic', 'has-slide', 'at-nope-r45', OLD_SLIM_SPRING]), 1);
  assert.equal(unlistedParts(['g19-slide-gone', ...good, 'made-up-part', 'own-slide', 'zz9', 'has-optic']), 3);
  // The same unknown id twice is one part.
  assert.equal(unlistedParts(['g19-slide-gone', 'g19-slide-gone', ...good, 'g19-slide-gone']), 1);
  assert.equal(unlistedParts(['g19-slide-gone', 'made-up-part', 'g19-slide-gone', 'zz9', 'made-up-part']), 3);
  // Anything that starts like a mark or a placement is one, however badly formed: never a part the site stopped listing.
  const badMarks = ['own-slot2', 'own-slide-gone', 'at-light', 'at-light-r45-x', 'has-slot2', 'has-optic-gone', 'own-', 'has-', 'at-'];
  assert.equal(unlistedParts(badMarks), 0);
  for (const id of badMarks) assert.equal(unlistedParts([id]), 0, id);
  assert.equal(unlistedParts([...good, ...badMarks, 'g19-slide-gone']), 1);
  // The prefix has to be the whole first word: these are unknown part ids, one each.
  assert.equal(unlistedParts(['owner-part', 'hash-part', 'att-part', 'own', 'has', 'at']), 6);
  // That rule is safe only while no part id (or retired id) on any platform starts that way. A new part that does fails here.
  for (const p of PLATFORMS) for (const x of p.parts) assert.doesNotMatch(x.id, MARK_PREFIX, `${p.id}: part id ${x.id} starts like a mark or placement`);
  for (const [old, now] of Object.entries(RETIRED_IDS)) { assert.doesNotMatch(old, MARK_PREFIX, old); assert.doesNotMatch(now, MARK_PREFIX, now); }
  assert.equal(String(MARK_PREFIX), '/^(own|has|at)-/');
  for (const id of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) assert.equal(unlistedParts([id]), /^[a-z]+$/.test(id) ? 1 : 0, id);
  // Counting changes nothing about the build the link opens.
  assert.deepEqual(selectionFromParts('glock9', ['g19-slide-g5', 'g19-slide-gone', 'g19-bbl-oem5', 'own-optic', 'has-slide', 'at-nope-r45']), { slide: 'g19-slide-g5', barrel: 'g19-bbl-oem5' });

  // The words, exactly.
  assert.equal(unlistedNote(0), '');
  assert.equal(unlistedNote(-1), '');
  assert.equal(unlistedNote(1), ONE_UNLISTED);
  assert.equal(unlistedNote(3), THREE_UNLISTED);
  assert.equal(unlistedNote(2), 'This link had 2 parts we no longer list, so they were left out.');
  assert.equal(unlistedNote(12), 'This link had 12 parts we no longer list, so they were left out.');
  assert.match(readFileSync('src/store.ts', 'utf8'), /\/\*\* Owner-approved wording \(2026-11-10\)\. \*\/\r?\nexport const unlistedNote = /);
});

test('an opened or pasted link carries its count of unlisted parts; the app says it once and nothing else about the link changes', () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'location');
  const at = (b: string) => Object.defineProperty(globalThis, 'location', { value: { search: b && `?b=${encodeURIComponent(b)}`, origin: 'https://example.test', pathname: '/' }, configurable: true });
  try {
    const sel = { slide: 'g19-slide-g5', barrel: 'g19-bbl-oem5' };
    for (const [link, n] of [
      ['glock19~g19-slide-g5.g19-bbl-oem5', 0],
      ['glock19~g19-slide-g5.made-up-part.g19-bbl-oem5', 1],
      ['glock9~g19-slide-g5.made-up-part.g19-bbl-oem5.own-optic.has-slide.made-up-part', 1],
      ['glock9~g19-slide-gone.g19-slide-g5.made-up-part.g19-bbl-oem5.zz9', 3],
    ] as [string, number][]) {
      at(link);
      assert.deepEqual(readSharedLink(), { platform: 'glock9', selection: sel, unlisted: n }, link);
      // What other callers get is what they always got.
      assert.deepEqual(readSharedBuild(), { platform: 'glock9', selection: sel }, link);
      // The same link pasted into Compare, as a site link and as a share-service link.
      for (const url of [`https://dropinbuilds.com/?b=${encodeURIComponent(link)}`, `https://share.dropinbuilds.com/b/${encodeURIComponent(link)}`])
        assert.deepEqual(parseBuildLink(url), { platform: 'glock9', selection: sel, unlisted: n }, url);
    }
    // A link whose every part is gone opens the plain factory build, and still says how many were left out.
    at('glock9~g19-slide-gone.made-up-part');
    assert.deepEqual(readSharedLink(), { platform: 'glock9', selection: baseSelection(glock), unlisted: 2 });
    // The retired spring id is read as its stand-in and counts for nothing.
    at(`glock43x~gs-slide-43x.gs-bbl-43x.${OLD_SLIM_SPRING}`);
    assert.equal(readSharedLink()?.unlisted, 0);
    // No link, or a link to a platform the site doesn't have: nothing opens, so nothing is said.
    at('');
    assert.equal(readSharedLink(), null);
    at('unicorn~made-up-part');
    assert.equal(readSharedLink(), null);
    assert.equal(parseBuildLink('https://dropinbuilds.com/?b=unicorn~made-up-part'), null);
  } finally {
    if (had) Object.defineProperty(globalThis, 'location', had);
    else delete (globalThis as { location?: unknown }).location;
  }
  // The app: the note is a plain toast set once as the page opens, and the price-drop toast waits for the next visit.
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(app.includes(`  const shared = useMemo(readSharedLink, []);`));
  assert.ok(app.includes(`  const linkNote = unlistedNote(shared?.unlisted ?? 0);`));
  assert.ok(app.includes(`  useEffect(() => { if (linkNote) setToast(linkNote); }, []);`));
  assert.ok(app.includes(`    if (linkNote || opening.undo) return;\n    const seen = dropped.map(`), 'checked before the drop is marked as told');
  assert.equal(toastHideMs(ONE_UNLISTED), 2800);
  // Compare: both kinds of pasted link report through the page's note, which the app shows as a toast.
  const compare = readFileSync('src/Compare.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(compare.includes(`  const leftOut = (n: number) => { const note = unlistedNote(n); if (note) onNote?.(note); };`));
  assert.ok(compare.includes(`selection: selectionFromParts(hit.platform, hit.parts) });\n      leftOut(unlistedParts(hit.parts));`));
  assert.ok(compare.includes(`selection: got.selection });\n    leftOut(got.unlisted);`));
  assert.ok(app.includes(`            onNote={setToast}\n`));
});

test('a saved build with the retired spring id loads with the current spring and keeps the price saved for it', (t) => {
  storage.clear();
  const sel: Selection = { ...baseSelection(slim), slide: 'gs-slide-43x', barrel: 'gs-bbl-43x', rsa: SLIM_SPRING };
  liveParts(t, slim, sel);
  const { [SLIM_SPRING]: springNow, ...others } = priceSnapshot('glock43x', sel);
  assert.ok(springNow > 0);
  // Saved far in the future, so no retailer pause date can make its prices untrusted.
  storage.set(KEY, JSON.stringify([{ id: 's', name: 'Old 43X', platform: 'glock43x', selection: { ...sel, rsa: OLD_SLIM_SPRING }, savedAt: '2099-01-01T00:00:00Z',
    prices: { ...others, [OLD_SLIM_SPRING]: springNow + 5 }, pricesChecked: true, estimateEraCleared: true }]));
  const [loaded] = loadSavedBuilds();
  assert.deepEqual(loaded.selection, sel);
  assert.deepEqual(loaded.prices, { ...others, [SLIM_SPRING]: springNow + 5 });
  assert.equal(loaded.pricesAt, undefined); // moving the price to the current id is not a price reset
  const { changes, drop } = priceChanges(loaded);
  assert.deepEqual(changes.map((c) => [c.part.id, c.was, c.now]), [[SLIM_SPRING, springNow + 5, springNow]]);
  assert.equal(Math.round(drop * 100) / 100, 5);
  assert.equal(totalOf(slim, toBuild(slim, loaded.selection)), totalOf(slim, toBuild(slim, sel)));
  assert.equal(unpricedOf(slim, toBuild(slim, loaded.selection)), unpricedOf(slim, toBuild(slim, sel)));
});

/* ------------------------------------------------------------------ paused retailers' price history */

const RAW_HISTORY = (history as unknown as { parts: Record<string, [string, number][]> }).parts;
const everyPart = () => PLATFORMS.flatMap((p) => p.parts);
const PAUSE_DAY = '2026-10-24';
/**
 * AT3 Tactical, Rainier Arms and MidwayUSA, paused later (robots.txt refuses the price bot). If it moves at merge, change
 * it here, in ROBOTS_PAUSE_DAY (scripts/sources.test.mjs) and in data/sources.json.
 */
const PAUSE_DAY_2 = '2026-10-26';
/** Midnight UTC, `days` after the pause date. */
const afterPause = (days: number) => new Date(Date.parse(PAUSE_DAY) + days * 86_400_000).toISOString();

test('a part any paused retailer priced carries the pause date; one none of them priced does not', () => {
  // Primary Arms prices only (the SLx scope), a Primary Arms live price (the MI handguard), and a part no paused store sells.
  assert.equal(part(ar15, 'ar-opt-slx16').pausedThrough, PAUSE_DAY);
  // The 10.3" barrel: a Primary Arms sample price and an AT3 link, so the later of the two dates.
  assert.equal(part(ar15, 'ar-bbl-ba10').pausedThrough, PAUSE_DAY_2);
  assert.equal(part(ar15, 'ar-hg-mi9').pausedThrough, PAUSE_DAY);
  assert.equal(part(ar15, 'ar-gt-pistol').pausedThrough, undefined);
  // A part an AT3, Rainier or Midway store priced carries the later date: the latest pause among the stores that priced it.
  assert.equal(part(ar15, 'ar-bcg-grendel').pausedThrough, PAUSE_DAY_2);
  const dates = everyPart().filter((x) => x.pausedThrough).map((x) => x.pausedThrough);
  assert.ok(dates.every((d) => d === PAUSE_DAY || d === PAUSE_DAY_2));
  assert.ok(dates.includes(PAUSE_DAY) && dates.includes(PAUSE_DAY_2), 'both pause dates are in use');
});

test('price history from on or before a paused retailer\'s pause date is never shown for the parts it priced', () => {
  const affected = everyPart().filter((x) => x.pausedThrough);
  assert.ok(affected.length > 100, `${affected.length} parts`);
  for (const x of affected) {
    assert.ok(seriesOf(x).every(([d]) => d > x.pausedThrough!), x.id);
    const best = bestOffer(x);
    if (!best) continue;
    const kept = seriesOf(x);
    // Before the first point we can still trust, the chart and the change chip use that point's price, or today's when there is none.
    const stand = kept.length ? priceOn(x, kept[0][0]) : best.price;
    for (const [d, price] of partSeries(x, daysAgo(90))) if (d <= x.pausedThrough!) assert.equal(price, stand, `${x.id} on ${d}`);
    if (!kept.length) {
      // No history point below today's low (from the paused store or anywhere), so no chart, no chip and no home page drop.
      assert.ok(partSeries(x, daysAgo(90)).every(([, price]) => price >= best.price), x.id);
      assert.equal(hasHistory(x), false, x.id);
      assert.equal(recentChange(x), undefined, x.id);
      assert.equal(renderToStaticMarkup(createElement(ChangeChip, { part: x, long: true })), '', x.id);
    }
  }
  const dropped = new Set(biggestDrops(everyPart(), 90, 1000).map((d) => d.part.id));
  for (const x of affected) if (!seriesOf(x).length) assert.ok(!dropped.has(x.id), x.id);
});

test('the home page drops leave out no part: a short barrel with a big enough drop is listed', (t) => {
  // A short AR-15 barrel given a price history and a live price well under it. The history is borrowed from a part the
  // test gives one to (a live price of $100 since early October), so it is there whatever tonight's files hold.
  setPrice(t, liveOffer(100), LONG_HISTORY);
  const donor = everyPart().find((x) => x.id === MOVER && hasHistory(x) && bestOffer(x)?.checkedAt);
  assert.ok(donor, 'some part has price history');
  for (const id of SHORT_AR15) {
    const real = part(ar15, id);
    const live = (price: number): Part => ({ ...real, id: donor.id, pausedThrough: donor.pausedThrough, offers: [{ retailer: donor.offers[0].retailer, price, inStock: true, checkedAt: '2026-10-23T00:00:00Z' }] });
    const was = priceOn(live(1), daysAgo(7));
    const now = Math.round(was * 50) / 100;
    assert.ok(now > 0 && was - now >= Math.max(5, was * 0.05), `${id}: a drop big enough to list`);
    const synthetic = live(now);
    assert.ok((synthetic.attrs.length as number) < 16 && synthetic.slot === 'barrel');
    assert.deepEqual(biggestDrops([synthetic], 7, 10).map((d) => [d.part.name, d.was, d.now]), [[real.name, was, now]], id);
    assert.deepEqual([was, now], [100, 50], id);
  }
  // And the real catalog: any short barrel whose drop qualifies is in the list.
  const drops = new Set(biggestDrops(everyPart(), 7, 10_000).map((d) => d.part.id));
  for (const id of SHORT_AR15) {
    const x = part(ar15, id);
    const p = priceOn(x, daysAgo(7));
    const n = bestOffer(x)?.price;
    if (hasHistory(x) && bestOffer(x)?.checkedAt && n !== undefined && p - n >= Math.max(5, p * 0.05)) assert.ok(drops.has(id), id);
  }
});

test('a part still sold elsewhere: its old paused-store low is dropped from the chart, and the chip shows no rise from it', (t) => {
  // Today's file holds only points from before the pause, so for every affected part they're the ones to drop.
  // Where one was below the part's current low, the chart used to dip and the chip to show a rise.
  const hits = everyPart().filter((x) => x.pausedThrough && bestOffer(x) && (RAW_HISTORY[x.id] ?? []).some(([d, price]) => d <= x.pausedThrough! && price < bestOffer(x)!.price));
  for (const x of hits) {
    const now = bestOffer(x)!.price;
    const before = partSeries(x, daysAgo(90)).filter(([d]) => d <= x.pausedThrough!);
    assert.ok(before.every(([, price]) => price >= now) || seriesOf(x).length > 0, x.id);
    const chip = recentChange(x);
    assert.ok(!chip || chip.by >= 0 || seriesOf(x).length > 0, `${x.id} shows a rise of ${chip && -chip.by}`);
  }
  // The same thing with a pause date set on a part with history, so it doesn't depend on today's prices. The part's
  // price and its two days of history are the test's own, so it doesn't depend on tonight's history file either.
  setPrice(t, liveOffer(150), [['2026-10-09', 200], ['2026-10-25', 170]]);
  const real = everyPart().find((x) => x.id === MOVER && bestOffer(x) && (RAW_HISTORY[x.id]?.length ?? 0) >= 2)!;
  assert.ok(real, 'the part the test gave a history to');
  const series = RAW_HISTORY[real.id];
  const last = series[series.length - 1][0];
  const allOld: Part = { ...real, pausedThrough: last };
  assert.deepEqual(seriesOf(allOld), []);
  assert.equal(hasHistory(allOld), false);
  assert.equal(recentChange(allOld), undefined);
  assert.equal(priceOn(allOld, series[0][0]), bestOffer(real)!.price);
  const keepLast: Part = { ...real, pausedThrough: series[series.length - 2][0] };
  assert.deepEqual(seriesOf(keepLast), [series[series.length - 1]]);
  // Earlier days now read the first kept price, not the older (possibly paused-store) one.
  assert.equal(priceOn(keepLast, series[0][0]), priceOn(real, last));
  assert.deepEqual(seriesOf({ ...real, pausedThrough: undefined }), series);
});

test('a saved build\'s price from before a pause isn\'t compared with today\'s; one saved after it is', (t) => {
  storage.clear();
  const x = ar15.parts.find((p) => p.pausedThrough === PAUSE_DAY && bestOffer(p) && p.slot === 'handguard')!;
  assert.ok(x, 'an AR-15 handguard a retailer paused on PAUSE_DAY priced');
  const sel = { ...baseSelection(ar15), handguard: x.id };
  liveParts(t, ar15, sel);
  const now = priceSnapshot('ar15', sel);
  const cheaper = { ...now, [x.id]: now[x.id] - 30 };
  // Past the one-time estimate-era clear, which x is listed for, so only the pause is at work here.
  const before: SavedBuild = { id: 'p', name: 'Before', platform: 'ar15', selection: sel, savedAt: '2026-10-01T00:00:00Z', prices: cheaper, estimateEraCleared: true };
  assert.deepEqual(priceChanges(before), { changes: [], drop: 0 });
  // Saved after both pauses (2026-10-24 and PAUSE_DAY_2), so no price in it predates a pause of a store that priced it.
  const after: SavedBuild = { ...before, id: 'q', savedAt: afterPause(3) };
  assert.ok(after.savedAt.slice(0, 10) > PAUSE_DAY_2);
  assert.deepEqual(priceChanges(after).changes.map((c) => [c.part.id, c.was, c.now]), [[x.id, now[x.id] - 30, now[x.id]]]);
  // Loading resets that one price to today's and notes when, so later changes show again; other parts keep theirs.
  // "Today" is fixed at four days after the first pause (two after the second), so the test doesn't depend on the date it runs.
  mock.timers.enable({ apis: ['Date'], now: Date.parse(afterPause(4)) });
  try {
    storeSavedBuilds([before]);
    const [loaded] = loadSavedBuilds();
    assert.equal(loaded.prices![x.id], now[x.id]);
    assert.ok(loaded.pricesAt && loaded.pricesAt.slice(0, 10) > PAUSE_DAY);
    assert.deepEqual(Object.keys(loaded.prices!).sort(), Object.keys(cheaper).sort());
    assert.deepEqual(priceChanges({ ...loaded, prices: { ...loaded.prices!, [x.id]: now[x.id] + 5 } }).changes.map((c) => c.part.id), [x.id]);
    storeSavedBuilds([loaded]);
    const [again] = loadSavedBuilds();
    assert.equal(again.pricesAt, loaded.pricesAt);
    // A build saved after the pause loads with its prices as they are.
    storage.clear();
    storeSavedBuilds([after]);
    assert.equal(loadSavedBuilds()[0].prices![x.id], now[x.id] - 30);
    assert.equal(loadSavedBuilds()[0].pricesAt, undefined);
  } finally {
    mock.timers.reset();
  }
});

/* ------------------------------------------------------------------ a part moving to or from an estimate */

const LIVE_AT = '2026-10-30T00:00:00Z';
const liveOffer = (price: number): Offer[] => [{ retailer: 'OP', price, inStock: true, checkedAt: LIVE_AT }];
const estimateOffer = (price: number): Offer[] => [{ retailer: 'OP', price, inStock: true }];
/** The AR-15 handguard these tests move about, and a second part to prove the rest of a build is left alone. */
const MOVER = 'ar-hg-mi';
const OTHER = 'ar-grip-moe';
/**
 * Puts offers and history on the moving part, for the test only, so nothing here depends on tonight's prices. History
 * is filed where the site reads it: under the part's product key, which for a copy (sameAs) is its main copy's id.
 */
function setPrice(t: TestContext, offers: Offer[], series?: [string, number][], id = MOVER, on = ar15) {
  const x = part(on, id);
  keepOffers(t, x);
  fileRow(t, RAW_HISTORY, productKey(x), series);
  x.offers = offers;
  x.pausedThrough = undefined;
}
/** Parts whose offers a running test has changed, so a part changed twice is still put back as the test found it. */
const PRICED = new Set<Part>();
/**
 * Notes a catalog part's offers and pause date, to put back when the test ends. The hook is registered before anything
 * changes and once per part: hooks run in the order they were registered, so a second one would put back the first
 * change, not what the test found.
 */
function keepOffers(t: TestContext, x: Part) {
  if (PRICED.has(x)) return;
  PRICED.add(x);
  const was = { offers: x.offers, hadPause: Object.prototype.hasOwnProperty.call(x, 'pausedThrough'), paused: x.pausedThrough };
  t.after(() => {
    PRICED.delete(x);
    x.offers = was.offers;
    if (was.hadPause) x.pausedThrough = was.paused; else delete x.pausedThrough;
  });
}
/**
 * A catalog part as parts() builds it from the data files as they stand at this moment, a test's own rows included:
 * the same call each src/data file makes when the site loads, with the part's estimate offers as written there.
 */
function rebuilt(x: Part): Part {
  const { offers: _offers, slot, weight: _weight, pausedThrough: _pausedThrough, ...input } = x;
  return buildParts(slot, [{ ...input, offers: INLINE_OFFERS[x.id] }])[0];
}
/** Puts on a catalog part, until the test ends, the offers and pause date parts() builds for it now (see rebuilt). */
function refile(t: TestContext, x: Part) {
  const now = rebuilt(x);
  keepOffers(t, x);
  x.offers = now.offers;
  if (now.pausedThrough === undefined) delete x.pausedThrough; else x.pausedThrough = now.pausedThrough;
}
/** Past the one-time estimate-era clear unless a test says otherwise: MOVER is a listed part, and these tests are about everything else. */
const moverBuild = (over: Partial<SavedBuild>): SavedBuild => ({ id: 'm', name: 'Mover', platform: 'ar15', selection: { ...baseSelection(ar15), handguard: MOVER }, savedAt: '2026-10-20T12:00:00Z', estimateEraCleared: true, ...over });
/** A store-and-load at a fixed time, as a page load followed by App's save of what it loaded. */
function loadAt(when: string, build: SavedBuild) {
  mock.timers.enable({ apis: ['Date'], now: Date.parse(when) });
  try {
    storage.clear();
    storage.set(KEY, JSON.stringify([build]));
    const [loaded] = loadSavedBuilds();
    storeSavedBuilds([loaded]);
    return loaded;
  } finally {
    mock.timers.reset();
  }
}
const rows = (s: SavedBuild) => priceChanges(s).changes.filter((c) => c.part.id === MOVER).map((c) => [c.was, c.now]);
const counted = (s: SavedBuild) => droppedBuilds([s]).map((b) => b.id);
const noMove = { changes: [], drop: 0 };
/** A build holding nothing but this part's price, so the whole result is about the move. */
const onlyMover = (prices: Record<string, number>): SavedBuild => moverBuild({ selection: { handguard: MOVER }, prices });
const LONG_HISTORY: [string, number][] = [['2026-10-06', 100]];

test('the shared table covers each saved and today pair once, with no dollar amounts', () => {
  assert.deepEqual(MOVE_CASES.cases.map((c) => `${c.saved}/${c.today}`).sort(), ['live/estimate', 'live/live', 'none/estimate', 'none/live']);
  assert.ok(!/\$|\d+\.\d|threshold/i.test(JSON.stringify(MOVE_CASES)));
});

for (const c of MOVE_CASES.cases) {
  test(`price move table: saved ${c.saved}, today ${c.today}`, (t) => {
    const was = 100;
    const now = 50; // Well past any threshold, and a drop, so the case is the only reason for no row.
    setPrice(t, (c.today === 'live' ? liveOffer : estimateOffer)(now), LONG_HISTORY);
    const build = onlyMover(c.saved === 'live' ? { [MOVER]: was } : {});
    assert.deepEqual(rows(build), c.reported ? [[was, now]] : []);
    assert.deepEqual(counted(build), c.reported ? ['m'] : []);
    const snapshot = priceSnapshot('ar15', build.selection, build.prices);
    assert.deepEqual(snapshot, c.stored === 'saved' ? { [MOVER]: was } : c.stored === 'today' ? { [MOVER]: now } : {});
    // The same through a page load, which is how the stored price really gets filled in.
    const loaded = loadAt('2026-10-31T12:00:00Z', build);
    assert.deepEqual(loaded.prices, snapshot);
    assert.equal(loaded.pricesAt, undefined);
    assert.deepEqual(rows(loaded), c.reported ? [[was, now]] : []);
    assert.deepEqual(counted(loaded), c.reported ? ['m'] : []);
    if (!c.reported) assert.deepEqual(priceChanges(loaded), noMove);
  });
}

test('a fresh save never stores an estimate', (t) => {
  setPrice(t, estimateOffer(50));
  // The second part's live price is the test's own too, so it is there on a night with no live prices.
  setPrice(t, liveOffer(20), LONG_HISTORY, OTHER);
  const snapshot = priceSnapshot('ar15', moverBuild({}).selection);
  assert.equal(snapshot[MOVER], undefined);
  assert.equal(typeof snapshot[OTHER], 'number');
  assert.equal(snapshot[OTHER], 20);
});

test('a held price reports a real move when a live price comes back', (t) => {
  setPrice(t, estimateOffer(500), LONG_HISTORY);
  const held = loadAt('2026-10-31T12:00:00Z', onlyMover({ [MOVER]: 100 }));
  assert.deepEqual(held.prices, { [MOVER]: 100 });
  assert.deepEqual(priceChanges(held), noMove);
  assert.deepEqual(counted(held), []);
  // Held through a second load too, then the store's live price returns, lower.
  const stillHeld = loadAt('2026-11-02T12:00:00Z', held);
  assert.deepEqual(stillHeld.prices, { [MOVER]: 100 });
  setPrice(t, liveOffer(80), LONG_HISTORY);
  const back = loadAt('2026-11-03T12:00:00Z', stillHeld);
  assert.deepEqual(back.prices, { [MOVER]: 100 });
  assert.deepEqual(rows(back), [[100, 80]]);
  assert.deepEqual(counted(back), ['m']);
});

test('an old build: a figure from before the part\'s first live point drops, and a real drop still shows on later loads', (t) => {
  const firstLive = '2026-10-09';
  setPrice(t, liveOffer(150), [[firstLive, 150]]);
  const old = onlyMover({ [MOVER]: 200 });
  old.savedAt = '2026-10-05T12:00:00Z';
  // Before the check is applied, the sample figure reads as a $50 drop.
  assert.deepEqual(rows(old), [[200, 150]]);
  const clock = '2026-10-31T12:00:00Z';
  const loaded = loadAt(clock, old);
  assert.deepEqual(loaded.prices, { [MOVER]: 150 }, 'refilled with today\'s price');
  assert.equal(loaded.pricesAt, new Date(clock).toISOString(), 'dated today, the same as a paused price reset');
  assert.deepEqual(priceChanges(loaded), noMove);
  assert.deepEqual(counted(loaded), []);
  // The reload-loop pin: a real drop on a later load survives it, however many loads follow.
  setPrice(t, liveOffer(120), [[firstLive, 150], ['2026-11-01', 120]]);
  let later = loaded;
  for (const when of ['2026-11-02T12:00:00Z', '2026-11-03T12:00:00Z', '2026-11-20T12:00:00Z']) {
    later = loadAt(when, later);
    assert.deepEqual(later.prices, { [MOVER]: 150 }, when);
    assert.equal(later.pricesAt, loaded.pricesAt, when);
    assert.deepEqual(rows(later), [[150, 120]], when);
    assert.deepEqual(counted(later), ['m'], when);
  }
});

test('an old build saved after a part\'s first live point keeps its price and its date', (t) => {
  setPrice(t, liveOffer(150), [['2026-10-09', 200], ['2026-10-25', 150]]);
  const kept = loadAt('2026-10-31T12:00:00Z', onlyMover({ [MOVER]: 200 }));
  assert.deepEqual(kept.prices, { [MOVER]: 200 });
  assert.equal(kept.pricesAt, undefined);
  assert.deepEqual(rows(kept), [[200, 150]]);
});

test('a build saved the same day as a part\'s first live point can\'t be trusted either', (t) => {
  setPrice(t, liveOffer(150), [['2026-10-09', 150]]);
  const build = onlyMover({ [MOVER]: 200 });
  build.savedAt = '2026-10-09T23:30:00Z';
  const loaded = loadAt('2026-10-31T12:00:00Z', build);
  assert.deepEqual(loaded.prices, { [MOVER]: 150 });
  assert.ok(loaded.pricesAt);
  // One day later and the same price is believed.
  build.savedAt = '2026-10-10T00:30:00Z';
  assert.deepEqual(loadAt('2026-10-31T12:00:00Z', build).prices, { [MOVER]: 200 });
});

test('a build saved before history began loses the comparison, and every part starts again from today', (t) => {
  setPrice(t, liveOffer(150), [['2026-10-04', 150]]);
  const sel = moverBuild({}).selection;
  // The rest of the build is priced by the test as well: on every other part a live price whose history starts after
  // the save. A copy (sameAs) gets its history under its own id too, as the file still holds for some, since the
  // line below looks there.
  //
  // Not every other part, though: the build stays a mix, as a real one is. A part with no tracked link at a store the
  // nightly job reads (none at all, or only at links-only or paused stores) and no hand-checked price can never have
  // a live one: nothing reads it. Today that is seven of the factory build's parts, each sold at Palmetto State
  // Armory (links only) alone. They keep the catalog's own estimate, and must stay out of what is stored.
  const neverRead = (x: Part) => !RAW_LIST.parts[productKey(x)] && Object.keys(RAW_LINKS[productKey(x)] ?? {}).every((r) => PAUSED.has(r) || LINKS_ONLY.has(r));
  const estimates = Object.values(sel).filter((id) => id !== MOVER && neverRead(part(ar15, id)));
  assert.ok(estimates.length >= 2, `${estimates.length} parts of the build can only be estimates`);
  for (const id of estimates) {
    const best = bestOffer(part(ar15, id));
    assert.ok(best && isEstimate(best), `${id} is an estimate in the catalog as loaded`);
  }
  const lives = Object.values(sel).filter((id) => !estimates.includes(id));
  assert.ok(lives.includes(MOVER) && lives.length >= 2);
  for (const id of lives) {
    if (id === MOVER) continue;
    setPrice(t, liveOffer(40), [['2026-10-04', 40]], id);
    fileRow(t, RAW_HISTORY, id, [['2026-10-04', 40]]);
  }
  const today = priceSnapshot('ar15', sel);
  assert.deepEqual(Object.keys(today).sort(), [...lives].sort());
  for (const id of lives) assert.equal(today[id], id === MOVER ? 150 : 40, `${id} is stored at its live price`);
  for (const id of estimates) assert.ok(!(id in today), `${id} is an estimate, so today's snapshot leaves it out`);
  const build = moverBuild({ savedAt: '2026-09-20T12:00:00Z', prices: Object.fromEntries(Object.entries(today).map(([id, price]) => [id, price + 25])) });
  const loaded = loadAt('2026-10-31T12:00:00Z', build);
  // Parts with no history at all that aren't estimates (hand-checked, dated prices) can keep theirs; everything else resets.
  for (const [id, price] of Object.entries(today)) assert.equal(loaded.prices![id], RAW_HISTORY[id] ? price : price + 25, id);
  // The estimates were never stored and the load doesn't start storing them; the live parts are all still there.
  for (const id of estimates) assert.ok(!(id in loaded.prices!), `${id} is an estimate, so the loaded build stores no price for it`);
  assert.deepEqual(Object.keys(loaded.prices!).sort(), [...lives].sort());
  assert.ok(loaded.pricesAt);
  assert.deepEqual(rows(loaded), []);
  assert.equal(droppedBuilds([loaded]).length, 0);
});

test('a stored figure for a part that was never live goes, so it can\'t read as a move when a live price arrives', (t) => {
  setPrice(t, estimateOffer(150));
  const loaded = loadAt('2026-10-31T12:00:00Z', onlyMover({ [MOVER]: 200 }));
  assert.deepEqual(loaded.prices, {});
  assert.ok(loaded.pricesAt);
  setPrice(t, liveOffer(120), [['2026-11-01', 120]]);
  const live = loadAt('2026-11-02T12:00:00Z', loaded);
  assert.deepEqual(live.prices, { [MOVER]: 120 });
  assert.deepEqual(rows(live), []);
});

test('an estimate today with live history before the save keeps the stored price', (t) => {
  setPrice(t, estimateOffer(150), [['2026-10-09', 200]]);
  const loaded = loadAt('2026-10-31T12:00:00Z', onlyMover({ [MOVER]: 200 }));
  assert.deepEqual(loaded.prices, { [MOVER]: 200 });
  assert.equal(loaded.pricesAt, undefined);
  assert.deepEqual(priceChanges(loaded), noMove);
});

/* The history check runs once per build (SavedBuild.pricesChecked): these go through several page loads, on what is stored. */
const putStored = (build: unknown) => { storage.clear(); storage.set(KEY, JSON.stringify([build])); };
const storedBuild = () => JSON.parse(storage.get(KEY)!)[0];
/** A page load of what's already stored, followed by App's save of what it loaded. */
function visit(when: string) {
  mock.timers.enable({ apis: ['Date'], now: Date.parse(when) });
  try {
    const [loaded] = loadSavedBuilds();
    storeSavedBuilds([loaded]);
    return loaded;
  } finally {
    mock.timers.reset();
  }
}
const handguardOnly = (over: Partial<SavedBuild>) => moverBuild({ selection: { handguard: MOVER }, savedAt: '2026-11-05T12:00:00Z', ...over });
/** Live at $150 on 11-08 and $120 from 11-12: the $150 must stand on every later load, so the drop stays. */
function holdsTheDrop(t: TestContext, pricesAt?: string) {
  setPrice(t, liveOffer(120), [['2026-11-08', 150], ['2026-11-12', 120]]);
  for (const when of ['2026-11-13T12:00:00Z', '2026-11-14T12:00:00Z', '2027-01-10T12:00:00Z']) {
    const later = visit(when);
    assert.deepEqual(later.prices, { [MOVER]: 150 }, when);
    assert.deepEqual(storedBuild().prices, { [MOVER]: 150 }, when);
    assert.equal(later.pricesAt, pricesAt, when);
    assert.deepEqual(rows(later), [[150, 120]], when);
    assert.deepEqual(counted(later), ['m'], when);
  }
}

const FROM_ESTIMATE: [string, Partial<SavedBuild>, string?][] = [
  ['a build saved since estimates stay out', { prices: {}, pricesChecked: true }],
  ['an old build with nothing stored for the part', { prices: {} }],
  ['an old build that stored the estimate', { prices: { [MOVER]: 90 } }, 'reset'],
  ['an old build reset before the part went live', { prices: {}, pricesAt: '2026-11-02T12:00:00Z' }, 'keep'],
];
for (const [name, over, dated] of FROM_ESTIMATE) {
  test(`${name}: a live price stored after the save stands, and its drop shows on every later load`, (t) => {
    setPrice(t, estimateOffer(90));
    putStored(handguardOnly(over));
    const first = visit('2026-11-06T12:00:00Z');
    assert.deepEqual(first.prices, {});
    setPrice(t, liveOffer(150), [['2026-11-08', 150]]);
    const filled = visit('2026-11-09T12:00:00Z');
    assert.deepEqual(filled.prices, { [MOVER]: 150 });
    assert.deepEqual(priceChanges(filled), noMove);
    const pricesAt = dated === 'reset' ? new Date('2026-11-06T12:00:00Z').toISOString() : dated === 'keep' ? over.pricesAt : undefined;
    holdsTheDrop(t, pricesAt);
  });
}

test('a reset on the same day as the part\'s first live point stands, and its drop shows on every later load', (t) => {
  setPrice(t, liveOffer(150), [['2026-11-08', 150]]);
  putStored(handguardOnly({ prices: { [MOVER]: 200 } }));
  const reset = visit('2026-11-08T20:00:00Z');
  assert.deepEqual(reset.prices, { [MOVER]: 150 });
  assert.equal(reset.pricesAt, new Date('2026-11-08T20:00:00Z').toISOString());
  holdsTheDrop(t, reset.pricesAt);
});

test('a genuine price survives the history file trimming away the part\'s first points', (t) => {
  let file: Parameters<typeof recordHistory>[0] = { parts: {} };
  const night = (day: string, price: number) => {
    file = recordHistory(file, { [MOVER]: { OP: { price, inStock: true } } }, new Date(`${day}T08:17:00Z`));
    setPrice(t, liveOffer(price), file.parts[MOVER]);
  };
  night('2026-10-09', 200);
  putStored(handguardOnly({ savedAt: '2026-10-20T12:00:00Z', prices: { [MOVER]: 200 } }));
  assert.deepEqual(visit('2026-10-25T12:00:00Z').prices, { [MOVER]: 200 });
  for (const [day, price] of [['2026-11-01', 190], ['2026-12-01', 170], ['2027-03-01', 160], ['2027-03-15', 155]] as const) night(day, price);
  assert.ok(firstLiveDay(part(ar15, MOVER))! > '2026-10-20', 'the trim has moved the first point past the save');
  for (const when of ['2027-03-16T12:00:00Z', '2027-03-20T12:00:00Z']) {
    const later = visit(when);
    assert.deepEqual(later.prices, { [MOVER]: 200 }, when);
    assert.equal(later.pricesAt, undefined, when);
    assert.deepEqual(rows(later), [[200, 155]], when);
  }
});

test('the first load marks a build that passes, leaves its prices and dates alone, and it is never checked again', (t) => {
  setPrice(t, liveOffer(150), [['2026-10-09', 200], ['2026-10-25', 150]]);
  putStored(onlyMover({ [MOVER]: 200 }));
  assert.equal(storedBuild().pricesChecked, undefined);
  const first = visit('2026-10-31T12:00:00Z');
  assert.equal(first.pricesChecked, true);
  assert.equal(storedBuild().pricesChecked, true, 'written to storage');
  assert.deepEqual(first.prices, { [MOVER]: 200 });
  assert.equal(first.pricesAt, undefined);
  assert.equal(storedBuild().pricesAt, undefined);
  const written = storage.get(KEY);
  visit('2026-11-20T12:00:00Z');
  assert.equal(storage.get(KEY), written, 'a later load writes the same thing');
  // Everything the check looks at now says the price can't be trusted, and it isn't looked at.
  setPrice(t, liveOffer(150), [['2026-11-25', 150]]);
  const later = visit('2026-11-30T12:00:00Z');
  assert.deepEqual(later.prices, { [MOVER]: 200 });
  assert.equal(later.pricesAt, undefined);
});

test('a reset date later than the first live point counts as the price\'s date on the one check', (t) => {
  setPrice(t, liveOffer(150), [['2026-10-09', 150]]);
  putStored(handguardOnly({ savedAt: '2026-10-05T12:00:00Z', pricesAt: '2026-10-12T12:00:00Z', prices: { [MOVER]: 200 } }));
  const loaded = visit('2026-10-31T12:00:00Z');
  assert.deepEqual(loaded.prices, { [MOVER]: 200 });
  assert.equal(loaded.pricesAt, '2026-10-12T12:00:00Z');
});

test('a marker that isn\'t exactly true counts as missing', (t) => {
  setPrice(t, liveOffer(150), [['2026-10-09', 150]]);
  putStored(handguardOnly({ savedAt: '2026-10-05T12:00:00Z', prices: { [MOVER]: 200 }, pricesChecked: 'yes' as never }));
  const loaded = visit('2026-10-31T12:00:00Z');
  assert.deepEqual(loaded.prices, { [MOVER]: 150 });
  assert.equal(loaded.pricesChecked, true);
});

test('a checked build still resets, once, for a retailer paused later', (t) => {
  setPrice(t, liveOffer(150), LONG_HISTORY);
  putStored(handguardOnly({ savedAt: '2026-10-20T12:00:00Z', prices: { [MOVER]: 200 }, pricesChecked: true }));
  part(ar15, MOVER).pausedThrough = '2026-10-24';
  const reset = visit('2026-10-31T12:00:00Z');
  assert.deepEqual(reset.prices, { [MOVER]: 150 });
  assert.equal(reset.pricesAt, new Date('2026-10-31T12:00:00Z').toISOString());
  assert.equal(visit('2026-11-10T12:00:00Z').pricesAt, reset.pricesAt);
});

test('a new save, a re-save and a copy are marked, so a part first live on the day keeps its price', (t) => {
  setPrice(t, liveOffer(150), [['2026-10-31', 150]]);
  const sel = { handguard: MOVER };
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-10-31T12:00:00Z') });
  let made: SavedBuild;
  try {
    made = { id: 'm', name: 'New', platform: 'ar15', selection: sel, ...savedPrices('ar15', sel) };
  } finally {
    mock.timers.reset();
  }
  assert.equal(made.savedAt, new Date('2026-10-31T12:00:00Z').toISOString());
  assert.equal(made.pricesChecked, true);
  assert.deepEqual(made.prices, { [MOVER]: 150 });
  setPrice(t, liveOffer(120), [['2026-10-31', 150], ['2026-11-02', 120]]);
  putStored(made);
  const loaded = visit('2026-11-03T12:00:00Z');
  assert.deepEqual(rows(loaded), [[150, 120]]);
  // A re-save holds the earlier price, and App's copy of a saved build carries the marker along with `...s`.
  const resaved: SavedBuild = { ...loaded, ...savedPrices('ar15', sel, loaded.prices) };
  assert.deepEqual(resaved.prices, { [MOVER]: 150 });
  assert.equal(resaved.pricesChecked, true);
  putStored({ ...loaded, id: 'c', savedAt: '2026-10-31T00:00:00Z' });
  assert.equal(storedBuild().pricesChecked, true);
  assert.deepEqual(visit('2026-11-04T12:00:00Z').prices, { [MOVER]: 150 });
  // Every save in App goes through savedPrices. A shared link gives a selection, which only becomes a saved build by a save.
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.equal(app.match(/\.\.\.savedPrices\(/g)?.length, 3);
  assert.doesNotMatch(app, /priceSnapshot/);
});

/* The one-time estimate-era clear (SavedBuild.estimateEraCleared): a figure on a listed part may be an estimate that no check can tell apart. */
const uncleared = { estimateEraCleared: undefined };
const eraList = ESTIMATE_ERA as string[];

test('the estimate-era list is the 220 parts with no live price at the change, each once, each still in the catalog', () => {
  assert.equal(eraList.length, 220);
  assert.equal(new Set(eraList).size, 220);
  const known = new Set(PLATFORMS.flatMap((p) => p.parts.map((x) => x.id)));
  assert.deepEqual(eraList.filter((id) => !known.has(id)), []);
  for (const id of ['g-opt-rmr', 'ar-hg-bcm', MOVER]) assert.ok(eraList.includes(id), id);
  assert.ok(!eraList.includes(OTHER), 'the tests\' unlisted part');
});

// Saved during the pause, when each part was already an estimate: the dates say nothing and the first check passed them.
const PROBED: [string, typeof ar15, string, number, number, [string, number][]][] = [
  ['g-opt-rmr', glock, 'optic', 439.99, 560.99, [['2026-10-06', 559.99], ['2026-10-21', 509.99], ['2026-10-24', 559.99]]],
  ['ar-hg-bcm', ar15, 'handguard', 224.95, 195.81, [['2026-10-06', 224.95]]],
];
for (const [id, on, slot, figure, live, series] of PROBED) {
  const old = () => ({ id: 'p', name: 'Probed', platform: on.id, selection: { [slot]: id }, savedAt: '2026-10-28T12:00:00Z', prices: { [id]: figure }, pricesChecked: true });
  const nightly = (t: TestContext) => setPrice(t, liveOffer(live), [...series, ['2026-11-01', live]], id, on);
  const noRow = (s: SavedBuild) => { assert.deepEqual(priceChanges(s), noMove); assert.deepEqual(droppedBuilds([s]), []); };

  test(`${id}: first loaded after the nightly, the old figure gives no row`, (t) => {
    nightly(t);
    assert.equal(priceChanges(old() as SavedBuild).changes.length, 1, 'the false move this clears');
    putStored(old());
    const loaded = visit('2026-11-01T12:00:00Z');
    assert.deepEqual(loaded.prices, { [id]: live });
    assert.equal(loaded.pricesAt, new Date('2026-11-01T12:00:00Z').toISOString());
    noRow(loaded);
  });

  test(`${id}: loaded before the nightly and again after it, the old figure gives no row`, (t) => {
    setPrice(t, estimateOffer(figure), series, id, on);
    putStored(old());
    const first = visit('2026-10-31T12:00:00Z');
    assert.deepEqual(first.prices, {});
    assert.equal(first.estimateEraCleared, true);
    nightly(t);
    const after = visit('2026-11-01T12:00:00Z');
    assert.deepEqual(after.prices, { [id]: live });
    noRow(after);
  });
}

for (const start of [{ pricesChecked: true }, {}]) {
  test(`a real drop after the clear and a live fill shows on every later load (${start.pricesChecked ? 'checked' : 'unchecked'} build)`, (t) => {
    setPrice(t, estimateOffer(90), [['2026-10-09', 200]]);
    putStored(handguardOnly({ ...uncleared, savedAt: '2026-10-20T12:00:00Z', prices: { [MOVER]: 90 }, ...start }));
    const cleared = visit('2026-10-31T12:00:00Z');
    assert.deepEqual(cleared.prices, {});
    assert.equal(cleared.pricesAt, new Date('2026-10-31T12:00:00Z').toISOString());
    setPrice(t, liveOffer(150), [['2026-11-08', 150]]);
    assert.deepEqual(visit('2026-11-09T12:00:00Z').prices, { [MOVER]: 150 });
    holdsTheDrop(t, cleared.pricesAt);
  });
}

test('the clear reaches a build the first check passed on the same load, and both markers are set', (t) => {
  setPrice(t, liveOffer(150), [['2026-10-09', 200], ['2026-10-25', 150]]);
  putStored(onlyMover({ [MOVER]: 200 }));
  putStored({ ...storedBuild(), estimateEraCleared: undefined });
  const first = visit('2026-10-31T12:00:00Z');
  assert.deepEqual(first.prices, { [MOVER]: 150 });
  assert.equal(first.pricesChecked, true);
  assert.equal(first.estimateEraCleared, true);
  assert.equal(visit('2026-11-02T12:00:00Z').pricesAt, first.pricesAt);
});

test('a build with no listed part keeps its prices and pricesAt unset, and gets the marker', (t) => {
  setPrice(t, liveOffer(30), LONG_HISTORY, OTHER);
  putStored({ id: 'n', name: 'None', platform: 'ar15', selection: { grip: OTHER }, savedAt: '2026-10-20T12:00:00Z', prices: { [OTHER]: 40 }, pricesChecked: true });
  const loaded = visit('2026-10-31T12:00:00Z');
  assert.deepEqual(loaded.prices, { [OTHER]: 40 });
  assert.equal(loaded.pricesAt, undefined);
  assert.equal('pricesAt' in storedBuild(), false);
  assert.equal(storedBuild().estimateEraCleared, true);
});

test('a listed part with nothing stored isn\'t a reset', (t) => {
  setPrice(t, estimateOffer(90), LONG_HISTORY);
  putStored(handguardOnly({ ...uncleared, prices: {}, pricesChecked: true }));
  const loaded = visit('2026-11-06T12:00:00Z');
  assert.equal(loaded.pricesAt, undefined);
  assert.equal(loaded.estimateEraCleared, true);
});

test('a marker that isn\'t exactly true counts as missing for the clear too', (t) => {
  setPrice(t, liveOffer(150), LONG_HISTORY);
  putStored(handguardOnly({ savedAt: '2026-10-20T12:00:00Z', prices: { [MOVER]: 200 }, pricesChecked: true, estimateEraCleared: 'yes' as never }));
  const loaded = visit('2026-10-31T12:00:00Z');
  assert.deepEqual(loaded.prices, { [MOVER]: 150 });
  assert.equal(loaded.estimateEraCleared, true);
});

test('the second load after the clear writes byte-identical JSON, whichever way the first went', (t) => {
  setPrice(t, liveOffer(150), LONG_HISTORY);
  for (const prices of [{ [MOVER]: 200 }, {}] as Record<string, number>[]) {
    putStored(handguardOnly({ ...uncleared, savedAt: '2026-10-20T12:00:00Z', prices, pricesChecked: true }));
    visit('2026-10-31T12:00:00Z');
    const written = storage.get(KEY);
    visit('2026-11-20T12:00:00Z');
    assert.equal(storage.get(KEY), written);
  }
});

test('a new save, a re-save and a copy carry the marker, so nothing stored from now on is cleared', (t) => {
  setPrice(t, liveOffer(150), LONG_HISTORY);
  const sel = { handguard: MOVER };
  const made: SavedBuild = { id: 'm', name: 'New', platform: 'ar15', selection: sel, ...savedPrices('ar15', sel) };
  assert.equal(made.estimateEraCleared, true);
  assert.deepEqual(made.prices, { [MOVER]: 150 });
  setPrice(t, liveOffer(120), LONG_HISTORY);
  putStored(made);
  const written = storage.get(KEY);
  const later = visit('2026-11-03T12:00:00Z');
  assert.deepEqual(rows(later), [[150, 120]]);
  assert.equal(storage.get(KEY), written, 'a fresh save is already what a load writes');
  const resaved: SavedBuild = { ...later, ...uncleared, ...savedPrices('ar15', sel, later.prices) };
  assert.equal(resaved.estimateEraCleared, true);
  assert.deepEqual(resaved.prices, { [MOVER]: 150 });
});

test('an owned listed part follows the existing handling: gone without being a reset', (t) => {
  setPrice(t, liveOffer(150), LONG_HISTORY);
  const loaded = loadAt('2026-10-31T12:00:00Z', handguardOnly({ ...uncleared, selection: { handguard: MOVER, '+handguard': 'own' }, prices: { [MOVER]: 200 }, pricesChecked: true }));
  assert.deepEqual(loaded.prices, {});
  assert.equal(loaded.pricesAt, undefined);
  assert.equal(loaded.estimateEraCleared, true);
});

test('an owned part\'s stale figure doesn\'t date the build; one still to buy does', (t) => {
  const sel = { handguard: MOVER, '+handguard': 'own' };
  const old = { savedAt: '2026-10-05T12:00:00Z', selection: sel, prices: { [MOVER]: 200 } };
  setPrice(t, liveOffer(150), [['2026-10-25', 150]]);
  const estimate = loadAt('2026-10-31T12:00:00Z', moverBuild(old));
  assert.deepEqual(estimate.prices, {});
  assert.equal(estimate.pricesAt, undefined);
  part(ar15, MOVER).pausedThrough = '2026-10-24';
  const paused = loadAt('2026-10-31T12:00:00Z', moverBuild(old));
  assert.deepEqual(paused.prices, {});
  assert.equal(paused.pricesAt, undefined);
  setPrice(t, liveOffer(30), [['2026-10-25', 30]], OTHER);
  const toBuy = loadAt('2026-10-31T12:00:00Z', moverBuild({ ...old, selection: { ...sel, grip: OTHER }, prices: { [MOVER]: 200, [OTHER]: 40 } }));
  assert.deepEqual(toBuy.prices, { [OTHER]: 30 });
  assert.ok(toBuy.pricesAt);
});

test('firstLiveDay keeps a paused retailer\'s points, so a price saved after the pause isn\'t judged by the points kept', (t) => {
  setPrice(t, liveOffer(150), [['2026-10-09', 200], ['2026-10-30', 150]]);
  part(ar15, MOVER).pausedThrough = '2026-10-24';
  assert.equal(firstLiveDay(part(ar15, MOVER)), '2026-10-09');
  assert.deepEqual(seriesOf(part(ar15, MOVER)), [['2026-10-30', 150]]);
  const build = handguardOnly({ savedAt: '2026-10-25T12:00:00Z', prices: { [MOVER]: 200 } });
  const loaded = loadAt('2026-10-31T12:00:00Z', build);
  assert.deepEqual(loaded.prices, { [MOVER]: 200 });
  assert.equal(loaded.pricesAt, undefined);
});

test('owned parts stay out of a build\'s prices, with or without an estimate', (t) => {
  for (const offers of [liveOffer(150), estimateOffer(150)]) {
    setPrice(t, offers, LONG_HISTORY);
    const sel = { handguard: MOVER, '+handguard': 'own' };
    assert.deepEqual(priceSnapshot('ar15', sel, { [MOVER]: 200 }), {});
    const build = moverBuild({ selection: sel, prices: { [MOVER]: 200 } });
    assert.deepEqual(priceChanges(build), noMove);
    assert.deepEqual(loadAt('2026-10-31T12:00:00Z', build).prices, {});
  }
});

test('a paused price still resets as before, and an estimate is not held in its place', (t) => {
  setPrice(t, liveOffer(150), LONG_HISTORY);
  part(ar15, MOVER).pausedThrough = '2026-10-24';
  const live = loadAt('2026-10-31T12:00:00Z', onlyMover({ [MOVER]: 200 }));
  assert.deepEqual(live.prices, { [MOVER]: 150 });
  assert.ok(live.pricesAt);
  setPrice(t, estimateOffer(150), LONG_HISTORY);
  part(ar15, MOVER).pausedThrough = '2026-10-24';
  const estimate = loadAt('2026-10-31T12:00:00Z', onlyMover({ [MOVER]: 200 }));
  assert.deepEqual(estimate.prices, {});
  assert.ok(estimate.pricesAt);
});

test('recentChange and its chip give nothing on an estimate, and still work on a live price', (t) => {
  const x = part(ar15, MOVER);
  setPrice(t, estimateOffer(395), [[daysAgo(60), 300]]);
  assert.equal(recentChange(x), undefined);
  assert.equal(renderToStaticMarkup(createElement(ChangeChip, { part: x, long: true })), '');
  setPrice(t, liveOffer(395), [[daysAgo(60), 300]]);
  assert.deepEqual(recentChange(x), { was: 300, now: 395, by: -95 });
  assert.notEqual(renderToStaticMarkup(createElement(ChangeChip, { part: x, long: true })), '');
});

const SAME_PRICE = 'Same price as when you saved it';
const savedPage = (s: SavedBuild) => renderToStaticMarkup(createElement(SavedPage, { saved: [s], alerts: null, onOpen: () => {}, onRename: () => {}, onDuplicate: () => {}, onDelete: () => {}, onCopyLink: () => {}, onCompare: () => {}, onCompareAll: () => {}, onStart: () => {}, onBrowse: () => {} }));

test('the saved page doesn\'t say "same price" for a build holding an estimate, and adds no wording of its own', (t) => {
  setPrice(t, estimateOffer(150), LONG_HISTORY);
  setPrice(t, liveOffer(50), LONG_HISTORY, OTHER);
  const sel = { handguard: MOVER, grip: OTHER };
  const build = moverBuild({ selection: sel, prices: { [OTHER]: 50 } });
  const html = savedPage(build);
  assert.ok(!html.includes(SAME_PRICE));
  assert.ok(html.includes('Build Total Since You Saved It'), 'the chart stays');
  // An owned part's estimate is not part of the comparison, so the line stays.
  assert.ok(savedPage({ ...build, selection: { ...sel, '+handguard': 'own' } }).includes(SAME_PRICE));
  // With no estimate in it the line is back, word for word.
  setPrice(t, liveOffer(150), LONG_HISTORY);
  assert.ok(savedPage({ ...build, prices: { [MOVER]: 150, [OTHER]: 50 } }).includes(SAME_PRICE));
});

test('a build of nothing but estimates has empty prices and its page still renders', (t) => {
  setPrice(t, estimateOffer(150));
  const loaded = loadAt('2026-10-31T12:00:00Z', onlyMover({}));
  assert.deepEqual(loaded.prices, {});
  assert.deepEqual(priceChanges(loaded), noMove);
  const html = savedPage(loaded);
  assert.ok(html.includes('Mover'));
  assert.ok(!html.includes(SAME_PRICE));
  assert.ok(!html.includes('since-saved'));
  assert.ok(!html.includes('Build Total Since You Saved It'));
});

/* ------------------------------------------------------------------ totals with parts that have no price */

test('the note beside a total says how many parts have no price', () => {
  assert.equal(noPriceNote(0), '');
  assert.equal(noPriceNote(1), '1 part has no price');
  assert.equal(noPriceNote(2), '2 parts have no price');
  assert.equal(noPriceNote(7), '7 parts have no price');
  assert.equal(unpricedCount([part(ar15, 'ar-hg-mi9'), undefined, part(ar15, 'ar-mz-vg6')]), 1);
});

test('a count of parts reads "1 part" for one and "N parts" otherwise', () => {
  assert.equal(partsLabel(0), '0 parts');
  assert.equal(partsLabel(1), '1 part');
  assert.equal(partsLabel(2), '2 parts');
  assert.equal(partsLabel(12), '12 parts');
});

test('a saved build card says "1 part" for a one-part build and "2 parts" for two', () => {
  const [first] = ar15.parts;
  const second = ar15.parts.find((x) => x.slot !== first.slot)!;
  const meta = (selection: Selection) => savedPage({ id: 's', name: 'N', platform: 'ar15', selection, prices: {}, savedAt: '2026-10-20T12:00:00Z' }).replace(/<!-- -->/g, '');
  const one = meta({ [first.slot]: first.id });
  assert.ok(one.includes(`${ar15.name} · 1 part · Saved`), one);
  assert.ok(!one.includes('1 parts'));
  assert.ok(meta({ [first.slot]: first.id, [second.slot]: second.id }).includes(`${ar15.name} · 2 parts · Saved`));
});

const summaryHtml = (p: Platform, sel: Selection) => {
  const build = toBuild(p, sel);
  const owned = ownedOf(sel);
  const { issues, states } = statesFor(p, build);
  const noop = () => {};
  return renderToStaticMarkup(createElement(Summary, {
    platform: p, build, issues, aware: [], states, status: buildStatus(p, build, issues, owned.other), total: totalOf(p, build, owned.owned), owned, openSaved: null,
    onSave: noop, onShare: async () => {}, onCopyLink: noop, onOpen: noop, onCompare: noop, onFindOwned: noop,
  }));
};

test('the builder summary notes parts with no price, and counts only retailers that price a part', () => {
  const priced = baseSelection(ar15);
  const one = { ...priced, handguard: 'ar-hg-mi9' };
  const two = { ...one, optic: 'ar-opt-slx16' };
  assert.equal(bestOffer(part(ar15, 'ar-opt-slx16')), undefined);
  const retailers = (sel: Selection) => new Set(Object.values(toBuild(ar15, sel)).filter((x): x is Part => !!x).map((x) => bestOffer(x)?.retailer).filter(Boolean)).size;
  const n = (k: number) => `${k} retailer${k === 1 ? '' : 's'}`;
  assert.doesNotMatch(summaryHtml(ar15, priced), /no price/);
  const h1 = summaryHtml(ar15, one);
  assert.match(h1, /1 part has no price/);
  assert.match(h1, new RegExp(`from <!-- -->${n(retailers(one))}|from ${n(retailers(one))}`));
  const h2 = summaryHtml(ar15, two);
  assert.match(h2, /2 parts have no price/);
  assert.match(h2, new RegExp(`from <!-- -->${n(retailers(two))}|from ${n(retailers(two))}`));
  // An owned part is out of the total either way, so it gets no note.
  assert.doesNotMatch(summaryHtml(ar15, { ...one, '+handguard': 'own' }), /no price/);
  // Saved and community build cards say it too.
  const card = (sel: Selection) => renderToStaticMarkup(createElement(BuildCard, { platformId: 'ar15', selection: sel, title: 'T', meta: 'M', actions: null }));
  assert.match(card(one), /1 part has no price/);
  assert.doesNotMatch(card(priced), /no price/);
});

test('Copy Parts List copies plain text: the total, each part to buy with its store, the notes, and the confirm line', async () => {
  const { platform, sel, build, owned } = whereToBuyFixture();
  const legal: Issue = { severity: 'warn', slots: ['barrel', 'stock'], message: SBR_MESSAGE, legal: true };
  // The pinned sample: a live price, an unknown store, an estimate, a part with no price, the owned stock left out,
  // the no-price note, and (owner decision 2026-11-28) the build's own full Legal notice message right under the
  // first line, exactly as helpers.ts has it, with no label.
  assert.equal(BuyList.partsListText(platform, build, owned, [legal]), [
    'My AR-15 build: $210.00 at the best prices we found',
    'A barrel under 16" with a stock may be regulated under the National Firearms Act and can require ATF approval before assembly. Some states ban it. Not legal advice: check federal, state and local law before you build.',
    'Trigger group: Acme Test trigger, $100.00 at Faxon Firearms',
    'Pistol grip: Acme Test grip, $20.00 at NOPE',
    'Barrel: Acme Test barrel, $90.00 at Brownells (Estimate)',
    'Handguard: Acme Test handguard',
    '1 part has no price',
    'Always confirm the price at the retailer.',
  ].join('\n'));
  // Without a Legal notice or a part with no price, neither line is there.
  const plainSel = { trigger: sel.trigger, barrel: sel.barrel };
  assert.equal(BuyList.partsListText(platform, toBuild(platform, plainSel), ownedOf(plainSel), []), [
    'My AR-15 build: $190.00 at the best prices we found',
    'Trigger group: Acme Test trigger, $100.00 at Faxon Firearms',
    'Barrel: Acme Test barrel, $90.00 at Brownells (Estimate)',
    'Always confirm the price at the retailer.',
  ].join('\n'));
  // A real short-barrel build raises the notice from the platform's own rules, and the total is the summary's.
  const short = { ...baseSelection(ar15), ...CLEAN_SHORT_AR15['ar-bbl-ba10'] };
  const shortBuild = toBuild(ar15, short);
  const lines = BuyList.partsListText(ar15, shortBuild, ownedOf(short), issuesFor(ar15, shortBuild)).split('\n');
  assert.equal(lines[0], `My AR-15 build: ${money(totalOf(ar15, shortBuild))} at the best prices we found`);
  assert.equal(lines[1], SBR_MESSAGE);
  assert.equal(lines.filter((l: string) => l === SBR_MESSAGE).length, 1);
  assert.ok(!lines.includes(NFA_SHORT_NOTICE), 'the full message, not the short form');
  assert.equal(lines.at(-1), 'Always confirm the price at the retailer.');
  const usual = baseSelection(ar15);
  const usualText = BuyList.partsListText(ar15, toBuild(ar15, usual), ownedOf(usual), issuesFor(ar15, toBuild(ar15, usual)));
  assert.ok(!usualText.includes(NFA_SHORT_NOTICE));
  assert.ok(!/regulated|legal/i.test(usualText), usualText);
  // A builder with models names the model the parts make, as the Save form does.
  const g = baseSelection(glock);
  const gBuild = toBuild(glock, g);
  assert.ok(BuyList.partsListText(glock, gBuild, ownedOf(g), []).startsWith(`My ${glock.modelOf!(gBuild)!.name} build: ${money(totalOf(glock, gBuild))} at the best prices we found\n`));

  // Copying: true when the browser takes it, false when it refuses or has no clipboard (the page then shows the text).
  const taken: string[] = [];
  assert.equal(await BuyList.copyText('a\nb', { writeText: async (s: string) => { taken.push(s); } }), true);
  assert.deepEqual(taken, ['a\nb']);
  assert.equal(await BuyList.copyText('a', { writeText: async () => { throw new Error('denied'); } }), false);
  assert.equal(await BuyList.copyText('a', undefined), false);
  assert.equal(BuyList.PARTS_COPIED, 'Parts list copied');
  assert.equal(BuyList.COPY_BY_HAND_LABEL, 'Copy this list:');
  // Both were accepted as written by the owner on 2026-11-28, and say so.
  const listSrc = readFileSync('src/partsList.ts', 'utf8');
  assert.match(listSrc, /\/\*\* Owner-approved wording \(2026-11-28\)\. \*\/\r?\nexport const PARTS_COPIED = 'Parts list copied';/);
  assert.match(listSrc, /\/\*\* Owner-approved wording \(2026-11-28\)\.[^\n]*\*\/\r?\nexport const COPY_BY_HAND_LABEL = 'Copy this list:';/);
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.match(app, /onCopyParts=\{async \(text\) => \{ const ok = await copyText\(text\); if \(ok\) setToast\(PARTS_COPIED\); return ok; \}\}/);

  // The button sits with Copy Link, and is off when there is nothing to buy.
  const html = strip(summaryHtml(platform, sel));
  assert.ok(html.includes('<button class="btn">Copy Parts List</button><button class="btn">Copy Link</button>'), html);
  assert.ok(strip(summaryHtml(platform, { stock: sel.stock, '+stock': 'own' })).includes('<button class="btn" disabled="">Copy Parts List</button>'));
  // When the browser won't copy, the list shows in a field to copy by hand.
  const box = renderToStaticMarkup(createElement(Builder.PartsTextBox, { text: 'one\ntwo', onClose: noop }));
  assert.match(box, /<label for="parts-text">Copy this list:<\/label><textarea id="parts-text" readonly="" rows="2">one\ntwo<\/textarea><button type="button" class="btn">Close<\/button>/);

  // The wiring, pinned as text. The summary hands the build's own issues to the text, so the Legal lines can't be
  // dropped without a test failing; the box to copy by hand starts hidden and shows only when the copy is refused.
  const src = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.ok(src.includes('  const partsText = () => partsListText(platform, build, owned, issues, shareLink?.());'));
  assert.equal(src.match(/partsListText\(/g)?.length, 1);
  assert.ok(src.includes('  const [partsShown, setPartsShown] = useState(false);'));
  assert.ok(src.includes('  const copyParts = async () => setPartsShown(!(await onCopyParts?.(partsText())));'));
  assert.ok(src.includes('<button className="btn" onClick={() => void copyParts()} disabled={chosen.length === 0}>{COPY_PARTS_LABEL}</button>'));
  assert.ok(src.includes('{partsShown && chosen.length > 0 && <PartsTextBox text={partsText()} onClose={() => setPartsShown(false)} />}'));
  assert.equal(src.match(/<PartsTextBox /g)?.length, 1);
  assert.equal(src.match(/setPartsShown\(/g)?.length, 2, 'set by the copy answer and by Close, nowhere else');
  assert.ok(src.includes('<label htmlFor={PARTS_TEXT_ID}>{COPY_BY_HAND_LABEL}</label>'));
  const summaryTag = builderSummaryTag(src);
  assert.ok(summaryTag.includes(' issues={issues} '), summaryTag);
  assert.ok(summaryTag.includes(' onCopyParts={onCopyParts}'), summaryTag);
  assert.equal(src.match(/onCopyParts=\{/g)?.length, 1);
});

/** The builder page's one `<Summary ... />` element as written in its source, and nothing after it (the Picker follows it). */
function builderSummaryTag(src: string): string {
  const all = [...src.matchAll(/<Summary\r?\n(?:(?!\/>)[\s\S])*\/>/g)].map((m) => m[0]);
  assert.equal(all.length, 1, 'one Summary on the builder page');
  assert.doesNotMatch(all[0], /<Picker|<PartsList/);
  return all[0];
}

test("the copied parts list carries the build's own Legal notice messages, whole, right under the first line", () => {
  const { platform, build, owned } = whereToBuyFixture();
  const sbr: Issue = { severity: 'warn', slots: ['barrel', 'stock'], message: SBR_MESSAGE, legal: true };
  const grip: Issue = { severity: 'warn', slots: ['foregrip'], message: VERTICAL_GRIP_MESSAGE, legal: true };
  const fit: Issue = { severity: 'warn', slots: ['barrel', 'handguard'], message: 'A made-up fit warning about legal-length handguards.' };
  const text = (issues: Issue[]) => BuyList.partsListText(platform, build, owned, issues).split('\n');
  const first = 'My AR-15 build: $210.00 at the best prices we found';
  const rest = text([]).slice(1);
  assert.equal(rest[0], 'Trigger group: Acme Test trigger, $100.00 at Faxon Firearms');
  // What the summary's Legal notice shows for the same issues, in its order.
  const shown = (issues: Issue[]) => [...renderToStaticMarkup(createElement(LegalNotice, { issues })).matchAll(/<p>(.*?)<\/p>/g)].map((m) => m[1].replace(/&quot;/g, '"'));

  // A short barrel with a stock: the whole approved message, unchanged, on line 2, with no label or prefix.
  assert.deepEqual(text([sbr]), [first, SBR_TEXT, ...rest]);
  assert.deepEqual(shown([sbr]), [SBR_TEXT]);
  // A vertical foregrip on a short pistol: its own message.
  assert.deepEqual(text([grip]), [first, GRIP_TEXT, ...rest]);
  // Both: one per line, in the order the summary shows them, whichever comes first; fit warnings between them change nothing.
  assert.deepEqual(text([sbr, fit, grip]), [first, SBR_TEXT, GRIP_TEXT, ...rest]);
  assert.deepEqual(shown([sbr, fit, grip]), [SBR_TEXT, GRIP_TEXT]);
  assert.deepEqual(text([grip, sbr]), [first, GRIP_TEXT, SBR_TEXT, ...rest]);
  assert.deepEqual(shown([grip, sbr]), [GRIP_TEXT, SBR_TEXT]);
  // A message raised twice shows once, as in the summary.
  assert.deepEqual(text([sbr, grip, sbr]), [first, SBR_TEXT, GRIP_TEXT, ...rest]);
  assert.deepEqual(shown([sbr, grip, sbr]), [SBR_TEXT, GRIP_TEXT]);
  // A warning that isn't a legal point, with no legal issue: no legal line at all.
  assert.deepEqual(text([fit]), [first, ...rest]);
  assert.deepEqual(text([fit, { severity: 'error', slots: ['barrel'], message: 'A made-up conflict.' }, { severity: 'info', slots: ['barrel'], message: 'A made-up note.' }]), [first, ...rest]);
  assert.deepEqual(shown([fit]), []);
  // The short form is never what's copied.
  for (const issues of [[sbr], [grip], [sbr, grip], [fit]]) assert.ok(!text(issues).includes(NFA_SHORT_NOTICE));

  // Real builds, from the platforms' own rules: the copied lines are exactly the summary's Legal notice.
  const real = (p: Platform, s: Selection) => {
    const b = toBuild(p, s);
    const issues = issuesFor(p, b);
    const lines = BuyList.partsListText(p, b, ownedOf(s), issues).split('\n');
    const legalShown = shown(issues);
    assert.deepEqual(lines.slice(1, 1 + legalShown.length), legalShown);
    assert.equal(lines.filter((l: string) => l === SBR_TEXT || l === GRIP_TEXT).length, legalShown.length);
    return legalShown;
  };
  assert.deepEqual(real(ar15, { ...baseSelection(ar15), ...CLEAN_SHORT_AR15['ar-bbl-ba10'] }), [SBR_TEXT]);
  assert.deepEqual(real(ar9, { ...baseSelection(ar9), barrel: 'a9-bbl-faxon85', stock: 'a9-brace-sba3', foregrip: 'r-fg-mvg' }), [GRIP_TEXT]);
  assert.deepEqual(real(ar15, baseSelection(ar15)), []);
  // The approved messages themselves are untouched.
  assert.equal(SBR_MESSAGE, SBR_TEXT);
  assert.equal(VERTICAL_GRIP_MESSAGE, GRIP_TEXT);
});

test('starter build cards and the platform page note parts with no price; totals are unchanged', () => {
  // The MI handguard is tracked and priced at Primary Arms alone, a paused store, so no night gives it a price. These
  // are facts about the real catalog, spelled out here rather than taken from the code that builds it.
  const page = PAGE_VIEWS.find((v) => v.pageId === 'ar15')!;
  const realMi = page.parts.find((x) => x.id === 'ar-hg-mi9')!;
  assert.deepEqual(Object.keys(RAW_LINKS['ar-hg-mi9']), ['PA'], 'the MI handguard is tracked at Primary Arms only');
  assert.deepEqual(INLINE_OFFERS['ar-hg-mi9'].map(([retailer]) => retailer), ['PA'], 'and priced there only');
  assert.ok(PAUSED.has('PA'), 'Primary Arms is paused');
  assert.equal(bestOffer(realMi), undefined, 'the real MI handguard has no price');
  assert.deepEqual(realMi.offers, []);
  // The real starter builds needn't hold it (check-data wants every starter part priced), so this test puts it in the
  // budget build itself: the real AR-15 page, its real parts at tonight's prices, with the budget build's handguard
  // swapped for the real MI handguard and nothing else changed.
  const pageHandguard = page.presets.budget.filter((id) => part(ar15, id).slot === 'handguard');
  assert.equal(pageHandguard.length, 1, 'the budget build has one handguard');
  const real = { ...page, presets: { ...page.presets, budget: page.presets.budget.map((id) => (id === pageHandguard[0] ? 'ar-hg-mi9' : id)) } };
  assert.deepEqual(real.parts, page.parts);
  const budget = Object.values(presetSelection(real, 'budget'));
  // The AR-15 page with this test's own prices on the budget build, so the count below doesn't depend on tonight's:
  // the MI handguard with no price, as it has been since the pause, and every other part at one made-up estimate.
  const view = { ...real, parts: real.parts.map((x) => (!budget.includes(x.id) ? x : { ...x, offers: x.id === 'ar-hg-mi9' ? [] : [{ retailer: 'BRN', price: 50, inStock: true }] })) };
  const totalOfBudget = (v: typeof view) => budget.reduce((sum, id) => sum + (bestOffer(v.parts.find((x) => x.id === id)!)?.price ?? 0), 0);
  const usd = (n: number) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  // The budget build here has the MI handguard, which only Primary Arms priced.
  assert.ok(budget.includes('ar-hg-mi9'));
  assert.equal(budget.length, page.presets.budget.length);
  const card = (v: typeof view, note: string) => `${budget.length} parts, ${usd(totalOfBudget(v))} at the lowest prices we list${note ? ` · ${note}` : ''}</span>`;
  const lede = (v: typeof view, note: string) => `every part already fits, from ${usd(totalOfBudget(v))}${note ? ` (${note})` : ''}.`;
  assert.ok(platformPage(view).includes(card(view, '1 part has no price')), 'starter card');
  assert.ok(platformPage(view).includes(lede(view, '1 part has no price')), 'page lede');
  // With its price back, no note; with another part's price gone too, the note counts two.
  const withMi = { ...view, parts: view.parts.map((x) => (x.id === 'ar-hg-mi9' ? { ...x, offers: [{ retailer: 'BRN', price: 200, inStock: true }] } : x)) };
  assert.ok(platformPage(withMi).includes(card(withMi, '')) && platformPage(withMi).includes(lede(withMi, '')));
  const other = budget.find((id) => id !== 'ar-hg-mi9')!;
  const two = { ...view, parts: view.parts.map((x) => (x.id === other ? { ...x, offers: [] } : x)) };
  assert.ok(platformPage(two).includes(card(two, '2 parts have no price')), 'starter card, two');
  assert.ok(platformPage(two).includes(lede(two, '2 parts have no price')), 'page lede, two');
  // The total itself still adds up only the priced parts.
  assert.equal(Math.round(totalOfBudget(view) * 100), Math.round((totalOfBudget(withMi) - 200) * 100));
  assert.equal(totalOfBudget(view), (budget.length - 1) * 50);
  // The AR-15 page with the MI handguard in its budget build, as priced tonight: the same card and lede, with the note
  // for however many of that build's parts have no price tonight (one, the MI handguard, on a night when the stores
  // answered).
  const tonight = noPriceNote(unpricedCount(budget.map((id) => real.parts.find((x) => x.id === id))));
  assert.ok(platformPage(real).includes(card(real, tonight)), 'starter card, tonight');
  assert.ok(platformPage(real).includes(lede(real, tonight)), 'page lede, tonight');
  // And that page against words spelled out here, not taken from the code that writes them. No night gives the MI
  // handguard a price, so this budget build always has a part with no price, and the page has to say so.
  const realNoPrice = budget.filter((id) => bestOffer(real.parts.find((x) => x.id === id)!) === undefined);
  assert.ok(realNoPrice.includes('ar-hg-mi9'), 'the budget build holds it');
  assert.ok(realNoPrice.length >= 1);
  // One on a night when the stores answered, which is the check this test has always made on this page.
  const realNote = realNoPrice.length === 1 ? '1 part has no price' : `${realNoPrice.length} parts have no price`;
  assert.ok(platformPage(real).includes(card(real, realNote)), `starter card, the page: ${realNote}`);
  assert.ok(platformPage(real).includes(lede(real, realNote)), `page lede, the page: ${realNote}`);
  // Every real page shows the note exactly when a starter build has a part with no price.
  for (const v of PAGE_VIEWS)
    for (const tier of ['budget', 'value', 'premium'] as const) {
      const k = unpricedCount(Object.values(presetSelection(v, tier)).map((id) => v.parts.find((x) => x.id === id)));
      if (k) assert.ok(platformPage(v).includes(noPriceNote(k)), `${v.pageId}/${tier}`);
    }
});

/** What check-data's starter-price guard (scripts/starter-price-guard.mjs) reads that only src/data changes: never the
 * nightly price file, so nothing here fails because a nightly run dropped a live price. */
const CATALOG_PRICES = { retailers: Object.keys(RETAILERS), paused: PAUSED, inline: INLINE_OFFERS, listPrices: LIST_PRICES_JSON, allowed: LIVE_ONLY_STARTERS };
/** Every starter build of every builder and model, as check-data names them. */
const STARTER_BUILDS = PLATFORMS.flatMap((p) => [{ name: p.name, presets: p.presets }, ...(p.models ?? [])].flatMap((m) =>
  (['budget', 'value', 'premium'] as const).map((tier) => ({ name: `${p.id}/${m.name}/${tier}`, parts: m.presets[tier].map((id) => part(p, id)) }))));
/**
 * The starter builds on these pages against the rule check-data enforces. Every part with a price written in src/data
 * shows a price; every other part is on the live-only list; whatever has no price tonight is on that list; and each
 * card (and the lede, for the budget build) notes exactly that many. Throws on the first failure.
 */
const checkStarterPages = (views: typeof PAGE_VIEWS) => {
  for (const v of views) {
    const html = platformPage(v);
    for (const tier of ['budget', 'value', 'premium'] as const) {
      const parts = Object.values(presetSelection(v, tier)).map((id) => v.parts.find((x) => x.id === id)!);
      for (const x of parts)
        if (catalogPriced(x, CATALOG_PRICES)) assert.ok(bestOffer(x), `${v.pageId}/${tier}: ${x.id} has a price in src/data, so it shows one`);
        else assert.ok(LIVE_ONLY_STARTERS.includes(x.id), `${v.pageId}/${tier}: ${x.id} has no price in src/data and isn't on the live-only list`);
      const tonight = parts.filter((x) => !bestOffer(x));
      for (const x of tonight) assert.ok(LIVE_ONLY_STARTERS.includes(x.id), `${v.pageId}/${tier}: ${x.id} has no price tonight`);
      const total = parts.reduce((sum, x) => sum + (bestOffer(x)?.price ?? 0), 0);
      const note = noPriceNote(tonight.length);
      assert.ok(html.includes(`${parts.length} parts, ${money(total)} at the lowest prices we list${note ? ` · ${note}` : ''}</span>`), `${v.pageId}/${tier} card`);
      if (tier === 'budget') assert.ok(html.includes(`every part already fits, from ${money(total)}${note ? ` (${note})` : ''}.`), `${v.pageId} lede`);
    }
  }
};

test('every part of every starter build has a price in src/data or is on the live-only list; the AR-15 starters hold the priced picks the owner chose', () => {
  // Owner's choice (2026-12-10): the budget build's handguard is the slot's Budget Pick, the PSA rail, in place of the
  // MI 9.25" rail, and the Best Value build's optic is the Value Pick, the Vortex Strike Eagle, in place of the SLx
  // 1-6x. The MI rail and the SLx were priced at Primary Arms alone, a paused store, so neither had a price.
  assert.deepEqual(ar15.presets.budget, ['ar-lower-anderson', 'ar-lpk-cmmg', 'ar-trig-alg', 'ar-buf-vltor', 'ar-stock-b5', 'ar-grip-moe', 'ar-upper-anderson', 'ar-bbl-psa16', 'ar-gb-aero750', 'ar-gt-carbine', 'ar-hg-psa', 'ar-bcg-aero', 'ar-ch-aero', 'ar-mz-a2', 'ar-irons-mbus']);
  assert.deepEqual(ar15.presets.value, ['ar-lower-aero', 'ar-lpk-aero', 'ar-trig-alg', 'ar-buf-vltor', 'ar-stock-moesl', 'ar-grip-bcm', 'ar-upper-aero', 'ar-bbl-ba16', 'ar-gb-aero750', 'ar-gt-mid', 'ar-hg-mi', 'ar-bcg-aero', 'ar-ch-geissele', 'ar-mz-a2', 'ar-opt-vortex']);
  const psa = part(ar15, 'ar-hg-psa');
  const vortex = part(ar15, 'ar-opt-vortex');
  assert.equal(psa.pick?.tier, 'budget');
  assert.equal(vortex.pick?.tier, 'value');
  assert.equal(vortex.attrs.kind, part(ar15, 'ar-opt-slx16').attrs.kind, 'an LPVO, as the SLx was, so the card keeps its optic tag');
  // Each at an estimate written in src/data, at a store the price bot never reads, so no nightly run moves it.
  assert.ok(catalogPriced(psa, CATALOG_PRICES) && catalogPriced(vortex, CATALOG_PRICES));
  assert.ok(!LIVE_ONLY_STARTERS.includes(psa.id) && !LIVE_ONLY_STARTERS.includes(vortex.id));
  assert.deepEqual(Object.keys(RAW_LINKS['ar-hg-psa'] ?? {}).filter((r) => !PAUSED.has(r)), []);
  assert.deepEqual(Object.keys(RAW_LINKS['ar-opt-vortex'] ?? {}).filter((r) => !PAUSED.has(r)), []);
  const best = (x: Part) => { const o = bestOffer(x)!; return [o.retailer, o.price, o.inStock, isEstimate(o)]; };
  assert.deepEqual(best(psa), ['PSA', 49.99, true, true]);
  assert.deepEqual(best(vortex), ['OP', 309.99, true, true]);
  // Both builds still fit: no conflict, warning or note of any kind.
  for (const tier of ['budget', 'value'] as const) assert.deepEqual(issuesFor(ar15, toBuild(ar15, presetSelection(ar15, tier))), [], tier);
  // The guard check-data runs passes on every starter build of every builder and model, from src/data alone.
  assert.ok(STARTER_BUILDS.length >= 30);
  assert.deepEqual(starterPriceProblems(STARTER_BUILDS, CATALOG_PRICES).problems, []);
  assert.deepEqual(starterPriceProblems(STARTER_BUILDS, { ...CATALOG_PRICES, prices: PRICES_JSON, sources }).problems, []);
  // Every list entry is in a starter build and has no price in src/data (the guard fails a stale entry).
  for (const id of LIVE_ONLY_STARTERS) {
    const x = STARTER_BUILDS.flatMap((b) => b.parts).find((y) => y.id === id);
    assert.ok(x && !catalogPriced(x, CATALOG_PRICES), id);
  }
  // And the real pages: every starter card and lede notes exactly the listed parts with no price tonight.
  checkStarterPages(PAGE_VIEWS);
});

test('a nightly run that drops every live price of the live-only starter parts fails nothing; a part with no price in src/data off the list does', () => {
  // The price file with every live row of every listed part gone, under each part's main copy's id.
  const keys = new Set(LIVE_ONLY_STARTERS.map((id) => productKey(STARTER_BUILDS.flatMap((b) => b.parts).find((x) => x.id === id)!)));
  // Built from a fixture that always holds a live row for each of them (at a store it has a link at, shown and not
  // links only), on top of tonight's file, so the drop below is real whatever tonight's file holds.
  const linksOnly = (sources as unknown as { linksOnly: Record<string, unknown> }).linksOnly;
  const fixture: Record<string, unknown> = { ...(PRICES_JSON as unknown as { offers: Record<string, unknown> }).offers };
  for (const key of keys) {
    const store = Object.keys(RAW_LINKS[key] ?? {}).find((r) => knownRetailer(r) && !PAUSED.has(r) && !(r in linksOnly));
    assert.ok(store, `${key} has a link at a store the price bot reads`);
    fixture[key] = { [store]: { price: 10, inStock: true, checkedAt: '2026-12-10T00:00:00.000Z' } };
  }
  const full = starterPriceProblems(STARTER_BUILDS, { ...CATALOG_PRICES, prices: { ...PRICES_JSON, offers: fixture }, sources });
  assert.deepEqual(full, { problems: [], liveOnly: [...LIVE_ONLY_STARTERS].sort(), noLiveTonight: [] });
  const dropped = { ...PRICES_JSON, offers: Object.fromEntries(Object.entries(fixture).filter(([k]) => !keys.has(k))) };
  assert.equal(Object.keys(dropped.offers).length, Object.keys(fixture).length - keys.size);
  const guard = starterPriceProblems(STARTER_BUILDS, { ...CATALOG_PRICES, prices: dropped, sources });
  assert.deepEqual(guard.problems, []);
  assert.deepEqual(guard.liveOnly, []);
  assert.deepEqual(guard.noLiveTonight, [...LIVE_ONLY_STARTERS].sort());
  assert.deepEqual(starterPriceProblems(STARTER_BUILDS, { ...CATALOG_PRICES, prices: { offers: {} }, sources }).problems, []);
  // The pages as they would be built from it: each listed part with no offers at all (the site's own parts() keeps
  // none, since every one of them has its estimates at paused stores only).
  for (const id of LIVE_ONLY_STARTERS) {
    const x = STARTER_BUILDS.flatMap((b) => b.parts).find((y) => y.id === id)!;
    assert.ok((INLINE_OFFERS[id] ?? []).every(([r]) => PAUSED.has(r)) && !catalogPriced(x, CATALOG_PRICES), id);
  }
  const bare = PAGE_VIEWS.map((v) => ({ ...v, parts: v.parts.map((x) => (LIVE_ONLY_STARTERS.includes(x.id) ? { ...x, offers: [] } : x)) }));
  checkStarterPages(bare);
  // On that night the AR-15 budget card and lede say so: the B5 stock is on the list.
  const ar = platformPage(bare.find((v) => v.pageId === 'ar15')!);
  assert.match(ar, /every part already fits, from \$[\d,.]+ \(1 part has no price\)\./);
  // A starter part with neither an estimate nor a list price, off the list: the guard and the page check both fail.
  const held = STARTER_BUILDS.map((b) => (b.name === 'ar15/AR-15/budget' ? { ...b, parts: b.parts.map((x) => (x.slot === 'handguard' ? part(ar15, 'ar-hg-mi9') : x)) } : b));
  assert.deepEqual(starterPriceProblems(held, CATALOG_PRICES).problems, ["ar15/AR-15/budget: ar-hg-mi9 has no price written in src/data (an estimate, or a list or factory price, at a store the site shows) and isn't on the live-only list"]);
  const page = PAGE_VIEWS.find((v) => v.pageId === 'ar15')!;
  const mi = { ...page, presets: { ...page.presets, budget: page.presets.budget.map((id) => (part(ar15, id).slot === 'handguard' ? 'ar-hg-mi9' : id)) } };
  assert.throws(() => checkStarterPages([mi]), /ar15\/budget: ar-hg-mi9 has no price in src\/data and isn't on the live-only list/);
  // Even with a made-up live price for it, the page check still fails it: a live price never stands in for the list.
  const miLive = { ...mi, parts: mi.parts.map((x) => (x.id === 'ar-hg-mi9' ? { ...x, offers: [{ retailer: 'BRN', price: 99, inStock: true, checkedAt: '2026-12-10T00:00:00.000Z' }] } : x)) };
  assert.throws(() => checkStarterPages([miLive]), /ar-hg-mi9 has no price in src\/data/);
});

test('the starter-price guard agrees with the site on every real part', () => {
  // Part by part across the whole catalog. A price written in src/data always shows; and a part shows a price exactly
  // when it has one in src/data or a live row the site keeps (a known, unpaused store). Both sides read the same
  // committed price file, so a nightly run can't make them disagree; only a change to either rule can.
  const live = PRICES_JSON as unknown as { offers: Record<string, Record<string, unknown>> };
  let fromCatalog = 0;
  for (const p of PLATFORMS)
    for (const x of p.parts) {
      const catalog = catalogPriced(x, CATALOG_PRICES);
      const siteLive = Object.keys(live.offers[productKey(x)] ?? {}).some((r) => knownRetailer(r) && !PAUSED.has(r));
      if (catalog) { assert.ok(bestOffer(x), `${p.id}/${x.id}`); fromCatalog++; }
      assert.equal(catalog || siteLive, bestOffer(x) !== undefined, `${p.id}/${x.id}`);
    }
  assert.ok(fromCatalog > 0);
  // The two parts the AR-15 starters used to hold have no price, and the guard says so (on its own, so no list).
  const tail = " has no price written in src/data (an estimate, or a list or factory price, at a store the site shows) and isn't on the live-only list";
  assert.deepEqual(starterPriceProblems([{ name: 'ar15', parts: [part(ar15, 'ar-hg-mi9'), part(ar15, 'ar-opt-slx16')] }], { ...CATALOG_PRICES, allowed: [] }).problems, [`ar15: ar-hg-mi9${tail}`, `ar15: ar-opt-slx16${tail}`]);
});

test('the home page counts every part (once) and only retailers that show a real price, and notes a starter build with no-price parts', () => {
  const html = renderToStaticMarkup(createElement(HomePage, { onPick: () => {}, onStart: () => {}, onBrowse: () => {} })).replace(/<!-- -->/g, '');
  // A copy (sameAs) is its main copy's product under a second id, so it adds an id and no part.
  const all = PLATFORMS.flatMap((p) => p.parts);
  const copies = new Set(all.filter((x) => x.sameAs !== undefined).map((x) => x.id)).size;
  const parts = new Set(all.map((x) => x.id)).size - copies;
  assert.equal(parts, new Set(all.map(productKey)).size);
  // A retailer is compared when some part shows a price of its that the nightly job read (checkedAt) or that was
  // checked by hand on a date (a List Price or Factory Part with asOf). Estimates alone don't count. Worked out here
  // from the catalog, offer by offer, so it moves with the nightly prices as the page does.
  const priced = new Set<string>();
  for (const p of PLATFORMS)
    for (const x of p.parts)
      for (const o of x.offers) {
        const live = typeof o.checkedAt === 'string' && o.checkedAt !== '';
        const byHand = typeof o.asOf === 'string' && o.asOf !== '' && (o.basis === 'list' || o.basis === 'factory');
        if (live || byHand) priced.add(o.retailer);
      }
  const stores = priced.size;
  const listed = Object.keys(RETAILERS).length - PAUSED.size;
  assert.ok(stores >= 1, 'some retailer shows a real price');
  assert.ok(stores <= listed, 'never more than the retailers listed and not paused');
  for (const id of priced) assert.ok(id in RETAILERS && !PAUSED.has(id), id);
  assert.equal(pricedRetailerCount(all), stores);
  assert.equal(html.match(/ parts · (\d+) retailers compared/)?.[1], String(stores));
  // The rule on made-up parts: live and hand-checked prices count their store once, estimates and no offers count nothing.
  const made = (offers: Offer[]): Part => ({ ...all[0], offers });
  const o = (retailer: string, more: Partial<Offer> = {}): Offer => ({ retailer, price: 10, inStock: true, ...more });
  assert.equal(pricedRetailerCount([]), 0);
  assert.equal(pricedRetailerCount([made([])]), 0);
  assert.equal(pricedRetailerCount([made([o('A'), o('B', { basis: 'from' }), o('C', { basis: 'factory' })])]), 0, 'estimates only');
  assert.equal(pricedRetailerCount([made([o('A'), o('B', { checkedAt: '2026-01-02T03:04:05.000Z' })]), made([o('B', { checkedAt: '2026-01-03T03:04:05.000Z', inStock: false }), o('A')])]), 1);
  assert.equal(pricedRetailerCount([made([o('A', { basis: 'list', asOf: '2026-01-02' })]), made([o('B', { basis: 'factory', asOf: '2026-01-02' })]), made([o('C', { checkedAt: '2026-01-02T03:04:05.000Z', basis: 'from' })]), made([o('D')])]), 3);
  assert.equal(html.match(/(\d+) parts · /)?.[1], String(parts));
  assert.ok(html.includes(`${PLATFORMS.length} platforms · ${parts} parts · ${stores} retailers compared`), 'hero facts');
  for (const p of PLATFORMS) {
    const k = unpricedOf(p, toBuild(p, presetSelection(p, 'budget')));
    if (k) assert.ok(html.includes(noPriceNote(k)), p.id);
  }
  // And on a budget build that holds a part with no price, whatever the real starters hold: the real MI handguard,
  // priced at a paused store only, in place of the AR-15 budget build's handguard, and nothing else changed.
  assert.equal(bestOffer(part(ar15, 'ar-hg-mi9')), undefined);
  const presets = ar15.presets;
  const handguard = presets.budget.filter((id) => part(ar15, id).slot === 'handguard');
  assert.equal(handguard.length, 1);
  ar15.presets = { ...presets, budget: presets.budget.map((id) => (id === handguard[0] ? 'ar-hg-mi9' : id)) };
  try {
    const held = toBuild(ar15, presetSelection(ar15, 'budget'));
    assert.equal(held.handguard?.id, 'ar-hg-mi9');
    // The MI handguard is always one of its parts with no price; any other is a live-only starter part with no live
    // price that night, so the note counts them all, in words spelled out here.
    const unpriced = Object.values(held).filter((x): x is Part => !!x && !bestOffer(x)).map((x) => x.id);
    assert.ok(unpriced.includes('ar-hg-mi9'), 'the MI handguard has no price');
    for (const id of unpriced) if (id !== 'ar-hg-mi9') assert.ok(LIVE_ONLY_STARTERS.includes(id), id);
    const k = unpricedOf(ar15, held);
    assert.equal(k, unpriced.length);
    const note = k === 1 ? '1 part has no price' : `${k} parts have no price`;
    assert.equal(noPriceNote(k), note);
    const estimates = estimateNote(estimatedOf(ar15, held));
    const tile = `<span class="tile-name">${ar15.name}</span>`;
    const from = `Starter builds from <b>${money(totalOf(ar15, held))}</b>${estimates ? ` · ${estimates}` : ''} · ${note}</span>`;
    const home = renderToStaticMarkup(createElement(HomePage, { onPick: () => {}, onStart: () => {}, onBrowse: () => {} })).replace(/<!-- -->/g, '');
    const at = home.indexOf(tile);
    assert.ok(at >= 0, 'AR-15 tile');
    assert.equal(home.indexOf('<span class="tile-from">', at), home.indexOf(from, at) - '<span class="tile-from">'.length, 'the AR-15 tile notes the part with no price');
  } finally {
    ar15.presets = presets;
  }
});

/* ------------------------------------------------------------------ short barrels on the static pages */

const HANDGUARD_DESCRIPTION = 'Which handguard fits a 10.3", 11.5", 16", 18" or 20" AR-15 barrel? Every rail we list, charted by barrel length and gas system.';

test('the static pages list the whole catalog, short barrels included: tables, fit charts and counts', () => {
  const short = SHORT_AR15.map((id) => part(ar15, id));
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const view = PAGE_VIEWS.find((v) => v.pageId === 'ar15')!;
  assert.deepEqual(view.parts.map((x) => x.id), ar15.parts.map((x) => x.id));
  const page = platformPage(view);
  for (const x of short) assert.ok(page.includes(esc(x.name)), x.id);
  const all = ar15.parts;
  assert.ok(page.includes(`${all.length} parts from ${new Set(all.map((x) => x.brand)).size} brands`));
  assert.ok(page.includes(`${all.length} parts checked for fit`));
  const barrels = all.filter((x) => x.slot === 'barrel').length;
  assert.ok(page.includes(`${barrels} options`), 'barrel count');
  // The handguard chart has a column for every barrel length and gas system we list, the short ones included.
  const guide = GUIDES.find((g) => g.slug === 'ar-15-handguard-length-chart')!;
  assert.equal(guide.description, HANDGUARD_DESCRIPTION);
  const hg = guidePage(guide);
  assert.ok(hg.includes(`<meta name="description" content="${esc(HANDGUARD_DESCRIPTION)}" />`), 'description meta');
  const cols = ['7.5&quot; pistol', '9&quot; pistol', '10.3&quot; carbine', '11.5&quot; carbine', '16&quot; carbine', '16&quot; mid', '16&quot; pistol', '18&quot; rifle', '20&quot; rifle'];
  for (const col of cols) assert.ok(hg.includes(`<th scope="col">${col}</th>`), col);
  assert.equal(hg.match(/<th scope="col">[^<]+<\/th>/g)?.length, cols.length, 'column count');
  // Every AR-15 guide that charts barrels shows each short one: by name in a fit list, or as its column in a grid
  // (the handguard chart groups barrels by length and gas). The barrel FAQ and the handguard chart are among them.
  const chartsBarrels = (c: FitChart) => ('a' in c ? c.a === 'barrel' || c.b === 'barrel' : c.slot === 'barrel');
  const charting = GUIDES.filter((g) => g.platform === 'ar15' && g.charts.some(chartsBarrels));
  assert.deepEqual(['ar-15-barrel-compatibility', 'ar-15-handguard-length-chart'].filter((s) => !charting.some((g) => g.slug === s)), []);
  for (const g of charting) {
    const html = guidePage(g);
    for (const c of g.charts.filter(chartsBarrels))
      for (const x of short)
        if ('columns' in c && c.b === 'barrel' && c.columns) assert.ok(html.includes(`<th scope="col">${esc(c.columns(x))}</th>`), `${g.slug} ${c.heading}: ${x.id} column`);
        else assert.ok(html.includes(esc(x.name)), `${g.slug} ${c.heading}: ${x.id}`);
  }
});

/* ------------------------------------------------------------------ short-barrel rule, price index */

test('a barrel with no listed length raises no short-barrel issue; a short one raises the legal warning', () => {
  const stock = ar15.parts.find((x) => x.slot === 'stock' && !x.attrs.brace)!;
  const short = part(ar15, 'ar-bbl-ba10');
  const { length, ...rest } = short.attrs;
  assert.equal(length, 10.3);
  assert.equal(shortBarrelStockIssue({ ...short, attrs: rest }, stock), undefined);
  assert.equal(shortBarrelStockIssue({ ...short, attrs: { ...rest, length: '10.3' } }, stock), undefined);
  assert.deepEqual(shortBarrelStockIssue(short, stock), SBR_WARN);
  assert.equal(shortBarrelStockIssue(short, { ...stock, attrs: { ...stock.attrs, brace: true } }), undefined);
  assert.equal(shortBarrelStockIssue(part(ar15, 'ar-bbl-ba16'), stock), undefined);
});

/* ------------------------------------------------------------------ the Legal notice in the builder, cards and Compare */

/** Text as React writes it into HTML. */
const reactEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');
/** The title ids in a page's Legal notices, in order. */
const noticeTitleIds = (html: string) => [...html.matchAll(/<p class="legal-notice-title" id="([^"]+)">Legal notice<\/p>/g)].map((m) => m[1]);
/**
 * The exact Legal notice markup in `html` with this class, these messages and (for the summary's) this element id,
 * or '' when there's none. Its title's id is React's useId value, so it's read from the page, and the note must be
 * labelled by that same title.
 */
const LEGAL_NOTICE = (html: string, cls: string, messages: string[], id?: string) => {
  for (const t of noticeTitleIds(html)) {
    const notice = `<div class="${cls}" role="note" aria-labelledby="${t}"${id ? ` id="${id}" tabindex="-1"` : ''}><p class="legal-notice-title" id="${t}">Legal notice</p>${messages.map((m) => `<p>${reactEsc(m)}</p>`).join('')}</div>`;
    if (html.includes(notice)) return notice;
  }
  return '';
};

test('the builder summary shows a Legal notice for a short-barrel build, and it can still be shared', () => {
  const short = { ...baseSelection(ar15), ...CLEAN_SHORT_AR15['ar-bbl-ba10'] };
  const html = summaryHtml(ar15, short);
  // The summary's notice is the Dock badge's focus target: id summary-legal, tabindex -1, named by its title.
  assert.ok(LEGAL_NOTICE(html, 'legal-notice', [SBR_TEXT], 'summary-legal'), 'notice');
  assert.equal(html.split('class="legal-notice"').length - 1, 1, 'one notice');
  assert.equal(html.split('id="summary-legal"').length - 1, 1, 'one summary-legal id');
  assert.match(html, /<button class="btn wide-row" title="Post this build to the Community page">Share to Community<\/button>/);
  // The notice sits under the status line and above Save / Share.
  assert.ok(html.indexOf('class="status warn"') < html.indexOf('class="legal-notice"') && html.indexOf('class="legal-notice"') < html.indexOf('class="total-actions"'));
  // In the Compatibility list it's tagged Legal, not Check.
  assert.ok(html.includes(`<li class="issue warn legal"><span class="issue-tag">Legal</span><span>${reactEsc(SBR_TEXT)}</span></li>`), 'compatibility row');
  const long = summaryHtml(ar15, baseSelection(ar15));
  assert.doesNotMatch(long, /legal-notice|Legal notice|issue warn legal/);
  assert.match(long, /<button class="btn wide-row" title="Post this build to the Community page">Share to Community<\/button>/);
});

const SHARE_UNFINISHED = 'Finish the build and fix any conflicts to share it';
const SHARE_UNLISTED = 'Choose a listed part for every slot to share it';

test('a build that cannot be shared says why in a line under the button, not only in a tooltip', () => {
  const reason = (text: string) => `<button class="btn wide-row" disabled="" title="${text}" aria-describedby="share-reason">Share to Community</button><p class="form-note share-reason" id="share-reason">${text}</p>`;
  // An unfinished build.
  const unfinished = summaryHtml(ar15, { barrel: baseSelection(ar15).barrel });
  assert.ok(unfinished.includes(reason(SHARE_UNFINISHED)), unfinished.slice(unfinished.indexOf('class="total-actions"'), unfinished.indexOf('class="total-actions"') + 600));
  // A finished build with a part of the builder's own that isn't in our list.
  const base = baseSelection(ar15);
  const slot = ar15.slots.find((s) => s.required && base[s.id])!.id;
  const own: Selection = { ...base, ['+' + slot]: 'other' };
  delete own[slot];
  const unlisted = summaryHtml(ar15, own);
  assert.ok(unlisted.includes(reason(SHARE_UNLISTED)), 'a part not in our list');
  // A build that can be shared has no such line, and its button is as it was.
  const ready = summaryHtml(ar15, base);
  assert.doesNotMatch(ready, /share-reason/);
  assert.match(ready, /<button class="btn wide-row" title="Post this build to the Community page">Share to Community<\/button>/);
  // The line takes the full width under the button.
  assert.match(readFileSync('src/styles.css', 'utf8'), /\.share-reason \{[^}]*flex-basis: 100%;/);
});

test('the parts list and the mobile dock flag legal issues', () => {
  const noop = () => {};
  const rows = (sel: Selection) => {
    const build = toBuild(ar15, sel);
    const { issues, states } = statesFor(ar15, build);
    return renderToStaticMarkup(createElement(PartsList, { platform: ar15, build, issues, states, hover: null, onHover: noop, onOpen: noop, onRemove: noop, mounts: {}, onMount: noop, owned: ownedOf(sel), onToggleOwn: noop }));
  };
  // The barrel and the stock rows each carry it once.
  const short = rows({ ...baseSelection(ar15), ...CLEAN_SHORT_AR15['ar-bbl-ba10'] });
  assert.equal(short.split(`<span class="row-issue warn legal">${reactEsc(SBR_TEXT)}</span>`).length - 1, 2);
  // Their fit tag reads Legal, not Check; no other row is tagged Legal.
  assert.equal(short.split('<span class="fit-tag warn legal">Legal</span>').length - 1, 2);
  assert.equal(short.split('>Legal</span>').length - 1, 2);
  assert.doesNotMatch(rows(baseSelection(ar15)), /legal/);
  const dock = (legal: boolean) => renderToStaticMarkup(createElement(Dock, { total: 100, status: { cls: 'warn', text: 'x' }, toBuy: false, noPrice: '', legal }));
  assert.ok(dock(true).includes('<button class="dock-legal" aria-label="Legal notice: see the summary" aria-controls="summary-legal">Legal</button>'), 'dock badge');
  assert.doesNotMatch(dock(false), /dock-legal/);
});

test('the dock\'s Legal badge scrolls to the summary\'s Legal notice and focuses it', () => {
  const calls: string[] = [];
  const el = { scrollIntoView: (o: unknown) => calls.push(`scroll ${JSON.stringify(o)}`), focus: (o: unknown) => calls.push(`focus ${JSON.stringify(o)}`) };
  const asked: string[] = [];
  toLegalNotice({ getElementById: (id: string) => (asked.push(id), el as unknown as HTMLElement) });
  assert.deepEqual(asked, ['summary-legal']);
  assert.deepEqual(calls, ['scroll {"behavior":"smooth","block":"center"}', 'focus {"preventScroll":true}']);
  // No notice on the page (it went away): nothing happens, nothing throws.
  toLegalNotice({ getElementById: () => null });
  // The id it looks for is the one the summary's notice carries.
  const html = summaryHtml(ar15, { ...baseSelection(ar15), ...CLEAN_SHORT_AR15['ar-bbl-ba10'] });
  assert.match(html, /<div class="legal-notice" role="note" aria-labelledby="[^"]+" id="summary-legal" tabindex="-1">/);
});

test('the picker tags a candidate Legal when its only checks are legal points', () => {
  const noop = () => {};
  const cand = (p: Platform, sel: Selection, id: string) => {
    const candidate = part(p, id);
    const issues = candidateIssues(p, toBuild(p, sel), candidate);
    return { issues, html: renderToStaticMarkup(createElement(Candidate, { part: candidate, issues, sev: worst(issues) ?? 'ok', selected: false, owned: false, onChoose: noop, onBuyClick: noop })) };
  };
  // A short AR-15 barrel against a build with a stock: Legal tag and the approved message as a legal line.
  const shortSel = { ...baseSelection(ar15), ...CLEAN_SHORT_AR15['ar-bbl-ba10'] };
  assert.ok(shortSel.stock);
  const short = cand(ar15, shortSel, 'ar-bbl-ba10');
  assert.deepEqual(short.issues.filter((i) => i.severity !== 'info'), [SBR_WARN]);
  assert.ok(short.html.includes('<span class="fit-tag warn legal">Legal</span>'), 'legal tag');
  assert.ok(short.html.includes(`<p class="row-issue warn legal">${reactEsc(SBR_TEXT)}</p>`), 'legal line');
  assert.doesNotMatch(short.html, /fit-tag warn">Check/);
  // A 16" barrel on the same build: neither.
  const long = cand(ar15, baseSelection(ar15), 'ar-bbl-ba16');
  assert.doesNotMatch(long.html, /legal|Legal/);
  // An AR-9 vertical foregrip on a short braced build: Legal tag and the vertical-grip message.
  const braced = { ...baseSelection(ar9), barrel: 'a9-bbl-faxon85', stock: 'a9-brace-sba3' };
  const grip = cand(ar9, braced, 'r-fg-mvg');
  assert.deepEqual(grip.issues.filter((i) => i.severity !== 'info'), [GRIP_WARN]);
  assert.ok(grip.html.includes('<span class="fit-tag warn legal">Legal</span>'), 'grip legal tag');
  assert.ok(grip.html.includes(`<p class="row-issue warn legal">${reactEsc(GRIP_TEXT)}</p>`), 'grip legal line');
});

test('a part is tagged Legal only when every check it has (notes aside) is a legal point', () => {
  const legal: Issue = { severity: 'warn', slots: ['barrel'], message: 'L', legal: true };
  const check: Issue = { severity: 'warn', slots: ['barrel'], message: 'C' };
  const note: Issue = { severity: 'info', slots: ['barrel'], message: 'N' };
  const conflict: Issue = { severity: 'error', slots: ['barrel'], message: 'E' };
  assert.equal(legalOnly([legal]), true);
  assert.equal(legalOnly([legal, note]), true);
  assert.equal(legalOnly([legal, check]), false);
  assert.equal(legalOnly([legal, conflict]), false);
  assert.equal(legalOnly([note]), false);
  assert.equal(legalOnly([]), false);
  // A legal point next to an ordinary check reads Check in the picker, with the legal line still marked legal.
  const html = renderToStaticMarkup(createElement(Candidate, { part: part(ar15, 'ar-bbl-ba10'), issues: [legal, check], sev: 'warn', selected: false, owned: false, onChoose: () => {}, onBuyClick: () => {} }));
  assert.ok(html.includes('<span class="fit-tag warn">Check</span>'));
  assert.ok(html.includes('<p class="row-issue warn legal">L</p>') && html.includes('<p class="row-issue warn">C</p>'));
});

test('build cards show the Legal notice for short-barrel builds and the AR-9 vertical grip', () => {
  const card = (platformId: string, sel: Selection) => renderToStaticMarkup(createElement(BuildCard, { platformId, selection: sel, title: 'T', meta: 'M', actions: null }));
  const short = card('ar15', { ...baseSelection(ar15), ...CLEAN_SHORT_AR15['ar-bbl-ba75'] });
  assert.ok(LEGAL_NOTICE(short, 'legal-notice compact', [SBR_TEXT]), 'short AR-15 card');
  assert.ok(short.indexOf('legal-notice') < short.indexOf('build-card-foot'), 'above the price and status');
  assert.doesNotMatch(card('ar15', baseSelection(ar15)), /legal-notice/);
  const grip = card('ar9', { ...baseSelection(ar9), barrel: 'a9-bbl-faxon85', stock: 'a9-brace-sba3', foregrip: 'r-fg-mvg' });
  assert.ok(LEGAL_NOTICE(grip, 'legal-notice compact', [GRIP_TEXT]), 'AR-9 vertical grip card');
});

test('Compare shows the Legal notice under the side that needs it', () => {
  const page = (a: Selection, b: Selection) => renderToStaticMarkup(createElement(ComparePage, {
    items: [{ kind: 'Saved', name: 'A', platform: 'ar15', selection: a }, { kind: 'Saved', name: 'B', platform: 'ar15', selection: b }],
    onSet: () => {}, saved: [], current: null, lastPlatform: 'ar15', onOpen: () => {},
  }));
  const html = page({ ...baseSelection(ar15), ...CLEAN_SHORT_AR15['ar-bbl-ba115'] }, baseSelection(ar15));
  const notice = LEGAL_NOTICE(html, 'legal-notice compact', [SBR_TEXT]);
  assert.ok(notice);
  assert.equal(html.split(notice).length - 1, 1);
  assert.equal(noticeTitleIds(html).length, 1);
  // It's on side A, after its header and before side B's.
  assert.ok(html.indexOf('<h2>A</h2>') < html.indexOf(notice) && html.indexOf(notice) < html.indexOf('<h2>B</h2>'));
  assert.ok(html.includes(`<li class="row-issue warn legal">${reactEsc(SBR_TEXT)}</li>`), 'fit notes');
  assert.doesNotMatch(page(baseSelection(ar15), baseSelection(ar15)), /legal/);
  // Both sides short: two notices, each labelled by its own title, and no id used twice on the page.
  const both = page({ ...baseSelection(ar15), ...CLEAN_SHORT_AR15['ar-bbl-ba115'] }, { ...baseSelection(ar15), ...CLEAN_SHORT_AR15['ar-bbl-ba10'] });
  const titles = noticeTitleIds(both);
  assert.equal(titles.length, 2);
  assert.notEqual(titles[0], titles[1]);
  for (const t of titles) assert.ok(both.includes(`role="note" aria-labelledby="${t}">`), t);
  const ids = [...both.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'unique ids');
});

test('the price index leaves out parts with no price', () => {
  const index = priceIndex(PLATFORMS);
  assert.equal(index.platforms.ar15.parts['ar-hg-mi9'], undefined);
  const vg6 = part(ar15, 'ar-mz-vg6');
  assert.deepEqual(index.platforms.ar15.parts['ar-mz-vg6'], [`${vg6.brand} ${vg6.name}`, bestOffer(vg6)!.price]);
  for (const p of PLATFORMS) {
    assert.equal(index.platforms[p.id].name, p.name);
    assert.deepEqual(Object.keys(index.platforms[p.id].parts).sort(), [...new Set(p.parts.filter((x) => bestOffer(x)).map((x) => x.id))].sort(), p.id);
    for (const [, price] of Object.values(index.platforms[p.id].parts)) assert.ok(price > 0, p.id);
  }
  const tiny = { ...ar15, id: 'tiny', parts: [vg6, { ...vg6, id: 'no-price', offers: [] }] };
  assert.deepEqual(Object.keys(priceIndex([tiny]).platforms.tiny.parts), ['ar-mz-vg6']);
});

/* ------------------------------------------------------------------ compliance round 1: notices and wording */

/** The owner-approved short notice (2026-10-26), byte for byte. */
const SHORT_NOTICE_TEXT = 'May be regulated under the NFA. Not legal advice: check federal, state and local law.';
const htmlEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** The static pages' Legal notice, with the builder's own label, carrying these messages. */
const PAGE_LEGAL_NOTICE = (messages: string[]) =>
  `<div class="legal-notice" role="note" aria-labelledby="page-legal-title"><p class="legal-notice-title" id="page-legal-title">Legal notice</p>${messages.map((m) => `<p>${htmlEsc(m)}</p>`).join('')}</div>`;
const hasPageNotice = (html: string) => /class="legal-notice"|Legal notice/.test(html);

test('the short NFA notice is the approved wording, marked as owner-approved', () => {
  assert.equal(NFA_SHORT_NOTICE, SHORT_NOTICE_TEXT);
  assert.match(readFileSync('src/data/helpers.ts', 'utf8'), /\/\*\* Owner-approved wording \(2026-10-26\)\. \*\/\r?\nexport const NFA_SHORT_NOTICE = /);
});

test("the Worker's own copy of the short NFA notice is the site's, character for character", () => {
  // The share service can't import the site's file, so worker/src/share.js keeps a copy for AR share pages and alert
  // emails. Read as text here, so the two can't drift apart: change both, and both pinned copies, in one go.
  const worker = readFileSync('worker/src/share.js', 'utf8');
  const declared = [...worker.matchAll(/^export const NFA_SHORT_NOTICE = (.*);\r?$/gm)].map((m) => m[1]);
  assert.equal(declared.length, 1, 'NFA_SHORT_NOTICE is declared once in worker/src/share.js, on one line');
  // The whole right-hand side is one plain single-quoted string: nothing joined on, no escapes, no template.
  const literal = declared[0].match(/^'([^'\\]*)'$/);
  assert.ok(literal, `a plain single-quoted string: ${declared[0]}`);
  assert.equal(literal[1], NFA_SHORT_NOTICE);
  assert.equal(literal[1], SHORT_NOTICE_TEXT);
  // No other name in the Worker's source carries the wording, in capitals or not: every use goes through that one constant.
  for (const file of readdirSync('worker/src').filter((f) => f.endsWith('.js'))) {
    const text = readFileSync(`worker/src/${file}`, 'utf8');
    assert.equal(text.toLowerCase().split('may be regulated').length - 1, file === 'share.js' ? 1 : 0, `worker/src/${file}`);
  }
});

test("the Worker says \"a\" or \"an\" before a platform or model name exactly as the site does (owner-approved D10, 2026-11-27)", () => {
  // worker/src/share.js can't import src/text.ts, so it keeps its own nameWithArticle. Both run here on every name the
  // Worker can show: the price index's platform names (the site's own), its fallback names, the model names and the ids,
  // plus made-up names so the two copies are compared beyond today's names.
  // The Worker's fallback names are deliberately not pinned to the site's platform names: a site-only PR that renames or
  // adds a platform must not force a Worker change (site and Worker PRs stay separate). Only the articles are compared.
  const names = new Set([
    ...PLATFORMS.flatMap((p) => [p.name, p.id, ...(p.models ?? []).flatMap((m) => [m.name, m.id])]),
    ...Object.keys(WORKER_PLATFORM_NAMES), ...Object.values(WORKER_PLATFORM_NAMES),
    'Ed Brown', 'Uzi', 'HK VP9', 'FN 509', 'X-Five', '1911', 'ar15', 'SIG', 'Unity', '8 Series',
  ]);
  for (const name of names) {
    for (const start of [false, true]) assert.equal(workerNameWithArticle(name, start), nameWithArticle(name, start), `${name} ${start}`);
  }
  // The approved readings, through the Worker's copy.
  for (const [name, said] of [['AR-15', 'An AR-15'], ['AR-9', 'An AR-9'], ['AR-10', 'An AR-10'], ['S&W M&P 2.0', 'An S&W M&P 2.0'], ['Glock 43X / 48', 'A Glock 43X / 48'], ['Sig P365', 'A Sig P365'], ['Springfield Hellcat', 'A Springfield Hellcat']])
    assert.equal(workerNameWithArticle(name, true), said);
});

const M6_DESCRIPTION = 'Barrel length and a stock or brace can change how an AR-9 is regulated. See which barrels, stocks and braces we list, and check your federal, state and local laws.';
const M6_LEDE = 'Many AR-9s use short barrels, and the stock or brace you pick can change how the build may be regulated. This is a general summary, not legal advice; check federal, state and local law before you build.';
const M6_ANSWERS = [
  'A barrel <b>16" or longer</b> with a stock is generally treated as a rifle under federal law.',
  'A barrel <b>under 16" with a stock</b> may be regulated as a short-barreled rifle (SBR) under the National Firearms Act, which can require ATF approval before assembly (you file ATF Form 1). Some states ban them.',
  'A barrel under 16" with <b>no stock</b> is generally built as a pistol. Pistol brace rules have changed several times, so check current federal law before using one.',
  'Some states ban SBRs or braces, or restrict pistol builds further. Check your state and local laws.',
];
const FFL_FOOTER = 'Parts marked FFL are serialized and treated as the firearm under federal law, so they ship to a licensed dealer. Laws vary by state.';

test('guide, FAQ and footer text state no flat legal conclusions', () => {
  const FLAT = [/is a short-barreled rifle\b/, /decides? what the gun is/, /is built as a pistol/, /with a stock<\/b> is a rifle/, /with a stock is a rifle/, /legally the firearm/i, /are the serialized firearm/];
  for (const f of ['src/guides/content.ts', 'src/guides/render.ts', 'src/App.tsx', 'src/types.ts']) {
    const text = readFileSync(f, 'utf8');
    for (const re of FLAT) assert.doesNotMatch(text, re, `${f}: ${re}`);
  }
  const pages = [indexPage(), ...GUIDES.map((g) => guidePage(g)), ...PAGE_VIEWS.map((v) => platformPage(v))];
  for (const html of pages) for (const re of FLAT) assert.doesNotMatch(html, re);
  // The approved replacement wording.
  const g = GUIDES.find((x) => x.slug === 'ar-9-pistol-vs-sbr')!;
  assert.equal(g.description, M6_DESCRIPTION);
  assert.equal(g.lede, M6_LEDE);
  assert.deepEqual(g.answers, M6_ANSWERS);
  assert.ok(readFileSync('src/App.tsx', 'utf8').includes(`<p>${FFL_FOOTER}</p>`), 'app footer');
  assert.ok(pages[0].includes(htmlEsc('FFL marks the part that is serialized and treated as the firearm under federal law (a pistol frame or fire control unit, or an AR lower receiver), so it ships to a licensed dealer near you, who handles the transfer and background check.')), 'FAQ answer');
  assert.ok(pages[0].includes('Parts that are serialized and treated as the firearm under federal law ship to a licensed dealer, and laws vary by state.'), 'static footer');
});

test('the build kept for the tab with the retired spring id reloads with the current spring', () => {
  const kept = JSON.stringify({ platform: 'glock43x', selections: { glock43x: { slide: 'gs-slide-43x', rsa: OLD_SLIM_SPRING, '+rsa': 'own' }, ar15: { barrel: 'ar-bbl-ba16' } } });
  const local = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!;
  Object.defineProperty(globalThis, 'localStorage', { value: { removeItem: () => {} }, configurable: true });
  Object.defineProperty(globalThis, 'sessionStorage', { value: { getItem: (k: string) => (k === 'firearm-designer:v2' ? kept : null) }, configurable: true });
  try {
    assert.deepEqual(loadPersisted(), { platform: 'glock43x', selections: { glock43x: { slide: 'gs-slide-43x', rsa: SLIM_SPRING, '+rsa': 'own' }, ar15: { barrel: 'ar-bbl-ba16' } } });
  } finally {
    delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
    Object.defineProperty(globalThis, 'localStorage', local);
  }
});

/* ------------------------------------------------------------------ the build in progress across a reload, and a link opened over it */

const AR_DRAFT: Selection = { barrel: 'ar-bbl-ba16', '+barrel': 'own' };
const COMMUNITY_OPEN = { id: 'abc123def0', platform: 'ar15', name: 'Range Day', note: '', parts: [], createdAt: '', votes: 0, clicks: 0 };
const NOTHING_OPEN = { openSavedId: null, community: null };

test('after a reload the builder still knows which saved build and which community build is open', () => {
  const draft: Draft = { platform: 'ar15', selections: { ar15: AR_DRAFT }, openSavedId: 'saved-1', community: COMMUNITY_OPEN };
  // What the tab keeps: the platform and selections as before, plus the open saved build's id and the community build's id, name and platform.
  const entry = draftEntry(draft);
  assert.deepEqual(entry, { platform: 'ar15', selections: { ar15: AR_DRAFT }, openSavedId: 'saved-1', community: { id: 'abc123def0', name: 'Range Day', platform: 'ar15' } });
  assert.deepEqual(draftEntry({ ...draft, openSavedId: null, community: null }), { platform: 'ar15', selections: { ar15: AR_DRAFT }, openSavedId: null, community: null });
  const stored = JSON.parse(JSON.stringify(entry));
  assert.deepEqual(keptOpen(stored), { openSavedId: 'saved-1', community: COMMUNITY_OPEN });
  // An entry from before this (no such fields), or one that isn't what the app stores, opens nothing.
  for (const junk of [null, undefined, 7, 'x', [], {}, { platform: 'ar15', selections: {} }, { openSavedId: 7, community: 'abc123def0' }, { openSavedId: '', community: {} },
    { community: { id: '../../x', name: 'N', platform: 'ar15' } }, { community: { id: 'ABC123DEF0', name: 'N', platform: 'ar15' } }, { community: { id: 'abc123def0', name: 7, platform: 'ar15' } },
    { community: { id: 'abc123def0', name: 'N', platform: 'unicorn' } }, { openSavedId: 'x'.repeat(101) }])
    assert.deepEqual(keptOpen(junk), NOTHING_OPEN, JSON.stringify(junk));
  // A community build shared before the Glocks became one builder carries its old platform id.
  assert.equal(keptOpen({ community: { id: 'abc123def0', name: 'N', platform: 'glock19' } }).community?.platform, 'glock9');

  // The app reads them from the same entry as the draft, and the draft itself reads as it always did.
  const local = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!;
  Object.defineProperty(globalThis, 'localStorage', { value: { removeItem: () => {} }, configurable: true });
  Object.defineProperty(globalThis, 'sessionStorage', { value: { getItem: (k: string) => (k === 'firearm-designer:v2' ? JSON.stringify(entry) : null) }, configurable: true });
  try {
    assert.deepEqual(loadKeptOpen(), { openSavedId: 'saved-1', community: COMMUNITY_OPEN });
    assert.deepEqual(loadPersisted(), { platform: 'ar15', selections: { ar15: AR_DRAFT } });
    Object.defineProperty(globalThis, 'sessionStorage', { value: { getItem: () => '{not json' }, configurable: true });
    assert.deepEqual(loadKeptOpen(), NOTHING_OPEN);
  } finally {
    delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
    Object.defineProperty(globalThis, 'localStorage', local);
  }
  assert.deepEqual(loadKeptOpen(), NOTHING_OPEN, 'no storage at all');

  // On load the saved build must still be in My Builds, for this platform; the community build must be for it too.
  const kept = { platform: 'ar15', selections: { ar15: AR_DRAFT } };
  const open = { openSavedId: 'saved-1', community: COMMUNITY_OPEN };
  const mine = [{ id: 'saved-1', platform: 'ar15' }];
  assert.deepEqual(openDraft(kept, open, null, false, mine), { draft, undo: null, said: '' });
  assert.equal(openDraft(kept, open, null, false, []).draft.openSavedId, null, 'deleted in another tab');
  assert.equal(openDraft(kept, open, null, false, [{ id: 'saved-2', platform: 'ar15' }]).draft.openSavedId, null);
  assert.equal(openDraft(kept, open, null, false, [{ id: 'saved-1', platform: 'ar9' }]).draft.openSavedId, null, 'a build for another platform');
  assert.equal(openDraft({ ...kept, platform: 'ar9' }, open, null, false, mine).draft.community, null, 'a community build for another platform');
  assert.deepEqual(openDraft(kept, NOTHING_OPEN, null, false, mine).draft, { ...draft, openSavedId: null, community: null });
  // No draft at all: the first platform's builder, nothing chosen, nothing open. A platform the site no longer has falls back the same way.
  assert.deepEqual(openDraft(null, NOTHING_OPEN, null, false, []), { draft: { platform: PLATFORMS[0].id, selections: {}, openSavedId: null, community: null }, undo: null, said: '' });
  assert.equal(openDraft({ platform: 'unicorn', selections: {} }, open, null, false, mine).draft.platform, PLATFORMS[0].id);

  // The app: the open builds start from what was kept, the entry is stored again when either changes, and Save updates the open build.
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(app.includes(`  const opening = useMemo(() => openDraft(persisted, loadKeptOpen(), shared, linkNamesNoParts(), saved), []);\n`));
  assert.ok(app.includes(`useState(opening.draft.platform);`));
  assert.ok(app.includes(`useState<Record<string, Selection>>(opening.draft.selections);`));
  assert.ok(app.includes(`  const [openSavedId, setOpenSavedId] = useState<string | null>(opening.draft.openSavedId);\n`));
  assert.ok(app.includes(`  const [communityOpen, setCommunityOpen] = useState<CommunityBuild | null>(opening.draft.community);\n`));
  assert.ok(app.includes(`    try { sessionStorage.setItem(STORE_KEY, JSON.stringify(draftEntry(draft))); } catch { /* not persisted */ }\n  }, [platformId, selections, openSavedId, communityOpen]);`));
  assert.ok(app.includes(`  const draft: Draft = { platform: platformId, selections, openSavedId, community: communityOpen };\n`));
  assert.ok(app.includes(`    if (!asNew && openSavedId && saved.some((s) => s.id === openSavedId)) {\n      setSaved((list) => list.map((s) => (s.id === openSavedId ? { ...s, name, selection: { ...sel }`), 'Save Changes updates the open build');
  assert.ok(app.includes(`onCopyLink={() => copyLink(platformId, selOf(platformId), communityOpen?.platform === platformId ? communityOpen.id : undefined)}`));
  assert.ok(app.includes(`onBuyClick={() => { if (communityOpen) void recordBuyClick(communityOpen.id); }}`));
});

const LINK_FACTORY_AR15 = 'Opened the AR-15 factory build. Your earlier build is one tap away.';

test('a builder button link keeps the build in progress; a link with parts replaces it and Undo puts it back', () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'location');
  const at = (search: string) => Object.defineProperty(globalThis, 'location', { value: { search, origin: 'https://example.test', pathname: '/' }, configurable: true });
  try {
    // Which links name no parts: the platform alone, with or without stray dots. Anything after it is a part or a mark.
    for (const [search, bare] of [['?b=ar15~', true], ['?b=ar15', true], ['?b=glock26~', true], ['?b=ar15~.', true], ['?b=ar15~ar-bbl-ba16', false], ['?b=ar15~made-up-part', false], ['?b=ar15~own-barrel', false], ['', false], ['?x=1', false]] as [string, boolean][]) {
      at(search);
      assert.equal(linkNamesNoParts(), bare, search);
    }
  } finally {
    if (had) Object.defineProperty(globalThis, 'location', had);
    else delete (globalThis as { location?: unknown }).location;
  }
  assert.equal(linkNamesNoParts(), false, 'no page');

  const base = baseSelection(ar15);
  const kept = { platform: 'ar15', selections: { ar15: AR_DRAFT, glock9: { slide: 'g19-slide-g5' } } };
  const open = { openSavedId: 'saved-1', community: null };
  const mine = [{ id: 'saved-1', platform: 'ar15' }];
  const before: Draft = { platform: 'ar15', selections: kept.selections, openSavedId: 'saved-1', community: null };

  // "Open the AR-15 Builder" over an AR-15 build in progress: the build stays, with the saved build it came from. Nothing to undo, nothing said.
  assert.deepEqual(openDraft(kept, open, { platform: 'ar15', selection: base }, true, mine), { draft: before, undo: null, said: '' });
  // The same button for another platform's builder shows that platform's build in progress; the saved build belongs to the AR-15 one.
  assert.deepEqual(openDraft(kept, open, { platform: 'glock9', selection: baseSelection(glock) }, true, mine), { draft: { ...before, platform: 'glock9', openSavedId: null }, undo: null, said: '' });
  // The same for an open community build: kept by its own platform's button, left behind by another platform's.
  const openShared = { openSavedId: null, community: COMMUNITY_OPEN };
  assert.equal(openDraft(kept, openShared, { platform: 'ar15', selection: base }, true, mine).draft.community, COMMUNITY_OPEN);
  assert.deepEqual(openDraft(kept, openShared, { platform: 'glock9', selection: baseSelection(glock) }, true, mine), { draft: { ...before, platform: 'glock9', openSavedId: null, community: null }, undo: null, said: '' });
  // No build in progress there (never opened, or cleared): the factory build the link names.
  for (const selections of [{}, { ar15: {} }, { glock9: { slide: 'g19-slide-g5' } }] as Record<string, Selection>[]) {
    const got = openDraft({ platform: 'glock9', selections }, NOTHING_OPEN, { platform: 'ar15', selection: base }, true, []);
    assert.deepEqual(got, { draft: { platform: 'ar15', selections: { ...selections, ar15: base }, openSavedId: null, community: null }, undo: null, said: '' });
  }
  assert.deepEqual(openDraft(null, NOTHING_OPEN, { platform: 'ar15', selection: base }, true, []).draft.selections, { ar15: base });

  // A starter-build link (it names parts) replaces the build in progress, says so, and Undo puts everything back.
  const budget = presetSelection(ar15, 'budget');
  const starter = openDraft(kept, open, { platform: 'ar15', selection: budget }, false, mine);
  assert.deepEqual(starter.draft, { platform: 'ar15', selections: { ...kept.selections, ar15: budget }, openSavedId: null, community: null });
  assert.equal(starter.said, 'Opened the AR-15 build from the link. Your earlier build is one tap away.');
  assert.deepEqual(starter.undo!(starter.draft), before);
  // A link to the plain factory build with its parts named (an older page's button, or a link whose parts are all gone) says "factory build".
  const factory = openDraft(kept, open, { platform: 'ar15', selection: base }, false, mine);
  assert.equal(factory.said, LINK_FACTORY_AR15);
  assert.deepEqual(factory.undo!(factory.draft), before);
  // A Glock link names the model its parts make; a mix of models is just a Glock build.
  const g26 = PAGE_VIEWS.find((v) => v.pageId === 'glock26')!;
  assert.equal(openDraft(kept, open, { platform: 'glock9', selection: baseSelection(g26) }, false, mine).said, 'Opened the Glock 26 factory build. Your earlier build is one tap away.');
  assert.equal(openDraft(kept, open, { platform: 'glock9', selection: { slide: 'g19-slide-g5' } }, false, mine).said, 'Opened the Glock build from the link. Your earlier build is one tap away.');
  // Undo after opening over another platform's builder shows the build that was replaced.
  const glockLink = openDraft(kept, open, { platform: 'glock9', selection: baseSelection(g26) }, false, mine);
  assert.deepEqual(glockLink.undo!(glockLink.draft), { ...before, platform: 'glock9', openSavedId: null });
  // A link over no build in progress loses nothing: no Undo, nothing said.
  assert.deepEqual(openDraft({ platform: 'ar15', selections: { ar15: {} } }, NOTHING_OPEN, { platform: 'ar15', selection: budget }, false, []), { draft: { platform: 'ar15', selections: { ar15: budget }, openSavedId: null, community: null }, undo: null, said: '' });
  assert.equal(openDraft(null, NOTHING_OPEN, { platform: 'ar15', selection: budget }, false, []).undo, null);

  // The app says it once as the page opens, after the other opening toasts so Undo is the one that shows.
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(app.includes(`  useLinkToastFocus(toast);\n  // A link that replaced a build in progress says so and offers Undo. This runs after the effects above, so it's the toast that shows.\n  // The note about parts the link named that we no longer list waits behind it (noteOwed).\n  useEffect(() => { if (opening.undo) { offerUndo(opening.said, opening.draft, opening.undo); noteOwed.current = !!linkNote; } }, []);\n`));
  // The guide pages' buttons are those no-parts links (scripts/builder-links.test.mjs checks every page).
  const render = readFileSync('src/guides/render.ts', 'utf8');
  assert.ok(render.includes('const baseUrl = (platform: PageView) => builderUrl(platform.pageId, []);'));
});

test('the published price index carries each retired id as a copy of its stand-in, and no other extra part', () => {
  const plain = priceIndex(PLATFORMS);
  const published = publishedIndex(PLATFORMS);
  // The slimline spring: same label, same price, under both ids.
  const spring = part(slim, SLIM_SPRING);
  assert.deepEqual(published.platforms.glock43x.parts[OLD_SLIM_SPRING], [`${spring.brand} ${spring.name}`, bestOffer(spring)!.price]);
  assert.deepEqual(published.platforms.glock43x.parts[OLD_SLIM_SPRING], published.platforms.glock43x.parts[SLIM_SPRING]);
  assert.equal(published.platforms.glock43x.estimates.includes(OLD_SLIM_SPRING), published.platforms.glock43x.estimates.includes(SLIM_SPRING));
  assert.deepEqual(Object.keys(published.platforms).sort(), Object.keys(plain.platforms).sort());
  let copies = 0;
  for (const p of PLATFORMS) {
    const mine = Object.entries(RETIRED_IDS).filter(([, now]) => p.parts.some((x) => x.id === now && bestOffer(x)));
    const entry = published.platforms[p.id];
    copies += mine.length;
    // Without the retired copies, the published index is the plain one: every real catalog part once, nothing else.
    const real = Object.fromEntries(Object.entries(entry.parts).filter(([id]) => !mine.some(([old]) => old === id)));
    assert.deepEqual(real, plain.platforms[p.id].parts, p.id);
    assert.equal(Object.keys(entry.parts).length, Object.keys(plain.platforms[p.id].parts).length + mine.length, p.id);
    assert.deepEqual(entry.estimates.filter((id) => !mine.some(([old]) => old === id)), plain.platforms[p.id].estimates, p.id);
    assert.equal(new Set(entry.estimates).size, entry.estimates.length, p.id);
    assert.equal(entry.name, p.name);
    for (const [old, now] of mine) {
      assert.deepEqual(entry.parts[old], entry.parts[now], `${p.id}/${old}`);
      assert.equal(entry.parts[old].length, 2, `${p.id}/${old}`);
      assert.equal(entry.estimates.includes(old), entry.estimates.includes(now), `${p.id}/${old}`);
    }
  }
  assert.equal(copies, Object.keys(RETIRED_IDS).length, 'each retired id is copied on exactly one platform');
  // A copy is an estimate exactly when its stand-in is; a stand-in with no price gets no copy; a real part is never overwritten.
  const vg6 = part(ar15, 'ar-mz-vg6');
  const tiny = { ...ar15, id: 'tiny', parts: [{ ...vg6, id: 'est', offers: [SAMPLE] }, { ...vg6, id: 'live', offers: [LIVE] }, { ...vg6, id: 'none', offers: [] }, { ...vg6, id: 'kept', offers: [SAMPLE] }] };
  const other = { ...ar15, id: 'other', parts: [{ ...vg6, id: 'elsewhere', offers: [LIVE] }] };
  const made = publishedIndex([tiny, other], { 'old-est': 'est', 'old-live': 'live', 'old-none': 'none', 'old-gone': 'not-a-part', kept: 'live', constructor: 'not-a-part' });
  assert.deepEqual(Object.keys(made.platforms.tiny.parts).sort(), ['est', 'kept', 'live', 'old-est', 'old-live']);
  assert.deepEqual(made.platforms.tiny.parts['old-est'], made.platforms.tiny.parts.est);
  assert.deepEqual(made.platforms.tiny.parts['old-live'], made.platforms.tiny.parts.live);
  assert.deepEqual(made.platforms.tiny.parts.kept, [`${vg6.brand} ${vg6.name}`, SAMPLE.price]);
  assert.deepEqual([...made.platforms.tiny.estimates].sort(), ['est', 'kept', 'old-est']);
  assert.deepEqual(made.platforms.other, priceIndex([other]).platforms.other);
  // With nothing retired it is the plain index, and the file the Worker reads is written from the published one.
  assert.deepEqual(publishedIndex(PLATFORMS, {}), plain);
  const og = readFileSync('scripts/og-cards.tsx', 'utf8');
  assert.match(og, /^const index = publishedIndex\(PLATFORMS\);\r?$/m);
  assert.doesNotMatch(og, /priceIndex\(/);
});

test('our own spec chips, pick notes and guide text say M16 profile and linear comp, not full auto or flash can; no source cites 80% Arms', () => {
  const ours = PLATFORMS.flatMap((p) => p.parts.flatMap((x) => [...x.specs, x.pick?.note ?? '']));
  const guideText = GUIDES.flatMap((g) => [g.title, g.h1, g.description, g.lede, ...g.answers, ...g.charts.flatMap((c) => [c.heading, c.intro])]);
  for (const t of [...ours, ...guideText]) assert.doesNotMatch(t, /full[- ]?auto|flash can/i, t);
  for (const f of ['src/guides/content.ts', 'src/data/ar9.ts']) assert.doesNotMatch(readFileSync(f, 'utf8'), /80percentarms|80% Arms/i, f);
  assert.ok(GUIDES.every((g) => g.sources.every((s) => !/80percentarms/.test(s.url))));
  // The new wording.
  for (const id of ['ar-bcg-psa', 'ar-bcg-toolcraft', 'ar-bcg-aero']) assert.ok(part(ar15, id).specs.includes('M16 profile'), id);
  assert.match(part(ar15, 'ar-bcg-psa').pick!.note, /^M16-profile carrier, /);
  assert.ok(part(ar9, 'a9-mz-kak').specs.includes('Linear comp'));
  assert.ok(GUIDES.find((g) => g.slug === 'ar-9-buffer-and-muzzle-device')!.answers.some((a) => a.includes('9mm linear compensator')));
  // The LRBHO guide keeps its Aero source.
  assert.deepEqual(GUIDES.find((g) => g.slug === 'ar-9-last-round-bolt-hold-open')!.sources.map((s) => s.url), ['https://support.aeroprecisionusa.com/hc/en-us/articles/14130603136535-What-do-I-need-to-build-my-EPC-9']);
  // The makers' own product titles stay as they are.
  assert.equal(part(ar9, 'a9-mag-g33').name, 'G18 9mm Magazine, 33 Round');
  assert.equal(part(ar9, 'a9-mz-kak').name, 'Slimline Flash Can 1/2x28');
  assert.equal(part(ar15, 'ar-bcg-psa').name, 'M16 Nitride BCG');
});

/* ------------------------------------------------------------------ guides: own dates, link-preview pictures, breadcrumb; icons */

/** A day as the static pages write it. */
const guideDay = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const ldBlocks = (html: string) => [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => JSON.parse(m[1]) as Record<string, unknown>);
const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug)!;

test('every guide carries the day its own text last changed: a real day, not in the future', () => {
  const today = new Date().toISOString().slice(0, 10);
  for (const g of GUIDES) {
    assert.match(g.updated, /^\d{4}-\d{2}-\d{2}$/, g.slug);
    // A real calendar day: it reads back as written (2026-02-30 would not).
    assert.equal(new Date(`${g.updated}T00:00:00Z`).toISOString().slice(0, 10), g.updated, g.slug);
    assert.ok(g.updated <= today, `${g.slug}: ${g.updated} is in the future`);
    // The first guides went up on 2026-10-04.
    assert.ok(g.updated >= '2026-10-04', `${g.slug}: ${g.updated} is before the guides existed`);
  }
});

test('a guide page shows its own date, to readers and to search engines, not the day the site was built', (t) => {
  // The pages are drawn on a day years after any guide's date, as a nightly build would be.
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2031-05-06T08:17:00Z') });
  for (const g of GUIDES) {
    const html = guidePage(g);
    assert.ok(html.includes(`<p class="muted">Updated ${guideDay(g.updated)}.</p>`), `${g.slug}: visible date`);
    assert.equal(html.split('>Updated ').length, 2, `${g.slug}: one Updated line`);
    const article = ldBlocks(html).find((b) => b['@type'] === 'Article')!;
    assert.equal(article.dateModified, g.updated, `${g.slug}: dateModified`);
    assert.doesNotMatch(html, /May 6, 2031|2031-05-06/, `${g.slug}: the build day`);
  }
  // Drawn again a night later, every guide page is the same page: nothing on it follows the clock.
  const first = GUIDES.map((g) => guidePage(g));
  t.mock.timers.setTime(Date.parse('2031-05-07T08:17:00Z'));
  assert.deepEqual(GUIDES.map((g) => guidePage(g)), first);
  // The label and the date's form, as they were.
  assert.equal(guideBySlug('glock-43x-48-slide-swap').updated, '2026-11-11');
  assert.ok(guidePage(guideBySlug('glock-43x-48-slide-swap')).includes('<p class="muted">Updated Nov 11, 2026.</p>'));
  // The build script hands the guide pages no date of its own.
  const script = readFileSync('scripts/build-guides.ts', 'utf8');
  assert.ok(script.includes('guidePage(g));'));
  assert.doesNotMatch(script, /guidePage\(g,/);
});

test("the FAQ index's Updated date is the newest of the guides' own dates, not the day the site was built", (t) => {
  const newest = GUIDES.map((g) => g.updated).sort().pop()!;
  assert.equal(newest, '2026-11-11');
  // Drawn on a day years later, as a nightly build would be.
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2031-05-06T08:17:00Z') });
  const first = indexPage();
  // The sentence as it was, with the newest guide's day.
  assert.ok(first.includes(`<p class="muted">Every fit chart is checked part against part with the same rules the builder uses. Updated ${guideDay(newest)}.</p>`));
  assert.ok(first.includes('with the same rules the builder uses. Updated Nov 11, 2026.</p>'));
  assert.equal(first.split('Updated ').length, 2, 'one Updated date');
  assert.doesNotMatch(first, /May 6, 2031|2031-05-06|Invalid Date/);
  // Drawn again a night later it is the same page.
  t.mock.timers.setTime(Date.parse('2031-05-07T08:17:00Z'));
  assert.equal(indexPage(), first);
  // The build script hands the index no date of its own, and reads no clock.
  const script = readFileSync('scripts/build-guides.ts', 'utf8');
  assert.ok(script.includes("write('dist/faq/index.html', indexPage());"));
  assert.doesNotMatch(script, /new Date|Date\.now|builtAt/);
});

/**
 * Each guide's date and a short hash of its own text: its entry in src/guides/content.ts as written, without the
 * `updated` line, with line endings as \n (so Windows and Linux agree). Editing a guide fails the test below until
 * someone decides about its date and writes the new hash here.
 */
const GUIDE_TEXT: Record<string, [updated: string, hash: string]> = {
  'glock-19-slide-compatibility': ['2026-10-07', 'cb1e65eee6df'],
  'glock-red-dot-footprints': ['2026-10-08', 'd1780cd33f1f'],
  'glock-19-threaded-barrels': ['2026-10-07', 'fe1e32ade83b'],
  'glock-43x-48-slide-swap': ['2026-11-11', '7493644807be'],
  'sig-p320-grip-module-compatibility': ['2026-10-04', 'd3af329589b3'],
  'sig-p365-slide-grip-compatibility': ['2026-10-07', 'efe6864c7a3e'],
  'glock-magazine-compatibility': ['2026-10-08', '2cbe601777c5'],
  'glock-trigger-upgrade-compatibility': ['2026-10-07', 'df7a98bd5680'],
  'pistol-weapon-light-compatibility': ['2026-10-08', '13e5df2c1ec1'],
  'sig-p320-red-dot-compatibility': ['2026-10-10', '3850cc29e0b3'],
  'ar-15-barrel-compatibility': ['2026-10-10', 'a544fdc0a8e6'],
  'ar-15-handguard-length-chart': ['2026-10-24', '0e673784a66b'],
  'ar-15-buffer-tube-stock-compatibility': ['2026-10-05', 'ccb3fb1cb7cf'],
  'ar-10-dpms-vs-armalite': ['2026-10-05', 'b4efa2f9ba4f'],
  'glock-20-vs-21-parts-compatibility': ['2026-11-11', 'e2d607ce48c2'],
  'glock-20-red-dot-mos': ['2026-10-05', '9003fcbe746c'],
  'mp-2-0-red-dot-optic-plates': ['2026-10-10', 'f12305a6634e'],
  'mp-2-0-full-size-vs-compact-parts': ['2026-10-10', 'c7ad90e0860d'],
  'hellcat-red-dot-compatibility': ['2026-10-10', '5e782b652e44'],
  'hellcat-pro-slide-on-hellcat': ['2026-10-10', '385a75342a2e'],
  'ar-9-glock-vs-colt-magazines': ['2026-10-09', '02634663cff7'],
  'ar-9-last-round-bolt-hold-open': ['2026-10-26', '7399f47919ef'],
  'ar-9-buffer-and-muzzle-device': ['2026-10-26', '241eb3747950'],
  'ar-9-pistol-vs-sbr': ['2026-10-26', '536c1bdc0b48'],
  'ar-9-handguard-length-chart': ['2026-10-09', '7c137e931b33'],
};
const guideEntries = () => {
  const file = readFileSync('src/guides/content.ts', 'utf8').replace(/\r\n/g, '\n');
  const list = file.slice(file.indexOf('\nexport const GUIDES: Guide[] = [\n'));
  return [...list.matchAll(/^  \{\n(.*?)^  \},\n/gms)].map((m) => {
    const slug = m[1].match(/^    slug: '([^']+)',\n/)?.[1] ?? '';
    const text = m[1].replace(/^    updated: '[^']*',\n/m, '');
    return { slug, updated: m[1].match(/^    updated: '([^']*)',\n/m)?.[1] ?? '', lines: m[1].split('\n').length - text.split('\n').length, hash: createHash('sha256').update(text).digest('hex').slice(0, 12) };
  });
};

test("a guide's text can't change without a decision about its date: each guide's text is pinned by a hash beside its date", () => {
  const entries = guideEntries();
  // Every guide in the file is read, in order, and each loses exactly its one `updated` line before hashing.
  assert.deepEqual(entries.map((e) => e.slug), GUIDES.map((g) => g.slug));
  assert.deepEqual(entries.map((e) => e.updated), GUIDES.map((g) => g.updated));
  for (const e of entries) assert.equal(e.lines, 1, e.slug);
  assert.deepEqual(Object.keys(GUIDE_TEXT), GUIDES.map((g) => g.slug));
  for (const e of entries) {
    const say = `${e.slug}: this guide's text changed: update its \`updated\` date (or confirm it stays) and this hash (now ['${e.updated}', '${e.hash}'])`;
    assert.equal(e.hash, GUIDE_TEXT[e.slug][1], say);
    assert.equal(e.updated, GUIDE_TEXT[e.slug][0], say);
  }
  // The hash follows the words and nothing else: a changed word moves it, a changed date or Windows line endings don't.
  const hashOf = (text: string) => createHash('sha256').update(text.replace(/\r\n/g, '\n').replace(/^    updated: '[^']*',\n/m, '')).digest('hex').slice(0, 12);
  const sample = "    slug: 'made-up',\n    updated: '2026-10-07',\n    lede: 'Some words.',\n";
  assert.equal(hashOf(sample.replace('2026-10-07', '2026-12-01')), hashOf(sample));
  assert.equal(hashOf(sample.replace(/\n/g, '\r\n')), hashOf(sample));
  assert.notEqual(hashOf(sample.replace('Some words.', 'Some other words.')), hashOf(sample));
});

test("a guide's link preview shows its builder's or model's card, as that page does; a guide across builders shows the site's card", () => {
  const builders = [...PLATFORMS.map((p) => p.id), ...PLATFORMS.flatMap((p) => (p.models ?? []).map((m) => m.id))];
  const picture = (html: string) => html.match(/<meta property="og:image" content="([^"]*)" \/>/)?.[1];
  for (const g of GUIDES) {
    const html = guidePage(g);
    const image = picture(html);
    assert.ok(image, `${g.slug}: og:image`);
    assert.match(image, /^https:\/\/dropinbuilds\.com\/og\/[a-z0-9]+\.png$/, g.slug);
    const name = image.slice('https://dropinbuilds.com/og/'.length, -'.png'.length);
    assert.ok(name === 'site' || builders.includes(name), `${g.slug}: ${name} is a card the build draws`);
    // The same tags, in the same order, as a platform page.
    assert.ok(html.includes(`<meta property="og:image" content="${image}" />\n<meta property="og:image:width" content="1200" />\n<meta property="og:image:height" content="630" />\n<meta name="twitter:card" content="summary_large_image" />\n`), `${g.slug}: tags`);
    assert.equal(ldBlocks(html).find((b) => b['@type'] === 'Article')!.image, image, `${g.slug}: structured data`);
  }
  const of = (slug: string) => picture(guidePage(guideBySlug(slug)));
  assert.equal(of('ar-15-barrel-compatibility'), 'https://dropinbuilds.com/og/ar15.png');
  assert.equal(of('ar-15-barrel-compatibility'), picture(platformPage(PAGE_VIEWS.find((v) => v.pageId === 'ar15')!)));
  // A Glock 19 guide: the Glock 19's own card, as on the Glock 19's page.
  assert.equal(of('glock-19-slide-compatibility'), 'https://dropinbuilds.com/og/glock19.png');
  assert.equal(of('glock-19-slide-compatibility'), picture(platformPage(PAGE_VIEWS.find((v) => v.pageId === 'glock19')!)));
  assert.equal(of('glock-20-red-dot-mos'), 'https://dropinbuilds.com/og/glock20.png');
  // The pistol light guide charts Glock and Sig pistols, so no one builder's card fits it.
  assert.deepEqual(GUIDES.filter((g) => picture(guidePage(g)) === 'https://dropinbuilds.com/og/site.png').map((g) => g.slug), ['pistol-weapon-light-compatibility']);
});

test("a guide's breadcrumb leads to its platform's page; a guide across builders keeps a plain label", () => {
  const crumbs = (slug: string) => guidePage(guideBySlug(slug)).match(/<nav class="crumbs" aria-label="Breadcrumb">(.*?)<\/nav>/)?.[1];
  const lead = '<a href="/">Home</a> › <a href="/faq/">FAQ</a> › ';
  assert.equal(crumbs('ar-15-barrel-compatibility'), `${lead}<a href="/build/ar-15/">AR-15</a>`);
  // A model's guide leads to that model's page.
  assert.equal(crumbs('glock-19-slide-compatibility'), `${lead}<a href="/build/glock-19/">Glock 19</a>`);
  // A guide with a wider label of its own leads to the whole builder's page.
  assert.equal(crumbs('glock-magazine-compatibility'), `${lead}<a href="/build/glock-17-19-19x-26-34-45-47/">Double-Stack 9mm Glocks</a>`);
  assert.equal(crumbs('glock-20-red-dot-mos'), `${lead}<a href="/build/glock-20-21/">Glock 20 and 21</a>`);
  assert.equal(crumbs('pistol-weapon-light-compatibility'), `${lead}<span>Pistol Lights</span>`);
  // Every breadcrumb link is a page the build writes, and only the guide across builders has none.
  const pages = new Set(PAGE_VIEWS.map((v) => `/build/${platformSlug(v)}/`));
  const unlinked: string[] = [];
  for (const g of GUIDES) {
    const href = crumbs(g.slug)!.slice(lead.length).match(/^<a href="([^"]*)">/)?.[1];
    if (href === undefined) unlinked.push(g.slug);
    else assert.ok(pages.has(href), `${g.slug}: ${href}`);
  }
  assert.deepEqual(unlinked, ['pistol-weapon-light-compatibility']);
});

test('every page links the PNG tab icon, the home-screen icon and the manifest, and the files are what the links say', () => {
  const links = (at: string) => [
    `<link rel="icon" type="image/png" sizes="32x32" href="${at}favicon-32.png" />`,
    `<link rel="icon" type="image/svg+xml" href="${at}favicon.svg" />`,
    `<link rel="apple-touch-icon" href="${at}apple-touch-icon.png" />`,
    `<link rel="manifest" href="${at}site.webmanifest" />`,
  ];
  const home = readFileSync('index.html', 'utf8');
  // The SVG stays listed after the PNG, so a browser that can draw it still picks it.
  for (const tag of links('./')) assert.equal(home.split(tag).length, 2, `index.html: ${tag}`);
  assert.ok(home.indexOf(links('./')[0]) < home.indexOf(links('./')[1]));
  const pages = [privacyPage(), termsPage(), indexPage(), feedbackPage(), notFoundPage(), allPlatformsPage(), ...GUIDES.map((g) => guidePage(g)), ...PAGE_VIEWS.map((v) => platformPage(v))];
  for (const html of pages) {
    const where = html.match(/<title>(.*?)<\/title>/)?.[1];
    for (const tag of links('/')) assert.equal(html.split(tag).length, 2, `${where}: ${tag}`);
    assert.ok(html.indexOf(links('/')[0]) < html.indexOf(links('/')[1]), where);
  }
  // The PNG files: real PNGs of the sizes named.
  const size = (file: string) => {
    const png = readFileSync(`public/${file}`);
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${file}: PNG signature`);
    assert.equal(png.subarray(12, 16).toString('latin1'), 'IHDR', file);
    return `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`;
  };
  assert.equal(size('favicon-32.png'), '32x32');
  assert.equal(size('apple-touch-icon.png'), '180x180');
  // The manifest: the site's name and colours, its own icons, and an ordinary browser tab (nothing about moving around changes).
  const manifest = JSON.parse(readFileSync('public/site.webmanifest', 'utf8')) as { name: string; short_name: string; start_url: string; display: string; theme_color: string; background_color: string; icons: { src: string; type: string; sizes: string }[] };
  assert.equal(manifest.name, 'Drop-In Builds');
  assert.equal(manifest.short_name, 'Drop-In Builds');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.display, 'browser');
  assert.equal(manifest.theme_color, home.match(/<meta name="theme-color" content="([^"]*)" \/>/)?.[1]);
  assert.equal(manifest.background_color, readFileSync('src/styles.css', 'utf8').match(/--bg: (#[0-9a-f]{6});/)?.[1]);
  assert.deepEqual(manifest.icons.map((i) => i.src), ['/favicon.svg', '/favicon-32.png', '/apple-touch-icon.png']);
  for (const icon of manifest.icons) {
    const file = icon.src.slice(1);
    if (icon.type === 'image/png') assert.equal(size(file), icon.sizes, file);
    else assert.ok(readFileSync(`public/${file}`, 'utf8').startsWith('<svg '), file);
  }
});

/** The old L15 claim and its parts: "Some retailer links may earn us a small commission at no extra cost to you." */
const OLD_COMMISSION_CLAIM = /may earn us|small commission|earn us a\b|at no extra cost to you|never changes which parts we show/i;

test('no page or footer claims retailer commissions', () => {
  for (const f of ['src/App.tsx', 'src/guides/render.ts']) assert.doesNotMatch(readFileSync(f, 'utf8'), OLD_COMMISSION_CLAIM, f);
  const pages = [indexPage(), guidePage(GUIDES[0]), platformPage(PAGE_VIEWS[0])];
  for (const html of pages) assert.doesNotMatch(html, OLD_COMMISSION_CLAIM);
});

test('the AR-15 platform page shows the short-barrel Legal notice', () => {
  const page = platformPage(PAGE_VIEWS.find((v) => v.pageId === 'ar15')!);
  assert.ok(page.includes(PAGE_LEGAL_NOTICE([SBR_TEXT])), 'notice');
  assert.equal(page.match(/class="legal-notice"/g)?.length, 1, 'once');
  // Under the lede, before the button that opens the builder.
  assert.ok(page.indexOf('class="lede"') < page.indexOf('class="legal-notice"') && page.indexOf('class="legal-notice"') < page.indexOf('class="cta"'), 'placement');
});

test('the AR-9 platform page shows it too', () => {
  const page = platformPage(PAGE_VIEWS.find((v) => v.pageId === 'ar9')!);
  assert.ok(page.includes(PAGE_LEGAL_NOTICE([SBR_TEXT])));
});

test('a Glock page shows none, and only the AR-15 and AR-9 pages list a short barrel with a stock today', () => {
  for (const id of ['glock9', 'glock19', 'glock26', 'glock43x', 'glock20']) {
    const view = PAGE_VIEWS.find((v) => v.pageId === id);
    assert.ok(view, id);
    assert.ok(!hasPageNotice(platformPage(view)), id);
  }
  assert.deepEqual(PAGE_VIEWS.filter((v) => hasPageNotice(platformPage(v))).map((v) => v.pageId).sort(), ['ar15', 'ar9']);
});

test('the AR FAQ guides that list short barrels show the Legal notice; no other guide does', () => {
  const withNotice = ['ar-15-barrel-compatibility', 'ar-15-handguard-length-chart', 'ar-9-buffer-and-muzzle-device', 'ar-9-handguard-length-chart', 'ar-9-pistol-vs-sbr'];
  for (const slug of withNotice) {
    const html = guidePage(GUIDES.find((g) => g.slug === slug)!);
    assert.ok(html.includes(PAGE_LEGAL_NOTICE([SBR_TEXT])), slug);
    assert.ok(html.indexOf('class="lede"') < html.indexOf('class="legal-notice"') && html.indexOf('class="legal-notice"') < html.indexOf('class="answers"'), `${slug} placement`);
  }
  assert.deepEqual(GUIDES.filter((g) => hasPageNotice(guidePage(g))).map((g) => g.slug).sort(), withNotice);
  // Glock guides chart barrels too, but a pistol has no stock, so they carry none.
  assert.ok(!hasPageNotice(guidePage(GUIDES.find((g) => g.slug === 'glock-19-threaded-barrels')!)));
});
/* ------------------------------------------------------------------ Privacy Policy and Terms of Use */

/** The page without its style and scripts (the CSS has attribute selectors like [hidden], the JSON-LD has arrays). */
const pageText = (html: string) => html.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<script[\s\S]*?<\/script>/g, '');
/** The published document itself, between the article tags. */
const docOf = (html: string) => html.slice(html.indexOf('<article class="legal-doc">'), html.indexOf('</article>'));

test('the Privacy Policy and Terms of Use pages render with their h1, at /privacy/ and /terms/', () => {
  const privacy = privacyPage();
  const terms = termsPage();
  assert.equal(privacy.match(/<h1>[^<]*<\/h1>/g)?.join(), '<h1>Drop-In Builds Privacy Policy</h1>');
  assert.equal(terms.match(/<h1>[^<]*<\/h1>/g)?.join(), '<h1>Drop-In Builds Terms of Use</h1>');
  assert.ok(privacy.includes('<link rel="canonical" href="https://dropinbuilds.com/privacy/" />'));
  assert.ok(terms.includes('<link rel="canonical" href="https://dropinbuilds.com/terms/" />'));
  assert.ok(!/noindex/.test(privacy) && !/noindex/.test(terms), 'both are indexable');
  // Every section heading of the approved text is on the page.
  for (const [md, html] of [[PRIVACY_MD, privacy], [TERMS_MD, terms]]) {
    const heads = [...md.matchAll(/^#{2,3} (.+)$/gm)].map((m) => m[1]);
    assert.ok(heads.length >= 10);
    for (const h of heads) assert.ok(html.includes(`>${htmlEsc(h)}</h`), h);
  }
});

/** Each legal page's own effective date, pinned word for word. */
const EFFECTIVE = { privacy: 'October 30, 2026', terms: 'October 31, 2026' } as const;

test('neither page carries draft notes, counsel flags or any placeholder, and each says its own effective date once', () => {
  for (const [name, md, html] of [['privacy', PRIVACY_MD, privacyPage()], ['terms', TERMS_MD, termsPage()]] as const) {
    const effective = `Effective: ${EFFECTIVE[name]}`;
    for (const text of [md, pageText(html)]) {
      assert.doesNotMatch(text, /DRAFT|Notes for the owner|\[Lawyer\]|counsel|not published/i, name);
      assert.equal(text.split(effective).length, 2, `${name}: "${effective}" exactly once`);
      assert.equal(text.match(/Effective:/g)?.length, 1, `${name}: one effective date`);
      assert.deepEqual(text.match(/\[[^\]]*\]/g), null, `${name}: no bracket placeholder`);
    }
    assert.ok(docOf(html).includes(`<p>${effective}</p>`), name);
  }
});

/** Owner-approved wording (2026-10-31): the Terms' section 4 price sentences, byte for byte. */
const TERMS_PRICES = 'Prices from retailers we check are collected about once a day and can change at any time. Prices marked Estimate are not current store prices.';

test('the Terms keep the approved price sentences in section 4, and the old one is gone', () => {
  const before = "accurate, but we don't guarantee them. ";
  const after = ' Always confirm the price, availability and fit at the retailer before you buy.';
  assert.equal(TERMS_MD.split(`${before}${TERMS_PRICES}${after}`).length, 2, 'exactly once, in its place in the paragraph');
  assert.ok(pageText(termsPage()).includes(TERMS_PRICES), 'on the page');
  for (const text of [TERMS_MD, pageText(termsPage())]) assert.ok(!text.includes('Prices are collected about once a day'), 'old sentence');
});

/** Owner-approved wording (2026-10-29): the privacy page's "Updated" line, its own paragraph under the effective date. */
const PRIVACY_UPDATED = 'Updated October 30, 2026: automatic deletion is now running (see section 5).';

test('the privacy page says once, under its effective date, that automatic deletion is running; the Terms have no Updated line', () => {
  const policy = docOf(privacyPage());
  const line = `<p>${htmlEsc(PRIVACY_UPDATED)}</p>`;
  assert.equal(policy.split(line).length, 2, 'Updated line exactly once, as its own paragraph');
  assert.ok(policy.includes(`<p>Effective: ${EFFECTIVE.privacy}</p>\n${line}`), 'directly under the effective date');
  assert.ok(PRIVACY_MD.includes(`\n\nEffective: ${EFFECTIVE.privacy}\n\n${PRIVACY_UPDATED}\n\n`), 'its own Markdown paragraph');
  for (const text of [TERMS_MD, pageText(termsPage())]) assert.doesNotMatch(text, /Updated/, 'terms');
});

/** Owner-approved wording (2026-10-29, with the owner's 2026-10-29 wording fixes to the intro and the hashed-identifier row): section 5 of the Privacy Policy once retention is live, typed out word for word. */
const RETENTION_INTRO = 'We delete the records below automatically, or remove the personal details from them, once they reach the period shown in the table; rows without a period follow the rule in that row. This runs once a day, so a record can be kept a little longer than shown. You can also ask us to delete your data sooner (section 6).';
/** Owner-approved wording (2026-10-29, with the owner's 2026-10-29 wording fix to the hashed-identifier row): every row of the section 5 "Data | Kept for" table, in order. */
const RETENTION_ROWS: [string, string][] = [
  ['Unconfirmed price alert signups', 'Deleted automatically after 7 days'],
  ['Confirmed price alerts (email address, watched builds)', 'Deleted from our database when you unsubscribe or turn off alerts'],
  ['Record that an address unsubscribed or used "Not you?" (hashed, no readable address)', 'Deleted after 90 days'],
  ['Signup limit records (hashed)', 'Deleted after 30 days'],
  ['Feedback email address', 'Removed 30 days after the feedback is emailed to us; if it is never emailed, deleted with the message'],
  ['Feedback message', 'Deleted 90 days after it is emailed to us, or 180 days after you sent it if it was never emailed'],
  ['Hashed network identifiers on alert signups, feedback and posted community builds (not those on votes and reports, which are kept as their rows say)', 'Removed after 30 days'],
  ['Retailer clicks on community builds', 'Deleted after 30 days (each build\'s click total stays, with no visitor data)'],
  ['Votes on community builds', 'Kept until you remove your vote; votes are not removed automatically'],
  ['Reports on community builds', 'Kept; reports are not removed automatically'],
  ['Community builds, including hidden ones', 'Kept until we remove them'],
];

test('the policy promises automatic deletion only to match RETENTION_LIVE in the Worker', () => {
  const live = readFileSync('worker/src/retention.js', 'utf8').match(/^export const RETENTION_LIVE = (true|false);\r?$/m);
  assert.ok(live, 'RETENTION_LIVE is declared in worker/src/retention.js');
  const policy = docOf(privacyPage());
  if (live[1] === 'false') {
    assert.ok(policy.includes('We are setting up automatic deletion for the records below. Until it is switched on, we keep these records, and we delete them when you ask (section 6).'), 'interim paragraph');
    // Every mention of automatic deletion is one the site keeps today: the 7-day unconfirmed-signup purge (runAlerts,
    // live whatever RETENTION_LIVE says), auto-hiding reported builds, or the interim and "not removed" wording.
    const allowed = ['Deleted automatically after 7 days', 'is hidden automatically', 'We are setting up automatic deletion', 'once automatic deletion is running', 'votes are not removed automatically', 'reports are not removed automatically'];
    const mentions = policy.replace(/<[^>]+>/g, ' ').split(/(?<=[.:;])\s+/).filter((s) => /automatic/i.test(s));
    assert.ok(mentions.length >= 4);
    for (const s of mentions) assert.ok(allowed.some((a) => s.includes(a)), s);
  } else {
    const s5 = policy.slice(policy.indexOf('<h2>5. How long we keep it</h2>'), policy.indexOf('<h2>6.'));
    assert.ok(s5.includes(`<p>${htmlEsc(RETENTION_INTRO)}</p>`), 'live intro');
    assert.ok(s5.includes('<thead><tr><th scope="col">Data</th><th scope="col">Kept for</th></tr></thead>'), '2-column header');
    for (const [data, kept] of RETENTION_ROWS) assert.ok(s5.includes(`<tr><th scope="row">${htmlEsc(data)}</th><td>${htmlEsc(kept)}</td></tr>`), data);
    assert.equal(s5.match(/<tr>/g)?.length, RETENTION_ROWS.length + 1, 'header plus exactly these rows');
    for (const text of [PRIVACY_MD, pageText(privacyPage())]) assert.doesNotMatch(text, /setting up|\bPlanned\b|switched on|once automatic deletion is running|update this policy when it starts|\|\s*Now\s*\||>Now</i);
    // Every mention of automatic deletion is one the code does: the live intro, the 7-day unconfirmed-signup purge,
    // auto-hiding reported builds, or the "not removed" wording.
    const allowed = ['Deleted automatically after 7 days', 'is hidden automatically', 'We delete the records below automatically, or remove the personal details from them, once they reach the period shown in the table', 'automatic deletion is now running', 'votes are not removed automatically', 'reports are not removed automatically'];
    const mentions = policy.replace(/<[^>]+>/g, ' ').split(/(?<=[.:;])\s+/).filter((s) => /automatic/i.test(s));
    assert.ok(mentions.length >= 4);
    for (const s of mentions) assert.ok(allowed.some((a) => s.includes(a)), s);
  }
});

test('the Terms name the Report button and the feedback form as the way to have content removed', () => {
  const terms = docOf(termsPage());
  const s9 = terms.slice(terms.indexOf('<h2>9. Reporting and removal</h2>'), terms.indexOf('<h2>10.'));
  assert.ok(s9.includes('<li><b>Report button:</b> if a community build breaks these terms, press Report on it.'), 'Report button');
  assert.ok(s9.includes('<li><b>Feedback form:</b> to ask us to remove a build, including your own,'), 'feedback form');
  assert.ok(s9.includes('<a href="/feedback/">dropinbuilds.com/feedback/</a>'), 'linked');
});

test('the legal pages link our own pages relatively, keep share-link examples as text, and render the retention table', () => {
  const policy = docOf(privacyPage());
  const terms = docOf(termsPage());
  assert.ok(policy.includes('see our Terms of Use at <a href="/terms/">dropinbuilds.com/terms/</a>'));
  assert.ok(terms.includes('Our Privacy Policy at <a href="/privacy/">dropinbuilds.com/privacy/</a>'));
  assert.ok(policy.includes('(dropinbuilds.com/?b=… and share.dropinbuilds.com/b/…)'), 'share-link examples stay text');
  assert.doesNotMatch(policy + terms, /href="https?:/, 'no absolute links');
  const rows = policy.match(/<tr>/g)?.length;
  assert.equal(rows, PRIVACY_MD.split('\n').filter((l) => l.startsWith('|')).length - 1, 'header and every row, no separator');
  assert.ok(policy.includes('<th scope="row">Unconfirmed price alert signups</th><td>Deleted automatically after 7 days</td></tr>'));
});

test('the sitemap lists the Privacy Policy and the Terms of Use', () => {
  const xml = sitemap();
  for (const p of ['/privacy/', '/terms/']) assert.ok(xml.includes(`<loc>https://dropinbuilds.com${p}</loc>`), p);
});

test('the sitemap lists every page once, in order, with an address and no date', () => {
  const xml = sitemap();
  const paths = ['/', '/build/', ...PAGE_VIEWS.map((v) => `/build/${platformSlug(v)}/`), '/faq/', ...GUIDES.map((g) => `/faq/${g.slug}/`), '/privacy/', '/terms/'];
  // The whole file, exactly: the XML declaration, the sitemap namespace, one <url> with one <loc> per page.
  assert.equal(xml, [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...paths.map((p) => `  <url><loc>https://dropinbuilds.com${p}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n'));
  // No date of any kind: not <lastmod>, not the build day, and the function takes no build time to stamp.
  assert.doesNotMatch(xml, /lastmod|changefreq|priority/i);
  assert.doesNotMatch(xml, /\d{4}-\d{2}-\d{2}/);
  assert.equal(sitemap.length, 0);
  assert.ok(!readFileSync('src/guides/render.ts', 'utf8').includes('<lastmod>'));
  assert.ok(readFileSync('scripts/build-guides.ts', 'utf8').includes(`write('dist/sitemap.xml', sitemap());`));
  // Well-formed: every address is a plain path with nothing XML would need escaped, and no page is listed twice.
  const locs = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(locs, paths.map((p) => `https://dropinbuilds.com${p}`));
  assert.equal(new Set(locs).size, locs.length);
  for (const loc of locs) assert.match(loc, /^https:\/\/dropinbuilds\.com\/([a-z0-9-]+\/)*$/, loc);
  assert.equal(xml.match(/<url>/g)?.length, xml.match(/<\/url>/g)?.length);
  assert.equal(xml.match(/<url>/g)?.length, paths.length);
  assert.ok(paths.length >= 4 + GUIDES.length + PAGE_VIEWS.length);
  // robots.txt still points at it, unchanged.
  assert.equal(robots(), 'User-agent: *\nAllow: /\n\nSitemap: https://dropinbuilds.com/sitemap.xml\n');
});

test('the only commission wording anywhere is "we earn no commission"', () => {
  const pages = [privacyPage(), termsPage(), indexPage(), feedbackPage(), notFoundPage(), ...GUIDES.map((g) => guidePage(g)), ...PAGE_VIEWS.map((v) => platformPage(v))];
  for (const html of pages) for (const m of html.matchAll(/commission/gi)) assert.equal(html.slice(m.index! - 11, m.index), 'we earn no ', html.slice(m.index! - 40, m.index! + 20));
  assert.doesNotMatch(readFileSync('src/App.tsx', 'utf8'), /commission/i);
});
const FOOT_LINKS = ['<a class="foot-link" href="/privacy/">Privacy Policy</a>', '<a class="foot-link" href="/terms/">Terms of Use</a>'];

test('every static page footer and the app footer link the Privacy Policy and the Terms of Use', () => {
  const pages = [privacyPage(), termsPage(), indexPage(), feedbackPage(), notFoundPage(), ...GUIDES.map((g) => guidePage(g)), ...PAGE_VIEWS.map((v) => platformPage(v))];
  for (const html of pages) {
    const footer = html.slice(html.indexOf('<footer class="site-footer">'), html.indexOf('</footer>'));
    for (const link of FOOT_LINKS) assert.ok(footer.includes(link), link);
  }
  // The app's footer (also prerendered into the home page).
  const app = readFileSync('src/App.tsx', 'utf8');
  const footer = app.slice(app.indexOf('<footer className="site-footer">'), app.indexOf('</footer>'));
  for (const link of FOOT_LINKS) assert.ok(footer.includes(link.replace('class=', 'className=')), link);
});

test('the alerts signup panel, the feedback form and the FAQ email answer link the Privacy Policy', () => {
  const panel = renderToStaticMarkup(createElement(AlertsPanel, { signup: null, hasBuilds: true, onSignUp: async () => {}, onRefresh: () => {}, onStop: async () => {} }));
  assert.ok(panel.includes('We only use your address for these alerts. See our <a href="/privacy/">Privacy Policy</a>.'), 'alerts panel');
  const fb = feedbackPage();
  const form = fb.slice(fb.indexOf('<form id="feedback"'), fb.indexOf('</form>'));
  assert.ok(form.includes('Please don&#39;t include personal details you wouldn&#39;t want stored. See our <a href="/privacy/">Privacy Policy</a>.') || form.includes("Please don't include personal details you wouldn't want stored. See our <a href=\"/privacy/\">Privacy Policy</a>."), 'feedback form');
  const faq = indexPage();
  const answer = "We only use it to send the price alerts you asked for. We don't sell it. Our email provider (Resend) and host (Cloudflare) process it to deliver the emails. Unsubscribing deletes it from our database; the providers may keep delivery logs for a limited time. See our Privacy Policy.";
  assert.ok(faq.includes(`<p>${htmlEsc(answer).replace('Privacy Policy.', '<a href="/privacy/">Privacy Policy</a>.')}</p>`), 'FAQ answer links the policy');
  // The FAQPage structured data carries the same answer as plain text.
  const ld = [...faq.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const qa = ld.find((j) => j['@type'] === 'FAQPage').mainEntity.find((e: { name: string }) => e.name === 'What do you do with my email address?');
  assert.equal(qa.acceptedAnswer.text, answer);
});

test('the feedback page\'s Back link only ever leads to a page on this site', () => {
  const code = readFileSync('public/feedback.js', 'utf8');
  const ORIGIN = 'https://site.example';
  /** Runs the page's script against a made-up page, and reads where its Back link then leads as a browser would. */
  const run = (search: string, referrer = '') => {
    const back = { href: '/', textContent: 'Back to the Site', setAttribute(k: string, v: string) { if (k === 'href') back.href = v; } };
    const page = { value: '' };
    const form = { elements: { page }, dataset: {}, querySelector: () => ({}), addEventListener: () => {} };
    const sent = { querySelector: () => back };
    const document = { referrer, getElementById: (id: string) => (id === 'feedback' ? form : sent) };
    runInNewContext(code, { document, location: { search, origin: ORIGIN }, URL, URLSearchParams });
    return { href: back.href, text: back.textContent, page: page.value, leadsTo: new URL(back.href, `${ORIGIN}/feedback/`) };
  };
  const from = (value: string) => run(`?from=${encodeURIComponent(value)}`);
  // The pages that link here: the builder and other app pages by ?from=, the guides by the referrer.
  for (const path of ['/#build', '/', '/#saved', '/faq/', '/build/ar-15/?x=1#top']) {
    const got = from(path);
    assert.equal(got.leadsTo.href, ORIGIN + path, path);
    assert.equal(got.text, 'Back to Where You Were', path);
    assert.equal(got.page, path, path);
  }
  const guide = run('', `${ORIGIN}/faq/some-guide/`);
  assert.deepEqual([guide.leadsTo.href, guide.text, guide.page], [`${ORIGIN}/faq/some-guide/`, 'Back to Where You Were', '/faq/some-guide/']);
  // Nothing to go back to: the link stays the plain one to the home page.
  for (const got of [run(''), run('', 'https://elsewhere.example/page'), run('', `${ORIGIN}/feedback/`)])
    assert.deepEqual([got.href, got.text, got.page], ['/', 'Back to the Site', '']);
  // A browser drops tabs and line breaks from an address and reads \ as /, so each of these would lead to another site.
  for (const value of ['/\t/evil.example', '/\n/evil.example', '/\r/evil.example', '/\t\\evil.example', '/\\evil.example', '//evil.example', '\t//evil.example', '/\t/evil.example/#build',
    'https://evil.example/', 'evil.example', 'javascript:alert(1)', '/\tjavascript:alert(1)']) {
    const got = from(value);
    assert.equal(got.leadsTo.origin, ORIGIN, JSON.stringify(value));
    assert.equal(got.leadsTo.protocol, 'https:', JSON.stringify(value));
    assert.doesNotMatch(got.page, /evil\.example|^[^/]|^\/[/\\]/, JSON.stringify(value));
  }
  // The address as the form's ?from= carries it in a link (L4).
  assert.equal(run('?from=/%09/evil.example').leadsTo.origin, ORIGIN);
});
/** Owner-approved wording (2026-10-26), byte for byte. */
const MONEY_ANSWER = 'No. There are no affiliate links, and we earn no commission from retailers. Retailer links carry a tag so the store can see the visit came from Drop-In Builds.';

test('the FAQ answers "Do you make money from the links?" with the approved wording, on the page and in its structured data', () => {
  const faq = indexPage();
  assert.ok(faq.includes(`<details><summary>Do you make money from the links?</summary><p>${htmlEsc(MONEY_ANSWER)}</p></details>`), 'on the page');
  const ld = [...faq.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const qa = ld.find((j) => j['@type'] === 'FAQPage').mainEntity.filter((e: { name: string }) => e.name === 'Do you make money from the links?');
  assert.equal(qa.length, 1);
  assert.equal(qa[0].acceptedAnswer.text, MONEY_ANSWER);
  // Marked as approved wording in the source.
  assert.match(readFileSync('src/guides/render.ts', 'utf8'), /\/\*\* Owner-approved wording \(2026-10-26\)\. \*\/\r?\n {4}\{ q: 'Do you make money from the links\?', a: 'No\. There are no affiliate links/);
});

test('the FAQ states the owner-approved drawings wording and credits the CC BY photo with its licence and changes', () => {
  const faq = indexPage();
  assert.ok(faq.includes(htmlEsc("Drawings are simplified illustrations for planning. They aren't exact or to scale.")));
  for (const s of ['Tony Webster and LeoPavouk', 'CC BY 2.0', 'creativecommons.org/licenses/by/2.0', 'Changes: redrawn as a simplified line drawing', 'https://commons.wikimedia.org/wiki/File:Glock_17_Gen_5_Gun_white_bg_crop.png']) assert.ok(faq.includes(s), s);
});

/* ------------------------------------------------------------------ community build preview cards */

test('AR-15, AR-9 and AR-10 community build and platform cards carry the short NFA notice; pistol cards do not', () => {
  for (const id of ['ar15', 'ar9', 'ar10']) assert.equal(cardNotice(id), NFA_SHORT_NOTICE, id);
  const pistols = PLATFORMS.map((p) => p.id).filter((id) => !['ar15', 'ar9', 'ar10'].includes(id));
  assert.ok(pistols.length >= 7 && pistols.includes('glock9'));
  for (const id of pistols) assert.equal(cardNotice(id), '', id);
  assert.equal(cardNotice('glock19'), '', 'an old Glock id too');
  // The card drawing uses the helper for each community build, and neither file retypes the wording.
  const og = readFileSync('scripts/og-cards.tsx', 'utf8');
  assert.match(og, /^import \{ cardNotice \} from '\.\/og-notice';$/m);
  assert.match(og, /function buildCard\([^)]*\) \{[\s\S]*?cardNotice\(platform\.id\)[\s\S]*?\n\}/);
  // The platform cards too (og/ar15.png and the rest: the preview for shared builds without their own picture).
  assert.match(og, /function platformCard\([^)]*\) \{[\s\S]*?cardNotice\(platform\.id\)\);\r?\n\}/);
  assert.equal(og.match(/cardNotice\(/g)?.length, 2, 'used by the build and platform cards only (the site card has none)');
  for (const f of ['scripts/og-cards.tsx', 'scripts/og-notice.ts']) assert.doesNotMatch(readFileSync(f, 'utf8'), /May be regulated/, f);
  assert.match(readFileSync('scripts/og-notice.ts', 'utf8'), /^import \{ NFA_SHORT_NOTICE \} from '\.\.\/src\/data\/helpers';$/m);
});

/* ------------------------------------------------------------------ the alert price index after the 2026-10-26 pause */

test('the price index the alert emails read carries no AT3 Tactical, Rainier Arms or MidwayUSA price', (t) => {
  const later = ['AT3', 'RA', 'MID'];
  let index = priceIndex(PLATFORMS);
  for (const p of PLATFORMS)
    for (const x of p.parts) {
      const entry = index.platforms[p.id].parts[x.id];
      const best = bestOffer(x);
      assert.ok(!x.offers.some((o) => later.includes(o.retailer)), `${p.id}/${x.id} offers`);
      if (best) assert.equal(entry[1], best.price, `${p.id}/${x.id}`);
      else assert.equal(entry, undefined, `${p.id}/${x.id}`);
    }
  // The Faxon Grendel BCG was cheapest at AT3 ($139.84). Its best price is now Faxon's own (FAX), the same figure the
  // published og/index.json carries. Faxon's live price moves nightly, so the index entry is compared with the catalog's
  // figure, not a fixed one. The two reads below are the test's own, filed as the nightly job files them and built
  // through parts(): AT3's old low is on file beside Faxon's, so this holds on a night Faxon's site didn't answer, and
  // it shows AT3's read being dropped.
  const grendel = part(ar15, 'ar-bcg-grendel');
  fileRow(t, RAW_LIVE, productKey(grendel), {
    AT3: { retailer: 'AT3', price: 139.84, inStock: true, checkedAt: LIVE_AT },
    FAX: { retailer: 'FAX', price: 165, inStock: true, checkedAt: LIVE_AT },
  });
  refile(t, grendel);
  index = priceIndex(PLATFORMS);
  assert.deepEqual(grendel.offers, [{ retailer: 'FAX', price: 165, inStock: true, checkedAt: LIVE_AT }]);
  assert.equal(grendel.pausedThrough, PAUSE_DAY_2);
  assert.equal(bestOffer(grendel)!.retailer, 'FAX');
  assert.notEqual(bestOffer(grendel)!.price, 139.84);
  assert.deepEqual(index.platforms.ar15.parts['ar-bcg-grendel'], [`${grendel.brand} ${grendel.name}`, bestOffer(grendel)!.price]);
});

/* ------------------------------------------------------------------ the legal-text converter */

test('the legal-text converter refuses Markdown it does not support, wherever it appears', () => {
  const bad: [string, RegExp][] = [
    ['  An indented line.', /leading whitespace/],
    ['Text.\n\tTabbed on.', /leading whitespace/],
    ['A paragraph\n* a star list item', /unsupported Markdown/],
    ['A paragraph\n> a quote', /unsupported Markdown/],
    ['A paragraph\n1. a numbered item', /unsupported Markdown/],
    ['A paragraph\n#### a deep heading', /unsupported Markdown/],
    ['#### A deep heading', /unsupported Markdown/],
    ['---', /unsupported Markdown/],
    ['```\ncode\n```', /unsupported Markdown/],
    ['See [our policy](/privacy/).', /Markdown link/],
    ['- a list item with [a link](https://example.com)', /Markdown link/],
    ['Read https://dropinbuilds.com/privacy/ now.', /full dropinbuilds\.com address/],
    ['- See http://www.dropinbuilds.com/terms/', /full dropinbuilds\.com address/],
    ['Some *single star* emphasis.', /stray \* or `/],
    ['Some `code`.', /stray \* or `/],
    ['An **unclosed bold.', /stray \* or `/],
    ['| A | B |\n|---|---|\n| 1 |', /2 cells/],
    ['| A | B |\n|---|---|\n| 1 | 2 | 3 |', /2 cells/],
    ['| A | B |\n| 1 | 2 |', /bad table/],
  ];
  for (const [md, why] of bad) assert.throws(() => legalHtml(md), why, JSON.stringify(md));
  // What it does support still renders.
  assert.equal(legalHtml('# T\n\nA **b** c.\n\n- x\n- y\n\n| A | B |\n|---|---|\n| 1 | 2 |'),
    '<h1>T</h1>\n<p>A <b>b</b> c.</p>\n<ul><li>x</li><li>y</li></ul>\n<div class="grid-wrap"><table class="legal-table"><thead><tr><th scope="col">A</th><th scope="col">B</th></tr></thead><tbody><tr><th scope="row">1</th><td>2</td></tr></tbody></table></div>');
});

test('the legal-text converter escapes HTML and links only our own page addresses', () => {
  assert.equal(legalHtml('A <script>alert("x")</script> & \'q\' > z.'), '<p>A &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; \'q\' &gt; z.</p>');
  assert.equal(legalHtml('See dropinbuilds.com/privacy/, dropinbuilds.com/faq/ and share.dropinbuilds.com/b/x.'),
    '<p>See <a href="/privacy/">dropinbuilds.com/privacy/</a>, dropinbuilds.com/faq/ and share.dropinbuilds.com/b/x.</p>');
  assert.equal(legalHtml('**<i>**'), '<p><b>&lt;i&gt;</b></p>');
});

test('each legal page says exactly the approved text: its words, tags stripped and entities decoded, match the Markdown', () => {
  const decode = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const pageWords = (html: string) => decode(docOf(html).replace(/<\/?(?:a|b)\b[^>]*>/g, '').replace(/<[^>]+>/g, ' ')).split(/\s+/).filter(Boolean);
  const mdWords = (md: string) => md.split('\n')
    .filter((l) => !/^\|[-| ]+\|$/.test(l.trim()))
    .map((l) => l.replace(/^#{1,3} /, '').replace(/^- /, '').replace(/\*\*/g, '').replace(/^\|(.*)\|$/, (_, cells: string) => cells.split('|').join(' ')))
    .join(' ').split(/\s+/).filter(Boolean);
  for (const [md, html] of [[PRIVACY_MD, privacyPage()], [TERMS_MD, termsPage()]]) {
    const want = mdWords(md);
    assert.ok(want.length > 900);
    assert.deepEqual(pageWords(html), want);
  }
});

/* ------------------------------------------------------------------ a build saved between the two pause dates */

test('a build saved between the two pauses: the part paused later resets, the part paused earlier is compared', (t) => {
  storage.clear();
  const early = ar15.parts.find((p) => p.pausedThrough === PAUSE_DAY && bestOffer(p) && p.slot === 'handguard')!;
  const late = ar15.parts.find((p) => p.pausedThrough === PAUSE_DAY_2 && bestOffer(p) && p.slot === 'bcg')!;
  assert.ok(early && late, 'a handguard paused on PAUSE_DAY and a BCG paused on PAUSE_DAY_2');
  const sel = { ...baseSelection(ar15), handguard: early.id, bcg: late.id };
  liveParts(t, ar15, sel);
  const now = priceSnapshot('ar15', sel);
  const saved: SavedBuild = { id: 'm', name: 'Between', platform: 'ar15', selection: sel, savedAt: '2026-10-25T12:00:00Z', estimateEraCleared: true, prices: { ...now, [early.id]: now[early.id] - 30, [late.id]: now[late.id] - 30 } };
  assert.ok(saved.savedAt.slice(0, 10) > PAUSE_DAY && saved.savedAt.slice(0, 10) < PAUSE_DAY_2);
  // Only the part paused before the save is compared; the later pause makes the other's saved price untrustworthy.
  assert.deepEqual(priceChanges(saved).changes.map((c) => c.part.id), [early.id]);
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-10-28T00:00:00Z') });
  try {
    storeSavedBuilds([saved]);
    const [loaded] = loadSavedBuilds();
    assert.equal(loaded.prices![late.id], now[late.id], 'reset to today');
    assert.equal(loaded.prices![early.id], now[early.id] - 30, 'kept');
    assert.ok(loaded.pricesAt && loaded.pricesAt.slice(0, 10) > PAUSE_DAY_2);
  } finally {
    mock.timers.reset();
  }
});

/* ------------------------------------------------------------------ retailers the scripts read */

test('the scripts read every retailer in src/data/retailers.ts, so a new entry their regex misses fails here', () => {
  const read = retailersFrom(readFileSync('src/data/retailers.ts', 'utf8'));
  assert.deepEqual(Object.keys(read).sort(), Object.keys(RETAILERS).sort());
  for (const r of Object.values(RETAILERS)) assert.equal(read[r.id].name, r.name, r.id);
});

/* ------------------------------------------------------------------ estimate labels */

const LIVE = { retailer: 'FAX', price: 100, inStock: true, checkedAt: '2026-10-30T08:00:00Z' };
const SAMPLE = { retailer: 'BRN', price: 90, inStock: true };
const LIST = { retailer: 'FAX', price: 120, inStock: true, basis: 'list' as const, asOf: '2026-10-01' };
const FACTORY_DATED = { retailer: 'FAX', price: 80, inStock: true, basis: 'factory' as const, asOf: '2026-10-01' };
const FACTORY_UNDATED = { retailer: 'FAX', price: 70, inStock: true, basis: 'factory' as const };
const FROM_LIVE = { ...LIVE, basis: 'from' as const };

/** The AR-15 catalog with every part sold at these offers, so a test doesn't depend on tonight's prices. */
const allPriced = (offers: Part['offers']): Platform => ({ ...ar15, parts: ar15.parts.map((x) => ({ ...x, offers })) });
const strip = (html: string) => html.replace(/<!-- -->/g, '');
const EST_NOTE = /\d+ prices? (?:is an estimate|are estimates)/;
const noop = () => {};
const candidate = (p: Part) => renderToStaticMarkup(createElement(Candidate, { part: p, open: true, issues: [], sev: 'ok', selected: false, owned: false, onChoose: noop, onBuyClick: noop }));

test('isEstimate and priceLabel for each kind of offer', () => {
  assert.equal(isEstimate(SAMPLE), true, 'sample');
  assert.equal(isEstimate(FACTORY_UNDATED), true, 'undated factory part');
  assert.equal(isEstimate(LIVE), false, 'live');
  assert.equal(isEstimate(FROM_LIVE), false, 'live holster base price');
  assert.equal(isEstimate(LIST), false, 'list price');
  assert.equal(isEstimate(FACTORY_DATED), false, 'dated factory part');
  assert.equal(priceLabel(SAMPLE), 'Estimate');
  assert.equal(priceLabel(FACTORY_UNDATED), 'Factory Part, Estimate');
  assert.equal(priceLabel(LIVE), '');
  assert.equal(priceLabel(FROM_LIVE), '');
  assert.equal(priceLabel(LIST), 'List Price');
  assert.equal(priceLabel(FACTORY_DATED), 'Factory Part');
});

test('estimateNote counts the estimates in a total, leaving out owned parts and parts with no price', () => {
  assert.equal(estimateNote(0), '');
  assert.equal(estimateNote(1), '1 price is an estimate');
  assert.equal(estimateNote(2), '2 prices are estimates');
  assert.equal(estimateNote(4), '4 prices are estimates');
  assert.equal(estimateNote(-1), '');
  assert.equal(totalNotes(estimateNote(4), noPriceNote(1)), '4 prices are estimates · 1 part has no price');
  assert.equal(totalNotes('', noPriceNote(1)), '1 part has no price');
  assert.equal(totalNotes('', ''), '');
  for (const n of [1, 2, 9]) assert.doesNotMatch(estimateNote(n), /no price/);

  const p = allPriced([SAMPLE]);
  const sel = baseSelection(ar15);
  const n = toBuild(p, sel) && Object.keys(sel).filter((k) => !k.startsWith('@') && !k.startsWith('+')).length;
  assert.ok(n > 2);
  const build = toBuild(p, sel);
  assert.equal(estimatedOf(p, build), n);
  const owned = ownedOf({ ...sel, '+barrel': 'own' });
  assert.equal(owned.owned.size, 1);
  assert.equal(estimatedOf(p, build, owned.owned), n - 1);
  assert.match(strip(summaryHtml(p, { ...sel, '+barrel': 'own' })), new RegExp(`· <span class="est-note">${n - 1} prices are estimates</span>`));
  // A part with no price isn't an estimate.
  const gone = { ...p, parts: p.parts.map((x) => (x.id === sel.barrel ? { ...x, offers: [] } : x)) };
  assert.equal(estimatedOf(gone, toBuild(gone, sel)), n - 1);
  assert.equal(estimatedCount([undefined, { ...part(ar15, sel.barrel), offers: [] }]), 0);
  // No estimates, no note.
  assert.doesNotMatch(summaryHtml(allPriced([LIVE]), sel), EST_NOTE);
});

test('marking a price as an estimate changes no price or stock: a real sample offer stays in stock and stays the best offer', () => {
  const sample = everyPart().find((x) => { const o = bestOffer(x); return o && isEstimate(o) && !o.basis; });
  assert.ok(sample, 'the catalog has at least one sample price');
  const o = bestOffer(sample)!;
  assert.equal(o.inStock, true);
  // bestOffer as it has always read: the cheapest in-stock offer, or the cheapest of all when none is in stock.
  for (const x of everyPart()) {
    const pool = x.offers.some((y) => y.inStock) ? x.offers.filter((y) => y.inStock) : x.offers;
    assert.equal(bestOffer(x)?.price, pool.length ? Math.min(...pool.map((y) => y.price)) : undefined, x.id);
  }
  // A sample cheaper than a live price still wins, as it did before, and the cart counts it as in stock.
  const mixed = { ...sample, offers: [{ ...LIVE, price: 100 }, { ...SAMPLE, price: 50 }] };
  assert.equal(bestOffer(mixed)?.retailer, 'BRN');
  const cart = singleRetailerCarts([mixed]).find((c) => c.retailer === 'BRN')!;
  assert.deepEqual([cart.carried, cart.total, cart.estimates], [1, 50, 1]);
  assert.deepEqual(priceRange(mixed), [50, 100]);
});

test('the offers table never says In Stock for an offer without a live check, and live offers read as before', () => {
  const stock = (html: string) => [...html.matchAll(/<tr[^>]*>.*?<\/tr>/g)].slice(1).map((m) => [...m[0].matchAll(/<td[^>]*>(.*?)<\/td>/g)][2][1]);
  const p = { ...part(ar15, 'ar-mz-vg6') };
  const rows = stock(candidate({ ...p, offers: [SAMPLE, FACTORY_UNDATED, LIST, FACTORY_DATED, { ...SAMPLE, retailer: 'CTD', inStock: false }] }));
  assert.deepEqual(rows, Array(5).fill('Check store'));
  assert.deepEqual(stock(candidate({ ...p, offers: [LIVE, { ...LIVE, retailer: 'BRN', price: 110, inStock: false }] })), ['In Stock', '<span class="oos">Out</span>']);
  // The whole real catalog.
  for (const x of everyPart()) {
    if (!x.offers.length) continue;
    const got = stock(candidate(x));
    const want = [...x.offers].sort((a, b) => a.price - b.price).map((o) => (!o.checkedAt ? 'Check store' : o.inStock ? 'In Stock' : '<span class="oos">Out</span>'));
    assert.deepEqual(got, want, x.id);
  }
});

test('the picker marks estimates: the row label, the Lowest (estimate) badge, and no Save Up to on estimates', () => {
  const p = part(ar15, 'ar-mz-vg6');
  const est = strip(candidate({ ...p, offers: [SAMPLE, { ...SAMPLE, retailer: 'CTD', price: 120 }] }));
  assert.match(est, /<tr class="best est">/);
  assert.match(est, /<span class="src">[^<]* · Estimate<\/span>/);
  assert.doesNotMatch(est, /Save Up to/);
  const live = strip(candidate({ ...p, offers: [LIVE, { ...LIVE, retailer: 'BRN', price: 120 }] }));
  assert.match(live, /<tr class="best">/);
  assert.doesNotMatch(live, /best est/);
  assert.match(live, /Save Up to \$20\.00/);
  // One estimate among the offers is enough to drop the saving: part of it would be a rough figure.
  assert.doesNotMatch(strip(candidate({ ...p, offers: [LIVE, { ...SAMPLE, price: 120 }] })), /Save Up to/);
  // A dated Factory Part keeps its plain label and date; an undated one says Estimate.
  // Since 2026-12-12 the card's top line gives the day too, as the price table does ("Factory Part Oct 1").
  assert.match(strip(candidate({ ...p, offers: [FACTORY_UNDATED] })), /· Factory Part, Estimate<\/span>/);
  assert.match(strip(candidate({ ...p, offers: [FACTORY_DATED] })), /· Factory Part Oct 1<\/span>/);
  assert.match(strip(candidate({ ...p, offers: [LIST] })), /· List Price Oct 1<\/span>/);
  const css = readFileSync('src/styles.css', 'utf8');
  assert.match(css, /\.offers tr\.best td:first-child::after \{ content: 'Best';/);
  assert.match(css, /\.offers tr\.best\.est td:first-child::after \{ content: 'Lowest \(estimate\)';/);
});

test('the picker price table: on phone screens each store takes two lines, so it never scrolls sideways; desktop and print as before', () => {
  const css = readFileSync('src/styles.css', 'utf8').replace(/\r\n/g, '\n');
  const ROW = '.offers tbody tr';
  // One block, screens below 480px only: the picker card's own phone breakpoint. Print never matches "screen".
  assert.ok(css.includes('\n@media (max-width: 479px) {\n  .cand-mid { flex-direction: column; gap: 10px; }\n'), "the picker card's phone rule");
  const blocks = [...css.matchAll(/\n@media ([^{]*)\{\n((?:  .*\n)*?)\}\n/g)].filter((m) => m[2].includes('.offers'));
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0][1], 'screen and (max-width: 479px) ');
  const phone = blocks[0][2];
  const rule = (sel: string) => phone.match(new RegExp(`^  ${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{ (.*) \\}$`, 'm'))?.[1];
  const decls = (body: string | undefined) => Object.fromEntries((body ?? '').split(';').map((d) => d.trim()).filter(Boolean).map((d) => [d.slice(0, d.indexOf(':')), d.slice(d.indexOf(':') + 1).trim()]));
  // The table and its body stop being table boxes, so no table sizing can widen them past the drawer.
  assert.equal(decls(rule('.offers, .offers tbody')).display, 'block');
  // Each store is a three-column grid whose middle column can shrink to nothing.
  const row = decls(rule(ROW));
  assert.equal(row.display, 'grid');
  assert.equal(row['grid-template-columns'], 'auto minmax(0, 1fr) auto');
  // Line 1: the store (with its Best or Lowest (estimate) badge) and the price. Line 2: stock, checked and the link.
  const at = (n: number) => { const d = decls(rule(`${ROW} > td:nth-child(${n})`)); return `${d['grid-row']} / ${d['grid-column']}`; };
  assert.deepEqual([1, 2, 3, 4, 5].map(at), ['1 / 1 / 3', '1 / 3', '2 / 1', '2 / 2', '2 / 3']);
  // The price and the link sit at the right, as the .num columns do on desktop.
  assert.equal(decls(rule(`${ROW} > td:nth-child(2)`))['text-align'], 'right');
  assert.equal(decls(rule(`${ROW} > td:nth-child(5)`))['text-align'], 'right');
  // A long store name wraps inside its cell.
  assert.equal(decls(rule(`${ROW} > td:nth-child(1)`))['overflow-wrap'], 'anywhere');
  // The header row is hidden the way .sr hides things, so screen readers still have the column names.
  const sr = decls(css.match(/^\.sr \{ (.*) \}$/m)![1]);
  const head = decls(rule('.offers thead'));
  for (const p of ['position', 'width', 'height', 'overflow', 'clip']) assert.equal(head[p], sr[p], p);
  assert.ok(!('display' in head), 'the header row is never display: none');
  // Nothing in the block can force the row wider than the drawer: no nowrap, no minimum width but 0, no fixed width
  // but the hidden header's 1px.
  assert.doesNotMatch(phone, /nowrap/);
  for (const m of phone.matchAll(/min-width: ([^;]+);/g)) assert.equal(m[1], '0');
  for (const m of phone.matchAll(/(?<![-\w])width: ([^;]+);/g)) assert.equal(m[1], '1px');
  assert.ok(!/(?<![-\w])width: /.test(phone.replace(/^  \.offers thead \{.*\}$/m, '')), 'only the hidden header has a width');
  // Desktop is as it was: the table's own rules are unchanged, and the print block never names it.
  for (const line of [
    '.offers-wrap { padding: 4px 14px 10px; overflow-x: auto; }',
    '.offers th { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: var(--faint); font-weight: 600; border-top: 0; }',
    '.offers td, .offers th { padding-right: 10px; }',
    '.offers tr.best td:first-child { font-weight: 700; }',
    ".offers tr.best.est td:first-child::after { content: 'Lowest (estimate)'; white-space: nowrap; }",
    '.offers a { font-weight: 600; text-decoration: none; white-space: nowrap; }',
  ]) assert.ok(css.includes(`\n${line}\n`), line);
  assert.doesNotMatch(css.slice(css.indexOf('\n@media print {')), /\.offers/);
  // The markup is unchanged: a header row of five, and five cells and one link in each store's row, in that order.
  const p = part(ar15, 'ar-mz-vg6');
  const html = strip(candidate({ ...p, offers: [SAMPLE, { ...SAMPLE, retailer: 'CTD', price: 120 }, LIVE] }));
  assert.match(html, /<table class="offers"><thead><tr><th>Retailer<\/th><th class="num">Price<\/th><th>Stock<\/th><th>Checked<\/th><th><span class="sr">Link<\/span><\/th><\/tr><\/thead>/);
  const rows = [...html.matchAll(/<tbody>(.*?)<\/tbody>/g)][0][1].match(/<tr[^>]*>.*?<\/tr>/g)!;
  assert.equal(rows.length, 3);
  for (const r of rows) {
    assert.deepEqual([...r.matchAll(/<td(?: class="([^"]*)")?>/g)].map((m) => m[1] ?? ''), ['', 'num', '', 'dim', 'num'], r);
    assert.equal(r.match(/<a /g)?.length, 1, r);
  }
});

test('the picker lists the part in the build first, with its retailers open, in every sort', () => {
  const c = (id: string, sev: 'ok' | 'info' | 'warn' | 'error', price: number, pick = false) => ({ part: { id, pick: pick ? { tier: 'value', note: '' } : undefined } as unknown as Part, issues: [], sev, price });
  const list = [c('cheap', 'ok', 10), c('pick', 'ok', 30, true), c('mine', 'warn', 50), c('clash', 'error', 5), c('mid', 'info', 20)];
  const order = (sort: 'fit' | 'price' | 'picks', focusId?: string, selectedId?: string) => Picking.sortCandidates(list, sort, focusId, selectedId).map((x: { part: Part }) => x.part.id);
  // As before with nothing chosen.
  assert.deepEqual(order('fit'), ['cheap', 'mid', 'pick', 'mine', 'clash']);
  assert.deepEqual(order('price'), ['cheap', 'mid', 'pick', 'mine', 'clash']);
  assert.deepEqual(order('picks'), ['pick', 'cheap', 'mid', 'mine', 'clash']);
  // The chosen part leads every sort, and the rest keep their order; so does a chosen part that conflicts.
  assert.deepEqual(order('fit', undefined, 'mine'), ['mine', 'cheap', 'mid', 'pick', 'clash']);
  assert.deepEqual(order('price', undefined, 'mine'), ['mine', 'cheap', 'mid', 'pick', 'clash']);
  assert.deepEqual(order('picks', undefined, 'mine'), ['mine', 'pick', 'cheap', 'mid', 'clash']);
  assert.deepEqual(order('price', undefined, 'clash'), ['clash', 'cheap', 'mid', 'pick', 'mine']);
  // A part opened from a price drop still comes first, then the chosen one.
  assert.deepEqual(order('fit', 'pick', 'mine'), ['pick', 'mine', 'cheap', 'mid', 'clash']);
  assert.deepEqual(order('fit', 'mine', 'mine'), ['mine', 'cheap', 'mid', 'pick', 'clash']);
  // The list isn't sorted in place.
  assert.deepEqual(list.map((x) => x.part.id), ['cheap', 'pick', 'mine', 'clash', 'mid']);
  const src = readFileSync('src/Picker.tsx', 'utf8');
  assert.ok(src.includes('open={c.part.id === focusId || c.part.id === selectedId}'));
  // "Hide conflicts" never hides the part in the build (on a phone the picker is where its I Own This button is), nor
  // the part the picker was opened on, and the box counts only what it hides.
  assert.ok(src.includes('sortCandidates(all.filter((c) => !hideConflicts || c.sev !== \'error\' || c.part.id === selectedId || c.part.id === focusId), sort, focusId, selectedId)'));
  assert.ok(src.includes('  const conflicts = all.filter((c) => c.sev === \'error\' && c.part.id !== selectedId && c.part.id !== focusId).length;'));
});

test('the picker remembers its sort and hide-conflicts choice while the tab stays open, and stores nothing on the device', () => {
  try {
    // A fresh page: Best Fit, nothing hidden.
    assert.deepEqual(Picking.pickerChoice(), { sort: 'fit', hideConflicts: false });
    Picking.rememberPicker({ sort: 'price' });
    assert.deepEqual(Picking.pickerChoice(), { sort: 'price', hideConflicts: false });
    Picking.rememberPicker({ hideConflicts: true });
    assert.deepEqual(Picking.pickerChoice(), { sort: 'price', hideConflicts: true });
    Picking.rememberPicker({ sort: 'picks' });
    assert.deepEqual(Picking.pickerChoice(), { sort: 'picks', hideConflicts: true });
    // What it hands out is a copy: changing that doesn't change what's remembered.
    Picking.pickerChoice().sort = 'fit';
    assert.equal(Picking.pickerChoice().sort, 'picks');
    // A sort it doesn't know is not remembered.
    Picking.rememberPicker({ sort: 'cheapest' as 'fit' });
    assert.equal(Picking.pickerChoice().sort, 'picks');
  } finally {
    Picking.rememberPicker({ sort: 'fit', hideConflicts: false });
  }
  assert.deepEqual(Picking.pickerChoice(), { sort: 'fit', hideConflicts: false });
  // The picker opens on what was remembered and remembers each change, for every slot.
  const src = readFileSync('src/Picker.tsx', 'utf8');
  assert.ok(src.includes('  const [sort, setSort] = useState<SortKey>(() => pickerChoice().sort);'));
  assert.ok(src.includes('  const [hideConflicts, setHideConflicts] = useState(() => pickerChoice().hideConflicts);'));
  assert.ok(src.includes('onClick={() => { rememberPicker({ sort: k }); setSort(k); }}'));
  assert.ok(src.includes('onChange={(e) => { rememberPicker({ hideConflicts: e.target.checked }); setHideConflicts(e.target.checked); }}'));
  assert.equal(src.match(/setSort\(/g)?.length, 1);
  assert.equal(src.match(/setHideConflicts\(/g)?.length, 1);
  // It lives in the page's memory only. The Privacy Policy lists what the site keeps on the device, and this isn't on it.
  assert.doesNotMatch(src, /sessionStorage|localStorage|document\.cookie/);
});

test('the builder rows, Compare cells and the owned finder label an estimate; saved rows leave it out', (t) => {
  const rows = (p: Platform) => {
    const sel = { barrel: baseSelection(ar15).barrel };
    const build = toBuild(p, sel);
    const { issues, states } = statesFor(p, build);
    return strip(renderToStaticMarkup(createElement(PartsList, { platform: p, build, issues, states, hover: null, onHover: noop, onOpen: noop, onRemove: noop, mounts: {}, onMount: noop, owned: ownedOf(sel), onToggleOwn: noop })));
  };
  // A non-breaking space before the dot: it reads the same, and a wrapped row can't start with it.
  // Since 2026-11-27 the store name is a link (P3), so the label follows the link's closing tag.
  // Since 2026-12-10 (PR C) a link to the store's search (every one here: none has a product page) says so, and ends
  // with the screen-reader-only new-tab words.
  // Since 2026-12-12 a price checked by hand carries its day, in the picker price table's words ("List Price Oct 1").
  assert.match(rows(allPriced([SAMPLE])), /<span class="src"><a [^>]*>Search Brownells<span aria-hidden="true"> ↗<\/span><span class="sr"> \(opens in a new tab\)<\/span><\/a>\u00a0· Estimate<\/span>/);
  assert.match(rows(allPriced([LIST])), /<span class="src"><a [^>]*>Search Faxon Firearms<span aria-hidden="true"> ↗<\/span><span class="sr"> \(opens in a new tab\)<\/span><\/a>\u00a0· List Price Oct 1<\/span>/);
  assert.match(rows(allPriced([FACTORY_DATED])), /<span class="src"><a [^>]*>Search Faxon Firearms<span aria-hidden="true"> ↗<\/span><span class="sr"> \(opens in a new tab\)<\/span><\/a>\u00a0· Factory Part Oct 1<\/span>/);
  assert.match(rows(allPriced([FACTORY_UNDATED])), /<span class="src"><a [^>]*>Search Faxon Firearms<span aria-hidden="true"> ↗<\/span><span class="sr"> \(opens in a new tab\)<\/span><\/a>\u00a0· Factory Part, Estimate<\/span>/);
  // The link's own screen-reader words sit inside it, so the skipped link takes them too.
  assert.doesNotMatch(rows(allPriced([LIVE])), /<span class="src">(?:<a [^>]*>[^<]*<span aria-hidden="true"> ↗<\/span><span class="sr">[^<]*<\/span><\/a>)?[^<]*\s· /);
  assert.doesNotMatch(rows(allPriced([SAMPLE])), /<span class="src">(?:<a [^>]*>[^<]*<span aria-hidden="true"> ↗<\/span><span class="sr">[^<]*<\/span><\/a>)?[^<]* · /);

  const barrel = part(ar15, baseSelection(ar15).barrel);
  const found = (p: Part) => strip(renderToStaticMarkup(createElement(FoundRow, { f: { part: p, platform: ar15 } as never, build: {}, owned: ownedOf({}), onOwn: noop })));
  assert.match(found({ ...barrel, offers: [SAMPLE] }), /<span class="src">\$90\.00 new · Estimate<\/span>/);
  assert.match(found({ ...barrel, offers: [LIVE] }), /<span class="src">\$100\.00 new<\/span>/);

  // Saved rows: an estimate isn't a price change, so it gets no row and no label. Real parts, each given its price by
  // the test (an estimate on the first part the catalog lists, a live price on the second), so one of each is there
  // on a night with no live prices.
  const [first, second] = ar15.parts;
  setPrice(t, estimateOffer(60), undefined, first.id);
  setPrice(t, liveOffer(70), LONG_HISTORY, second.id);
  const wasDifferent = (id: string) => bestOffer(part(ar15, id))!.price + 50;
  const savedHtml = (id: string) => {
    const x = part(ar15, id);
    const s: SavedBuild = { id: 's', name: 'N', platform: 'ar15', selection: { [x.slot]: id }, prices: { [id]: wasDifferent(id) }, savedAt: '2099-01-01T00:00:00Z' };
    return strip(renderToStaticMarkup(createElement(SavedPage, { saved: [s], alerts: null, onOpen: noop, onRename: noop, onDuplicate: noop, onDelete: noop, onCopyLink: noop, onCompare: noop, onCompareAll: noop, onStart: noop, onBrowse: noop })));
  };
  const check = (id: string) => {
    assert.equal(/<b>\$[\d,.]+<small class="to-buy"> Estimate<\/small><\/b>/.test(savedHtml(id)), isEstimate(bestOffer(part(ar15, id))!), id);
  };
  const ids = ar15.parts.filter((x) => bestOffer(x));
  const est = ids.find((x) => isEstimate(bestOffer(x)!));
  const live = ids.find((x) => !isEstimate(bestOffer(x)!));
  assert.ok(est && live);
  assert.deepEqual([est.id, live.id], [first.id, second.id]);
  const estHtml = savedHtml(est.id);
  assert.doesNotMatch(estHtml, /<s>\$[\d,.]+<\/s>/, est.id);
  assert.doesNotMatch(estHtml, /<small class="to-buy"> Estimate<\/small>/, est.id);
  check(live.id);
  const liveNow = bestOffer(live)!.price;
  assert.ok(savedHtml(live.id).includes(`<s>${money(liveNow + 50)}</s><b>${money(liveNow)}</b>`), live.id);
});

/* ------------------------------------------------------------------ the Build Total chart */

const hellcat = platform('hellcat');
const CHART_FROM = '2026-10-20';
const CHART_TO = '2026-11-01';
/** The chart's points for a selection, as SavedPage gets them, between two fixed days. */
const chartOf = (p: Platform, sel: Selection) => totalSeries(totalParts(p, toBuild(p, sel), ownedOf(sel).owned), CHART_FROM, CHART_TO);
const figures = (points: [string, number][]) => points.map(([, price]) => price);
const endOf = (points: [string, number][]) => points[points.length - 1][1];
/** A real selection that keeps only the slots this platform totals, so a part's offers decide each case. */
const HC_SLIDE = { slide: 'hc-slide-tp', mag: 'hc-mag-11' };

test('the chart holds a part shown at an estimate at that price, not its old live figure', (t) => {
  // The part from the report: $395 shown, with an old live $312.49 still in the history file.
  setPrice(t, estimateOffer(395), [['2026-10-09', 312.49]], 'hc-slide-tp', hellcat);
  setPrice(t, liveOffer(20), undefined, 'hc-mag-11', hellcat);
  assert.deepEqual(figures(chartOf(hellcat, HC_SLIDE)), [415, 415]);
});

test('an estimate part\'s recorded changes make no move on the chart', (t) => {
  setPrice(t, estimateOffer(395), [['2026-10-09', 312.49], ['2026-10-22', 300], ['2026-10-25', 350]], 'hc-slide-tp', hellcat);
  setPrice(t, liveOffer(20), undefined, 'hc-mag-11', hellcat);
  const points = chartOf(hellcat, HC_SLIDE);
  assert.ok(points.length > 2, 'the changes still come through as days');
  assert.ok(figures(points).every((price) => price === 415), JSON.stringify(points));
});

test('a live part\'s move still moves the chart, beside an estimate held flat', (t) => {
  setPrice(t, liveOffer(90), [['2026-10-06', 100], ['2026-10-25', 90]]);
  setPrice(t, estimateOffer(30), [['2026-10-06', 25]], OTHER);
  assert.deepEqual(chartOf(ar15, { handguard: MOVER, grip: OTHER }), [[CHART_FROM, 130], ['2026-10-25', 120], [CHART_TO, 120]]);
});

test('an owned part is left out of the chart, as it is of the card\'s total', (t) => {
  setPrice(t, liveOffer(90), [['2026-10-06', 100], ['2026-10-25', 90]]);
  setPrice(t, estimateOffer(30), undefined, OTHER);
  const sel = { handguard: MOVER, grip: OTHER, '+handguard': 'own' };
  assert.ok(figures(chartOf(ar15, sel)).every((price) => price === 30));
  assert.equal(endOf(chartOf(ar15, sel)), totalOf(ar15, toBuild(ar15, sel), ownedOf(sel).owned));
});

test('a hand-checked part stays in at its shown price, and an estimate never lowers a live day', (t) => {
  const listed: Offer = { retailer: 'OP', price: 50, inStock: true, basis: 'list', asOf: '2026-10-01' };
  setPrice(t, [listed], [['2026-10-06', 70], ['2026-10-25', 60]]);
  assert.ok(figures(chartOf(ar15, { handguard: MOVER })).every((price) => price === 50));
  // priceOn's floor would read the out-of-stock estimate here; the chart reads the live figures only.
  setPrice(t, [...liveOffer(100), { retailer: 'BRN', price: 80, inStock: false }], [['2026-10-06', 110], ['2026-10-25', 100]], OTHER);
  assert.deepEqual(figures(chartOf(ar15, { grip: OTHER })), [110, 100, 100]);
});

test('the chart ends on the card\'s total for every shape a saved build can take', (t) => {
  const check = (p: Platform, sel: Selection, name: string) => {
    const build = toBuild(p, sel);
    const skip = ownedOf(sel).owned;
    assert.equal(endOf(totalSeries(totalParts(p, build, skip), CHART_FROM)), totalOf(p, build, skip), name);
  };
  for (const fb of FEATURED) {
    check(fb.platform, fb.selection, fb.id);
    const [slot] = Object.keys(fb.selection);
    check(fb.platform, { ...fb.selection, ['+' + slot]: 'own' }, `${fb.id} with one part owned`);
    // Stored under a slot this platform doesn't have: the card's total skips it, so the chart must too.
    check(fb.platform, { ...fb.selection, retired: fb.selection[slot] }, `${fb.id} with a retired slot`);
  }
  // A part with no price, a paused store's part, and a part the builder has their own of.
  const hg = baseSelection(ar15);
  check(ar15, { ...hg, handguard: 'ar-hg-mi9' }, 'no price');
  const paused = ar15.parts.find((x) => x.pausedThrough && bestOffer(x))!;
  check(ar15, { ...hg, [paused.slot]: paused.id }, paused.id);
  check(ar15, { ...hg, '+optic': 'other' }, 'their own part');
  // A live part whose last history point isn't today's price still ends on the price shown.
  setPrice(t, liveOffer(100), [['2026-10-06', 90]]);
  assert.equal(endOf(chartOf(ar15, { handguard: MOVER })), 100);
});

test('the saved card shows the same figure at the end of its chart and in its total', (t) => {
  setPrice(t, estimateOffer(395), [['2026-10-09', 312.49]], 'hc-slide-tp', hellcat);
  setPrice(t, liveOffer(20), undefined, 'hc-mag-11', hellcat);
  const s: SavedBuild = { id: 's', name: 'N', platform: 'hellcat', selection: HC_SLIDE, prices: { 'hc-mag-11': 20 }, savedAt: '2026-10-20T12:00:00Z' };
  const html = strip(renderToStaticMarkup(createElement(SavedPage, { saved: [s], alerts: null, onOpen: noop, onRename: noop, onDuplicate: noop, onDelete: noop, onCopyLink: noop, onCompare: noop, onCompareAll: noop, onStart: noop, onBrowse: noop })));
  assert.ok(html.includes('$415.00 → <b>$415.00</b>'), 'the chart reads the shown prices');
  assert.ok(html.includes('<span class="amt big">$415.00'), 'the card reads the same');
  assert.doesNotMatch(html, /\$332\.49/);
});

test('an all-zero series draws flat, with no NaN in the drawing', () => {
  const html = renderToStaticMarkup(createElement(PriceChart, { points: [[CHART_FROM, 0], [CHART_TO, 0]], label: 'L' }));
  assert.match(html, /class="price-chart flat"/);
  assert.doesNotMatch(html, /NaN/);
});

test('the builder row writes its non-breaking space as an escape, so it shows in the source', () => {
  const src = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.ok(src.includes('`\\u00a0· ${label}`'));
  assert.ok(!src.includes(String.fromCharCode(0xa0)));
});

test('the picker draws a part\'s price chart only while its shown price is live, never under an estimate', (t) => {
  const chart = /class="price-chart/;
  const SERIES: [string, number][] = [['2026-10-09', 312.49], ['2026-11-20', 290]];
  // A live best price with history: the chart, as before.
  setPrice(t, liveOffer(280), SERIES);
  assert.equal(hasHistory(part(ar15, MOVER)), true);
  assert.match(candidate(part(ar15, MOVER)), chart, 'live');
  // The same history under an estimate: the chart would end at the old live low, not the price shown, so there is none.
  setPrice(t, estimateOffer(395), SERIES);
  assert.equal(hasHistory(part(ar15, MOVER)), true);
  assert.doesNotMatch(candidate(part(ar15, MOVER)), chart, 'estimate only');
  // A cheaper estimate beside a live price is the price shown: no chart either.
  setPrice(t, [...liveOffer(300), { retailer: 'BRN', price: 250, inStock: true }], SERIES);
  assert.equal(isEstimate(bestOffer(part(ar15, MOVER))!), true);
  assert.doesNotMatch(candidate(part(ar15, MOVER)), chart, 'cheaper estimate');
  // A live price cheaper than the estimate beside it is shown, with its chart.
  setPrice(t, [...liveOffer(240), { retailer: 'BRN', price: 250, inStock: true }], SERIES);
  assert.match(candidate(part(ar15, MOVER)), chart, 'cheaper live');
  // A dated List Price or Factory Part is checked by hand, not an estimate: it keeps its chart, though the nightly job never read it.
  for (const [offer, why] of [[LIST, 'list price'], [FACTORY_DATED, 'dated factory part']] as const) {
    setPrice(t, [offer], SERIES);
    const best = bestOffer(part(ar15, MOVER))!;
    assert.ok(!best.checkedAt && best.asOf && !isEstimate(best), why);
    assert.match(candidate(part(ar15, MOVER)), chart, why);
  }
});

test('a build with no live part draws as flat data', (t) => {
  setPrice(t, estimateOffer(395), [['2026-10-09', 312.49]], 'hc-slide-tp', hellcat);
  setPrice(t, estimateOffer(20), undefined, 'hc-mag-11', hellcat);
  const points = chartOf(hellcat, HC_SLIDE);
  assert.deepEqual(figures(points), [415, 415]);
  assert.match(renderToStaticMarkup(createElement(PriceChart, { points, label: 'L' })), /class="price-chart flat"/);
});

test('a starter chip that wraps is left-aligned on a phone, and only on a phone', () => {
  const css = readFileSync('src/styles.css', 'utf8');
  assert.match(css, /@media \(max-width: 479px\) \{ \.bp-toolbar \.chip \{ text-align: left; \} \}/);
  // Nothing outside that one rule sets the chips' alignment, so wider screens stay as they were.
  assert.equal(css.split(/\.bp-toolbar \.chip \{[^}]*text-align/).length - 1, 1);
});

test('each total shows the estimate note exactly when it has an estimate', () => {
  const sel = baseSelection(ar15);
  const est = allPriced([SAMPLE]);
  const n = estimatedOf(est, toBuild(est, sel));
  assert.ok(n > 1);
  // Dock: beside the no-price note, and nothing when there's nothing to say.
  const dock = (estimates?: string) => strip(renderToStaticMarkup(createElement(Dock, { total: 100, status: { cls: 'ok', text: 'x' }, toBuy: false, noPrice: '1 part has no price', estimates, legal: false })));
  const dockHtml = dock(estimateNote(4));
  assert.match(dockHtml, /<span class="dock-lead">\$100\.00<small> ·<\/small><\/span> <small class="dock-note">4 prices are estimates ·<\/small> <small class="dock-note">1 part has no price<\/small>/);
  // Same text as ever, and a separator never leads a piece that can wrap to a new line.
  assert.ok(dockHtml.replace(/<[^>]*>/g, '').includes('$100.00 · 4 prices are estimates · 1 part has no price'));
  assert.doesNotMatch(dockHtml, /class="dock-note">\s*·/);
  assert.doesNotMatch(renderToStaticMarkup(createElement(Dock, { total: 100, status: { cls: 'ok', text: 'x' }, toBuy: true, noPrice: '', legal: false })), /·/);
  assert.doesNotMatch(dock(), EST_NOTE);
  assert.doesNotMatch(dock(''), EST_NOTE);
  // Chips, on a made-up catalog and on every real starter build.
  const chip = (p: Platform, s: Selection) => strip(renderToStaticMarkup(createElement(ChipTotal, { platform: p, sel: s })));
  assert.match(chip(est, sel), new RegExp(`<span class="chip-tag">${n} prices are estimates</span>`));
  assert.doesNotMatch(chip(allPriced([LIVE]), sel), EST_NOTE);
  for (const fb of FEATURED) {
    const k = estimatedOf(fb.platform, toBuild(fb.platform, fb.selection));
    const html = chip(fb.platform, fb.selection);
    if (k) assert.ok(html.includes(`<span class="chip-tag">${estimateNote(k)}</span>`), fb.id);
    else assert.doesNotMatch(html, EST_NOTE, fb.id);
    // Saved and community build cards, the same.
    const card = strip(renderToStaticMarkup(createElement(BuildCard, { platformId: fb.platform.id, selection: fb.selection, title: 'T', meta: 'M', actions: null })));
    if (k) assert.ok(card.includes(`<small class="to-buy"> · ${estimateNote(k)}</small>`), fb.id);
    else assert.doesNotMatch(card, EST_NOTE, fb.id);
  }
  // Home tiles.
  const home = strip(renderToStaticMarkup(createElement(HomePage, { onPick: noop, onStart: noop, onBrowse: noop })));
  for (const p of PLATFORMS) {
    const budget = toBuild(p, presetSelection(p, 'budget'));
    const k = estimatedOf(p, budget);
    const np = noPriceNote(unpricedOf(p, budget));
    assert.ok(home.includes(`Starter builds from <b>${money(totalOf(p, budget))}</b>${k ? ` · ${estimateNote(k)}` : ''}${np ? ` · ${np}` : ''}</span>`), p.id);
  }
  // Compare: the rows, the part cells, and the dropdown. The owned case has its own test below.
  const fb = FEATURED.find((x) => x.platform.id === 'ar15' && x.tier === 'budget')!;
  const compare = (a: Selection, b: Selection) => strip(renderToStaticMarkup(createElement(ComparePage, {
    items: [{ kind: 'A', name: 'A', platform: 'ar15', selection: a }, { kind: 'B', name: 'B', platform: 'ar15', selection: b }], onSet: noop, saved: [], current: null, lastPlatform: 'ar15', onOpen: noop,
  })));
  const facts = (s: Selection) => totalNotes(estimateNote(estimatedOf(ar15, toBuild(ar15, s), ownedOf(s).owned)), noPriceNote(unpricedOf(ar15, toBuild(ar15, s), ownedOf(s).owned)));
  const a = fb.selection;
  const k = estimatedOf(ar15, toBuild(ar15, a));
  const html = compare(a, a);
  if (facts(a)) assert.ok(html.includes(`<small class="dim">${facts(a)}</small>`));
  if (k) assert.equal(html.split('<small class="to-buy"> Estimate</small>').length - 1, 2 * k);
  else assert.doesNotMatch(html, /to-buy"> Estimate/);
  const chooser = strip(renderToStaticMarkup(createElement(ComparePage, { items: [null, null], onSet: noop, saved: [], current: null, lastPlatform: 'ar15', onOpen: noop })));
  for (const x of FEATURED.filter((f) => f.platform.id === 'ar15')) {
    const b = toBuild(ar15, x.selection);
    const notes = totalNotes(estimateNote(estimatedOf(ar15, b)), noPriceNote(unpricedOf(ar15, b)));
    assert.ok(chooser.includes(`${ar15.name} · ${money(totalOf(ar15, b))}${notes ? ` (${notes})` : ''}`), x.id);
  }
});

test('an owned part drops out of the estimate count on Compare and build cards', () => {
  const fb = FEATURED.find((x) => x.platform.id === 'ar15' && x.tier === 'budget')!;
  const est = ar15.parts.find((x) => bestOffer(x) && isEstimate(bestOffer(x)!))!;
  assert.ok(est, 'a real estimate to own');
  const plain: Selection = { ...fb.selection, [est.slot]: est.id };
  const sel: Selection = { ...plain, ['+' + est.slot]: 'own' };
  const build = toBuild(ar15, sel);
  const { owned } = ownedOf(sel);
  assert.deepEqual([...owned], [est.slot]);
  const whole = estimatedOf(ar15, build);
  const left = estimatedOf(ar15, build, owned);
  assert.equal(left, whole - 1);

  const html = strip(renderToStaticMarkup(createElement(ComparePage, {
    items: [{ kind: 'A', name: 'A', platform: 'ar15', selection: sel }, { kind: 'B', name: 'B', platform: 'ar15', selection: plain }], onSet: noop, saved: [], current: null, lastPlatform: 'ar15', onOpen: noop,
  })));
  assert.match(html, /Left to Buy/);
  assert.ok(html.includes('You Own It'));
  assert.ok(html.includes(money(totalOf(ar15, build, owned))));
  // One side's owned part shows no Estimate tag; the other side still does.
  assert.equal(html.split('<small class="to-buy"> Estimate</small>').length - 1, left + whole);
  const facts = totalNotes(estimateNote(left), noPriceNote(unpricedOf(ar15, build, owned)));
  if (facts) assert.ok(html.includes(`<small class="dim">${facts}</small>`));

  const card = strip(renderToStaticMarkup(createElement(BuildCard, { platformId: 'ar15', selection: sel, title: 'T', meta: 'M', actions: null })));
  assert.ok(card.includes(`${money(totalOf(ar15, build, owned))}<small class="to-buy"> to buy</small>`));
  if (left) assert.ok(card.includes(`<small class="to-buy"> · ${estimateNote(left)}</small>`));
  else assert.doesNotMatch(card, EST_NOTE);
  assert.ok(!card.includes(`<small class="to-buy"> · ${estimateNote(whole)}</small>`));
});

test('the builder hands the estimate note to the dock and the drawing title, and the layout keeps it on screen', () => {
  const src = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.match(src, /<Dock [^>]*\bestimates=\{estimates\}/);
  assert.match(src, /<figcaption[\s\S]*?<b title=\{totalNotes\(estimates, noPrice\) \|\| undefined\}>\{money\(total\)\}<\/b>[\s\S]*?<\/figcaption>/);
  const css = readFileSync('src/styles.css', 'utf8');
  assert.match(css, /\.bp-toolbar \.chip \{ white-space: normal;/);
  assert.match(css, /\.chip-amt, \.chip-tag \{ white-space: nowrap; \}/);
  assert.match(css, /\.dock-lead, \.dock-note \{ display: inline-block; \}/);
  assert.match(css, /@media \(min-width: 600px\) and \(max-width: 979px\) \{[^}]*\.parts-head, \.part-row \{ grid-template-columns: 34px minmax\(0, 1fr\) 130px 96px; \}/);
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.ok(app.includes('<>Estimated prices</>'));
  assert.doesNotMatch(app, /Sample prices/);
});

test('the one-store table says its cart has estimates, and its note is the approved wording', () => {
  const sel = { barrel: baseSelection(ar15).barrel, trigger: baseSelection(ar15).trigger };
  const html = (p: Platform) => strip(summaryHtml(p, sel));
  assert.match(html(allPriced([SAMPLE])), /Brownells<small class="to-buy"> Includes estimates<\/small>/);
  assert.doesNotMatch(html(allPriced([LIVE])), /Includes estimates/);
  // React writes the apostrophe in "doesn't" as &#x27; in the markup.
  assert.match(html(allPriced([LIVE])), /Fewer shipments can beat a lower parts total\. Leaves out parts the store doesn&#x27;t list or that are marked out of stock\. Estimates are included and marked\./);
  assert.doesNotMatch(html(allPriced([LIVE])), /Leaves out parts that are out of stock or not checked/);
  assert.doesNotMatch(html(allPriced([LIVE])), /Leaves out parts shown as out of stock/);
  assert.doesNotMatch(html(allPriced([LIVE])), /In-stock parts only/);
});

test('a platform name takes "a" or "an" by how it is said, in the starter blurbs and the platform pages', () => {
  const SAID: [string, string, string][] = [
    ['AR-15', 'an AR-15', 'An AR-15'], ['AR-9', 'an AR-9', 'An AR-9'], ['AR-10', 'an AR-10', 'An AR-10'],
    ['S&W M&P 2.0', 'an S&W M&P 2.0', 'An S&W M&P 2.0'],
    ['Sig P320', 'a Sig P320', 'A Sig P320'], ['Sig P365', 'a Sig P365', 'A Sig P365'], ['Springfield Hellcat', 'a Springfield Hellcat', 'A Springfield Hellcat'],
    ['Glock 19', 'a Glock 19', 'A Glock 19'], ['Glock 17 / 19 / 19X / 26 / 34 / 45 / 47', 'a Glock 17 / 19 / 19X / 26 / 34 / 45 / 47', 'A Glock 17 / 19 / 19X / 26 / 34 / 45 / 47'],
    ['Glock 43X / 48', 'a Glock 43X / 48', 'A Glock 43X / 48'], ['Glock 20 / 21', 'a Glock 20 / 21', 'A Glock 20 / 21'],
  ];
  for (const [name, mid, start] of SAID) {
    assert.equal(nameWithArticle(name), mid);
    assert.equal(nameWithArticle(name, true), start);
  }
  // Every name the site says this way is one of these kinds: the AR names and S&W are read letter by letter, the rest as words.
  const an = (name: string) => /^(AR-\d+$|S&W )/.test(name);
  const names = new Set([...PAGE_VIEWS.map((v) => v.name), ...FEATURED.map((fb) => fb.name.slice(TIER_LABEL[fb.tier].length + 1))]);
  for (const name of names) {
    assert.match(name, /^(AR-\d+$|S&W |Glock |Sig |Springfield )/, name);
    assert.equal(nameWithArticle(name), `${an(name) ? 'an' : 'a'} ${name}`, name);
  }
  for (const p of PLATFORMS) assert.ok(names.has(p.name), p.id);
  // The three starter blurbs, for every platform and model.
  for (const fb of FEATURED) {
    const name = fb.name.slice(TIER_LABEL[fb.tier].length + 1);
    const [mid, start] = an(name) ? ['an', 'An'] : ['a', 'A'];
    assert.equal(fb.summary, {
      budget: `The lowest total for ${mid} ${name} that still runs reliably. Proven parts, no extras.`,
      value: `Spends where it counts on ${mid} ${name}: barrel, trigger and sighting. The build most people should start from.`,
      premium: `Top-tier parts throughout. ${start} ${name} set up for duty use or competition.`,
    }[fb.tier], fb.id);
    assert.doesNotMatch(fb.summary, /\b[Aa] (AR-|S&W)|\b[Aa]n (Glock|Sig|Springfield)/, fb.id);
  }
  const blurb = (id: string) => FEATURED.find((fb) => fb.id === id)!.summary;
  assert.equal(blurb('ar15-budget'), 'The lowest total for an AR-15 that still runs reliably. Proven parts, no extras.');
  assert.equal(blurb('ar15-premium'), 'Top-tier parts throughout. An AR-15 set up for duty use or competition.');
  assert.equal(blurb('mp2-value'), 'Spends where it counts on an S&W M&P 2.0: barrel, trigger and sighting. The build most people should start from.');
  assert.equal(blurb('p320-premium'), 'Top-tier parts throughout. A Sig P320 set up for duty use or competition.');
  // The platform pages' description, as search results show it.
  for (const v of PAGE_VIEWS) {
    const html = platformPage(v);
    assert.ok(html.includes(`<meta name="description" content="Plan ${an(v.name) ? 'an' : 'a'} ${htmlEsc(v.name)} build part by part. `), v.pageId);
    assert.doesNotMatch(html, /Plan a (AR-|S&amp;W)|Plan an (Glock|Sig|Springfield)/, v.pageId);
  }
  assert.ok(platformPage(PAGE_VIEWS.find((v) => v.pageId === 'ar15')!).includes('<meta name="description" content="Plan an AR-15 build part by part. '));
});

test('every platform page marks estimates exactly where it has them, and keeps the no-price wording in place', () => {
  const tierParts = (v: (typeof PAGE_VIEWS)[number], tier: 'budget' | 'value' | 'premium') => Object.values(presetSelection(v, tier)).map((id) => v.parts.find((x) => x.id === id));
  let some = 0;
  for (const v of PAGE_VIEWS) {
    const html = platformPage(v);
    const tiers = (['budget', 'value', 'premium'] as const).map((t) => estimatedCount(tierParts(v, t)));
    // Starter cards: a span of its own, right after the card's text.
    assert.equal(html.match(/<\/span><span>\d+ prices? (?:is an estimate|are estimates)<\/span><\/a>/g)?.length ?? 0, tiers.filter(Boolean).length, v.pageId);
    tiers.forEach((k) => { if (k) assert.ok(html.includes(`<span>${estimateNote(k)}</span></a>`), v.pageId); });
    // The lede after its full stop, and the meta description.
    const lede = html.match(/every part already fits, from [^<]*?\.( \d+ prices? (?:is an estimate|are estimates)\.)? Open one in the builder/);
    assert.ok(lede, v.pageId);
    assert.equal(lede[1] ?? '', tiers[0] ? ` ${estimateNote(tiers[0])}.` : '', v.pageId);
    assert.equal(html.includes('Some prices are estimates.'), tiers[0] > 0, v.pageId);
    // Slot ranges.
    const slots = v.slots.filter((s) => { const ps = v.parts.filter((p) => p.slot === s.id); return ps.some((p) => bestOffer(p)) && estimatedCount(ps) > 0; });
    assert.equal(html.match(/, some estimated\./g)?.length ?? 0, slots.length, v.pageId);
    // The starter parts list: one mark per estimate across the three lists.
    assert.equal(html.match(/<\/b> <span class="muted">\(estimate\)<\/span><\/li>/g)?.length ?? 0, tiers.reduce((a, b) => a + b, 0), v.pageId);
    // Page intro.
    assert.ok(html.includes('with the lowest price we list'), v.pageId);
    assert.doesNotMatch(html, /lowest price we found/, v.pageId);
    assert.match(html, /\. Estimates are marked\. The builder checks/, v.pageId);
    assert.doesNotMatch(html, /sample price/i, v.pageId);
    some += tiers[0];
  }
  assert.ok(some > 0, 'some page has an estimate tonight');
  // The no-price note still closes the card's first span, with the estimate after it.
  const view = PAGE_VIEWS.find((v) => v.pageId === 'ar15')!;
  const budget = Object.values(presetSelection(view, 'budget'));
  const est = { ...view, parts: view.parts.map((x) => (x.id === budget[0] ? { ...x, offers: [] } : budget.includes(x.id) ? { ...x, offers: [SAMPLE] } : x)) };
  const html = platformPage(est);
  assert.ok(html.includes(`· 1 part has no price</span><span>${estimateNote(budget.length - 1)}</span></a>`));
  assert.ok(html.includes(`(1 part has no price). ${estimateNote(budget.length - 1)}. Open one`));
  // A live part gets no marks; a static price reads "(estimate)", and "factory part, estimated" stays.
  const live = { ...view, parts: view.parts.map((x) => ({ ...x, offers: [LIVE] })) };
  const clean = platformPage(live);
  assert.doesNotMatch(clean, EST_NOTE);
  assert.doesNotMatch(clean, /some estimated|\(estimate\)|Some prices are estimates/);
  const sample = platformPage({ ...view, parts: view.parts.map((x) => ({ ...x, offers: [SAMPLE] })) });
  assert.match(sample, /<span class="muted">\(estimate\)<\/span><\/p>/);
  const factory = platformPage({ ...view, parts: view.parts.map((x) => ({ ...x, offers: [FACTORY_UNDATED] })) });
  assert.match(factory, /\(factory part, estimated\)/);
});

test('guide pages say estimates are marked, on the lowest price we list', () => {
  const g = GUIDES.find((x) => x.picks.length)!;
  assert.match(guidePage(g), /with the lowest price we list[^<]*\. Estimates are marked\.<\/p>/);
});

test('the price index lists its estimates beside the parts, whose entries stay two items', () => {
  const index = priceIndex(PLATFORMS);
  for (const p of PLATFORMS) {
    const entry = index.platforms[p.id];
    assert.deepEqual([...entry.estimates].sort(), [...new Set(p.parts.filter((x) => { const o = bestOffer(x); return o && isEstimate(o); }).map((x) => x.id))].sort(), p.id);
    assert.equal(new Set(entry.estimates).size, entry.estimates.length, p.id);
    for (const id of entry.estimates) assert.ok(entry.parts[id], `${p.id}/${id} is priced`);
    for (const tuple of Object.values(entry.parts)) assert.equal(tuple.length, 2, p.id);
  }
  const vg6 = part(ar15, 'ar-mz-vg6');
  const tiny = { ...ar15, id: 'tiny', parts: [{ ...vg6, offers: [SAMPLE] }, { ...vg6, id: 'live', offers: [LIVE] }, { ...vg6, id: 'none', offers: [] }, { ...vg6, id: 'fac', offers: [FACTORY_UNDATED] }, { ...vg6, id: 'lst', offers: [LIST] }] };
  assert.deepEqual(priceIndex([tiny]).platforms.tiny.estimates, ['ar-mz-vg6', 'fac']);
});

test('a community card total says WITH ESTIMATES when it has any', () => {
  const sel = baseSelection(ar15);
  const est = allPriced([SAMPLE]);
  assert.equal(cardTotalWords(est, toBuild(est, sel)), 'WITH ESTIMATES');
  const live = allPriced([LIVE]);
  assert.equal(cardTotalWords(live, toBuild(live, sel)), 'BEST-PRICE TOTAL');
  const og = readFileSync('scripts/og-cards.tsx', 'utf8');
  assert.match(og, /function buildCard\([^)]*\) \{[\s\S]*?cardTotalWords\(platform, build\)/);
  assert.doesNotMatch(og, /BEST-PRICE TOTAL/);
});

/** Owner-approved wording (2026-10-31). */
const FAQ_PRICES = "We check retailer and maker sites every night where they allow it. Some stores we only link to, without checking their prices, so those parts stay marked Estimate: a rough figure of ours, not the store's current price. List Price and dated Factory Part prices were checked by hand on that date, and undated Factory Part prices are estimates too, so always confirm the price at the retailer.";
const FAQ_RETAILERS = "Some retailers don't allow automated price checks, and we respect that. We link to some of them without checking prices, and leave others out. We add retailers when we can.";
const FOOTER_PRICES = 'Prices marked Estimate are rough figures, not current store prices, List Price and dated Factory Part prices were checked by hand on that date, and undated Factory Part prices are also estimates; always confirm the price and fit with the retailer and the maker.';
const APP_PRICES = 'Prices marked Estimate are rough figures, not current store prices. List Price and dated Factory Part prices were checked by hand on that date; undated Factory Part prices are also estimates. A From price is a holster before its light option. Always confirm the price at the retailer.';
const SAVED_LEDE = 'Builds are saved in this browser. We check prices every night at the stores we track, and each build shows what changed since you saved it. Use Copy Link to open one on another device or send it to someone.';

test('the FAQ, footers and page text keep the approved estimate wording', () => {
  const faq = indexPage();
  // The FAQ's structured data carries the raw answers, so the exact text is checked there.
  assert.ok(faq.includes(FAQ_PRICES), 'prices answer');
  assert.ok(faq.includes(FAQ_RETAILERS), 'retailers answer');
  for (const page of [faq, platformPage(PAGE_VIEWS[0]), guidePage(GUIDES[0])]) assert.ok(page.includes(FOOTER_PRICES), 'footer');
  assert.ok(readFileSync('src/App.tsx', 'utf8').includes(APP_PRICES), 'app footer');
  const saved = strip(renderToStaticMarkup(createElement(SavedPage, { saved: [], alerts: null, onOpen: noop, onRename: noop, onDuplicate: noop, onDelete: noop, onCopyLink: noop, onCompare: noop, onCompareAll: noop, onStart: noop, onBrowse: noop })));
  assert.ok(saved.includes(SAVED_LEDE), 'saved page');
  const home = strip(renderToStaticMarkup(createElement(HomePage, { onPick: noop, onStart: noop, onBrowse: noop }))).replace(/&#x27;/g, "'");
  assert.ok(home.includes("See each part's price at every retailer we list, save the build"), 'home');
  for (const page of [faq, platformPage(PAGE_VIEWS[0])]) assert.doesNotMatch(page, /Prices marked Sample/);
  assert.doesNotMatch(readFileSync('src/App.tsx', 'utf8'), /Prices marked Sample/);
  assert.ok(ar15.parts.some((x) => x.pick?.note === 'Reliable carbine-gas barrel for a tight budget.'));
  assert.ok(platform('ar10').parts.some((x) => x.pick?.note === 'Complete kit for a tight budget.'));
  assert.ok(!everyPart().some((x) => /at the lowest price/.test(x.pick?.note ?? '')));
});

test('no structured data on the home page or the static pages states a price', () => {
  const blocks = (html: string) => [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map((m) => m[1]);
  const home = blocks(readFileSync('index.html', 'utf8'));
  assert.ok(home.length > 0);
  for (const page of [...home, ...PAGE_VIEWS.flatMap((v) => blocks(platformPage(v)))]) {
    assert.doesNotMatch(page, /\$\s?\d/);
    assert.doesNotMatch(page, /"(?:price|lowPrice|highPrice|priceCurrency|offers)"\s*:/);
  }
});

/* ------------------------------------------------------------------ store links and unknown retailer ids */

// The contract for every link out to a store. Later affiliate work changes these tests on purpose or not at all.
const UTM = 'utm_source=dropinbuilds&utm_medium=referral';

test('tagged adds our name to a store link and keeps its own query string and fragment', () => {
  // A real Brownells product link: its ?sku= picks the product, so it must survive.
  const real = Object.values(RAW_LINKS).map((b) => b.BRN).find((u) => u?.includes('?sku='))!;
  assert.ok(real, 'a Brownells ?sku= link in data/sources.json');
  assert.equal(tagged(real), `${real}&${UTM}`);
  assert.equal(new URL(tagged(real)).searchParams.get('sku'), new URL(real).searchParams.get('sku'));
  assert.equal(
    tagged('https://www.brownells.com/gun-parts/rifle-parts/rifle-grips/ar-15-mod-3-gunfighter-grip/?sku=100013641'),
    `https://www.brownells.com/gun-parts/rifle-parts/rifle-grips/ar-15-mod-3-gunfighter-grip/?sku=100013641&${UTM}`,
  );
  assert.equal(tagged('https://example.com/p'), `https://example.com/p?${UTM}`);
  assert.equal(tagged('https://example.com/p?x=1#reviews'), `https://example.com/p?x=1&${UTM}#reviews`);
  assert.equal(tagged('https://example.com/p#reviews'), `https://example.com/p?${UTM}#reviews`);
  // A link that already names a source or medium ends up with ours, once.
  assert.equal(tagged('https://example.com/p?utm_source=other&a=1'), 'https://example.com/p?utm_source=dropinbuilds&a=1&utm_medium=referral');
  assert.equal(tagged('https://example.com/p?utm_medium=cpc&utm_source=a&utm_source=b'), 'https://example.com/p?utm_medium=referral&utm_source=dropinbuilds');
  // Tagging twice changes nothing more.
  assert.equal(tagged(tagged(real)), tagged(real));
  // What can't be read as a link is handed back as it came.
  for (const odd of ['', 'not a link', '/faq/', 'www.example.com/p?x=1']) assert.equal(tagged(odd), odd);
});

test('buyUrl is the product link when there is one, else the store\'s search for the part, tagged either way', () => {
  const name = 'BCM Mod 3 Grip & "Kit" 1/2';
  for (const r of Object.values(RETAILERS)) {
    assert.equal(offerUrl(r.id, name), r.search + encodeURIComponent(name), r.id);
    assert.equal(buyUrl({ retailer: r.id }, name), tagged(r.search + encodeURIComponent(name)), r.id);
    const u = new URL(buyUrl({ retailer: r.id }, name)!);
    assert.equal(u.searchParams.get('utm_source'), 'dropinbuilds', r.id);
    assert.equal(u.searchParams.get('utm_medium'), 'referral', r.id);
    assert.equal(u.origin, new URL(r.search).origin, r.id);
    // The search words reach the store whole, wherever its search address puts them.
    const key = [...new URL(r.search).searchParams.keys()].pop();
    if (r.search.endsWith(`${key}=`)) assert.equal(u.searchParams.get(key!), name, r.id);
    else assert.ok(u.pathname.endsWith(encodeURIComponent(name)), r.id);
    const page = `https://${new URL(r.search).host}/some-product?id=7`;
    assert.equal(buyUrl({ retailer: r.id, url: page }, name), `${page}&${UTM}`, r.id);
  }
  assert.equal(buyUrl({ retailer: 'BRN' }, 'Gunfighter Grip'), `https://www.brownells.com/search/?k=Gunfighter+Grip&${UTM}`);
  assert.equal(buyUrl({ retailer: 'OP' }, 'Gunfighter Grip'), `https://www.opticsplanet.com/s/Gunfighter%20Grip?${UTM}`);
  assert.equal(
    buyUrl({ retailer: 'BRN', url: 'https://www.brownells.com/gun-parts/rifle-parts/rifle-grips/ar-15-mod-3-gunfighter-grip/?sku=100013641' }, 'Gunfighter Grip'),
    `https://www.brownells.com/gun-parts/rifle-parts/rifle-grips/ar-15-mod-3-gunfighter-grip/?sku=100013641&${UTM}`,
  );
  // No affiliate parameter of any kind today: a link gains exactly the two tags above.
  for (const x of everyPart()) for (const o of x.offers) {
    const before = o.url ?? offerUrl(o.retailer, `${x.brand} ${x.name}`)!;
    const added = [...new URL(buyUrl(o, `${x.brand} ${x.name}`)!).searchParams.keys()].filter((k) => !new URL(before).searchParams.has(k));
    assert.deepEqual(added.filter((k) => k !== 'utm_source' && k !== 'utm_medium'), [], `${x.id} @ ${o.retailer}`);
  }
});

test('a retailer id that is not in RETAILERS never throws: no name lookup fails, no link is made', () => {
  for (const id of ['NOPE', '', 'brn', 'constructor', 'toString', '__proto__']) {
    assert.equal(knownRetailer(id), false, id);
    assert.equal(retailerName(id), id);
    assert.equal(offerUrl(id, 'Some Part'), undefined, id);
    assert.equal(buyUrl({ retailer: id }, 'Some Part'), undefined, id);
    // Not even with a product link: a store we can't name gets no link.
    assert.equal(buyUrl({ retailer: id, url: 'https://example.com/p' }, 'Some Part'), undefined, id);
  }
  for (const r of Object.values(RETAILERS)) {
    assert.equal(knownRetailer(r.id), true, r.id);
    assert.equal(retailerName(r.id), r.name);
  }
  // Every store name on a page goes through retailerName; nothing looks a name up directly any more.
  const files = ['src', 'src/guides'].flatMap((dir) => readdirSync(dir).filter((f) => /\.tsx?$/.test(f)).map((f) => `${dir}/${f}`));
  assert.ok(files.length > 15);
  for (const f of files) assert.doesNotMatch(readFileSync(f, 'utf8'), /RETAILERS\[[^\]]*\]\??\.(name|search)/, f);
});

test('parts() drops catalog and live offers from an unknown retailer, and notes the catalog ones for check-data', (t) => {
  // The real catalog names none (taken before any test ran).
  assert.deepEqual(CATALOG_UNKNOWN_AT_LOAD, []);
  const before = UNKNOWN_RETAILER_OFFERS.length;
  t.after(() => { UNKNOWN_RETAILER_OFFERS.length = before; });
  const [sample] = buildParts('slot', [{ id: 'no-such-part', offers: [['NOPE', 50], ['BRN', 100]] } as never]);
  assert.deepEqual(sample.offers.map((o) => [o.retailer, o.price]), [['BRN', 100]]);
  assert.deepEqual(UNKNOWN_RETAILER_OFFERS.slice(before), [{ part: 'no-such-part', retailer: 'NOPE' }]);
  // Sold only there: no offers, so no price, the same as a part only a paused store sells.
  const [only] = buildParts('slot', [{ id: 'no-such-part', offers: [['NOPE', 50]] } as never]);
  assert.deepEqual(only.offers, []);
  assert.equal(bestOffer(only), undefined);
  // A live price from an unknown store (a made-up part, in memory only) is dropped too, and the sample stays.
  const live = (PRICES_JSON as unknown as { offers: Record<string, Record<string, Offer>> }).offers;
  t.after(() => { delete live['no-such-live-part']; });
  live['no-such-live-part'] = { NOPE: { retailer: 'NOPE', price: 1, inStock: true, checkedAt: '2026-11-09T00:00:00Z' } };
  const [mixed] = buildParts('slot', [{ id: 'no-such-live-part', offers: [['BRN', 100]] } as never]);
  assert.deepEqual(mixed.offers.map((o) => [o.retailer, o.price]), [['BRN', 100]]);
  live['no-such-live-part'].BRN = { retailer: 'BRN', price: 90, inStock: true, checkedAt: '2026-11-09T00:00:00Z' };
  const [both] = buildParts('slot', [{ id: 'no-such-live-part', offers: [['BRN', 100]] } as never]);
  assert.deepEqual(both.offers.map((o) => [o.retailer, o.price]), [['BRN', 90]]);
});

test('store links keep their rel values, and an offer from an unknown retailer shows with no link', () => {
  const real = part(ar15, 'ar-mz-vg6');
  const row = (p: Part) => renderToStaticMarkup(createElement(Candidate, { part: p, open: true, issues: [], sev: 'ok', selected: false, owned: false, onChoose: () => {}, onBuyClick: () => {} }));
  // The picker's price table: sponsored noopener, and no nofollow or noreferrer.
  const links = [...row(real).matchAll(/<a [^>]*>/g)].map((m) => m[0]);
  assert.equal(links.length, real.offers.length);
  for (const o of real.offers)
    assert.ok(links.includes(`<a href="${buyUrl(o, `${real.brand} ${real.name}`)!.replace(/&/g, '&amp;')}" target="_blank" rel="sponsored noopener">`), o.retailer);
  assert.match(readFileSync('src/Picker.tsx', 'utf8'), /<a href=\{href\} target="_blank" rel="sponsored noopener" onClick=\{onBuyClick\}>/);
  // The guide and platform pages: sponsored nofollow noopener, and no noreferrer.
  const best = bestOffer(real)!;
  assert.ok(priceHtml(real).includes(` at <a href="${buyUrl(best, `${real.brand} ${real.name}`)!.replace(/&/g, '&amp;')}" rel="sponsored nofollow noopener" target="_blank">${best.url ? '' : 'Search '}${retailerName(best.retailer)}<span class="sr"> (opens in a new tab)</span></a> `));
  for (const f of ['src/Picker.tsx', 'src/guides/render.ts']) {
    const rels = [...readFileSync(f, 'utf8').matchAll(/rel="([^"]*)"/g)].map((m) => m[1]);
    assert.deepEqual(rels.filter((r) => r.includes('sponsored')), [f.endsWith('.tsx') ? 'sponsored noopener' : 'sponsored nofollow noopener'], f);
  }
  // Should an offer from an unknown store ever reach a page, its row and its price line still draw, without a link.
  const stray: Part = { ...real, offers: [{ retailer: 'NOPE', price: 50, inStock: true }] };
  const html = row(stray);
  assert.ok(html.includes('<td>NOPE</td>'));
  assert.ok(html.includes('<span class="src">NOPE'));
  assert.doesNotMatch(html, /<a /);
  assert.ok(html.includes('<td class="num"></td>'));
  const line = priceHtml(stray);
  assert.match(line, /^<p class="price"><b>[^<]+<\/b> at NOPE <span class="muted">\(estimate\)<\/span><\/p>$/);
  // With a known store beside it, only the known one links.
  const two: Part = { ...real, offers: [{ retailer: 'NOPE', price: 50, inStock: true }, { retailer: 'BRN', price: 60, inStock: true }] };
  assert.equal([...row(two).matchAll(/<a /g)].length, 1);
});

/* ------------------------------------------------------------------ where to buy (P3) */

/**
 * An AR-15 build for the Where to Buy tests, with made-up names and prices: the trigger has a live price with its own
 * product page, the grip is sold by a store the site doesn't know (and is out of stock at Brownells), the barrel is an
 * estimate, the handguard has no price, and the stock is one the builder owns.
 */
function whereToBuyFixture() {
  const at = '2026-10-30T08:00:00Z';
  const offers: Record<string, Offer[]> = {
    trigger: [{ retailer: 'FAX', price: 100, inStock: true, checkedAt: at, url: 'https://faxonfirearms.com/p/test-trigger?v=2' }, { retailer: 'BRN', price: 130, inStock: true }],
    stock: [{ retailer: 'BRN', price: 40, inStock: true }],
    grip: [{ retailer: 'NOPE', price: 20, inStock: true, checkedAt: at }, { retailer: 'BRN', price: 25, inStock: false, checkedAt: at }],
    barrel: [{ retailer: 'BRN', price: 90, inStock: true }],
    handguard: [],
  };
  const base = baseSelection(ar15);
  const platform: Platform = { ...ar15, parts: ar15.parts.map((x) => (x.id === base[x.slot] && offers[x.slot] ? { ...x, brand: 'Acme', name: `Test ${x.slot}`, offers: offers[x.slot] } : x)) };
  const sel: Selection = { ...Object.fromEntries(Object.keys(offers).map((slot) => [slot, base[slot]])), '+stock': 'own' };
  const build = toBuild(platform, sel);
  return { platform, sel, build, owned: ownedOf(sel), at: (slot: string) => build[slot]! };
}
const amp = (url: string) => url.replace(/&/g, '&amp;');
const UTM_TAIL = 'utm_source=dropinbuilds&utm_medium=referral';
/** The same build with a made-up serialized lower receiver, priced as an estimate at Brownells. */
function whereToBuyWithLower() {
  const f = whereToBuyFixture();
  const lowerId = baseSelection(ar15).lower;
  const platform: Platform = { ...f.platform, parts: f.platform.parts.map((x) => (x.id === lowerId ? { ...x, brand: 'Acme', name: 'Test lower', offers: [{ retailer: 'BRN', price: 60, inStock: true }] } : x)) };
  const sel: Selection = { ...f.sel, lower: lowerId };
  const build = toBuild(platform, sel);
  assert.equal(build.lower!.serialized, true);
  return { platform, sel, build, owned: ownedOf(sel) };
}
/** The FFL tag exactly as a parts-list row draws it. */
const FFL_TAG = '<span class="ffl" title="Serialized: ships to an FFL">FFL</span>';

test('Where to Buy lists each part still to buy with its best price and a link to that store through buyUrl', () => {
  const { platform, sel, at } = whereToBuyFixture();
  const html = strip(summaryHtml(platform, sel));
  const card = html.match(/<section class="card where-to-buy">.*?<\/section>/)?.[0] ?? '';
  assert.ok(card.includes('<h2 class="card-title">Where to Buy</h2>'), card);
  const rows = [...card.matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1]);
  const link = (o: Offer, x: Part, text: string) => `<a href="${amp(buyUrl(o, `${x.brand} ${x.name}`)!)}" target="_blank" rel="sponsored noopener">${text}<span aria-hidden="true"> ↗</span><span class="sr"> (opens in a new tab)</span></a>`;
  // In build order, the owned stock left out. A product page links to that page, a price without one to the store's
  // search; an unknown store is plain text; a part with no price shows the dash the rows show.
  assert.deepEqual(rows, [
    `<span class="buy-slot">Trigger group:</span> <span class="amt">$100.00</span> at ${link(bestOffer(at('trigger'))!, at('trigger'), 'Faxon Firearms')}`,
    '<span class="buy-slot">Pistol grip:</span> <span class="amt">$20.00</span> at NOPE',
    `<span class="buy-slot">Barrel:</span> <span class="amt">$90.00</span> at ${link(bestOffer(at('barrel'))!, at('barrel'), 'Search Brownells')}\u00a0· Estimate`,
    '<span class="buy-slot">Handguard:</span> <span class="amt dim">—</span>',
  ]);
  assert.ok(card.includes(`href="https://faxonfirearms.com/p/test-trigger?v=2&amp;${amp(UTM_TAIL)}"`));
  assert.ok(card.includes(`href="https://www.brownells.com/search/?k=Acme+Test+barrel&amp;${amp(UTM_TAIL)}"`));
  // The existing no-price note, then the owner-approved line (2026-11-27), and nothing about commissions.
  assert.ok(card.includes('<p class="buy-note no-price">1 part has no price</p><p class="buy-note">Always confirm the price at the retailer.</p>'), card);
  assert.equal(BuyList.CONFIRM_PRICE_NOTE, 'Always confirm the price at the retailer.');
  assert.equal(BuyList.WHERE_TO_BUY_TITLE, 'Where to Buy');
  assert.doesNotMatch(card, /affiliate|commission|sponsor(?!ed noopener)/i);
  // The card sits just before the one-store card, and a build with nothing to buy has neither.
  assert.match(html, /<\/section><section class="card"><h2 class="card-title">Buy It All from One Store<\/h2>/);
  assert.ok(html.indexOf('Where to Buy') < html.indexOf('Buy It All from One Store'));
  const allOwned = strip(summaryHtml(platform, { stock: sel.stock, '+stock': 'own' }));
  assert.doesNotMatch(allOwned, /Where to Buy|Buy It All/);
  // The rows helper is what the card draws: every part to buy on a real build, in slot order.
  const real = baseSelection(ar15);
  const realRows = BuyList.buyRows(ar15, toBuild(ar15, real), ownedOf(real));
  assert.deepEqual(realRows.map((r: { slot: { id: string } }) => r.slot.id), ar15.slots.filter((s) => real[s.id]).map((s) => s.id));
  for (const r of realRows) assert.equal(r.offer, bestOffer(r.part), r.part.id);
  const realCard = strip(summaryHtml(ar15, real)).match(/<section class="card where-to-buy">.*?<\/section>/)![0];
  for (const r of realRows) if (r.offer) assert.ok(realCard.includes(link(r.offer, r.part, `${r.offer.url ? '' : 'Search '}${retailerName(r.offer.retailer)}`)), r.part.id);
  assert.equal([...realCard.matchAll(/<a /g)].length, realRows.filter((r: { offer?: Offer }) => r.offer).length);

  // A serialized part carries the FFL tag the parts-list row gives it, by its slot name; no other row has one.
  const lower = whereToBuyWithLower();
  const { issues, states } = statesFor(lower.platform, lower.build);
  const list = strip(renderToStaticMarkup(createElement(PartsList, { platform: lower.platform, build: lower.build, issues, states, hover: null, onHover: noop, onOpen: noop, onRemove: noop, mounts: {}, onMount: noop, owned: lower.owned, onToggleOwn: noop })));
  assert.ok(list.includes(`Test lower</span>${FFL_TAG}`), 'the parts-list row');
  assert.equal(list.split(FFL_TAG).length - 1, 1);
  const lowerRows = [...strip(summaryHtml(lower.platform, lower.sel)).match(/<section class="card where-to-buy">.*?<\/section>/)![0].matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1]);
  assert.equal(lowerRows.length, 5);
  assert.ok(lowerRows[0].startsWith(`<span class="buy-slot">Stripped lower receiver:</span>${FFL_TAG} <span class="amt">$60.00</span> at <a `), lowerRows[0]);
  assert.deepEqual(lowerRows.slice(1), rows);
  assert.equal(lowerRows.join('').split('class="ffl"').length - 1, 1);
  // A real build: the tag is on exactly the serialized parts' rows.
  const realLis = [...realCard.matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1]);
  assert.deepEqual(realLis.map((li) => li.includes(FFL_TAG)), realRows.map((r: { part: Part }) => !!r.part.serialized));
  assert.ok(realRows.some((r: { part: Part }) => r.part.serialized));
  // One piece draws the tag in all three places.
  const src = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.equal(src.match(/className="ffl"/g)?.length, 1);
  assert.equal(src.match(/Serialized: ships to an FFL/g)?.length, 1);
  assert.equal(src.match(/<FflTag part=\{part\} \/>/g)?.length, 3);
  // Each row's link counts the click, like the parts-list rows'. The whole line, with the Out of Stock tag after the label.
  assert.ok(src.includes("{offer ? <><span className=\"amt\">{money(offer.price)}</span> at <StoreLink offer={offer} part={part} onBuyClick={onBuyClick} />{label ? `\\u00a0· ${label}` : ''}<OutOfStockTag offer={offer} /></> : <span className=\"amt dim\">—</span>}"));
});

test('each parts-list row links its store name the same way, and an owned or unknown-store row has no link', () => {
  const { platform, sel, at } = whereToBuyFixture();
  const build = toBuild(platform, sel);
  const { issues, states } = statesFor(platform, build);
  const list = strip(renderToStaticMarkup(createElement(PartsList, { platform, build, issues, states, hover: null, onHover: noop, onOpen: noop, onRemove: noop, mounts: {}, onMount: noop, owned: ownedOf(sel), onToggleOwn: noop, onBuyClick: noop })));
  const link = (slot: string, text: string) => `<a href="${amp(buyUrl(bestOffer(at(slot))!, `${at(slot).brand} ${at(slot).name}`)!)}" target="_blank" rel="sponsored noopener">${text}<span aria-hidden="true"> ↗</span><span class="sr"> (opens in a new tab)</span></a>`;
  assert.ok(list.includes(`<span class="amt">$100.00</span><span class="src">${link('trigger', 'Faxon Firearms')}</span>`), list);
  assert.ok(list.includes(`<span class="amt">$90.00</span><span class="src">${link('barrel', 'Search Brownells')}\u00a0· Estimate</span>`));
  assert.ok(list.includes('<span class="amt">$20.00</span><span class="src">NOPE</span>'));
  assert.equal([...list.matchAll(/<a /g)].length, 2);
  // The link is never inside the row's own button.
  assert.doesNotMatch(list, /<button class="part-main" id="row-open-[^"]+">(?:(?!<\/button>).)*<a /);
  // Every builder link counts the click for an open community build, like the picker's links.
  const src = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.match(src, /<a href=\{href\} target="_blank" rel="sponsored noopener" onClick=\{onBuyClick\}>/);
  assert.equal([...src.matchAll(/rel="([^"]*)"/g)].filter((m) => m[1].includes('sponsored')).length, 1);
  assert.match(src, /<PartsList [^>]*\n?[^>]*\bonBuyClick=\{onBuyClick\}/);
  // The Summary element itself, so the Picker's own onBuyClick further down can't stand in for it.
  assert.ok(builderSummaryTag(src).includes(' onBuyClick={onBuyClick} '), builderSummaryTag(src));
  assert.ok(src.includes("<span className=\"src\">{part && <StoreLink offer={offer} part={part} onBuyClick={onBuyClick} />}{label ? `\\u00a0· ${label}` : ''}<OutOfStockTag offer={offer} /></span>{part && <ChangeChip part={part} />}</> : <span className=\"amt dim\">—</span>}"));
  // The page's own prop reaches four places: the parts list, the summary, the picker, and nothing else.
  assert.equal(src.match(/onBuyClick=\{onBuyClick\}/g)?.length, 3 + 4, 'PartsList, Summary and Picker; the link itself, the row, the card and the cart');
  assert.equal(src.match(/<StoreLink /g)?.length, 3);
});

/* ------------------------------------------------------------------ out of stock (PR B, 2026-12-10) */

/** The Where to Buy build with its pistol grip priced by this one offer alone. */
function stockFixture(offer: Offer) {
  const f = whereToBuyFixture();
  const gripId = f.at('grip').id;
  const platform: Platform = { ...f.platform, parts: f.platform.parts.map((x) => (x.id === gripId ? { ...x, offers: [offer] } : x)) };
  const build = toBuild(platform, f.sel);
  return { platform, sel: f.sel, build, owned: ownedOf(f.sel), grip: build.grip! };
}
/** The four places a part's best price shows outside the picker: its parts-list row, its Where to Buy row, its Compare cell and its platform-page price line. */
function stockSurfaces(offer: Offer) {
  const { platform, sel, build, owned, grip } = stockFixture(offer);
  const { issues, states } = statesFor(platform, build);
  const list = strip(renderToStaticMarkup(createElement(PartsList, { platform, build, issues, states, hover: null, onHover: noop, onOpen: noop, onRemove: noop, mounts: {}, onMount: noop, owned, onToggleOwn: noop, onBuyClick: noop })));
  const row = list.match(/<li class="part-row[^"]*"[^>]*><span class="part-no">\d+<\/span><button class="part-main" id="row-open-grip"><span class="part-slot">Pistol grip.*?<\/li>/)![0];
  const card = strip(summaryHtml(platform, sel)).match(/<section class="card where-to-buy">.*?<\/section>/)![0];
  const buy = [...card.matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1]).find((li) => li.startsWith('<span class="buy-slot">Pistol grip:</span>'))!;
  // Compare draws the real catalog, so the real part's offers are swapped for this one while it draws, and put back.
  const real = part(ar15, grip.id);
  const kept = real.offers;
  real.offers = [offer];
  let cmp: string;
  try {
    cmp = strip(renderToStaticMarkup(createElement(ComparePage, {
      items: [{ kind: 'A', name: 'A', platform: 'ar15', selection: sel }, { kind: 'B', name: 'B', platform: 'ar15', selection: sel }], onSet: noop, saved: [], current: null, lastPlatform: 'ar15', onOpen: noop,
    })));
  } finally {
    real.offers = kept;
  }
  const cell = cmp.match(/<span class="cmp-label" role="rowheader">Pistol grip<\/span>(<span class="cmp-cell" role="cell">.*?<\/span><\/span><\/span>)/)![1];
  return { grip, row, buy, cell, line: priceHtml(grip), text: BuyList.partsListText(platform, build, owned, issues), platform, build, owned };
}

test('only a live price the store marked out of stock counts as out of stock; the wording is one owner-approved constant', () => {
  assert.equal(Engine.OUT_OF_STOCK_LABEL, 'Out of Stock');
  const src = readFileSync('src/engine.ts', 'utf8');
  assert.ok(src.includes("/** Owner-approved wording (2026-12-10). */\r\nexport const OUT_OF_STOCK_LABEL = 'Out of Stock';") || src.includes("/** Owner-approved wording (2026-12-10). */\nexport const OUT_OF_STOCK_LABEL = 'Out of Stock';"));
  const out = Engine.isLiveOutOfStock;
  assert.equal(typeof out, 'function');
  assert.equal(out({ ...LIVE, inStock: false }), true, 'live, out of stock');
  assert.equal(out({ ...FROM_LIVE, inStock: false }), true, "a holster's live base price, out of stock");
  assert.equal(out(LIVE), false, 'live, in stock');
  assert.equal(out(FROM_LIVE), false, "a holster's live base price, in stock");
  assert.equal(out({ ...SAMPLE, inStock: false }), false, 'estimate');
  assert.equal(out({ ...LIST, inStock: false }), false, 'list price');
  assert.equal(out({ ...FACTORY_DATED, inStock: false }), false, 'dated factory part');
  assert.equal(out({ ...FACTORY_UNDATED, inStock: false }), false, 'undated factory part');
  // A List Price or Factory Part never has a read time, but should one ever carry one it still isn't marked.
  assert.equal(out({ ...LIST, inStock: false, checkedAt: LIVE.checkedAt }), false, 'list price with a read time');
  assert.equal(out({ ...FACTORY_DATED, inStock: false, checkedAt: LIVE.checkedAt }), false, 'factory part with a read time');
  // The picker's table keeps its own "Out", in the class the new tag reuses.
  assert.ok(readFileSync('src/Picker.tsx', 'utf8').includes(`<td>{!o.checkedAt ? 'Check store' : o.inStock ? 'In Stock' : <span className="oos">Out</span>}</td>`));
});

test('a live out-of-stock best price says Out of Stock in the parts list, Where to Buy, Compare and the platform pages', () => {
  const o = { ...LIVE, inStock: false };
  const { grip, row, buy, cell, line } = stockSurfaces(o);
  assert.equal(bestOffer(grip), o);
  const href = amp(buyUrl(o, 'Acme Test grip')!);
  // LIVE has no product page, so its link is the store's search and says so (PR C, 2026-12-10).
  const link = `<a href="${href}" target="_blank" rel="sponsored noopener">Search Faxon Firearms<span aria-hidden="true"> ↗</span><span class="sr"> (opens in a new tab)</span></a>`;
  // The words themselves, not a colour alone, so a screen reader reads them; in the picker's red (.oos).
  assert.ok(row.includes(`<span class="amt">$100.00</span><span class="src">${link} · <span class="oos">Out of Stock</span></span>`), row);
  assert.equal(buy, `<span class="buy-slot">Pistol grip:</span> <span class="amt">$100.00</span> at ${link} · <span class="oos">Out of Stock</span>`);
  assert.equal(cell, `<span class="cmp-cell" role="cell"><span><span class="brand-dim">${part(ar15, grip.id).brand}</span> ${part(ar15, grip.id).name}</span><span class="cmp-price"><span>$100.00 <small class="to-buy oos">Out of Stock</small></span></span></span>`);
  // The platform pages use their own date format ("Oct 30, 2026"), as the checked date beside it already does.
  assert.equal(line, `<p class="price"><b>$100.00</b> at <a href="${href}" rel="sponsored nofollow noopener" target="_blank">Search Faxon Firearms<span class="sr"> (opens in a new tab)</span></a> <span class="muted">(out of stock, checked Oct 30, 2026)</span></p>`);
  // Each surface draws the one constant; the builder's two through one tag.
  const builder = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.equal(builder.match(/<OutOfStockTag offer=\{offer\} \/>/g)?.length, 2);
  assert.ok(builder.includes("  return isLiveOutOfStock(offer) ? <>{'\\u00a0· '}<span className=\"oos\">{OUT_OF_STOCK_LABEL}</span></> : null;"));
  // Compare: the Estimate tag's look (.to-buy, 500 12px) beside it, in the red .oos colour. The whole line.
  assert.ok(readFileSync('src/Compare.tsx', 'utf8').includes(`        {f.owned.owned.has(slot.id) ? <span className="owned-note">You Own It</span> : best ? <span>{money(best.price)}{isEstimate(best) && <small className="to-buy"> {ESTIMATE_LABEL}</small>}{isLiveOutOfStock(best) && <>{' '}<small className="to-buy oos">{OUT_OF_STOCK_LABEL}</small></>}</span> : '—'}`));
  assert.ok(readFileSync('src/guides/render.ts', 'utf8').includes("const when = o.checkedAt ? `${isLiveOutOfStock(o) ? `${OUT_OF_STOCK_LABEL.toLowerCase()}, ` : ''}checked ${shortDate(o.checkedAt)}` : o.asOf ? `${label}, checked ${shortDate(o.asOf)}` : o.basis === 'factory' ? 'factory part, estimated' : 'estimate';"));
  // The tag never breaks inside "Out of Stock" in the narrow phone price cells (.part-price, .src), and Compare's red
  // beats .to-buy's grey: the combined selector outranks .to-buy wherever it sits.
  const css = readFileSync('src/styles.css', 'utf8').split(/\r?\n/);
  assert.equal(css.filter((l) => /\.oos\b/.test(l)).join('\n'), '.oos { color: var(--err); white-space: nowrap; }\n.to-buy.oos { color: var(--err); }');
});

/**
 * Every hand-written "out of stock" under src/, in any case, with spaces or hyphens: only these lines may have one.
 * Anything else shown to a reader uses OUT_OF_STOCK_LABEL. Keyed by file and the whole trimmed line.
 */
const OUT_OF_STOCK_ALLOWED: [string, string][] = [
  // The constant itself.
  ['src/engine.ts', "export const OUT_OF_STOCK_LABEL = 'Out of Stock';"],
  // The one-store cart's owner-approved note (2026-10-31).
  ['src/BuilderPage.tsx', "<p className=\"card-note\">Fewer shipments can beat a lower parts total. Leaves out parts the store doesn't list or that are marked out of stock. Estimates are included and marked.</p>"],
  // Two catalog comments, never shown.
  ['src/data/ar15.ts', '// RTB: read from the Right To Bear product page by hand on 2026-10-26 ($194.75, out of stock).'],
  ['src/data/glock.ts', '/** A Black Rifle Depot estimate, out of stock as last read, for the one model it has a link for. */'],
];
/** Each line under these files that says "out of stock" by hand, as [file, trimmed line]. */
function outOfStockLines(files: Record<string, string>): [string, string][] {
  const found: [string, string][] = [];
  for (const [f, text] of Object.entries(files))
    for (const line of text.split(/\r?\n/))
      for (let n = line.match(/out[\s-]+of[\s-]+stock/gi)?.length ?? 0; n > 0; n--) found.push([f, line.trim()]);
  return found;
}
const srcFiles = () => {
  const out: Record<string, string> = {};
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(p);
      else out[p] = readFileSync(p, 'utf8');
    }
  };
  walk('src');
  return out;
};

test('no file under src/ spells out "out of stock" by hand, outside the constant, the approved cart note and two catalog comments', () => {
  const files = srcFiles();
  assert.ok(Object.keys(files).length > 40 && 'src/guides/render.ts' in files && 'src/styles.css' in files);
  // Each allowed line exactly once, and nothing else.
  assert.deepEqual(outOfStockLines(files), [...OUT_OF_STOCK_ALLOWED].sort((a, b) => Object.keys(files).indexOf(a[0]) - Object.keys(files).indexOf(b[0])));
  // The check itself: a planted copy in any case, hyphenated, in brackets, or a second copy of an allowed line, is found.
  for (const planted of ['Out of Stock', 'OUT OF STOCK', 'out-of-stock', '(out of stock', 'Out of stock', "export const OUT_OF_STOCK_LABEL = 'Out of Stock';"]) {
    const extra = outOfStockLines({ 'src/Compare.tsx': `const x = '${planted}';` });
    assert.equal(extra.length, 1, planted);
    assert.notDeepEqual(outOfStockLines({ ...files, 'src/Compare.tsx': `${files['src/Compare.tsx']}\n${planted}` }), outOfStockLines(files), planted);
  }
  // Names in code are not words a reader sees.
  assert.deepEqual(outOfStockLines({ x: 'isLiveOutOfStock OutOfStockTag OUT_OF_STOCK_LABEL' }), []);
});

test('a live in-stock price, an Estimate, a List Price or a Factory Part out of stock never says Out of Stock anywhere', () => {
  const cases: [string, Offer][] = [
    ['live, in stock', LIVE],
    ['estimate, out of stock', { ...SAMPLE, retailer: 'FAX', price: 100, inStock: false }],
    ['list price, out of stock', { ...LIST, price: 100, inStock: false }],
    ['dated factory part, out of stock', { ...FACTORY_DATED, price: 100, inStock: false }],
    ['undated factory part, out of stock', { ...FACTORY_UNDATED, price: 100, inStock: false }],
  ];
  for (const [name, o] of cases) {
    const { row, buy, cell, line, grip } = stockSurfaces(o);
    assert.equal(bestOffer(grip), o, name);
    for (const html of [row, buy, cell, line]) assert.doesNotMatch(html, /out of stock|class="oos"/i, `${name}: ${html}`);
    // Each still shows its price, and its own label where it has one.
    assert.ok(row.includes('<span class="amt">$100.00</span>'), name);
    assert.ok(buy.includes('<span class="amt">$100.00</span>'), name);
    const label = priceLabel(o);
    if (label) assert.ok(buy.includes(` · ${label}`), name);
  }
  // The live in-stock row exactly: no tag (its link the store's search, as PR C draws it).
  const { buy, line } = stockSurfaces(LIVE);
  assert.equal(buy, `<span class="buy-slot">Pistol grip:</span> <span class="amt">$100.00</span> at <a href="${amp(buyUrl(LIVE, 'Acme Test grip')!)}" target="_blank" rel="sponsored noopener">Search Faxon Firearms<span aria-hidden="true"> ↗</span><span class="sr"> (opens in a new tab)</span></a>`);
  assert.ok(line.endsWith(' <span class="muted">(checked Oct 30, 2026)</span></p>'), line);
});

test('a price checked by hand shows its day beside its label in the builder row, Where to Buy, the one-store cart and the picker card, as the price table does', () => {
  const dot = ' · ';
  const cases: [string, Offer, string][] = [
    ['list price', LIST, 'List Price Oct 1'],
    ['dated factory part', FACTORY_DATED, 'Factory Part Oct 1'],
    // Not checked by hand: no day, as before.
    ['undated factory part', FACTORY_UNDATED, 'Factory Part, Estimate'],
    ['estimate', { ...SAMPLE, retailer: 'FAX' }, 'Estimate'],
  ];
  for (const [name, o, want] of cases) {
    // The picker's price table already said it this way; every other place now uses the same words.
    const p: Part = { ...part(ar15, 'ar-mz-vg6'), offers: [o] };
    const picker = strip(candidate(p));
    assert.deepEqual(whenRows(picker).map((r) => r.when), [want], name);
    assert.ok(picker.includes(`<span class="src">Faxon Firearms · ${want}</span>`), `${name}: picker card`);
    assert.equal(Ui.datedPriceLabel(o), want, name);
    const { row, buy, platform, build, owned } = stockSurfaces(o);
    const amt = `<span class="amt">${money(o.price)}</span>`;
    assert.ok(row.includes(`</a>${dot}${want}</span>`), `${name}: parts-list row ${row}`);
    assert.ok(buy.startsWith(`<span class="buy-slot">Pistol grip:</span> ${amt} at <a `), `${name}: ${buy}`);
    assert.ok(buy.endsWith(`</a>${dot}${want}`), `${name}: Where to Buy ${buy}`);
    const fax = singleRetailerCarts(BuyList.buyRows(platform, build, owned).map((r: { part: Part }) => r.part)).find((c) => c.retailer === 'FAX')!;
    const lis = [...strip(renderToStaticMarkup(createElement(Builder.CartParts, { platform, cart: fax, onBuyClick: noop }))).matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1]);
    const grip = lis.find((li) => li.startsWith('<span class="buy-slot">Pistol grip:</span>'));
    assert.ok(grip?.endsWith(`</a> ${amt}${dot}${want}`), `${name}: one-store cart ${grip}`);
  }
  // The day is the one on file, read as that day everywhere (never the visitor's time zone).
  assert.equal(Ui.datedPriceLabel({ ...LIST, asOf: '2026-10-09' }), 'List Price Oct 9');
  assert.equal(Ui.datedPriceLabel(LIVE), '');
  // The hand-checked prices on file (data/list-prices.json, which the nightly job never writes) each get their day.
  const filed = Object.values(RAW_LIST.parts);
  assert.ok(filed.length > 0);
  for (const f of filed) assert.equal(Ui.datedPriceLabel({ retailer: f.retailer, price: f.price, inStock: true, basis: f.basis, asOf: f.asOf }), `${f.basis === 'list' ? 'List Price' : 'Factory Part'} ${shortDate(f.asOf)}`);
});

test('the copied parts list is unchanged for a live out-of-stock part, and the one-store carts leave that part out', () => {
  const o = { ...LIVE, inStock: false };
  const { text, platform, build, owned } = stockSurfaces(o);
  const inStock = stockSurfaces(LIVE).text;
  // The same lines as for the same price in stock: no tag, no stock words.
  assert.equal(text, inStock);
  assert.ok(text.split('\n').includes('Pistol grip: Acme Test grip, $100.00 at Faxon Firearms'), text);
  assert.doesNotMatch(text, /out of stock/i);
  // "Leaves out parts ... that are marked out of stock": the grip, now marked, is not in the Faxon cart.
  const carts = singleRetailerCarts(BuyList.buyRows(platform, build, owned).map((r: { part: Part }) => r.part));
  const fax = carts.find((c) => c.retailer === 'FAX')!;
  assert.ok(fax.items.every((i) => i.part.slot !== 'grip'));
  assert.ok(fax.missing.some((p) => p.slot === 'grip'));
  assert.ok(!carts.some((c) => c.items.some((i) => i.part.slot === 'grip')));
});

/** The builder page as first drawn, for a build on the AR-15. */
const builderHtml = (selection: Selection) => strip(renderToStaticMarkup(createElement(Builder.BuilderPage, {
  platformId: 'ar15', startPart: null, setPlatformId: noop, selection, setSelection: noop, startOver: noop, openSaved: null, communityOpen: null,
  onSave: noop, onShare: async () => {}, onCopyLink: noop, onBuyClick: noop, onBrowseFeatured: noop, onCompare: noop,
})));

test('once a build has parts, a phone folds the starter builds into one Start Over button; an empty build keeps the full row', () => {
  const toolbar = (html: string) => html.match(/<div class="bp-toolbar[^"]*" role="toolbar"[\s\S]*?<figure/)![0];
  // An empty build: the chips as they were, and no Start Over button.
  const blank = toolbar(builderHtml({}));
  assert.match(blank, /^<div class="bp-toolbar" role="toolbar" aria-label="Build actions"><span class="tb-label">Start From<\/span>/);
  assert.doesNotMatch(blank, /start-over|Start Over/);
  assert.doesNotMatch(blank, /Clear Build/);
  // A build with parts: one real button that says whether its choices are open and which element they are.
  const built = toolbar(builderHtml(baseSelection(ar15)));
  assert.match(built, /^<div class="bp-toolbar has-build" role="toolbar" aria-label="Build actions"><span class="tb-label">Start Over From<\/span><button type="button" class="chip start-over" aria-expanded="false" aria-controls="start-menu">Start Over<svg /);
  assert.equal(Builder.START_OVER_LABEL, 'Start Over');
  // The same choices as before, in the same order, inside the element the button opens; the helper sentence is with them.
  const menu = built.match(/<div class="start-menu" id="start-menu">([\s\S]*?)<\/div>/)![1];
  const names = [...menu.matchAll(/<button class="chip[^"]*"[^>]*>([^<]*)/g)].map((m) => m[1].trim());
  assert.deepEqual(names, ['Base', 'Budget', 'Best Value', 'Premium', 'Community Builds']);
  assert.match(menu, /<p class="tb-note">Base is a plain rifle: standard parts, no sights or optic\. Budget, Best Value and Premium are builds from our parts list\.<\/p>$/);
  // Parts I Own and Clear Build stay beside it, outside the folded part.
  assert.match(built, /<\/div><button class="chip chip-own">Parts I Own<\/button><button class="chip chip-clear">Clear Build<\/button><\/div>/);
  // The empty build has the same pieces in the same order, so a wide screen draws both the way it always did.
  assert.match(blank, /<div class="start-menu" id="start-menu">[\s\S]*<\/div><button class="chip chip-own">Parts I Own<\/button><\/div>/);
  const css = readFileSync('src/styles.css', 'utf8').replace(/\r\n/g, '\n');
  // Wide screens: the button is hidden, its wrapper draws nothing of its own, and the sentence still comes last.
  assert.ok(css.includes('.start-over { display: none; }\n.start-menu { display: contents; }\n'));
  assert.match(css, /\.tb-note \{ flex-basis: 100%; order: 1; /);
  // Phones, and only with parts in the build: the button shows and the choices wait until it's opened.
  const phone = css.match(/@media \(max-width: 599px\) \{\n  \/\* Start Over[\s\S]*?\n\}\n/)![0];
  assert.ok(phone.includes('  .bp-toolbar.has-build .start-over { display: inline-flex;'));
  assert.ok(phone.includes('  .bp-toolbar.has-build .start-menu { display: none;'));
  assert.ok(phone.includes('  .bp-toolbar.has-build.open .start-menu { display: flex; }'));
  for (const rule of phone.split('\n').filter((l) => /^  \./.test(l))) assert.match(rule, /^  \.bp-toolbar\.has-build[ .]/, rule);
  // Each choice still goes through the one replace routine (pinned with the Undo tests); choosing one closes the list.
  const src = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.ok(src.includes('<div className="start-menu" id={START_MENU_ID} onClick={() => { setStartOpen(false); startButton.current?.focus({ preventScroll: true }); }}>'));
  assert.ok(src.includes(`aria-expanded={startOpen} aria-controls={START_MENU_ID} onClick={() => setStartOpen(!startOpen)}`));
});

test('pressing Start Over opens its choices and pressing it again closes them; a choice closes them and leaves the focus on the Start Over button', () => {
  const page = { platformId: 'ar15', startPart: null, setPlatformId: noop, selection: baseSelection(ar15), setSelection: noop, startOver: noop, openSaved: null, communityOpen: null,
    onSave: noop, onShare: async () => {}, onCopyLink: noop, onBuyClick: noop, onBrowseFeatured: noop, onCompare: noop };
  const one = (tree: ReactElement[], name: string) => { const found = withClass(tree, name); assert.equal(found.length, 1, name); return found[0]; };
  const press = (name: string) => (tree: ReactElement[]) => one(tree, name).props.onClick();
  /** What the phone's style rules go by: the toolbar's classes, and what the button tells a screen reader. */
  const state = (tree: ReactElement[]) => [one(tree, 'bp-toolbar').props.className, one(tree, 'start-over').props['aria-expanded']];
  assert.deepEqual(state(treeAfter(Builder.BuilderPage, page)), ['bp-toolbar has-build', false]);
  // The `open` class is what shows the choices on a phone (pinned with the style rules above).
  assert.deepEqual(state(treeAfter(Builder.BuilderPage, page, [press('start-over')])), ['bp-toolbar has-build open', true]);
  assert.deepEqual(state(treeAfter(Builder.BuilderPage, page, [press('start-over'), press('start-over')])), ['bp-toolbar has-build', false]);
  // A choice: the list closes, and the focus goes to the Start Over button. The chip that was pressed is hidden as the
  // list closes, so without this a keyboard user's focus would fall to the top of the page, and the Undo toast would
  // have nowhere to hand it back to. Nothing is scrolled.
  const focused: unknown[] = [];
  const choose = (tree: ReactElement[]) => {
    (one(tree, 'start-over') as unknown as { ref: { current: unknown } }).ref.current = { focus: (how: unknown) => focused.push(how) };
    one(tree, 'start-menu').props.onClick();
  };
  assert.deepEqual(state(treeAfter(Builder.BuilderPage, page, [press('start-over'), choose])), ['bp-toolbar has-build', false]);
  assert.deepEqual(focused, [{ preventScroll: true }]);
  // Each choice sits inside that element, so its press reaches it: the four starter builds and Community Builds.
  const open = treeAfter(Builder.BuilderPage, page, [press('start-over')]);
  assert.equal(elementsIn(one(open, 'start-menu')).filter((e) => e.type === 'button').length, 5);
  // An empty build has no Start Over button, so nothing can be left open on it.
  assert.deepEqual(withClass(treeAfter(Builder.BuilderPage, { ...page, selection: {} }), 'start-over'), []);
  assert.equal(one(treeAfter(Builder.BuilderPage, { ...page, selection: {} }), 'bp-toolbar').props.className, 'bp-toolbar');
  // Clear Build and a change of platform close the list too, so it isn't standing open on the next build. That runs
  // as the page redraws (no page here), so the line is pinned.
  const src = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.ok(src.includes('  useEffect(() => setStartOpen(false), [platformId, chosen === 0]);'));
  assert.ok(src.includes(`<div className={'bp-toolbar' + (chosen > 0 ? ' has-build' : '') + (startOpen ? ' open' : '')} role="toolbar" aria-label="Build actions">`));
  assert.ok(src.includes('<button ref={startButton} type="button" className="chip start-over" aria-expanded={startOpen} aria-controls={START_MENU_ID} onClick={() => setStartOpen(!startOpen)}>'));
  assert.equal(src.match(/setStartOpen\(/g)?.length, 3, 'the button, a choice, and the reset');
});

test('a phone part row is two lines with a chevron: the name is cut at two lines, the tags and the store link stay, and I Own This moves to the picker', () => {
  const { platform, sel } = whereToBuyFixture();
  const lower = whereToBuyWithLower();
  const html = (p: Platform, build: ReturnType<typeof toBuild>, owned = ownedOf({})) => {
    const { issues, states } = statesFor(p, build);
    return strip(renderToStaticMarkup(createElement(PartsList, { platform: p, build, issues, states, hover: null, onHover: noop, onOpen: noop, onRemove: noop, mounts: {}, onMount: noop, owned, onToggleOwn: noop, onBuyClick: noop })));
  };
  const list = html(platform, toBuild(platform, sel), ownedOf(sel));
  const rows = [...list.matchAll(/<li class="part-row[^"]*">(.*?)<\/li>/g)].map((m) => m[1]);
  assert.equal(rows.length, platform.slots.length);
  // Every row ends with the chevron (a picture of what the row's button does, so hidden from screen readers).
  for (const row of rows) assert.match(row, /<span class="part-chev" aria-hidden="true">›<\/span>(<div class="mount-ctl">.*)?$/, row);
  // A chosen part's brand and name sit in their own piece, which is what a phone cuts at two lines; the FFL tag is outside it.
  const named = rows.filter((r) => r.includes('class="part-name picked"'));
  assert.ok(named.length > 0);
  for (const row of named) assert.match(row, /<span class="part-name picked"><span class="part-text" id="row-title-[a-z0-9-]+"><span class="brand-dim">[^<]*<\/span> [^<]*<\/span>(<span class="ffl"[^>]*>FFL<\/span>)?<span class="sr">\. Change<\/span><\/span>/, row);
  const lowerList = html(lower.platform, lower.build, lower.owned);
  assert.match(lowerList, /<span class="part-text" id="row-title-lower"><span class="brand-dim">Acme<\/span> Test lower<\/span><span class="ffl" title="Serialized: ships to an FFL">FFL<\/span><span class="sr">/);
  // The row's own I Own This button is still in the page for wider screens.
  assert.ok(list.includes('>I Own This</button>'));
  const css = readFileSync('src/styles.css', 'utf8').replace(/\r\n/g, '\n');
  const phone = css.match(/@media \(max-width: 599px\) \{\n  \.parts-head \{ display: none; \}[\s\S]*?\n\}\n/)![0];
  // Two lines: the slot label and fit tag, then the name beside the price and store; the chevron runs down the right.
  assert.ok(phone.includes(`grid-template-areas: 'main fit chev' 'main price chev';`));
  assert.match(phone, /\.part-main \{[^}]*min-height: 44px;/, 'a 44px tap target');
  assert.match(phone, /\.part-text \{[^}]*-webkit-line-clamp: 2;[^}]*overflow: hidden;/);
  assert.match(phone, /\.part-chev \{[^}]*display: flex;/);
  // On a phone the row's I Own This is hidden; the picker lists the part in the build first with the same button.
  assert.ok(phone.includes('  .part-price .own-btn { display: none; }'));
  const picker = readFileSync('src/Picker.tsx', 'utf8');
  assert.ok(picker.includes(`<button className={'own-btn' + (owned ? ' on' : '')} aria-pressed={owned} aria-describedby={tid} onClick={() => onChoose(true)}>{owned ? '✓ Owned' : 'I Own This'}</button>`));
  assert.ok(picker.includes('onChoose={(own) => (c.part.id === selectedId ? onToggleOwn() : onChoose(c.part.id, own))}'));
  assert.doesNotMatch(css, /\.cand-buy \.own-btn \{[^}]*display: none/);
  // Nothing else in a filled row is hidden on a phone: fit tag, FFL tag, price label and store link all draw.
  // (An empty row drops its Optional badge, price cell and chevron: "Add one" and the Empty tag say the rest.)
  for (const hidden of [...phone.matchAll(/^  ([^{\n]*) \{[^}]*display: none;/gm)].map((m) => m[1])) {
    assert.ok(['.parts-head', '.part-row.empty .part-price', '.part-row.empty .part-chev', '.part-row.empty .opt', '.part-price .own-btn'].includes(hidden), hidden);
  }
  // Wider screens never see the chevron.
  assert.ok(css.includes('\n.part-chev { display: none; }\n'));
  // Outside the phone block that is the only rule that names it: nothing can show it, or style it, on a wider screen.
  assert.deepEqual(css.replace(phone, '').split('\n').filter((l) => l.includes('part-chev')), ['.part-chev { display: none; }']);
  // The phone's slot label and name rules reach only the parts list's rows. The Parts I Own drawer uses the same two
  // class names outside a row, and is left as it was (no 27px indent, its own text size).
  assert.ok(phone.includes('\n  .part-row .part-slot { flex-wrap: wrap; row-gap: 3px; min-height: 20px; padding-left: 27px; }\n'));
  assert.ok(phone.includes('\n  .part-row .part-name { font-size: 14.5px; line-height: 1.3; }\n'));
  assert.doesNotMatch(phone, /^  \.part-(slot|name) \{/m);
  const finder = readFileSync('src/OwnedFinder.tsx', 'utf8');
  assert.ok(finder.includes('<span className="part-slot">') && finder.includes('<span className="part-name">'));
  assert.doesNotMatch(finder, /part-row/);
});

test('the Next button is a phone\'s: from 600px up neither the summary nor the bottom bar draws it, and on a phone nothing hides it', () => {
  const css = readFileSync('src/styles.css', 'utf8').replace(/\r\n/g, '\n');
  // One rule hides it, and only from 600px up (the phone layout ends at 599px), so desktop and tablet are as they were.
  assert.ok(css.includes('\n@media (min-width: 600px) { .next-part { display: none; } }\n'));
  const naming = css.split('\n').filter((l) => l.includes('next-part'));
  assert.deepEqual(naming.filter((l) => /display:/.test(l)), ['@media (min-width: 600px) { .next-part { display: none; } }']);
  // On a phone the bottom bar's button is drawn on a row of its own; no rule there takes it away.
  assert.deepEqual(naming.filter((l) => l.includes('.dock')), ['  .dock .next-part { flex: 1 0 100%; padding: 10px 16px; }']);
  assert.equal(naming.length, 4, naming.join('\n'));
  // The bottom bar itself is never hidden at phone widths (it shows up to 979px), and a `.btn` has no display rule to lose.
  assert.ok(css.includes('\n.dock { display: none; }\n@media (max-width: 979px) {\n  .dock { display: flex;'));
  assert.equal(css.match(/\.dock \{ display: none; \}/g)?.length, 1);
});

test('the phone part picker fits the visible screen and keeps its last button clear of the home bar', () => {
  const css = readFileSync('src/styles.css', 'utf8').replace(/\r\n/g, '\n');
  const phone = css.match(/\n@media \(max-width: 639px\) \{\n  \.drawer \{([^}]*)\}\n\}\n/)?.[1];
  assert.ok(phone, 'the phone drawer rule');
  // The height follows the screen actually showing (dvh: smaller while the browser bar is up), so the close button at
  // the top stays on screen; browsers without dvh keep the vh line before it, as the platform menu does.
  assert.match(phone, / height: 88vh; height: 88dvh;/);
  assert.doesNotMatch(phone.replace(' height: 88vh; height: 88dvh;', ''), /height:/);
  // The bottom padding is at least the old 20px, plus the home bar's inset on phones that have one (the page uses
  // viewport-fit=cover, and the bottom bar already adds the same inset).
  // Browsers without env() drop that line and keep the plain 20px one before it.
  assert.match(phone, / padding: 0 14px 20px; padding: 0 14px calc\(20px \+ env\(safe-area-inset-bottom\)\);/);
  assert.equal(phone.match(/padding:/g)?.length, 2);
  assert.match(readFileSync('index.html', 'utf8'), /viewport-fit=cover/);
  // The wider screens' side drawer is as it was.
  assert.ok(css.includes('\n  overflow-y: auto; padding: 0 20px 24px; box-shadow: -10px 0 30px rgba(0,0,0,.2); animation: slide .2s ease-out; }\n'));
});

test('on a phone the toast sits 12px above the bottom bar as drawn, or at its own small offset over the home bar where there is none', () => {
  const css = readFileSync('src/styles.css', 'utf8').replace(/\r\n/g, '\n');
  // Desktop: unchanged.
  assert.match(css, /\n\.toast \{ position: fixed; left: 50%; bottom: 24px;/);
  // Up to 979px: the larger of 24px over the home bar inset (no bar on the page) and the bar's measured height plus 12px.
  // The measured height already holds the bar's own inset padding, so that term adds no inset of its own. Browsers
  // without env() or max() keep the old fixed 84px line before it.
  assert.equal(Builder.DOCK_HEIGHT_VAR, '--dock-h');
  assert.ok(css.includes('\n@media (max-width: 979px) { .toast { bottom: 84px; bottom: max(calc(24px + env(safe-area-inset-bottom)), calc(var(--dock-h, 0px) + 12px)); } }\n'));
  assert.equal(css.match(/var\(--dock-h/g)?.length, 1);
  // That is the only toast offset below 980px: no fixed guess at the bar's rows.
  assert.deepEqual(css.split('\n').filter((l) => /\.toast \{[^}]*bottom:/.test(l)).length, 2);
});

test('the bottom bar keeps its drawn height on the page root while it is up, and takes it away when it goes', () => {
  const set: Record<string, string> = {};
  const root = { style: { setProperty: (k: string, v: string) => { set[k] = v; }, removeProperty: (k: string) => { delete set[k]; return ''; } } };
  let height = 96.2;
  const el = { getBoundingClientRect: () => ({ height }) } as unknown as Element;
  // With ResizeObserver: measured at once (rounded up), again whenever the bar's size changes, and gone on cleanup.
  const observers: { cb: () => void; on: Element[]; off: boolean }[] = [];
  class FakeObserver {
    o: { cb: () => void; on: Element[]; off: boolean };
    constructor(cb: () => void) { this.o = { cb, on: [], off: false }; observers.push(this.o); }
    observe(e: Element) { this.o.on.push(e); }
    disconnect() { this.o.off = true; }
  }
  const listeners: string[] = [];
  const win = { ResizeObserver: FakeObserver, addEventListener: (t: string) => { listeners.push('+' + t); }, removeEventListener: (t: string) => { listeners.push('-' + t); } };
  const stop = Builder.trackDockHeight(el, root, win);
  assert.deepEqual(set, { '--dock-h': '97px' });
  assert.equal(observers.length, 1);
  assert.deepEqual(observers[0].on, [el]);
  height = 141; // the Next row appears, or the total wraps
  observers[0].cb();
  assert.deepEqual(set, { '--dock-h': '141px' });
  stop();
  assert.deepEqual(set, {});
  assert.equal(observers[0].off, true);
  assert.deepEqual(listeners, []);
  // Without ResizeObserver: the window's resize does the same, and its listener goes on cleanup.
  const fns: Record<string, () => void> = {};
  const oldListeners: string[] = [];
  const old = { addEventListener: (t: string, f: () => void) => { fns[t] = f; oldListeners.push('+' + t); }, removeEventListener: (t: string, f: () => void) => { assert.equal(fns[t], f); oldListeners.push('-' + t); } };
  height = 64;
  const stopOld = Builder.trackDockHeight(el, root, old);
  assert.deepEqual(set, { '--dock-h': '64px' });
  height = 120;
  fns.resize();
  assert.deepEqual(set, { '--dock-h': '120px' });
  stopOld();
  assert.deepEqual(set, {});
  assert.deepEqual(oldListeners, ['+resize', '-resize']);
  // The bar itself starts it on its own element when it's drawn, and stops it when it goes (effects don't run here).
  const src = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.ok(src.includes('  useEffect(() => (bar.current ? trackDockHeight(bar.current) : undefined), []);'));
  assert.ok(src.includes('<div className="dock" ref={bar} role="region" aria-label="Build total">'));
  assert.equal(src.match(/trackDockHeight\(/g)?.length, 2, 'its definition and the one call');
  // It still draws as before.
  assert.match(renderToStaticMarkup(createElement(Dock, { total: 100, status: { cls: 'ok', text: 'x' }, toBuy: false, noPrice: '', legal: false })), /^<div class="dock" role="region" aria-label="Build total">/);
});

test('the drawing\'s callout numbers are drawn at a readable size on a phone and left alone everywhere else', () => {
  const { calloutScale, CALLOUT_PX } = Callouts;
  assert.equal(CALLOUT_PX, 12);
  // Not asked for (any screen wider than a phone), or not measured yet: the drawing as designed.
  assert.equal(calloutScale(0, 1000, 7), 1);
  // A rifle drawing 343px wide: the 12-unit numbers come out at 12px, not 4px.
  const k = calloutScale(343, 1000, 7);
  assert.ok(Math.abs(12 * k * (343 / 1000) - 12) < 0.01, String(k));
  assert.ok(12 * k * (343 / 1000) >= 11);
  // Zoomed in, they need less help; drawn at full size or larger, none. Never smaller than designed.
  assert.ok(calloutScale(720, 1000, 7) < k);
  assert.ok(calloutScale(720, 1000, 7) > 1);
  assert.equal(calloutScale(1000, 1000, 7), 1);
  assert.equal(calloutScale(1400, 1000, 7), 1);
  // A crowded row caps the size, so the bubbles (30 units apart at full size) still fit side by side inside the drawing.
  const crowded = calloutScale(343, 1000, 14);
  assert.ok(crowded < k);
  assert.ok(crowded * (30 * 13 + 2 * 24) <= 1000 + 0.001, String(crowded));
  assert.ok(12 * crowded * (343 / 1000) >= 7, 'still far larger than the 4px it replaces');
  assert.equal(calloutScale(343, 1000, 0), calloutScale(343, 1000, 1));
  // The pistol drawing (720 wide).
  assert.ok(Math.abs(12 * calloutScale(343, 720, 5) * (343 / 720) - 12) < 0.01);
  // The builder asks for it on phones only; thumbnails and wide screens pass nothing, so they draw as before.
  const builder = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.ok(builder.includes(`  const phone = useMedia(PHONE_QUERY);`));
  assert.ok(builder.includes(' bigCallouts={phone}'));
  assert.equal(readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx$/.test(f) && readFileSync(`src/${f}`, 'utf8').includes('bigCallouts={')).join(), 'BuilderPage.tsx');
  const bp = readFileSync('src/Blueprint.tsx', 'utf8');
  assert.ok(bp.includes('const k = compact || !bigCallouts ? 1 : calloutScale(shown, scene.width, perRow);'));
  // At the designed size nothing in the drawing's markup changes: the same view box, rows, radius and no size override.
  assert.ok(bp.includes(': `0 ${f(-grow)} ${scene.width} ${f(scene.height + 2 * grow)}`;'));
  assert.ok(bp.includes('const grow = (k - 1) * 24;'));
  assert.ok(bp.includes('style={k === 1 ? undefined : { fontSize: f(12 * k) }}'));
});

test('each one-store cart opens to the parts that store carries, with links, and names the slots it leaves out', () => {
  const { platform, sel, build, owned, at } = whereToBuyFixture();
  const chosen = BuyList.buyRows(platform, build, owned).map((r: { part: Part }) => r.part);
  const carts = singleRetailerCarts(chosen);
  const brn = carts.find((c) => c.retailer === 'BRN')!;
  // Brownells: the trigger and the barrel. The grip is out of stock there and the handguard has no price anywhere.
  assert.deepEqual(brn.items.map((i) => [i.part.slot, i.offer.retailer, i.offer.price]), [['trigger', 'BRN', 130], ['barrel', 'BRN', 90]]);
  assert.deepEqual(brn.missing.map((x) => x.slot), ['grip', 'handguard']);
  assert.deepEqual([brn.carried, brn.total, brn.estimates], [2, 220, 2]);
  for (const c of carts) assert.equal(c.items.length + c.missing.length, chosen.length, c.retailer);
  assert.equal(BuyList.notListedLine(platform, brn.missing), 'Not listed here: pistol grip, handguard');
  assert.equal(BuyList.notListedLine(platform, []), '');
  assert.equal(BuyList.NOT_LISTED_PREFIX, 'Not listed here:');

  const detail = strip(renderToStaticMarkup(createElement(Builder.CartParts, { platform, cart: brn, onBuyClick: noop })));
  const link = (slot: string) => `<a href="${amp(buyUrl({ retailer: 'BRN' }, `Acme Test ${slot}`)!)}" target="_blank" rel="sponsored noopener">Acme Test ${slot}<span aria-hidden="true"> ↗</span><span class="sr"> (opens in a new tab)</span></a>`;
  assert.deepEqual([...detail.matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1]), [
    `<span class="buy-slot">Trigger group:</span> ${link('trigger')} <span class="amt">$130.00</span>\u00a0· Estimate`,
    `<span class="buy-slot">Barrel:</span> ${link('barrel')} <span class="amt">$90.00</span>\u00a0· Estimate`,
  ]);
  assert.ok(detail.endsWith('<p class="cart-missing">Not listed here: pistol grip, handguard</p>'), detail);
  // A store's own product page is the link when we have one; a cart with every part has no "Not listed" line.
  const fax = strip(renderToStaticMarkup(createElement(Builder.CartParts, { platform, cart: carts.find((c) => c.retailer === 'FAX')!, onBuyClick: noop })));
  assert.ok(fax.includes(`<a href="${amp(buyUrl(bestOffer(at('trigger'))!, 'Acme Test trigger')!)}"`));
  assert.ok(fax.includes('Not listed here: pistol grip, barrel, handguard'));
  const full = singleRetailerCarts([at('barrel')])[0];
  assert.doesNotMatch(renderToStaticMarkup(createElement(Builder.CartParts, { platform, cart: full, onBuyClick: noop })), /Not listed/);

  // In the summary each row is a button that opens its parts (closed to start), and the approved note is word for word.
  const html = strip(summaryHtml(platform, sel));
  assert.match(html, /<button class="cart-toggle" aria-expanded="false"[^>]*>Brownells<small class="to-buy"> Includes estimates<\/small><span class="chev" aria-hidden="true">\+<\/span><\/button>/);
  assert.doesNotMatch(html, /Not listed here/);
  assert.ok(html.includes('<p class="card-note">Fewer shipments can beat a lower parts total. Leaves out parts the store doesn&#x27;t list or that are marked out of stock. Estimates are included and marked.</p>'));
  const src = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.ok(src.includes("<p className=\"card-note\">Fewer shipments can beat a lower parts total. Leaves out parts the store doesn't list or that are marked out of stock. Estimates are included and marked.</p>"));
  assert.match(src, /\{open && <tr className="cart-detail"><td colSpan=\{3\}><CartParts platform=\{platform\} cart=\{c\} onBuyClick=\{onBuyClick\} \/><\/td><\/tr>\}/);
  // The toggle opens its own store's parts and closes them again; each part's link there counts the click.
  assert.ok(src.includes('  const [openCart, setOpenCart] = useState<string | null>(null);'));
  assert.ok(src.includes('              const open = openCart === c.retailer;'));
  assert.ok(src.includes('<button className="cart-toggle" aria-expanded={open} onClick={() => setOpenCart(open ? null : c.retailer)}>'));
  assert.equal(src.match(/setOpenCart\(/g)?.length, 1);
  assert.ok(src.includes('<StoreLink offer={offer} part={part} onBuyClick={onBuyClick}>{part.brand} {part.name}</StoreLink>'));

  // A serialized part in an opened cart carries the FFL tag after its name, as its parts-list row does.
  const lower = whereToBuyWithLower();
  const lowerCart = singleRetailerCarts(BuyList.buyRows(lower.platform, lower.build, lower.owned).map((r: { part: Part }) => r.part)).find((c) => c.retailer === 'BRN')!;
  const lowerLis = [...strip(renderToStaticMarkup(createElement(Builder.CartParts, { platform: lower.platform, cart: lowerCart, onBuyClick: noop }))).matchAll(/<li>(.*?)<\/li>/g)].map((m) => m[1]);
  assert.deepEqual(lowerLis, [
    `<span class="buy-slot">Stripped lower receiver:</span> ${link('lower')}${FFL_TAG} <span class="amt">$60.00</span> · Estimate`,
    `<span class="buy-slot">Trigger group:</span> ${link('trigger')} <span class="amt">$130.00</span> · Estimate`,
    `<span class="buy-slot">Barrel:</span> ${link('barrel')} <span class="amt">$90.00</span> · Estimate`,
  ]);
});

/** The Where to Buy build with each part still to buy given these offers (a slot not named gets none). Made-up prices only. */
function oneStoreFixture(offers: Record<string, Offer[]>) {
  const f = whereToBuyFixture();
  const slotOf = new Map(['trigger', 'grip', 'barrel', 'handguard'].map((s) => [f.at(s).id, s]));
  const platform: Platform = { ...f.platform, parts: f.platform.parts.map((x) => (slotOf.has(x.id) ? { ...x, offers: offers[slotOf.get(x.id)!] ?? [] } : x)) };
  const build = toBuild(platform, f.sel);
  return { platform, sel: f.sel, chosen: BuyList.buyRows(platform, build, ownedOf(f.sel)).map((r: { part: Part }) => r.part) as Part[] };
}
/** The one-store card's rows as [store, count, total], or null when the card isn't drawn. */
const oneStoreRows = (platform: Platform, sel: Selection) => {
  const card = strip(summaryHtml(platform, sel)).match(/<section class="card"><h2 class="card-title">Buy It All from One Store<\/h2>.*?<\/section>/)?.[0];
  return card === undefined ? null : [...card.matchAll(/<tr>(.*?)<\/tr>/g)].map((r) => [...r[1].matchAll(/<td[^>]*>(.*?)<\/td>/g)]
    .map((m) => m[1].replace(/<small.*?<\/small>|<span class="chev".*?<\/span>/g, '').replace(/<[^>]+>/g, '')));
};

test('a store that has none of the parts in stock gets no one-store row, and a store with one part still shows "1 of N"', () => {
  const at = '2026-10-30T08:00:00Z';
  const { platform, sel, chosen } = oneStoreFixture({
    trigger: [{ retailer: 'FAX', price: 100, inStock: true, checkedAt: at }, { retailer: 'BRN', price: 130, inStock: false, checkedAt: at }],
    grip: [{ retailer: 'NOPE', price: 20, inStock: true, checkedAt: at }, { retailer: 'BRN', price: 25, inStock: false, checkedAt: at }],
    barrel: [{ retailer: 'NOPE', price: 90, inStock: true, checkedAt: at }],
  });
  assert.equal(chosen.length, 4);
  // Brownells lists two of the parts, both out of stock: no row. Faxon has one in stock: its row stays, after NOPE's two.
  const carts = singleRetailerCarts(chosen);
  assert.deepEqual(carts.map((c) => [c.retailer, c.carried, c.total]), [['NOPE', 2, 110], ['FAX', 1, 100]]);
  for (const c of carts) assert.equal(c.items.length + c.missing.length, chosen.length, c.retailer);
  assert.deepEqual(oneStoreRows(platform, sel), [['NOPE', '2 of 4', '$110.00'], ['Faxon Firearms', '1 of 4', '$100.00']]);
  // A store whose only offer is out of stock, alone: no row at all.
  assert.deepEqual(singleRetailerCarts([chosen[1]].map((x) => ({ ...x, offers: [{ retailer: 'BRN', price: 25, inStock: false }] }))), []);
});

test('a build whose parts no store has in stock, or that have no price at all, has no one-store card', () => {
  const at = '2026-10-30T08:00:00Z';
  const cases: Record<string, Offer[]>[] = [{}, { trigger: [{ retailer: 'FAX', price: 100, inStock: false, checkedAt: at }], grip: [{ retailer: 'BRN', price: 25, inStock: false }] }];
  for (const offers of cases) {
    const { platform, sel, chosen } = oneStoreFixture(offers);
    assert.equal(chosen.length, 4);
    assert.deepEqual(singleRetailerCarts(chosen), []);
    const html = strip(summaryHtml(platform, sel));
    assert.equal(oneStoreRows(platform, sel), null, html);
    // Neither the heading nor the note is drawn; the Where to Buy card still is.
    assert.doesNotMatch(html, /Buy It All from One Store|Fewer shipments/);
    assert.ok(html.includes('<h2 class="card-title">Where to Buy</h2>'), html);
  }
});

/* ------------------------------------------------------------------ the error screen */

const ERROR_SCREEN_TEXT = 'Something went wrong showing this page. Reload to try again. Your saved builds are still in this browser.';

// What this proves: the wording, that a thrown error flips the boundary into its failed state (the static hook React
// calls), what the failed state draws, that Reload reloads, and that a working page gains no markup. What it can't:
// that React calls the hook in a browser, because the server renderer used here never does. That part is React's own.
test('the error screen shows the approved message and a Reload button once a page has failed, and nothing before', () => {
  assert.equal(ERROR_MESSAGE, ERROR_SCREEN_TEXT);
  assert.match(readFileSync('src/ui.tsx', 'utf8'), /\/\*\* Owner-approved wording \(2026-11-10\)\. \*\/\r?\nexport const ERROR_MESSAGE = /);
  // While the page works it draws its children and nothing else, so the pre-built home page is unchanged.
  const fine = createElement('p', null, 'fine');
  assert.equal(renderToStaticMarkup(createElement(ErrorBoundary, null, fine)), '<p>fine</p>');
  // React hands a thrown error to getDerivedStateFromError and renders again with the state it returns.
  assert.deepEqual(new ErrorBoundary({}).state, { failed: false });
  const failed = new ErrorBoundary({ children: fine });
  failed.state = ErrorBoundary.getDerivedStateFromError();
  assert.deepEqual(failed.state, { failed: true });
  const screen = failed.render() as ReactElement;
  assert.equal(
    renderToStaticMarkup(screen),
    `<div class="wrap error-screen"><div class="empty-state card" role="alert"><p>${ERROR_SCREEN_TEXT}</p><button class="btn primary">Reload</button></div></div>`,
  );
  // The button reloads the page.
  const find = (el: ReactElement, type: string): ReactElement | undefined =>
    el.type === type ? el : [el.props.children].flat().filter((c) => c && typeof c === 'object').map((c) => find(c, type)).find(Boolean);
  const button = find(screen, 'button')!;
  const was = Object.getOwnPropertyDescriptor(globalThis, 'location');
  let reloads = 0;
  Object.defineProperty(globalThis, 'location', { value: { reload: () => { reloads++; } }, configurable: true });
  try { button.props.onClick(); } finally { if (was) Object.defineProperty(globalThis, 'location', was); }
  assert.equal(reloads, 1);
  // It wraps the whole app, and logs the error alone.
  assert.match(readFileSync('src/main.tsx', 'utf8'), /<StrictMode>\r?\n {4}<ErrorBoundary>\r?\n {6}<App \/>\r?\n {4}<\/ErrorBoundary>\r?\n {2}<\/StrictMode>/);
  assert.ok(readFileSync('src/ui.tsx', 'utf8').includes('componentDidCatch(error: unknown) { console.error(error); }'));
  assert.equal((readFileSync('src/ui.tsx', 'utf8').match(/console\.\w+\(/g) ?? []).length, 1);
});

/* ------------------------------------------------------------------ the toast, and a link the browser would not copy */

const COPY_LEAD_TEXT = 'Copy this link:';
const CLOSE_TEXT = 'Close';
const COPIED_TEXT = 'Link copied. Anyone who opens it sees this exact build.';

// What this proves: what each kind of toast draws, what the field and the button do when used, which toast hides
// itself, which toast a drawer or a change clears, and that the app's one copy routine hands a refused link to that
// toast. What it can't: the browser's own part (focus, the selection on screen, the timer, the drawer's event),
// because there is no page here; the lines that do those are pinned as written.
test('a link the browser will not copy stays in a read-only field with a Close button; every other toast is as before', () => {
  const url = 'https://share.dropinbuilds.com/b/ar15~ar-upper-a.ar-bbl-b.own-optic?a="1"&b=<2>';
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  let closed = 0;
  const onClose = () => { closed++; };
  // Plain words draw exactly what the app drew before.
  assert.equal(renderToStaticMarkup(createElement(ToastView, { toast: COPIED_TEXT, onClose })), `<div class="toast" role="status">${COPIED_TEXT}</div>`);
  // The link: the old lead words as the field's label, the whole link in a one-line read-only field, and Close.
  assert.equal(COPY_LINK_LEAD, COPY_LEAD_TEXT);
  assert.equal(TOAST_CLOSE, CLOSE_TEXT);
  assert.equal(
    renderToStaticMarkup(createElement(ToastView, { toast: { link: url }, onClose })),
    `<div class="toast toast-link" role="status"><label for="toast-link">${COPY_LEAD_TEXT}</label><input id="toast-link" type="text" readonly="" value="${esc(url)}"/><button type="button" class="btn">${CLOSE_TEXT}</button></div>`,
  );
  // Focusing or clicking the field selects all of it; the button and Escape close the toast, other keys don't.
  const drawn = ToastView({ toast: { link: url }, onClose }) as ReactElement;
  const kids = [drawn.props.children].flat() as ReactElement[];
  const field = kids.find((c) => c.type === 'input')!;
  const button = kids.find((c) => c.type === 'button')!;
  // Both ways of selecting, each time: select() and the whole range (some in-app phone browsers ignore the first).
  let selected = 0;
  const ranges: number[][] = [];
  const event = { currentTarget: { value: url, select: () => { selected++; }, setSelectionRange: (from: number, to: number) => { ranges.push([from, to]); } } };
  field.props.onFocus(event);
  field.props.onClick(event);
  assert.equal(selected, 2);
  assert.deepEqual(ranges, [[0, url.length], [0, url.length]]);
  assert.equal(field.props.id, TOAST_LINK_ID);
  assert.equal(TOAST_LINK_ID, 'toast-link');
  assert.equal(field.props.value, url);
  assert.equal(field.props.readOnly, true);
  assert.equal(field.props.onChange, undefined);
  button.props.onClick();
  assert.equal(closed, 1);
  drawn.props.onKeyDown({ key: 'Enter' });
  drawn.props.onKeyDown({ key: 'a' });
  assert.equal(closed, 1);
  drawn.props.onKeyDown({ key: 'Escape' });
  assert.equal(closed, 2);
  // Only the link stays up; plain words hide after the same 2.8 seconds as before.
  assert.equal(TOAST_MS, 2800);
  assert.equal(toastHideMs(COPIED_TEXT), 2800);
  assert.equal(toastHideMs(`Saved "Mine" to My Builds`), 2800);
  assert.equal(toastHideMs({ link: url }), null);
  assert.equal(toastHideMs({ link: '' }), null);
  // A drawer opening, or the page, platform or build changing, clears a link and nothing else.
  assert.equal(toastAfterChange({ link: url }), null);
  assert.equal(toastAfterChange({ link: '' }), null);
  assert.equal(toastAfterChange(COPIED_TEXT), COPIED_TEXT);
  assert.equal(toastAfterChange(ONE_UNLISTED), ONE_UNLISTED);
  assert.equal(toastAfterChange(''), '');
  assert.equal(toastAfterChange(null), null);
  // The app: one timer rule, one place that copies, and the refused copy goes to the link toast.
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  const ui = readFileSync('src/ui.tsx', 'utf8').replace(/\r\n/g, '\n');
  // Every drawer says so as it opens (the one hook they share, right as the page goes inert), and the app clears a link toast then.
  assert.equal(DRAWER_OPEN, 'drawer-open');
  assert.ok(ui.includes(`    page?.setAttribute('inert', '');\n    document.dispatchEvent(new Event(DRAWER_OPEN));\n`));
  assert.equal(ui.match(/setAttribute\('inert'/g)?.length, 1, 'one place makes the page inert');
  for (const f of ['src/Picker.tsx', 'src/OwnedFinder.tsx']) assert.match(readFileSync(f, 'utf8'), /^  useDrawer\(onClose, \w+\);\r?$/m, f);
  assert.equal(readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx$/.test(f) && readFileSync(`src/${f}`, 'utf8').includes('createPortal(')).sort().join(), 'OwnedFinder.tsx,Picker.tsx', 'a new drawer or modal has to clear the link toast too');
  assert.ok(app.includes(`    const onDrawer = () => setToast(toastAfterChange);\n    document.addEventListener(DRAWER_OPEN, onDrawer);\n    return () => document.removeEventListener(DRAWER_OPEN, onDrawer);\n  }, []);`));
  // A change of page, platform or any build clears it too, but only a toast the draw before already showed, so pressing Copy Link can't dismiss its own toast.
  assert.ok(app.includes(`  const drawnToast = useRef<Toast | null>(null);\n  useEffect(() => { if (drawnToast.current === toast) setToast(toastAfterChange); }, [route, platformId, selections]);\n  useEffect(() => { drawnToast.current = toast; });\n`));
  // Focus: the link's field takes it as the toast appears (plain words never do), and it goes back afterwards only if nothing else has it.
  assert.ok(app.includes(`  useLinkToastFocus(toast);\n`));
  assert.ok(ui.includes(`    if (toast === null || typeof toast === 'string') return;\n    const before = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;\n    document.getElementById(TOAST_LINK_ID)?.focus();\n    return () => { if (document.activeElement === document.body && before?.isConnected) before.focus({ preventScroll: true }); };\n  }, [toast]);`));
  assert.ok(ui.includes(`const selectAll = (field: HTMLInputElement) => { field.select(); field.setSelectionRange(0, field.value.length); };`));
  assert.ok(ui.includes(`onFocus={(e) => selectAll(e.currentTarget)} onClick={(e) => selectAll(e.currentTarget)} />`));
  assert.ok(app.includes(`    const ms = toast ? toastHideMs(toast) : null;\n    if (ms === null) return;\n    const t = setTimeout(() => setToast(null), ms);\n    return () => clearTimeout(t);\n  }, [toast]);`));
  assert.equal((app.match(/setTimeout\(\(\) => setToast\(/g) ?? []).length, 1);
  assert.ok(app.includes(`    try {\n      await navigator.clipboard.writeText(url);\n      setToast('${COPIED_TEXT}');\n    } catch {\n      setToast({ link: url });\n    }`));
  assert.ok(app.includes('{toast && <ToastView toast={toast} onClose={() => setToast(null)} />}'));
  assert.ok(!app.includes('Copy this link'));
  // Every Copy Link button (the builder, My Builds, Community) calls that one routine; nothing else writes to the clipboard.
  assert.equal((app.match(/onCopyLink=\{\((b|s)?\) => copyLink\(/g) ?? []).length, 3);
  const sources = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f)).map((f) => readFileSync(`src/${f}`, 'utf8'));
  // Since 2026-11-27 (P3) Copy Parts List copies too, through copyText in partsList.ts: two places write, and no file but these two names the clipboard.
  assert.equal(sources.join('\n').match(/\.writeText\(/g)?.length, 2);
  assert.equal(app.match(/clipboard/g)?.length, 1);
  assert.equal(readFileSync('src/partsList.ts', 'utf8').match(/\.writeText\(/g)?.length, 1);
  assert.deepEqual(readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f) && /clipboard/i.test(readFileSync(`src/${f}`, 'utf8'))).sort(), ['App.tsx', 'partsList.ts']);
  // A third writer can't come in through copyText either: it is named in exactly two places, its definition and
  // App.tsx's one call for Copy Parts List. And partsList.ts names the clipboard only in copyText: its comment (twice),
  // its parameter and that parameter's type and default, and the one writeText call.
  const copyTextUses = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f))
    .flatMap((f) => [...readFileSync(`src/${f}`, 'utf8').matchAll(/^.*\bcopyText\(.*$/gm)].map((m) => `${f.replace(/\\/g, '/')}: ${m[0].trim()}`));
  assert.deepEqual(copyTextUses.sort(), [
    'App.tsx: onCopyParts={async (text) => { const ok = await copyText(text); if (ok) setToast(PARTS_COPIED); return ok; }}',
    "partsList.ts: export async function copyText(text: string, clipboard: Pick<Clipboard, 'writeText'> | undefined = globalThis.navigator?.clipboard): Promise<boolean> {",
  ]);
  assert.equal(sources.join('\n').match(/\bcopyText\b/g)?.length, 3, 'the definition, the import and the one call');
  assert.equal(readFileSync('src/partsList.ts', 'utf8').match(/clipboard/gi)?.length, 6);
  assert.equal(readFileSync('src/partsList.ts', 'utf8').match(/clipboard[!?]?\.(?!writeText\()\w/g), null, 'no other clipboard method');
  assert.equal(sources.join('\n').match(/onCopyLink=\{/g)?.length, 4, 'the three pages, and the builder handing it to its summary');
  // The wording comment, and the long link can shrink inside the toast instead of pushing past a phone's edge.
  assert.match(readFileSync('src/ui.tsx', 'utf8'), /\/\*\* Owner-approved wording \(2026-11-10\)\. \*\/\r?\nexport const TOAST_CLOSE = 'Close';/);
  const css = readFileSync('src/styles.css', 'utf8');
  assert.match(css, /\.toast \{[^}]*max-width: calc\(100% - 32px\);/);
  assert.match(css, /\.toast-link input \{[^}]*min-width: 0;/);
});

/**
 * A stand-in for the browser's history: a stack of entries, with back() answered later (as browsers do) by flush().
 * It starts on the builder (entry 1) with the home page behind it (entry 0); `at() < 1` means the builder was left.
 */
function fakeHistoryWindow() {
  const stack: { state: unknown; url: string }[] = [{ state: null, url: '/' }, { state: null, url: '/#build' }];
  let at = 1;
  const listeners = new Set<() => void>();
  const queued: (() => void)[] = [];
  const pushes: { state: unknown; url: unknown }[] = [];
  let hashChanges = 0;
  let backs = 0;
  /** The browser's Forward button, answered at once: onto the entry ahead, if there is one. */
  const pressForward = () => {
    if (at === stack.length - 1) return;
    const from = stack[at].url;
    at++;
    if (stack[at].url !== from) hashChanges++;
    for (const f of [...listeners]) f();
  };
  const win = {
    history: {
      get state() { return stack[at].state; },
      pushState(state: unknown, _unused: string, url?: string | null) {
        pushes.push({ state, url });
        stack.splice(at + 1, stack.length, { state, url: url ?? stack[at].url });
        at++;
      },
      replaceState(state: unknown, _unused: string, url?: string | null) { stack[at] = { state, url: url ?? stack[at].url }; },
      back() {
        backs++;
        queued.push(() => {
          if (at === 0) return;
          const from = stack[at].url;
          at--;
          if (stack[at].url !== from) hashChanges++;
          for (const f of [...listeners]) f();
        });
      },
    },
    addEventListener(type: string, f: () => void) { if (type === 'popstate') listeners.add(f); },
    removeEventListener(type: string, f: () => void) { if (type === 'popstate') listeners.delete(f); },
  };
  const flush = () => { while (queued.length) queued.shift()!(); };
  return { win, flush, at: () => at, url: () => stack[at].url, pushes, hashChanges: () => hashChanges, pressBack: () => { win.history.back(); flush(); }, pressForward, backs: () => backs };
}

test('Back closes an open drawer without leaving the builder, and a drawer closed another way takes its history entry with it', () => {
  // Back with a drawer open: the drawer is told to close, and the page is still the builder.
  let h = fakeHistoryWindow();
  let hold = DrawerBack.createDrawerHistory(h.win);
  let closed = 0;
  let release = hold(() => { closed++; });
  assert.equal(h.at(), 2, 'opening a drawer adds one entry');
  assert.equal(h.pushes.length, 1);
  assert.equal(h.pushes[0].url, undefined, 'the entry has the page\'s own address, so the app\'s hashchange listener hears nothing');
  assert.equal(h.url(), '/#build');
  h.pressBack();
  assert.equal(closed, 1);
  assert.equal(h.at(), 1, 'still on the builder');
  // The drawer then goes (React runs the release as it unmounts): nothing more happens to the history.
  release();
  h.flush();
  assert.equal(h.at(), 1);
  assert.equal(closed, 1);
  // The next Back is the browser's own: it leaves the builder as it always did, and no drawer is told anything.
  h.pressBack();
  assert.equal(h.at(), 0);
  assert.equal(closed, 1);

  // Closed another way (the Close button, Escape, the scrim, choosing a part): its entry is removed, and nothing closes twice.
  h = fakeHistoryWindow();
  hold = DrawerBack.createDrawerHistory(h.win);
  closed = 0;
  release = hold(() => { closed++; });
  assert.equal(h.at(), 2);
  release();
  h.flush();
  assert.equal(h.at(), 1, 'back on the builder\'s own entry');
  assert.equal(closed, 0);
  assert.equal(h.hashChanges(), 0, 'the address never changed');
  release();
  h.flush();
  assert.equal(h.at(), 1, 'a second release does nothing');
  // The same page then opens another drawer: Back closes that one, and it isn't mistaken for the earlier removal.
  let second = 0;
  const releaseSecond = hold(() => { second++; });
  assert.equal(h.at(), 2);
  h.pressBack();
  assert.equal(second, 1);
  assert.equal(h.at(), 1);
  releaseSecond();
  h.flush();
  assert.equal(h.at(), 1);

  // One drawer closes and another opens before the browser has answered the first one's removal:
  // the second stays open, on an entry of its own, and Back still closes it without leaving.
  h = fakeHistoryWindow();
  hold = DrawerBack.createDrawerHistory(h.win);
  let a = 0;
  let b = 0;
  const releaseA = hold(() => { a++; });
  releaseA();
  const releaseB = hold(() => { b++; });
  h.flush();
  assert.deepEqual([a, b], [0, 0], 'the removal of the first is not read as Back for the second');
  assert.ok(h.at() >= 2, 'the open drawer still has an entry between it and the builder');
  h.pressBack();
  assert.deepEqual([a, b], [0, 1]);
  assert.ok(h.at() >= 1, 'still on the builder');
  releaseB();
  h.flush();
  assert.ok(h.at() >= 1);
  assert.equal(h.url(), '/#build');

  // The app moved to another page while the drawer was open (its own pushState): the drawer's release leaves that alone.
  h = fakeHistoryWindow();
  hold = DrawerBack.createDrawerHistory(h.win);
  release = hold(noop);
  h.win.history.pushState(null, '', '/#saved');
  release();
  h.flush();
  assert.equal(h.url(), '/#saved', 'no step back that would undo the page change');
  assert.equal(h.hashChanges(), 0);

  // Forward onto a drawer's old entry (the drawer was closed by Back) opens nothing, and leaves that entry current
  // with no drawer open: the next drawer reuses it rather than adding one.
  h = fakeHistoryWindow();
  hold = DrawerBack.createDrawerHistory(h.win);
  closed = 0;
  release = hold(() => { closed++; });
  h.pressBack();
  release();
  h.flush();
  h.pressForward();
  assert.equal(h.at(), 2, 'on the old drawer entry');
  assert.equal(closed, 1, 'Forward closes nothing');
  let reopened = 0;
  const releaseReopened = hold(() => { reopened++; });
  assert.equal(h.at(), 2, 'no second entry');
  assert.equal(h.pushes.length, 1);
  h.pressBack();
  assert.equal(reopened, 1);
  assert.equal(h.at(), 1);
  releaseReopened();
  h.flush();
  assert.equal(h.at(), 1);

  // A browser that refuses history changes (a sandboxed frame): the drawer just works as before.
  const refused = { history: { state: null, pushState() { throw new Error('no'); }, replaceState() { throw new Error('no'); }, back() { throw new Error('never asked'); } }, addEventListener: noop, removeEventListener: noop };
  const none = DrawerBack.createDrawerHistory(refused)(() => assert.fail('never closed by Back'));
  none();

  // The shared drawer hook: every drawer built on it (the picker, Parts I Own) gets this, with the newest close routine.
  const ui = readFileSync('src/ui.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(ui.includes(`    const release = holdDrawer(() => closeFn.current());\n`));
  assert.ok(ui.includes(`      release();\n`));
  assert.equal(ui.match(/ = holdDrawer\(/g)?.length, 1);
  // One keeper for the page, made once as the page opens and shared by every drawer: a keeper per drawer would each
  // hear every Back press, and each would count the other's steps as the visitor's.
  assert.equal(ui.match(/createDrawerHistory\(window\)/g)?.length, 1, 'one history keeper for the page');
  assert.ok(ui.includes(`const drawerHistory = typeof window === 'undefined' ? null : createDrawerHistory(window);\n`));
  assert.ok(ui.includes(`function holdDrawer(onBack: () => void) {\n  return drawerHistory ? drawerHistory(onBack) : () => {};\n}\n`));
  assert.equal(ui.match(/\bdrawerHistory\b(?!\.ts|')/g)?.length, 3, 'made once, used in one place');
  // The app's own routing is untouched: it listens for hashchange only, and the drawer never changes the address.
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.doesNotMatch(app, /popstate/);
  assert.ok(app.includes(`window.addEventListener('hashchange', onHash);`));
  const keeper = readFileSync('src/drawerHistory.ts', 'utf8');
  assert.doesNotMatch(keeper, /location|hashchange/);
  assert.equal(keeper.match(/\.pushState\(/g)?.length, 1);
  assert.match(keeper, /\.pushState\(entry, ''\);/);
});

test('two drawers open at once each have their own history entry: Back closes the newest, then the one under it, and never leaves the builder early', () => {
  // The page can't open two today (the page behind a drawer can't be used), but the keeper doesn't rely on that.
  let h = fakeHistoryWindow();
  let hold = DrawerBack.createDrawerHistory(h.win);
  let told: string[] = [];
  let releaseA = hold(() => { told.push('a'); });
  let releaseB = hold(() => { told.push('b'); });
  assert.equal(h.at(), 3, 'an entry each');
  assert.equal(h.pushes.length, 2);
  assert.equal(h.url(), '/#build');
  // Back, Back: the newest drawer first, then the older one, each still on the builder.
  h.pressBack();
  assert.deepEqual(told, ['b']);
  assert.equal(h.at(), 2);
  releaseB();
  h.flush();
  assert.equal(h.at(), 2, 'the drawer Back closed has no entry left to remove, and the other drawer keeps its own');
  h.pressBack();
  assert.deepEqual(told, ['b', 'a']);
  assert.equal(h.at(), 1, 'still on the builder');
  releaseA();
  h.flush();
  assert.equal(h.at(), 1);
  assert.equal(h.hashChanges(), 0);
  // Only now does Back leave, and it tells no drawer anything.
  h.pressBack();
  assert.equal(h.at(), 0);
  assert.deepEqual(told, ['b', 'a']);

  // The newest is closed by its Close button: one entry goes, and Back then closes the one under it.
  h = fakeHistoryWindow();
  hold = DrawerBack.createDrawerHistory(h.win);
  told = [];
  releaseA = hold(() => { told.push('a'); });
  releaseB = hold(() => { told.push('b'); });
  releaseB();
  h.flush();
  assert.equal(h.at(), 2);
  assert.deepEqual(told, []);
  h.pressBack();
  assert.deepEqual(told, ['a']);
  assert.equal(h.at(), 1);
  releaseA();
  h.flush();
  assert.equal(h.at(), 1);

  // The older one goes first while the newer stays open: the newer one is the one Back then closes, and only once.
  h = fakeHistoryWindow();
  hold = DrawerBack.createDrawerHistory(h.win);
  told = [];
  releaseA = hold(() => { told.push('a'); });
  releaseB = hold(() => { told.push('b'); });
  releaseA();
  h.flush();
  assert.equal(h.at(), 2, 'one entry left for the one drawer left');
  assert.deepEqual(told, []);
  h.pressBack();
  assert.deepEqual(told, ['b'], 'not the drawer that had already gone');
  assert.equal(h.at(), 1);
  releaseB();
  h.flush();
  assert.equal(h.at(), 1);

  // A drawer closed by its Close button is forgotten: a later Back is the browser's own and tells it nothing.
  h = fakeHistoryWindow();
  hold = DrawerBack.createDrawerHistory(h.win);
  told = [];
  releaseA = hold(() => { told.push('a'); });
  releaseA();
  h.flush();
  h.pressBack();
  assert.deepEqual(told, []);
  assert.equal(h.at(), 0);

  // A second drawer opened while the first one's entry is current never takes that entry over.
  const keeper = readFileSync('src/drawerHistory.ts', 'utf8');
  assert.ok(keeper.includes('if (isDrawerEntry(win.history.state) && ownSteps === 0 && open.length === 0) win.history.replaceState(entry, \'\');'));
});

test('a page that opens on a drawer\'s leftover history entry steps back off it once, so the first Back press is not a dead one', () => {
  // A reload (or a tab the phone discarded and restored) with a drawer open: the drawer is gone, its entry is current.
  let h = fakeHistoryWindow();
  DrawerBack.createDrawerHistory(h.win)(noop);
  assert.equal(h.at(), 2);
  let closed = 0;
  // The page opens again: a new keeper, no drawer.
  let hold = DrawerBack.createDrawerHistory(h.win);
  assert.equal(h.backs(), 1, 'one step back, asked for as the page opens');
  h.flush();
  assert.equal(h.at(), 1, 'on the builder\'s own entry');
  assert.equal(h.url(), '/#build');
  assert.equal(h.hashChanges(), 0, 'the address is the same, so the app\'s page routing hears nothing');
  // The first Back now does what it says.
  h.pressBack();
  assert.equal(h.at(), 0);

  // It is one step, once: nothing more is asked for however long the page stays open, drawers or not.
  h = fakeHistoryWindow();
  DrawerBack.createDrawerHistory(h.win)(noop);
  hold = DrawerBack.createDrawerHistory(h.win);
  h.flush();
  assert.equal(h.backs(), 1);
  let release = hold(() => { closed++; });
  assert.equal(h.at(), 2, 'the next drawer gets an entry of its own');
  h.pressBack();
  assert.equal(closed, 1);
  assert.equal(h.at(), 1);
  release();
  h.flush();
  assert.equal(h.at(), 1);
  assert.equal(h.backs(), 2, 'the page-open step and the visitor\'s own Back, nothing else');

  // A page that opens on an ordinary entry is left alone: no step back, so it can never leave the site.
  h = fakeHistoryWindow();
  hold = DrawerBack.createDrawerHistory(h.win);
  h.flush();
  assert.equal(h.backs(), 0);
  assert.equal(h.at(), 1);
  // Even two leftover entries in a row cost one step, never a run of them (the second heals when a drawer next opens and closes).
  h = fakeHistoryWindow();
  h.win.history.pushState({ drawer: 1 }, '');
  h.win.history.pushState({ drawer: 2 }, '');
  hold = DrawerBack.createDrawerHistory(h.win);
  h.flush();
  assert.equal(h.backs(), 1);
  assert.equal(h.at(), 2);
  release = hold(noop);
  assert.equal(h.at(), 2, 'reused');
  release();
  h.flush();
  assert.equal(h.at(), 1);

  // A drawer that opens before the browser has answered that step (a price-drop link opens the picker with the page):
  // it stays open, it isn't told to close by our own step, and Back still closes it on the builder.
  h = fakeHistoryWindow();
  DrawerBack.createDrawerHistory(h.win)(noop);
  hold = DrawerBack.createDrawerHistory(h.win);
  closed = 0;
  release = hold(() => { closed++; });
  h.flush();
  assert.equal(closed, 0);
  assert.ok(h.at() >= 2, 'an entry still stands between the drawer and the builder');
  h.pressBack();
  assert.equal(closed, 1);
  assert.ok(h.at() >= 1, 'still on the builder');
  assert.equal(h.url(), '/#build');
  release();
  h.flush();
  assert.ok(h.at() >= 1);
  assert.equal(h.hashChanges(), 0);

  // A browser that refuses: nothing breaks, and nothing is counted as a step on its way.
  const refused = { history: { state: { drawer: 1 }, pushState() { throw new Error('no'); }, replaceState() { throw new Error('no'); }, back() { throw new Error('no'); } }, addEventListener: noop, removeEventListener: noop };
  DrawerBack.createDrawerHistory(refused)(() => assert.fail('never closed by Back'))();
  // The step is taken only on our own mark, and only where the keeper is made.
  const keeper = readFileSync('src/drawerHistory.ts', 'utf8');
  assert.equal(keeper.match(/\.back\(\)/g)?.length, 2, 'the page-open step and a closed drawer\'s own');
  assert.doesNotMatch(keeper, /\.go\(|\.forward\(|while \(|for \(/);
});

/* ------------------------------------------------------------------ Undo for every whole-build replace */

const UNDO_TEXT = 'Undo';
const CLEARED_BUILD = 'Cleared the build.';

// What this proves: what the Undo toast draws, what its button, keys, pointer and focus do, how long it stays, the
// exact words, and that every replace (pure state in, state out) hands back an undo that restores the build, its owned
// marks and the saved or community build it was. What it can't: the browser's own part (the timer running, focus
// moving to the button for a keyboard user), because there is no page here; the lines that do those are pinned.
test('the Undo toast is words and a real button; it stays at least 8 seconds and never goes while pointed at or focused', () => {
  let undone = 0;
  let closed = 0;
  const toast = { text: CLEARED_BUILD, undo: () => { undone++; } };
  const onClose = () => { closed++; };
  assert.equal(UNDO_LABEL, UNDO_TEXT);
  assert.equal(
    renderToStaticMarkup(createElement(ToastView, { toast, onClose })),
    `<div class="toast toast-undo" role="status"><span id="toast-undo-text">${CLEARED_BUILD}</span><button type="button" class="btn" aria-describedby="toast-undo-text">${UNDO_TEXT}</button></div>`,
  );
  assert.equal(TOAST_UNDO_TEXT_ID, 'toast-undo-text');
  // Each Undo toast is drawn afresh, so a second one right after a first takes its own reading of where the focus was:
  // the same toast keeps its key from draw to draw, and another toast has another key even with the same words.
  const keyOf = (t: typeof toast) => (ToastView({ toast: t, onClose }) as ReactElement).key;
  assert.ok(keyOf(toast) !== null);
  assert.equal(keyOf(toast), keyOf(toast));
  assert.notEqual(keyOf({ ...toast }), keyOf(toast));
  // The button undoes; Escape closes; pointing at it or focusing inside it holds it, leaving lets it go.
  const held: [string, boolean][] = [];
  const drawn = UndoToastBody({ toast, onClose, onHold: (how, on) => { held.push([how, on]); } }) as ReactElement;
  const button = ([drawn.props.children].flat() as ReactElement[]).find((c) => c.type === 'button')!;
  assert.equal(button.props.type, 'button');
  button.props.onClick();
  assert.equal(undone, 1);
  drawn.props.onKeyDown({ key: 'Enter' });
  assert.equal(closed, 0);
  drawn.props.onKeyDown({ key: 'Escape' });
  assert.equal(closed, 1);
  drawn.props.onMouseEnter();
  drawn.props.onFocus();
  drawn.props.onMouseLeave();
  drawn.props.onBlur();
  assert.deepEqual(held, [['pointer', true], ['focus', true], ['pointer', false], ['focus', false]]);
  // It times itself (the app's timer leaves it alone), for 10 seconds, and only while nothing holds it.
  assert.ok(UNDO_TOAST_MS >= 8000);
  assert.equal(UNDO_TOAST_MS, 10000);
  assert.equal(toastHideMs(toast), null);
  const ui = readFileSync('src/ui.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(ui.includes(`    if (held.pointer || held.focus) return;\n    const t = setTimeout(() => close.current(), UNDO_TOAST_MS);\n    return () => clearTimeout(t);\n  }, [toast, held.pointer, held.focus]);`));
  // A keyboard user's focus goes to the button as the toast appears, and back afterwards; a mouse or touch user's focus is left alone.
  assert.ok(ui.includes(`el.matches(':focus-visible') ? el : null`));
  assert.ok(ui.includes(`    if (!from) return;\n    button.current?.focus({ preventScroll: true });\n`));
  // A drawer opening, or the page, platform or build changing afterwards, clears it: Undo would then throw away the newer change.
  assert.equal(toastAfterChange(toast), null);
  // Plain words and the link are as they were.
  assert.equal(toastHideMs(CLEARED_BUILD), 2800);
  assert.equal(renderToStaticMarkup(createElement(ToastView, { toast: CLEARED_BUILD, onClose })), `<div class="toast" role="status">${CLEARED_BUILD}</div>`);
  const css = readFileSync('src/styles.css', 'utf8');
  assert.match(css, /\.toast-undo \{[^}]*width: max-content;/);
});

test('the Undo toast wording is the approved wording', () => {
  assert.equal(CLEARED_TEXT, CLEARED_BUILD);
  assert.equal(startedOverText('Base'), 'Started over from Base.');
  assert.equal(startedOverText('Budget'), 'Started over from Budget.');
  assert.equal(startedOverText('Best Value'), 'Started over from Best Value.');
  assert.equal(startedOverText('Premium'), 'Started over from Premium.');
  assert.equal(openedFactoryText('AR-15'), LINK_FACTORY_AR15);
  // The same patterns for the other replaces.
  assert.equal(openedLinkText('AR-15'), 'Opened the AR-15 build from the link. Your earlier build is one tap away.');
  assert.equal(openedText('Budget AR-15'), 'Opened Budget AR-15.');
  assert.equal(switchedText('G17'), 'Switched to G17.');
  const src = readFileSync('src/draft.ts', 'utf8');
  for (const name of ['CLEARED_TEXT', 'startedOverText', 'openedFactoryText', 'openedLinkText', 'openedText', 'switchedText'])
    assert.match(src, new RegExp(`/\\*\\* Owner-approved wording \\(2026-11-27\\)[^\\n]*\\*/\\r?\\nexport const ${name} = `), name);
  assert.match(readFileSync('src/ui.tsx', 'utf8'), /\/\*\* Owner-approved wording \(2026-11-27\)\. \*\/\r?\nexport const UNDO_LABEL = 'Undo';/);
  // The starter chips say their own names, which are the approved four.
  assert.deepEqual(STARTER_NAMES, { budget: 'Budget', value: 'Best Value', premium: 'Premium' });
});

test('every whole-build replace can be undone: starter chips, Clear Build, the model chips and Open in Builder', () => {
  const base = baseSelection(ar15);
  const budget = presetSelection(ar15, 'budget');
  const mine: Selection = { ...budget, '+barrel': 'own', '+optic': 'other', '@light': 'r45' };
  const glockMine: Selection = { slide: 'g19-slide-g5', '+slide': 'own' };
  const before: Draft = { platform: 'ar15', selections: { ar15: mine, glock9: glockMine }, openSavedId: 'saved-1', community: null };
  const snapshot = JSON.stringify(before);

  // A starter chip, Clear Build, or a model chip: the build on this platform is replaced and leaves its saved build.
  for (const sel of [presetSelection(ar15, 'premium'), base, {}] as Selection[]) {
    const { next, undo } = replaceDraft(before, 'ar15', sel);
    assert.deepEqual(next, { platform: 'ar15', selections: { ar15: sel, glock9: glockMine }, openSavedId: null, community: null });
    assert.ok(undo, 'undo offered');
    // Undo: the selection with its owned marks and placements, and the saved build it was, exactly.
    assert.deepEqual(undo(next), before);
    assert.equal(undo(next).selections.ar15, mine);
  }
  // The same for a community build that was open.
  const shared: Draft = { ...before, openSavedId: null, community: COMMUNITY_OPEN };
  const cleared = replaceDraft(shared, 'ar15', {});
  assert.deepEqual(cleared.undo!(cleared.next), shared);
  // Open in Builder (My Builds, Community, Compare, a starter card): the build opens with what it is, and Undo puts the earlier one back.
  const fromSaved = replaceDraft(before, 'ar15', base, 'saved-2');
  assert.deepEqual(fromSaved.next, { platform: 'ar15', selections: { ar15: base, glock9: glockMine }, openSavedId: 'saved-2', community: null });
  assert.notEqual(fromSaved.next.selections.ar15, base, 'a copy, so editing it never edits the saved build');
  assert.deepEqual(fromSaved.undo!(fromSaved.next), before);
  const fromCommunity = replaceDraft(before, 'ar15', base, null, COMMUNITY_OPEN);
  assert.deepEqual(fromCommunity.next, { platform: 'ar15', selections: { ar15: base, glock9: glockMine }, openSavedId: null, community: COMMUNITY_OPEN });
  assert.deepEqual(fromCommunity.undo!(fromCommunity.next), before);
  // Opening a build for another platform replaces that platform's build; Undo shows the one replaced. The saved build belonged to the AR-15 builder.
  const other = replaceDraft(before, 'glock9', baseSelection(glock), 'saved-3');
  assert.deepEqual(other.next, { platform: 'glock9', selections: { ar15: mine, glock9: baseSelection(glock) }, openSavedId: 'saved-3', community: null });
  assert.deepEqual(other.undo!(other.next), { platform: 'glock9', selections: { ar15: mine, glock9: glockMine }, openSavedId: null, community: null });
  // The same with a community build open in the AR-15 builder: it isn't the Glock build's, before or after Undo.
  const otherShared = replaceDraft(shared, 'glock9', baseSelection(glock));
  assert.deepEqual(otherShared.undo!(otherShared.next), { platform: 'glock9', selections: { ar15: mine, glock9: glockMine }, openSavedId: null, community: null });
  // Undo keeps what other builders have gained since.
  const later = { ...fromSaved.next, selections: { ...fromSaved.next.selections, ar9: { barrel: 'x' } } };
  assert.deepEqual(fromSaved.undo!(later).selections, { ar15: mine, glock9: glockMine, ar9: { barrel: 'x' } });
  // Nothing was lost: no Undo. A builder never opened, a cleared build, or placements with no parts.
  for (const selections of [{}, { ar15: {} }, { ar15: { '@light': 'r45' } }, { glock9: glockMine }] as Record<string, Selection>[])
    assert.equal(replaceDraft({ ...before, selections }, 'ar15', budget).undo, null, JSON.stringify(selections));
  // In the builder, the build on screen may be the factory build of a builder not touched yet: that can be undone too, back to untouched.
  const untouched: Draft = { platform: 'ar15', selections: { glock9: glockMine }, openSavedId: null, community: null };
  const shown = replaceDraft(untouched, 'ar15', {}, null, null, base);
  assert.deepEqual(shown.next.selections, { ar15: {}, glock9: glockMine });
  assert.deepEqual(shown.undo!(shown.next), untouched);
  assert.ok(!('ar15' in shown.undo!(shown.next).selections));
  assert.equal(replaceDraft(untouched, 'ar15', budget, null, null, {}).undo, null);
  // None of it changes the draft it was given.
  assert.equal(JSON.stringify(before), snapshot);

  // The builder: each chip hands its words to the one replace routine.
  const builder = readFileSync('src/BuilderPage.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(builder.includes(`startOver(baseSelection({ ...platform, presets: m.presets, base: m.base }), switchedText(m.short));`), 'model chips');
  assert.ok(builder.includes(`onClick={() => { startOver(baseSelection(starter), startedOverText('Base')); setOpenSlot(null); }}`), 'Base');
  assert.ok(builder.includes(`onClick={() => { startOver(sel, startedOverText(TIER_LABEL[t])); setOpenSlot(null); }}`), 'Budget, Best Value, Premium');
  assert.ok(builder.includes(`onClick={() => { startOver({}, CLEARED_TEXT); setOpenSlot(null); }}`), 'Clear Build');
  assert.equal(builder.match(/startOver\(/g)?.length, 4);
  // The app: the builder's chips and every Open in Builder go through it, and it's the only thing that makes an Undo toast.
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(app.includes([
    '  const replaceBuild = (pid: string, sel: Selection, said: string, savedId: string | null = null, community: CommunityBuild | null = null, shown?: Selection) => {',
    '    const { next, undo } = replaceDraft(draft, pid, sel, savedId, community, shown);',
    '    const back = undoAfter(toast === offered.current?.toast ? offered.current : null, draft, undo);',
    '    setDraft(next);',
    '    if (back) offerUndo(said, next, back);',
    '  };',
  ].join('\n')));
  assert.ok(app.includes([
    '  const offerUndo = (said: string, after: Draft, undo: (now: Draft) => Draft) => {',
    '    const shown = undoToast(said, undo);',
    '    offered.current = { toast: shown, after, undo };',
    '    setToast(shown);',
    '  };',
  ].join('\n')));
  // Undo works on the builder as it is when pressed, not as it was when the toast was made; and putting a draft in sets all four parts of it.
  assert.ok(app.includes(`  const latest = useRef(draft);\n  latest.current = draft;\n`));
  assert.ok(app.includes(`  const setDraft = (d: Draft) => { setPlatformId(d.platform); setSelections(d.selections); setOpenSavedId(d.openSavedId); setCommunityOpen(d.community); noteOwed.current = false; };\n`));
  assert.ok(app.includes(`  const undoToast = (text: string, undo: (now: Draft) => Draft): Toast => ({ text, undo: () => { setDraft(undo(latest.current)); setToast(null); } });\n`));
  assert.ok(app.includes(`startOver={(sel, said) => replaceBuild(platformId, sel, said, null, null, selOf(platformId))}`));
  assert.ok(app.includes(`onOpen={(b) => { replaceBuild(b.platform, selectionFromParts(b.platform, b.parts), openedText(b.name), null, b); go('build'); }}`), 'Community');
  assert.ok(app.includes(`onOpenStarter={(fb) => { replaceBuild(fb.platform.id, fb.selection, openedText(fb.name)); go('build'); }}`), 'starter cards');
  assert.ok(app.includes(`onOpen={(s) => { replaceBuild(s.platform, s.selection, openedText(s.name), s.id); go('build'); }}`), 'My Builds');
  assert.ok(app.includes(`onOpen={(item) => { replaceBuild(item.platform, item.selection, openedText(item.name)); go('build'); }}`), 'Compare');
  assert.equal(app.match(/replaceBuild\(/g)?.length, 5);
  assert.equal(app.match(/undoToast\(/g)?.length, 1, 'only where an Undo is offered');
  assert.equal(app.match(/offerUndo\(/g)?.length, 2, 'a replace, and a link as the page opens');
  assert.doesNotMatch(app, /openInBuilder/);
});

test('a second replace while Undo is still on offer and the build is unedited keeps the first build as what Undo puts back', () => {
  const budget = presetSelection(ar15, 'budget');
  const premium = presetSelection(ar15, 'premium');
  const mine: Selection = { ...baseSelection(ar15), '+barrel': 'own', '@light': 'r45' };
  const glockMine: Selection = { slide: 'g19-slide-g5', '+slide': 'own' };
  const before: Draft = { platform: 'ar15', selections: { ar15: mine, glock9: glockMine }, openSavedId: 'saved-1', community: null };
  const snapshot = JSON.stringify(before);

  // Budget, then Premium while Budget's Undo toast is still up: Undo puts back the visitor's own build, not Budget.
  const first = replaceDraft(before, 'ar15', budget);
  const offered = { after: first.next, undo: first.undo! };
  const second = replaceDraft(first.next, 'ar15', premium);
  assert.deepEqual(second.undo!(second.next), first.next, 'on its own, the second Undo is one level');
  const back = undoAfter(offered, first.next, second.undo)!;
  assert.deepEqual(back(second.next), before);
  assert.equal(back(second.next).selections.ar15, mine);
  // And a third: Clear Build straight after.
  const third = replaceDraft(second.next, 'ar15', {});
  assert.deepEqual(undoAfter({ after: second.next, undo: back }, second.next, third.undo)!(third.next), before);
  // Clear Build then Budget: the second replace loses nothing itself, and Undo is still offered, back to the visitor's build.
  const cleared = replaceDraft(before, 'ar15', {});
  const refilled = replaceDraft(cleared.next, 'ar15', budget);
  assert.equal(refilled.undo, null);
  assert.deepEqual(undoAfter({ after: cleared.next, undo: cleared.undo! }, cleared.next, refilled.undo)!(refilled.next), before);
  // A link that replaced the build as the page opened, then a starter chip: the same.
  const link = openDraft({ platform: 'ar15', selections: before.selections }, { openSavedId: 'saved-1', community: null }, { platform: 'ar15', selection: budget }, false, [{ id: 'saved-1', platform: 'ar15' }]);
  const chip = replaceDraft(link.draft, 'ar15', premium);
  assert.deepEqual(undoAfter({ after: link.draft, undo: link.undo! }, link.draft, chip.undo)!(chip.next), before);
  // The first replace opened another platform's builder, the second is on it: both builds go back as they were.
  const glockOpened = replaceDraft(before, 'glock9', baseSelection(glock), 'saved-3');
  const glockCleared = replaceDraft(glockOpened.next, 'glock9', {});
  assert.deepEqual(undoAfter({ after: glockOpened.next, undo: glockOpened.undo! }, glockOpened.next, glockCleared.undo)!(glockCleared.next), { ...before, platform: 'glock9', openSavedId: null });
  // A second replace on another platform's builder: Undo puts both builds back, and shows the first.
  const glockNext = replaceDraft(first.next, 'glock9', baseSelection(glock));
  assert.deepEqual(undoAfter(offered, first.next, glockNext.undo)!(glockNext.next), before);
  // Whatever other builders have gained since stays.
  assert.deepEqual(back({ ...second.next, selections: { ...second.next.selections, ar9: { barrel: 'x' } } }).selections, { ar15: mine, glock9: glockMine, ar9: { barrel: 'x' } });

  // Edited since the first replace: Undo is one level, back to the edited build.
  const edited: Draft = { ...first.next, selections: { ...first.next.selections, ar15: { ...first.next.selections.ar15, '+barrel': 'own' } } };
  const afterEdit = replaceDraft(edited, 'ar15', premium);
  assert.equal(undoAfter(offered, edited, afterEdit.undo), afterEdit.undo);
  assert.deepEqual(afterEdit.undo!(afterEdit.next), edited);
  // The same when anything else about the builder has changed: saved as a new build, shared, another platform shown, or an edit on any platform.
  for (const now of [{ ...first.next, openSavedId: 'saved-9' }, { ...first.next, community: COMMUNITY_OPEN }, { ...first.next, platform: 'glock9' }, { ...first.next, selections: { ...first.next.selections } }] as Draft[])
    assert.equal(undoAfter(offered, now, second.undo), second.undo, JSON.stringify(now).slice(0, 60));
  // The toast has gone (nothing on offer): one level, and no Undo when nothing was lost.
  assert.equal(undoAfter(null, first.next, second.undo), second.undo);
  assert.equal(undoAfter(null, cleared.next, null), null);
  assert.equal(JSON.stringify(before), snapshot);

  // The app: what is on offer is the Undo whose toast is the one up now, and the draft that replace left.
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(app.includes(`  const offered = useRef<{ toast: Toast; after: Draft; undo: (now: Draft) => Draft } | null>(null);\n`));
  assert.ok(app.includes(`    const back = undoAfter(toast === offered.current?.toast ? offered.current : null, draft, undo);\n`));
});

test('a link that replaced a build still shows its unlisted-parts note once the Undo toast has gone, and a price drop waits', () => {
  const undo = { text: LINK_FACTORY_AR15, undo: () => {} };
  // The note is due when it's owed, a toast was up at the last draw, and none is up now.
  assert.equal(noteDue(true, undo, null), true, 'the Undo toast timed out, was closed, or went with an edit');
  assert.equal(noteDue(true, 'Saved "Mine" to My Builds', null), true, 'another toast took its place first, and has now gone');
  assert.equal(noteDue(true, undo, undo), false, 'still up');
  assert.equal(noteDue(true, undo, 'Saved "Mine" to My Builds'), false, 'another toast is up');
  assert.equal(noteDue(true, null, null), false, 'as the page opens, before the Undo toast has been drawn');
  assert.equal(noteDue(true, null, undo), false);
  assert.equal(noteDue(false, undo, null), false, 'nothing owed: no link note, Undo was pressed, or the build was replaced again');
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  // It's owed from the load where the link's Undo toast took its place (pinned with that toast, above), shown once, with the same words as ever.
  assert.ok(app.includes(`  const noteOwed = useRef(false);\n`));
  const shows = app.indexOf(`  useEffect(() => { if (noteDue(noteOwed.current, drawnToast.current, toast)) { noteOwed.current = false; setToast(linkNote); } }, [toast]);\n`);
  assert.ok(shows > 0 && shows < app.indexOf(`  useEffect(() => { drawnToast.current = toast; });\n`), 'it reads the toast the draw before showed, so it runs before that is updated');
  // Undo, or replacing the build again, takes the link's build off the screen: the note is dropped (both go through setDraft).
  assert.ok(app.includes(`setCommunityOpen(d.community); noteOwed.current = false; };\n`));
  assert.ok(app.includes(`undo: () => { setDraft(undo(latest.current)); setToast(null); } });\n`));
  assert.equal(app.match(/noteOwed\.current = /g)?.length, 3, 'owed as the page opens; dropped when shown and when the build is replaced or put back');
  // The price drop: its toast would be replaced by the link's Undo toast on that load, so it isn't marked as told and the next visit tells it.
  const at = app.indexOf(`    if (linkNote || opening.undo) return;\n`);
  assert.ok(at > 0 && at < app.indexOf(`localStorage.setItem(DROPS_SEEN_KEY, seen);`), 'checked before the drop is marked as told');
  assert.equal(app.match(/DROPS_SEEN_KEY, /g)?.length, 1);
});

/* ------------------------------------------------------------------ same product, one price (Part.sameAs) */

// A copy (sameAs) is the same product under a second id, for another platform. Its links, live and list prices and
// price history are its main copy's; its slot, attrs, specs and its place in saved builds are its own. Its weight is
// its own entry in data/weights.json when it has one, and its main copy's otherwise. The parts here are made up, and
// everything filed for them is in memory only, until the test ends.
const SYN_MAIN = 'syn-main-dot';
const SYN_COPY = 'syn-copy-dot';
const RAW_LIVE = (PRICES_JSON as unknown as { offers: Record<string, Record<string, Offer>> }).offers;
const RAW_LIST = LIST_PRICES_JSON as unknown as { from: string[]; factory: string[]; parts: Record<string, { basis: 'list' | 'factory'; retailer: string; price: number; url?: string; asOf: string }> };
const RAW_WEIGHTS = (WEIGHTS_JSON as unknown as { parts: Record<string, { oz: number; basis: string; src: string | null }> }).parts;
/** Rows fileRow has changed in the running test, so a row changed twice is still put back as the test found it. */
const FILED = new Map<object, Set<string>>();
/** Puts a row in a data file's table for the test only. `undefined` takes the row out. */
function fileRow<T>(t: TestContext, table: Record<string, T>, id: string, row: T | undefined) {
  const ids = FILED.get(table) ?? new Set<string>();
  FILED.set(table, ids);
  if (!ids.has(id)) {
    ids.add(id);
    const had = Object.prototype.hasOwnProperty.call(table, id);
    const was = table[id];
    t.after(() => { ids.delete(id); if (had) table[id] = was; else delete table[id]; });
  }
  if (row === undefined) delete table[id]; else table[id] = row;
}
/** The made-up pair as the catalog would write them: equal brand, name, part number and estimate offers. */
const synInputs = () => {
  const shared = { brand: 'Synthetic', name: 'Dot 2 MOA', mpn: 'SYN-2', offers: [['BRN', 100], ['OP', 90, false]] as [string, number, boolean?][] };
  return {
    main: { ...shared, id: SYN_MAIN, specs: ['Low mount'], attrs: { mount: 'low' } },
    copy: { ...shared, id: SYN_COPY, sameAs: SYN_MAIN, specs: ['Lower 1/3 mount'], attrs: { mount: 'third', pcc: true } },
  };
};
/** Builds the pair through parts(), each in its own slot, and forgets their catalog offers when the test ends. */
function synPair(t: TestContext) {
  t.after(() => { delete INLINE_OFFERS[SYN_MAIN]; delete INLINE_OFFERS[SYN_COPY]; });
  const { main, copy } = synInputs();
  return { main: buildParts('optic', [main])[0], copy: buildParts('sight', [copy])[0] };
}

test('productKey is the main copy\'s id for a copy and the part\'s own id otherwise', () => {
  assert.equal(productKey({ id: 'a' }), 'a');
  assert.equal(productKey({ id: 'b', sameAs: 'a' }), 'a');
});

test('a copy built through parts() shows its main copy\'s links and list price, and keeps its own slot, attrs, specs and weight', (t) => {
  fileRow(t, RAW_LINKS, SYN_MAIN, { BRN: 'https://example.com/main-brn', OP: 'https://example.com/main-op' });
  fileRow(t, RAW_WEIGHTS, SYN_MAIN, { oz: 5, basis: 'published', src: 'https://example.com/main' });
  // Rows under the copy's own id: only the weight is read.
  fileRow(t, RAW_LINKS, SYN_COPY, { BRN: 'https://example.com/copy-brn' });
  fileRow(t, RAW_LIVE, SYN_COPY, { OP: { retailer: 'OP', price: 1, inStock: true, checkedAt: LIVE_AT } });
  fileRow(t, RAW_LIST.parts, SYN_COPY, { basis: 'list', retailer: 'OP', price: 2, asOf: '2026-10-01' });
  fileRow(t, RAW_WEIGHTS, SYN_COPY, { oz: 6, basis: 'estimate', src: null });
  let { main, copy } = synPair(t);
  // Estimates, each with the main copy's product link.
  assert.deepEqual(copy.offers, [
    { retailer: 'BRN', price: 100, inStock: true, url: 'https://example.com/main-brn' },
    { retailer: 'OP', price: 90, inStock: false, url: 'https://example.com/main-op' },
  ]);
  assert.deepEqual(copy.offers, main.offers);
  // Everything about fit and place is the copy's own, and so is its id and its weight.
  assert.equal(copy.id, SYN_COPY);
  assert.equal(copy.sameAs, SYN_MAIN);
  assert.equal(copy.slot, 'sight');
  assert.deepEqual(copy.attrs, { mount: 'third', pcc: true });
  assert.deepEqual(copy.specs, ['Lower 1/3 mount']);
  assert.deepEqual(copy.weight, { oz: 6, published: false, src: undefined });
  assert.deepEqual(main.weight, { oz: 5, published: true, src: 'https://example.com/main' });
  assert.equal(main.slot, 'optic');
  assert.equal(main.sameAs, undefined);
  // A copy with no weight entry of its own carries its main copy's.
  fileRow(t, RAW_WEIGHTS, SYN_COPY, undefined);
  assert.deepEqual(synPair(t).copy.weight, { oz: 5, published: true, src: 'https://example.com/main' });
  // The main copy's hand-checked list price replaces the estimates on both.
  fileRow(t, RAW_LIST.parts, SYN_MAIN, { basis: 'list', retailer: 'OP', price: 70, url: 'https://example.com/main-list', asOf: '2026-10-09' });
  ({ main, copy } = synPair(t));
  assert.deepEqual(copy.offers, [{ retailer: 'OP', price: 70, inStock: true, url: 'https://example.com/main-list', basis: 'list', asOf: '2026-10-09' }]);
  assert.deepEqual(copy.offers, main.offers);
});

test('a copy with no weight entry shows its main copy\'s weight, its own entry wins, and no other part borrows one', (t) => {
  const mainWeight = { oz: 5, basis: 'published', src: 'https://example.com/main' };
  const shown = { oz: 5, published: true, src: 'https://example.com/main' };
  const file = { parts: RAW_WEIGHTS };
  const { main: mainIn, copy: copyIn } = synInputs();
  // Neither has an entry: no weight on either, and check-data's rule fails both.
  let { main, copy } = synPair(t);
  assert.equal(main.weight, undefined);
  assert.equal(copy.weight, undefined);
  assert.equal(missingWeightProblem(mainIn, file), `${SYN_MAIN} has no weight in data/weights.json`);
  assert.equal(missingWeightProblem(copyIn, file), `${SYN_COPY} has no weight in data/weights.json, and neither has ${SYN_MAIN}, the main copy it is marked sameAs; give ${SYN_MAIN} one`);
  // Only the main copy has one: the copy shows it, and the rule passes both.
  fileRow(t, RAW_WEIGHTS, SYN_MAIN, mainWeight);
  ({ main, copy } = synPair(t));
  assert.deepEqual(main.weight, shown);
  assert.deepEqual(copy.weight, shown);
  assert.equal(missingWeightProblem(mainIn, file), undefined);
  assert.equal(missingWeightProblem(copyIn, file), undefined);
  // The copy has an equal entry of its own: the same weight, read from its own row.
  fileRow(t, RAW_WEIGHTS, SYN_COPY, { ...mainWeight });
  assert.deepEqual(synPair(t).copy.weight, shown);
  assert.equal(missingWeightProblem(copyIn, file), undefined);
  // Its own entry is the one read (check-data refuses a pair that differs, so this never reaches the site).
  fileRow(t, RAW_WEIGHTS, SYN_COPY, { oz: 7, basis: 'estimate', src: null });
  assert.deepEqual(synPair(t).copy.weight, { oz: 7, published: false, src: undefined });
  // Only the copy has one: it keeps it, and the main copy borrows nothing from its copy.
  fileRow(t, RAW_WEIGHTS, SYN_MAIN, undefined);
  ({ main, copy } = synPair(t));
  assert.deepEqual(copy.weight, { oz: 7, published: false, src: undefined });
  assert.equal(main.weight, undefined);
  assert.equal(missingWeightProblem(copyIn, file), undefined);
  assert.equal(missingWeightProblem(mainIn, file), `${SYN_MAIN} has no weight in data/weights.json`);
  // The same input without sameAs is an ordinary part: with no entry of its own it has no weight, whatever SYN_MAIN has.
  fileRow(t, RAW_WEIGHTS, SYN_COPY, undefined);
  fileRow(t, RAW_WEIGHTS, SYN_MAIN, mainWeight);
  const own = { ...copyIn, sameAs: undefined };
  assert.equal(buildParts('sight', [own])[0].weight, undefined);
  assert.equal(missingWeightProblem(own, file), `${SYN_COPY} has no weight in data/weights.json`);
  // In every case above the rule and the site agree: a part passes exactly when parts() gives it a weight.
  // check-data applies the rule to every part, and still fails any part the site shows without a weight.
  const check = readFileSync('scripts/check-presets.ts', 'utf8');
  assert.ok(check.includes("const problem = missingWeightProblem(part, WEIGHTS) ?? (part.weight ? undefined : `${part.id} has no weight in data/weights.json`);"));
  assert.ok(check.includes('if (problem) { console.log(`${p.id}: ${problem}`); bad++; }'));
});

test('a copy shows its main copy\'s live prices, and a part that is not a copy still reads its own', (t) => {
  const liveRow = { OP: { retailer: 'OP', price: 80, inStock: true, url: 'https://example.com/main-op', checkedAt: LIVE_AT }, BRN: { retailer: 'BRN', price: 85, inStock: false, url: 'https://example.com/main-brn', checkedAt: LIVE_AT } };
  fileRow(t, RAW_LIVE, SYN_MAIN, liveRow);
  fileRow(t, RAW_LIVE, SYN_COPY, { GS: { retailer: 'GS', price: 1, inStock: true, checkedAt: LIVE_AT } });
  const { main, copy } = synPair(t);
  assert.deepEqual(copy.offers, [liveRow.OP, liveRow.BRN]);
  assert.deepEqual(copy.offers, main.offers);
  assert.equal(bestOffer(copy)!.price, 80);
  assert.equal(isEstimate(bestOffer(copy)!), false);
  // The same input without sameAs is an ordinary part again, reading the rows under its own id.
  const own = { ...synInputs().copy, sameAs: undefined };
  assert.deepEqual(buildParts('sight', [own])[0].offers.map((o) => [o.retailer, o.price]), [['GS', 1]]);
});

test('a copy takes "From" and "Factory Part" labels from its main copy\'s place in data/list-prices.json', (t) => {
  t.after(() => { delete INLINE_OFFERS['syn-from-copy']; delete INLINE_OFFERS['syn-factory-copy']; delete INLINE_OFFERS['syn-plain']; });
  // Real ids stand in as main copies here, as the two lists are read once when the catalog loads.
  const fromId = RAW_LIST.from[0];
  const factoryId = RAW_LIST.factory.find((id) => !RAW_LIST.parts[id])!;
  assert.ok(fromId && factoryId);
  fileRow(t, RAW_LIVE, fromId, { OP: { retailer: 'OP', price: 60, inStock: true, checkedAt: LIVE_AT } });
  const [fromCopy] = buildParts('holster', [{ id: 'syn-from-copy', sameAs: fromId, brand: 'S', name: 'H', specs: [], attrs: {}, offers: [] }]);
  assert.deepEqual(fromCopy.offers.map((o) => [o.retailer, o.price, o.basis]), [['OP', 60, 'from']]);
  fileRow(t, RAW_LIVE, factoryId, undefined);
  const [factoryCopy] = buildParts('frame', [{ id: 'syn-factory-copy', sameAs: factoryId, brand: 'S', name: 'F', specs: [], attrs: {}, offers: [['BRN', 50]] }]);
  assert.deepEqual(factoryCopy.offers.map((o) => [o.retailer, o.price, o.basis]), [['BRN', 50, 'factory']]);
  // A made-up part that is nobody's copy gets neither label.
  fileRow(t, RAW_LIVE, 'syn-plain', { OP: { retailer: 'OP', price: 60, inStock: true, checkedAt: LIVE_AT } });
  assert.equal(buildParts('holster', [{ id: 'syn-plain', brand: 'S', name: 'P', specs: [], attrs: {}, offers: [] }])[0].offers[0].basis, undefined);
  fileRow(t, RAW_LIVE, 'syn-plain', undefined);
  assert.equal(buildParts('frame', [{ id: 'syn-plain', brand: 'S', name: 'P', specs: [], attrs: {}, offers: [['BRN', 50]] }])[0].offers[0].basis, undefined);
});

test('a copy\'s pausedThrough comes from the stores that priced its main copy, not from rows under its own id', (t) => {
  // A paused store's link under the copy's id alone counts for nothing.
  fileRow(t, RAW_LINKS, SYN_COPY, { PA: 'https://example.com/copy-pa' });
  fileRow(t, RAW_LIVE, SYN_COPY, { RA: { retailer: 'RA', price: 1, inStock: true, checkedAt: LIVE_AT } });
  fileRow(t, RAW_LIST.parts, SYN_COPY, { basis: 'list', retailer: 'MID', price: 2, asOf: '2026-10-01' });
  let { main, copy } = synPair(t);
  assert.equal(main.pausedThrough, undefined);
  assert.equal(copy.pausedThrough, undefined);
  // A paused store's link, live price or list price on the main copy dates both.
  fileRow(t, RAW_LINKS, SYN_MAIN, { PA: 'https://example.com/main-pa' });
  ({ main, copy } = synPair(t));
  assert.equal(main.pausedThrough, PAUSE_DAY);
  assert.equal(copy.pausedThrough, PAUSE_DAY);
  fileRow(t, RAW_LIVE, SYN_MAIN, { RA: { retailer: 'RA', price: 80, inStock: true, checkedAt: LIVE_AT } });
  ({ main, copy } = synPair(t));
  assert.equal(copy.pausedThrough, PAUSE_DAY_2);
  assert.equal(main.pausedThrough, PAUSE_DAY_2);
  fileRow(t, RAW_LIVE, SYN_MAIN, undefined);
  fileRow(t, RAW_LINKS, SYN_MAIN, undefined);
  fileRow(t, RAW_LIST.parts, SYN_MAIN, { basis: 'list', retailer: 'MID', price: 70, asOf: '2026-10-09' });
  ({ main, copy } = synPair(t));
  assert.equal(copy.pausedThrough, PAUSE_DAY_2);
  assert.equal(main.pausedThrough, PAUSE_DAY_2);
  // The paused stores' prices themselves stay off both.
  assert.ok(![...main.offers, ...copy.offers].some((o) => PAUSED.has(o.retailer)));
  // The copy's own estimate offers still count, as any part's do.
  const input = { ...synInputs().copy, sameAs: 'syn-nothing-filed', offers: [['PA', 100]] as [string, number][] };
  assert.equal(buildParts('sight', [input])[0].pausedThrough, PAUSE_DAY);
});

test('parts() still drops and notes a copy\'s offer from an unknown retailer, under the copy\'s own id', (t) => {
  const before = UNKNOWN_RETAILER_OFFERS.length;
  t.after(() => { UNKNOWN_RETAILER_OFFERS.length = before; delete INLINE_OFFERS[SYN_COPY]; });
  fileRow(t, RAW_LIVE, SYN_MAIN, { NOPE: { retailer: 'NOPE', price: 1, inStock: true, checkedAt: LIVE_AT } });
  const [copy] = buildParts('sight', [{ ...synInputs().copy, offers: [['NOPE', 50], ['BRN', 100]] }]);
  assert.deepEqual(copy.offers.map((o) => [o.retailer, o.price]), [['BRN', 100]]);
  assert.deepEqual(UNKNOWN_RETAILER_OFFERS.slice(before), [{ part: SYN_COPY, retailer: 'NOPE' }]);
  assert.deepEqual(INLINE_OFFERS[SYN_COPY], [['NOPE', 50], ['BRN', 100]]);
});

test('price history and the first live day of a copy are its main copy\'s', (t) => {
  const series: [string, number][] = [['2026-10-01', 120], ['2026-10-20', 100], [daysAgo(3), 80]];
  fileRow(t, RAW_HISTORY, SYN_MAIN, series);
  fileRow(t, RAW_HISTORY, SYN_COPY, [['2026-09-01', 5]]);
  fileRow(t, RAW_LIVE, SYN_MAIN, { OP: { retailer: 'OP', price: 80, inStock: true, checkedAt: LIVE_AT } });
  const { main, copy } = synPair(t);
  assert.deepEqual(seriesOf(copy), series);
  assert.equal(firstLiveDay(copy), '2026-10-01');
  assert.equal(hasHistory(copy), true);
  assert.equal(priceOn(copy, '2026-10-05'), 120);
  assert.equal(priceOn(copy, '2026-10-25'), 100);
  assert.deepEqual(partSeries(copy, '2026-10-01', '2026-10-31'), partSeries(main, '2026-10-01', '2026-10-31'));
  assert.deepEqual(recentChange(copy, 30), recentChange(main, 30));
  assert.ok(recentChange(copy, 30));
  // The main copy's pause date cuts the copy's history like its own.
  const paused = { ...copy, pausedThrough: '2026-10-10' };
  assert.deepEqual(seriesOf(paused), series.slice(1));
  assert.equal(firstLiveDay(paused), '2026-10-01');
  // With no rows under the main copy's id, the copy has no history, whatever sits under its own.
  fileRow(t, RAW_HISTORY, SYN_MAIN, undefined);
  assert.deepEqual(seriesOf(copy), []);
  assert.equal(firstLiveDay(copy), undefined);
  assert.equal(hasHistory(copy), false);
});

test('biggestDrops counts a copy and its main copy once, even under different names', (t) => {
  fileRow(t, RAW_HISTORY, SYN_MAIN, [[daysAgo(30), 200], [daysAgo(2), 100]]);
  fileRow(t, RAW_LIVE, SYN_MAIN, { OP: { retailer: 'OP', price: 100, inStock: true, checkedAt: LIVE_AT } });
  const { main, copy } = synPair(t);
  // The name check would hide the pair anyway, so the copy gets another name here.
  const renamed = { ...copy, name: 'Dot 2 MOA for PCC' };
  assert.deepEqual(biggestDrops([main, renamed], 7, 10).map((d) => [d.part.id, d.was, d.now]), [[SYN_MAIN, 200, 100]]);
  assert.deepEqual(biggestDrops([renamed, main], 7, 10).map((d) => [d.part.id, d.was, d.now]), [[SYN_COPY, 200, 100]]);
  assert.deepEqual(biggestDrops([main, copy, renamed], 7, 10).map((d) => d.part.id), [SYN_MAIN]);
  // Two copies of one main copy, without it, are one product too.
  assert.equal(biggestDrops([renamed, { ...copy, id: 'syn-copy-2', name: 'Dot 2 MOA for AR-10' }], 7, 10).length, 1);
  // Without sameAs they are two products.
  assert.equal(biggestDrops([main, { ...renamed, id: SYN_MAIN + '-x', sameAs: undefined }], 7, 10).length, 1, 'no history under that id');
  fileRow(t, RAW_HISTORY, SYN_MAIN + '-x', [[daysAgo(30), 200], [daysAgo(2), 100]]);
  assert.equal(biggestDrops([main, { ...renamed, id: SYN_MAIN + '-x', sameAs: undefined }], 7, 10).length, 2);
});

/**
 * Two made-up parts with one brand and name and no sameAs, as the catalog lists one product for the AR-15 and the AR-9,
 * each with its own live price and history: `[was, now]` for each, `was` 30 days back and `now` two days back.
 */
function twinPair(t: TestContext, ar: [number, number], a9: [number, number]) {
  const make = (id: string, [was, now]: [number, number]): Part => {
    fileRow(t, RAW_HISTORY, id, [[daysAgo(30), was], [daysAgo(2), now]]);
    return { ...part(ar15, MOVER), id, sameAs: undefined, pausedThrough: undefined, brand: 'Synthetic', name: 'Twin Handguard', offers: liveOffer(now) };
  };
  return { ar: make('syn-twin-ar', ar), a9: make('syn-twin-a9', a9) };
}
const dropRows = (parts: Part[]) => biggestDrops(parts, 7, 10).map((d) => [d.part.id, d.was, d.now]);

test('biggestDrops lists a same-named part\'s drop when the part listed before it held its price', (t) => {
  const { ar, a9 } = twinPair(t, [200, 200], [200, 100]);
  assert.deepEqual(dropRows([ar, a9]), [['syn-twin-a9', 200, 100]]);
  assert.deepEqual(dropRows([a9, ar]), [['syn-twin-a9', 200, 100]]);
  // Neither dropped: nothing listed.
  const steady = twinPair(t, [200, 200], [200, 200]);
  assert.deepEqual(dropRows([steady.ar, steady.a9]), []);
});

test('biggestDrops lists one same-named part when both dropped: the bigger drop, ranked by its own size', (t) => {
  const { ar, a9 } = twinPair(t, [200, 150], [200, 100]);
  assert.deepEqual(dropRows([ar, a9]), [['syn-twin-a9', 200, 100]]);
  assert.deepEqual(dropRows([a9, ar]), [['syn-twin-a9', 200, 100]]);
  // Another product's drop between the two sizes ranks below the bigger one, not the smaller.
  fileRow(t, RAW_HISTORY, 'syn-other', [[daysAgo(30), 200], [daysAgo(2), 130]]);
  const other: Part = { ...ar, id: 'syn-other', name: 'Other Handguard', offers: liveOffer(130) };
  assert.deepEqual(dropRows([ar, other, a9]), [['syn-twin-a9', 200, 100], ['syn-other', 200, 130]]);
  // A member whose fall is too small to list is never picked over a listed one.
  const small = twinPair(t, [200, 198], [200, 100]);
  assert.deepEqual(dropRows([small.ar, small.a9]), [['syn-twin-a9', 200, 100]]);
  // Even when its fall is the bigger in dollars: $40 off $1,000 is under the 5% bar, $20 off $100 is not.
  const pricier = twinPair(t, [1000, 960], [100, 80]);
  assert.deepEqual(dropRows([pricier.ar, pricier.a9]), [['syn-twin-a9', 100, 80]]);
  assert.deepEqual(dropRows([pricier.a9, pricier.ar]), [['syn-twin-a9', 100, 80]]);
});

test('biggestDrops keeps the same-named part first in catalog order when both dropped exactly as much', (t) => {
  const { ar, a9 } = twinPair(t, [200, 100], [200, 100]);
  assert.deepEqual(dropRows([ar, a9]), [['syn-twin-ar', 200, 100]]);
  assert.deepEqual(dropRows([a9, ar]), [['syn-twin-a9', 200, 100]]);
});

test('the home page lists an AR-9 part\'s drop, under the AR-9, when its AR-15 namesake held its price', (t) => {
  const render = () => renderToStaticMarkup(createElement(HomePage, { onPick: () => {}, onStart: () => {}, onBrowse: () => {} })).replace(/<!-- -->/g, '');
  const ar9 = platform('ar9');
  const steady = part(ar15, 'ar-ch-radian');
  const dropped = part(ar9, 'a9-ch-radian');
  assert.equal(`${steady.brand} ${steady.name}`, `${dropped.brand} ${dropped.name}`, 'the two still share a brand and name');
  assert.notEqual(productKey(steady), productKey(dropped), 'and are not grouped with sameAs');
  // Made-up prices: a drop no real part can outdo this week, so the list has it whatever tonight's prices are.
  setPrice(t, liveOffer(100), [[daysAgo(30), 100], [daysAgo(2), 100]], steady.id, ar15);
  setPrice(t, liveOffer(100), [[daysAgo(30), 100_000], [daysAgo(2), 100]], dropped.id, ar9);
  const html = render();
  const cards = html.split('class="drop-card card"').slice(1);
  const shownName = dropped.name.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const mine = cards.filter((c) => c.includes(`</span> ${shownName}</span>`));
  assert.equal(mine.length, 1, 'the product is listed once');
  assert.ok(mine[0].includes(`<span class="drop-meta">${ar9.name} · `), 'under the AR-9, the part that dropped');
  assert.equal(cards[0], mine[0], 'and first, as the biggest drop');
});

test('the home page counts a copy and its main copy as one part and lists their price drop once', (t) => {
  const render = () => renderToStaticMarkup(createElement(HomePage, { onPick: () => {}, onStart: () => {}, onBrowse: () => {} })).replace(/<!-- -->/g, '');
  const count = (html: string) => Number(html.match(/(\d+) parts · /)![1]);
  const before = count(render());
  const idsBefore = new Set(PLATFORMS.flatMap((p) => p.parts.map((x) => x.id))).size;
  // A drop no real part can outdo this week, on a real AR-15 part, so the list has it whatever tonight's prices are.
  setPrice(t, liveOffer(100), [[daysAgo(30), 100_000], [daysAgo(2), 100]]);
  const main = part(ar15, MOVER);
  const copy: Part = { ...main, id: 'syn-home-copy', sameAs: MOVER, name: `${main.name} (second listing)` };
  const ar9 = platform('ar9');
  t.after(() => { ar9.parts.splice(ar9.parts.indexOf(copy), 1); });
  ar9.parts.push(copy);
  const html = render();
  assert.equal(count(html), before, 'the copy adds nothing to the part count');
  assert.equal(new Set(PLATFORMS.flatMap((p) => p.parts.map((x) => x.id))).size, idsBefore + 1, 'though it is one more id');
  assert.equal(html.split('class="drop-card card"').length - 1 > 0, true);
  const shownName = main.name.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  assert.equal(html.split(`</span> ${shownName}</span>`).length - 1, 1, 'the main copy is listed once');
  assert.ok(!html.includes('(second listing)'), 'and the copy is not listed beside it');
  // The same part without sameAs is a second part and a second drop.
  copy.sameAs = undefined;
  fileRow(t, RAW_HISTORY, copy.id, [[daysAgo(30), 100_000], [daysAgo(2), 100]]);
  const apart = render();
  assert.equal(count(apart), before + 1);
  assert.ok(apart.includes('(second listing)'));
});

test('saved builds and the price index keep a copy under its own id, at its main copy\'s price', (t) => {
  storage.clear();
  setPrice(t, liveOffer(150), [['2026-10-09', 150]]);
  const main = part(ar15, MOVER);
  const copy: Part = { ...main, id: 'syn-saved-copy', sameAs: MOVER };
  t.after(() => { ar15.parts.splice(ar15.parts.indexOf(copy), 1); });
  ar15.parts.push(copy);
  // A saved build that holds the copy stores the price under the copy's id, and reads a later move from there.
  const sel = { ...baseSelection(ar15), handguard: copy.id };
  assert.equal(priceSnapshot('ar15', sel)[copy.id], 150);
  assert.equal(priceSnapshot('ar15', sel)[MOVER], undefined);
  const saved: SavedBuild = { id: 's', name: 'Copy', platform: 'ar15', selection: sel, savedAt: '2099-01-01T00:00:00Z', prices: { [copy.id]: 180 }, pricesChecked: true, estimateEraCleared: true };
  assert.deepEqual(priceChanges(saved).changes.map((c) => [c.part.id, c.was, c.now]), [[copy.id, 180, 150]]);
  // A share link that carries the copy's id opens the copy.
  assert.equal(selectionFromParts('ar15', [copy.id]).handguard, copy.id);
  // The price index the share service reads has one entry per id, each at the shared price.
  const tiny = { ...ar15, id: 'tiny', parts: [main, copy] };
  assert.deepEqual(priceIndex([tiny]).platforms.tiny.parts, { [MOVER]: [`${main.brand} ${main.name}`, 150], [copy.id]: [`${main.brand} ${main.name}`, 150] });
  assert.deepEqual(priceIndex([tiny]).platforms.tiny.estimates, []);
  // At an estimate, both ids are on the estimates list.
  main.offers = copy.offers = estimateOffer(140);
  assert.deepEqual(priceIndex([tiny]).platforms.tiny.estimates, [MOVER, copy.id]);
});

test('an old saved build that holds a copy is judged by its main copy\'s first live day', (t) => {
  // How it works today, written down, not a decision: the copy has no history of its own, so "was this figure saved
  // before the part had a live price" is asked of the main copy's history.
  setPrice(t, liveOffer(150), [['2026-10-09', 200], ['2026-10-28', 150]]);
  const main = part(ar15, MOVER);
  const copy: Part = { ...main, id: 'syn-old-copy', sameAs: MOVER };
  t.after(() => { ar15.parts.splice(ar15.parts.indexOf(copy), 1); });
  ar15.parts.push(copy);
  // Rows under the copy's own id say it was live a month earlier. They are not read.
  fileRow(t, RAW_HISTORY, copy.id, [['2026-09-01', 200]]);
  assert.equal(firstLiveDay(copy), '2026-10-09');
  const old = (savedAt: string): SavedBuild => moverBuild({ selection: { handguard: copy.id }, savedAt, prices: { [copy.id]: 200 } });
  // Saved after the main copy's first live day: the figure is kept as a live one, and the move since shows.
  const after = loadAt('2026-10-31T12:00:00Z', old('2026-10-20T12:00:00Z'));
  assert.deepEqual(after.prices, { [copy.id]: 200 });
  assert.equal(after.pricesAt, undefined);
  assert.deepEqual(priceChanges(after).changes.map((c) => [c.part.id, c.was, c.now]), [[copy.id, 200, 150]]);
  // Saved on or before it (though after the day under the copy's own id): the figure may be an estimate, so it is
  // dropped and today's price stored in its place, with no move shown.
  for (const savedAt of ['2026-10-09T12:00:00Z', '2026-10-05T12:00:00Z']) {
    const before = loadAt('2026-10-31T12:00:00Z', old(savedAt));
    assert.deepEqual(before.prices, { [copy.id]: 150 }, savedAt);
    assert.ok(before.pricesAt, savedAt);
    assert.deepEqual(priceChanges(before), noMove, savedAt);
  }
  // The main copy itself, in the same builds, is judged the same way.
  const mainOld = (savedAt: string) => loadAt('2026-10-31T12:00:00Z', moverBuild({ selection: { handguard: MOVER }, savedAt, prices: { [MOVER]: 200 } }));
  assert.deepEqual(mainOld('2026-10-20T12:00:00Z').prices, { [MOVER]: 200 });
  assert.deepEqual(mainOld('2026-10-05T12:00:00Z').prices, { [MOVER]: 150 });
});

test('every part marked sameAs in the real catalog passes the same-product guard', () => {
  const catalog = PLATFORMS.flatMap((p) => p.parts.map((x) => ({ id: x.id, sameAs: x.sameAs, brand: x.brand, name: x.name, mpn: x.mpn, serialized: x.serialized, offers: INLINE_OFFERS[x.id] })));
  assert.ok(catalog.every((x) => Array.isArray(x.offers)), 'every catalog part has its estimate offers on record');
  assert.deepEqual(sameProductProblems(catalog, { sources, listPrices: LIST_PRICES_JSON, approvals: APPROVALS_JSON, weights: WEIGHTS_JSON }), []);
  // A copy never has a second copy behind it, so one step always reaches the main copy.
  const byId = new Map(catalog.map((x) => [x.id, x]));
  for (const x of catalog) if (x.sameAs !== undefined) assert.equal(byId.get(x.sameAs)?.sameAs, undefined, x.id);
  // check-data runs the guard and fails on what it finds, and hands it each part's FFL mark to compare.
  const check = readFileSync('scripts/check-presets.ts', 'utf8');
  assert.ok(check.includes('({ id: part.id, sameAs: part.sameAs, brand: part.brand, name: part.name, mpn: part.mpn, serialized: part.serialized, offers: INLINE_OFFERS[part.id] })'));
  assert.match(check, /for \(const problem of sameProductProblems\(catalog, \{ sources: SOURCES, listPrices: LIST_PRICES, approvals: APPROVALS, weights: WEIGHTS \}\)\) \{ console\.log\(problem\); bad\+\+; \}/);
});

/* ------------------------------------------------------------ honest price dates */

const HOUR_MS = 60 * 60 * 1000;
const zoneNow = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
/**
 * Runs fn with this process on another time zone, then puts the zone back. On Windows, deleting TZ alone leaves Node
 * on the last zone set, so the zone's own name is set back first and TZ is then returned to how it was found.
 */
function withZone<T>(zone: string, fn: () => T): T {
  const name = zoneNow();
  const had = process.env.TZ;
  process.env.TZ = zone;
  try {
    assert.equal(zoneNow(), zone, `the test is running on ${zone} time`);
    return fn();
  } finally {
    process.env.TZ = name;
    if (had === undefined) delete process.env.TZ;
    else process.env.TZ = had;
    // If putting the variable back moved the zone again, keep the zone right and leave TZ set to its name.
    if (zoneNow() !== name) process.env.TZ = name;
    assert.equal(zoneNow(), name, 'the time zone is back where it started');
  }
}

test('readAtInstant is the latest moment with at least half of the prices read at or after it', () => {
  const today = '2026-11-20T08:17:00.000Z';
  const yesterday = '2026-11-19T08:17:00.000Z';
  const threeAgo = '2026-11-17T08:17:00.000Z';
  // Every price read today.
  assert.equal(readAtInstant([today, today, today]), today);
  // One read today and the rest three days ago: a mostly failed night doesn't look fresh.
  assert.equal(readAtInstant([today, threeAgo, threeAgo, threeAgo, threeAgo]), threeAgo);
  // Exactly half today counts as today; one short of half doesn't.
  assert.equal(readAtInstant([today, today, threeAgo, threeAgo]), today);
  assert.equal(readAtInstant([today, today, threeAgo, threeAgo, threeAgo]), threeAgo);
  // Nothing live.
  assert.equal(readAtInstant([]), null);
  // Mixed days: 1 of 6 at or after today's read, 3 of 6 at or after yesterday's.
  assert.equal(readAtInstant([today, yesterday, yesterday, threeAgo, threeAgo, '2026-11-10T08:17:00.000Z']), yesterday);
  // The order given doesn't matter, and one price is its own moment.
  assert.equal(readAtInstant([threeAgo, '2026-11-10T08:17:00.000Z', yesterday, today, threeAgo, yesterday]), yesterday);
  assert.equal(readAtInstant([threeAgo]), threeAgo);
  // It is the exact moment, not its day: two reads either side of UTC midnight, and three within one day.
  assert.equal(readAtInstant(['2026-11-20T00:00:00.000Z', '2026-11-19T23:59:59.999Z']), '2026-11-20T00:00:00.000Z');
  assert.equal(readAtInstant(['2026-11-19T23:59:59.999Z', '2026-11-20T00:00:00.000Z', '2026-11-19T23:59:59.998Z']), '2026-11-19T23:59:59.999Z');
  assert.equal(readAtInstant(['2026-11-19T23:59:59.999Z']), '2026-11-19T23:59:59.999Z');
  assert.equal(readAtInstant(['2026-11-20T16:07:00.000Z', '2026-11-20T08:16:00.000Z', '2026-11-20T08:17:00.000Z']), today);
  // Always a full UTC time, whatever the clock of the machine building the site and however the time was written.
  assert.equal(readAtInstant(['2026-11-20T03:17:00-05:00']), today);
  assert.equal(withZone('Pacific/Auckland', () => readAtInstant([today, today, threeAgo])), today);
  // A time that can't be read is a price never read: it counts against the half and never throws.
  assert.equal(readAtInstant([today, '', 'not a date']), null);
  assert.equal(readAtInstant([today, today, '', 'not a date']), today);
  assert.equal(readAtInstant([today, yesterday, '', 'not a date']), yesterday);
  assert.equal(readAtInstant(['', 'not a date']), null);
});

test('when most prices were read comes from the live prices the site can show, not from the nightly run time', (t) => {
  const all = liveCheckedAts();
  assert.equal(PRICES_READ_AT, readAtInstant(all));
  // True whatever tonight's prices are and whatever the clock says: nothing only when fewer than half the rows have a
  // time that can be read (or there are no rows); otherwise a full time with at least half of the rows read at or
  // after it, and fewer than half read after it (so it is the latest such time).
  const times = all.map((iso) => Date.parse(iso));
  if (PRICES_READ_AT === null) assert.ok(times.filter((x) => !Number.isNaN(x)).length < Math.max(1, Math.ceil(all.length / 2)));
  else {
    assert.match(PRICES_READ_AT, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    const at = Date.parse(PRICES_READ_AT);
    assert.ok(times.filter((x) => x >= at).length * 2 >= all.length);
    assert.ok(times.filter((x) => x > at).length < Math.ceil(all.length / 2));
    assert.ok(times.includes(at), 'it is one of the read times');
  }
  // A paused store's row, and a row at a store that isn't in RETAILERS, are left out as parts() leaves them out; a
  // shown store's row is in.
  const live = (PRICES_JSON as unknown as { offers: Record<string, Record<string, Offer>> }).offers;
  const id = 'syn-price-age';
  t.after(() => { delete live[id]; });
  const [paused] = [...PAUSED];
  assert.ok(paused);
  live[id] = {
    [paused]: { retailer: paused, price: 1, inStock: true, checkedAt: '2099-01-01T00:00:00.000Z' },
    'NO-SUCH-STORE': { retailer: 'NO-SUCH-STORE', price: 1, inStock: true, checkedAt: '2099-01-02T00:00:00.000Z' },
    BRD: { retailer: 'BRD', price: 1, inStock: true, checkedAt: '2099-01-03T00:00:00.000Z' },
  };
  const now = liveCheckedAts();
  assert.equal(now.length, all.length + 1);
  assert.ok(now.includes('2099-01-03T00:00:00.000Z'));
  assert.ok(!now.includes('2099-01-01T00:00:00.000Z') && !now.includes('2099-01-02T00:00:00.000Z'));
  // The nightly run time is no longer what the pages print, and neither is a bare day.
  for (const file of ['src/data/index.ts', 'src/App.tsx', 'src/guides/render.ts', 'src/ui.tsx', 'src/Picker.tsx'])
    assert.doesNotMatch(readFileSync(file, 'utf8'), /PRICES_UPDATED_AT|\.updatedAt|PRICES_READ_ON|readOnDay/, file);
  assert.ok(readFileSync('src/data/index.ts', 'utf8').includes('export const PRICES_READ_AT: string | null = readAtInstant(liveCheckedAts());'));
});

test('isStale: a price is stale once it is more than 48 hours old', () => {
  const HOUR = 60 * 60 * 1000;
  assert.equal(STALE_AFTER_MS, 48 * HOUR);
  const read = '2026-11-18T08:17:00.000Z';
  const at = (hours: number) => Date.parse(read) + hours * HOUR;
  assert.equal(isStale(read, at(47)), false);
  assert.equal(isStale(read, at(49)), true);
  assert.equal(isStale(read, at(48)), false, 'exactly 48 hours is not yet stale');
  assert.equal(isStale(read, at(48) + 1), true);
  assert.equal(isStale(read, at(0)), false);
  // A day with no time counts from its UTC midnight.
  assert.equal(isStale('2026-11-18', Date.parse('2026-11-20T00:00:00.000Z')), false);
  assert.equal(isStale('2026-11-18', Date.parse('2026-11-20T00:00:00.001Z')), true);
  // Bad input doesn't throw, and is never called fresh.
  for (const bad of ['', 'not a date', undefined, null, {}] as unknown as string[]) assert.equal(isStale(bad, at(0)), true, String(bad));
  // The clock defaults to now.
  mock.timers.enable({ apis: ['Date'], now: at(49) });
  try {
    assert.equal(isStale(read), true);
    mock.timers.setTime(at(47));
    assert.equal(isStale(read), false);
  } finally {
    mock.timers.reset();
  }
});

/** The words in the last-read column of each row of a drawn picker card's price table, with the row itself. */
const whenRows = (html: string) =>
  [...html.matchAll(/<tr[^>]*>(?:(?!<\/tr>)[\s\S])*<td class="dim">([^<]*)<\/td>(?:(?!<\/tr>)[\s\S])*<\/tr>/g)].map((m) => ({ row: m[0], when: m[1] }));

test("the picker's price table says Live for a fresh price and Checked for a stale one, never both", () => {
  const HOUR = 60 * 60 * 1000;
  const now = Date.parse('2026-11-20T12:00:00.000Z');
  const ago = (hours: number) => new Date(now - hours * HOUR).toISOString();
  // Made-up offers on a made-up part: the cheapest one is stale and in stock.
  const offers: Offer[] = [
    { retailer: 'BRD', price: 101, inStock: true, checkedAt: ago(49) },
    { retailer: 'AERO', price: 102, inStock: true, checkedAt: ago(47) },
    { retailer: 'KYG', price: 103, inStock: false, checkedAt: ago(48) },
    { retailer: 'BUDS', price: 104, inStock: false, checkedAt: ago(24 * 30) },
    { retailer: 'BRN', price: 105, inStock: true },
    { retailer: 'MAGPUL', price: 106, inStock: true, basis: 'list', asOf: '2026-10-09' },
  ];
  const made: Part = { ...part(ar15, 'ar-mz-vg6'), id: 'no-such-aged-part', offers };
  mock.timers.enable({ apis: ['Date'], now });
  let html = '';
  try {
    html = strip(candidate(made));
  } finally {
    mock.timers.reset();
  }
  const rows = whenRows(html);
  assert.deepEqual(rows.map((r) => r.when), [
    `Checked ${shortDate(ago(49))}`,
    `Live ${shortDate(ago(47))}`,
    `Live ${shortDate(ago(48))}`,
    `Checked ${shortDate(ago(24 * 30))}`,
    'Estimate',
    `List Price ${shortDate('2026-10-09')}`,
  ]);
  for (const r of rows) assert.ok(!(r.when.includes('Live') && r.when.includes('Checked')), r.when);
  // Only the words before the date change: the stale price is still the best price, at its own figure, In Stock or Out as read.
  assert.equal(bestOffer(made)?.retailer, 'BRD');
  assert.match(rows[0].row, /^<tr class="best"><td>Black Rifle Depot<\/td><td class="num">\$101\.00<\/td><td>In Stock<\/td>/);
  assert.match(rows[3].row, /^<tr class=""><td>[^<]+<\/td><td class="num">\$104\.00<\/td><td><span class="oos">Out<\/span><\/td>/);
  assert.ok(html.includes('<span class="amt">$101.00</span>'));
  // The words themselves, and where the table gets them.
  assert.equal(STALE_OFFER_LABEL, 'Checked');
  assert.equal(offerAgeLabel(ago(47), now), 'Live');
  assert.equal(offerAgeLabel(ago(49), now), 'Checked');
  assert.equal(offerAgeText(ago(47), now), `Live ${shortDate(ago(47))}`);
  assert.equal(offerAgeText(ago(48), now), `Live ${shortDate(ago(48))}`);
  assert.equal(offerAgeText(ago(49), now), `Checked ${shortDate(ago(49))}`);
  assert.ok(readFileSync('src/Picker.tsx', 'utf8').includes('{o.checkedAt ? offerAgeText(o.checkedAt) : o.asOf ? `${priceLabel(o)} ${shortDate(o.asOf)}` : priceLabel(o)}'));
  assert.ok(readFileSync('src/ui.tsx', 'utf8').includes('Number.isNaN(Date.parse(checkedAt)) ? STALE_OFFER_LABEL : `${offerAgeLabel(checkedAt, now)} ${shortDate(checkedAt)}`;'));
  assert.doesNotMatch(readFileSync('src/Picker.tsx', 'utf8'), /Live \$\{/);
  assert.match(readFileSync('src/ui.tsx', 'utf8'), /\/\*\* Owner-approved wording \(2026-11-10\)\. \*\/\r?\nexport const STALE_OFFER_LABEL = 'Checked';/);
});

test('a price whose read time cannot be read says Checked with no date, never Invalid Date', () => {
  const now = Date.parse('2026-11-20T12:00:00.000Z');
  for (const bad of ['not a date', '2026-13-45T99:00:00Z', ' ']) {
    assert.equal(offerAgeText(bad, now), 'Checked', bad);
    assert.equal(offerAgeText(bad), 'Checked', bad);
  }
  // As drawn, next to a readable row. No such row exists in data/prices.json today.
  const offers: Offer[] = [
    { retailer: 'BRD', price: 101, inStock: true, checkedAt: 'not a date' },
    { retailer: 'AERO', price: 102, inStock: false, checkedAt: new Date(now - HOUR_MS).toISOString() },
  ];
  const made: Part = { ...part(ar15, 'ar-mz-vg6'), id: 'no-such-undated-part', offers };
  mock.timers.enable({ apis: ['Date'], now });
  let html = '';
  try {
    html = strip(candidate(made));
  } finally {
    mock.timers.reset();
  }
  const rows = whenRows(html);
  assert.deepEqual(rows.map((r) => r.when), ['Checked', `Live ${shortDate(new Date(now - HOUR_MS).toISOString())}`]);
  assert.ok(!html.includes('Invalid Date'));
  // The rest of the row is as read: its store, price and stock.
  assert.match(rows[0].row, /^<tr class="best"><td>Black Rifle Depot<\/td><td class="num">\$101\.00<\/td><td>In Stock<\/td>/);
});

test('the header says Prices checked while the read time is fresh, Prices last checked once it is stale, and Estimated prices with nothing live', () => {
  const read = '2026-11-18T08:17:00.000Z';
  const at = (hours: number) => Date.parse(read) + hours * HOUR_MS;
  const date = withZone('UTC', () => shortDate(read, true));
  assert.equal(date, 'Nov 18, 2026');
  withZone('UTC', () => {
    assert.deepEqual(priceStatus(read, at(0)), { live: true, lead: 'Prices checked', date });
    assert.deepEqual(priceStatus(read, at(30)), { live: true, lead: 'Prices checked', date });
    assert.deepEqual(priceStatus(read, at(48)), { live: true, lead: 'Prices checked', date });
    assert.deepEqual(priceStatus(read, at(48) + 1), { live: false, lead: 'Prices last checked', date });
    assert.deepEqual(priceStatus(read, at(49)), { live: false, lead: 'Prices last checked', date });
    assert.deepEqual(priceStatus(read, at(24 * 400)), { live: false, lead: 'Prices last checked', date });
  });
  assert.equal(priceStatus(null, at(0)), null);
  // A time that can't be read is never called fresh.
  assert.equal(priceStatus('not a date', at(0))?.live, false);
  assert.equal(STALE_PRICES_LABEL, 'Prices last checked');
  assert.match(readFileSync('src/ui.tsx', 'utf8'), /\/\*\* Owner-approved wording \(2026-11-10\)\. \*\/\r?\nexport const STALE_PRICES_LABEL = 'Prices last checked';/);
  // The header uses it, against the visitor's clock, for both the words and the live dot.
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.ok(app.includes('const prices = priceStatus(PRICES_READ_AT);'));
  assert.ok(app.includes(`<span className={'pulse' + (prices?.live ? ' live' : '')} aria-hidden="true" />`));
  assert.ok(app.includes('{prices ? <>{`${prices.lead} `}{prices.date}</> : <>Estimated prices</>}'));
});

test('the header and a price row read at the same moment turn stale at the same moment', () => {
  const read = '2026-11-18T08:17:00.000Z';
  const at = (hours: number) => Date.parse(read) + hours * HOUR_MS;
  for (const [now, fresh] of [[at(0), true], [at(47), true], [at(48), true], [at(48) + 1, false], [at(49), false], [at(24 * 30), false]] as [number, boolean][]) {
    assert.equal(priceStatus(read, now)?.live, fresh, `header at ${new Date(now).toISOString()}`);
    assert.equal(priceStatus(read, now)?.lead, fresh ? 'Prices checked' : 'Prices last checked');
    assert.equal(offerAgeLabel(read, now), fresh ? 'Live' : 'Checked', `row at ${new Date(now).toISOString()}`);
  }
  // Both count from the moment itself, through the one isStale.
  const ui = readFileSync('src/ui.tsx', 'utf8');
  assert.ok(ui.includes("export const offerAgeLabel = (checkedAt: string, now = Date.now()) => (isStale(checkedAt, now) ? STALE_OFFER_LABEL : 'Live');"));
  assert.ok(ui.includes('const stale = isStale(readAt, now);'));
});

test('after one missed night the header stays fresh until the last read is 48 hours old', () => {
  // The last good run finished on day D at 16:07 UTC and the next night's run read nothing new.
  const read = '2026-11-18T16:07:00.000Z';
  const older = '2026-11-17T16:07:00.000Z';
  const readAt = readAtInstant([read, read, read, older]);
  assert.equal(readAt, read);
  // Midnight UTC two days on is about 32 hours after the read: still fresh (counting from the day's midnight used to turn it stale here).
  assert.equal(priceStatus(readAt, Date.parse('2026-11-20T00:00:00.000Z'))?.live, true);
  assert.equal(priceStatus(readAt, Date.parse('2026-11-20T00:00:00.001Z'))?.live, true);
  assert.equal(priceStatus(readAt, Date.parse('2026-11-20T16:07:00.000Z'))?.live, true, 'exactly 48 hours');
  const late = priceStatus(readAt, Date.parse('2026-11-20T16:08:00.000Z'));
  assert.equal(late?.live, false);
  assert.equal(late?.lead, 'Prices last checked');
  // A row read at that moment says the same at each of those times.
  assert.equal(offerAgeLabel(read, Date.parse('2026-11-20T00:00:00.000Z')), 'Live');
  assert.equal(offerAgeLabel(read, Date.parse('2026-11-20T16:08:00.000Z')), 'Checked');
});

/* ------------------------------------------------------------------ header links, focus after a page change, pressed buttons, builder guide links */

/** The app as first drawn at an address (the hash picks the page). */
const appAt = (hash: string) => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', { value: { pathname: '/', search: '', hash }, configurable: true, writable: true });
  try {
    return strip(renderToStaticMarkup(createElement(App)));
  } finally {
    if (had) Object.defineProperty(globalThis, 'location', had);
    else delete (globalThis as { location?: unknown }).location;
  }
};

test('the header items are links with their own addresses, looking and marked as before', () => {
  // Without the My Builds count badges, which follow whatever an earlier test left saved.
  const nav = (hash: string) => appAt(hash).match(/<nav class="site-nav" aria-label="Main">.*?<\/nav>/)?.[0].replace(/<span class="count[^"]*"[^>]*>[^<]*<\/span>/g, '');
  assert.equal(nav(''), '<nav class="site-nav" aria-label="Main"><a class="nav-link active" href="./" aria-current="page">Home</a><a class="nav-link" href="#build">Build</a><a class="nav-link" href="#saved">My Builds</a><a class="nav-link" href="#community">Community</a><a class="nav-link" href="./faq/">FAQ</a></nav>');
  assert.equal(nav('#saved'), '<nav class="site-nav" aria-label="Main"><a class="nav-link" href="./">Home</a><a class="nav-link" href="#build">Build</a><a class="nav-link active" href="#saved" aria-current="page">My Builds</a><a class="nav-link" href="#community">Community</a><a class="nav-link" href="./faq/">FAQ</a></nav>');
  assert.ok(nav('#build')!.includes('<a class="nav-link active" href="#build" aria-current="page">Build</a>'));
  assert.ok(nav('#community')!.includes('<a class="nav-link active" href="#community" aria-current="page">Community</a>'));
  // Each address is one the app opens on that page (the same hashes the address bar shows after a click).
  const app = readFileSync('src/App.tsx', 'utf8');
  for (const page of ['build', 'saved', 'community']) assert.ok(app.includes(`<NavLink active={route === '${page}'} href="#${page}" onClick={() => go('${page}')}>`), page);
  assert.ok(app.includes(`<NavLink active={route === 'home'} href="./" onClick={() => go('home')}>`));
  assert.doesNotMatch(app, /<button className=\{'nav-link'/);
});

test('a plain click on a header link changes the page in place; a click that asks for a new tab or window is left to the browser', () => {
  const click = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };
  assert.equal(plainClick(click), true);
  assert.equal(plainClick({ ...click, ctrlKey: true }), false);
  assert.equal(plainClick({ ...click, metaKey: true }), false);
  assert.equal(plainClick({ ...click, shiftKey: true }), false);
  assert.equal(plainClick({ ...click, altKey: true }), false);
  assert.equal(plainClick({ ...click, button: 1 }), false);
  // The link stops the browser's own move only for a plain click.
  assert.ok(readFileSync('src/App.tsx', 'utf8').includes('onClick={(e) => { if (plainClick(e)) { e.preventDefault(); onClick(); } }}'));
  // The brand link at the left of the header does the same.
  assert.ok(readFileSync('src/App.tsx', 'utf8').includes(`<a className="brand" href="./" onClick={(e) => { if (plainClick(e)) { e.preventDefault(); go('home'); } }}>`));
});

test("after a page change focus moves to the new page's heading, without scrolling and without making it a Tab stop", () => {
  const calls: unknown[] = [];
  const attrs: Record<string, string> = {};
  const h1 = { setAttribute: (k: string, v: string) => { attrs[k] = v; }, focus: (o?: unknown) => { calls.push(o); } };
  const asked: string[] = [];
  focusHeading({ querySelector: (sel: string) => { asked.push(sel); return h1; } } as unknown as Pick<Document, 'querySelector'>);
  // The heading inside the page area, not one in a drawer or the header.
  assert.deepEqual(asked, ['.site-main h1']);
  assert.deepEqual(attrs, { tabindex: '-1' });
  assert.deepEqual(calls, [{ preventScroll: true }]);
  // A page with no heading is left alone.
  assert.doesNotThrow(() => focusHeading({ querySelector: () => null } as unknown as Pick<Document, 'querySelector'>));
  // The app does it when the page changes, and not on the first draw. Every page has one heading to land on.
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(app.includes('  const drawnRoute = useRef(route);\n  useEffect(() => { if (drawnRoute.current !== route) { drawnRoute.current = route; focusHeading(); } }, [route]);\n'));
  assert.ok(app.includes('<main id={MAIN_ID} className="site-main">'));
  for (const hash of ['', '#build', '#saved', '#community', '#compare']) {
    const main = appAt(hash).match(/<main id="main" class="site-main">(.*)<\/main>/s)?.[1] ?? '';
    assert.equal(main.split('<h1').length, 2, `${hash || 'home'}: one h1`);
  }
  // The tab's title still follows the page.
  assert.ok(app.includes("    document.title = page ? `${page} | Drop-In Builds` : HOME_TITLE;\n  }, [route, platformId]);\n"));
});

test('the heading does not take focus from a toast or from a drawer; from the page itself, or from nowhere, it does', () => {
  /** What happens to focus when the page changes while `active` has it: 'heading' when the heading takes it. */
  const after = (active: unknown) => {
    let took = 'stays';
    const h1 = { setAttribute: noop, focus: () => { took = 'heading'; } };
    focusHeading({ querySelector: () => h1, activeElement: active } as unknown as Parameters<typeof focusHeading>[0]);
    return took;
  };
  /** A made-up element inside the things these selectors match; `is` for what it matches itself. */
  const el = (inside: string[], is = '') => ({ closest: (sel: string) => (inside.includes(sel) ? {} : null), matches: (sel: string) => sel === is });
  // Nothing has focus (the button just used left with its page): the heading takes it.
  assert.equal(after(null), 'heading');
  assert.equal(after(el([], 'body, html')), 'heading');
  // The header link just used, or anything else in the page.
  assert.equal(after(el(['#root'])), 'heading');
  // A toast's own button or field (the Undo button, the link field): it keeps focus, though the toast is in the page.
  assert.equal(after(el(['#root', '.toast'])), 'stays');
  // A drawer or dialog, drawn outside the page.
  assert.equal(after(el([])), 'stays');
  assert.equal(after(el(['.drawer'])), 'stays');
  // Left alone, the heading isn't touched at all.
  const touched: string[] = [];
  focusHeading({ querySelector: () => ({ setAttribute: (k: string) => { touched.push(k); }, focus: () => { touched.push('focus'); } }), activeElement: el(['#root', '.toast']) } as unknown as Parameters<typeof focusHeading>[0]);
  assert.deepEqual(touched, []);
  // Those names are the real ones: every toast carries the class, the page is drawn in #root and the drawers beside it.
  const ui = readFileSync('src/ui.tsx', 'utf8');
  assert.ok(ui.includes('<div className="toast" role="status">'));
  assert.ok(ui.includes('<div className="toast toast-link" role="status"'));
  assert.ok(readFileSync('index.html', 'utf8').includes('<div id="root"></div>'));
  assert.ok(readFileSync('src/main.tsx', 'utf8').includes("document.getElementById('root')"));
  for (const f of ['src/Picker.tsx', 'src/OwnedFinder.tsx']) assert.match(readFileSync(f, 'utf8'), /createPortal\([\s\S]*?\n    document\.body,/, f);
});

test('sort and source choices are plain pressed buttons, not radios or tabs without arrow keys', () => {
  for (const f of ['src/Picker.tsx', 'src/Compare.tsx', 'src/CommunityPage.tsx', 'src/BuilderPage.tsx']) assert.doesNotMatch(readFileSync(f, 'utf8'), /role="(radio|radiogroup|tab|tablist)"|aria-checked|aria-selected/, f);
  const pressedIn = (html: string, label: string) => {
    const group = html.match(new RegExp(`<div class="[a-z ]+" role="group" aria-label="${label}">(.*?)</div>`))?.[1];
    assert.ok(group, label);
    return [...group.matchAll(/<button aria-pressed="(true|false)" class="([a-z ]*)">([^<]*)<\/button>/g)].map((m) => `${m[3]}:${m[1]}:${m[2]}`);
  };
  const chooser = strip(renderToStaticMarkup(createElement(ComparePage, { items: [null, null], onSet: noop, saved: [], current: null, lastPlatform: 'ar15', onOpen: noop })));
  const sources = pressedIn(chooser, 'Where the build comes from');
  assert.ok(sources.length >= 3, 'source buttons');
  // One is pressed, and it is the one drawn as on.
  assert.equal(sources.filter((s) => s.includes(':true:')).length, 1);
  for (const s of sources) assert.equal(s.endsWith(':true:chip on'), s.includes(':true:'), s);
  for (const s of sources) assert.ok(s.endsWith(':chip on') || s.endsWith(':chip'), s);
  const community = strip(renderToStaticMarkup(createElement(CommunityPageView, { onOpen: noop, onOpenStarter: noop, onSave: noop, onCopyLink: noop, onCompare: noop, onStart: noop, onToast: noop })));
  const sorts = pressedIn(community, 'Sort by');
  assert.ok(sorts.length >= 2, 'sort buttons');
  assert.equal(sorts.filter((s) => s.endsWith(':true:on')).length, 1);
  assert.equal(sorts.filter((s) => s.endsWith(':false:')).length, sorts.length - 1);
  // The picker opens in a drawer the tests can't draw: its two groups, as written.
  const picker = readFileSync('src/Picker.tsx', 'utf8');
  assert.ok(picker.includes('<div className="segctl" role="group" aria-label="Show parts for">'));
  assert.ok(picker.includes("<button aria-pressed={!allModels} className={allModels ? '' : 'on'}"));
  assert.ok(picker.includes("<button aria-pressed={allModels} className={allModels ? 'on' : ''}"));
  assert.ok(picker.includes('<div className="segctl" role="group" aria-label="Sort by">'));
  assert.ok(picker.includes("<button key={k} aria-pressed={sort === k} className={sort === k ? 'on' : ''}"));
  // An add-on's side (left, right, top, bottom) in the builder's parts list, as written.
  const builder = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.ok(builder.includes('<div className="segctl small" role="group" aria-label={`${slot.name} side`}>'));
  assert.ok(builder.includes("<button key={sd} aria-pressed={m.side === sd} className={m.side === sd ? 'on' : ''} onClick={() => onMount(sd, m.at)}>{SIDE_LABEL[sd]}</button>"));
});

test("the builder summary ends with up to four of the open platform's fit guides, under the home page's own heading", () => {
  // The words are the home page's, used again.
  assert.equal(FAQ_HEADING, 'Common Questions');
  assert.equal(FAQ_ALL, 'See All Questions');
  const home = strip(renderToStaticMarkup(createElement(HomePage, { onPick: noop, onStart: noop, onBrowse: noop })));
  assert.ok(home.includes(`<h2 class="home-h2">Common Questions</h2><ul class="faq-links">${FAQ_PICKS.map((g) => `<li><a href="./faq/${g.slug}/">${htmlEsc(g.h1)}</a></li>`).join('')}</ul><a class="link" href="./faq/">See All Questions</a>`));
  // The builder's copy of the guide list is the guides, one for one and in order.
  assert.deepEqual(GUIDE_LINKS, GUIDES.map((g) => ({ slug: g.slug, h1: g.h1, platform: g.platform })));
  for (const p of PLATFORMS) {
    const guides = GUIDES.filter((g) => builderIdOf(g.platform) === p.id).slice(0, 4);
    assert.ok(guides.length > 0, `${p.id}: has a guide`);
    const card = `<section class="card"><h2 class="card-title">Common Questions</h2><ul class="faq-links">${guides.map((g) => `<li><a href="./faq/${g.slug}/">${htmlEsc(g.h1)}</a></li>`).join('')}</ul><a class="link" href="./faq/">See All Questions</a></section>`;
    const html = strip(summaryHtml(p, baseSelection(p)));
    assert.ok(html.endsWith(`${card}</aside>`), `${p.id}: the card closes the summary`);
    assert.equal(html.split('Common Questions').length, 2, `${p.id}: once`);
    // An empty build shows it too.
    assert.ok(strip(summaryHtml(p, {})).endsWith(`${card}</aside>`), `${p.id}: empty build`);
  }
  // The double-stack 9mm Glock builder has more than four guides and shows its first four.
  assert.ok(GUIDES.filter((g) => builderIdOf(g.platform) === 'glock9').length > 4);
  assert.deepEqual(guideLinksFor('glock9', builderIdOf).map((g) => g.slug), ['glock-19-slide-compatibility', 'glock-red-dot-footprints', 'glock-19-threaded-barrels', 'glock-magazine-compatibility']);
  assert.deepEqual(guideLinksFor('ar10', builderIdOf).map((g) => g.slug), ['ar-10-dpms-vs-armalite']);
  // A builder with no guide gets no card at all.
  assert.deepEqual(guideLinksFor('no-such-builder', builderIdOf), []);
  assert.equal(renderToStaticMarkup(createElement(GuideLinks, { platformId: 'no-such-builder' })), '');
});

test("the builder's Common Questions follow the Glock model built: its own guides and the every-model ones come first", () => {
  const G19_ONLY = ['glock-19-slide-compatibility', 'glock-19-threaded-barrels'];
  const EVERY_MODEL = ['glock-red-dot-footprints', 'glock-magazine-compatibility', 'glock-trigger-upgrade-compatibility', 'pistol-weapon-light-compatibility'];
  // The every-model list is real Glock guides, and the rest of the builder's guides are the Glock 19's own.
  assert.deepEqual([...MODEL_NEUTRAL_GUIDES].sort(), [...EVERY_MODEL].sort());
  assert.deepEqual(GUIDE_LINKS.filter((g) => builderIdOf(g.platform) === 'glock9').map((g) => g.slug).sort(), [...G19_ONLY, ...EVERY_MODEL].sort());
  const OTHER_MODEL = ['glock-red-dot-footprints', 'glock-magazine-compatibility', 'glock-trigger-upgrade-compatibility', 'pistol-weapon-light-compatibility'];
  const PICKS: Record<string, string[]> = {
    glock17: OTHER_MODEL,
    glock19: ['glock-19-slide-compatibility', 'glock-red-dot-footprints', 'glock-19-threaded-barrels', 'glock-magazine-compatibility'],
    glock26: OTHER_MODEL,
    glock34: OTHER_MODEL,
    glock45: OTHER_MODEL,
    glock19x: OTHER_MODEL,
    glock47: OTHER_MODEL,
  };
  // Every model is listed here, so a new one needs its picks decided.
  assert.deepEqual(glock.models!.map((m) => m.id).sort(), Object.keys(PICKS).sort());
  const card = (slugs: string[]) => `<section class="card"><h2 class="card-title">Common Questions</h2><ul class="faq-links">${slugs.map((s) => GUIDE_LINKS.find((g) => g.slug === s)!).map((g) => `<li><a href="./faq/${g.slug}/">${htmlEsc(g.h1)}</a></li>`).join('')}</ul><a class="link" href="./faq/">See All Questions</a></section>`;
  for (const m of glock.models!) {
    assert.deepEqual(guideLinksFor('glock9', builderIdOf, m.id).map((g) => g.slug), PICKS[m.id], m.id);
    // The summary of that model's factory build shows those four, on the same card.
    const sel = baseSelection({ ...glock, base: m.base });
    assert.equal(glock.modelOf!(toBuild(glock, sel))?.id, m.id, `${m.id}: its base makes the model`);
    const html = strip(summaryHtml(glock, sel));
    assert.ok(html.endsWith(`${card(PICKS[m.id])}</aside>`), `${m.id}: the card follows the model`);
    assert.equal(html.split('Common Questions').length, 2, `${m.id}: once`);
    assert.equal(strip(renderToStaticMarkup(createElement(GuideLinks, { platformId: 'glock9', modelId: m.id }))), card(PICKS[m.id]), m.id);
  }
  // No named model (an empty build, a lone frame, or a crossover such as the G49): the builder's first four, as before.
  const firstFour = GUIDE_LINKS.filter((g) => builderIdOf(g.platform) === 'glock9').slice(0, 4).map((g) => g.slug);
  assert.deepEqual(guideLinksFor('glock9', builderIdOf).map((g) => g.slug), firstFour);
  assert.deepEqual(guideLinksFor('glock9', builderIdOf, undefined).map((g) => g.slug), firstFour);
  const g49 = { ...baseSelection({ ...glock, base: glock.models!.find((m) => m.id === 'glock19')!.base }), slide: 'g47-slide-mos' };
  assert.equal(glock.modelOf!(toBuild(glock, g49))?.id, undefined);
  assert.ok(strip(summaryHtml(glock, g49)).endsWith(`${card(firstFour)}</aside>`));
  assert.ok(strip(summaryHtml(glock, {})).endsWith(`${card(firstFour)}</aside>`));
  // Every other builder is unchanged, whatever model id is passed in.
  for (const p of PLATFORMS.filter((x) => x.id !== 'glock9')) {
    const before = GUIDE_LINKS.filter((g) => builderIdOf(g.platform) === p.id).slice(0, 4);
    for (const modelId of [undefined, 'glock17', 'glock19', p.id]) assert.deepEqual(guideLinksFor(p.id, builderIdOf, modelId), before, `${p.id} ${modelId}`);
  }
});

test('the header as drawn: fresh when read, stale three days on, and in step with a row read at the same moment', (t) => {
  if (PRICES_READ_AT === null) return t.skip('no live prices in data/prices.json');
  const made: Part = { ...part(ar15, 'ar-mz-vg6'), id: 'no-such-in-step-part', offers: [{ retailer: 'BRD', price: 101, inStock: true, checkedAt: PRICES_READ_AT }] };
  const drawn = (now: number) => {
    const had = Object.getOwnPropertyDescriptor(globalThis, 'location');
    Object.defineProperty(globalThis, 'location', { value: { pathname: '/', search: '', hash: '' }, configurable: true, writable: true });
    mock.timers.enable({ apis: ['Date'], now });
    try {
      return {
        header: strip(renderToStaticMarkup(createElement(App))).match(/<p class="price-status">[\s\S]*?<\/p>/)?.[0],
        row: whenRows(strip(candidate(made)))[0].when,
      };
    } finally {
      mock.timers.reset();
      if (had) Object.defineProperty(globalThis, 'location', had);
      else delete (globalThis as { location?: unknown }).location;
    }
  };
  const read = Date.parse(PRICES_READ_AT);
  const date = shortDate(PRICES_READ_AT, true);
  const fresh = { header: `<p class="price-status"><span class="pulse live" aria-hidden="true"></span>Prices checked ${date}</p>`, row: `Live ${shortDate(PRICES_READ_AT)}` };
  const stale = { header: `<p class="price-status"><span class="pulse" aria-hidden="true"></span>Prices last checked ${date}</p>`, row: `Checked ${shortDate(PRICES_READ_AT)}` };
  assert.deepEqual(drawn(read + 12 * HOUR_MS), fresh);
  assert.deepEqual(drawn(read + 47 * HOUR_MS), fresh);
  assert.deepEqual(drawn(read + 48 * HOUR_MS), fresh);
  assert.deepEqual(drawn(read + 48 * HOUR_MS + 1), stale);
  assert.deepEqual(drawn(read + 49 * HOUR_MS), stale);
  assert.deepEqual(drawn(read + 72 * HOUR_MS), stale);
});

test('a date with no time prints as that day in every time zone, and a full time still prints in local time', () => {
  // A date with no time parses as UTC midnight, which is still the evening before in the Americas. Each zone is set
  // for real (process.env.TZ), and the first lines of each round prove the switch took: the same instant falls on a
  // different local day in each zone.
  const home = zoneNow();
  const instant = '2026-10-09T02:00:00.000Z';
  withZone('America/New_York', () => {
    assert.equal(new Date(instant).getDate(), 8, 'the test is running on New York time');
    assert.equal(new Date('2026-10-09').getDate(), 8, 'where a bare date read in local time is the day before');
    assert.equal(shortDate('2026-10-09'), 'Oct 9');
    assert.equal(shortDate('2026-10-09', true), 'Oct 9, 2026');
    assert.equal(shortDate('2026-01-01', true), 'Jan 1, 2026');
    // A full time keeps the visitor's own day.
    assert.equal(shortDate(instant), 'Oct 8');
    assert.equal(shortDate(instant, true), 'Oct 8, 2026');
    assert.deepEqual(priceStatus('2026-10-09', Date.parse(instant)), { live: true, lead: 'Prices checked', date: 'Oct 9, 2026' });
  });
  assert.equal(zoneNow(), home, 'back on the starting zone between rounds');
  withZone('Pacific/Auckland', () => {
    assert.equal(new Date(instant).getDate(), 9, 'the test is running on Auckland time');
    assert.equal(new Date('2026-10-09T13:00:00.000Z').getDate(), 10);
    assert.equal(shortDate('2026-10-09'), 'Oct 9');
    assert.equal(shortDate('2026-10-09', true), 'Oct 9, 2026');
    assert.equal(shortDate('2026-12-31', true), 'Dec 31, 2026');
    assert.equal(shortDate(instant), 'Oct 9');
    assert.equal(shortDate('2026-10-09T13:00:00.000Z', true), 'Oct 10, 2026');
  });
  // The zone is back afterwards, whether or not TZ was set to begin with (deleting TZ alone leaves Windows on Auckland).
  assert.equal(zoneNow(), home);
  assert.equal(new Date(instant).getDate(), Number(new Intl.DateTimeFormat('en-US', { timeZone: home, day: 'numeric' }).format(new Date(instant))));
});

test('the header prints the read time as the visitor\'s local date; the built pages print its UTC date', () => {
  // A run that finishes at 01:00 UTC on Nov 12 is the evening of Nov 11 in New York.
  const read = '2026-11-12T01:00:00.000Z';
  const utc = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  withZone('America/New_York', () => {
    assert.equal(new Date(read).getDate(), 11, 'the test is running on New York time');
    // The header, as main printed the nightly run time: the visitor's own date.
    assert.deepEqual(priceStatus(read, Date.parse(read) + HOUR_MS), { live: true, lead: 'Prices checked', date: 'Nov 11, 2026' });
    assert.equal(priceStatus(read, Date.parse(read) + 49 * HOUR_MS)?.date, 'Nov 11, 2026');
    // The built guide and platform pages are the same for every visitor, so they print the UTC date: a day later here.
    assert.equal(utc(read), 'Nov 12, 2026');
    // The real pages, built on a machine in this zone, still print the UTC date of when most prices were read.
    if (PRICES_READ_AT !== null) assert.ok(platformPage(PAGE_VIEWS[0]).includes(`(prices last checked ${utc(PRICES_READ_AT)})`));
  });
  withZone('Pacific/Auckland', () => {
    assert.equal(priceStatus(read, Date.parse(read) + HOUR_MS)?.date, 'Nov 12, 2026');
    if (PRICES_READ_AT !== null) assert.ok(platformPage(PAGE_VIEWS[0]).includes(`(prices last checked ${utc(PRICES_READ_AT)})`));
  });
  // Where the built pages get it: their own shortDate, always UTC, given the read time in both places.
  const render = readFileSync('src/guides/render.ts', 'utf8');
  assert.ok(render.includes("return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });"));
  assert.equal(render.split('${PRICES_READ_AT ? ` (prices last checked ${shortDate(PRICES_READ_AT)})` : \'\'}').length - 1, 2);
  if (PRICES_READ_AT !== null) assert.ok(platformPage(PAGE_VIEWS[0]).includes(`(prices last checked ${utc(PRICES_READ_AT)})`));
});

/* ------------------------------------------------------------------ savings count only the offers the best price is picked from */

const OUT = { retailer: 'CTD', price: 60, inStock: false, checkedAt: '2026-10-30T08:00:00Z' };
const OUT_HIGH = { retailer: 'OPT', price: 300, inStock: false, checkedAt: '2026-10-30T08:00:00Z' };
const LIVE_HIGH = { ...LIVE, retailer: 'BRN', price: 120 };

test('the stocked range is the in-stock offers\' low and high, or every offer\'s when none is in stock', () => {
  const p = part(ar15, 'ar-mz-vg6');
  // In stock at $100 and $120; out of stock at $60 and $300: the range is the two that can be bought.
  const mixed = { ...p, offers: [OUT, LIVE, OUT_HIGH, LIVE_HIGH] };
  assert.deepEqual(stockedRange(mixed), [100, 120]);
  assert.deepEqual(priceRange(mixed), [60, 300]);
  assert.equal(bestOffer(mixed)?.price, 100);
  // Nothing in stock: every offer counts, as it does for the best price.
  const allOut = { ...p, offers: [OUT, OUT_HIGH] };
  assert.deepEqual(stockedRange(allOut), [60, 300]);
  assert.equal(bestOffer(allOut)?.price, 60);
  // One offer in stock: no range, whatever the out-of-stock ones cost.
  assert.deepEqual(stockedRange({ ...p, offers: [OUT, LIVE, OUT_HIGH] }), [100, 100]);
  assert.deepEqual(stockedRange({ ...p, offers: [LIVE] }), [100, 100]);
  assert.deepEqual(stockedRange({ ...p, offers: [] }), [0, 0]);
});

test('the picker\'s Save Up to counts only offers the best price is picked from', () => {
  const p = part(ar15, 'ar-mz-vg6');
  const saving = (offers: Part['offers']) => strip(candidate({ ...p, offers })).match(/<span class="save">([^<]*)<\/span>/)?.[1];
  // The saving is between the two in-stock prices, not from the out-of-stock $300 down to the out-of-stock $60.
  const mixed = strip(candidate({ ...p, offers: [OUT, LIVE, OUT_HIGH, LIVE_HIGH] }));
  assert.match(mixed, /<span class="amt">\$100\.00<\/span>/);
  assert.match(mixed, /<span class="save">Save Up to \$20\.00<\/span>/);
  // Every store is still listed to compare.
  assert.match(mixed, /<span>Compare 4 Retailers<\/span>/);
  // One offer in stock: nothing to save between, so no badge.
  assert.equal(saving([OUT, LIVE, OUT_HIGH]), undefined);
  assert.equal(saving([LIVE]), undefined);
  // Nothing in stock: the saving is across every offer, like the best price.
  assert.equal(saving([OUT, OUT_HIGH]), 'Save Up to $240.00');
  // Two in-stock offers at one price: no saving.
  assert.equal(saving([LIVE, { ...LIVE_HIGH, price: 100 }]), undefined);
  // An estimate anywhere among the offers still drops the saving, as before, in stock or not.
  assert.equal(saving([LIVE, LIVE_HIGH, { ...SAMPLE, retailer: 'CTD', inStock: false }]), undefined);
  assert.equal(saving([LIVE, LIVE_HIGH, { ...SAMPLE, retailer: 'CTD' }]), undefined);
});

test('the builder\'s "below the highest prices" counts only offers the best price is picked from', () => {
  const sel = baseSelection(ar15);
  const below = (offers: Part['offers']) => strip(summaryHtml(allPriced(offers), sel)).match(/ · (\$[\d,.]+) below the highest prices/)?.[1];
  const n = Object.keys(toBuild(ar15, sel)).length;
  assert.ok(n > 1);
  // Each part: $100 and $120 in stock, $60 and $300 out of stock. $20 a part below the highest, not $200.
  assert.equal(below([OUT, LIVE, OUT_HIGH, LIVE_HIGH]), money(20 * n));
  assert.match(strip(summaryHtml(allPriced([OUT, LIVE, OUT_HIGH, LIVE_HIGH]), sel)), new RegExp(`<p class="total"><span>\\$${(100 * n).toLocaleString('en-US')}</span>`));
  // One offer in stock for every part: each counts at the price shown, so there is no figure.
  assert.equal(below([OUT, LIVE, OUT_HIGH]), undefined);
  assert.equal(below([LIVE]), undefined);
  // Nothing in stock: every offer counts.
  assert.equal(below([OUT, OUT_HIGH]), money(240 * n));
  // A price checked by hand is not an estimate: it counts like a live one.
  assert.equal(below([LIVE, { ...LIST, retailer: 'BRN' }]), money(20 * n));
});

test('the builder\'s "below the highest prices" leaves out every part that has an estimate among its prices', () => {
  const sel = baseSelection(ar15);
  const html = (p: Platform) => strip(summaryHtml(p, sel));
  const below = (p: Platform) => html(p).match(/ · (\$[\d,.]+) below the highest prices/)?.[1];
  const n = Object.keys(toBuild(ar15, sel)).length;
  assert.ok(n > 2);
  // Every part priced by estimates alone: nothing live to compare, so no figure (it was $30 a part).
  assert.equal(below(allPriced([SAMPLE, { ...SAMPLE, retailer: 'CTD', price: 120 }])), undefined);
  // Two live prices and an estimate on every part: still no figure, whether the estimate is the price shown, the highest, or out of stock.
  assert.equal(below(allPriced([LIVE, LIVE_HIGH, { ...SAMPLE, retailer: 'CTD' }])), undefined);
  assert.equal(below(allPriced([LIVE, LIVE_HIGH, { ...SAMPLE, retailer: 'CTD', price: 500 }])), undefined);
  assert.equal(below(allPriced([LIVE, LIVE_HIGH, { ...SAMPLE, retailer: 'CTD', inStock: false }])), undefined);
  assert.equal(below(allPriced([LIVE, LIVE_HIGH, { ...FACTORY_UNDATED, retailer: 'CTD' }])), undefined, 'an undated Factory Part price is an estimate too');
  // One part of the build has an estimate; the rest are live at $100 and $120. Only the rest count: $20 each.
  const oneEstimate = (extra: Part['offers'][number]): Platform => ({ ...ar15, parts: ar15.parts.map((x) => ({ ...x, offers: x.id === sel.barrel ? [LIVE, LIVE_HIGH, extra] : [LIVE, LIVE_HIGH] })) });
  // The estimate is out of stock, so the total is unchanged: every part at its $100 best price.
  const outOfStock = oneEstimate({ ...SAMPLE, retailer: 'CTD', inStock: false });
  assert.equal(below(outOfStock), money(20 * (n - 1)));
  assert.match(html(outOfStock), new RegExp(`<p class="total"><span>\\$${(100 * n).toLocaleString('en-US')}</span>`));
  // The estimate is the highest price on its part: the $400 from it down to the best price is not counted.
  assert.equal(below(oneEstimate({ ...SAMPLE, retailer: 'CTD', price: 500 })), money(20 * (n - 1)));
  // The estimate is the price shown for its part ($90): the total uses it and says so, and the figure still leaves the part out.
  const shownEstimate = oneEstimate({ ...SAMPLE, retailer: 'CTD' });
  assert.equal(below(shownEstimate), money(20 * (n - 1)));
  assert.match(html(shownEstimate), new RegExp(`<p class="total"><span>\\$${(100 * (n - 1) + 90).toLocaleString('en-US')}</span>`));
  assert.match(html(shownEstimate), / · \$[\d,.]+ below the highest prices · <span class="est-note">1 price is an estimate<\/span>/);
  // The only part with two live prices is the one with the estimate: no figure.
  const onlyThere: Platform = { ...ar15, parts: ar15.parts.map((x) => ({ ...x, offers: x.id === sel.barrel ? [LIVE, LIVE_HIGH, { ...SAMPLE, retailer: 'CTD', inStock: false }] : [LIVE] })) };
  assert.equal(below(onlyThere), undefined);
  // A part the builder owns is still left out, as before.
  const ownsBarrel = { ...sel, '+barrel': 'own' };
  assert.equal(strip(summaryHtml(allPriced([LIVE, LIVE_HIGH]), ownsBarrel)).match(/ · (\$[\d,.]+) below the highest prices/)?.[1], money(20 * (n - 1)));
  // The words are as they were.
  assert.ok(readFileSync('src/BuilderPage.tsx', 'utf8').includes('<> · {money(below)} below the highest prices</>'));
  assert.equal(readFileSync('src/BuilderPage.tsx', 'utf8').split('below the highest prices').length - 1, 1);
});

test('for every real part the saving starts from the price shown, and every starter build\'s figure adds up', () => {
  const pool = (x: Part) => (x.offers.some((o) => o.inStock) ? x.offers.filter((o) => o.inStock) : x.offers);
  for (const x of everyPart()) {
    const [lo, hi] = stockedRange(x);
    const best = bestOffer(x);
    // The low end is the best price shown beside it; a part with no offers has neither.
    assert.equal(lo, best?.price ?? 0, x.id);
    assert.ok(hi >= lo, x.id);
    assert.equal(hi, pool(x).length ? Math.max(...pool(x).map((o) => o.price)) : 0, x.id);
    if (!x.offers.length) continue;
    // The badge, when the picker shows one, is that range; it is never shown for one offer or with an estimate.
    const html = strip(candidate(x));
    const shown = html.match(/<span class="save">([^<]*)<\/span>/)?.[1];
    const want = hi > lo && !x.offers.some(isEstimate) ? `Save Up to ${money(hi - lo)}` : undefined;
    assert.equal(shown, want, x.id);
    if (shown) {
      assert.ok(pool(x).length >= 2, x.id);
      assert.ok(html.includes(`<span class="amt">${best!.basis === 'from' ? 'From ' : ''}${money(lo)}</span>`), x.id);
    }
  }
  for (const fb of FEATURED) {
    const build = toBuild(fb.platform, fb.selection);
    const chosen = Object.values(build).filter((x): x is Part => !!x);
    // Since 2026-12-08 (owner's rule): a part with an estimate among its prices is left out, as the picker's badge leaves it out.
    const live = chosen.filter((x) => !x.offers.some(isEstimate));
    const below = live.reduce((sum, x) => sum + (pool(x).length ? Math.max(...pool(x).map((o) => o.price)) - bestOffer(x)!.price : 0), 0);
    const shown = strip(summaryHtml(fb.platform, fb.selection)).match(/ · (\$[\d,.]+) below the highest prices/)?.[1];
    assert.equal(shown, below > 0 ? money(below) : undefined, fb.id);
    // What it adds up is each counted part's own picker badge.
    const badges = live.map((x) => strip(candidate(x)).match(/<span class="save">Save Up to \$([\d,.]+)<\/span>/)?.[1]).filter((b): b is string => !!b);
    assert.equal(money(badges.reduce((sum, b) => sum + Number(b.replace(/,/g, '')), 0)), money(below), fb.id);
  }
  // Both figures come from the one range, and leave out a part by the one test.
  assert.ok(readFileSync('src/Picker.tsx', 'utf8').includes('const [lo, hi] = stockedRange(part);'));
  assert.ok(readFileSync('src/Picker.tsx', 'utf8').includes('{hi > lo && !part.offers.some(isEstimate) && <span className="save">Save Up to {money(hi - lo)}</span>}'));
  assert.ok(readFileSync('src/BuilderPage.tsx', 'utf8').includes('const below = chosen.filter((p) => !p.offers.some(isEstimate)).reduce((sum, p) => sum + stockedRange(p)[1] - stockedRange(p)[0], 0);'));
  for (const f of ['src/Picker.tsx', 'src/BuilderPage.tsx']) assert.doesNotMatch(readFileSync(f, 'utf8'), /priceRange/, f);
});

/* ------------------------------------------------------------------ community calls give up after 10 seconds */

const UNREACHABLE = "Couldn't reach the community service. Check your connection and try again.";

/** Runs `fn` with a made-up fetch and a made-up timeout signal the test controls, so nothing is sent and nothing waits. */
async function withFakeFetch(t: TestContext, fetchFn: (url: string, init: RequestInit, stop: AbortController) => Promise<unknown>, fn: (seen: { waits: number[]; calls: { url: string; init: RequestInit }[] }) => Promise<void>) {
  const seen = { waits: [] as number[], calls: [] as { url: string; init: RequestInit }[] };
  const stop = new AbortController();
  const limit = t.mock.method(AbortSignal, 'timeout', (ms: number) => { seen.waits.push(ms); return stop.signal; });
  const real = globalThis.fetch;
  globalThis.fetch = ((url: string, init: RequestInit) => { seen.calls.push({ url, init }); return fetchFn(url, init, stop); }) as typeof fetch;
  try { await fn(seen); } finally { globalThis.fetch = real; limit.mock.restore(); }
}
const timedOut = () => new DOMException('The operation was aborted due to timeout', 'TimeoutError');

test('every community call carries a 10 second time limit', async (t) => {
  const answer = { ok: true, json: async () => ({ builds: [], build: { id: 'b1', platform: 'ar15', name: 'n', note: '', parts: [], createdAt: '', votes: 0, clicks: 0 } }) };
  await withFakeFetch(t, async () => answer, async (seen) => {
    await listBuilds(null, 'top');
    await featuredBuilds();
    await getBuild('b1');
    await shareBuild('ar15', 'A build', '', []);
    await recordBuyClick('b1');
    await reportBuild('b1');
    t.after(() => { storage.delete('firearm-designer:votes:v1'); });
    await setVote('b1', true);
    await setVote('b1', false);
    assert.deepEqual(seen.calls.map((c) => c.url.replace('https://share.dropinbuilds.com', '')), [
      '/api/builds?sort=top&limit=60', '/api/featured', '/api/builds/b1', '/api/builds', '/api/builds/b1/click', '/api/builds/b1/report', '/api/builds/b1/vote', '/api/builds/b1/unvote',
    ]);
    assert.deepEqual(seen.waits, Array(8).fill(10000));
    for (const c of seen.calls) {
      assert.ok(c.init.signal instanceof AbortSignal, c.url);
      assert.ok(c.url.startsWith('https://share.dropinbuilds.com/api/'), c.url);
    }
    // The rest of each request is as it was: a body is sent as JSON, and a call without one sends no header.
    assert.deepEqual(seen.calls.map((c) => [c.init.method, c.init.headers]), [
      [undefined, undefined], [undefined, undefined], [undefined, undefined],
      ['POST', { 'content-type': 'application/json' }], ['POST', undefined], ['POST', undefined], ['POST', undefined], ['POST', undefined],
    ]);
  });
  const source = readFileSync('src/community.ts', 'utf8');
  assert.ok(source.includes("const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(10000) : undefined;"));
  // Those are all the calls there are: api() is the only place that sends anything, and it is used in the seven places tried above (the vote one both ways).
  assert.equal(source.match(/\bfetch\(/g)?.length, 1);
  assert.equal(source.match(/\bapi[<(]/g)?.length, 1 + 7);
  assert.equal(source.split(UNREACHABLE).length - 1, 1);
});

test('in a browser without AbortSignal.timeout, community calls are sent with no time limit, as they were before', async () => {
  const had = Object.getOwnPropertyDescriptor(AbortSignal, 'timeout')!;
  const real = globalThis.fetch;
  const calls: { url: string; init: RequestInit }[] = [];
  const good = async () => ({ ok: true, json: async () => ({ builds: [], build: { id: 'b1', platform: 'ar15', name: 'n', note: '', parts: [], createdAt: '', votes: 0, clicks: 0 } }) });
  let answer: () => Promise<unknown> = good;
  globalThis.fetch = ((url: string, init: RequestInit) => { calls.push({ url, init }); return answer(); }) as typeof fetch;
  const votes = storage.get('firearm-designer:votes:v1');
  try {
    // Never there (an older browser), and there but not a function.
    for (const missing of [() => { delete (AbortSignal as { timeout?: unknown }).timeout; }, () => { Object.defineProperty(AbortSignal, 'timeout', { value: undefined, configurable: true, writable: true }); }]) {
      missing();
      assert.notEqual(typeof AbortSignal.timeout, 'function');
      calls.length = 0;
      answer = good;
      assert.deepEqual(await listBuilds(null, 'top'), []);
      await featuredBuilds();
      assert.equal((await getBuild('b1'))?.id, 'b1');
      assert.equal((await shareBuild('ar15', 'A build', '', [])).id, 'b1');
      await recordBuyClick('b1');
      await reportBuild('b1');
      await setVote('b1', true);
      await setVote('b1', false);
      assert.equal(calls.length, 8);
      // The request is exactly the one sent before there was a limit: no signal at all.
      for (const c of calls) assert.ok(!('signal' in c.init), c.url);
      assert.deepEqual(calls.map((c) => [c.init.method, c.init.headers, c.init.body]), [
        [undefined, undefined, undefined], [undefined, undefined, undefined], [undefined, undefined, undefined],
        ['POST', { 'content-type': 'application/json' }, JSON.stringify({ platform: 'ar15', name: 'A build', note: '', parts: [] })],
        ['POST', undefined, undefined], ['POST', undefined, undefined], ['POST', undefined, undefined], ['POST', undefined, undefined],
      ]);
      // Failures read as they did: unreachable for a network failure, the service's own message for an answer.
      answer = async () => { throw new TypeError('Failed to fetch'); };
      await assert.rejects(listBuilds(null, 'top'), { message: UNREACHABLE });
      await assert.rejects(setVote('b1', true), { message: UNREACHABLE });
      await recordBuyClick('b1');
      answer = async () => ({ ok: false, json: async () => ({ error: 'Too many builds shared. Try again later.' }) });
      await assert.rejects(shareBuild('ar15', 'A build', '', []), { message: 'Too many builds shared. Try again later.' });
      answer = async () => ({ ok: false, json: async () => { throw new SyntaxError('not json'); } });
      await assert.rejects(listBuilds(null, 'top'), { message: 'The community service is not responding. Please try again.' });
      Object.defineProperty(AbortSignal, 'timeout', had);
    }
  } finally {
    Object.defineProperty(AbortSignal, 'timeout', had);
    globalThis.fetch = real;
    if (votes === undefined) storage.delete('firearm-designer:votes:v1'); else storage.set('firearm-designer:votes:v1', votes);
  }
  // Put back as it was, for the tests after this one.
  assert.equal(typeof AbortSignal.timeout, 'function');
  assert.deepEqual(Object.getOwnPropertyDescriptor(AbortSignal, 'timeout'), had);
});

test('the alert calls put a valid token in the address unchanged', async (t) => {
  const answer = { ok: true, status: 200, json: async () => ({ email: 'builder@example.com', confirmed: true }) };
  await withFakeFetch(t, async () => answer, async (seen) => {
    assert.deepEqual(await checkAlertSignup(signupX), { ...signupX, confirmed: true });
    assert.equal(await syncAlertBuilds(signupX, []), 'sent');
    await stopAlerts(signupX);
    assert.deepEqual(seen.calls.map((c) => [c.init.method, c.url]), [
      [undefined, `https://share.dropinbuilds.com/api/alerts/${TOKEN_X}`],
      ['PUT', `https://share.dropinbuilds.com/api/alerts/${TOKEN_X}`],
      ['POST', `https://share.dropinbuilds.com/alerts/stop?t=${TOKEN_X}`],
    ]);
  });
  // Every token the service makes is unchanged by the encoding: it has only characters that are never escaped.
  for (const token of [TOKEN_X, TOKEN_Y, '0123456789abcdef'.repeat(2)]) assert.equal(encodeURIComponent(token), token);
  // A signup that didn't come through the stored-shape check still can't reach another address.
  await withFakeFetch(t, async () => ({ ok: false, status: 404, json: async () => ({ error: 'Not found' }) }), async (seen) => {
    assert.equal(await checkAlertSignup({ ...signupX, token: '../builds/b1?x=1#y' }), null);
    assert.equal(seen.calls[0].url, 'https://share.dropinbuilds.com/api/alerts/..%2Fbuilds%2Fb1%3Fx%3D1%23y');
  });
  assert.equal(readFileSync('src/alerts.ts', 'utf8').match(/\$\{s\.token\}/g), null);
  assert.equal(readFileSync('src/alerts.ts', 'utf8').match(/\$\{encodeURIComponent\(s\.token\)\}/g)?.length, 3);
});

/* ------------------------------------------------------------------ alert calls that fail say so, and a failed send is tried again */

const ALERTS_UNREACHABLE_TEXT = "Couldn't reach the price alert service. Check your connection and try again.";
const ALERTS_BEHIND_TEXT = "Your latest changes haven't reached your price alerts yet. We'll try again next time you visit.";
const ALERTS_UNSENT = 'firearm-designer:alerts-unsent:v1';
/** The ways a request can fail to reach the service: the browser's own error (Chrome's and Safari's words), no answer in time, and an answer that stalls. */
const UNREACHED: [string, (url: string, init: RequestInit, stop: AbortController) => Promise<unknown>][] = [
  ['Failed to fetch', async () => { throw new TypeError('Failed to fetch'); }],
  ['Load failed', async () => { throw new TypeError('Load failed'); }],
  ['no answer in time', (_url, init, stop) => new Promise((_, reject) => { stop.abort(timedOut()); reject(init.signal!.reason); })],
  ['an answer that stalls', async (_url, _init, stop) => ({ ok: true, status: 200, json: async () => { stop.abort(timedOut()); throw stop.signal.reason; } })],
];

test('an alert sign-up or Turn Off that cannot reach the service says so in our own words, never the browser\'s', async (t) => {
  assert.equal(ALERTS_UNREACHABLE, ALERTS_UNREACHABLE_TEXT);
  for (const [what, failing] of UNREACHED) {
    await withFakeFetch(t, failing, async () => {
      await assert.rejects(signUpForAlerts('builder@example.com', []), (e: Error) => { assert.equal(e.message, ALERTS_UNREACHABLE_TEXT, what); return true; });
    });
    // Turn Off reads no answer, so one that stalls after a good status is a good answer.
    if (what === 'an answer that stalls') continue;
    await withFakeFetch(t, failing, async () => {
      await assert.rejects(stopAlerts(signupX), (e: Error) => { assert.equal(e.message, ALERTS_UNREACHABLE_TEXT, what); return true; });
    });
  }
  // An answer from the service keeps the service's words (and its status), and Turn Off keeps its own.
  await withFakeFetch(t, async () => ({ ok: false, status: 429, json: async () => ({ error: 'Too many sign-ups today. Please try again tomorrow.' }) }), async () => {
    await assert.rejects(signUpForAlerts('builder@example.com', []), { message: 'Too many sign-ups today. Please try again tomorrow.', status: 429 });
    await assert.rejects(stopAlerts(signupX), { message: "Couldn't turn off price alerts. Please try again." });
  });
  await withFakeFetch(t, async () => ({ ok: false, status: 500, json: async () => { throw new SyntaxError('not json'); } }), async () => {
    await assert.rejects(signUpForAlerts('builder@example.com', []), { message: 'Something went wrong. Please try again.', status: 500 });
  });
  // A check that can't reach the service still keeps the signup, and alerts read as unavailable.
  for (const [what, failing] of UNREACHED) {
    await withFakeFetch(t, failing, async () => {
      assert.deepEqual(await checkAlertSignup(signupX), signupX, what);
    });
    await withFakeFetch(t, failing, async () => {
      assert.equal(await alertsAvailable(), false, what);
    });
  }
  // The panel shows the message it's handed, so neither path can show the browser's text.
  const source = readFileSync('src/alerts.ts', 'utf8').replace(/\r\n/g, '\n');
  assert.equal(source.split(ALERTS_UNREACHABLE_TEXT).length - 1, 1);
  assert.ok(source.includes(`/** Owner-approved wording (2026-11-27). */\nexport const ALERTS_UNREACHABLE = "${ALERTS_UNREACHABLE_TEXT}";`));
});

test('sending the watched builds says whether they were sent, the signup is gone, or the send failed', async (t) => {
  await withFakeFetch(t, async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) }), async () => {
    assert.equal(await syncAlertBuilds(signupX, []), 'sent');
  });
  // Unsubscribed by email: the service no longer has the signup.
  await withFakeFetch(t, async () => ({ ok: false, status: 404, json: async () => ({ error: 'Not found' }) }), async () => {
    assert.equal(await syncAlertBuilds(signupX, []), 'gone');
  });
  // Not reached, or refused: the list was not sent, and that is not reported as sent.
  for (const [what, failing] of UNREACHED) {
    await withFakeFetch(t, failing, async () => {
      assert.equal(await syncAlertBuilds(signupX, []), 'failed', what);
    });
  }
  for (const status of [429, 500, 503]) {
    await withFakeFetch(t, async () => ({ ok: false, status, json: async () => ({ error: 'No' }) }), async () => {
      assert.equal(await syncAlertBuilds(signupX, []), 'failed', String(status));
    });
  }
  // An answer that would be the same next time is its own result, and still not reported as sent.
  for (const status of [400, 403]) {
    await withFakeFetch(t, async () => ({ ok: false, status, json: async () => ({ error: 'No' }) }), async () => {
      assert.equal(await syncAlertBuilds(signupX, []), 'refused', String(status));
    });
  }
});

test('a failed send is remembered in this browser for the signup it was for, until a send goes through', (t) => {
  const local = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!;
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) },
    configurable: true,
  });
  t.after(() => { Object.defineProperty(globalThis, 'localStorage', local); storage.delete(ALERTS_UNSENT); storage.delete(ALERTS); });
  storage.delete(ALERTS_UNSENT);
  assert.equal(loadAlertsUnsent(), null);
  // A failed send: kept under the signup's token, and still there on the next visit.
  assert.equal(alertsBehindAfter(TOKEN_X, 'failed', signupX), TOKEN_X);
  assert.equal(storage.get(ALERTS_UNSENT), TOKEN_X);
  assert.equal(loadAlertsUnsent(), TOKEN_X);
  // A send that goes through, or a signup the service no longer has: nothing is left waiting.
  assert.equal(alertsBehindAfter(TOKEN_X, 'sent', signupX), null);
  assert.equal(storage.has(ALERTS_UNSENT), false);
  assert.equal(loadAlertsUnsent(), null);
  storeAlertsUnsent(TOKEN_X);
  assert.equal(alertsBehindAfter(TOKEN_X, 'gone', signupX), null);
  assert.equal(storage.has(ALERTS_UNSENT), false);
  // Anything stored there that isn't a token is left unused.
  for (const junk of ['1', 'true', '{"token":"x"}', TOKEN_X.toUpperCase(), TOKEN_X + '0', '<b>']) {
    storage.set(ALERTS_UNSENT, junk);
    assert.equal(loadAlertsUnsent(), null, junk);
  }
  // Turning alerts off forgets it along with the signup.
  storeAlertSignup(signupX);
  storeAlertsUnsent(TOKEN_X);
  storeAlertSignup(null);
  assert.equal(storage.has(ALERTS), false);
  assert.equal(storage.has(ALERTS_UNSENT), false);
  // With storage switched off, nothing throws and nothing is waiting.
  const off = () => { throw new Error('storage is off'); };
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: off, setItem: off, removeItem: off }, configurable: true });
  assert.equal(loadAlertsUnsent(), null);
  assert.equal(alertsBehindAfter(TOKEN_X, 'failed', signupX), TOKEN_X);
  storeAlertsUnsent(null);
});

test('a list the service refuses is not remembered or tried again; only a send that could go through later is', async (t) => {
  // An answer that would be the same next time (the list is too long, or the request isn't allowed): refused.
  for (const status of [400, 401, 403, 405, 413, 415, 422]) {
    await withFakeFetch(t, async () => ({ ok: false, status, json: async () => ({ error: 'No' }) }), async () => {
      assert.equal(await syncAlertBuilds(signupX, []), 'refused', String(status));
    });
  }
  // Too many requests for now, or the service's own trouble: failed, so it's tried again.
  for (const status of [429, 500, 502, 503, 504]) {
    await withFakeFetch(t, async () => ({ ok: false, status, json: async () => ({ error: 'No' }) }), async () => {
      assert.equal(await syncAlertBuilds(signupX, []), 'failed', String(status));
    });
  }
  const local = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!;
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) },
    configurable: true,
  });
  t.after(() => { Object.defineProperty(globalThis, 'localStorage', local); storage.delete(ALERTS_UNSENT); });
  // A refusal leaves nothing waiting, so the next visit sends nothing and the note doesn't show.
  storage.delete(ALERTS_UNSENT);
  assert.equal(alertsBehindAfter(TOKEN_X, 'refused', signupX), null);
  assert.equal(storage.has(ALERTS_UNSENT), false);
  assert.equal(loadAlertsUnsent(), null);
  // One kept from an earlier failed send is cleared by it.
  storeAlertsUnsent(TOKEN_X);
  assert.equal(alertsBehindAfter(TOKEN_X, 'refused', signupX), null);
  assert.equal(storage.has(ALERTS_UNSENT), false);
  // The app sends again only after a failed send, and the note follows what was recorded.
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.equal(app.match(/unsent\.current = true;/g)?.length, 2);
  assert.ok(app.includes("        if (result === 'failed') unsent.current = true;"));
});

test('a send that answers after its signup was turned off or replaced records nothing', (t) => {
  const local = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!;
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) },
    configurable: true,
  });
  t.after(() => { Object.defineProperty(globalThis, 'localStorage', local); storage.delete(ALERTS_UNSENT); });
  const signupY: AlertSignup = { token: TOKEN_Y, email: 'builder@example.com', confirmed: false };
  // Turned off while the send was out, and the send then fails: the old token is not written back.
  storage.delete(ALERTS_UNSENT);
  assert.equal(alertsBehindAfter(TOKEN_X, 'failed', null), undefined);
  assert.equal(storage.has(ALERTS_UNSENT), false);
  // Replaced by a newer signup: the old token is not stored, and whatever is kept for the newer one stays as it is.
  assert.equal(alertsBehindAfter(TOKEN_X, 'failed', signupY), undefined);
  assert.equal(storage.has(ALERTS_UNSENT), false);
  storeAlertsUnsent(TOKEN_Y);
  for (const result of ['sent', 'gone', 'refused', 'failed'] as const) {
    assert.equal(alertsBehindAfter(TOKEN_X, result, signupY), undefined, result);
    assert.equal(storage.get(ALERTS_UNSENT), TOKEN_Y, result);
  }
  // Still the current signup: recorded as before.
  assert.equal(alertsBehindAfter(TOKEN_Y, 'failed', signupY), TOKEN_Y);
  assert.equal(alertsBehindAfter(TOKEN_Y, 'sent', signupY), null);
  assert.equal(storage.has(ALERTS_UNSENT), false);
  // The app hands over the signup as it is when the answer arrives, not the one the send was made for.
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(app.includes('  const signupNow = useRef(signup);\n  signupNow.current = signup;'));
  assert.ok(app.includes('        const behind = alertsBehindAfter(signup.token, result, signupNow.current);\n        if (behind !== undefined) setBehindFor(behind);'));
  assert.equal(app.match(/alertsBehindAfter\(/g)?.length, 1);
  assert.equal(app.match(/setBehindFor\(/g)?.length, 1);
});

test('My Builds says when the latest changes have not reached price alerts, and the app tries the send again on the next visit', () => {
  assert.equal(ALERTS_BEHIND, ALERTS_BEHIND_TEXT);
  const panel = (signup: AlertSignup | null, behind?: boolean) => renderToStaticMarkup(createElement(AlertsPanel, { signup, hasBuilds: true, behind, onSignUp: async () => {}, onRefresh: () => {}, onStop: async () => {} }));
  const note = `<p class="alerts-behind" role="status">${ALERTS_BEHIND_TEXT.replace(/'/g, '&#x27;')}</p>`;
  for (const s of [signupX, { ...signupX, confirmed: true }]) {
    assert.equal(panel(s, true).split(note).length - 1, 1);
    assert.doesNotMatch(panel(s, false), /reached your price alerts/);
    assert.doesNotMatch(panel(s), /reached your price alerts/);
  }
  // Without a signup there's no emailed list to be behind.
  assert.doesNotMatch(panel(null, true), /reached your price alerts/);
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  // The first draw sends nothing unless a send failed on an earlier visit; a failed send stays unsent and is remembered.
  assert.ok(app.includes('  const [behindFor, setBehindFor] = useState(loadAlertsUnsent);'));
  assert.ok(app.includes('    if (firstSync.current) { firstSync.current = false; if (!signup || behindFor !== signup.token) return; }'));
  assert.ok(app.includes([
    '      void syncAlertBuilds(signup, saved).then((result) => {',
    "        if (result === 'gone') setSignup((cur) => signupAfter(cur, signup.token, null));",
    '        // Only the latest send says whether the emailed list is behind.',
    '        if (send !== sends.current) return;',
    "        if (result === 'failed') unsent.current = true;",
    '        // A signup turned off or replaced while the send was out has nothing recorded for it.',
    '        const behind = alertsBehindAfter(signup.token, result, signupNow.current);',
    '        if (behind !== undefined) setBehindFor(behind);',
    '      });',
  ].join('\n')));
  // The note shows only for the signup the failed send was for.
  assert.ok(app.includes('<AlertsPanel signup={signup} hasBuilds={saved.length > 0} behind={!!signup && behindFor === signup.token}'));
});

test("the note about changes not reaching price alerts follows another tab's send: a success there clears it here, a failure shows it", (t) => {
  const local = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!;
  Object.defineProperty(globalThis, 'localStorage', {
    value: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => void storage.set(k, v), removeItem: (k: string) => void storage.delete(k) },
    configurable: true,
  });
  t.after(() => { Object.defineProperty(globalThis, 'localStorage', local); storage.delete(ALERTS_UNSENT); storage.delete(ALERTS); });
  assert.equal(ALERTS_UNSENT, ALERTS_UNSENT_KEY);
  storage.delete(ALERTS_UNSENT);
  storage.set(ALERTS, JSON.stringify(signupX));
  // This tab as App.tsx wires it: each `storage` event goes through storageChange, then readAgainInto.
  const heard = { saved: 0, signup: [] as (AlertSignup | null)[], unsent: [] as (string | null)[] };
  let behindFor: string | null = null;
  const onStorage = (e: { key: string | null }) => readAgainInto({
    saved: () => { heard.saved++; },
    signup: (s) => { heard.signup.push(s); },
    unsent: (token) => { heard.unsent.push(token); behindFor = token; },
  })(storageChange(e.key));
  const note = () => /reached your price alerts/.test(renderToStaticMarkup(createElement(AlertsPanel, { signup: signupX, hasBuilds: true, behind: behindFor === signupX.token, onSignUp: async () => {}, onRefresh: () => {}, onStop: async () => {} })));

  // Another tab's send failed: it kept the signup's token, and the note shows here.
  storeAlertsUnsent(TOKEN_X);
  onStorage({ key: ALERTS_UNSENT });
  assert.deepEqual(heard.unsent, [TOKEN_X]);
  assert.equal(note(), true);
  // Its next send went through: the token is gone, and so is the note here.
  alertsBehindAfter(TOKEN_X, 'sent', signupX);
  onStorage({ key: ALERTS_UNSENT });
  assert.deepEqual(heard.unsent, [TOKEN_X, null]);
  assert.equal(note(), false);
  // A value this site never writes reads as nothing waiting.
  storage.set(ALERTS_UNSENT, 'not a token');
  onStorage({ key: ALERTS_UNSENT });
  assert.deepEqual(heard.unsent, [TOKEN_X, null, null]);
  assert.equal(note(), false);
  // Neither My Builds nor the signup is read again for it.
  assert.equal(heard.saved, 0);
  assert.deepEqual(heard.signup, []);
  // Other keys leave the note as it is.
  storeAlertsUnsent(TOKEN_X);
  for (const key of ['firearm-designer:saved:v1', 'firearm-designer:alerts:v1', 'firearm-designer:drops-seen:v1', '']) onStorage({ key });
  assert.deepEqual(heard.unsent, [TOKEN_X, null, null]);
  assert.equal(heard.saved, 1);
  assert.deepEqual(heard.signup, [signupX]);
  // Storage cleared (a null key), or a page brought back by Back or Forward: read again with the rest.
  onStorage({ key: null });
  assert.deepEqual(heard.unsent, [TOKEN_X, null, null, TOKEN_X]);
  assert.equal(heard.saved, 2);
  assert.equal(note(), true);
  // Alerts turned off in another tab: the token goes with the signup.
  storeAlertSignup(null);
  onStorage({ key: ALERTS_UNSENT });
  assert.deepEqual(heard.unsent, [TOKEN_X, null, null, TOKEN_X, null]);
  assert.equal(note(), false);
  // The app hands the token to the same state the note is drawn from.
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(app.includes('      unsent: setBehindFor,\n    });\n    const onStorage = (e: StorageEvent) => readAgain(storageChange(e.key));'));
  assert.equal(app.match(/readAgainInto\(/g)?.length, 2);
});

test('alert calls send the JSON header only with a body, and still go out in a browser without AbortSignal.timeout', async (t) => {
  const answer = async (url: string, init?: RequestInit) => ({
    ok: true, status: 200,
    json: async () => (url.endsWith('/status') ? { enabled: true } : init?.method === 'POST' ? { ...signupX } : { email: signupX.email, confirmed: signupX.confirmed }),
  });
  const all = async () => {
    assert.equal(await alertsAvailable(), true);
    assert.deepEqual(await checkAlertSignup(signupX), signupX);
    assert.equal((await signUpForAlerts('builder@example.com', [])).token, TOKEN_X);
    assert.equal(await syncAlertBuilds(signupX, []), 'sent');
    await stopAlerts(signupX);
  };
  // What the Worker needs: JSON on the two requests with a body, and Turn Off (no body) as it has always been sent.
  const shape = [
    [undefined, '/api/alerts/status', undefined, undefined],
    [undefined, `/api/alerts/${TOKEN_X}`, undefined, undefined],
    ['POST', '/api/alerts', { 'content-type': 'application/json' }, JSON.stringify({ email: 'builder@example.com', builds: [] })],
    ['PUT', `/api/alerts/${TOKEN_X}`, { 'content-type': 'application/json' }, JSON.stringify({ builds: [] })],
    ['POST', `/alerts/stop?t=${TOKEN_X}`, undefined, undefined],
  ];
  const sent = (calls: { url: string; init: RequestInit }[]) => calls.map((c) => [c.init.method, c.url.replace('https://share.dropinbuilds.com', ''), c.init.headers, c.init.body]);
  await withFakeFetch(t, answer, async (seen) => {
    await all();
    assert.deepEqual(sent(seen.calls), shape);
    assert.deepEqual(seen.waits, Array(5).fill(10000));
    for (const c of seen.calls) assert.ok(c.init.signal instanceof AbortSignal, c.url);
  });
  // Never there (an older browser), and there but not a function: the same requests, with no time limit.
  const had = Object.getOwnPropertyDescriptor(AbortSignal, 'timeout')!;
  const real = globalThis.fetch;
  const calls: { url: string; init: RequestInit }[] = [];
  globalThis.fetch = ((url: string, init: RequestInit) => { calls.push({ url, init }); return answer(url, init); }) as typeof fetch;
  try {
    for (const missing of [() => { delete (AbortSignal as { timeout?: unknown }).timeout; }, () => { Object.defineProperty(AbortSignal, 'timeout', { value: undefined, configurable: true, writable: true }); }]) {
      missing();
      assert.notEqual(typeof AbortSignal.timeout, 'function');
      calls.length = 0;
      await all();
      assert.deepEqual(sent(calls), shape);
      for (const c of calls) assert.ok(!('signal' in c.init), c.url);
      Object.defineProperty(AbortSignal, 'timeout', had);
    }
  } finally {
    Object.defineProperty(AbortSignal, 'timeout', had);
    globalThis.fetch = real;
  }
  assert.deepEqual(Object.getOwnPropertyDescriptor(AbortSignal, 'timeout'), had);
});

test('a community call that runs out of time reads as the service being unreachable, in the words used before', async (t) => {
  // The request itself never answers: fetch fails when the time limit stops it.
  const hung = (_url: string, init: RequestInit, stop: AbortController) => new Promise((_, reject) => {
    stop.abort(timedOut());
    assert.ok(init.signal!.aborted, 'the request was given the time limit');
    reject(init.signal!.reason);
  });
  await withFakeFetch(t, hung, async () => {
    await assert.rejects(listBuilds(null, 'top'), { message: UNREACHABLE });
  });
  await withFakeFetch(t, hung, async () => {
    await assert.rejects(shareBuild('ar15', 'A build', '', []), { message: UNREACHABLE });
  });
  await withFakeFetch(t, hung, async () => {
    await assert.rejects(reportBuild('b1'), { message: UNREACHABLE });
    // A retailer click is still never an error for the visitor.
    await recordBuyClick('b1');
  });
  // The answer starts and then stalls: the time limit stops the read, and it is not taken for an empty answer.
  const stalled = async (_url: string, _init: RequestInit, stop: AbortController) => ({ ok: true, json: async () => { stop.abort(timedOut()); throw stop.signal.reason; } });
  await withFakeFetch(t, stalled, async () => {
    await assert.rejects(listBuilds(null, 'top'), { message: UNREACHABLE });
  });
  // A plain network failure reads the same, and an answer from the service keeps its own message.
  await withFakeFetch(t, async () => { throw new TypeError('Failed to fetch'); }, async () => {
    await assert.rejects(listBuilds(null, 'top'), { message: UNREACHABLE });
  });
  await withFakeFetch(t, async () => ({ ok: false, json: async () => ({ error: 'Too many builds shared. Try again later.' }) }), async () => {
    await assert.rejects(shareBuild('ar15', 'A build', '', []), { message: 'Too many builds shared. Try again later.' });
  });
  await withFakeFetch(t, async () => ({ ok: false, json: async () => { throw new SyntaxError('not json'); } }), async () => {
    await assert.rejects(listBuilds(null, 'top'), { message: 'The community service is not responding. Please try again.' });
  });
});

/* ------------------------------------------------------------------ community builds that can't load, and how many are asked for */

const COMMUNITY_LOAD_FAILED_TEXT = "Community builds couldn't load right now. Please try again later.";

test('Compare says community builds could not load, with Try Again, and not that there are none yet', () => {
  assert.equal(COMMUNITY_LOAD_FAILED, COMMUNITY_LOAD_FAILED_TEXT);
  const build = (id: string): CommunityBuild => ({ id, platform: 'ar15', name: `Build ${id}`, note: '', parts: [], createdAt: '', votes: 0, clicks: 0 });
  const list = (community: CommunityBuild[] | null, failed: boolean) => strip(renderToStaticMarkup(createElement(CommunityChoices, {
    community, failed, onRetry: noop, row: (c: CommunityBuild) => createElement('li', { key: c.id }, c.name),
  })));
  // React writes the apostrophe in "couldn't" as &#x27; in the markup. The block is the Community page's own.
  const failedHtml = `<div class="load-error"><p class="form-error" role="alert">${COMMUNITY_LOAD_FAILED_TEXT.replace(/'/g, '&#x27;')}</p><button class="btn">Try Again</button></div>`;
  assert.equal(list(null, true), failedHtml);
  // A failure is never shown as an empty list, whatever was loaded before it.
  assert.equal(list([], true), failedHtml);
  assert.equal(list([build('a')], true), failedHtml);
  // The other states are as they were.
  assert.equal(list(null, false), '<p class="dim">Loading community builds…</p>');
  assert.equal(list([], false), '<p class="dim">No community builds to show yet.</p>');
  assert.equal(list([build('a'), build('b')], false), '<ul class="cmp-options scroll"><li>Build a</li><li>Build b</li></ul>');
  assert.equal(list(Array.from({ length: 45 }, (_, i) => build(String(i))), false).split('<li>').length - 1, 40);
  // The chooser: a failed request is kept as a failure, not as an empty list, and Try Again asks again.
  const source = readFileSync('src/Compare.tsx', 'utf8');
  assert.ok(source.includes("listBuilds(null, 'top').then(setCommunity).catch(() => setFailed(true));"));
  assert.doesNotMatch(source, /setCommunity\(\[\]\)/);
  assert.ok(source.includes('  }, [src, community, failed]);'));
  assert.ok(source.includes('<CommunityChoices community={community} failed={failed} onRetry={() => setFailed(false)}'));
  assert.equal(source.split('No community builds to show yet.').length - 1, 1);
  // The Community page already says so when its list can't load: the error comes before "none yet".
  const page = readFileSync('src/CommunityPage.tsx', 'utf8');
  assert.ok(page.includes(".catch((e: Error) => { if (live) { listFor.current = ''; setBuilds([]); setError(e.message); } });"));
  assert.ok(page.indexOf('{error ? (') > 0 && page.indexOf('{error ? (') < page.indexOf('No Shared Builds Here Yet'));
});

test("Compare's chooser asks for community builds once per failure: a failed load waits for Try Again", () => {
  // The effect runs again whenever `failed` changes. Without `failed` in its guard, the failure it just recorded sets off
  // a second request at once (the list is still null), and every failure costs two. The tests can't run effects (no DOM),
  // so the effect is read from the source: the guard covers `failed`, and nothing else stands between it and the request.
  const source = readFileSync('src/Compare.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(source.includes([
    '  useEffect(() => {',
    "    if (src !== 'community' || community || failed) return;",
    "    listBuilds(null, 'top').then(setCommunity).catch(() => setFailed(true));",
    '  }, [src, community, failed]);',
  ].join('\n')));
  assert.equal(source.match(/listBuilds\(/g)?.length, 1);
  // Try Again is the one place that clears the failure, which lets the effect ask again.
  assert.equal(source.match(/setFailed\(false\)/g)?.length, 1);
  assert.ok(source.includes('onRetry={() => setFailed(false)}'));
});

test('the community builds list asks the service for up to 60 builds', async (t) => {
  await withFakeFetch(t, async () => ({ ok: true, json: async () => ({ builds: [] }) }), async (seen) => {
    await listBuilds(null, 'top');
    await listBuilds('ar15', 'new');
    await listBuilds('glock9,glock43x', 'bought');
    assert.deepEqual(seen.calls.map((c) => c.url), [
      'https://share.dropinbuilds.com/api/builds?sort=top&limit=60',
      'https://share.dropinbuilds.com/api/builds?sort=new&platform=ar15&limit=60',
      'https://share.dropinbuilds.com/api/builds?sort=bought&platform=glock9%2Cglock43x&limit=60',
    ]);
  });
});

/* ------------------------------------------------------------------ damaged data: what the tab kept, and answers from the service */

const TAB_DRAFT_KEY = 'firearm-designer:v2';
const TAB_COMPARE_KEY = 'firearm-designer:compare:v1';
const NOT_RESPONDING = 'The community service is not responding. Please try again.';
const ALERTS_FAILED = 'Something went wrong. Please try again.';
const NOT_FOUND_TEXT = "We couldn't find that community build. It may have been removed.";

/** Runs `fn` with the tab's storage holding `kept` under `key` and nothing else. */
function withTabKept<T>(key: string, kept: unknown, fn: () => T): T {
  const local = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!;
  Object.defineProperty(globalThis, 'localStorage', { value: { removeItem: () => {} }, configurable: true });
  Object.defineProperty(globalThis, 'sessionStorage', { value: { getItem: (k: string) => (k === key ? JSON.stringify(kept) : null) }, configurable: true });
  try { return fn(); } finally {
    delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
    Object.defineProperty(globalThis, 'localStorage', local);
  }
}

/** Everything the pages do with a kept selection before drawing it. A damaged one throws here, as it did on the page. */
function drawable(pid: string, sel: Selection) {
  const platform = PLATFORMS.find((p) => p.id === pid) ?? PLATFORMS[0];
  placementOf(sel);
  ownedOf(sel);
  selectionTokens(sel);
  toBuild(platform, sel);
  for (const v of Object.values(sel)) assert.equal(typeof v, 'string');
}

/** Selections that aren't ones: not an object, or with a value that isn't text. */
const DAMAGED_SELECTIONS: unknown[] = ['x', 7, true, null, [], ['ar-bbl-ba16'], { barrel: 'ar-bbl-ba16', '@light': 5 }, { barrel: null }, { barrel: { id: 'ar-bbl-ba16' } }, { barrel: ['ar-bbl-ba16'] }, { '+barrel': true }];

test('a damaged build in progress is dropped when the tab reloads, and the sound ones are kept', () => {
  const sound = { barrel: 'ar-bbl-ba16', '+barrel': 'own', light: 'r-light-hlx', '@light': 'r45' };
  const read = (kept: unknown) => withTabKept(TAB_DRAFT_KEY, kept, loadPersisted);
  // A sound draft reads as it always did.
  assert.deepEqual(read({ platform: 'ar15', selections: { ar15: sound } }), { platform: 'ar15', selections: { ar15: sound } });
  for (const damaged of DAMAGED_SELECTIONS) {
    const what = JSON.stringify(damaged);
    // The damaged platform's build goes; the other platform's build and the platform on screen stay.
    const got = read({ platform: 'ar9', selections: { ar15: damaged, ar9: sound } });
    assert.deepEqual(got, { platform: 'ar9', selections: { ar9: sound } }, what);
    // Alone, it leaves a draft with no builds, which opens the builder untouched.
    assert.deepEqual(read({ platform: 'ar15', selections: { ar15: damaged } }), { platform: 'ar15', selections: {} }, what);
  }
  // An old platform id's damaged build doesn't take the place of a sound one for the same builder.
  assert.deepEqual(read({ platform: 'glock19', selections: { glock17: { slide: 7 }, glock19: { rsa: OLD_SLIM_SPRING } } })?.selections, { glock9: { rsa: currentId(OLD_SLIM_SPRING) } });
  // Selections that aren't a table of builds read as none.
  for (const selections of ['x', 7, null, [], [sound], undefined])
    assert.deepEqual(read({ platform: 'ar15', selections }), { platform: 'ar15', selections: {} }, JSON.stringify(selections));
  // A platform that isn't text reads as none named, so the first builder opens; the sound builds are kept.
  for (const platform of [7, null, {}, ['ar15'], true, undefined]) {
    const got = read({ platform, selections: { ar15: sound } });
    assert.deepEqual(got?.selections, { ar15: sound }, JSON.stringify(platform));
    assert.equal(typeof got?.platform, 'string', JSON.stringify(platform));
    assert.equal(openDraft(got, NOTHING_OPEN, null, false, []).draft.platform, PLATFORMS[0].id, JSON.stringify(platform));
  }
  // An entry that isn't a draft at all reads as no draft.
  for (const entry of [null, 7, 'x', true, [], [{ platform: 'ar15', selections: {} }]]) assert.equal(read(entry), null, JSON.stringify(entry));
  // Whatever was kept, what comes back can be drawn.
  for (const damaged of DAMAGED_SELECTIONS) {
    const opening = openDraft(read({ platform: 'ar15', selections: { ar15: damaged, ar9: damaged, ar10: sound } }), NOTHING_OPEN, null, false, []);
    for (const [pid, sel] of Object.entries(opening.draft.selections)) drawable(pid, sel);
    assert.deepEqual(Object.keys(opening.draft.selections), ['ar10']);
  }
});

test('a damaged Compare entry is dropped when the tab reloads, and the other side is kept', () => {
  const sound = { kind: 'My Builds', name: 'Range rifle', platform: 'ar15', selection: { barrel: 'ar-bbl-ba16', '@light': 'r45' } };
  const read = (kept: unknown) => withTabKept(TAB_COMPARE_KEY, kept, loadCompare);
  assert.deepEqual(read([sound, sound]), [sound, sound]);
  assert.deepEqual(read([sound]), [sound, null]);
  assert.deepEqual(read([null, sound]), [null, sound]);
  const damaged: unknown[] = [
    7, 'x', true, [], [sound],
    ...DAMAGED_SELECTIONS.map((selection) => ({ ...sound, selection })),
    { ...sound, selection: undefined },
    ...[7, null, undefined, {}, ['My Builds']].map((kind) => ({ ...sound, kind })),
    ...[7, null, undefined, { text: 'Range rifle' }, ['Range rifle']].map((name) => ({ ...sound, name })),
    ...[7, null, undefined, {}, ['ar15'], 'unicorn'].map((platform) => ({ ...sound, platform })),
  ];
  for (const entry of damaged) {
    const what = JSON.stringify(entry);
    assert.deepEqual(read([entry, sound]), [null, sound], what);
    assert.deepEqual(read([sound, entry]), [sound, null], what);
    assert.deepEqual(read([entry, entry]), [null, null], what);
  }
  // Something kept that isn't a list reads as nothing chosen.
  for (const list of [7, 'ab', true, {}, { 0: sound, 1: sound }, sound, null]) assert.deepEqual(read(list), [null, null], JSON.stringify(list));
  // Only the four things a side is made of are read: its source, name, platform and parts.
  assert.deepEqual(read([{ ...sound, extra: { deep: [1] } }, null]), [sound, null]);
  // The old ids still read as the current ones.
  assert.deepEqual(read([{ ...sound, platform: 'glock19', selection: { rsa: OLD_SLIM_SPRING } }])[0], { ...sound, platform: 'glock9', selection: { rsa: currentId(OLD_SLIM_SPRING) } });
  // Whatever was kept, what comes back can be drawn.
  for (const entry of damaged) for (const item of read([entry, sound])) if (item) drawable(item.platform, item.selection);
});

test("the error screen's Reload clears this tab's build in progress and Compare list, and nothing else", () => {
  const find = (el: ReactElement, type: string): ReactElement | undefined =>
    el.type === type ? el : [el.props.children].flat().filter((c) => c && typeof c === 'object').map((c) => find(c, type)).find(Boolean);
  const failed = new ErrorBoundary({});
  failed.state = ErrorBoundary.getDerivedStateFromError();
  const button = find(failed.render() as ReactElement, 'button')!;
  const press = (session: unknown) => {
    const did: string[] = [];
    const was = Object.getOwnPropertyDescriptor(globalThis, 'location');
    const local = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!;
    // Any use of the browser's lasting storage is recorded: Reload must leave all of it alone.
    Object.defineProperty(globalThis, 'localStorage', { value: new Proxy({}, { get: (_t, name) => () => { did.push(`local ${String(name)}`); return null; } }), configurable: true });
    if (session !== undefined) Object.defineProperty(globalThis, 'sessionStorage', { value: typeof session === 'function' ? session(did) : session, configurable: true });
    Object.defineProperty(globalThis, 'location', { value: { reload: () => { did.push('reload'); } }, configurable: true });
    try { button.props.onClick(); } finally {
      if (was) Object.defineProperty(globalThis, 'location', was);
      delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
      Object.defineProperty(globalThis, 'localStorage', local);
    }
    return did;
  };
  // The tab's two keys go, in the tab's storage, before the page reloads. Nothing else is read, written or removed.
  const tab = new Map([[TAB_DRAFT_KEY, '{"platform":"ar15","selections":{"ar15":{"@light":5}}}'], [TAB_COMPARE_KEY, '[7]'], ['someone-elses', 'kept']]);
  const recording = (did: string[]) => new Proxy({}, {
    get: (_t, name) => (name === 'removeItem' ? (k: string) => { did.push(`remove ${k}`); tab.delete(k); } : () => { did.push(`session ${String(name)}`); return null; }),
  });
  assert.deepEqual(press(recording), [`remove ${TAB_DRAFT_KEY}`, `remove ${TAB_COMPARE_KEY}`, 'reload']);
  assert.deepEqual([...tab], [['someone-elses', 'kept']]);
  // With the tab's storage switched off or refusing, Reload still reloads.
  assert.deepEqual(press(undefined), ['reload']);
  assert.deepEqual(press({ removeItem: () => { throw new Error('refused'); } }), ['reload']);
  assert.deepEqual(press({ get removeItem() { throw new DOMException('denied', 'SecurityError'); } }), ['reload']);
  // The keys are the ones the app and Compare store under, and no saved-build, alert or vote key is named by the screen.
  const ui = readFileSync('src/ui.tsx', 'utf8');
  for (const key of ['firearm-designer:saved', 'firearm-designer:alerts', 'firearm-designer:votes', 'localStorage']) assert.ok(!ui.includes(key), key);
  // The screen's words are as approved: the message and one Reload button.
  assert.equal(
    renderToStaticMarkup(failed.render() as ReactElement),
    `<div class="wrap error-screen"><div class="empty-state card" role="alert"><p>${ERROR_SCREEN_TEXT}</p><button class="btn primary">Reload</button></div></div>`,
  );
});

/** A community build as the service sends it. */
const sentBuild = (id: string, more: Record<string, unknown> = {}) => ({ id, platform: 'ar15', name: `Build ${id}`, note: '', parts: ['ar-bbl-ba16', 'at-light-r45'], createdAt: '2026-11-01T00:00:00.000Z', votes: 2, clicks: 1, ...more });
/** Rows that aren't builds: the page can't draw them. */
const DAMAGED_ROWS: unknown[] = [
  null, 7, 'x', [], {},
  (({ parts: _p, ...rest }) => rest)(sentBuild('noparts000')),
  sentBuild('badparts00', { parts: 'ar-bbl-ba16' }), sentBuild('badparts01', { parts: [7] }), sentBuild('badparts02', { parts: [['ar-bbl-ba16']] }), sentBuild('badparts03', { parts: null }),
  sentBuild('x', { id: 7 }), sentBuild('x', { id: null }),
  sentBuild('badname000', { name: { text: 'n' } }), sentBuild('badname001', { name: undefined }),
  sentBuild('badnote000', { note: { text: 'n' } }), sentBuild('badnote001', { note: 7 }),
  sentBuild('badplat000', { platform: 7 }), sentBuild('badplat001', { platform: null }),
  sentBuild('baddate000', { createdAt: 7 }), sentBuild('baddate001', { createdAt: null }),
  sentBuild('badvotes00', { votes: '2' }), sentBuild('badvotes01', { votes: null }), sentBuild('badvotes02', { votes: {} }),
  sentBuild('badclick00', { clicks: '1' }), sentBuild('badclick01', { clicks: undefined }),
];
const ok200 = (body: unknown) => async () => ({ ok: true, status: 200, json: async () => body });
const answered = (status: number, body: unknown) => async () => ({ ok: false, status, json: async () => body });

test('a community answer without a list of builds reads as the service not responding, never as a script error', async (t) => {
  for (const body of [{}, null, [], 7, 'x', true, { builds: null }, { builds: 'x' }, { builds: {} }, { builds: 7 }, { build: sentBuild('abc123def0') }]) {
    const what = JSON.stringify(body);
    await withFakeFetch(t, ok200(body), async () => {
      await assert.rejects(listBuilds(null, 'top'), (e: Error) => { assert.equal(e.message, NOT_RESPONDING, what); return true; });
      await assert.rejects(featuredBuilds(), (e: Error) => { assert.equal(e.message, NOT_RESPONDING, what); return true; });
    });
  }
  // An answer that says it failed but isn't a table reads the same, where it read as a script error before.
  for (const body of [null, [], 7, 'x', { error: { text: 'no' } }, { error: 7 }, { error: null }]) {
    const what = JSON.stringify(body);
    await withFakeFetch(t, answered(500, body), async () => {
      await assert.rejects(listBuilds(null, 'top'), (e: Error) => { assert.equal(e.message, NOT_RESPONDING, what); return true; });
      await assert.rejects(reportBuild('abc123def0'), (e: Error) => { assert.equal(e.message, NOT_RESPONDING, what); return true; });
      await assert.rejects(setVote('abc123def0', true), (e: Error) => { assert.equal(e.message, NOT_RESPONDING, what); return true; });
      await recordBuyClick('abc123def0');
    });
  }
  // The service's own words for a failure are still shown.
  await withFakeFetch(t, answered(429, { error: 'Too many builds shared. Try again later.' }), async () => {
    await assert.rejects(listBuilds(null, 'top'), { message: 'Too many builds shared. Try again later.' });
  });
  // The words are the ones already used, written once.
  const source = readFileSync('src/community.ts', 'utf8');
  assert.equal(source.split(NOT_RESPONDING).length - 1, 1);
});

test('community rows the page could not draw are left out, and the sound ones are shown', async (t) => {
  const a = sentBuild('abc123def0');
  const b = sentBuild('abc123def1', { platform: 'glock19', note: 'For carry', parts: [] });
  await withFakeFetch(t, ok200({ builds: [...DAMAGED_ROWS.slice(0, 12), a, ...DAMAGED_ROWS.slice(12), b] }), async () => {
    for (const list of [await listBuilds(null, 'top'), await featuredBuilds()]) {
      assert.deepEqual(list, [a, { ...b, platform: 'glock9' }]);
      // What is left is what the Community page and Compare read from a row before drawing it.
      for (const row of list) {
        drawable(row.platform, selectionFromParts(row.platform, row.parts));
        assert.equal(typeof shortDate(row.createdAt, true), 'string');
      }
    }
  });
  await withFakeFetch(t, ok200({ builds: DAMAGED_ROWS }), async () => {
    assert.deepEqual(await listBuilds(null, 'top'), []);
    assert.deepEqual(await featuredBuilds(), []);
  });
  // A row with no note (none was written) is a build with an empty note, not a damaged row.
  await withFakeFetch(t, ok200({ builds: [sentBuild('abc123def0', { note: null }), (({ note: _n, ...rest }) => rest)(sentBuild('abc123def1'))] }), async () => {
    assert.deepEqual(await listBuilds(null, 'top'), [sentBuild('abc123def0'), sentBuild('abc123def1')]);
  });
  // Only the eight things a build is made of are read from a row.
  await withFakeFetch(t, ok200({ builds: [sentBuild('abc123def0', { hidden: 0, extra: { deep: [1] } })] }), async () => {
    assert.deepEqual(await listBuilds(null, 'top'), [a]);
  });
});

test('one community build: the service saying it is not there differs from the service not being reached', async (t) => {
  const a = sentBuild('abc123def0');
  await withFakeFetch(t, ok200({ build: a }), async () => { assert.deepEqual(await getBuild('abc123def0'), a); });
  // Not there: the service's own answer.
  for (const status of [404, 410]) {
    await withFakeFetch(t, answered(status, { error: 'Not found' }), async () => { assert.equal(await getBuild('abc123def0'), undefined, String(status)); });
    await withFakeFetch(t, answered(status, null), async () => { assert.equal(await getBuild('abc123def0'), undefined, String(status)); });
  }
  // Not reached, or out of time: no answer about the build at all.
  for (const [what, failing] of UNREACHED) {
    await withFakeFetch(t, failing, async () => {
      await assert.rejects(getBuild('abc123def0'), (e: Error) => { assert.equal(e.message, UNREACHABLE, what); return true; });
    });
  }
  // Any other failure isn't "not there" either.
  await withFakeFetch(t, answered(500, { error: 'Something went wrong. Please try again.' }), async () => {
    await assert.rejects(getBuild('abc123def0'), { message: 'Something went wrong. Please try again.' });
  });
  await withFakeFetch(t, answered(503, null), async () => { await assert.rejects(getBuild('abc123def0'), { message: NOT_RESPONDING }); });
  // A good status with no build in it, or one the page couldn't draw, is the service not responding.
  for (const body of [{}, null, [], { build: null }, { builds: [a] }, ...DAMAGED_ROWS.map((build) => ({ build }))]) {
    const what = JSON.stringify(body);
    await withFakeFetch(t, ok200(body), async () => {
      await assert.rejects(getBuild('abc123def0'), (e: Error) => { assert.equal(e.message, NOT_RESPONDING, what); return true; });
      await assert.rejects(shareBuild('ar15', 'A build', '', []), (e: Error) => { assert.equal(e.message, NOT_RESPONDING, what); return true; });
    });
  }
});

test('a vote the service counted is kept even when its answer carries no build the page can draw', async (t) => {
  const votes = storage.get('firearm-designer:votes:v1');
  t.after(() => { if (votes === undefined) storage.delete('firearm-designer:votes:v1'); else storage.set('firearm-designer:votes:v1', votes); });
  const mine = () => JSON.parse(storage.get('firearm-designer:votes:v1') ?? '[]') as string[];
  for (const body of [null, {}, [], { build: null }, { build: (({ parts: _p, ...rest }) => rest)(sentBuild('abc123def0')) }, { build: sentBuild('abc123def0', { votes: '3' }) }]) {
    const what = JSON.stringify(body);
    storage.delete('firearm-designer:votes:v1');
    await withFakeFetch(t, ok200(body), async () => {
      // No build to put in the list, so the list stays as it is (the page skips an answer without one).
      assert.equal(await setVote('abc123def0', true), undefined, what);
      assert.deepEqual(mine(), ['abc123def0'], what);
      assert.equal(await setVote('abc123def0', false), undefined, what);
      assert.deepEqual(mine(), [], what);
    });
  }
  // A sound answer is the build with its new count, as before.
  storage.delete('firearm-designer:votes:v1');
  await withFakeFetch(t, ok200({ build: sentBuild('abc123def0', { votes: 3 }), hidden: false }), async () => {
    assert.deepEqual(await setVote('abc123def0', true), sentBuild('abc123def0', { votes: 3 }));
    assert.deepEqual(mine(), ['abc123def0']);
  });
});

test('a pasted community link says the build may have been removed only when the service says it is not there', async (t) => {
  const { linkedCommunityBuild } = compareModule as unknown as { linkedCommunityBuild: (id: string, loaded: CommunityBuild[] | null) => Promise<{ build: CommunityBuild } | { error: string }> };
  const a = sentBuild('abc123def0') as CommunityBuild;
  // Already in the chooser's list: nothing is asked.
  await withFakeFetch(t, async () => { throw new TypeError('Failed to fetch'); }, async (seen) => {
    assert.deepEqual(await linkedCommunityBuild('abc123def0', [a]), { build: a });
    assert.equal(seen.calls.length, 0);
  });
  // Asked for by id, once, when it isn't.
  for (const loaded of [null, [], [sentBuild('abc123def1') as CommunityBuild]]) {
    await withFakeFetch(t, ok200({ build: a }), async (seen) => {
      assert.deepEqual(await linkedCommunityBuild('abc123def0', loaded), { build: a });
      assert.deepEqual(seen.calls.map((c) => c.url), ['https://share.dropinbuilds.com/api/builds/abc123def0']);
    });
  }
  // The service says it isn't there, or it's for a platform the site doesn't have.
  for (const status of [404, 410])
    await withFakeFetch(t, answered(status, { error: 'Not found' }), async () => { assert.deepEqual(await linkedCommunityBuild('abc123def0', null), { error: NOT_FOUND_TEXT }, String(status)); });
  await withFakeFetch(t, ok200({ build: sentBuild('abc123def0', { platform: 'unicorn' }) }), async () => { assert.deepEqual(await linkedCommunityBuild('abc123def0', null), { error: NOT_FOUND_TEXT }); });
  // The service couldn't be reached: that is what it says, in the words the Community page uses.
  for (const [what, failing] of UNREACHED)
    await withFakeFetch(t, failing, async () => { assert.deepEqual(await linkedCommunityBuild('abc123def0', null), { error: UNREACHABLE }, what); });
  // An answer that can't be read is the service not responding.
  await withFakeFetch(t, ok200({}), async () => { assert.deepEqual(await linkedCommunityBuild('abc123def0', null), { error: NOT_RESPONDING }); });
  await withFakeFetch(t, answered(500, null), async () => { assert.deepEqual(await linkedCommunityBuild('abc123def0', null), { error: NOT_RESPONDING }); });
  // The chooser shows what it's handed, and each message is written once.
  const source = readFileSync('src/Compare.tsx', 'utf8');
  assert.equal(source.split(NOT_FOUND_TEXT).length - 1, 1);
  assert.equal(source.split('may have been removed').length - 1, 1);
  assert.ok(!source.includes("Couldn't reach"));
  assert.ok(source.includes('await linkedCommunityBuild(got.communityId, community)'));
});

test('an alert answer that is not a table reads as the service failing, never as a script error', async (t) => {
  const notTables: unknown[] = [null, [], 7, 'x', true];
  for (const body of notTables) {
    const what = JSON.stringify(body);
    // A good status with nothing readable in it.
    await withFakeFetch(t, ok200(body), async () => {
      await assert.rejects(signUpForAlerts('builder@example.com', []), (e: Error) => { assert.equal(e.message, ALERTS_FAILED, what); return true; });
      assert.deepEqual(await checkAlertSignup(signupX), signupX, what);
      assert.equal(await alertsAvailable(), false, what);
      // Not known to have been taken in, so it's tried again on the next visit.
      assert.equal(await syncAlertBuilds(signupX, []), 'failed', what);
    });
    // A failure status keeps its meaning whatever came with it.
    await withFakeFetch(t, answered(500, body), async () => {
      await assert.rejects(signUpForAlerts('builder@example.com', []), (e: Error & { status?: number }) => { assert.equal(e.message, ALERTS_FAILED, what); assert.equal(e.status, 500, what); return true; });
      assert.deepEqual(await checkAlertSignup(signupX), signupX, what);
      assert.equal(await syncAlertBuilds(signupX, []), 'failed', what);
    });
    await withFakeFetch(t, answered(404, body), async () => {
      assert.equal(await checkAlertSignup(signupX), null, what);
      assert.equal(await syncAlertBuilds(signupX, []), 'gone', what);
    });
    await withFakeFetch(t, answered(400, body), async () => { assert.equal(await syncAlertBuilds(signupX, []), 'refused', what); });
  }
  // The service's reason must be text to be shown.
  for (const error of [{ text: 'no' }, 7, null, ['no']]) {
    await withFakeFetch(t, answered(429, { error }), async () => {
      await assert.rejects(signUpForAlerts('builder@example.com', []), { message: ALERTS_FAILED, status: 429 });
    });
  }
  // Sound answers read as they did.
  await withFakeFetch(t, ok200({ token: TOKEN_X, email: 'builder@example.com', confirmed: false }), async () => {
    assert.deepEqual(await signUpForAlerts('builder@example.com', []), signupX);
  });
  await withFakeFetch(t, ok200({ ok: true }), async () => { assert.equal(await syncAlertBuilds(signupX, []), 'sent'); });
  await withFakeFetch(t, ok200({ enabled: true }), async () => { assert.equal(await alertsAvailable(), true); });
  // The words are the ones already used, written once.
  assert.equal(readFileSync('src/alerts.ts', 'utf8').split(ALERTS_FAILED).length - 1, 1);
});

/** A real part stored under a slot that isn't its own: the platform, the slot, the part, and the part's own slot. */
const WRONG_SLOT: [string, string, string, string][] = [['ar15', 'stock', 'ar-lower-anderson', 'lower'], ['p320', 'grip', 'p-light-tlr7a', 'light']];
/** What a page does with a selection before it draws it, the platform's fit rules included: a part under the wrong slot threw there. */
function fits(pid: string, sel: Selection) {
  const platform = PLATFORMS.find((p) => p.id === pid)!;
  drawable(pid, sel);
  issuesFor(platform, toBuild(platform, sel), placementOf(sel));
  statesFor(platform, toBuild(platform, sel), placementOf(sel));
}

test('a part kept under a slot that is not its own is dropped as the build is read, and the rest of the build stays', (t) => {
  const savedWas = storage.get(KEY);
  t.after(() => { if (savedWas === undefined) storage.delete(KEY); else storage.set(KEY, savedWas); });
  for (const [pid, slot, partId, own] of WRONG_SLOT) {
    const platform = PLATFORMS.find((p) => p.id === pid)!;
    assert.equal(platform.parts.find((x) => x.id === partId)?.slot, own, `${partId} is a real ${pid} part for another slot`);
    // The premium starter with an owned mark and a placement, so there is something to keep.
    const good: Selection = { ...presetSelection(platform, 'premium'), ['+' + own]: 'own', '@light': 'r45' };
    const bad: Selection = { ...good, [slot]: partId, ['+' + slot]: 'own' };
    const { [slot]: _dropped, ...rest } = bad;
    const what = `${pid} ${slot}`;

    // The build in progress: on screen, and for a builder not on screen.
    const draft = withTabKept(TAB_DRAFT_KEY, { platform: pid, selections: { [pid]: bad, ar10: { barrel: 'a10-bbl-not-listed' } } }, loadPersisted);
    assert.deepEqual(draft, { platform: pid, selections: { [pid]: rest, ar10: { barrel: 'a10-bbl-not-listed' } } }, what);
    fits(pid, draft!.selections[pid]);

    // A Compare side.
    const side = { kind: 'My Builds', name: 'Mine', platform: pid, selection: bad };
    const sides = withTabKept(TAB_COMPARE_KEY, [side, { ...side, selection: good }], loadCompare);
    assert.deepEqual(sides, [{ ...side, selection: rest }, { ...side, selection: good }], what);
    fits(pid, sides[0]!.selection);

    // A saved build: its name, id and date stay, and so does the price kept for every part still in it.
    const prices = Object.fromEntries(Object.values(presetSelection(platform, 'premium')).map((id, i) => [id, 100 + i]));
    const entry = { id: 's1', name: 'My saved build', platform: pid, savedAt: '2026-12-01T00:00:00.000Z', selection: bad, prices, pricesChecked: true, estimateEraCleared: true };
    const sound = { ...entry, id: 's2', selection: good };
    storage.set(KEY, JSON.stringify([entry, sound]));
    const [loaded, other] = loadSavedBuilds(new Set());
    assert.deepEqual(loaded.selection, rest, what);
    assert.deepEqual([loaded.id, loaded.name, loaded.platform, loaded.savedAt], ['s1', 'My saved build', pid, '2026-12-01T00:00:00.000Z'], what);
    fits(pid, loaded.selection);
    priceChanges(loaded);
    // The same build without the misplaced part reads exactly as it always did, and the damaged one differs from it only by that part.
    assert.deepEqual(other.selection, good, what);
    const { [good[slot]]: _gone, ...keptPrices } = other.prices!;
    assert.ok(Object.keys(keptPrices).length > 0, what);
    assert.deepEqual(loaded.prices, keptPrices, what);
    assert.deepEqual(loaded.pricesAt, other.pricesAt, what);
  }
});

test('reading a kept build changes nothing the app itself writes: parts in their own slots, old ids, placements, owned marks', () => {
  const read = (pid: string, sel: Selection) => withTabKept(TAB_DRAFT_KEY, { platform: pid, selections: { [pid]: sel } }, loadPersisted)?.selections[builderIdOf(pid)];
  const side = (pid: string, sel: Selection) => withTabKept(TAB_COMPARE_KEY, [{ kind: 'k', name: 'n', platform: pid, selection: sel }], loadCompare)[0]?.selection;
  let checked = 0;
  const unchanged = (pid: string, sel: Selection, what: string) => {
    assert.deepEqual(read(pid, sel), sel, `draft ${what}`);
    assert.deepEqual(side(pid, sel), sel, `Compare ${what}`);
    checked++;
  };
  for (const p of PLATFORMS) {
    unchanged(p.id, {}, p.id);
    unchanged(p.id, baseSelection(p), `${p.id} base`);
    for (const tier of ['budget', 'value', 'premium'] as const) unchanged(p.id, presetSelection(p, tier), `${p.id} ${tier}`);
    // Every part in its own slot, owned and placed, and marked as the builder's own part instead.
    for (const part of p.parts) {
      unchanged(p.id, { [part.slot]: part.id, ['+' + part.slot]: 'own', ['@' + part.slot]: 'r45' }, part.id);
      unchanged(p.id, { ...baseSelection(p), [part.slot]: part.id }, `${part.id} on base`);
    }
    for (const slot of p.slots) unchanged(p.id, { ['+' + slot.id]: 'other', ['@' + slot.id]: 't0' }, `${p.id} own ${slot.id}`);
    // A part the site no longer lists stays where it is, as it did: it draws as an empty slot.
    unchanged(p.id, { [p.slots[0].id]: 'no-such-part', barrel: 'ar-bbl-not-listed' }, `${p.id} unlisted`);
    // No part's id is listed twice on a platform, so "its own slot" is one slot.
    assert.equal(new Set(p.parts.map((x) => x.id)).size, p.parts.length, p.id);
  }
  // Starter builds, under the model ids they were saved with before the Glocks became one builder.
  for (const fb of FEATURED) {
    unchanged(fb.platform.id, fb.selection, fb.id);
    const model = fb.platform.models?.find((m) => fb.id.startsWith(m.id + '-'));
    if (model) unchanged(model.id, fb.selection, `${fb.id} as ${model.id}`);
  }
  // A retired id still becomes its stand-in, in the slot it was in.
  for (const [old, now] of Object.entries(RETIRED_IDS)) for (const p of PLATFORMS) {
    const part = p.parts.find((x) => x.id === now);
    if (!part) continue;
    assert.deepEqual(read(p.id, { [part.slot]: old, ['+' + part.slot]: 'own' }), { [part.slot]: now, ['+' + part.slot]: 'own' }, old);
    assert.deepEqual(side(p.id, { [part.slot]: old }), { [part.slot]: now }, old);
    checked++;
  }
  assert.ok(checked > 1000, String(checked));
});

test('votes kept in the browser that are not a list of build ids read as no votes, or as the ids that are sound', () => {
  const was = storage.get('firearm-designer:votes:v1');
  try {
    for (const damaged of ['7', '{}', 'true', '"abc123def0"', 'null', '{"0":"abc123def0","length":1}', '{not json']) {
      storage.set('firearm-designer:votes:v1', damaged);
      assert.deepEqual([...myVotes()], [], damaged);
    }
    // A list keeps the entries that are ids.
    storage.set('firearm-designer:votes:v1', JSON.stringify([7, null, { id: 'abc123def0' }, ['abc123def0'], true]));
    assert.deepEqual([...myVotes()], []);
    storage.set('firearm-designer:votes:v1', JSON.stringify([7, 'abc123def0', null, 'abc123def1', {}, 'abc123def0']));
    assert.deepEqual([...myVotes()], ['abc123def0', 'abc123def1']);
    storage.set('firearm-designer:votes:v1', JSON.stringify(['abc123def0']));
    assert.deepEqual([...myVotes()], ['abc123def0']);
    storage.delete('firearm-designer:votes:v1');
    assert.deepEqual([...myVotes()], []);
  } finally {
    if (was === undefined) storage.delete('firearm-designer:votes:v1'); else storage.set('firearm-designer:votes:v1', was);
  }
  // The error screen's Reload still clears the tab's two keys only: the votes aren't among them.
  const clearing = readFileSync('src/draft.ts', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(clearing.includes('    sessionStorage.removeItem(TAB_DRAFT_KEY);\n    sessionStorage.removeItem(TAB_COMPARE_KEY);\n  } catch'));
  assert.equal(clearing.match(/removeItem\(/g)?.length, 2);
  assert.ok(!clearing.includes('votes:v1') && !clearing.includes('localStorage'));
  assert.equal(readFileSync('src/ui.tsx', 'utf8').match(/removeItem\(/g), null);
});

test('only the service saying a community build is not there (404, 410) reads as not there', async (t) => {
  for (const status of [404, 410])
    await withFakeFetch(t, answered(status, { error: 'Not found' }), async () => { assert.equal(await getBuild('abc123def0'), undefined, String(status)); });
  // Every other refusal or failure is an error with the service's words, never "not there".
  for (const status of [400, 401, 403, 405, 409, 415, 429, 500, 502, 503]) {
    await withFakeFetch(t, answered(status, { error: 'Service words' }), async () => {
      await assert.rejects(getBuild('abc123def0'), (e: Error & { status?: number }) => { assert.equal(e.message, 'Service words', String(status)); assert.equal(e.status, status); return true; });
    });
    await withFakeFetch(t, answered(status, { error: 'Service words' }), async () => {
      const { linkedCommunityBuild } = compareModule;
      assert.deepEqual(await linkedCommunityBuild('abc123def0', null), { error: 'Service words' }, String(status));
    });
  }
});

test('a name every object has (constructor, toString) is never taken for a platform', () => {
  for (const name of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf']) {
    assert.equal(builderIdOf(name), name);
    assert.equal(PLATFORMS.some((p) => p.id === builderIdOf(name)), false, name);
    // As the platform of a kept draft, a Compare side and a kept community build, it's just a platform the site doesn't have.
    const draft = withTabKept(TAB_DRAFT_KEY, JSON.parse(`{"platform":"${name}","selections":{"${name}":{"barrel":"ar-bbl-ba16"}}}`), loadPersisted);
    assert.equal(draft?.platform, name);
    assert.deepEqual(Object.keys(draft?.selections ?? {}), [name]);
    assert.equal(Object.getPrototypeOf(draft?.selections), Object.prototype, name);
    assert.equal(openDraft(draft, NOTHING_OPEN, null, false, []).draft.platform, PLATFORMS[0].id, name);
    assert.deepEqual(withTabKept(TAB_COMPARE_KEY, [{ kind: 'k', name: 'n', platform: name, selection: {} }], loadCompare), [null, null], name);
    assert.equal(keptOpen({ community: { id: 'abc123def0', name: 'N', platform: name } }).community, null, name);
  }
  // The old Glock ids still open the one builder.
  for (const p of PLATFORMS) for (const m of p.models ?? []) assert.equal(builderIdOf(m.id), p.id);
  assert.equal(builderIdOf('ar15'), 'ar15');
});

/* ------------------------------------------------------------------ the drawings download is tried twice */

test('a failed drawings download is tried once more after a short wait, then given up on without an error', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const errors = t.mock.method(console, 'error', () => {});
  // Only the failed download counts: node prints its own notice about test timers through console.error too.
  const reported = () => errors.mock.calls.filter((c) => c.arguments[0] instanceof Error).length;
  const settle = () => new Promise((done) => setImmediate(done));
  /** A download that fails the first `fails` times it's asked for. */
  const download = (fails: number) => {
    const d = { asked: 0, load: async () => { d.asked += 1; if (d.asked <= fails) throw new Error(`download ${d.asked} failed`); return 'drawings'; } };
    return d;
  };
  const result = (p: Promise<unknown>) => { const r = { done: false, value: undefined as unknown }; void p.then((v) => { r.done = true; r.value = v; }); return r; };

  // Works the first time: asked once, no wait.
  const first = download(0);
  assert.equal(await loadWithRetry(first.load), 'drawings');
  assert.equal(first.asked, 1);

  // Fails once: asked again after the wait, not before, and the second answer is used.
  const second = download(1);
  const got = result(loadWithRetry(second.load));
  await settle();
  t.mock.timers.tick(1999);
  await settle();
  assert.deepEqual([second.asked, got.done], [1, false]);
  t.mock.timers.tick(1);
  await settle();
  assert.deepEqual([second.asked, got.done, got.value], [2, true, 'drawings']);
  assert.equal(reported(), 0);

  // Fails twice: null, nothing thrown, one line in the console, and never asked a third time.
  const third = download(5);
  const gave = result(loadWithRetry(third.load));
  await settle();
  t.mock.timers.tick(2000);
  await settle();
  assert.deepEqual([third.asked, gave.done, gave.value], [2, true, null]);
  assert.equal(reported(), 1);
  t.mock.timers.tick(60_000);
  await settle();
  assert.equal(third.asked, 2);
  assert.equal(reported(), 1);

  // The page's own download goes through it, and a page waiting on drawings that never came keeps its placeholder.
  const src = readFileSync('src/drawings.tsx', 'utf8');
  assert.ok(src.includes("const loading = loadWithRetry(() => import('./Blueprint')).then((m) => (loaded = m));"));
  assert.ok(src.includes('if (!m) void loading.then((d) => { if (d) startTransition(() => setM(d)); });'));
  assert.equal(src.match(/import\('\.\/Blueprint'\)/g)?.length, 2, 'the type and the one download');
  assert.equal((src.match(/console\.\w+\(/g) ?? []).length, 1);
});

/* ------------------------------------------------------------------ Parts I Own: search by name, length and pasted link */

/** A part's text as the search reads it, as written in the catalog. */
const searchText = (p: Platform, x: Part) => [x.brand, x.name, p.slots.find((s) => s.id === x.slot)?.name ?? '', x.mpn ?? '', ...x.specs].join(' ');
/** True when the text carries this length in inches as a whole figure: 16" but not 116", 1.16" or 1-7/16". */
const hasInches = (text: string, n: string) => new RegExp(`(^|[^\\d./])${n.replace('.', '\\.')}"`).test(text);
const foundIds = (list: { part: Part }[]) => list.map((f) => f.part.id);
/** A made-up part added to a platform for one test. Its brand has no "in" in it, and no real part has it. */
function findPart(t: TestContext, p: Platform, id: string, name: string, more: Partial<Part> = {}, urls: string[] = []): Part {
  const x: Part = { id: `syn-find-${id}`, slot: 'barrel', brand: 'Zzqx', name, specs: [], attrs: {}, offers: urls.map((url) => ({ retailer: 'BRN', price: 1, inStock: true, url })), ...more };
  t.after(() => { p.parts.splice(p.parts.indexOf(x), 1); });
  p.parts.push(x);
  return x;
}

test('search finds every part on every platform by its exact brand and name', () => {
  const missed = PLATFORMS.flatMap((p) => p.parts.filter((x) => !findParts(`${x.brand} ${x.name}`, p).here.some((f) => f.part.id === x.id)).map((x) => `${p.id}: ${x.id} (${x.brand} ${x.name})`));
  assert.deepEqual(missed, []);
  // And by its name alone, which is what the box says.
  const byName = PLATFORMS.flatMap((p) => p.parts.filter((x) => !findParts(x.name, p).here.some((f) => f.part.id === x.id)).map((x) => `${p.id}: ${x.id} (${x.name})`));
  assert.deepEqual(byName, []);
  assert.ok(PLATFORMS.some((p) => p.parts.some((x) => x.name.includes('"'))), 'the catalog has names with inch marks');
});

test('search reads a length in inches the same however it is typed', () => {
  const run = (q: string) => foundIds(findParts(q, ar15).here);
  const sixteen = run('16" barrel');
  assert.ok(sixteen.length > 0);
  for (const q of ['16 inch barrel', '16in barrel', '16-inch barrel', '16 inches barrel', '16 in barrel', '16in. barrel', '16 " barrel', '16” barrel', '16″ barrel', '16 INCH Barrel', '16.0" barrel'])
    assert.deepEqual(run(q), sixteen, q);
  for (const id of sixteen) {
    const x = part(ar15, id);
    assert.ok(hasInches(searchText(ar15, x), '16'), `${id} carries a 16" length`);
    assert.ok(x.slot !== 'barrel' || x.attrs.length === 16, `${id} is not a barrel of another length`);
  }
  // Every 16" AR-15 barrel named that way is there, and no 10.3" or 18" barrel.
  const barrels = (len: number) => ar15.parts.filter((x) => x.slot === 'barrel' && x.attrs.length === len && hasInches(x.name, String(len))).map((x) => x.id);
  assert.ok(barrels(16).length >= 5 && barrels(10.3).length >= 1 && barrels(18).length >= 1);
  for (const id of barrels(16)) assert.ok(sixteen.includes(id), id);
  for (const id of [...barrels(10.3), ...barrels(18)]) assert.ok(!sixteen.includes(id), id);
  // The length on its own, with each of the three marks.
  assert.deepEqual(run('16 inch').sort(), run('16"').sort());
  assert.ok(run('16"').length > 0);
  for (const q of ['16”', '16″', '16 ”', '16 ″', ' 16” ']) assert.deepEqual(run(q), run('16"'), q);
  for (const id of barrels(16)) assert.ok(run('16"').includes(id), id);
  for (const id of run('16"')) assert.ok(hasInches(searchText(ar15, part(ar15, id)), '16'), id);
  // Decimals survive.
  for (const q of ['10.3 inch', '10.3"', '10.3in', '10.3-inch barrel']) {
    assert.ok(run(q).length > 0, q);
    for (const id of barrels(10.3)) assert.ok(run(q).includes(id), `${q}: ${id}`);
    for (const id of run(q)) assert.ok(hasInches(searchText(ar15, part(ar15, id)), '10.3'), `${q}: ${id}`);
  }
  // 15" handguards only.
  const rails = run('15 inch handguard');
  assert.ok(rails.length > 0);
  assert.deepEqual(rails, run('15" handguard'));
  for (const id of rails) {
    assert.equal(part(ar15, id).slot, 'handguard', id);
    assert.ok(hasInches(searchText(ar15, part(ar15, id)), '15'), id);
  }
});

test('search matches a whole length, and leaves fractions, plain "in" and other figures alone', (t) => {
  const rod = findPart(t, ar15, 'rod', '16" Rod');
  const tube = findPart(t, ar15, 'tube', '4.61" Tube');
  const nut = findPart(t, ar15, 'nut', '1-7/16" Nut');
  const pin = findPart(t, ar15, 'pin', 'Model 19 Pin');
  const spec = findPart(t, ar15, 'spec', 'Flat Bar', { specs: ['16" long', '1/2x28', '.308'] });
  const run = (q: string) => foundIds(findParts(q, ar15).here).filter((id) => id.startsWith('syn-find-'));
  assert.ok(!/in/i.test(searchText(ar15, rod)), 'the made-up rod has no "in" in its text');
  // A typed length is the whole figure: 6" is not 16", and the 16 in 1-7/16" is not a length.
  assert.deepEqual(run('zzqx 16"'), [rod.id, spec.id]);
  assert.deepEqual(run('zzqx 16 inches'), [rod.id, spec.id]);
  assert.deepEqual(run('zzqx 6"'), []);
  assert.deepEqual(run('zzqx 1"'), []);
  assert.deepEqual(run('zzqx 7/16'), [nut.id]);
  // The three marks read alike after a fraction too.
  for (const mark of ['"', '”', '″']) {
    assert.deepEqual(run(`zzqx 1-7/16${mark}`), [nut.id], mark);
    assert.deepEqual(run(`zzqx 7/16${mark}`), [nut.id], mark);
    assert.deepEqual(run(`zzqx 16${mark}`), [rod.id, spec.id], mark);
  }
  // A length typed to fewer decimal places finds the longer figure; a different whole number does not.
  assert.deepEqual(run('zzqx 4.61"'), [tube.id]);
  assert.deepEqual(run('zzqx 4.6 inch'), [tube.id]);
  assert.deepEqual(run('zzqx 4"'), []);
  assert.deepEqual(run('zzqx 61"'), []);
  // A plain number still finds the part, as before.
  assert.deepEqual(run('zzqx 16'), [rod.id, nut.id, spec.id]);
  // Name hits rank above spec hits.
  assert.deepEqual(run('zzqx 16" flat'), [spec.id]);
  assert.deepEqual(run('16" zzqx'), [rod.id, spec.id]);
  // "in" that is not a length is the plain word: it doesn't find a part just because its text has an inch mark.
  assert.deepEqual(run('zzqx in'), [pin.id]);
  assert.deepEqual(run('zzqx rod in'), []);
  assert.deepEqual(run('zzqx built in'), []);
  // "19 in" reads as a length first; nothing we list is a 19" Zzqx, so "in" is taken as the word.
  assert.deepEqual(run('zzqx 19 in'), [pin.id]);
  assert.deepEqual(run('zzqx 19"'), []);
  // Thread specs and calibers are untouched.
  assert.deepEqual(run('zzqx 1/2x28'), [spec.id]);
  assert.deepEqual(run('zzqx .308'), [spec.id]);
});

test('search ranks a length in the name above the same length in specs, and the exact figure above a longer one', (t) => {
  // Listed in the order that would be wrong: the spec-only part first, the longer figure first.
  const inSpecs = findPart(t, ar15, 'plate-spec', 'Flat Plate', { specs: ['16" long'] });
  const inName = findPart(t, ar15, 'plate-name', '16" Plate');
  const longer = findPart(t, ar15, 'strip-long', '9.25" Strip');
  const exact = findPart(t, ar15, 'strip-exact', '9.2" Strip');
  const run = (q: string) => foundIds(findParts(q, ar15).here).filter((id) => id.startsWith('syn-find-'));
  assert.deepEqual(run('zzqx plate'), [inSpecs.id, inName.id], 'catalog order when nothing ranks them');
  for (const q of ['zzqx 16" plate', 'zzqx plate 16 inch', '16in zzqx plate', 'zzqx 16″ plate']) assert.deepEqual(run(q), [inName.id, inSpecs.id], q);
  assert.deepEqual(run('zzqx strip'), [longer.id, exact.id], 'catalog order when nothing ranks them');
  for (const q of ['zzqx 9.2" strip', 'zzqx 9.2 inch strip', 'zzqx 9.20" strip']) assert.deepEqual(run(q), [exact.id, longer.id], q);
  assert.deepEqual(run('zzqx 9.25" strip'), [longer.id]);
  assert.deepEqual(run('zzqx 9" strip'), []);
});

test('search does not read a length where "in" starts or joins another word', (t) => {
  const rail = findPart(t, ar15, 'serts', 'Serts 9" Rail');
  const kit = findPart(t, ar15, 'inserts', 'Rod 9 Inserts');
  const tube = findPart(t, ar15, 'tube9', '16" Tube 9mm');
  const joined = findPart(t, ar15, 'joined', 'Model 16in9mm');
  const run = (q: string) => foundIds(findParts(q, ar15).here).filter((id) => id.startsWith('syn-find-'));
  // "9 insert" is the number 9 and the word insert, never 9" and "sert".
  for (const q of ['zzqx 9 insert', 'zzqx 9 inserts', 'zzqx 9-inserts', 'zzqx 9inserts']) assert.deepEqual(run(q), [kit.id], q);
  assert.deepEqual(run('zzqx 9" serts'), [rail.id]);
  assert.deepEqual(run('zzqx 9 in serts'), [rail.id]);
  // "16in9mm" is one word, never 16" and 9mm.
  assert.deepEqual(run('zzqx 16in9mm'), [joined.id]);
  assert.deepEqual(run('zzqx 16inch9mm'), []);
  assert.deepEqual(run('zzqx 16in 9mm'), [tube.id]);
  assert.deepEqual(run('zzqx 16" 9mm'), [tube.id]);
});

test('search reads "in" and "inch" inside a part\'s own name or number as written, not as a length', (t) => {
  const bar = findPart(t, ar15, 'bar', 'Flat Bar', { mpn: 'BAR-16IN-556' });
  const fde = findPart(t, ar15, 'fde', 'Model 19 in FDE');
  const long = findPart(t, ar15, 'long', 'Rod 12 Inch Long', { specs: ['7 inches tall', '3in. wide'] });
  const rod = findPart(t, ar15, 'rod16', '16" Rod');
  const run = (q: string) => foundIds(findParts(q, ar15).here).filter((id) => id.startsWith('syn-find-'));
  // The part number, as written and typed bare.
  for (const q of ['BAR16IN556', 'bar16in556', 'zzqx BAR-16IN-556', 'zzqx bar-16in-556', 'zzqx bar 16in 556', 'Zzqx Flat Bar BAR-16IN-556']) assert.deepEqual(run(q), [bar.id], q);
  // The name and specs, as written.
  for (const q of ['zzqx model 19 in fde', 'Zzqx Model 19 in FDE', 'zzqx 19 in fde', 'zzqx 19 in']) assert.deepEqual(run(q), [fde.id], q);
  for (const q of ['zzqx rod 12 inch long', 'Zzqx Rod 12 Inch Long', 'zzqx 12 inch', 'zzqx 7 inch', 'zzqx 7 inches tall', 'zzqx 3in. wide', 'zzqx 3in']) assert.deepEqual(run(q), [long.id], q);
  // None of them is a length: only the marked 16" rod is.
  assert.deepEqual(run('zzqx 16"'), [rod.id]);
  assert.deepEqual(run('zzqx 16 inch'), [rod.id]);
  assert.deepEqual(run('zzqx 16in'), [rod.id]);
  for (const q of ['zzqx 19"', 'zzqx 12"', 'zzqx 7"', 'zzqx 3"', 'zzqx 19 inch', 'zzqx 19 inches']) assert.deepEqual(run(q), [], q);
});

test('search reads only the start of very long input, and refuses a very long link', (t) => {
  const rod = findPart(t, ar15, 'cap-rod', '16" Rod');
  const far = findPart(t, ar15, 'cap-far', 'Farword Rod', {}, ['https://zzqx-store.test/products/far-rod']);
  const run = (q: string) => foundIds(findParts(q, ar15).here).filter((id) => id.startsWith('syn-find-'));
  assert.equal(QUERY_MAX, 200);
  assert.equal(LINK_MAX, 2000);
  // Words past the cap are not read: the same word narrows the search inside it and is ignored after it.
  assert.deepEqual(run('zzqx rod'), [rod.id, far.id]);
  assert.deepEqual(run(`zzqx rod${' '.repeat(50)}farword`), [far.id]);
  assert.deepEqual(run(`zzqx rod${' '.repeat(QUERY_MAX - 16)}farword`), [far.id]);
  assert.deepEqual(run(`zzqx rod${' '.repeat(QUERY_MAX)}farword`), [rod.id, far.id]);
  assert.deepEqual(run(`zzqx rod${' '.repeat(50000)}farword`), [rod.id, far.id]);
  assert.deepEqual(run(`zzqx rod${' '.repeat(50000)}`), [rod.id, far.id]);
  assert.deepEqual(run(`${' '.repeat(50000)}zzqx rod`), [rod.id, far.id]);
  // 50,000 digits or spaces give what their first 200 characters give, on every platform, and quickly.
  const started = performance.now();
  for (const long of ['1'.repeat(50000), `${'1'.repeat(50000)}"`, `16${' '.repeat(50000)}"`, `16${' '.repeat(50000)}in`, ' '.repeat(50000), `${'9'.repeat(50000)}.${'9'.repeat(50000)} inch`, `http://${'1'.repeat(50000)}`])
    for (const p of PLATFORMS) {
      const r = findParts(long, p);
      if (isLink(long)) assert.deepEqual(r, { here: [], elsewhere: [] });
      else assert.deepEqual(r, findParts(long.trim().slice(0, QUERY_MAX), p), long.slice(0, 20));
    }
  assert.deepEqual(findParts('1'.repeat(50000), ar15), { here: [], elsewhere: [] });
  // A generous bound: the uncapped search took over a second for one of these.
  assert.ok(performance.now() - started < 2000, `long input took ${Math.round(performance.now() - started)} ms`);
  // A figure longer than 4 digits or 3 decimal places is not a length; 4 and 3 still are.
  const big = findPart(t, ar15, 'cap-big', '1234.125" Beam');
  assert.deepEqual(run('zzqx 1234.125"'), [big.id]);
  assert.deepEqual(run('zzqx 1234.125 inch'), [big.id]);
  assert.deepEqual(run('zzqx 12345"'), []);
  assert.deepEqual(run('zzqx 234.125"'), []);
  // A link is read whole up to the cap, and not at all past it.
  const link = 'https://zzqx-store.test/products/far-rod';
  const pad = (n: number) => `${link}?zz=${'1'.repeat(n - link.length - 4)}`;
  assert.equal(pad(LINK_MAX).length, LINK_MAX);
  assert.deepEqual(run(pad(LINK_MAX)), [far.id]);
  assert.deepEqual(findParts(pad(LINK_MAX + 1), ar15), { here: [], elsewhere: [] });
  assert.deepEqual(findParts(pad(50000), ar15), { here: [], elsewhere: [] });
  assert.equal(isLink(pad(50000)), true);
});

test('search still finds drop-in parts, thread specs, calibers and part numbers on the real catalog', () => {
  const lower = (p: Platform, f: { part: Part }) => searchText(p, f.part).toLowerCase();
  const dropIn = findParts('drop-in', ar15).here;
  assert.ok(dropIn.length > 0);
  assert.deepEqual(foundIds(findParts('drop in', ar15).here), foundIds(dropIn));
  assert.deepEqual(foundIds(findParts('Drop-In', ar15).here), foundIds(dropIn));
  for (const f of dropIn) assert.ok(/drop.in/.test(lower(ar15, f)), f.part.id);
  // A bare "in" finds only parts with "in" written in their own text, never one that merely has an inch mark.
  for (const q of ['in', 'built in', 'barrel in']) {
    for (const f of findParts(q, ar15).here) assert.ok(lower(ar15, f).includes('in'), `${q}: ${f.part.id}`);
    const marked = ar15.parts.filter((x) => x.name.includes('"') && !searchText(ar15, x).toLowerCase().includes('in'));
    for (const x of marked) assert.ok(!findParts(q, ar15).here.some((f) => f.part.id === x.id), `${q}: ${x.id}`);
  }
  for (const [q, p] of [['1/2x28', ar15], ['5/8x24', ar15], ['5.56', ar15], ['.308', ar10], ['9mm', ar9], ['m13.5x1', glock], ['.578x28', platform('glock20')]] as const) {
    const hits = findParts(q, p).here;
    assert.ok(hits.length > 0, q);
    for (const f of hits) assert.ok(lower(p, f).includes(q), `${q}: ${f.part.id}`);
  }
  // Part numbers, as written and without their dashes and spaces.
  const numbered = PLATFORMS.flatMap((p) => p.parts.filter((x) => x.mpn).map((x) => ({ p, x })));
  assert.ok(numbered.length > 0);
  for (const { p, x } of numbered) {
    assert.ok(findParts(x.mpn!, p).here.some((f) => f.part.id === x.id), `${x.id} by part number`);
    assert.ok(findParts(x.mpn!.replace(/[^a-z0-9]/gi, ''), p).here.some((f) => f.part.id === x.id), `${x.id} by bare part number`);
  }
});

/* ------------------------------------------------------------------ Parts I Own: quoted text, plurals, platform names and short names */

const hereIds = (q: string, p: Platform = ar15) => foundIds(findParts(q, p).here);
const typedWords = (q: string) => q.toLowerCase().split(/[^a-z0-9.]+/).filter(Boolean);
const squeezed = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** True when the part's own text has the typed word, the way the search has always read it: anywhere in the text, or with the dashes and spaces left out. */
const ownText = (p: Platform, x: Part, w: string) => searchText(p, x).toLowerCase().includes(w) || (squeezed(w).length >= 3 && squeezed(searchText(p, x)).includes(squeezed(w)));
/**
 * The names a part can also be found under, as written in the catalog: its platform's name, or on a platform with
 * models the names and short names of the models that list it. The tests' own copy, like searchText above.
 */
const whereNames = (p: Platform, x: Part) => (p.models ? p.models.filter((m) => !m.parts || m.parts(x)).flatMap((m) => [m.name, m.short]) : [p.name]);
/** A bare number or a single letter: in a name it counts only beside another word of that name (the 15 of AR-15 beside "ar"). */
const loneWord = (w: string) => w.length === 1 || /^[\d.]+$/.test(w);
/**
 * True when the typed word at `i` is a whole word of one of those names, or a whole name with its dashes and spaces
 * left out (ar15, glock19). A bare number or single letter counts only next to another word of the same name.
 */
const inWhere = (p: Platform, x: Part, typed: string[], i: number) => whereNames(p, x).some((n) => {
  const w = typed[i];
  if (!loneWord(w) && squeezed(w).length >= 3 && squeezed(n) === squeezed(w)) return true;
  if (!typedWords(n).includes(w)) return false;
  return !loneWord(w) || [typed[i - 1], typed[i + 1]].some((near) => near !== undefined && !loneWord(near) && typedWords(n).includes(near));
});
/** True when the word stands on its own in the part's text: "trigger" in "Trigger group", not in "Triggers". */
const wholeWord = (p: Platform, x: Part, w: string) => typedWords(searchText(p, x)).includes(w);
/**
 * What a query of plain words (no length in inches, no quotes) found before quoted text, plurals, platform names and
 * short names were read, best first: every word in the part's own text, brand and name hits ranked first, catalog
 * order otherwise. The tests' own copy of that rule.
 */
function asBefore(q: string, p: Platform): string[] {
  const typed = typedWords(q);
  return p.parts
    .map((x) => {
      const named = `${x.brand} ${x.name}`.toLowerCase();
      const text = searchText(p, x).toLowerCase();
      return { id: x.id, s: typed.every((w) => ownText(p, x, w)) ? typed.reduce((n, w) => n + (text.includes(w) && named.includes(w) ? 2 : 1), 0) : 0 };
    })
    .filter((r) => r.s > 0).sort((a, b) => b.s - a.s).map((r) => r.id);
}
/** Ordinary searches that worked before, none with a length in inches or quotes. */
const ORDINARY = ['glock gen3 slide', 'holosun 507', 'magpul moe', 'magpul', 'barrel', 'trigger', 'holosun', 'streamlight tlr', 'trijicon rmr', 'bcg', 'stock', 'glock', '5.56', '9mm',
  'aero precision upper', 'sig', 'p320', 'rmr cut', 'threaded barrel', 'geissele', 'drop-in', 'optic', 'sight', 'sights', 'triggers', 'optics', 'mags', 'dot', 'red dot', 'brace', '19', 'ar-15',
  'glock 19', 'bravo company', 'bravo company stock', 'lone wolf barrel', 'in', '1/2x28', 'm13.5x1', 'surefire', 'vedder holster', 'case', 'magazine', 'slide', 'frame', 'gen5', 'gen 5', 'mos',
  'x300', 'tlr-7', 'tlr7', 'p365', 'hellcat', 'm&p', 'compact', '17', 'g19', 'ar15', 'stocks', 'grips', 'glock 19 barrel', 'g19 barrel', 'p320 barrel', 'hellcat trigger', 'psa', 'glocks'];

test('search still finds everything an ordinary search found before, first and in the same order', () => {
  let checked = 0;
  const memo = new Map<string, string[]>();
  const was = (q: string, p: Platform) => memo.get(`${p.id} ${q}`) ?? memo.set(`${p.id} ${q}`, asBefore(q, p)).get(`${p.id} ${q}`)!;
  for (const q of ORDINARY)
    for (const p of PLATFORMS) {
      const before = was(q, p);
      const now = findParts(q, p);
      assert.deepEqual(foundIds(now.here).slice(0, before.length), before, `${q} on ${p.id}`);
      checked += before.length;
      // A part of another platform that was offered before still is, unless the same product is now in this platform's own results.
      const shown = new Set(now.here.map((f) => `${f.part.brand} ${f.part.name}`));
      const offered = new Set(now.elsewhere.map((f) => `${f.platform.id}:${f.part.id}`));
      const names = new Set(before.map((id) => { const x = part(p, id); return `${x.brand} ${x.name}`; }));
      for (const other of PLATFORMS.filter((o) => o.id !== p.id))
        for (const id of was(q, other)) {
          const x = part(other, id);
          if (names.has(`${x.brand} ${x.name}`)) continue;
          assert.ok(offered.has(`${other.id}:${id}`) || shown.has(`${x.brand} ${x.name}`), `${q} on ${p.id}: ${other.id}:${id}`);
        }
    }
  assert.ok(checked > 2000, `${checked} results compared`);
  // The important cases as main found them on 2026-12-08 (f8be5bc), written out: each part is still found, in this order.
  const p320 = platform('p320');
  const pinned: [string, Platform, string[]][] = [
    ['holosun 507', glock, ['g-opt-507c', 'g-opt-507k', 'g-plate-k']],
    ['magpul moe', ar15, ['ar-stock-moesl', 'ar-stock-moerifle', 'ar-grip-moe', 'ar-grip-k2', 'ar-grip-moeplus', 'ar-hg-moe', 'ar-hg-moecarb', 'ar-hg-moerifle']],
    ['glock gen3 slide', glock, ['g17-slide-g3', 'g19-slide-g3', 'g26-slide-g3', 'g34-slide-g3', 'g-spk-oem34', 'g17-rsa-g3', 'g19-rsa-g3']],
    ['16" barrel', ar15, ['ar-bbl-aero16', 'ar-bbl-psa16', 'ar-bbl-ba16', 'ar-bbl-faxon', 'ar-bbl-bcm', 'ar-bbl-300']],
    ['16 inch barrel', ar15, ['ar-bbl-aero16', 'ar-bbl-psa16', 'ar-bbl-ba16', 'ar-bbl-faxon', 'ar-bbl-bcm', 'ar-bbl-300']],
    ['geissele', ar15, ['ar-trig-geissele', 'ar-hg-geissele', 'ar-ch-geissele']],
    ['trijicon rmr', glock, ['g-opt-rmr', 'g-opt-sro']],
    ['streamlight tlr', p320, ['p-light-tlr7a', 'p-light-tlr7sub-p']],
    ['trigger', ar15, ['ar-trig-psa', 'ar-trig-alg', 'ar-trig-cmc', 'ar-lower-aero', 'ar-trig-rise', 'ar-trig-geissele', 'ar-trig-larue']],
    ['triggers', ar15, ['ar-trig-cmc']],
    ['bravo company', ar15, ['ar-stock-bcm', 'ar-grip-bcm', 'ar-upper-bcm', 'ar-bbl-bcm', 'ar-hg-bcm', 'ar-hg-bcm10', 'ar-bcg-bcm', 'ar-ch-bcm', 'r-fg-bcmvg', 'r-fg-kag']],
    ['red dot', ar15, ['ar-opt-romeo5x', 'ar-opt-holosun', 'ar-opt-aimpoint']],
    ['p320 barrel', p320, ['p-bbl-c9', 'p-bbl-tpc', 'p-bbl-f9', 'p-bbl-s9', 'p-bbl-f45', 'p-bbl-faxonc']],
    ['g19 barrel', glock, ['g19-bbl-oem34', 'g19-bbl-lw', 'g19-bbl-lwm', 'g19-bbl-faxon', 'g19-bbl-faxont', 'g19-bbl-ba', 'g19-bbl-oem5']],
    ['glock 19 barrel', glock, ['g19-bbl-oem34', 'g19-bbl-oem5']],
    ['optics', platform('mp2'), ['mp-fs', 'mp-c4', 'mp-fst', 'mp-slide-fs', 'mp-slide-c']],
    ['brace', ar9, ['a9-brace-sba3', 'a9-brace-sba4', 'a9-stock-psa', 'a9-stock-moesl', 'a9-stock-b5', 'a9-stock-ctr']],
  ];
  for (const [q, p, ids] of pinned) assert.deepEqual(hereIds(q, p).filter((id) => ids.includes(id)), ids, `${q} on ${p.id}`);
});

test('search reads a fully quoted query without its quotes, and still reads a real inch mark', (t) => {
  const p320 = platform('p320');
  const plain: [string, Platform][] = [['glock 19', glock], ['holosun 507', glock], ['glock 17', glock], ['magpul stock', ar15], ['aero precision upper', ar15], ['p320 9', p320], ['16 inch barrel', ar15]];
  for (const [q, p] of plain) {
    const want = findParts(q, p);
    assert.ok(want.here.length > 0, q);
    for (const [open, close] of [['"', '"'], ['“', '”'], ["'", "'"], ['‘', '’']])
      for (const typed of [`${open}${q}${close}`, `  ${open}${q}${close} `, `${open} ${q} ${close}`]) {
        const got = findParts(typed, p);
        assert.deepEqual(foundIds(got.here), foundIds(want.here), typed);
        assert.deepEqual(foundIds(got.elsewhere), foundIds(want.elsewhere), typed);
      }
  }
  // A real inch mark still reads as a length, quoted or not.
  const sixteen = hereIds('16 inch barrel');
  assert.ok(sixteen.length > 0);
  for (const q of ['16" barrel', '"16" barrel"', '“16" barrel”', '"16” barrel"', "'16\" barrel'", 'barrel 16"', '"barrel 16""']) assert.deepEqual(hereIds(q).slice().sort(), sixteen.slice().sort(), q);
  const rod = findPart(t, ar15, 'quote-rod', '16" Rod');
  const nut = findPart(t, ar15, 'quote-nut', '1-7/16" Nut');
  const run = (q: string) => hereIds(q).filter((id) => id.startsWith('syn-find-'));
  assert.deepEqual(run('zzqx 16'), [rod.id, nut.id]);
  assert.deepEqual(run('zzqx 16"'), [rod.id]);
  // The closing quote of a quoted query is not an inch mark; an inch mark inside the quotes is.
  for (const q of ['"zzqx 16"', '“zzqx 16”', "'zzqx 16'", '‘zzqx 16’']) assert.deepEqual(run(q), [rod.id, nut.id], q);
  for (const q of ['"zzqx 16""', '“zzqx 16"”', "'zzqx 16\"'", '"16" zzqx"']) assert.deepEqual(run(q), [rod.id], q);
  // One quote on its own is left as typed.
  assert.deepEqual(run('"zzqx 16'), [rod.id, nut.id]);
  assert.deepEqual(run('zzqx rod"'), [rod.id]);
  // A quoted query that finds nothing without its quotes is read as typed, as before.
  assert.deepEqual(run('zzqx 16.0'), []);
  assert.deepEqual(run('"zzqx 16.0"'), [rod.id]);
  for (const q of ['""', '"', "''", '“”', '" "']) assert.deepEqual(findParts(q, ar15), { here: [], elsewhere: [] }, q);
});

test('search retries a plural word in the singular, after the parts that have the word as typed', (t) => {
  const p320 = platform('p320');
  const cases: [string, string, Platform][] = [['triggers', 'trigger', ar15], ['triggers', 'trigger', glock], ['barrels', 'barrel', ar15], ['barrels', 'barrel', glock], ['barrels', 'barrel', p320],
    ['optics', 'optic', glock], ['optics', 'optic', platform('mp2')], ['sights', 'sight', glock], ['holsters', 'holster', glock], ['lights', 'light', ar15], ['stocks', 'stock', ar15], ['slides', 'slide', glock],
    ['cases', 'case', ar15], ['magazines', 'magazine', glock]];
  for (const [many, one, p] of cases) {
    const hits = hereIds(many, p);
    const typed = asBefore(many, p);
    assert.deepEqual(hits.slice(0, typed.length), typed, `${many} on ${p.id}: the parts with the word as typed come first`);
    const retried = p.parts.filter((x) => !typed.includes(x.id) && wholeWord(p, x, one)).map((x) => x.id);
    assert.ok(retried.length > 0, `${many} on ${p.id}`);
    assert.deepEqual(hits.slice(typed.length).sort(), retried.sort(), `${many} on ${p.id}`);
    // Never fewer than the parts in the slot that carries the word.
    for (const x of p.parts) if (typedWords(p.slots.find((s) => s.id === x.slot)?.name ?? '').includes(one)) assert.ok(hits.includes(x.id), `${many} on ${p.id}: ${x.id}`);
  }
  assert.deepEqual(hereIds('Magpul Stocks').slice().sort(), hereIds('magpul stock').slice().sort());
  assert.ok(hereIds('magpul stock').length >= 3);
  assert.ok(hereIds('holosun optics', glock).length >= 3);
  for (const id of hereIds('holosun optics', glock)) assert.ok(ownText(glock, part(glock, id), 'holosun'), id);

  const gizmo = findPart(t, ar15, 'gizmo', 'Flat Gizmo');
  const kit = findPart(t, ar15, 'gizmos', 'Gizmos Kit');
  const tron = findPart(t, ar15, 'gizmotron', 'Gizmotron Rail');
  const gauge = findPart(t, ar15, 'gauge', 'Length Gauge');
  const box = findPart(t, ar15, 'box', 'Ammo Box');
  const cell = findPart(t, ar15, 'cell', 'Battery Cap');
  const brake = findPart(t, ar15, 'brake', 'Plain Brake');
  const glas = findPart(t, ar15, 'glas', 'Glas Tube');
  const bu = findPart(t, ar15, 'bu', 'Bu Tube');
  const m4 = findPart(t, ar15, 'm4', 'M4 Plate');
  const run = (q: string) => hereIds(q).filter((id) => id.startsWith('syn-find-'));
  // As typed first, whatever the catalog order; the singular only as a whole word.
  assert.deepEqual(run('zzqx gizmo'), [gizmo.id, kit.id, tron.id]);
  assert.deepEqual(run('zzqx gizmos'), [kit.id, gizmo.id]);
  assert.deepEqual(run('Zzqx GIZMOS'), [kit.id, gizmo.id]);
  assert.deepEqual(run('zzqx gizmos kit'), [kit.id]);
  assert.deepEqual(run('zzqx flat gizmos'), [gizmo.id]);
  assert.deepEqual(run('zzqx boxes'), [box.id]);
  assert.deepEqual(run('zzqx batteries'), [cell.id]);
  assert.deepEqual(run('zzqx brakes'), [brake.id]);
  assert.deepEqual(run('zzqx gauges'), [gauge.id]);
  // "lens" is not read as "len", which would find every "length".
  assert.deepEqual(run('zzqx len'), [gauge.id]);
  assert.deepEqual(run('zzqx lens'), []);
  // Words that are not plurals are left alone: a double s, a short word, a word with a figure in it.
  assert.deepEqual(run('zzqx glas'), [glas.id]);
  assert.deepEqual(run('zzqx glass'), []);
  assert.deepEqual(run('zzqx bu'), [bu.id]);
  assert.deepEqual(run('zzqx bus'), []);
  assert.deepEqual(run('zzqx m4'), [m4.id]);
  assert.deepEqual(run('zzqx m4s'), []);
});

test('search reads the platform and model names, after the parts that have the words themselves', (t) => {
  const p320 = platform('p320');
  const mp2 = platform('mp2');
  const found = (p: Platform, x: Part, q: string) => typedWords(q).every((w, i, typed) => ownText(p, x, w) || inWhere(p, x, typed, i));
  const cases: [string, Platform][] = [['glock 19 barrel', glock], ['glock 17 barrel', glock], ['g19 barrel', glock], ['glock19 barrel', glock], ['glock 26 slide', glock], ['g34 slide', glock],
    ['glock 19x barrel', glock], ['ar-15 trigger', ar15], ['ar15 trigger', ar15], ['ar 15 trigger', ar15], ['AR-15 Trigger', ar15], ['ar-10 barrel', ar10], ['ar-9 barrel', ar9], ['ar9 barrel', ar9],
    ['p320 barrel', p320], ['sig p320 barrel', p320], ['hellcat trigger', hellcat], ['springfield hellcat trigger', hellcat], ['m&p 2.0 barrel', mp2], ['glock 43x barrel', platform('glock43x')],
    ['glock 20 barrel', platform('glock20')], ['sig p365 slide', platform('p365')]];
  for (const [q, p] of cases) {
    const hits = hereIds(q, p);
    const typed = asBefore(q, p);
    assert.deepEqual(hits.slice(0, typed.length), typed, `${q} on ${p.id}: the parts with the words themselves come first`);
    const want = p.parts.filter((x) => found(p, x, q)).map((x) => x.id);
    assert.ok(want.length > 0, `${q} on ${p.id}`);
    assert.deepEqual(hits.slice().sort(), want.sort(), `${q} on ${p.id}`);
  }
  // "glock 19 barrel" is the barrels the Glock 19 lists, not every barrel in the builder it shares.
  const g19 = glock.models!.find((m) => m.id === 'glock19')!;
  const barrels = glock.parts.filter((x) => x.slot === 'barrel');
  const listed = barrels.filter((x) => g19.parts!(x));
  assert.ok(listed.length >= 5 && listed.length < barrels.length);
  for (const x of listed) assert.ok(hereIds('glock 19 barrel', glock).includes(x.id), x.id);
  assert.ok(barrels.some((x) => !hereIds('glock 19 barrel', glock).includes(x.id)), 'a barrel only another model lists is left out');
  assert.ok(hereIds('glock 19 barrel', glock).length > asBefore('glock 19 barrel', glock).length);
  assert.deepEqual(asBefore('ar-15 trigger', ar15), []);
  // Every AR-15 trigger, and nothing a plain "trigger" search would not find.
  assert.deepEqual(hereIds('ar-15 trigger').slice().sort(), hereIds('trigger').slice().sort());
  assert.ok(hereIds('trigger').length >= 5);
  // From another builder the parts are offered there, as before.
  const away = findParts('ar-15 trigger', glock);
  assert.deepEqual(foundIds(away.here), []);
  for (const id of hereIds('trigger')) assert.ok(away.elsewhere.some((f) => f.platform.id === 'ar15' && f.part.id === id), id);

  const plain = findPart(t, ar15, 'widget', 'Flat Widget');
  const named = findPart(t, ar15, 'widget-named', 'AR-15 Widget');
  const run = (q: string) => hereIds(q).filter((id) => id.startsWith('syn-find-'));
  assert.deepEqual(run('zzqx widget'), [plain.id, named.id]);
  // The part that says AR-15 itself comes first; the platform's name finds the other.
  for (const q of ['ar-15 zzqx widget', 'zzqx ar15 widget', 'ar 15 zzqx widget', 'zzqx widget AR-15']) assert.deepEqual(run(q), [named.id, plain.id], q);
  // Whole words of the name only: "1" is not "15", and another platform's name finds nothing here.
  assert.deepEqual(run('ar-1 zzqx widget'), [named.id]);
  assert.deepEqual(run('ar-10 zzqx widget'), []);
  assert.deepEqual(run('glock zzqx widget'), []);
  // The family, maker and blurb are not read.
  assert.deepEqual(run('rifle zzqx widget'), []);
  assert.deepEqual(run('platform zzqx widget'), []);
  const fromAr10 = findParts('ar-15 zzqx widget', ar10);
  assert.deepEqual(foundIds(fromAr10.here), []);
  assert.deepEqual(foundIds(fromAr10.elsewhere).filter((id) => id.startsWith('syn-find-')), [named.id, plain.id]);
  // A platform's name never stands in for a length.
  assert.deepEqual(run('zzqx widget 15"'), []);
});

test('search knows "red dot" and "dot" as optics and "bcm" as Bravo Company, and adds no other short names', () => {
  const p320 = platform('p320');
  for (const p of PLATFORMS) {
    const optics = p.parts.filter((x) => x.slot === 'optic');
    assert.ok(optics.length > 0, p.id);
    for (const q of ['red dot', 'dot', 'Red Dot', 'red-dot', 'red dots', 'dots']) {
      const hits = hereIds(q, p);
      const typed = asBefore(q, p);
      assert.deepEqual(hits.slice(0, typed.length), typed, `${q} on ${p.id}: the parts that say it come first`);
      const want = p.parts.filter((x) => x.slot === 'optic' || typedWords(q).every((w) => ownText(p, x, w) || (w === 'dots' && wholeWord(p, x, 'dot'))));
      assert.deepEqual(hits.slice().sort(), want.map((x) => x.id).sort(), `${q} on ${p.id}`);
    }
    // "red" alone is only the word.
    for (const id of hereIds('red', p)) assert.ok(ownText(p, part(p, id), 'red'), `red on ${p.id}: ${id}`);
    // The parts whose own text says "bcm" first (none today), then the Bravo Company parts in catalog order.
    const says = asBefore('bcm', p);
    const bravo = p.parts.filter((x) => x.brand === 'Bravo Company' && !says.includes(x.id)).map((x) => x.id);
    for (const q of ['bcm', 'BCM', ' bcm ']) assert.deepEqual(hereIds(q, p), [...says, ...bravo], `${q} on ${p.id}`);
  }
  assert.ok(hereIds('bcm').length >= 8);
  assert.deepEqual(hereIds('bcm stock'), ['ar-stock-bcm']);
  assert.deepEqual(hereIds('bcm stock'), hereIds('bravo company stock'));
  assert.deepEqual(hereIds('bcm 16" barrel'), hereIds('bravo company 16" barrel'));
  assert.equal(hereIds('bcm 16" barrel').length, 1);
  // With other words: Holosun optics on the Glock, every one of them, and the optics the P320 lists by its name.
  const holosun = glock.parts.filter((x) => x.slot === 'optic' && x.brand === 'Holosun').map((x) => x.id);
  assert.ok(holosun.length >= 2);
  for (const q of ['holosun red dot', 'red dot holosun', 'holosun dot']) {
    for (const id of holosun) assert.ok(hereIds(q, glock).includes(id), `${q}: ${id}`);
    for (const id of hereIds(q, glock)) assert.ok(ownText(glock, part(glock, id), 'holosun'), `${q}: ${id}`);
  }
  for (const x of p320.parts.filter((y) => y.slot === 'optic')) assert.ok(hereIds('p320 red dot', p320).includes(x.id), x.id);
  // No short name for "brace" (the owner's decision): the word finds only parts whose own text or slot name has it (the AR-9 slot is "Stock or brace"), as before.
  for (const p of PLATFORMS) {
    assert.deepEqual(hereIds('brace', p), asBefore('brace', p), p.id);
    for (const q of ['braces', 'pistol brace', 'arm brace', 'stabilizing brace'])
      for (const id of hereIds(q, p)) assert.ok(hereIds('brace', p).includes(id), `${q} on ${p.id}: ${id}`);
  }
  assert.deepEqual(hereIds('brace'), []);
  assert.deepEqual(hereIds('braces'), []);
  assert.ok(hereIds('brace', ar9).length > 0);
  // Nothing else is a short name: these find what their own letters find.
  for (const q of ['psa', 'lw', 'ba', 'sw', 'kac', 'mag', 'can', 'scope', 'rds', 'suppressor', 'silencer', 'sear', '80%'])
    for (const p of PLATFORMS) assert.deepEqual(hereIds(q, p), asBefore(q, p), `${q} on ${p.id}`);
});

test('search reads a name\'s number or letter only beside the name, keeps a quoted query\'s first finds first, and never widens "brace"', (t) => {
  const mp2 = platform('mp2');
  const sorted = (ids: string[]) => ids.slice().sort();
  // A bare number or letter that is only in a platform or model name finds nothing by itself: these find what they always found.
  for (const q of ['15 handguard', '10 barrel', '15', '9', '10', '19', '17', '26', 's', 'w', 'm', 'p', '2.0', '48', '21', '320', '19 barrel', '15 trigger', 'barrel 9', 'slide 17 gen5'])
    for (const p of PLATFORMS) assert.deepEqual(hereIds(q, p), asBefore(q, p), `${q} on ${p.id}`);
  assert.deepEqual(hereIds('15 handguard'), ['ar-hg-mi', 'ar-hg-aero15']);
  assert.deepEqual(hereIds('10 barrel', ar10), ['a10-bbl-ba20']);
  // Beside its name word the number counts, on either side.
  assert.ok(hereIds('handguard').length > 2);
  for (const q of ['ar 15 handguard', 'ar-15 handguard', 'ar15 handguard', 'handguard ar 15', '15 ar handguard']) assert.deepEqual(sorted(hereIds(q)), sorted(hereIds('handguard')), q);
  assert.deepEqual(sorted(hereIds('glock 19 barrel', glock)), sorted(hereIds('g19 barrel', glock)));
  const plain = findPart(t, ar15, 'beside', 'Flat Widget');
  const run = (q: string) => hereIds(q).filter((id) => id.startsWith('syn-find-'));
  for (const q of ['15 zzqx widget', 'zzqx 15 widget', 'zzqx widget 15', 'ar zzqx 15 widget', '15 zzqx ar widget']) assert.deepEqual(run(q), [], q);
  for (const q of ['zzqx widget ar 15', '15 ar zzqx widget', 'zzqx ar-15 widget']) assert.deepEqual(run(q), [plain.id], q);
  // A three-letter word is never read as a plural, so "ars" is not "ar".
  assert.deepEqual(run('ars 15 zzqx widget'), []);
  // A name run together is the whole name, never a start of it or more than it.
  assert.deepEqual(run('ar15 zzqx widget'), [plain.id]);
  for (const q of ['ar1 zzqx widget', 'ar150 zzqx widget', 'xar15 zzqx widget', 'ar155 zzqx widget']) assert.deepEqual(run(q), [], q);
  for (const q of ['glock1 barrel', 'g1 barrel', 'gloc barrel', 'glock190 barrel', 'glo barrel']) assert.deepEqual(hereIds(q, glock), asBefore(q, glock), q);
  // A plural of the name is the name.
  for (const [q, p] of [['glocks', glock], ['hellcats', hellcat], ['Glocks', platform('glock43x')]] as const) {
    assert.deepEqual(hereIds(q, p).slice(0, asBefore(q, p).length), asBefore(q, p), `${q} on ${p.id}`);
    assert.deepEqual(sorted(hereIds(q, p)), sorted(p.parts.map((x) => x.id)), `${q} on ${p.id}`);
  }
  assert.deepEqual(hereIds('hellcats', hellcat).slice(0, 3), ['hc-sight-nf', 'hc-sight-trooper', 'hc-sight-ag'], 'what main found comes first');
  assert.deepEqual(sorted(hereIds('glocks barrel', glock)), sorted(hereIds('glock barrel', glock)));
  assert.ok(hereIds('glocks barrel', glock).length >= glock.parts.filter((x) => x.slot === 'barrel').length);
  assert.deepEqual(sorted(hereIds('hellcats barrel', hellcat)), sorted(hereIds('hellcat barrel', hellcat)));

  // A fully quoted query that ends in a number: what it found before (the number as a length) stays first, in the same order.
  const fifteen = hereIds('"15"');
  assert.deepEqual(fifteen.slice(0, 2), ['ar-hg-mi', 'ar-hg-aero15']);
  assert.deepEqual(hereIds('15"'), ['ar-hg-mi', 'ar-hg-aero15']);
  assert.ok(fifteen.length > 2);
  assert.deepEqual(sorted(fifteen), sorted(hereIds('15')));
  assert.deepEqual(fifteen.slice(2), hereIds('15').filter((id) => !fifteen.slice(0, 2).includes(id)), 'then what the number finds, in its own order');
  const four = hereIds('"barrel 4"', mp2);
  assert.deepEqual(four.slice(0, 3), ['mp-bbl-faxc', 'mp-bbl-apexc', 'mp-c4']);
  assert.deepEqual(sorted(four), sorted([...new Set([...hereIds('barrel 4"', mp2), ...hereIds('barrel 4', mp2)])]));
  for (const q of ['“15”', ' "15" ', '" 15 "']) assert.deepEqual(hereIds(q), fifteen, q);
  assert.deepEqual(hereIds('"glock 19"', glock), hereIds('glock 19', glock));
  assert.ok(hereIds('"glock 19"', glock).length >= 20);
  // Made-up parts listed in the order that would be wrong: the fraction first.
  const nut = findPart(t, ar15, 'order-nut', '1-7/16" Nut');
  const rod = findPart(t, ar15, 'order-rod', '16" Rod');
  assert.deepEqual(run('zzqx 16'), [nut.id, rod.id]);
  assert.deepEqual(run('zzqx 16"'), [rod.id]);
  for (const q of ['"zzqx 16"', '“zzqx 16”']) assert.deepEqual(run(q), [rod.id, nut.id], q);
  // Another platform's parts are offered once, and not when the same product is listed here.
  for (const [q, p] of [['"15"', ar15], ['"barrel 4"', mp2], ['"glock 19"', ar15], ['"16"', glock]] as const) {
    const r = findParts(q, p);
    const keys = r.elsewhere.map((f) => `${f.platform.id}:${f.part.id}`);
    assert.equal(new Set(keys).size, keys.length, q);
    assert.equal(new Set(foundIds(r.here)).size, r.here.length, q);
    const shown = new Set(r.here.map((f) => `${f.part.brand} ${f.part.name}`));
    for (const f of r.elsewhere) assert.ok(!shown.has(`${f.part.brand} ${f.part.name}`), `${q}: ${f.part.id}`);
    assert.ok(r.elsewhere.every((f) => f.platform.id !== p.id), q);
  }

  // "brace" and "braces" get no wider read at all (the owner's decision): exactly what they found before.
  for (const q of ['brace', 'braces', 'Braces', 'ar-9 brace', 'ar 9 brace', 'ar9 braces', 'ar-15 brace', 'pistol brace', 'pistol braces', 'glock braces', 'bcm brace', 'red dot brace', 'stocks brace', 'sb tactical braces', '"brace"', '"ar-9 braces"', "'braces'"])
    for (const p of PLATFORMS) {
      const r = findParts(q, p);
      assert.deepEqual(foundIds(r.here), asBefore(q, p), `${q} on ${p.id}`);
      const before = new Set(asBefore(q, p).map((id) => { const x = part(p, id); return `${x.brand} ${x.name}`; }));
      const offered = PLATFORMS.filter((o) => o.id !== p.id).flatMap((o) => asBefore(q, o).filter((id) => { const x = part(o, id); return !before.has(`${x.brand} ${x.name}`); }).map((id) => `${o.id}:${id}`));
      assert.deepEqual(r.elsewhere.map((f) => `${f.platform.id}:${f.part.id}`), offered, `${q} on ${p.id}, other platforms`);
    }
  assert.deepEqual(hereIds('braces', ar9), ['a9-brace-sba3', 'a9-brace-sba4']);
  assert.deepEqual(findParts('ar-9 brace', ar9), { here: [], elsewhere: [] });
  assert.deepEqual(findParts('"brace 4"', ar9), findParts('brace 4"', ar9));
  // The same words without it are still widened.
  assert.ok(hereIds('ar-9 stocks', ar9).length > 0);
  assert.deepEqual(asBefore('ar-9 stocks', ar9), []);

  // A part whose own text says "bcm" comes first; the Bravo Company parts follow.
  const own = findPart(t, ar15, 'bcm-own', 'Abcm Rail');
  const bravo = ar15.parts.filter((x) => x.brand === 'Bravo Company').map((x) => x.id);
  assert.deepEqual(hereIds('bcm'), [own.id, ...bravo]);
  assert.deepEqual(hereIds('zzqx bcm'), [own.id]);
});

test('search never widens "brace" with punctuation against it, and two lone name words do not vouch for each other', () => {
  /** What main offered from other platforms: their finds, less a product already listed on this one. */
  const offeredBefore = (q: string, p: Platform) => {
    const here = new Set(asBefore(q, p).map((id) => { const x = part(p, id); return `${x.brand} ${x.name}`; }));
    return PLATFORMS.filter((o) => o.id !== p.id).flatMap((o) => asBefore(q, o).filter((id) => { const x = part(o, id); return !here.has(`${x.brand} ${x.name}`); }).map((id) => `${o.id}:${id}`));
  };
  const same = (q: string) => {
    for (const p of PLATFORMS) {
      const r = findParts(q, p);
      assert.deepEqual(foundIds(r.here), asBefore(q, p), `${q} on ${p.id}`);
      assert.deepEqual(r.elsewhere.map((f) => `${f.platform.id}:${f.part.id}`), offeredBefore(q, p), `${q} on ${p.id}, other platforms`);
    }
  };
  // A dot, comma or bracket touching the word changes nothing: still exactly what main found.
  for (const q of ['ar-9 brace.', 'ar9 braces.', '.braces', 'brace.. ar-9', 'stocks brace.', '"ar-9 brace."', 'brace.', 'braces,', '(brace)', 'brace!', 'BRACE.', 'brace/stock', 'brace-stocks', 'brace. stocks',
    'ar-9 stocks, braces.', '"braces."', "'brace.'", 'pistol-braces.', '...brace...', 'red dot brace.', 'bcm .braces'])
    same(q);
  // Main's results on the AR-9, written out (f8be5bc).
  assert.deepEqual(findParts('ar-9 brace.', ar9), { here: [], elsewhere: [] });
  assert.deepEqual(findParts('ar9 braces.', ar9), { here: [], elsewhere: [] });
  assert.deepEqual(findParts('brace.. ar-9', ar9), { here: [], elsewhere: [] });
  assert.deepEqual(findParts('"ar-9 brace."', ar9), { here: [], elsewhere: [] });
  assert.deepEqual(hereIds('.braces', ar9), ['a9-brace-sba3', 'a9-brace-sba4']);
  assert.deepEqual(hereIds('stocks brace.', ar9), ['a9-stock-psa', 'a9-stock-moesl', 'a9-stock-b5', 'a9-stock-ctr']);
  // Without the word the same query is still widened.
  assert.ok(hereIds('ar-9 stocks.', ar9).length > 0);
  assert.deepEqual(asBefore('ar-9 stocks.', ar9), []);
  // Two bare numbers or single letters of a name, side by side, are still only numbers and letters.
  for (const q of ['s w', 'w s', 'm p', 's w m p', '15 15', '9 9', '10 10', '19 17', '17 19 26', '2.0 s', 's 2.0', 's w barrel', '15 15 handguard', '20 21', '43 48'])
    for (const p of PLATFORMS) assert.deepEqual(hereIds(q, p), asBefore(q, p), `${q} on ${p.id}`);
  assert.ok(hereIds('s w', platform('mp2')).length > 0);
  assert.ok(hereIds('15 15').length > 0);
});

test('search never widens a half-typed "brac" or a "brace" run into other words: exactly what main found', () => {
  const offeredBefore = (q: string, p: Platform) => {
    const here = new Set(asBefore(q, p).map((id) => { const x = part(p, id); return `${x.brand} ${x.name}`; }));
    return PLATFORMS.filter((o) => o.id !== p.id).flatMap((o) => asBefore(q, o).filter((id) => { const x = part(o, id); return !here.has(`${x.brand} ${x.name}`); }).map((id) => `${o.id}:${id}`));
  };
  // A word that starts with "brac" (typed part way) or has "brace" anywhere in it (run together with another word).
  for (const q of ['ar-9 brac', 'ar9 brac', 'ar 9 brac', 'brac', 'Brac', 'ar-9 braced', 'ar-9 bracing', 'stockorbrace', 'ar-9 stockorbrace', 'stockorbraces', 'pistolbrace',
    'ar-9 pistolbraces', 'armbrace', 'stocksbrace', '"ar-9 brac"', 'ar-9 brac.', 'brac stocks', 'ar-9 stocks brac'])
    for (const p of PLATFORMS) {
      const r = findParts(q, p);
      assert.deepEqual(foundIds(r.here), asBefore(q, p), `${q} on ${p.id}`);
      assert.deepEqual(r.elsewhere.map((f) => `${f.platform.id}:${f.part.id}`), offeredBefore(q, p), `${q} on ${p.id}, other platforms`);
    }
  // Main's results on the AR-9, written out.
  assert.deepEqual(findParts('ar-9 brac', ar9), { here: [], elsewhere: [] });
  assert.deepEqual(findParts('ar-9 stockorbrace', ar9), { here: [], elsewhere: [] });
  // Without the word the same query is still widened.
  assert.ok(hereIds('ar-9 stocks', ar9).length > 0);
});

test('a pasted store link whose page sells several parts finds the one its parameters name', (t) => {
  // Three recoil springs share one Brownells page and differ by ?sku=. The links come from data/sources.json.
  const SPRINGS = ['g17-rsa-g3', 'g19-rsa-g3', 'gs-rsa-48'];
  const links = (sources as unknown as { parts: Record<string, Record<string, string>> }).parts;
  const where = (id: string) => PLATFORMS.find((p) => p.parts.some((x) => x.id === id))!;
  const all = (r: { here: { part: Part }[]; elsewhere: { part: Part }[] }) => [...r.here, ...r.elsewhere].map((f) => f.part);
  for (const id of SPRINGS) {
    const url = links[id]?.BRN;
    assert.ok(url, `${id} has a Brownells link`);
    // Nothing is asserted on the catalog as it stands: whether the site shows this store's link on a part depends on
    // that night's prices, and this suite runs before the nightly price job.
  }
  // With each link shown on its part, each finds exactly its own part.
  for (const id of SPRINGS) {
    const x = part(where(id), id);
    const offers = x.offers;
    t.after(() => { x.offers = offers; });
    x.offers = [...offers.filter((o) => o.url !== links[id].BRN), { retailer: 'BRN', price: 1, inStock: true, url: links[id].BRN }];
  }
  for (const id of SPRINGS) {
    const r = findParts(links[id].BRN, where(id));
    assert.ok(r.here.some((f) => f.part.id === id), `${id} found by its link`);
    for (const x of all(r)) assert.equal(productKey(x), productKey(part(where(id), id)), `${links[id].BRN} finds ${x.id}`);
    assert.ok(r.here.every((f) => f.byLink));
    // Our own "View" links add these two.
    const tagged = new URL(links[id].BRN);
    tagged.searchParams.set('utm_source', 'dropinbuilds');
    tagged.searchParams.set('utm_medium', 'referral');
    assert.deepEqual(foundIds(findParts(tagged.toString(), where(id)).here), foundIds(r.here), tagged.toString());
    // The three share one page and are three products, so nothing but the parameter can tell them apart here.
    const bare = new URL(links[id].BRN);
    bare.search = '';
    const others = SPRINGS.filter((o) => o !== id && new URL(links[o].BRN).pathname === bare.pathname && productKey(part(where(o), o)) !== productKey(part(where(id), id)));
    assert.equal(others.length, 2, `${id} shares its page with the other two`);
    const sku = new URL(links[id].BRN).searchParams.get('sku');
    assert.ok(sku, `${id} is picked by ?sku=`);
    const same = (url: string) => {
      const got = findParts(url, where(id));
      assert.deepEqual({ here: foundIds(got.here), elsewhere: foundIds(got.elsewhere) }, { here: foundIds(r.here), elsewhere: foundIds(r.elsewhere) }, url);
      for (const o of others) assert.ok(!all(got).some((x) => x.id === o), `${url} finds ${o}`);
    };
    // An advert's click code, and parameters we have never seen, written before or after the one that counts.
    same(`${links[id].BRN}&gclid=abc123`);
    same(`${bare}?gclid=abc123&sku=${sku}`);
    same(`${bare}?zzextra=1&sku=${sku}&gad_source=1&ref=abc#reviews`);
    same(`${bare}?gbraid=x&wbraid=x&_pos=1&_sid=x&sku=${sku}&utm_campaign=x`);
    // The page without its parameter, with only codes that pick nothing, or with a wrong value, finds none of them.
    for (const url of [`${bare}`, `${bare}?gclid=abc123`, `${bare}?zzextra=1&gad_source=1`, `${bare}?sku=not-a-sku`, `${bare}?sku=${sku}x`, `${bare}?SKU=${sku}`, `${bare}?zzextra=${sku}`])
      assert.deepEqual(all(findParts(url, where(id))), [], url);
  }
});

test('a pasted link matches through tracking codes, http, www and a trailing slash', (t) => {
  const stored = 'https://www.zzqx-store.test/Products/Widget-One/?sku=A1&color=black';
  const x = findPart(t, ar15, 'widget', 'Widget One', {}, [stored]);
  const plain = findPart(t, ar15, 'plain', 'Widget Plain', {}, ['https://zzqx-store.test/products/widget-plain']);
  const run = (url: string) => { const r = findParts(url, ar15); return [...r.here, ...r.elsewhere].map((f) => f.part.id); };
  for (const url of [
    stored,
    `${stored}&utm_source=dropinbuilds&utm_medium=referral`,
    'https://www.zzqx-store.test/Products/Widget-One/?utm_source=dropinbuilds&utm_medium=referral&sku=A1&color=black',
    'http://www.zzqx-store.test/Products/Widget-One/?sku=A1&color=black',
    'https://zzqx-store.test/Products/Widget-One/?sku=A1&color=black',
    'https://WWW.ZZQX-STORE.TEST/products/widget-one?sku=A1&color=black',
    'https://www.zzqx-store.test/Products/Widget-One?color=black&sku=A1',
    'https://www.zzqx-store.test/Products/Widget-One///?sku=A1&color=black#reviews',
    `  ${stored}&gclid=x&fbclid=x&msclkid=x&mc_cid=x&mc_eid=x&srsltid=x&utm_campaign=x&utm_term=x  `,
  ]) assert.deepEqual(run(url), [x.id], url);
  for (const url of [
    'https://zzqx-store.test/products/widget-plain',
    'https://zzqx-store.test/products/widget-plain/',
    'http://www.zzqx-store.test/products/widget-plain',
    'https://www.zzqx-store.test/products/widget-plain/?utm_source=dropinbuilds&utm_medium=referral',
    // A parameter we don't store, on a page that is one product: the page alone decides.
    'https://zzqx-store.test/products/widget-plain?variant=12345',
  ]) assert.deepEqual(run(url), [plain.id], url);
  assert.ok(findParts(stored, ar15).here.every((f) => f.byLink));
  // A link no store we track has: nothing found, and the finder knows it was a link.
  for (const url of ['https://zzqx-store.test/products/widget-two', 'https://example.com/products/widget-one/?sku=A1&color=black', 'https://zzqx-store.test/']) {
    assert.deepEqual(findParts(url, ar15), { here: [], elsewhere: [] }, url);
    assert.equal(isLink(url), true);
  }
  assert.equal(isLink('zzqx widget'), false);
});

test('a pasted link that names a page, not a product, finds nothing when the page sells different parts', (t) => {
  const page = 'https://www.zzqx-store.test/parts/springs/';
  const light = findPart(t, ar15, 'spring-a', 'Light Spring', {}, [`${page}?sku=100`]);
  const heavy = findPart(t, ar15, 'spring-b', 'Heavy Spring', {}, [`${page}?sku=200`]);
  const other = findPart(t, ar9, 'spring-c', 'Short Spring', {}, [`${page}?sku=300`]);
  const run = (url: string, p = ar15) => { const r = findParts(url, p); return { here: foundIds(r.here), elsewhere: foundIds(r.elsewhere) }; };
  assert.deepEqual(run(`${page}?sku=100`), { here: [light.id], elsewhere: [] });
  assert.deepEqual(run(`${page}?sku=200&utm_source=dropinbuilds&utm_medium=referral`), { here: [heavy.id], elsewhere: [] });
  assert.deepEqual(run(`${page}?sku=300`), { here: [], elsewhere: [other.id] });
  assert.deepEqual(run(`${page}?sku=300`, ar9), { here: [other.id], elsewhere: [] });
  // The page alone, or with a parameter that names none of them, could be any of the three.
  for (const url of [page, 'https://zzqx-store.test/parts/springs', `${page}?sku=999`, `${page}?utm_source=dropinbuilds&utm_medium=referral`, `${page}?SKU=100`])
    for (const p of [ar15, ar9]) {
      assert.deepEqual(run(url, p), { here: [], elsewhere: [] }, url);
      assert.equal(isLink(url), true);
    }
  // Parameter order and tracking codes don't matter on a page told apart by two parameters; each value does.
  const pins = 'https://zzqx-store.test/parts/pins';
  const pinA = findPart(t, ar15, 'pin-a', 'Pin A', {}, [`${pins}?sku=1&size=a`]);
  const pinB = findPart(t, ar15, 'pin-b', 'Pin B', {}, [`${pins}?sku=1&size=b`]);
  const pinC = findPart(t, ar15, 'pin-c', 'Pin C', {}, [`${pins}?sku=2&size=a`]);
  for (const [url, id] of [
    [`${pins}?sku=1&size=a`, pinA.id], [`${pins}?size=a&sku=1`, pinA.id], [`${pins}?size=b&sku=1`, pinB.id], [`${pins}?size=a&sku=2`, pinC.id],
    [`${pins}?gclid=abc&size=b&fbclid=x&sku=1`, pinB.id], [`${pins}/?size=a&gclid=abc&sku=2&zzextra=1`, pinC.id], [`${pins}?ref=home&size=b&sku=1&gad_source=1`, pinB.id],
  ]) assert.deepEqual(run(url), { here: [id], elsewhere: [] }, url);
  for (const url of [pins, `${pins}?sku=1`, `${pins}?size=a`, `${pins}?sku=2&size=b`, `${pins}?sku=1&size=a&size=b`, `${pins}?gclid=1&zzextra=a`, `${pins}?sku=a&size=1`])
    assert.deepEqual(run(url), { here: [], elsewhere: [] }, url);
  // Two listings with one brand and name are still two products unless one is marked a copy of the other.
  const one = 'https://zzqx-store.test/parts/one-cap';
  const capA = findPart(t, ar15, 'cap-a', 'End Cap', {}, [`${one}?sku=1`]);
  const capB = findPart(t, ar9, 'cap-b', 'End Cap', {}, [`${one}?sku=2`]);
  assert.notEqual(productKey(capA), productKey(capB));
  assert.deepEqual(run(`${one}?sku=1`), { here: [capA.id], elsewhere: [] });
  assert.deepEqual(run(`${one}?sku=2&zzextra=1`), { here: [], elsewhere: [capB.id] });
  for (const url of [one, `${one}?sku=3`, `${one}?zzextra=1`]) assert.deepEqual(run(url), { here: [], elsewhere: [] }, url);
  // A main copy and its copy are one product: the page alone, or a value neither link has, finds both.
  const two = 'https://zzqx-store.test/parts/one-plug';
  const plug = findPart(t, ar15, 'plug-a', 'End Plug', {}, [`${two}?sku=1`]);
  const plugCopy = findPart(t, ar9, 'plug-b', 'End Plug for the AR-9', { sameAs: plug.id }, [`${two}?sku=2`]);
  assert.equal(productKey(plug), productKey(plugCopy));
  for (const url of [two, `${two}?sku=3`, `${two}?zzextra=1`, `${two}?gclid=abc`]) assert.deepEqual(run(url), { here: [plug.id], elsewhere: [plugCopy.id] }, url);
  assert.deepEqual(run(`${two}?sku=2`), { here: [], elsewhere: [plugCopy.id] });
  assert.deepEqual(run(`${two}?zzextra=1&sku=1`), { here: [plug.id], elsewhere: [] });
});

test('a parameter no tracked link for the page uses never hides the parts a pasted link names', (t) => {
  // One store page tracked for two different products, with no parameter on either link (the A2 flash hider pages).
  const page = 'https://www.zzqx-store.test/parts/shared-hider';
  const a = findPart(t, ar15, 'hider-a', 'Hider A', {}, [page]);
  const b = findPart(t, ar15, 'hider-b', 'Hider B', {}, [`${page}/`]);
  const c = findPart(t, ar10, 'hider-c', 'Hider C', {}, [page]);
  assert.equal(new Set([a, b, c].map(productKey)).size, 3);
  const run = (url: string, p = ar15) => { const r = findParts(url, p); return { here: foundIds(r.here), elsewhere: foundIds(r.elsewhere) }; };
  const plain = run(page);
  assert.deepEqual(plain, { here: [a.id, b.id], elsewhere: [c.id] });
  for (const extra of ['zzextra=1', 'gad_source=1', 'gbraid=x', 'wbraid=x', '_pos=1&_sid=abc', 'ref=home', 'variant=12345', 'sku=100', 'gclid=x&zzextra=1&utm_source=dropinbuilds', 'a=1&b=2&c=3'])
    for (const url of [`${page}?${extra}`, `${page}/?${extra}`, `http://zzqx-store.test/parts/shared-hider?${extra}#reviews`]) {
      assert.deepEqual(run(url), plain, url);
      assert.deepEqual(run(url, ar10), { here: [c.id], elsewhere: [a.id, b.id] }, url);
    }
  // The real catalog: every link the site shows finds the same parts with an unknown parameter added as without.
  let links = 0;
  let shared = 0;
  for (const p of PLATFORMS)
    for (const x of p.parts)
      for (const url of new Set(x.offers.flatMap((o) => (o.url ? [o.url] : [])))) {
        links++;
        const want = run(url, p);
        assert.ok(want.here.includes(x.id), `${x.id} by ${url}`);
        if (new Set([...want.here, ...want.elsewhere]).size > 1) shared++;
        for (const extra of ['zzextra=1', 'gad_source=1&gbraid=x', 'ref=abc']) {
          const more = `${url}${url.includes('?') ? '&' : '?'}${extra}`;
          assert.deepEqual(run(more, p), want, more);
        }
      }
  assert.ok(links > 100);
  assert.ok(shared > 0, 'some shown links are tracked for more than one part');
});

test('a product link shared by a main copy and its copies finds them all, split by platform', (t) => {
  const url = 'https://zzqx-store.test/products/shared-rail';
  const main = findPart(t, ar15, 'main', 'Shared Rail', {}, [url]);
  const copy = findPart(t, ar9, 'copy', 'Shared Rail for the AR-9', { sameAs: main.id }, [url]);
  const copy2 = findPart(t, ar10, 'copy2', 'Shared Rail, Long', { sameAs: main.id }, [`${url}?size=long`]);
  const run = (link: string, p: Platform) => { const r = findParts(link, p); return { here: foundIds(r.here), elsewhere: foundIds(r.elsewhere) }; };
  assert.deepEqual(run(url, ar15), { here: [main.id], elsewhere: [copy.id] });
  assert.deepEqual(run(`${url}/?utm_source=dropinbuilds&utm_medium=referral`, ar9), { here: [copy.id], elsewhere: [main.id] });
  assert.deepEqual(run(url, glock), { here: [], elsewhere: [main.id, copy.id] });
  // A parameter none of them has: the page alone decides, and it is one product, so all three listings come back.
  assert.deepEqual(run(`${url}?size=short`, ar10), { here: [copy2.id], elsewhere: [main.id, copy.id] });
  // The real catalog: a copy's link finds the copy here and its main copy on the main copy's platform.
  const copies = PLATFORMS.flatMap((p) => p.parts.filter((x) => x.sameAs).map((x) => ({ p, x })));
  assert.ok(copies.length > 0);
  for (const { p, x } of copies) {
    const mainAt = PLATFORMS.find((m) => m.parts.some((y) => y.id === x.sameAs))!;
    const real = part(mainAt, x.sameAs!);
    for (const link of x.offers.flatMap((o) => (o.url && real.offers.some((m) => m.url === o.url) ? [o.url] : []))) {
      const r = findParts(link, p);
      assert.ok(r.here.some((f) => f.part.id === x.id), `${x.id} by ${link}`);
      assert.ok((mainAt.id === p.id ? r.here : r.elsewhere).some((f) => f.part.id === real.id), `${real.id} by ${link}`);
    }
  }
});

test('every product link the site shows finds its own part, and no unrelated one', () => {
  let links = 0;
  for (const p of PLATFORMS)
    for (const x of p.parts)
      for (const url of new Set(x.offers.flatMap((o) => (o.url ? [o.url] : [])))) {
        links++;
        const r = findParts(url, p);
        assert.ok(r.here.some((f) => f.part.id === x.id), `${p.id} ${x.id} by ${url}`);
        for (const f of [...r.here, ...r.elsewhere])
          assert.ok(productKey(f.part) === productKey(x) || f.part.offers.some((o) => o.url === url), `${url} also finds ${f.part.id}`);
        // The same link as our own "View" links send it, over http and with the slash the other way.
        const sent = new URL(url);
        sent.protocol = 'http:';
        sent.pathname = sent.pathname.endsWith('/') ? sent.pathname.replace(/\/+$/, '') || '/' : `${sent.pathname}/`;
        sent.searchParams.set('utm_source', 'dropinbuilds');
        sent.searchParams.set('utm_medium', 'referral');
        assert.deepEqual(foundIds(findParts(sent.toString(), p).here), foundIds(r.here), sent.toString());
      }
  assert.ok(links > 100);
});

/* ------------------------------------------------------------------ a night with no live prices at all */

// The nightly job runs these tests before it reads a single price. If they failed on a data/prices.json with no rows
// (every store failing for a week leaves it like that), the job that refills the file could never start again. So a
// test here builds its own prices, or holds for any prices. This one keeps it that way where it shows soonest: it
// takes every row out, in memory and until the test ends, and builds the whole catalog again through parts().

/** A price label the site gives a price nobody read last night: an estimate, or a price checked by hand on a date. */
const NOT_LIVE_LABELS = ['Estimate', 'Factory Part, Estimate', 'List Price', 'Factory Part'];
const neverPrints = (html: string, where: string) => assert.doesNotMatch(html, /NaN|undefined|Invalid Date|Infinity/, where);

test('with no live prices at all the catalog still builds and every page still renders, at estimates and hand-checked prices only', (t) => {
  const all = everyPart();
  // rebuilt() is the catalog's own builder: on the files as they are tonight it gives every part exactly as loaded. So
  // no earlier test has left a price of its own behind either.
  // A failure in this loop means an EARLIER test changed that part's offers (or its pause date) and did not put them
  // back; this test is only where it shows. To find it: search this file for the part id in the message, and for
  // tests that set `.offers` on a catalog part without setPrice, refile or keepOffers (those put back what they found).
  for (const x of all) {
    const now = rebuilt(x);
    assert.deepEqual(now.offers, x.offers, `${x.id} offers, as loaded`);
    assert.equal(now.pausedThrough, x.pausedThrough, `${x.id} pause date, as loaded`);
  }
  // Every row out, put back in the same order when the test ends, and every part built again from what is left.
  const rows = Object.entries(RAW_LIVE);
  t.after(() => {
    for (const id of Object.keys(RAW_LIVE)) delete RAW_LIVE[id];
    for (const [id, row] of rows) RAW_LIVE[id] = row;
  });
  for (const id of Object.keys(RAW_LIVE)) delete RAW_LIVE[id];
  for (const x of all) refile(t, x);

  // The header: no price the site can show was read, so there is no read time, and it says "Estimated prices".
  assert.deepEqual(liveCheckedAts(), []);
  assert.equal(readAtInstant(liveCheckedAts()), null);
  assert.equal(priceStatus(readAtInstant(liveCheckedAts())), null);

  // Every price left is an estimate or a price checked by hand on a date, and a real amount of money.
  let estimates = 0;
  let byHand = 0;
  for (const x of all)
    for (const o of x.offers) {
      assert.equal(o.checkedAt, undefined, `${x.id} at ${o.retailer} was not read by the nightly job`);
      assert.ok(Number.isFinite(o.price) && o.price > 0, `${x.id} at ${o.retailer}: ${o.price}`);
      assert.ok(NOT_LIVE_LABELS.includes(priceLabel(o)), `${x.id} at ${o.retailer}: ${priceLabel(o)}`);
      if (isEstimate(o)) estimates++;
      else {
        byHand++;
        // The only prices that aren't estimates are the hand-checked ones, at the figure and date on file for them.
        const filed = RAW_LIST.parts[productKey(x)];
        assert.deepEqual([o.retailer, o.price, o.basis, o.asOf], [filed?.retailer, filed?.price, filed?.basis, filed?.asOf], x.id);
      }
    }
  assert.ok(estimates > 300, `${estimates} estimates`);
  assert.equal(byHand, all.filter((x) => { const filed = RAW_LIST.parts[productKey(x)]; return filed && knownRetailer(filed.retailer) && !PAUSED.has(filed.retailer); }).length);
  assert.equal(pricedRetailerCount(all), new Set(all.flatMap((x) => x.offers.filter((o) => o.asOf).map((o) => o.retailer))).size);
  // Nothing reads as live, as a price change or as a drop.
  for (const x of all) {
    const best = bestOffer(x);
    assert.equal(best === undefined, x.offers.length === 0, x.id);
    if (!best || isEstimate(best)) assert.equal(recentChange(x), undefined, x.id);
  }
  assert.deepEqual(biggestDrops(all, 7, 1000), []);
  assert.deepEqual(biggestDrops(all, 90, 1000), []);

  // The price index the share service and the alert emails read: a real price for every part that has one, none for a
  // part that has none, and each estimate listed as one.
  const index = publishedIndex(PLATFORMS);
  assert.ok(!/null|NaN/.test(JSON.stringify(index)));
  for (const p of PLATFORMS) {
    const entry = index.platforms[p.id];
    for (const x of p.parts) {
      const best = bestOffer(x);
      assert.deepEqual(entry.parts[x.id], best ? [`${x.brand} ${x.name}`, best.price] : undefined, `${p.id}/${x.id}`);
      assert.equal(entry.estimates.includes(x.id), !!best && isEstimate(best), `${p.id}/${x.id}`);
    }
  }

  // Each builder, on its factory build and its three starter builds: a total that adds up, with its notes.
  for (const p of PLATFORMS)
    for (const sel of [baseSelection(p), ...(['budget', 'value', 'premium'] as const).map((tier) => presetSelection(p, tier))]) {
      const where = `${p.id} ${Object.values(sel).join('.')}`;
      const build = toBuild(p, sel);
      const chosen = Object.values(build).filter((x): x is Part => !!x);
      assert.ok(chosen.length > 0, where);
      const total = totalOf(p, build);
      const sum = chosen.reduce((s, x) => s + (bestOffer(x)?.price ?? 0), 0);
      assert.ok(Number.isFinite(total) && total > 0, `${where}: ${total}`);
      assert.equal(Math.round(total * 100), Math.round(sum * 100), where);
      const n = estimatedOf(p, build);
      const none = unpricedOf(p, build);
      const hand = chosen.filter((x) => bestOffer(x)?.asOf).length;
      assert.equal(n + none + hand, chosen.length, `${where}: every part is an estimate, hand-checked or has no price`);
      const html = strip(summaryHtml(p, sel));
      neverPrints(html, where);
      const [dollars, cents] = money(total).split('.');
      assert.ok(html.includes(`<p class="total"><span>${dollars}</span><small>.${cents}</small></p>`), `${where}: ${money(total)}`);
      if (n) assert.ok(html.includes(`<span class="est-note">${estimateNote(n)}</span>`), `${where}: ${estimateNote(n)}`);
      else assert.doesNotMatch(html, EST_NOTE, where);
      if (none) assert.ok(html.includes(noPriceNote(none)), `${where}: ${noPriceNote(none)}`);
      else assert.doesNotMatch(html, /no price/, where);
      // The builder's rows: each priced part with its store and its label, and no part without either.
      const { issues, states } = statesFor(p, build);
      const list = strip(renderToStaticMarkup(createElement(PartsList, { platform: p, build, issues, states, hover: null, onHover: noop, onOpen: noop, onRemove: noop, mounts: {}, onMount: noop, owned: ownedOf(sel), onToggleOwn: noop })));
      neverPrints(list, where);
      // The store name is a link since 2026-11-27 (P3); the label is the row's words with the link's tags taken off.
      // Since 2026-12-10 (PR C) the link ends with its screen-reader-only words, taken off with it.
      const labels = [...list.matchAll(/<span class="src">((?:<a [^>]*>[^<]*<span aria-hidden="true"> ↗<\/span><span class="sr">[^<]*<\/span><\/a>)?[^<]*)<\/span>/g)].map((m) => m[1].replace(/<span class="sr">[^<]*<\/span>/, '').replace(/<[^>]*>/g, ''));
      assert.equal(labels.length, chosen.length - none, where);
      // Since 2026-12-12 each row's label is exactly its own part's: a price checked by hand with its day, as the
      // picker's price table gives it ("List Price Oct 9"); every other label as before.
      const dot = `\u00a0· `;
      const tails = labels.map((label) => { const at = label.lastIndexOf(dot); assert.ok(at >= 0, `${where}: ${label}`); return label.slice(at + dot.length); });
      const wantTails = chosen.map((x) => bestOffer(x)).filter((o): o is Offer => !!o).map((o) => (o.asOf ? `${priceLabel(o)} ${shortDate(o.asOf)}` : priceLabel(o)));
      assert.deepEqual([...tails].sort(), [...wantTails].sort(), where);
      for (const tail of tails) assert.ok(NOT_LIVE_LABELS.some((l) => tail === l || tail.startsWith(`${l} `)), `${where}: ${tail}`);
    }

  // The picker, every part: each offer's row carries its label (and the day, for a hand-checked price), never Live or Checked.
  for (const x of all) {
    if (!x.offers.length) continue;
    const html = strip(candidate(x));
    neverPrints(html, x.id);
    const want = [...x.offers].sort((a, b) => a.price - b.price).map((o) => (o.asOf ? `${priceLabel(o)} ${shortDate(o.asOf)}` : priceLabel(o)));
    assert.deepEqual(whenRows(html).map((r) => r.when), want, x.id);
  }

  // The home page, every platform page and the whole app as drawn.
  const home = strip(renderToStaticMarkup(createElement(HomePage, { onPick: noop, onStart: noop, onBrowse: noop })));
  neverPrints(home, 'home page');
  assert.ok(home.length > 2000);
  assert.ok(!home.includes('Price Drops This Week'));
  for (const v of PAGE_VIEWS) {
    const html = platformPage(v);
    neverPrints(pageText(html), v.pageId);
    assert.ok(html.includes(`<h1>${htmlEsc(v.name)} Build Planner: Parts, Fit and Prices</h1>`), v.pageId);
    for (const tier of ['budget', 'value', 'premium'] as const) {
      const none = unpricedCount(Object.values(presetSelection(v, tier)).map((id) => v.parts.find((x) => x.id === id)));
      if (none) assert.ok(html.includes(noPriceNote(none)), `${v.pageId}/${tier}`);
    }
  }
  // The header's read time is worked out once, when the catalog loads, so the app as drawn says what tonight's file
  // gave it: "Estimated prices" when that file has no live price (the night this test is for), a read date otherwise.
  const had = Object.getOwnPropertyDescriptor(globalThis, 'location');
  t.after(() => {
    if (had) Object.defineProperty(globalThis, 'location', had);
    else delete (globalThis as { location?: unknown }).location;
  });
  Object.defineProperty(globalThis, 'location', { value: { pathname: '/', search: '', hash: '' }, configurable: true, writable: true });
  const app = strip(renderToStaticMarkup(createElement(App)));
  neverPrints(app, 'the app');
  const header = app.match(/<p class="price-status">[\s\S]*?<\/p>/)?.[0];
  if (PRICES_READ_AT === null) assert.equal(header, '<p class="price-status"><span class="pulse" aria-hidden="true"></span>Estimated prices</p>');
  else assert.match(header ?? '', new RegExp(`^<p class="price-status"><span class="pulse(?: live)?" aria-hidden="true"></span>(?:Prices checked|Prices last checked) ${shortDate(PRICES_READ_AT, true)}</p>$`));
});

test('the made-up same-product parts leave nothing behind in the data the other tests read', () => {
  for (const table of [RAW_LINKS, RAW_LIVE, RAW_LIST.parts, RAW_WEIGHTS, RAW_HISTORY, INLINE_OFFERS] as Record<string, unknown>[])
    assert.deepEqual(Object.keys(table).filter((id) => id.startsWith('syn-')), []);
  assert.ok(!PLATFORMS.some((p) => p.parts.some((x) => x.id.startsWith('syn-'))));
});

/* ------------------------------------------------------------------ keep my place: Community, the current platform, the summary's forms */

/** A made-up shared build: the platform's factory parts. */
const sharedBuild = (id: string, platformId: string, name: string): CommunityBuild => ({
  id, platform: platformId, name, note: '', parts: Object.values(baseSelection(platform(platformId))), createdAt: '2026-11-01T00:00:00Z', votes: 2, clicks: 1,
});
const FRESH_PLACE = { filter: 'all', sort: 'top', builds: null, featured: [], scroll: null };
const forgetPlace = () => CommunityView.rememberCommunity({ ...FRESH_PLACE } as never);
const communityProps = { onOpen: noop, onOpenStarter: noop, onSave: noop, onCopyLink: noop, onCompare: noop, onStart: noop, onToast: noop };
const communityHtml = () => strip(renderToStaticMarkup(createElement(CommunityPageView, communityProps)));
/** The label of each pressed button in one of the page's button groups. */
const pressedLabels = (html: string, label: string) => {
  const group = html.match(new RegExp(`<div class="[a-z ]+" role="group" aria-label="${label}">(.*?)</div>`))?.[1];
  assert.ok(group, label);
  return [...group.matchAll(/<button[^>]* aria-pressed="true"[^>]*>([^<]*)<\/button>/g)].map((m) => m[1]);
};

test('the Community page remembers its filter, sort, list and place while the page is open', () => {
  const { communityPlace, rememberCommunity, takeCommunityScroll } = CommunityView;
  const list = [sharedBuild('aaaaaaaaaa', 'ar15', 'Kept AR'), sharedBuild('bbbbbbbbbb', 'glock9', 'Kept Glock')];
  const week = [sharedBuild('cccccccccc', 'ar15', 'Kept Featured')];
  try {
    // A fresh page: every platform, Top Voted, nothing loaded, no place to go back to.
    assert.deepEqual(communityPlace(), FRESH_PLACE);
    rememberCommunity({ filter: 'Pistol' });
    assert.deepEqual(communityPlace(), { ...FRESH_PLACE, filter: 'Pistol' });
    rememberCommunity({ sort: 'new' });
    rememberCommunity({ builds: list, featured: week });
    assert.deepEqual(communityPlace(), { filter: 'Pistol', sort: 'new', builds: list, featured: week, scroll: null });
    // Every filter the page offers can be remembered. The page's one list of them: all, each family, each platform.
    assert.deepEqual(CommunityView.COMMUNITY_FILTERS, [['all', 'All'], ['Rifle', 'Rifles'], ['Pistol', 'Pistols'], ...PLATFORMS.map((p) => [p.id, p.name])]);
    for (const [f] of CommunityView.COMMUNITY_FILTERS) { rememberCommunity({ filter: f }); assert.equal(communityPlace().filter, f); }
    // What it hands out is a copy: changing that doesn't change what's remembered.
    communityPlace().sort = 'bought';
    assert.equal(communityPlace().sort, 'new');
    // A filter or sort it doesn't know is not remembered.
    rememberCommunity({ filter: 'glock9' });
    for (const f of ['no-such-platform', '', 'rifle', 'constructor']) rememberCommunity({ filter: f });
    assert.equal(communityPlace().filter, 'glock9');
    for (const s of ['cheapest', '', 'constructor']) rememberCommunity({ sort: s as 'top' });
    assert.equal(communityPlace().sort, 'new');
    // A list that failed to load is remembered as not loaded.
    rememberCommunity({ builds: null });
    assert.equal(communityPlace().builds, null);
    // How far down the page was: handed back once, so only the next return to the page goes there.
    assert.equal(takeCommunityScroll(), null);
    rememberCommunity({ scroll: 640 });
    assert.equal(communityPlace().scroll, 640);
    assert.equal(takeCommunityScroll(), 640);
    assert.equal(takeCommunityScroll(), null);
    // Forgotten when told so (the header's Community link starts at the top).
    rememberCommunity({ scroll: 300 });
    rememberCommunity({ scroll: null });
    assert.equal(takeCommunityScroll(), null);
    // Not a place on a page: not remembered.
    for (const y of [Number.NaN, -5, Number.POSITIVE_INFINITY, '640' as never]) { rememberCommunity({ scroll: y }); assert.equal(takeCommunityScroll(), null, String(y)); }
    // Taking the place leaves the rest alone.
    assert.deepEqual(communityPlace(), { filter: 'glock9', sort: 'new', builds: null, featured: week, scroll: null });
  } finally {
    forgetPlace();
  }
  assert.deepEqual(communityPlace(), FRESH_PLACE);
  // It lives in the page's memory only. The Privacy Policy lists what the site keeps on the device, and this isn't on it.
  const src = readFileSync('src/CommunityPage.tsx', 'utf8');
  assert.doesNotMatch(src, /sessionStorage|localStorage|document\.cookie|history\.|indexedDB|caches\./);
});

test('the list the Community page remembers always belongs to the filter and sort it remembers', (t) => {
  const { communityPlace, rememberCommunity } = CommunityView;
  t.after(forgetPlace);
  const rifles = [sharedBuild('aaaaaaaaaa', 'ar15', 'Kept AR')];
  const week = [sharedBuild('cccccccccc', 'ar15', 'Kept Featured')];
  const start = () => rememberCommunity({ filter: 'Rifle', sort: 'top', builds: rifles, featured: week, scroll: 640 });
  // Another filter: the rifles are not its list, so until its own list arrives nothing is remembered as loaded.
  start();
  rememberCommunity({ filter: 'Pistol' });
  assert.deepEqual(communityPlace(), { filter: 'Pistol', sort: 'top', builds: null, featured: week, scroll: 640 });
  // Another sort: the same.
  start();
  rememberCommunity({ sort: 'new' });
  assert.deepEqual(communityPlace(), { filter: 'Rifle', sort: 'new', builds: null, featured: week, scroll: 640 });
  // The same filter and sort again: the list is still theirs.
  start();
  rememberCommunity({ filter: 'Rifle' });
  rememberCommunity({ sort: 'top' });
  rememberCommunity({ filter: 'Rifle', sort: 'top' });
  assert.equal(communityPlace().builds, rifles);
  // A filter or sort it doesn't know changes nothing, so the list stays.
  rememberCommunity({ filter: 'no-such-platform' });
  rememberCommunity({ sort: 'cheapest' as 'top' });
  assert.equal(communityPlace().builds, rifles);
  // A list handed over with its filter and sort is that filter's list.
  const pistols = [sharedBuild('bbbbbbbbbb', 'glock9', 'Kept Glock')];
  rememberCommunity({ filter: 'Pistol', sort: 'bought', builds: pistols });
  assert.deepEqual(communityPlace(), { filter: 'Pistol', sort: 'bought', builds: pistols, featured: week, scroll: 640 });

  // On the page: pressing another filter chip or sort button forgets the list at once, and the page drawn from that
  // memory (leaving while the new list is still loading, then Back) says Loading under the new choice, not the old list.
  const buttons = (tree: ReactElement[], label: string) => tree.filter((e) => e.type === 'button' && e.props.children === label);
  for (const [label, want] of [['Pistols', { filter: 'Pistol', sort: 'top' }], ['Newest', { filter: 'Rifle', sort: 'new' }]] as const) {
    start();
    assert.ok(communityHtml().includes('Kept AR'));
    treeAfter(CommunityView.CommunityPage, communityProps, [(tree) => { assert.equal(buttons(tree, label).length, 1); buttons(tree, label)[0].props.onClick(); }]);
    assert.deepEqual(communityPlace(), { ...want, builds: null, featured: week, scroll: 640 }, label);
    const back = communityHtml();
    assert.ok(!back.includes('Kept AR'), label);
    assert.ok(back.includes('<p class="dim">Loading shared builds…</p>'), label);
    assert.ok(pressedLabels(back, label === 'Pistols' ? 'Filter by platform' : 'Sort by').includes(label), label);
  }
  // Pressing the choice already on leaves the list.
  start();
  treeAfter(CommunityView.CommunityPage, communityProps, [(tree) => buttons(tree, 'Rifles')[0].props.onClick(), (tree) => buttons(tree, 'Top Voted')[0].props.onClick()]);
  assert.equal(communityPlace().builds, rifles);

  // What can't be run without a page, as written. The page knows which filter and sort the list it shows was loaded
  // for, and remembers that list only while they are the ones chosen: a vote or a report while another list is on its
  // way can't put the old list back into memory.
  const src = readFileSync('src/CommunityPage.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(src.includes('  const listFor = useRef(`${filter} ${sort}`);\n'));
  assert.ok(src.includes('      .then((list) => { if (live) { listFor.current = `${filter} ${sort}`; setBuilds(list.filter((b) => matches(b.platform))); } })\n'));
  assert.ok(src.includes('  useEffect(() => { rememberCommunity({ builds: error || listFor.current !== `${filter} ${sort}` ? null : builds, featured }); }, [builds, featured, error, filter, sort]);\n'));
  // A list that fails to load is no choice's list: the empty list it leaves can't be remembered as the old one's later.
  assert.ok(src.includes("      .catch((e: Error) => { if (live) { listFor.current = ''; setBuilds([]); setError(e.message); } });\n"));
  assert.equal(src.match(/listFor\.current/g)?.length, 3);
  // The chips and the check of a remembered filter read the one list.
  assert.ok(src.includes('          {COMMUNITY_FILTERS.map(([k, label]) => (\n'));
  assert.ok(src.includes('  if (change.filter !== undefined && COMMUNITY_FILTERS.some(([k]) => k === change.filter)'));
  assert.equal(src.match(/'Rifles'/g)?.length, 1);
  assert.equal(src.match(/\[p\.id, p\.name\]/g)?.length, 1);
});

test('the Community page opens on what it remembered: the filter, the sort and the builds already loaded', () => {
  const { rememberCommunity } = CommunityView;
  // A fresh page, as before.
  const fresh = communityHtml();
  assert.deepEqual(pressedLabels(fresh, 'Filter by platform'), ['All']);
  assert.deepEqual(pressedLabels(fresh, 'Sort by'), ['Top Voted']);
  assert.ok(fresh.includes('<p class="dim">Loading shared builds…</p>'));
  assert.ok(!fresh.includes('Featured This Week'));
  try {
    rememberCommunity({ filter: 'glock9', sort: 'bought', builds: [sharedBuild('bbbbbbbbbb', 'glock9', 'Kept Glock')], featured: [sharedBuild('cccccccccc', 'ar15', 'Kept Featured')] });
    const back = communityHtml();
    assert.deepEqual(pressedLabels(back, 'Filter by platform'), [platform('glock9').name]);
    assert.deepEqual(pressedLabels(back, 'Sort by'), ['Most Buy Clicks']);
    // The list it had is on the page at once, so the page is as tall as it was and the place can be gone back to.
    assert.ok(!back.includes('Loading shared builds…'));
    assert.ok(back.includes('Kept Glock'), 'the loaded list');
    assert.ok(back.includes('<h2 class="section-title">Featured This Week</h2>') && back.includes('Kept Featured'), 'the featured builds');
    // The starter builds follow the remembered filter too.
    const starters = back.slice(back.indexOf('<h2 class="section-title">Starter Builds</h2>'));
    assert.ok(starters.length > 0 && FEATURED.some((fb) => fb.platform.id === 'glock9') && FEATURED.some((fb) => fb.platform.id !== 'glock9'));
    for (const fb of FEATURED) assert.equal(starters.includes(`<h3 id="${titleId('starter', fb.id)}">${fb.name}</h3>`), fb.platform.id === 'glock9', fb.id);
    // A list remembered as empty is the empty state, not Loading.
    rememberCommunity({ builds: [] });
    assert.ok(communityHtml().includes('No Shared Builds Here Yet'));
  } finally {
    forgetPlace();
  }
  assert.equal(communityHtml(), fresh);
});

test('the Community page remembers each choice as it is made, and its place as a build is opened from it', (t) => {
  const { communityPlace, rememberCommunity } = CommunityView;
  const kept = sharedBuild('bbbbbbbbbb', 'glock9', 'Kept Glock');
  const had = Object.getOwnPropertyDescriptor(globalThis, 'window');
  t.after(() => {
    if (had) Object.defineProperty(globalThis, 'window', had);
    else delete (globalThis as { window?: unknown }).window;
    forgetPlace();
  });
  const page = { scrollY: 0 };
  Object.defineProperty(globalThis, 'window', { value: page, configurable: true, writable: true });
  const buttons = (tree: ReactElement[], label: string) => tree.filter((e) => e.type === 'button' && e.props.children === label);
  const one = <T,>(list: T[]) => { assert.equal(list.length, 1); return list[0]; };
  const pressedIn = (tree: ReactElement[]) => tree.filter((e) => e.type === 'button' && e.props['aria-pressed'] === true).map((e) => e.props.children);

  // A filter chip and a sort button: remembered as pressed, and the page shows them pressed.
  const after = treeAfter(CommunityView.CommunityPage, communityProps, [
    (tree) => one(buttons(tree, 'Pistols')).props.onClick(),
    (tree) => one(buttons(tree, 'Newest')).props.onClick(),
  ]);
  assert.deepEqual(pressedIn(after), ['Newest', 'Pistols']);
  assert.deepEqual(communityPlace(), { ...FRESH_PLACE, filter: 'Pistol', sort: 'new' });
  // The Most Buy Clicks button (owner-approved wording, 2026-12-12) is still the bought sort: only its label changed.
  const byClicks = treeAfter(CommunityView.CommunityPage, communityProps, [(tree) => one(buttons(tree, 'Most Buy Clicks')).props.onClick()]);
  assert.deepEqual(pressedIn(byClicks), ['Most Buy Clicks', 'Pistols']);
  assert.deepEqual(communityPlace(), { ...FRESH_PLACE, filter: 'Pistol', sort: 'bought' });

  // Leaving for the builder or Compare from a card notes how far down the page is; the card's other buttons don't.
  rememberCommunity({ filter: 'all', builds: [kept] });
  const opened: unknown[] = [];
  const props = { ...communityProps, onOpen: (b: CommunityBuild) => opened.push(['open', b.id]), onOpenStarter: (fb: { id: string }) => opened.push(['starter', fb.id]), onCompare: (item: { kind: string; name: string }) => opened.push([item.kind, item.name]) };
  const cards = treeAfter(CommunityView.CommunityPage, props).filter((e) => e.type === BuildCard);
  const shared = one(cards.filter((c) => c.props.title === 'Kept Glock'));
  const starter = cards.find((c) => c.props.className === 'starter')!;
  const press = (card: ReactElement, label: string) => one(buttons(elementsIn(card.props.actions), label)).props.onClick();
  page.scrollY = 640;
  press(shared, 'Copy Link');
  press(shared, 'Save');
  press(shared, 'Report');
  assert.equal(communityPlace().scroll, null);
  press(shared, 'Open in Builder');
  assert.equal(communityPlace().scroll, 640);
  page.scrollY = 1210;
  press(starter, 'Open in Builder');
  assert.equal(communityPlace().scroll, 1210);
  page.scrollY = 77;
  press(shared, 'Compare');
  assert.equal(communityPlace().scroll, 77);
  page.scrollY = 912;
  press(starter, 'Compare');
  assert.equal(communityPlace().scroll, 912);
  // Each still does what it did.
  const starterBuild = FEATURED.find((fb) => fb.name === starter.props.title)!;
  assert.deepEqual(opened, [['open', 'bbbbbbbbbb'], ['starter', starterBuild.id], ['Community', 'Kept Glock'], ['Starter Build', starterBuild.name]]);

  // The rest can't be run without a page, so it is read from the source. The page opens on what was remembered,
  const src = readFileSync('src/CommunityPage.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(src.includes('  const [filter, setFilter] = useState<string>(() => communityPlace().filter);\n'));
  assert.ok(src.includes('  const [sort, setSort] = useState<CommunitySort>(() => communityPlace().sort);\n'));
  assert.ok(src.includes('  const [builds, setBuilds] = useState<CommunityBuild[] | null>(() => communityPlace().builds);\n'));
  assert.ok(src.includes('  const [featured, setFeatured] = useState<CommunityBuild[]>(() => communityPlace().featured);\n'));
  // keeps the lists remembered as they load and change (a list that failed is remembered as not loaded),
  assert.ok(src.includes('  useEffect(() => { rememberCommunity({ builds: error || listFor.current !== `${filter} ${sort}` ? null : builds, featured }); }, [builds, featured, error, filter, sort]);\n'));
  // still asks the service for the list every time it opens, so a build shared since is there,
  assert.ok(src.includes('  }, [filter, sort, attempt]);\n'));
  assert.equal(src.match(/listBuilds\(/g)?.length, 1);
  // and goes back to its place once, when there is one: before the page is painted, so it is never shown at the top first.
  // In a browser that is a layout effect; only where there is no page at all (these tests) is it a plain one, which React asks for.
  assert.ok(src.includes("const useBeforePaint = typeof document === 'undefined' ? useEffect : useLayoutEffect;\n"));
  assert.ok(src.includes('  useBeforePaint(() => { const y = takeCommunityScroll(); if (y !== null) window.scrollTo(0, y); }, []);\n'));
  assert.equal(src.match(/useLayoutEffect/g)?.length, 2, 'the import and the one use');
  assert.equal(src.match(/useBeforePaint/g)?.length, 2);
  assert.equal(src.match(/takeCommunityScroll\(\)/g)?.length, 1 + 1, 'its own definition and the one use');
  assert.equal(src.match(/window\.scrollTo\(/g)?.length, 1);
  assert.equal(src.match(/setFilter\(/g)?.length, 1);
  assert.equal(src.match(/setSort\(/g)?.length, 1);
  // Back comes to the page by the app's hashchange listener, which keeps the place. The app's own links to the page
  // (the header, Community Builds, Browse) start it at the top: they forget the place first.
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(app.includes("    if (r === 'community') rememberCommunity({ scroll: null });\n    setRoute(r);\n    window.scrollTo(0, 0);\n  };\n"));
  assert.ok(app.includes('    const onHash = () => { setRoute(routeFromHash()); window.scrollTo(0, 0); };\n'));
  assert.equal(app.match(/rememberCommunity\(/g)?.length, 1);
});

test('picking the platform already on screen changes nothing: the open saved build and community build stay', () => {
  const { switchPlatform } = Drafts;
  const community = sharedBuild('bbbbbbbbbb', 'ar15', 'Kept AR');
  const d: Draft = { platform: 'ar15', selections: { ar15: { ...baseSelection(ar15), '+barrel': 'own' }, glock9: { slide: 'g19-slide-g5' } }, openSavedId: 'saved-1', community };
  const snapshot = JSON.stringify(d);
  // The same platform: the very same draft comes back.
  assert.equal(switchPlatform(d, 'ar15'), d);
  // Another platform: it shows, with nothing open from My Builds or the Community page; every build in progress is kept.
  const next = switchPlatform(d, 'glock9');
  assert.deepEqual(next, { platform: 'glock9', selections: d.selections, openSavedId: null, community: null });
  assert.equal(next.selections, d.selections);
  assert.equal(switchPlatform(next, 'glock9'), next);
  assert.equal(JSON.stringify(d), snapshot, 'the draft handed in is not changed');
  // With nothing open, the same platform is still the same draft.
  const plain: Draft = { platform: 'ar15', selections: {}, openSavedId: null, community: null };
  assert.equal(switchPlatform(plain, 'ar15'), plain);

  // The app: the home page's tiles and price drops, the builder's Change Platform menu and the owned finder's
  // "switch to that build" all go through it, and nothing else drops the open builds on a platform pick.
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  // The platform already on screen: the same draft comes back and the app sets nothing at all.
  assert.ok(app.includes('  const showPlatform = (id: string) => { const d = switchPlatform(draft, id); if (d === draft) return; setPlatformId(d.platform); setOpenSavedId(d.openSavedId); setCommunityOpen(d.community); };\n'));
  assert.ok(app.includes("onPick={(id, part) => { showPlatform(id); setStartPart(part ?? null); go('build'); }}"));
  assert.ok(app.includes('            setPlatformId={showPlatform}\n'));
  assert.equal(app.match(/switchPlatform\(/g)?.length, 1);
  assert.equal(app.match(/showPlatform\b/g)?.length, 3);
  assert.equal(app.match(/setOpenSavedId\(null\)/g)?.length, 1, 'only deleting the open saved build');
  assert.ok(app.includes('if (id === openSavedId) setOpenSavedId(null);'));
  assert.equal(app.match(/setCommunityOpen\(null\)/g)?.length, 1, 'only an edit to the build');
  assert.ok(app.includes('setSelection={(sel) => { setSelections((s) => ({ ...s, [platformId]: sel })); setCommunityOpen(null); }}'));
  const builder = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.ok(builder.includes('<PlatformMenu current={platform} onPick={(id) => { setPlatformId(id); setOpenSlot(null); }} />'));
  assert.ok(builder.includes('onSwitch={(id) => { setPlatformId(id); setOpenSlot(null); }}'));
  assert.equal(builder.match(/setPlatformId\(/g)?.length, 2);
});

test('the summary starts again on another platform, so its Save and Share forms never carry over', () => {
  // The summary keeps the open form, the typed name and note and a Share error as its own state. Keyed by the platform,
  // React makes a new one when the platform changes; the same platform keeps the one it has.
  const src = readFileSync('src/BuilderPage.tsx', 'utf8').replace(/\r\n/g, '\n');
  const tag = builderSummaryTag(src);
  assert.ok(tag.startsWith('<Summary\n            key={platform.id}\n            platform={platform} '), tag);
  assert.equal(src.match(/key=\{platform\.id\}/g)?.length, 1);
  const page = { startPart: null, setPlatformId: noop, setSelection: noop, startOver: noop, openSaved: null, communityOpen: null,
    onSave: noop, onShare: async () => {}, onCopyLink: noop, onBuyClick: noop, onBrowseFeatured: noop, onCompare: noop };
  const summaryKey = (p: Platform, selection: Selection) => {
    const drawn = treeAfter(Builder.BuilderPage, { ...page, platformId: p.id, selection }).filter((e) => e.type === Summary);
    assert.equal(drawn.length, 1);
    return drawn[0].key;
  };
  for (const p of PLATFORMS) assert.equal(summaryKey(p, baseSelection(p)), p.id);
  assert.equal(new Set(PLATFORMS.map((p) => summaryKey(p, {}))).size, PLATFORMS.length);
  // An edit to the build on the same platform keeps the summary, and with it a form that's open.
  assert.equal(summaryKey(ar15, {}), summaryKey(ar15, presetSelection(ar15, 'premium')));
});

test('a duplicated saved build is as it is today: a new id, "(copy)" on the name, today as its saved date, the original\'s prices', () => {
  // Owner's decision (2026-12-08): Duplicate stays as it is. Pinned as written, since the app can't be pressed here.
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.ok(app.includes('onDuplicate={(s) => setSaved((list) => [{ ...s, id: newId(), name: `${s.name} (copy)`, savedAt: new Date().toISOString() }, ...list])}'));
  assert.equal(app.match(/onDuplicate=/g)?.length, 1);
});

/* ------------------------------------------------------------------ a drawing's scene is built once, not on every redraw */

/** Everything in a scene as text, with each piece's shapes as the markup they draw: two scenes that read the same draw the same. */
const sceneText = (scene: unknown) => JSON.stringify(scene, (_k, v) => (isValidElement(v) ? renderToStaticMarkup(v) : v));
/** The same build made of copies of its parts: equal in every field, but not the catalog's own objects, so no scene kept for the original is used for it. */
const partCopies = (build: ReturnType<typeof toBuild>) => Object.fromEntries(Object.entries(build).map(([slot, p]) => [slot, p && { ...p }]));
/** Every ready-made build the site draws: per platform an empty one, and per platform and model the factory base and the three starter builds. */
const DRAWN_BUILDS: { p: Platform; sel: Selection }[] = PLATFORMS.flatMap((p) => [
  { p, sel: {} },
  ...[p, ...(p.models ?? []).map((m) => ({ ...p, presets: m.presets, base: m.base }))].map((starter) => ({ p, sel: baseSelection(starter) })),
  ...FEATURED.filter((fb) => fb.platform.id === p.id).map((fb) => ({ p, sel: fb.selection })),
]);

test('a drawing from a remembered scene is the same HTML as one drawn from nothing, for every starter build and every platform', () => {
  assert.equal(FEATURED.length, DRAWN_BUILDS.length - PLATFORMS.length - PLATFORMS.reduce((n, p) => n + 1 + (p.models?.length ?? 0), 0));
  assert.ok(FEATURED.every((fb) => PLATFORMS.includes(fb.platform)), 'each starter build is of a listed platform');
  let compared = 0;
  for (const { p, sel } of DRAWN_BUILDS) {
    const what = `${p.id} ${JSON.stringify(sel)}`;
    const build = toBuild(p, sel);
    const place = placementOf(sel);
    const { states } = statesFor(p, build, place);
    const fresh = Drawing.drawScene(p, build, place);
    const kept = Drawing.sceneFor(p, build, place);
    // The same build read again (new objects, the same parts, as every redraw of a card makes them) gets the very scene kept.
    assert.equal(Drawing.sceneFor(p, toBuild(p, sel), placementOf(sel)), kept, what);
    assert.notEqual(kept, fresh);
    assert.equal(sceneText(kept), sceneText(fresh), what);
    // The drawing itself, as a thumbnail, as the builder's full drawing, and with a slot picked: from the kept scene, and
    // from a scene drawn from nothing (the same platform and build as copies, which no kept scene answers for).
    const twin = { ...p };
    const copies = partCopies(build);
    const drawn = (pl: Platform, b: typeof build, more: object) => renderToStaticMarkup(createElement(Drawing.Blueprint, { platform: pl, build: b, place, states, ...more }));
    for (const more of [{ compact: true }, { onPick: noop, onHover: noop, onMove: noop }, { onPick: noop, onHover: noop, onMove: noop, active: p.slots[p.slots.length - 1].id }, { onPick: noop, bigCallouts: true, active: p.slots[0].id }]) {
      const fromKept = drawn(p, build, more);
      assert.equal(Drawing.sceneFor(p, build, place), kept, 'the drawing used the kept scene');
      const fromNothing = drawn(twin, copies, more);
      assert.notEqual(Drawing.sceneFor(twin, copies, place), kept, 'the copies got a scene of their own');
      assert.equal(fromKept, fromNothing, `${what} ${JSON.stringify(more)}`);
      assert.ok(fromKept.startsWith('<svg class="bp'));
      compared += 1;
    }
    // Drawing it changed nothing in the scene kept for next time.
    assert.equal(sceneText(Drawing.sceneFor(p, build, place)), sceneText(fresh), what);
  }
  assert.equal(compared, DRAWN_BUILDS.length * 4);
  assert.ok(DRAWN_BUILDS.length >= PLATFORMS.length * 5);
});

test('changing, removing or moving any one part never shows the drawing of the build before it', () => {
  let changed = 0;
  let tried = 0;
  for (const p of PLATFORMS) {
    for (const [nth, base] of [presetSelection(p, 'value'), baseSelection(p)].entries()) {
      const baseBuild = toBuild(p, base);
      const basePlace = placementOf(base);
      const baseText = sceneText(Drawing.drawScene(p, baseBuild, basePlace));
      // Going back, the build before is read out once per scene object: it stays kept, so that is once, and the test stays quick.
      const read = new WeakMap<object, string>();
      const backText = (scene: object) => read.get(scene) ?? read.set(scene, sceneText(scene)).get(scene)!;
      /** One changed build: its kept scene reads as one drawn from nothing, and going back to the build before it does too. */
      const check = (build: typeof baseBuild, place: typeof basePlace, what: string) => {
        const fresh = sceneText(Drawing.drawScene(p, build, place));
        assert.equal(sceneText(Drawing.sceneFor(p, build, place)), fresh, what);
        assert.equal(backText(Drawing.sceneFor(p, toBuild(p, base), placementOf(base))), baseText, `back from ${what}`);
        tried += 1;
        if (fresh !== baseText) changed += 1;
        return fresh !== baseText;
      };
      let platformChanged = 0;
      for (const slot of p.slots) {
        // Every part the catalog lists for the slot, in place of the one there (or in the empty slot): from the Best Value
        // build, and from the factory build the first and the last listed (the rest would only make the test slower).
        for (const other of listedParts(p, slot.id).filter((_, i, all) => nth === 0 || i === 0 || i === all.length - 1)) {
          if (other === baseBuild[slot.id]) continue;
          if (check({ ...baseBuild, [slot.id]: other }, basePlace, `${p.id} ${slot.id} -> ${other.id}`)) platformChanged += 1;
        }
        // The slot emptied: with the key gone, and with the key kept but nothing in it.
        if (baseBuild[slot.id]) {
          const gone = { ...baseBuild };
          delete gone[slot.id];
          check(gone, basePlace, `${p.id} ${slot.id} removed`);
          check({ ...baseBuild, [slot.id]: undefined }, basePlace, `${p.id} ${slot.id} emptied`);
        }
      }
      assert.ok(platformChanged > 0, `${p.id}: some part changes the drawing`);
      if (p.family !== 'Rifle') continue;
      // A rail accessory put on, then moved along the rail and to another side.
      for (const slot of ['light', 'laser', 'foregrip']) {
        const part = baseBuild[slot] ?? listedParts(p, slot)[0];
        if (!part) continue;
        const withIt = { ...baseBuild, [slot]: part };
        for (const mount of [{ side: 'bottom', at: 2 }, { side: 'bottom', at: 3.5 }, { side: 'top', at: 3.5 }, { side: 'right', at: 1 }] as const)
          check(withIt, { ...basePlace, [slot]: mount }, `${p.id} ${slot} at ${mount.side} ${mount.at}`);
      }
      // Moving one changes the drawing (so the checks above compared different drawings, not one drawing with itself).
      const grip = listedParts(p, 'foregrip')[0];
      if (grip) assert.notEqual(sceneText(Drawing.sceneFor(p, { ...baseBuild, foregrip: grip }, { foregrip: { side: 'bottom', at: 2 } })), sceneText(Drawing.sceneFor(p, { ...baseBuild, foregrip: grip }, { foregrip: { side: 'bottom', at: 3.5 } })));
    }
  }
  assert.ok(tried > 1000, `${tried} changed builds tried`);
  assert.ok(changed > 500, `${changed} of them draw differently`);

  // What is kept is a copy of what was asked for: a build or placement object changed afterwards, in place, is a new question.
  const sel = presetSelection(ar15, 'value');
  const build = toBuild(ar15, sel);
  const grip = listedParts(ar15, 'foregrip')[0];
  build.foregrip = grip;
  const place = { foregrip: { side: 'bottom' as const, at: 2 } };
  const first = Drawing.sceneFor(ar15, build, place);
  place.foregrip.at = 4;
  const moved = Drawing.sceneFor(ar15, build, place);
  assert.notEqual(moved, first);
  assert.equal(sceneText(moved), sceneText(Drawing.drawScene(ar15, build, place)));
  const barrel = listedParts(ar15, 'barrel').find((b) => b !== build.barrel && b.attrs.length !== build.barrel!.attrs.length)!;
  build.barrel = barrel;
  const rebarrelled = Drawing.sceneFor(ar15, build, place);
  assert.notEqual(rebarrelled, moved);
  assert.equal(sceneText(rebarrelled), sceneText(Drawing.drawScene(ar15, build, place)));
  // The same parts on another platform object are another drawing, even under the same id.
  assert.notEqual(Drawing.sceneFor({ ...ar15 }, build, place), rebarrelled);
  // Only a few scenes are kept: one pushed out by others is drawn again, the same.
  const early = Drawing.sceneFor(ar15, toBuild(ar15, sel), placementOf(sel));
  const earlyText = sceneText(early);
  for (const other of PLATFORMS) Drawing.sceneFor(other, toBuild(other, baseSelection(other)), {});
  const later = Drawing.sceneFor(ar15, toBuild(ar15, sel), placementOf(sel));
  assert.notEqual(later, early);
  assert.equal(sceneText(later), earlyText);
});

test('a card or page redrawn around a drawing leaves the drawing alone unless something it shows changed', () => {
  // Every card, Compare and the home page draw through this one piece, which React skips while `sameDrawing` says yes.
  const wrapped = Drawings.Blueprint as unknown as { $$typeof: symbol; compare: unknown };
  assert.equal(wrapped.$$typeof, Symbol.for('react.memo'));
  assert.equal(wrapped.compare, Drawings.sameDrawing);
  const src = readFileSync('src/drawings.tsx', 'utf8');
  assert.ok(src.includes('export const Blueprint = memo(function Blueprint(props: DrawingProps) {'));
  assert.ok(src.includes('}, sameDrawing);'));
  for (const file of ['Compare.tsx', 'HomePage.tsx', 'BuilderPage.tsx']) assert.match(readFileSync(`src/${file}`, 'utf8'), /import \{ Blueprint(, useDrawings)? \} from '\.\/drawings';/, file);
  // A card draws through it too, by way of LazyBlueprint, which hands the drawing to this same piece.
  assert.ok(readFileSync('src/ui.tsx', 'utf8').includes("import { LazyBlueprint } from './drawings';"));
  assert.ok(readFileSync('src/ui.tsx', 'utf8').includes('        <LazyBlueprint platform={platform} build={build} place={place} states={states} compact />'));
  // The scene is built in one place, behind the kept ones; the builder's Spec line and its drawing ask for the same one.
  const bp = readFileSync('src/Blueprint.tsx', 'utf8');
  assert.equal(bp.match(/\bdrawScene\(/g)?.length, 2, 'where it is written and the one place that calls it');
  assert.equal(bp.match(/\b(rifle|pistol)\(platform, /g)?.length, 2, 'the rifle and the pistol drawing are each called in one place');
  assert.ok(bp.includes('  const scene = sceneFor(platform, build, place);'));
  assert.ok(readFileSync('src/BuilderPage.tsx', 'utf8').includes("  const spec = drawings ? drawings.sceneFor(platform, build, place).spec : '';"));

  const same = Drawings.sameDrawing;
  /** A card's drawing as the card asks for it on each redraw: new objects every time. */
  const asked = (p: Platform, sel: Selection, more: object = {}) => {
    const build = toBuild(p, sel);
    const place = placementOf(sel);
    return { platform: p, build, place, states: statesFor(p, build, place).states, compact: true, ...more };
  };
  for (const { p, sel } of DRAWN_BUILDS) assert.equal(same(asked(p, sel), asked(p, sel)), true, `${p.id} ${JSON.stringify(sel)}`);
  let differing = 0;
  for (const p of PLATFORMS) {
    const base = presetSelection(p, 'value');
    const was = asked(p, base);
    for (const slot of p.slots) {
      // Any other part in any one slot is a different drawing to it, whether or not the part looks different.
      for (const other of listedParts(p, slot.id)) {
        if (other.id === base[slot.id]) continue;
        assert.equal(same(was, asked(p, { ...base, [slot.id]: other.id })), false, `${p.id} ${slot.id} -> ${other.id}`);
        assert.equal(same(asked(p, { ...base, [slot.id]: other.id }), was), false);
        differing += 1;
      }
      if (!base[slot.id]) continue;
      const gone = { ...base };
      delete gone[slot.id];
      assert.equal(same(was, asked(p, gone)), false, `${p.id} ${slot.id} removed`);
      assert.equal(same(was, { ...was, build: { ...was.build, [slot.id]: undefined } }), false, `${p.id} ${slot.id} emptied`);
      // The same part as a different object (a catalog built again) is redrawn too.
      assert.equal(same(was, { ...was, build: { ...was.build, [slot.id]: { ...was.build[slot.id]! } } }), false);
    }
    // Another platform, or the same one as a different object.
    assert.equal(same(was, { ...was, platform: { ...p } }), false);
    // A slot's colour (fits, check, conflict) changing, and a state added.
    const firstSlot = p.slots[0].id;
    assert.equal(same(was, { ...was, states: { ...was.states, [firstSlot]: was.states[firstSlot] === 'error' ? 'ok' : 'error' } }), false);
    assert.equal(same(was, { ...was, states: { ...was.states, 'new-slot': 'ok' } }), false);
    assert.equal(same(was, { ...was, states: { ...was.states } }), true);
  }
  assert.ok(differing > 500, `${differing} single-part changes`);
  // Placement: a rail accessory put on, moved, or turned to another side; a placement that reads the same is the same.
  const sel = { ...presetSelection(ar15, 'value'), foregrip: listedParts(ar15, 'foregrip')[0].id };
  const placed = asked(ar15, { ...sel, '@foregrip': 'b20' });
  assert.deepEqual(placed.place, { foregrip: { side: 'bottom', at: 2 } });
  assert.equal(same(placed, asked(ar15, { ...sel, '@foregrip': 'b20' })), true);
  assert.equal(same(placed, asked(ar15, { ...sel, '@foregrip': 'b35' })), false);
  assert.equal(same(placed, asked(ar15, sel)), false);
  assert.equal(same(asked(ar15, sel), placed), false);
  assert.equal(same(placed, { ...placed, place: { foregrip: { side: 'top', at: 2 } } }), false);
  assert.equal(same(placed, { ...placed, place: undefined }), false);
  assert.equal(same({ ...placed, place: undefined }, { ...placed, place: undefined }), true);
  // Everything else the drawing is handed must be the very same thing: the slot picked, each handler, thumbnail or full, larger callouts.
  const full = { ...asked(ar15, sel), compact: undefined, active: 'barrel', onPick: noop, onHover: noop, onMove: noop, bigCallouts: false };
  assert.equal(same(full, { ...full }), true);
  for (const change of [{ active: 'stock' }, { active: null }, { onPick: () => {} }, { onHover: () => {} }, { onMove: () => {} }, { compact: true }, { bigCallouts: true }, { somethingNew: 1 }])
    assert.equal(same(full, { ...full, ...change }), false, JSON.stringify(Object.keys(change)));
  assert.equal(same({ ...full, somethingNew: 1 } as typeof full, full), false, 'a prop taken away');
});

/* ------------------------------------------------------------------ drawing size */

/** One part put in its platform's factory build: its own slot's pieces as markup, and the builder's full drawing. */
const drawnPart = (p: Platform, slot: string, id: string) => {
  const sel = { ...baseSelection(p), [slot]: id };
  const build = toBuild(p, sel);
  const place = placementOf(sel);
  const own = Drawing.drawScene(p, build, place).pieces.filter((pc) => pc.slot === slot).map((pc) => renderToStaticMarkup(createElement(Fragment, null, pc.el)));
  const svg = renderToStaticMarkup(createElement(Drawing.Blueprint, { platform: p, build, place, states: statesFor(p, build, place).states, onPick: noop }));
  return { own, svg };
};
/** The Sig grip modules traced with their photo's front face: the frame is cut back to that face, which takes many points. */
const FRONT_MODULES = { wilson365: ['p365', 'p365-grip-wilson'], wilson: ['p320', 'p-grip-wilson'], axg: ['p320', 'p-grip-axg'], sub: ['p320', 'p-grip-sub'] } as const;
/** Points in each front module's drawn outline, in its factory build, at OUTLINE_TOL. */
const FRONT_OUTLINE_POINTS: Record<keyof typeof FRONT_MODULES, number> = { wilson365: 177, wilson: 183, axg: 142, sub: 75 };
/** Measured 2026-12-10 after the front modules' outlines were simplified: the biggest path among a part's own slot pieces was
 *  the P320 X-Carry module's outline (24.9 KB), the biggest drawing the AR-15 with the MOE SL stock (103 KB). A drawing that
 *  outgrows these draws slowly on a phone. Only the part's own slot pieces count toward OUTLINE_MAX: a path drawn outside them
 *  (some are bigger than OUTLINE_MAX) is checked through the whole drawing's limit only. */
const OUTLINE_MAX = 40_000;
const DRAWING_MAX = 120_000;

test("every part draws within the size budget: the biggest path among its own slot's pieces, and the whole builder drawing", () => {
  const over: string[] = [];
  let parts = 0;
  const seen = new Set<string>();
  for (const p of PLATFORMS) for (const slot of p.slots) for (const pt of listedParts(p, slot.id)) {
    const { own, svg } = drawnPart(p, slot.id, pt.id);
    const outline = Math.max(0, ...own.flatMap((html) => [...html.matchAll(/ d="([^"]*)"/g)].map((m) => m[1].length)));
    if (outline > OUTLINE_MAX) over.push(`${p.id} ${pt.id}: biggest path ${outline} B`);
    if (svg.length > DRAWING_MAX) over.push(`${p.id} ${pt.id}: drawing ${svg.length} B`);
    seen.add(`${p.id} ${pt.id}`);
    parts += 1;
  }
  assert.deepEqual(over, []);
  assert.ok(parts > 600, `${parts} parts drawn`);
  for (const [pid, id] of Object.values(FRONT_MODULES)) assert.ok(seen.has(`${pid} ${id}`), `${id} is among them`);
});

/** Distance from (x, y) to the closed polyline q (x, y pairs). */
const toRing = (x: number, y: number, q: number[]) => {
  let best = Infinity;
  for (let i = 0; i < q.length; i += 2) {
    const ax = q[i], ay = q[i + 1], bx = q[(i + 2) % q.length], by = q[(i + 3) % q.length];
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L)) : 0;
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
  }
  return best;
};
/** The farthest any point of `pts` lies from the line through `kept` (closed or open). */
const drift = (pts: number[], kept: number[], closed: boolean) => {
  const line = closed ? kept : [...kept, ...kept.slice().reverse().flatMap((_, i, a) => (i % 2 ? [] : [a[i + 1], a[i]]))];
  let w = 0;
  for (let i = 0; i < pts.length; i += 2) w = Math.max(w, toRing(pts[i], pts[i + 1], line));
  return w;
};

test('simplify keeps the end points, drops points in line and stays within its tolerance', () => {
  const { simplify } = Drawing;
  // Fewer than three points, or none: handed back as they are.
  for (const tiny of [[], [1, 2], [1, 2, 3, 4]]) {
    assert.deepEqual(simplify(tiny, 0.001), tiny);
    assert.deepEqual(simplify(tiny, 0.001, false), tiny);
  }
  // Points in line go; an open line keeps both ends.
  assert.deepEqual(simplify([0, 0, 1, 1, 2, 2, 3, 3], 0.001, false), [0, 0, 3, 3]);
  assert.deepEqual(simplify([0, 0, 1, 0.0009, 2, 0], 0.001, false), [0, 0, 2, 0]);
  // A point just past the tolerance stays.
  assert.deepEqual(simplify([0, 0, 1, 0.0011, 2, 0], 0.001, false), [0, 0, 1, 0.0011, 2, 0]);
  // Distance is to the segment kept, not the line through it: a point beyond its end, in line with it, stays.
  assert.deepEqual(simplify([0, 0, 4, 0, 1, 0], 0.001, false), [0, 0, 4, 0, 1, 0]);
  assert.deepEqual(simplify([0, 0, 2, 0, -1, 0, 3, 0], 0.001, false), [0, 0, 2, 0, -1, 0, 3, 0]);
  // A closed outline: the points along each side of a square go, the corners stay, in their order from the first point.
  assert.deepEqual(simplify([0, 0, 1, 0, 2, 0, 2, 1, 2, 2, 1, 2, 0, 2, 0, 1], 0.001), [0, 0, 2, 0, 2, 2, 0, 2]);
  // The closing side counts: (0, 1) lies on it when the outline is closed, but ends the line when it is open.
  assert.deepEqual(simplify([0, 0, 2, 0, 2, 2, 0, 2, 0, 1], 0.001), [0, 0, 2, 0, 2, 2, 0, 2]);
  assert.deepEqual(simplify([0, 0, 2, 0, 2, 2, 0, 2, 0, 1], 0.001, false), [0, 0, 2, 0, 2, 2, 0, 2, 0, 1]);
  // A closed outline starting mid-side keeps its first point, and every corner.
  const mid = simplify([1, 0, 1.5, 0, 2, 0, 2, 2, 0, 2, 0, 0, 0.5, 0], 0.001);
  assert.deepEqual(mid, [1, 0, 2, 0, 2, 2, 0, 2, 0, 0]);
  // A wavy closed outline at three tolerances: every point within the tolerance, fewer points as it grows, and the input untouched.
  const wave = Array.from({ length: 400 }, (_, i) => { const a = (2 * Math.PI * i) / 400, r = 1 + 0.05 * Math.sin(7 * a); return [r * Math.cos(a), r * Math.sin(a)]; }).flat();
  const copy = wave.slice();
  let last = Infinity;
  for (const tol of [0.0001, 0.001, 0.01, 0.1]) {
    const s = simplify(wave, tol);
    assert.ok(drift(wave, s, true) <= tol + 1e-12, `tolerance ${tol}`);
    assert.ok(s.length < wave.length && s.length <= last && s.length >= 6, `${tol}: ${s.length / 2} points`);
    // Every point kept is one of the outline's own, in order.
    let at = -1;
    for (let i = 0; i < s.length; i += 2) { const j = wave.findIndex((v, k) => !(k % 2) && k > at && v === s[i] && wave[k + 1] === s[i + 1]); assert.ok(j > at); at = j; }
    last = s.length;
  }
  assert.deepEqual(wave, copy);
  // The same, open: both ends kept.
  const open = simplify(wave, 0.01, false);
  assert.deepEqual([open[0], open[1], open[open.length - 2], open[open.length - 1]], [wave[0], wave[1], wave[wave.length - 2], wave[wave.length - 1]]);
  assert.ok(drift(wave, open, false) <= 0.01 + 1e-12);
  // Every point the same: nothing to keep but the first.
  assert.deepEqual(simplify([1, 1, 1, 1, 1, 1, 1, 1], 0.001), [1, 1]);
});

test('the front-faced Sig grip modules draw a simplified outline no more than 0.001" off the smoothed one', () => {
  assert.equal(Drawing.OUTLINE_TOL, 0.001);
  for (const key of Object.keys(FRONT_MODULES) as (keyof typeof FRONT_MODULES)[]) {
    const ph = SIG_MODULE_PHOTOS[key];
    assert.ok(ph.front, key);
    // As the drawing makes it: the frame's front moved with the face (by however much the slide's nose asks), cut back to the face.
    for (const shift of [0, -0.05, 0.05]) {
      const face = ph.front!.map((v, i) => (i % 2 ? v : v + shift));
      const frame = ph.frame.map((v, i) => (i % 2 || v < ph.front![0] - 0.6 ? v : v + shift));
      const smoothed = Drawing.smoothPoly(Drawing.clipToFace(frame, face));
      const drawn = Drawing.simplify(smoothed, Drawing.OUTLINE_TOL);
      const w = drift(smoothed, drawn, true);
      assert.ok(w <= Drawing.OUTLINE_TOL + 1e-9, `${key} ${shift}: ${w}`);
      assert.ok(drawn.length * 4 < smoothed.length, `${key}: ${smoothed.length / 2} -> ${drawn.length / 2} points`);
    }
    // And the drawing uses it: the module's outline in the builder is the simplified one's size, not the smoothed one's.
    const [pid, id] = FRONT_MODULES[key];
    const frameD = drawnPart(platform(pid), 'grip', id).own.join('').match(/ d="([^"]*)"/)![1];
    assert.ok(frameD.length < OUTLINE_MAX, `${id}: ${frameD.length} B`);
    // The outline drawn (the frame path's first subpath; the trigger guard's opening follows it) has the points simplify
    // gives at OUTLINE_TOL, counted 2026-12-10: a looser tolerance in the drawing drops points, a tighter one adds them.
    const outline = frameD.slice(0, frameD.indexOf('Z'));
    assert.equal(outline.match(/[ML]/g)!.length, FRONT_OUTLINE_POINTS[key], `${id} outline points`);
  }
});

test('outlines other than the front-faced modules draw exactly as before they were simplified', () => {
  // Hashes of each part's own pieces, drawn in its factory build, taken from main (299c51a) before the change. A deliberate
  // change to one of these drawings updates its hash here.
  const PINNED: [string, string, string, string][] = [
    ['glock9', 'frame', 'g19-frame-g3', '03acd1ab1fc95bc681a1e9e209f1630b77dd951d61beb9c12f54b59710444910'],
    ['p320', 'grip', 'p-grip-xfull', '8ff523096a80b81c9876e4528522a5d2b8f40440d0c65f92b3f44531cd959b0e'],
    ['p320', 'grip', 'p-grip-compact', 'f18cdcaa87cf4a9a40ea7464774287ee6bcc0b3b3349250d519c7a78e225c287'],
    ['p365', 'grip', 'p365-grip-xl', '3992313060046e3135564c377fae61c7f97e507c5c7f8cff5ce77ef95ec5dc4c'],
    ['ar15', 'stock', 'ar-stock-moesl', 'c104b486b855846080bc0330218e938a74b1b98e12249d8d325b7f23d49734fe'],
  ];
  for (const [pid, slot, id, hash] of PINNED) {
    const { own } = drawnPart(platform(pid), slot, id);
    assert.equal(own.length, 1, id);
    assert.equal(createHash('sha256').update(own.join('\n')).digest('hex'), hash, id);
  }
});

/* ------------------------------------------------------------------ store link names (PR C, 2026-12-10) */

/** The screen-reader-only words at the end of every store link, exactly as drawn (the app's and the pages' .sr class). */
const NEW_TAB_SR = '<span class="sr"> (opens in a new tab)</span>';

test('a store link goes to the store search when its offer has no product page; one helper decides, and the wording is owner-approved', () => {
  const isSearch = Retailers.isSearchLink;
  assert.equal(typeof isSearch, 'function');
  assert.equal(isSearch({ retailer: 'BRN' }), true, 'a known store, no product page');
  assert.equal(isSearch({ retailer: 'BRN', url: 'https://www.brownells.com/p/test' }), false, 'a product page');
  assert.equal(isSearch({ retailer: 'NOPE' }), false, 'an unknown store has no link at all');
  assert.equal(isSearch({ retailer: 'NOPE', url: 'https://example.com/p/test' }), false, 'an unknown store with a page still has no link');
  // On every real offer it says exactly whether buyUrl goes to the store's search for the part.
  let search = 0, product = 0;
  for (const p of Object.values(PLATFORMS)) for (const x of p.parts) for (const o of x.offers) {
    const name = `${x.brand} ${x.name}`;
    const href = buyUrl(o, name);
    assert.equal(isSearch(o), href !== undefined && href === tagged(offerUrl(o.retailer, name)!), `${x.id} ${o.retailer}`);
    if (href) isSearch(o) ? search++ : product++;
  }
  assert.ok(search > 0 && product > 0, `${search} search, ${product} product`);
  // The words: owner-approved constants (2026-12-10), the picker's existing "Search" among them.
  assert.equal(Retailers.SEARCH_WORD, 'Search');
  assert.equal(Retailers.NEW_TAB_NOTE, '(opens in a new tab)');
  const src = readFileSync('src/data/retailers.ts', 'utf8');
  assert.match(src, /\/\*\* Owner-approved wording \(2026-12-10\)\. \*\/\r?\nexport const SEARCH_WORD = 'Search';/);
  assert.match(src, /\/\*\* Owner-approved wording \(2026-12-10\)\. \*\/\r?\nexport const NEW_TAB_NOTE = '\(opens in a new tab\)';/);
  // A link's visible store name: "Search <store>" for a search, the name alone for a product page or a store with no link.
  const text = Retailers.storeLinkText;
  assert.equal(text({ retailer: 'BRN' }, 'Brownells'), 'Search Brownells');
  assert.equal(text({ retailer: 'KYG' }, 'KYGunCo'), 'Search KYGunCo');
  assert.equal(text({ retailer: 'BRN', url: 'https://www.brownells.com/p/test' }, 'Brownells'), 'Brownells');
  assert.equal(text({ retailer: 'NOPE' }, 'NOPE'), 'NOPE');
});

test('the builder rows, Where to Buy and the carts say Search <store> for a search link, and every store link says it opens a new tab', () => {
  const { platform, sel, at } = whereToBuyFixture();
  const build = toBuild(platform, sel);
  const { issues, states } = statesFor(platform, build);
  const list = strip(renderToStaticMarkup(createElement(PartsList, { platform, build, issues, states, hover: null, onHover: noop, onOpen: noop, onRemove: noop, mounts: {}, onMount: noop, owned: ownedOf(sel), onToggleOwn: noop, onBuyClick: noop })));
  const card = strip(summaryHtml(platform, sel)).match(/<section class="card where-to-buy">.*?<\/section>/)![0];
  const href = (slot: string) => amp(buyUrl(bestOffer(at(slot))!, `${at(slot).brand} ${at(slot).name}`)!);
  // The trigger has its own product page: the store name as before, then the screen-reader words.
  const product = `<a href="${href('trigger')}" target="_blank" rel="sponsored noopener">Faxon Firearms<span aria-hidden="true"> ↗</span>${NEW_TAB_SR}</a>`;
  // The barrel's link is Brownells' search for it.
  const search = `<a href="${href('barrel')}" target="_blank" rel="sponsored noopener">Search Brownells<span aria-hidden="true"> ↗</span>${NEW_TAB_SR}</a>`;
  for (const [name, html] of [['parts list', list], ['Where to Buy', card]]) {
    assert.ok(html.includes(product), `${name}: ${html}`);
    assert.ok(html.includes(search), `${name}: ${html}`);
    // Every link there ends with the words, once.
    assert.equal(html.split('<a ').length - 1, html.split(`${NEW_TAB_SR}</a>`).length - 1, name);
    assert.equal(html.split(NEW_TAB_SR).length, html.split('<a ').length, name);
  }
  // An opened one-store cart names the part, not the store, and keeps doing so; its links say they open a new tab.
  const carts = singleRetailerCarts(BuyList.buyRows(platform, build, ownedOf(sel)).map((r: { part: Part }) => r.part));
  for (const c of carts) {
    const detail = strip(renderToStaticMarkup(createElement(Builder.CartParts, { platform, cart: c, onBuyClick: noop })));
    const links = [...detail.matchAll(/<a [^>]*>(.*?)<\/a>/g)].map((m) => m[1]);
    assert.deepEqual(links, knownRetailer(c.retailer) ? c.items.map((i) => `${i.part.brand} ${i.part.name}<span aria-hidden="true"> ↗</span>${NEW_TAB_SR}`) : [], c.retailer);
  }
  assert.ok(carts.some((c) => c.retailer === 'BRN' && c.items.length === 2));
  // The copied parts list has no links and stays as it was.
  const copied = BuyList.partsListText(platform, build, ownedOf(sel), issues);
  assert.ok(copied.includes('Barrel: Acme Test barrel, $90.00 at Brownells (Estimate)'), copied);
  assert.doesNotMatch(copied, /Search|opens in a new tab/);
  // One StoreLink draws all three, from the shared helper and the one screen-reader piece.
  const src = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.ok(src.includes('  const text = children ?? storeLinkText(offer, retailerName(offer.retailer));'));
  assert.ok(src.includes('  return href ? <a href={href} target="_blank" rel="sponsored noopener" onClick={onBuyClick}>{text}<NewTabArrow /><NewTabNote /></a> : <>{text}</>;'));
  assert.ok(readFileSync('src/ui.tsx', 'utf8').includes('  return <span className="sr">{` ${NEW_TAB_NOTE}`}</span>;'));
});

test('a real build: every store link in the parts list and summary says Search <store> exactly when it goes to a search', () => {
  const sel = baseSelection(ar15);
  const build = toBuild(ar15, sel);
  const { issues, states } = statesFor(ar15, build);
  const list = strip(renderToStaticMarkup(createElement(PartsList, { platform: ar15, build, issues, states, hover: null, onHover: noop, onOpen: noop, onRemove: noop, mounts: {}, onMount: noop, owned: ownedOf(sel), onToggleOwn: noop, onBuyClick: noop })));
  const card = strip(summaryHtml(ar15, sel)).match(/<section class="card where-to-buy">.*?<\/section>/)![0];
  const rows = BuyList.buyRows(ar15, build, ownedOf(sel)).filter((r: { offer?: Offer }) => r.offer);
  assert.ok(rows.length > 0);
  for (const r of rows as { part: Part; offer: Offer }[]) {
    const want = `<a href="${amp(buyUrl(r.offer, `${r.part.brand} ${r.part.name}`)!)}" target="_blank" rel="sponsored noopener">${r.offer.url ? '' : 'Search '}${retailerName(r.offer.retailer)}<span aria-hidden="true"> ↗</span>${NEW_TAB_SR}</a>`;
    assert.ok(list.includes(want), r.part.id);
    assert.ok(card.includes(want), r.part.id);
  }
  for (const html of [list, card]) assert.equal(html.split('<a ').length, html.split(`${NEW_TAB_SR}</a>`).length);
});

test("the picker's table keeps View and Search, and its store links say they open a new tab", () => {
  const real = part(ar15, 'ar-mz-vg6');
  const at = '2026-10-30T08:00:00Z';
  const two: Part = { ...real, offers: [{ retailer: 'FAX', price: 100, inStock: true, checkedAt: at, url: 'https://faxonfirearms.com/p/test-brake' }, { retailer: 'BRN', price: 110, inStock: true }, { retailer: 'NOPE', price: 120, inStock: true }] };
  const html = renderToStaticMarkup(createElement(Candidate, { part: two, open: true, issues: [], sev: 'ok', selected: false, owned: false, onChoose: () => {}, onBuyClick: () => {} }));
  const cells = [...html.matchAll(/<td class="num">(<a [^>]*>.*?<\/a>)?<\/td>/g)].map((m) => m[1] ?? '');
  assert.deepEqual(cells, [
    `<a href="${amp(buyUrl(two.offers[0], `${two.brand} ${two.name}`)!)}" target="_blank" rel="sponsored noopener">View<span aria-hidden="true"> ↗</span>${NEW_TAB_SR}</a>`,
    `<a href="${amp(buyUrl(two.offers[1], `${two.brand} ${two.name}`)!)}" target="_blank" rel="sponsored noopener">Search<span aria-hidden="true"> ↗</span>${NEW_TAB_SR}</a>`,
    '',
  ]);
  // The same helper and word as the builder's links, and the one screen-reader piece.
  const src = readFileSync('src/Picker.tsx', 'utf8');
  assert.ok(src.includes('<a href={href} target="_blank" rel="sponsored noopener" onClick={onBuyClick}>{isSearchLink(o) ? SEARCH_WORD : \'View\'}<NewTabArrow /><NewTabNote /></a>'));
  assert.doesNotMatch(src, /o\.url \?/);
});

test('the platform pages say Search <store> for a search link, every store link there says it opens a new tab, and the pages carry .sr', () => {
  // A made-up part on each kind of link, exactly.
  const real = part(ar15, 'ar-mz-vg6');
  const searchPart: Part = { ...real, offers: [{ retailer: 'BRN', price: 90, inStock: true }] };
  const productPart: Part = { ...real, offers: [{ retailer: 'FAX', price: 100, inStock: true, checkedAt: '2026-10-30T08:00:00Z', url: 'https://faxonfirearms.com/p/test-brake' }] };
  const href = (x: Part) => amp(buyUrl(x.offers[0], `${x.brand} ${x.name}`)!);
  assert.equal(priceHtml(searchPart), `<p class="price"><b>$90.00</b> at <a href="${href(searchPart)}" rel="sponsored nofollow noopener" target="_blank">Search Brownells${NEW_TAB_SR}</a> <span class="muted">(estimate)</span></p>`);
  assert.equal(priceHtml(productPart), `<p class="price"><b>$100.00</b> at <a href="${href(productPart)}" rel="sponsored nofollow noopener" target="_blank">Faxon Firearms${NEW_TAB_SR}</a> <span class="muted">(checked Oct 30, 2026)</span></p>`);
  // Every real priced part on every platform page.
  for (const v of PAGE_VIEWS) for (const x of v.parts) {
    const o = bestOffer(x);
    if (!o) continue;
    // The pages escape the name (Smith &amp; Wesson).
    assert.ok(priceHtml(x).includes(`>${o.url ? '' : 'Search '}${amp(retailerName(o.retailer))}${NEW_TAB_SR}</a> `), x.id);
  }
  // Every store link on the real pages ends with the words, and the pages' own CSS hides them the way the app's .sr does.
  const appSr = readFileSync('src/styles.css', 'utf8').match(/^\.sr \{ (.*) \}$/m)![1].replace(/: /g, ':').replace(/; /g, ';').replace(/;$/, '');
  for (const v of PAGE_VIEWS) {
    const page = platformPage(v);
    const links = [...page.matchAll(/<a [^>]*rel="sponsored nofollow noopener"[^>]*>(.*?)<\/a>/g)].map((m) => m[1]);
    assert.ok(links.length > 0, v.pageId);
    for (const l of links) assert.ok(l.endsWith(NEW_TAB_SR), `${v.pageId}: ${l}`);
    assert.ok(page.includes(`\n.sr{${appSr}}\n`), v.pageId);
  }
  assert.ok(readFileSync('src/guides/render.ts', 'utf8').includes('const at = href ? `<a href="${esc(href)}" rel="sponsored nofollow noopener" target="_blank">${esc(storeLinkText(o, store))}<span class="sr"> ${NEW_TAB_NOTE}</span></a>` : esc(store);'));
});

test('every new-tab store link under src/ carries the screen-reader words; Compare has no store links', () => {
  for (const f of ['src/BuilderPage.tsx', 'src/Picker.tsx']) {
    const s = readFileSync(f, 'utf8');
    const store = [...s.matchAll(/<a [^>]*rel="sponsored[^"]*"[^>]*>.*?<\/a>/g)].map((m) => m[0]);
    assert.equal(store.length, 1, f);
    for (const a of store) assert.ok(a.includes('<NewTabNote />'), `${f}: ${a}`);
  }
  const render = readFileSync('src/guides/render.ts', 'utf8');
  const pageLinks = [...render.matchAll(/<a [^>]*rel="sponsored[^"]*"[^>]*>.*?<\/a>/g)].map((m) => m[0]);
  assert.equal(pageLinks.length, 1);
  assert.ok(pageLinks[0].includes('<span class="sr"> ${NEW_TAB_NOTE}</span>'));
  assert.doesNotMatch(readFileSync('src/Compare.tsx', 'utf8'), /target="_blank"|rel="sponsored/);
  // The words are written once, in the constant (App.tsx has the phrase only in a comment about header links).
  for (const f of readdirSync('src', { recursive: true }).map(String).filter((n) => /\.(tsx?|css)$/.test(n))) {
    const n = (readFileSync(`src/${f}`, 'utf8').match(/\(opens in a new tab\)/gi) ?? []).length;
    assert.equal(n, f.replace(/\\/g, '/') === 'data/retailers.ts' ? 1 : 0, f);
  }
  assert.ok(readFileSync('src/App.tsx', 'utf8').includes('/** A header link to one of the app\'s pages: a real link, so it opens in a new tab like any other.'));
});

/* ------------------------------------------------------------------ named actions: repeated buttons point at their card's or part's title */

/** Each build card on a drawn page: the id naming it, its title's id and whether code can focus it, and its action buttons. */
const drawnCards = (html: string) => [...html.matchAll(/<article class="build-card card[^"]*"([^>]*)>(.*?)<\/article>/g)].map(([, attrs, body]) => {
  const h3 = body.match(/<h3([^>]*)>/)![1];
  const foot = body.slice(body.indexOf('<div class="build-card-actions">'));
  return {
    labelledby: attrs.match(/ aria-labelledby="([^"]*)"/)?.[1],
    titleId: h3.match(/ id="([^"]*)"/)?.[1],
    focusable: / tabindex="-1"/.test(h3),
    actions: [...foot.matchAll(/<button([^>]*)>(.*?)<\/button>/g)].map(([, a, text]) => ({
      text: text.replace(/<[^>]+>/g, ''), describedby: a.match(/ aria-describedby="([^"]*)"/)?.[1], id: a.match(/ id="([^"]*)"/)?.[1],
    })),
  };
});
/** Every title id is written once on the page, is a plain id, and no two are the same. */
function titleIdsUnique(html: string, idsOf: (string | undefined)[]) {
  const titleIds = idsOf.map((id) => { assert.ok(id, 'has a title id'); return id!; });
  assert.equal(new Set(titleIds).size, titleIds.length, 'unique');
  for (const id of titleIds) {
    assert.match(id, /^[A-Za-z][A-Za-z0-9_-]*$/, id);
    assert.equal(html.split(` id="${id}"`).length - 1, 1, `${id} written once`);
  }
}
/** A button's words, as React was handed them. */
const buttonText = (e: ReactElement) => [e.props.children].flat().join('');
const buttonsIn = (tree: ReactElement[], label: string) => tree.filter((e) => e.type === 'button' && buttonText(e) === label);
const onlyOne = <T,>(list: T[], what = '') => { assert.equal(list.length, 1, what); return list[0]; };

test('a title id is the list\'s name and the item\'s id, kept to letters, digits, _ and -', () => {
  assert.equal(titleId('saved', 'k3x9a1b2'), 'saved-title-k3x9a1b2');
  assert.equal(titleId('shared', 'a b"c<d'), 'shared-title-a_b_c_d');
  assert.notEqual(titleId('featured', 'x'), titleId('shared', 'x'));
});

test('after a card is removed, focus goes to the next card, the one before it when it was last, or nowhere (the heading) when none are left', () => {
  assert.equal(nextFocus(['a', 'b', 'c'], 'b'), 'c', 'middle: the next');
  assert.equal(nextFocus(['a', 'b', 'c'], 'a'), 'b', 'first: the next');
  assert.equal(nextFocus(['a', 'b', 'c'], 'c'), 'b', 'last: the one before');
  assert.equal(nextFocus(['a'], 'a'), null, 'only: none');
  assert.equal(nextFocus([], 'a'), null);
  assert.equal(nextFocus(['a', 'b'], 'zz'), null, 'not in the list');
  // Moving focus to an id later: the first of the ids whose element is on the page is focused; nothing when none is.
  const focused: string[] = [];
  const doc = { getElementById: (id: string) => (id.startsWith('there') ? { focus: () => focused.push(id) } : null) };
  focusById(doc as never, ['there']);
  focusById(doc as never, ['gone']);
  focusById(doc as never, ['gone', 'there-heading']);
  focusById(doc as never, ['there-title', 'there-heading']);
  focusById(doc as never, []);
  assert.deepEqual(focused, ['there', 'there-heading', 'there-title']);
  // After a slow answer, focus moves only if it is on nothing or still inside the card.
  const body = { tag: 'body' };
  const inCard = { tag: 'cancel' };
  const elsewhere = { tag: 'header link' };
  const card = { contains: (el: unknown) => el === inCard };
  const page = (activeElement: unknown, titled = true) => ({ activeElement, body, getElementById: (id: string) => (titled && id === 'shared-title-a' ? { closest: (sel: string) => (sel === 'article' ? card : null) } : null) });
  assert.equal(focusFree(page(body) as never, 'shared-title-a'), true, 'on nothing');
  assert.equal(focusFree(page(null) as never, 'shared-title-a'), true, 'on nothing at all');
  assert.equal(focusFree(page(inCard) as never, 'shared-title-a'), true, 'still in the card');
  assert.equal(focusFree(page(elsewhere) as never, 'shared-title-a'), false, 'moved on');
  assert.equal(focusFree(page(inCard, false) as never, 'shared-title-a'), false, 'the card is gone and focus is somewhere');
  const ui = readFileSync('src/ui.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(ui.includes('  useEffect(() => { if (target === null) return; focusById(document, target); setTarget(null); }, [target]);\n'));
});

const savedProps = (saved: SavedBuild[], over: Partial<Parameters<typeof SavedPage>[0]> = {}) => ({
  saved, alerts: null, onOpen: noop, onRename: noop, onDuplicate: noop, onDelete: noop, onCopyLink: noop, onCompare: noop, onCompareAll: noop, onStart: noop, onBrowse: noop, ...over,
});

test('each saved build card is named by its title, and all six of its buttons point at that title', () => {
  const saved = [tabBuild('a1', 'First'), tabBuild('b2', 'Second'), tabBuild('odd id/3', 'Third')];
  const html = strip(renderToStaticMarkup(createElement(SavedPage, savedProps(saved))));
  const cards = drawnCards(html);
  assert.equal(cards.length, 3);
  cards.forEach((c, n) => {
    assert.equal(c.titleId, titleId('saved', saved[n].id));
    assert.equal(c.labelledby, c.titleId, 'the card is named by its title');
    assert.ok(c.focusable, 'code can focus the title (after a delete)');
    assert.deepEqual(c.actions.map((a) => a.text), ['Open', 'Copy Link', 'Rename', 'Compare', 'Duplicate', 'Delete']);
    for (const a of c.actions) assert.equal(a.describedby, c.titleId, a.text);
    // Rename has an id of its own, so focus can come back to it.
    assert.equal(c.actions[2].id, `${c.titleId}-rename`);
    // So does Delete, for when Keep is pressed.
    assert.equal(c.actions[5].id, `${c.titleId}-delete`);
  });
  titleIdsUnique(html, cards.map((c) => c.titleId));
  assert.ok(html.includes(`<h3 id="${titleId('saved', 'a1')}" tabindex="-1">First</h3>`));
  // The list's heading takes focus from code when the last card goes.
  assert.ok(html.includes(`<h1 id="${SavedView.SAVED_HEADING_ID}" tabindex="-1">Your Saved Builds</h1>`));
  assert.equal(SavedView.SAVED_HEADING_ID, 'saved-heading');
  // No words were added: the same buttons say the same things, and no aria-label was written.
  assert.doesNotMatch(readFileSync('src/SavedPage.tsx', 'utf8'), /aria-label=/);
});

test('Delete asks with the focus on Keep, both buttons pointing at the build\'s title; Delete then sends focus to the next card, and Rename back to its button', () => {
  const saved = [tabBuild('a1', 'First'), tabBuild('b2', 'Second'), tabBuild('c3', 'Third')];
  const deleted: string[] = [];
  const props = savedProps(saved, { onDelete: (id: string) => deleted.push(id) });
  const cardsOf = (tree: ReactElement[]) => tree.filter((e) => e.type === BuildCard);
  const press = (n: number, label: string) => (tree: ReactElement[]) => onlyOne(buttonsIn(elementsIn(cardsOf(tree)[n].props.actions), label), label).props.onClick();
  const tree = treeAfter(SavedPage, props, [press(1, 'Delete')]);
  const cards = cardsOf(tree);
  cards.forEach((c, n) => assert.equal(c.props.titleId, titleId('saved', saved[n].id)));
  const asking = elementsIn(cards[1].props.actions).filter((e) => e.type === 'button');
  assert.deepEqual(asking.map(buttonText), ['Delete', 'Keep']);
  const [del, keep] = asking;
  assert.equal(keep.props.autoFocus, true, 'the safe choice has the focus');
  assert.ok(!del.props.autoFocus);
  for (const b of asking) assert.equal(b.props['aria-describedby'], titleId('saved', 'b2'));
  // The other cards are as they were.
  assert.deepEqual(elementsIn(cards[0].props.actions).filter((e) => e.type === 'button').map(buttonText), ['Open', 'Copy Link', 'Rename', 'Compare', 'Duplicate', 'Delete']);
  // Deleting still deletes.
  treeAfter(SavedPage, props, [press(1, 'Delete'), press(1, 'Delete')]);
  assert.deepEqual(deleted, ['b2']);
  // Where focus goes runs in an effect, so it is read from the source: the next card's title (nextFocus), or the heading.
  const src = readFileSync('src/SavedPage.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(src.includes('const next = nextFocus(saved.map((x) => x.id), s.id);'));
  assert.ok(src.includes('focusLater(next === null ? [SAVED_HEADING_ID] : [titleId(\'saved\', next), SAVED_HEADING_ID]);'));
  // Keep hands focus back to the card's Delete button (its title if that has gone).
  assert.ok(src.includes('autoFocus onClick={() => { setConfirmDelete(null); focusLater([deleteId(s.id), tid]); }}>Keep</button>'));
  assert.equal(src.match(/setConfirmDelete\(null\)/g)?.length, 2);
  // Rename, saved or left empty (which keeps the old name), hands focus back to the card's Rename button, or its title.
  assert.ok(src.includes('setRenaming(null); focusLater([renameId(s.id), tid]); }}>'));
  assert.equal(src.match(/setRenaming\(null\)/g)?.length, 2, 'Save, and Escape (PR 1 unsaved changes)');
});

test('community and starter cards are named by their titles, and their buttons point at them; a build in both lists gets two ids', () => {
  const both = sharedBuild('aaaaaaaaaa', 'ar15', 'In Both');
  const featuredOnly = sharedBuild('bbbbbbbbbb', 'glock9', 'Featured Only');
  const sharedOnly = sharedBuild('cccccccccc', 'ar15', 'Shared Only');
  try {
    CommunityView.rememberCommunity({ builds: [both, sharedOnly], featured: [both, featuredOnly] });
    const html = communityHtml();
    const cards = drawnCards(html);
    const community = ['▲ Vote', 'Open in Builder', 'Save', 'Copy Link', 'Compare', 'Report'];
    const expected = [
      ['featured', both], ['featured', featuredOnly], ['shared', both], ['shared', sharedOnly],
    ] as const;
    assert.equal(cards.length, expected.length + FEATURED.length);
    expected.forEach(([list, b], n) => {
      const c = cards[n];
      assert.equal(c.titleId, titleId(list, b.id), `${list} ${b.name}`);
      assert.equal(c.labelledby, c.titleId);
      assert.ok(c.focusable, 'code can focus it (after a report)');
      assert.deepEqual(c.actions.map((a) => a.text), community);
      for (const a of c.actions) assert.equal(a.describedby, c.titleId, a.text);
      assert.equal(c.actions[5].id, `${c.titleId}-report`, 'Report has an id, for when the report is cancelled or fails');
    });
    cards.slice(expected.length).forEach((c, n) => {
      const fb = FEATURED[n];
      assert.equal(c.titleId, titleId('starter', fb.id), fb.id);
      assert.equal(c.labelledby, c.titleId);
      assert.ok(!c.focusable, 'a starter card is never removed, so its title is no focus target');
      assert.deepEqual(c.actions.map((a) => a.text), ['Open in Builder', 'Save', 'Compare']);
      for (const a of c.actions) assert.equal(a.describedby, c.titleId, a.text);
    });
    titleIdsUnique(html, cards.map((c) => c.titleId));
    assert.ok(html.includes(`<h2 class="section-title" id="${CommunityView.SHARED_HEADING_ID}" tabindex="-1">All Shared Builds</h2>`));
    assert.equal(CommunityView.SHARED_HEADING_ID, 'shared-heading');
    assert.doesNotMatch(readFileSync('src/CommunityPage.tsx', 'utf8'), /aria-label=\{/);
  } finally {
    forgetPlace();
  }
});

test('Report asks with the focus on Cancel, on the card pressed only; a report sends focus to the next card in that list, or the list heading', () => {
  const both = sharedBuild('aaaaaaaaaa', 'ar15', 'In Both');
  const featuredOnly = sharedBuild('bbbbbbbbbb', 'glock9', 'Featured Only');
  const sharedOnly = sharedBuild('cccccccccc', 'ar15', 'Shared Only');
  try {
    CommunityView.rememberCommunity({ builds: [both, sharedOnly], featured: [both, featuredOnly] });
    const cardsOf = (tree: ReactElement[]) => tree.filter((e) => e.type === BuildCard);
    const labels = (card: ReactElement) => elementsIn(card.props.actions).filter((e) => e.type === 'button').map(buttonText);
    const press = (n: number, label: string) => (tree: ReactElement[]) => onlyOne(buttonsIn(elementsIn(cardsOf(tree)[n].props.actions), label), label).props.onClick();
    // Report on the featured copy of a build that is in both lists asks there only, so the focus has one place to go.
    for (const n of [0, 2]) {
      const cards = cardsOf(treeAfter(CommunityView.CommunityPage, communityProps, [press(n, 'Report')]));
      cards.slice(0, 4).forEach((c, k) => assert.deepEqual(labels(c), k === n ? ['Report', 'Cancel'] : ['▲ Vote', 'Open in Builder', 'Save', 'Copy Link', 'Compare', 'Report'], `pressed ${n}, card ${k}`));
      const [report, cancel] = elementsIn(cards[n].props.actions).filter((e) => e.type === 'button');
      assert.equal(cancel.props.autoFocus, true, 'the safe choice has the focus');
      assert.ok(!report.props.autoFocus);
      for (const b of [report, cancel]) assert.equal(b.props['aria-describedby'], cards[n].props.titleId);
    }
    // Where focus goes after the report runs after the service answers, so it is read from the source.
    const src = readFileSync('src/CommunityPage.tsx', 'utf8').replace(/\r\n/g, '\n');
    assert.ok(src.includes('const next = nextFocus((list === \'featured\' ? featured : builds ?? []).map((x) => x.id), b.id);'));
    assert.ok(src.includes('      const move = focusFree(document, tid);\n'));
    assert.ok(src.includes('      if (move) focusLater(next === null ? [SHARED_HEADING_ID] : [titleId(list, next), SHARED_HEADING_ID]);\n'));
    // A failed report, or Cancel, hands focus back to the card's Report button (a failure only if focus hasn't moved on).
    assert.ok(src.includes('      if (focusFree(document, tid)) focusLater([reportId(list, b.id), tid]);\n'));
    assert.ok(src.includes('autoFocus onClick={() => { setConfirmReport(null); focusLater([reportId(list, b.id), tid]); }}>Cancel</button>'));
    assert.equal(src.match(/focusLater\(/g)?.length, 3);
    assert.ok(src.includes('{featured.map((b, i) => card(b, \'featured\', i))}'));
    assert.ok(src.includes('{builds.map((b) => card(b, \'shared\'))}'));
  } finally {
    forgetPlace();
  }
});

test('each picker option\'s buttons point at the part\'s name, and every option\'s id differs', () => {
  for (const slot of ['handguard', 'barrel']) {
    const parts = listedParts(ar15, slot);
    assert.ok(parts.length > 1, slot);
    const ids: string[] = [];
    for (const p of parts) for (const selected of [false, true]) {
      const html = strip(renderToStaticMarkup(createElement(Candidate, { part: p, open: true, issues: [], sev: 'ok', selected, owned: false, onChoose: noop, onBuyClick: noop })));
      const id = titleId('option', p.id);
      assert.ok(html.includes(`<h3 class="cand-name" id="${id}">`), p.id);
      const btns = [...html.matchAll(/<button([^>]*)>(.*?)<\/button>/g)];
      // Add to Build (not on the part already in the build), I Own This, and the retailer list's button.
      assert.equal(btns.length, (selected ? 1 : 2) + (p.offers.length > 0 ? 1 : 0), p.id);
      for (const [, a] of btns) assert.ok(a.includes(` aria-describedby="${id}"`), `${p.id}: ${a}`);
      if (!selected) ids.push(id);
    }
    assert.equal(new Set(ids).size, ids.length);
  }
});

test('each builder row\'s I Own This points at the part\'s name in that row', () => {
  const { issues, states } = statesFor(ar15, toBuild(ar15, baseSelection(ar15)));
  const html = strip(renderToStaticMarkup(createElement(PartsList, { platform: ar15, build: toBuild(ar15, baseSelection(ar15)), issues, states, hover: null, onHover: noop, onOpen: noop, onRemove: noop, mounts: {}, onMount: noop, owned: ownedOf({}), onToggleOwn: noop, onBuyClick: noop })));
  const rows = [...html.matchAll(/<li class="part-row[^"]*"[^>]*>(.*?)<\/li>/g)].map((m) => m[1]);
  const ids: string[] = [];
  let owns = 0;
  for (const row of rows) {
    const id = row.match(/<span class="part-text" id="([^"]+)">/)?.[1];
    const own = row.match(/<button class="own-btn[^"]*"([^>]*)>/);
    assert.equal(!!id, !!own, row);
    if (!id || !own) continue;
    owns++;
    ids.push(id);
    assert.match(id, /^row-title-[a-z0-9-]+$/);
    // The part's name first, then the hidden copy of the button's tooltip (the next test).
    assert.ok(own[1].includes(` aria-describedby="${id} ${id}-hint"`), row);
  }
  assert.ok(owns > 5);
  titleIdsUnique(html, ids);
});

test('a builder row\'s I Own This keeps its tooltip for a screen reader: a hidden copy, word for word, after the part\'s name', () => {
  const sel: Selection = { ...baseSelection(ar15), '+barrel': 'own' };
  const build = toBuild(ar15, sel);
  const { issues, states } = statesFor(ar15, build);
  const html = strip(renderToStaticMarkup(createElement(PartsList, { platform: ar15, build, issues, states, hover: null, onHover: noop, onOpen: noop, onRemove: noop, mounts: {}, onMount: noop, owned: ownedOf(sel), onToggleOwn: noop, onBuyClick: noop })));
  const rows = [...html.matchAll(/<li class="part-row[^"]*"[^>]*>(.*?)<\/li>/g)].map((m) => m[1]);
  const hints: string[] = [];
  const seen = new Set<boolean>();
  for (const row of rows) {
    const own = row.match(/<button class="own-btn([^"]*)" aria-pressed="(true|false)" aria-describedby="([^"]*)" title="([^"]*)">/);
    if (!own) { assert.doesNotMatch(row, /own-btn/); continue; }
    const [, on, pressed, describedby, title] = own;
    const slot = row.match(/<span class="part-text" id="row-title-([a-z0-9-]+)">/)![1];
    const hintId = `row-title-${slot}-hint`;
    assert.equal(describedby, `row-title-${slot} ${hintId}`, slot);
    const hidden = row.match(new RegExp(`<span class="sr" id="${hintId}" aria-hidden="true">([^<]*)</span>`))?.[1];
    assert.equal(hidden, title, `${slot}: the hidden words are the tooltip's`);
    assert.equal(title, reactEsc(Builder.ownHint(pressed === 'true')), slot);
    assert.equal(on === ' on', pressed === 'true');
    seen.add(pressed === 'true');
    hints.push(hintId);
  }
  assert.deepEqual([...seen].sort(), [false, true], 'both tooltips');
  titleIdsUnique(html, hints);
  // The tooltip's words are written once, in ownHint.
  const src = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.equal(src.split('Already have this part? It stays in the fit checks but leaves the total.').length - 1, 1);
  assert.equal(src.split("Count this part's price in the total again").length - 1, 1);
  assert.equal(src.match(/ownHint\(own\)/g)?.length, 2);
});

test('the focus ring on the blueprint strip and the navy toast is the header\'s orange, at least 3:1 on both in either theme', () => {
  const css = readFileSync('src/styles.css', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(css.includes('\n.bp-strip :focus-visible, .toast button:focus-visible { outline-color: var(--cta-on-navy); }\n'));
  // Only the header and footer, and these two, use it.
  assert.equal(css.match(/outline-color: var\(--cta-on-navy\)/g)?.length, 2);
  const block = (start: string) => { const at = css.indexOf(start); assert.ok(at >= 0, start); return css.slice(at, css.indexOf('}', at)); };
  const vars = (text: string) => Object.fromEntries([...text.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})\b/g)].map((m) => [m[1], m[2]]));
  const light = vars(block(':root {'));
  const dark = { ...light, ...vars(block(':root[data-theme=\'dark\'] {')) };
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  for (const [theme, v] of [['light', light], ['dark', dark]] as const) {
    for (const surface of ['bp-bg', 'bp-bg-2', 'navy']) {
      assert.ok(v['cta-on-navy'] && v[surface], `${theme} ${surface}`);
      assert.ok(ratio(v['cta-on-navy'], v[surface]) >= 3, `${theme}: ${v['cta-on-navy']} on ${surface} ${v[surface]} is ${ratio(v['cta-on-navy'], v[surface]).toFixed(2)}:1`);
    }
  }
  // The plain ring is what fell short there in the light theme.
  assert.ok(ratio(light.cta, light['bp-bg']) < 3 && ratio(light.cta, light.navy) < 3);
});

// Send Link (owner-approved, 2026-12-10, option A): on a phone, the link button opens the phone's share sheet.
/** A stand-in for the page: its navigator (with or without share) and a matchMedia that answers `phone` and notes what it was asked. */
const linkWindow = (share: unknown, phone: boolean) => {
  const asked: string[] = [];
  return { asked, win: { navigator: share === undefined ? {} : { share }, matchMedia: (q: string) => { asked.push(q); return { matches: phone }; } } as never };
};

test('the link button says Send Link only on a phone that can share (coarse pointer, 979px or narrower); everywhere else Copy Link', () => {
  assert.equal(SendLink.COPY_LINK, 'Copy Link');
  assert.equal(SendLink.SEND_LINK, 'Send Link');
  assert.match(readFileSync('src/sendLink.ts', 'utf8'), /\/\*\* Owner-approved wording \(2026-12-10\)\. \*\/\r?\nexport const SEND_LINK = 'Send Link';/);
  assert.equal(SendLink.linkLabel(true), 'Send Link');
  assert.equal(SendLink.linkLabel(false), 'Copy Link');
  // A phone: it can share, its pointer is a finger, and its screen is no wider than the site's phone and tablet layouts.
  assert.equal(SendLink.SEND_QUERY, '(pointer: coarse) and (max-width: 979px)');
  const phone = linkWindow(async () => {}, true);
  assert.equal(SendLink.sendsLink(phone.win), true);
  assert.deepEqual(phone.asked, [SendLink.SEND_QUERY]);
  // A desktop browser that can share (Edge on Windows, Safari on a Mac) doesn't match the query: it copies.
  assert.equal(SendLink.sendsLink(linkWindow(async () => {}, false).win), false);
  // A phone browser without share, or with something else under that name, copies.
  assert.equal(SendLink.sendsLink(linkWindow(undefined, true).win), false);
  assert.equal(SendLink.sendsLink(linkWindow('yes', true).win), false);
  // No matchMedia, no navigator, no page at all (the pre-built home page, these tests): Copy Link.
  assert.equal(SendLink.sendsLink({ navigator: { share: async () => {} } } as never), false);
  assert.equal(SendLink.sendsLink({ matchMedia: () => ({ matches: true }) } as never), false);
  assert.equal(SendLink.sendsLink({} as never), false);
  assert.equal(SendLink.sendsLink(), false);
});

test('pressing the link button on a phone: a share that goes through or is cancelled ends there; a refused, failing or missing share copies', async () => {
  const LINK = 'https://example.test/?b=example';
  const sent: unknown[] = [];
  // The share sheet gets the same link Copy Link copies, and nothing else: no title, no words.
  assert.equal(await SendLink.linkSent(LINK, linkWindow(async (d: unknown) => { sent.push(d); }, true).win), true);
  assert.deepEqual(sent, [{ url: LINK }]);
  // The visitor closed the sheet (AbortError): nothing more, so no copy and no toast.
  assert.equal(await SendLink.linkSent(LINK, linkWindow(async () => { throw new DOMException('Share canceled', 'AbortError'); }, true).win), true);
  // A second tap while the sheet is still open (InvalidStateError): the open sheet deals with it, so nothing more either.
  assert.equal(await SendLink.linkSent(LINK, linkWindow(async () => { throw new DOMException('busy', 'InvalidStateError'); }, true).win), true);
  // The sheet opens in the tap's own task: share is called during the linkSent call itself, before anything is
  // awaited, or a phone can refuse it as not started by the visitor.
  let calledNow = false;
  const pending = SendLink.linkSent(LINK, linkWindow(async () => { calledNow = true; }, true).win);
  const calledInCall = calledNow;
  assert.equal(await pending, true);
  assert.equal(calledInCall, true, 'share was called before linkSent first waited');
  // Any other failure falls back to copying: refused, a bad argument, share throwing outright, or something odd thrown.
  assert.equal(await SendLink.linkSent(LINK, linkWindow(async () => { throw new DOMException('no', 'NotAllowedError'); }, true).win), false);
  assert.equal(await SendLink.linkSent(LINK, linkWindow(async () => { throw new TypeError('bad'); }, true).win), false);
  assert.equal(await SendLink.linkSent(LINK, linkWindow(() => { throw new Error('boom'); }, true).win), false);
  assert.equal(await SendLink.linkSent(LINK, linkWindow(async () => { throw 'odd'; }, true).win), false);
  assert.equal(await SendLink.linkSent(LINK, linkWindow(async () => { throw null; }, true).win), false);
  // No share: copy.
  assert.equal(await SendLink.linkSent(LINK, linkWindow(undefined, true).win), false);
  // A desktop that could share never opens the sheet: it copies, as before.
  let called = 0;
  assert.equal(await SendLink.linkSent(LINK, linkWindow(async () => { called++; }, false).win), false);
  assert.equal(called, 0);
  assert.equal(await SendLink.linkSent(LINK), false, 'no page: copy');
  // The app asks first, and copies (with the same words as before) only when the share didn't handle it.
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(app.includes(`  const copyLink = async (pid: string, sel: Selection, communityId?: string) => {
    const url = shareUrl(pid, sel, communityId);
    if (await linkSent(url)) return;
    try {
      await navigator.clipboard.writeText(url);
      setToast('Link copied. Anyone who opens it sees this exact build.');
    } catch {
      setToast({ link: url });
    }
  };`));
  // One place shares, and nothing is sent or stored anywhere else.
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
  // Called by name or by bracket (navigator['share']), with or without spaces before the bracket.
  const SHARES = /\bshare\s*\(|\[\s*['"`]share['"`]\s*\]/g;
  assert.deepEqual(files.filter((f) => new RegExp(SHARES.source).test(readFileSync(`src/${f}`, 'utf8'))), ['sendLink.ts']);
  assert.equal(readFileSync('src/sendLink.ts', 'utf8').match(SHARES)?.length, 1);
  for (const sneaky of ["navigator['share']({ url })", 'navigator["share"]({ url })', 'navigator.share ({ url })', 'nav[`share`](x)']) assert.match(sneaky, new RegExp(SHARES.source), sneaky);
  assert.doesNotMatch(readFileSync('src/sendLink.ts', 'utf8'), /fetch|localStorage|sessionStorage|sendBeacon/);
});

test('every link button takes its label from the one hook; on a phone the first draw already says Send Link, and the buttons still point at their card titles', () => {
  // The three buttons: the builder summary, My Builds and Community cards. None writes its own label.
  const pages: [string, string][] = [
    ['src/BuilderPage.tsx', '<button className="btn" onClick={onCopyLink}>{linkText}</button>'],
    ['src/SavedPage.tsx', '<button className="btn" aria-describedby={tid} onClick={() => onCopyLink(s)}>{linkText}</button>'],
    ['src/CommunityPage.tsx', '<button className="btn ghost" aria-describedby={tid} onClick={() => onCopyLink(b)}>{linkText}</button>'],
  ];
  for (const [f, button] of pages) {
    const src = readFileSync(f, 'utf8');
    assert.ok(src.includes(button), f);
    assert.equal(src.match(/\{linkText\}/g)?.length, 1, f);
    assert.equal(src.match(/const linkText = useLinkLabel\(\);/g)?.length, 1, f);
  }
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
  for (const f of files) {
    const src = readFileSync(`src/${f}`, 'utf8');
    assert.doesNotMatch(src, />\s*(Copy|Send) Link\s*</, `${f} writes a link button's label itself`);
    if (f !== 'sendLink.ts') assert.doesNotMatch(src, /'(Copy|Send) Link'|Send Link/, f);
  }
  // The hook reads the page as it first draws (no Copy Link flash on a phone), then follows it as it changes.
  const hook = readFileSync('src/sendLink.ts', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(hook.includes(`export function useLinkLabel() {
  const [send, setSend] = useState(() => sendsLink());
  useEffect(() => {
    const m = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(SEND_QUERY) : null;
    if (!m) return;
    const read = () => setSend(sendsLink());
    read();
    m.addEventListener('change', read);
    return () => m.removeEventListener('change', read);
  }, []);
  return linkLabel(send);
}`));
  // The pre-built home page has no link button.
  const home = renderToStaticMarkup(createElement(HomePage, { onPick: () => {}, onStart: () => {}, onBrowse: () => {} }));
  assert.doesNotMatch(home, /(Copy|Send) Link/);

  // Draw the three pages as a phone that can share, then as a desktop that can share. Drawing runs no effects, so
  // this is each page's first draw.
  const had = { navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator'), matchMedia: Object.getOwnPropertyDescriptor(globalThis, 'matchMedia') };
  const pretend = (phone: boolean) => {
    Object.defineProperty(globalThis, 'navigator', { value: { share: async () => {} }, configurable: true, writable: true });
    Object.defineProperty(globalThis, 'matchMedia', { value: (q: string) => ({ matches: phone && q === SendLink.SEND_QUERY }), configurable: true, writable: true });
  };
  const sel = baseSelection(ar15);
  const saved = [tabBuild('a1', 'First')];
  const shared = sharedBuild('dddddddddd', 'ar15', 'Phone Share');
  try {
    CommunityView.rememberCommunity({ builds: [shared] });
    for (const [phone, label] of [[true, 'Send Link'], [false, 'Copy Link']] as const) {
      pretend(phone);
      assert.ok(strip(summaryHtml(ar15, sel)).includes(`<button class="btn">${label}</button>`), `${label}: builder`);
      const savedCard = drawnCards(strip(renderToStaticMarkup(createElement(SavedPage, savedProps(saved)))))[0];
      assert.deepEqual(savedCard.actions.map((a) => a.text), ['Open', label, 'Rename', 'Compare', 'Duplicate', 'Delete']);
      for (const a of savedCard.actions) assert.equal(a.describedby, savedCard.titleId, a.text);
      const card = drawnCards(communityHtml()).find((c) => c.titleId === titleId('shared', shared.id))!;
      assert.deepEqual(card.actions.map((a) => a.text), ['▲ Vote', 'Open in Builder', 'Save', label, 'Compare', 'Report']);
      for (const a of card.actions) assert.equal(a.describedby, card.titleId, a.text);
    }
  } finally {
    forgetPlace();
    for (const [k, d] of Object.entries(had)) {
      if (d) Object.defineProperty(globalThis, k, d);
      else delete (globalThis as Record<string, unknown>)[k];
    }
  }
  assert.equal(typeof (globalThis as { matchMedia?: unknown }).matchMedia, 'undefined');
});

// One maker, one name: the catalog listed Faxon as "Faxon" and "Faxon Firearms", and Apex as "Apex" and "Apex Tactical",
// so search, the cross-platform part counts and store-search links saw two makers. Each now goes by its more common form.
test('each maker in the catalog goes by one brand name', () => {
  const brands = new Set(PLATFORMS.flatMap((p) => p.parts.map((part) => part.brand)));
  for (const [alias, name] of [['Faxon Firearms', 'Faxon'], ['Apex', 'Apex Tactical']]) {
    assert.ok(!brands.has(alias), `"${alias}" should be "${name}"`);
    assert.ok(brands.has(name), `"${name}" is in the catalog`);
  }
});

/* ------------------------------------------------------------------ keyboard path: skip link, the store links' arrow, reduced motion */

/** The skip link exactly as every page draws it: first on the page, to the main landmark (id "main"). */
const SKIP_LINK = '<a class="skip-link" href="#main">Skip to Main Content</a>';
/** Its start tag, which firstTabStop gives. */
const SKIP_LINK_TAG = '<a class="skip-link" href="#main">';

/**
 * The first start tag the Tab key stops on: a link with an address, a form control or summary that isn't disabled or
 * hidden, or anything with a tabindex of 0 or more (tabindex -1 takes focus from code only).
 */
function firstTabStop(html: string) {
  for (const m of html.matchAll(/<([a-z][a-z0-9-]*)\b([^>]*)>/g)) {
    const [tag, name, attrs] = m;
    const tabindex = attrs.match(/\stabindex="(-?\d+)"/)?.[1];
    if (tabindex !== undefined) {
      if (Number(tabindex) >= 0) return tag;
      continue;
    }
    if (name === 'a' && /\shref="/.test(attrs)) return tag;
    if (['button', 'select', 'textarea', 'summary'].includes(name) && !/\sdisabled\b/.test(attrs)) return tag;
    if (name === 'input' && !/\stype="hidden"/.test(attrs) && !/\sdisabled\b/.test(attrs)) return tag;
  }
  return null;
}

test('every app page starts with a Skip to Main Content link to the main landmark (owner-approved wording)', () => {
  assert.equal(Nav.SKIP_LINK_TEXT, 'Skip to Main Content');
  assert.equal(Nav.MAIN_ID, 'main');
  assert.match(readFileSync('src/nav.ts', 'utf8'), /\/\*\* Owner-approved wording \(2026-12-10\)\. \*\/\r?\nexport const SKIP_LINK_TEXT = 'Skip to Main Content';/);
  for (const hash of ['', '#build', '#saved', '#community', '#compare']) {
    const html = appAt(hash);
    assert.equal(firstTabStop(html), SKIP_LINK_TAG, hash || 'home');
    assert.equal(html.split(SKIP_LINK).length - 1, 1, hash || 'home');
    // It lands on the one main landmark, which the link makes focusable from code only when it is used.
    assert.deepEqual([...html.matchAll(/<main\b[^>]*>/g)].map((m) => m[0]), ['<main id="main" class="site-main">'], hash || 'home');
    assert.equal(html.split('id="main"').length - 1, 1, hash || 'home');
  }
  // The app's pages are picked by the address's hash, so the link moves focus itself rather than setting #main.
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.ok(app.includes('<a className="skip-link" href={`#${MAIN_ID}`} onClick={(e) => skipToMain(e)}>{SKIP_LINK_TEXT}</a>'));
  assert.ok(app.includes('<main id={MAIN_ID} className="site-main">'));
});

test("the app's skip link moves focus to the main landmark without changing the address", () => {
  const calls: string[] = [];
  const asked: string[] = [];
  const main = { setAttribute: (k: string, v: string) => calls.push(`${k} ${v}`), focus: () => calls.push('focus'), addEventListener: () => {} };
  const click = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, preventDefault: () => calls.push('prevent') };
  Nav.skipToMain(click, { getElementById: (id: string) => (asked.push(id), main as unknown as HTMLElement) });
  assert.deepEqual(asked, ['main']);
  assert.deepEqual(calls, ['prevent', 'tabindex -1', 'focus']);
  // No main on the page: the address still doesn't change (a #main hash would open the home page), and nothing throws.
  calls.length = 0;
  Nav.skipToMain(click, { getElementById: () => null });
  assert.deepEqual(calls, ['prevent']);
});

test('every generated page starts with the same skip link to its main landmark', () => {
  const pages: [string, string][] = [
    ['faq', indexPage()], ['platforms', allPlatformsPage()], ['404', notFoundPage()], ['feedback', feedbackPage()], ['privacy', privacyPage()], ['terms', termsPage()],
    ...GUIDES.map((g): [string, string] => [g.slug, guidePage(g)]),
    ...PAGE_VIEWS.map((v): [string, string] => [v.pageId, platformPage(v)]),
  ];
  for (const [name, html] of pages) {
    const body = html.slice(html.indexOf('<body>'));
    assert.equal(firstTabStop(body), SKIP_LINK_TAG, name);
    assert.equal(body.split(SKIP_LINK).length - 1, 1, name);
    assert.deepEqual([...body.matchAll(/<main\b[^>]*>/g)].map((m) => m[0]), ['<main id="main" class="wrap" tabindex="-1">'], name);
    assert.equal(html.split('id="main"').length - 1, 1, name);
  }
  // Both stylesheets keep it out of sight until it has focus, then show it.
  const pageCss = indexPage();
  const appCss = readFileSync('src/styles.css', 'utf8');
  for (const [name, css] of [['pages', pageCss], ['app', appCss]]) {
    assert.match(css, /\.skip-link:not\(:focus\)\s*\{[^}]*clip:/, name);
    assert.match(css, /\.skip-link:focus\s*\{/, name);
  }
});

test("the store links' arrow is hidden from screen readers, and the visible text stays the same", () => {
  const ARROW = '<span aria-hidden="true"> ↗</span>';
  const bare = (html: string) => html.split(ARROW).join('');
  const shown = (html: string) => html.replace(/<span class="sr">.*?<\/span>/g, '').replace(/<[^>]+>/g, '');
  const { platform, sel, at } = whereToBuyFixture();
  const build = toBuild(platform, sel);
  const { issues, states } = statesFor(platform, build);
  const list = strip(renderToStaticMarkup(createElement(PartsList, { platform, build, issues, states, hover: null, onHover: noop, onOpen: noop, onRemove: noop, mounts: {}, onMount: noop, owned: ownedOf(sel), onToggleOwn: noop, onBuyClick: noop })));
  const card = strip(summaryHtml(platform, sel)).match(/<section class="card where-to-buy">.*?<\/section>/)![0];
  const carts = singleRetailerCarts(BuyList.buyRows(platform, build, ownedOf(sel)).map((r: { part: Part }) => r.part));
  const cart = carts.map((c) => strip(renderToStaticMarkup(createElement(Builder.CartParts, { platform, cart: c, onBuyClick: noop })))).join('');
  const real = part(ar15, 'ar-mz-vg6');
  const two: Part = { ...real, offers: [{ retailer: 'FAX', price: 100, inStock: true, checkedAt: '2026-10-30T08:00:00Z', url: 'https://faxonfirearms.com/p/test-brake' }, { retailer: 'BRN', price: 110, inStock: true }] };
  const picker = renderToStaticMarkup(createElement(Candidate, { part: two, open: true, issues: [], sev: 'ok', selected: false, owned: false, onChoose: noop, onBuyClick: noop }));
  for (const [name, html] of [['parts list', list], ['Where to Buy', card], ['carts', cart], ['picker', picker]]) {
    const links = [...html.matchAll(/<a [^>]*rel="sponsored noopener"[^>]*>(.*?)<\/a>/g)].map((m) => m[1]);
    assert.ok(links.length > 0, name);
    // Each store link: its words, the hidden arrow, then the screen-reader words; no other arrow anywhere.
    for (const l of links) assert.match(l, new RegExp(`^[^<↗]+${(ARROW + NEW_TAB_SR).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`), `${name}: ${l}`);
    assert.doesNotMatch(bare(html), /↗/, name);
  }
  // What a sighted visitor reads is unchanged.
  assert.ok(shown(list).includes(`${retailerName(bestOffer(at('trigger'))!.retailer)} ↗`), shown(list));
  assert.ok(shown(list).includes('Search Brownells ↗'), shown(list));
  assert.ok(shown(card).includes('Search Brownells ↗'), shown(card));
  assert.ok(shown(picker).includes('View ↗') && shown(picker).includes('Search ↗'), shown(picker));
  // The generated pages draw no arrow.
  for (const v of PAGE_VIEWS) assert.doesNotMatch(platformPage(v), /↗/, v.pageId);
  // Under src/ the arrow is written once, in the one hidden piece every store link uses.
  const files = (readdirSync('src', { recursive: true }) as string[]).filter((f) => /\.(tsx?|css)$/.test(f)).map((f) => `src/${f.replace(/\\/g, '/')}`);
  assert.deepEqual(files.filter((f) => readFileSync(f, 'utf8').includes('↗')), ['src/ui.tsx']);
  const ui = readFileSync('src/ui.tsx', 'utf8');
  assert.equal(ui.split('↗').length - 1, 1);
  assert.ok(ui.includes('  return <span aria-hidden="true"> ↗</span>;'));
});

test('smooth scrolls turn instant when the visitor asks for reduced motion', () => {
  assert.equal(Nav.REDUCED_MOTION_QUERY, '(prefers-reduced-motion: reduce)');
  const asked: string[] = [];
  const win = (reduce: boolean) => ({ matchMedia: (q: string) => (asked.push(q), { matches: reduce && q === Nav.REDUCED_MOTION_QUERY }) });
  assert.equal(Nav.scrollBehavior(win(true)), 'auto');
  assert.equal(Nav.scrollBehavior(win(false)), 'smooth');
  assert.deepEqual(asked, [Nav.REDUCED_MOTION_QUERY, Nav.REDUCED_MOTION_QUERY]);
  // Nowhere to ask (no matchMedia, as here in node): smooth, as before.
  assert.equal(Nav.scrollBehavior({}), 'smooth');
  assert.equal(Nav.scrollBehavior(), 'smooth');
  // The dock's Legal badge, with the page set to reduce motion: an instant scroll, then focus.
  const had = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  Object.defineProperty(globalThis, 'matchMedia', { value: (q: string) => ({ matches: q === Nav.REDUCED_MOTION_QUERY }), configurable: true, writable: true });
  try {
    const calls: string[] = [];
    const el = { scrollIntoView: (o: unknown) => calls.push(`scroll ${JSON.stringify(o)}`), focus: (o: unknown) => calls.push(`focus ${JSON.stringify(o)}`) };
    toLegalNotice({ getElementById: () => el as unknown as HTMLElement });
    assert.deepEqual(calls, ['scroll {"behavior":"auto","block":"center"}', 'focus {"preventScroll":true}']);
  } finally {
    if (had) Object.defineProperty(globalThis, 'matchMedia', had);
    else delete (globalThis as { matchMedia?: unknown }).matchMedia;
  }
  // The dock's scroll to the summary asks the same helper; no smooth scroll is written anywhere else under src/.
  assert.ok(readFileSync('src/BuilderPage.tsx', 'utf8').includes("document.getElementById('summary')?.scrollIntoView({ behavior: scrollBehavior() });"));
  const files = (readdirSync('src', { recursive: true }) as string[]).filter((f) => /\.(tsx?|css)$/.test(f)).map((f) => `src/${f.replace(/\\/g, '/')}`);
  assert.deepEqual(files.filter((f) => /behavior:\s*'smooth'|scroll-behavior:\s*smooth/.test(readFileSync(f, 'utf8'))), []);
  assert.ok(readFileSync('src/nav.ts', 'utf8').includes("matches ? 'auto' : 'smooth'"));
});

// Review fix: a main landmark that is always focusable (tabindex -1) takes focus from clicks on its plain areas (and from
// button clicks in Safari), which broke the focus the Community list and the drawers hand back. The app's main is now
// made focusable only by the skip link, the way focusHeading does it for a heading; a modified click is left to the browser.
test("the app's main landmark is focusable only once the skip link is used, and a modified click on the link is the browser's", () => {
  for (const hash of ['', '#build', '#saved', '#community', '#compare']) {
    const tags = [...appAt(hash).matchAll(/<main\b[^>]*>/g)].map((m) => m[0]);
    assert.deepEqual(tags, ['<main id="main" class="site-main">'], hash || 'home');
    assert.doesNotMatch(tags[0], /tabindex/i, hash || 'home');
  }
  assert.doesNotMatch(readFileSync('src/App.tsx', 'utf8'), /<main [^>]*tabIndex/);
  // A plain click: no address change, the landmark made focusable from code, then focused (which scrolls to it).
  const calls: string[] = [];
  const left: { type: string; run: () => void; once?: boolean }[] = [];
  const main = {
    setAttribute: (k: string, v: string) => calls.push(`${k} ${v}`), removeAttribute: (k: string) => calls.push(`remove ${k}`),
    focus: (o?: unknown) => calls.push(`focus ${JSON.stringify(o ?? null)}`),
    addEventListener: (type: string, run: () => void, o?: { once?: boolean }) => left.push({ type, run, once: o?.once }),
  };
  const doc = { getElementById: (id: string) => (id === 'main' ? main as unknown as HTMLElement : null) };
  const click = (keys: Partial<{ button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }>) =>
    ({ button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...keys, preventDefault: () => calls.push('prevent') });
  Nav.skipToMain(click({}), doc);
  assert.deepEqual(calls, ['prevent', 'tabindex -1', 'focus null']);
  // When focus leaves it, it stops being focusable again (once).
  assert.deepEqual(left.map((l) => [l.type, l.once]), [['blur', true]]);
  left[0].run();
  assert.deepEqual(calls.slice(3), ['remove tabindex']);
  left.length = 0;
  // Ctrl, Cmd, Shift or Alt held, or another button: nothing is cancelled and focus stays where it is.
  for (const keys of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
    calls.length = 0;
    Nav.skipToMain(click(keys), doc);
    assert.deepEqual(calls, [], JSON.stringify(keys));
  }
  // The generated pages have no focus code, so their main keeps tabindex -1 (pinned in the generated-pages test above).
  assert.ok(indexPage().includes('<main id="main" class="wrap" tabindex="-1">'));
});

// Totals are parts only (owner-approved wording, 2026-12-10; D2 option A): one line under the builder's total and one
// on every platform page's starter-builds line, from one constant, and nowhere else.
const TOTAL_EXCLUDES_TEXT = 'Parts only. Shipping, tax and any FFL transfer fee are extra.';

test('the parts-only note is one owner-approved constant with that exact text', () => {
  assert.equal(Engine.TOTAL_EXCLUDES, TOTAL_EXCLUDES_TEXT);
  const src = readFileSync('src/engine.ts', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(src.includes(`/** Owner-approved wording (2026-12-10). */\nexport const TOTAL_EXCLUDES = '${TOTAL_EXCLUDES_TEXT}';`), 'declared once with its comment');
  // The words are written once in the site's source (the constant) and used only by the builder and the generated pages.
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(`${dir}/${e.name}`) : /\.(tsx?|css|html)$/.test(e.name) ? [`${dir}/${e.name}`] : []);
  const all = files('src');
  assert.deepEqual(all.filter((f) => readFileSync(f, 'utf8').includes(TOTAL_EXCLUDES_TEXT)), ['src/engine.ts']);
  assert.deepEqual(all.filter((f) => readFileSync(f, 'utf8').includes('TOTAL_EXCLUDES')).sort(), ['src/BuilderPage.tsx', 'src/engine.ts', 'src/guides/render.ts']);
});

test("the builder's total card says once, right under the total line, that the total is parts only", () => {
  for (const p of PLATFORMS) {
    for (const sel of [baseSelection(p), {} as Selection]) {
      const html = summaryHtml(p, sel);
      assert.equal(html.split(TOTAL_EXCLUDES_TEXT).length - 1, 1, p.id);
      const card = html.slice(html.indexOf('<section class="card total-card">'));
      const sub = card.indexOf('<p class="total-sub">');
      const note = card.indexOf(`<p class="total-sub">${TOTAL_EXCLUDES_TEXT}</p>`);
      assert.ok(sub >= 0 && note > sub, `${p.id}: a muted line after the parts and retailers line`);
      assert.ok(note < card.indexOf('<p class="status'), `${p.id}: before the status line`);
    }
  }
});

test('every generated platform page says once, by its starter builds line, that the prices are parts only', () => {
  assert.equal(PAGE_VIEWS.length, PLATFORMS.reduce((n, p) => n + 1 + (p.models?.length ?? 0), 0));
  assert.ok(PAGE_VIEWS.length > 0);
  for (const v of PAGE_VIEWS) {
    const html = platformPage(v);
    assert.equal(html.split(TOTAL_EXCLUDES_TEXT).length - 1, 1, v.pageId);
    const section = html.slice(html.indexOf('<h2>Start from a Complete Build</h2>'), html.indexOf('<div class="starters">'));
    assert.ok(section.includes(`<p class="muted">${TOTAL_EXCLUDES_TEXT}</p>`), `${v.pageId}: right after the "from $X" line`);
    assert.ok(section.indexOf('every part already fits, from ') < section.indexOf(TOTAL_EXCLUDES_TEXT), v.pageId);
  }
});

test('the parts-only note is not in the share service', () => {
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.name === 'node_modules' ? [] : e.isDirectory() ? files(`${dir}/${e.name}`) : [`${dir}/${e.name}`]);
  for (const f of files('worker')) {
    const text = readFileSync(f, 'utf8');
    assert.ok(!text.includes(TOTAL_EXCLUDES_TEXT) && !text.includes('TOTAL_EXCLUDES') && !/transfer fee/i.test(text), f);
  }
});

/* ------------------------------------------------------------------ half-built figures (owner-approved wording, 2026-12-12, Q2 A) */

/**
 * The builder summary of `p`'s base build with made-up weights and prices, so the figures move with neither the
 * nightly prices nor the weights file: every chosen part weighs `oz` (an estimate unless `published`) and has one price
 * of $100 at one store, live unless `estimate`. `drop` leaves those slots empty, `add` chooses the slot's first part,
 * and `extra` adds selection entries (such as the builder's own part).
 */
function halfBuiltSummary(p: Platform, { drop = [], add = [], extra = {}, oz = 16, published = false, estimate = false }: {
  drop?: string[]; add?: string[]; extra?: Selection; oz?: number; published?: boolean; estimate?: boolean;
}) {
  const sel: Selection = { ...baseSelection(p) };
  for (const s of drop) delete sel[s];
  for (const s of add) sel[s] = p.parts.find((x) => x.slot === s)!.id;
  Object.assign(sel, extra);
  const ids = new Set(Object.values(sel));
  const offer: Offer = estimate ? { retailer: 'BRN', price: 100, inStock: true } : { retailer: 'BRN', price: 100, inStock: true, checkedAt: '2026-10-30T08:00:00Z' };
  const platform: Platform = { ...p, parts: p.parts.map((x) => (ids.has(x.id) ? { ...x, weight: { oz, published }, offers: [offer] } : x)) };
  const html = strip(summaryHtml(platform, sel));
  return { weight: html.match(/<p class="weight-line">.*?<\/p>/)?.[0], total: html.match(/<p class="total-sub">.*?<\/p>/)?.[0], html };
}
const ESTIMATED_WEIGHTS = '<span class="dim"> Part weights are estimates until we confirm the makers&#x27; listings.</span>';

test('a complete build\'s weight and total lines read exactly as before', () => {
  // Rifle: 15 parts (the base build and an optic) at 1 lb each, estimated weights, live prices.
  const rifle = halfBuiltSummary(ar15, { add: ['optic'] });
  assert.equal(rifle.weight, `<p class="weight-line"><b>About 15.0 lb</b> unloaded, 14.0 lb without optic, magazine and add-ons.${ESTIMATED_WEIGHTS}</p>`);
  assert.equal(rifle.total, '<p class="total-sub">15 parts from 1 retailer</p>');
  // Rifle with estimated prices: the estimate note still ends the line.
  assert.equal(halfBuiltSummary(ar15, { add: ['optic'], estimate: true }).total, '<p class="total-sub">15 parts from 1 retailer · <span class="est-note">15 prices are estimates</span></p>');
  // Pistol: 8 parts at 4 oz each, published weights (no "About", no note).
  const pistol = halfBuiltSummary(glock, { oz: 4, published: true });
  assert.equal(pistol.weight, '<p class="weight-line"><b>32.0 oz</b> unloaded.</p>');
  assert.equal(pistol.total, '<p class="total-sub">8 parts from 1 retailer</p>');
  // A required slot filled with the builder's own unlisted part counts as filled, as it does in the status line.
  const own = halfBuiltSummary(ar15, { add: ['optic'], drop: ['barrel'], extra: { '+barrel': 'other' } });
  assert.equal(own.weight, `<p class="weight-line"><b>About 14.0 lb</b> unloaded, 13.0 lb without optic, magazine and add-ons.${ESTIMATED_WEIGHTS}</p>`);
  assert.ok(!own.html.includes('required part'), 'no missing count anywhere');
  for (const s of [rifle, pistol, own]) assert.doesNotMatch(s.html, /so far|missing/);
});

test('while required parts are missing, the weight line says "so far" and how many, without the rifle\'s bare weight', () => {
  // Rifle, 3 missing: 12 parts at 1 lb, estimated weights (the note after it stays as it is).
  assert.equal(halfBuiltSummary(ar15, { add: ['optic'], drop: ['barrel', 'handguard', 'bcg'] }).weight,
    `<p class="weight-line"><b>About 12.0 lb</b> unloaded so far (3 required parts missing).${ESTIMATED_WEIGHTS}</p>`);
  // Rifle, 1 missing, published weights: no "About", and "part" in the singular.
  assert.equal(halfBuiltSummary(ar15, { add: ['optic'], drop: ['barrel'], published: true }).weight,
    '<p class="weight-line"><b>14.0 lb</b> unloaded so far (1 required part missing).</p>');
  // Pistol, 1 missing, published weights.
  assert.equal(halfBuiltSummary(glock, { drop: ['barrel'], oz: 4, published: true }).weight,
    '<p class="weight-line"><b>28.0 oz</b> unloaded so far (1 required part missing).</p>');
  // Pistol, 2 missing, estimated weights.
  assert.equal(halfBuiltSummary(glock, { drop: ['barrel', 'sights'], oz: 4 }).weight,
    `<p class="weight-line"><b>About 24.0 oz</b> unloaded so far (2 required parts missing).${ESTIMATED_WEIGHTS}</p>`);
});

test('while required parts are missing, the parts and retailers line ends with how many', () => {
  assert.equal(halfBuiltSummary(ar15, { add: ['optic'], drop: ['barrel', 'handguard', 'bcg'] }).total,
    '<p class="total-sub">12 parts from 1 retailer · 3 required parts missing</p>');
  // After the other notes on that line.
  assert.equal(halfBuiltSummary(ar15, { add: ['optic'], drop: ['barrel', 'handguard', 'bcg'], estimate: true }).total,
    '<p class="total-sub">12 parts from 1 retailer · <span class="est-note">12 prices are estimates</span> · 3 required parts missing</p>');
  assert.equal(halfBuiltSummary(ar15, { drop: ['barrel'] }).total, '<p class="total-sub">13 parts from 1 retailer · 1 required part missing</p>');
  assert.equal(halfBuiltSummary(glock, { drop: ['barrel'], oz: 4 }).total, '<p class="total-sub">7 parts from 1 retailer · 1 required part missing</p>');
  assert.equal(halfBuiltSummary(glock, { drop: ['barrel', 'sights'], oz: 4 }).total, '<p class="total-sub">6 parts from 1 retailer · 2 required parts missing</p>');
  // An empty build: no weight line, and every required part counted.
  const required = ar15.slots.filter((s) => s.required).length;
  const empty = strip(summaryHtml(ar15, {}));
  assert.equal(empty.match(/<p class="total-sub">.*?<\/p>/)?.[0], `<p class="total-sub">0 parts from 0 retailers · ${required} required parts missing</p>`);
  assert.doesNotMatch(empty, /weight-line/);
  // The kicker stays as it is.
  assert.ok(halfBuiltSummary(ar15, { drop: ['barrel'] }).html.includes('<p class="kicker">Build Total at Best Prices</p>'));
});

test('the half-built words are owner-approved, and count missing parts the way the status line does', () => {
  assert.equal(Builder.weightSoFar(3), 'so far (3 required parts missing)');
  assert.equal(Builder.weightSoFar(1), 'so far (1 required part missing)');
  assert.equal(Builder.totalMissing(3), ' · 3 required parts missing');
  assert.equal(Builder.totalMissing(1), ' · 1 required part missing');
  const src = readFileSync('src/BuilderPage.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(src.includes('/** Owner-approved wording (2026-12-12). */\nexport const weightSoFar = (missing: number) => `so far (${missingText(missing)})`;'), 'weight words, marked');
  assert.ok(src.includes('/** Owner-approved wording (2026-12-12). */\nexport const totalMissing = (missing: number) => ` · ${missingText(missing)}`;'), 'total words, marked');
  assert.equal(src.split('so far').length - 1, 1, '"so far" is written once');
  // One count, shared with the status line: the summary counts with the builder's own parts as filled.
  assert.equal(src.match(/missingCount\(/g)?.length, 1);
  assert.ok(src.includes('missingCount(platform, build, owned.other)'));
  const { barrel, ...sel } = baseSelection(ar15);
  assert.ok(barrel);
  for (const [b, other] of [[toBuild(ar15, sel), undefined], [toBuild(ar15, sel), ownedOf({ ...sel, '+barrel': 'other' }).other], [{}, undefined]] as [Record<string, Part>, Set<string> | undefined][]) {
    const n = Status.missingCount(ar15, b, other);
    const status = buildStatus(ar15, b, [], other);
    assert.equal(status.text, n ? Status.missingText(n) : 'Complete and compatible');
  }
});

/* ------------------------------------------------------------------ build sheet: printing a build */

/** The one `@media print` block of a stylesheet, as its rules: each rule's selectors and its declarations. */
function printRules(css: string): { selectors: string[]; body: string }[] {
  const text = css.replace(/\r\n/g, '\n');
  assert.equal(text.match(/@media print\s*\{/g)?.length, 1, 'one print block');
  const start = text.search(/@media print\s*\{/);
  // The block ends at the brace that closes it: count the braces from its own opening one.
  let depth = 0;
  let end = -1;
  for (let i = text.indexOf('{', start); i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) { end = i; break; }
  }
  assert.ok(end > start, 'the print block closes');
  const inner = text.slice(text.indexOf('{', start) + 1, end).replace(/\/\*[\s\S]*?\*\//g, '');
  return [...inner.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selectors: m[1].split(',').map((s) => s.trim()).filter(Boolean), body: m[2] }));
}

/** Every selector the print block hides with display: none. */
const printHidden = (css: string) => printRules(css).filter((r) => /display:\s*none/.test(r.body)).flatMap((r) => r.selectors);

/** The app's print block hides these: the site's chrome and the controls that only work on screen. */
const PRINT_HIDDEN_APP = ['.skip-link', '.site-header', '.dock', '.toast', '.drawer-wrap', '.pmenu', '.model-row', '.bp-toolbar', '.bp-zoom',
  '.total-actions', '.save-form', '.parts-text', '.segments', '.btn', '.own-btn', '.mount-ctl'];
/** And never these: the build's name, the drawing, the parts and their stores, the total with its notes, the Legal notice and Heads Up. */
const PRINT_KEPT_APP = ['.builder-head', '.blueprint', '.bp-canvas', '.title-block', '.parts', '.part-row', '.part-main', '.part-name', '.part-price', '.summary', '.card',
  '.total-card', '.total', '.total-sub', '.status', '.legal-notice', '.issues', '.issue', '.where-to-buy', '.buy-rows', '.carts', '.cart-toggle', '.weight-line'];

test('the app has one print stylesheet that hides the chrome and the controls', () => {
  const css = readFileSync('src/styles.css', 'utf8');
  const hidden = printHidden(css);
  for (const sel of PRINT_HIDDEN_APP) assert.ok(hidden.includes(sel), `hidden in print: ${sel}`);
  // Nothing it hides is, or sits on, something the sheet keeps: no hidden selector names a kept class anywhere in it.
  for (const sel of hidden) {
    for (const keep of PRINT_KEPT_APP) assert.ok(!new RegExp(`${keep.replace('.', '\\.')}(?![\\w-])`).test(sel), `${sel} would hide ${keep}`);
  }
  // Nothing is hidden any other way, and no link has its address written out after it (cautious default: no URLs).
  const block = printRules(css).map((r) => r.body).join('\n');
  assert.doesNotMatch(block, /visibility:\s*hidden|opacity:\s*0[;\s}]|attr\(href\)/);
});

test('the print stylesheet prints black on white, the drawing included, and keeps rows whole', () => {
  const rules = printRules(readFileSync('src/styles.css', 'utf8'));
  const all = rules.map((r) => r.body).join('\n');
  // The page's own colours, whichever theme the screen is in: important, so the dark theme's rules can't win.
  for (const [v, value] of [['--ink', '#000'], ['--surface', '#fff'], ['--bg', '#fff'], ['--bp-ink', '#000'], ['--bp-bg', '#fff'], ['--bp-bg-2', '#fff']]) {
    assert.match(all, new RegExp(`${v}:\\s*${value}\\s*!important`), v);
  }
  assert.ok(rules.some((r) => r.selectors.includes(':root')), 'set on :root');
  // A part row, a store line, a note and the Legal notice never split across two pages.
  const whole = rules.filter((r) => /break-inside:\s*avoid/.test(r.body)).flatMap((r) => r.selectors);
  for (const sel of ['.part-row', '.buy-rows li', '.issues li', '.legal-notice', '.total-card']) assert.ok(whole.includes(sel), `kept whole: ${sel}`);
});

/** Text as React writes it into a page. */
const htmlText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;');

/** The class lists of the elements that hold `at` in a server-rendered page (a small tag stack; void and self-closed tags skipped). */
function classesAround(html: string, at: number): string[][] {
  const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
  const stack: { tag: string; classes: string[] }[] = [];
  for (const m of html.slice(0, at).matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g)) {
    const [, close, tag, attrs, self] = m;
    if (close) { const i = stack.map((s) => s.tag).lastIndexOf(tag); if (i >= 0) stack.length = i; continue; }
    if (self || VOID.has(tag.toLowerCase())) continue;
    stack.push({ tag, classes: (attrs.match(/class="([^"]*)"/)?.[1] ?? '').split(/\s+/).filter(Boolean) });
  }
  return stack.map((s) => s.classes);
}

test('a printed build keeps its parts, stores, total, parts-only note, Legal notice and Heads Up', () => {
  const css = readFileSync('src/styles.css', 'utf8');
  // The last class of each hidden selector: anything inside an element with one of these classes would not print.
  const hiddenClasses = new Set(printHidden(css).map((s) => s.match(/\.([\w-]+)[^.]*$/)?.[1]).filter((c): c is string => !!c));
  const noop = () => {};
  const page = (p: Platform, sel: Selection) => {
    const build = toBuild(p, sel);
    const owned = ownedOf(sel);
    const { issues, states } = statesFor(p, build);
    const summary = renderToStaticMarkup(createElement(Summary, {
      platform: p, build, issues, aware: awarenessFor(p, build), states, status: buildStatus(p, build, issues, owned.other), total: totalOf(p, build, owned.owned), owned,
      openSaved: null, onSave: noop, onShare: async () => {}, onCopyLink: noop, onOpen: noop, onCompare: noop, onFindOwned: noop,
    }));
    const list = renderToStaticMarkup(createElement(PartsList, { platform: p, build, issues, states, hover: null, onHover: noop, onOpen: noop, onRemove: noop, mounts: {}, onMount: noop, owned, onToggleOwn: noop }));
    return { html: strip(list + summary), build, issues };
  };
  const prints = (html: string, text: string, what: string) => {
    const at = html.indexOf(text);
    assert.ok(at >= 0, `${what} is on the page`);
    const hiddenBy = classesAround(html, at).flat().filter((c) => hiddenClasses.has(c));
    assert.deepEqual(hiddenBy, [], `${what} prints`);
  };
  const shortSel = { ...baseSelection(ar15), ...CLEAN_SHORT_AR15['ar-bbl-ba10'] };
  for (const [p, sel] of [[ar15, shortSel], [ar15, baseSelection(ar15)], [glock, baseSelection(glock)]] as [Platform, Selection][]) {
    const { html, build, issues } = page(p, sel);
    prints(html, TOTAL_EXCLUDES_TEXT, `${p.id}: the parts-only note`);
    prints(html, 'Build Total at Best Prices', `${p.id}: the total`);
    prints(html, `>${BuyList.WHERE_TO_BUY_TITLE}<`,`${p.id}: Where to Buy`);
    for (const slot of p.slots) {
      const part = build[slot.id];
      if (!part) continue;
      prints(html, htmlText(part.name), `${p.id}: ${part.name}`);
      const offer = bestOffer(part);
      if (offer) prints(html, htmlText(retailerName(offer.retailer)), `${p.id}: ${part.name}'s store`);
    }
    if (issues.some((i) => i.legal)) {
      prints(html, '>Legal notice<', `${p.id}: the Legal notice`);
      for (const m of new Set(issues.filter((i) => i.legal).map((i) => i.message))) prints(html, htmlText(m),`${p.id}: the Legal notice's message`);
    }
    if (awarenessFor(p, build).length) prints(html, '>Heads Up<', `${p.id}: Heads Up`);
  }
  // The short-barrel build does raise the notice, so the check above ran.
  assert.ok(page(ar15, shortSel).issues.some((i) => i.legal));
});

test('the guide and platform pages print without their header, menu and footer', () => {
  for (const html of [indexPage(), platformPage(PAGE_VIEWS[0]), guidePage(GUIDES[0])]) {
    // The page's own stylesheet (the font tags come first with a style of their own).
    const css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).find((c) => c.includes('.site-header{'))!;
    assert.ok(css, 'the page stylesheet');
    const hidden = printHidden(css);
    for (const sel of ['.skip-link', '.site-header']) assert.ok(hidden.includes(sel), sel);
    for (const keep of ['.legal-notice', '.parts', '.starter', '.card', '.fit-row', '.grid']) {
      for (const sel of hidden) assert.ok(!new RegExp(`${keep.replace('.', '\\.')}(?![\\w-])`).test(sel), `${sel} would hide ${keep}`);
    }
    const all = printRules(css).map((r) => r.body).join('\n');
    assert.match(all, /--ink:\s*#000/);
    assert.match(all, /--surface:\s*#fff/);
    assert.doesNotMatch(all, /attr\(href\)/);
  }
});

test("a printed build keeps the app footer's FFL note and leaves the rest of the footer off", () => {
  // The footer's markup: the FFL note is the last paragraph of the footer's last column, as written.
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  const footer = app.slice(app.indexOf('<footer className="site-footer">'), app.indexOf('</footer>') + '</footer>'.length);
  assert.ok(footer.includes('<div className="wrap footer-row">'));
  assert.match(footer, new RegExp(`<p>${FFL_FOOTER.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</p>\\n\\s*</div>\\n\\s*</div>\\n\\s*</footer>$`));
  assert.equal(footer.match(/<div>/g)?.length, 2, 'two columns');
  // Print hides exactly the first column and the other paragraphs of the last one, so only the FFL note is left.
  const css = readFileSync('src/styles.css', 'utf8');
  const hidden = printHidden(css);
  assert.deepEqual(hidden.filter((s) => /site-footer|footer-row|foot-/.test(s)).sort(),
    ['.site-footer .footer-row > div:first-child', '.site-footer .footer-row > div:last-child > p:not(:last-child)']);
  // And it prints black on white, like the rest of the sheet.
  const rule = printRules(css).find((r) => r.selectors.includes('.site-footer'));
  assert.ok(rule, 'a print rule for the footer');
  assert.match(rule!.body, /background:\s*none/);
  assert.match(rule!.body, /color:\s*#000/);
});

test("the guide and platform pages print only their footer's third paragraph, the one with the serialized-parts sentence (its price notes print with it)", () => {
  for (const html of [indexPage(), platformPage(PAGE_VIEWS[0]), guidePage(GUIDES[0])]) {
    const css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).find((c) => c.includes('.site-header{'))!;
    const footer = html.slice(html.indexOf('<footer class="site-footer"><div class="wrap">'), html.indexOf('</footer>'));
    const paras = [...footer.matchAll(/<p[ >][\s\S]*?<\/p>/g)].map((m) => m[0]);
    assert.equal(paras.length, 4);
    assert.ok(paras[2].includes('Parts that are serialized and treated as the firearm under federal law ship to a licensed dealer, and laws vary by state.'), 'the third paragraph');
    assert.deepEqual(printHidden(css).filter((s) => /site-footer|foot/.test(s)), ['.site-footer .wrap>p:not(:nth-of-type(3))']);
  }
});

/* ------------------------------------------------------------------ copied parts list: the build's link */

const OPEN_BUILD_TEXT = 'Open this build:';

test('the copied parts list label is the owner-approved wording', () => {
  assert.equal(BuyList.OPEN_BUILD_LABEL, OPEN_BUILD_TEXT);
  const src = readFileSync('src/partsList.ts', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(src.includes(`/** Owner-approved wording (2026-12-10). */\nexport const OPEN_BUILD_LABEL = '${OPEN_BUILD_TEXT}';`));
  assert.equal(src.split(`'${OPEN_BUILD_TEXT}'`).length - 1, 1, 'written once');
});

test("given the build's link, the copied parts list ends with exactly one line for it, after everything else", () => {
  const { platform, sel, build, owned } = whereToBuyFixture();
  const legal: Issue = { severity: 'warn', slots: ['barrel', 'stock'], message: SBR_MESSAGE, legal: true };
  const link = 'https://example.test/?b=ar15~made-up';
  for (const issues of [[], [legal]]) {
    const before = BuyList.partsListText(platform, build, owned, issues);
    const after = BuyList.partsListText(platform, build, owned, issues, link);
    assert.equal(after, `${before}\nOpen this build: ${link}`);
    assert.equal(after.split('\n').filter((l: string) => l.startsWith(OPEN_BUILD_TEXT)).length, 1);
  }
  // No link, or an empty one: the list is exactly the old one.
  assert.equal(BuyList.partsListText(platform, build, owned, [], undefined), BuyList.partsListText(platform, build, owned, []));
  assert.equal(BuyList.partsListText(platform, build, owned, [], ''), BuyList.partsListText(platform, build, owned, []));
  // An empty build has no line, even with a link.
  const empty = toBuild(platform, {});
  assert.equal(BuyList.partsListText(platform, empty, ownedOf({}), [], link), BuyList.partsListText(platform, empty, ownedOf({}), []));
  assert.doesNotMatch(BuyList.partsListText(platform, empty, ownedOf({}), [], link), /Open this build/);
  assert.ok(sel);
});

test("the copied list's link is the build's share link, the same one Copy Link and Send Link give", () => {
  // The app hands the builder the very call Copy Link makes, with the same arguments (community build included).
  const app = readFileSync('src/App.tsx', 'utf8');
  const ARGS = 'platformId, selOf(platformId), communityOpen?.platform === platformId ? communityOpen.id : undefined';
  assert.ok(app.includes(`onCopyLink={() => copyLink(${ARGS})}`));
  assert.ok(app.includes(`shareLink={() => shareUrl(${ARGS})}`));
  assert.equal(app.match(/shareLink=\{/g)?.length, 1);
  assert.ok(app.includes('    const url = shareUrl(pid, sel, communityId);'), 'Copy Link and Send Link use shareUrl');
  // The builder passes it to the summary, and the summary puts it in the one text it copies and shows.
  const src = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.ok(src.includes('  const partsText = () => partsListText(platform, build, owned, issues, shareLink?.());'));
  assert.equal(src.match(/partsListText\(/g)?.length, 1);
  assert.ok(src.includes('  const copyParts = async () => setPartsShown(!(await onCopyParts?.(partsText())));'));
  assert.ok(src.includes('{partsShown && chosen.length > 0 && <PartsTextBox text={partsText()} onClose={() => setPartsShown(false)} />}'));
  assert.ok(builderSummaryTag(src).includes(' shareLink={shareLink} '));
  assert.equal(src.match(/shareLink=\{/g)?.length, 1);
  assert.ok(src.includes('  shareLink?: () => string;'), 'BuilderPage takes it');
  // For a real build, the line is that build's share link.
  const had = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', { value: { search: '', origin: 'https://example.test', pathname: '/' }, configurable: true });
  try {
    for (const [p, s] of [[ar15, baseSelection(ar15)], [glock, { ...baseSelection(glock), '+slide': 'own' }]] as [Platform, Selection][]) {
      const b = toBuild(p, s);
      const url = Store.shareUrl(p.id, s);
      assert.ok(url.startsWith('https://example.test/?b='), url);
      const lines = BuyList.partsListText(p, b, ownedOf(s), issuesFor(p, b), url).split('\n');
      assert.equal(lines.at(-1), `Open this build: ${url}`);
      assert.equal(lines.at(-2), 'Always confirm the price at the retailer.');
      assert.equal(Store.shareUrl(p.id, s, 'community-id'), url, 'a community build gets the same link while the share service is off');
    }
  } finally {
    if (had) Object.defineProperty(globalThis, 'location', had); else delete (globalThis as { location?: unknown }).location;
  }
});

/** The stylesheet's rules outside its print block (rules inside other media blocks included), as selectors and declarations. */
function screenRules(css: string): { selectors: string[]; body: string }[] {
  const text = css.replace(/\r\n/g, '\n');
  const start = text.search(/@media print\s*\{/);
  let depth = 0;
  let end = text.length;
  for (let i = text.indexOf('{', start); i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) { end = i + 1; break; }
  }
  const rest = (text.slice(0, start) + text.slice(end)).replace(/\/\*[\s\S]*?\*\//g, '');
  return [...rest.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => ({ selectors: m[1].replace(/^[\s\S]*@media[^{]*$/, '').split(',').map((s) => s.trim()).filter((s) => s && !s.startsWith('@')), body: m[2] }))
    .filter((r) => r.selectors.length);
}

/** Screen rules print doesn't need to undo, each with why. */
const PRINT_SCROLL_EXEMPT: Record<string, string> = {
  '.pmenu-panel': 'inside the platform menu, which print hides',
  '.site-nav': 'inside the site header, which print hides',
  '.parts-text textarea': 'the copy-by-hand box, which print hides',
  '.drawer': 'inside .drawer-wrap, which print hides',
  '.drawer-head': 'inside .drawer-wrap, which print hides',
  '.offers-wrap': "the picker's store table, inside .drawer-wrap, which print hides",
  '.filters': 'the Community and Compare filter chips, not part of a build sheet',
  '.cmp-options.scroll': 'the Compare page chooser, not part of a build sheet',
  '.bp-canvas.zoomed .bp': 'already max-height: none',
};

test('every scroll box and height cap on a printed build is undone in print, so nothing is cut off', () => {
  const css = readFileSync('src/styles.css', 'utf8');
  const print = printRules(css);
  const capped = screenRules(css).filter((r) => /max-height:\s*(?!none)|overflow(?:-[xy])?:\s*(?:auto|scroll)|position:\s*sticky/.test(r.body));
  const seen: string[] = [];
  for (const r of capped) {
    for (const sel of r.selectors) {
      if (sel in PRINT_SCROLL_EXEMPT) continue;
      // Chrome print hides (header, bottom bar, drawers) need nothing more.
      if (printHidden(css).some((h) => sel === h || sel.startsWith(`${h} `) || sel.startsWith(`${h}.`))) continue;
      seen.push(sel);
      const reset = print.filter((p) => p.selectors.includes(sel)).map((p) => p.body).join(';');
      if (/max-height:\s*(?!none)/.test(r.body)) assert.match(reset, /max-height:\s*none/, `${sel}: max-height`);
      if (/overflow(?:-[xy])?:\s*(?:auto|scroll)/.test(r.body)) assert.match(reset, /overflow:\s*visible/, `${sel}: overflow`);
      if (/position:\s*sticky/.test(r.body)) assert.match(reset, /position:\s*static/, `${sel}: position`);
    }
  }
  // The ones that matter most: the parts list and the summary, sticky scroll boxes from 980px and 1240px up.
  for (const sel of ['.workbench > .parts', '.workbench > .summary', '.bp-canvas.zoomed', '.bp-canvas .bp']) assert.ok(seen.includes(sel), sel);
  // And the page prints as one column: drawing, then parts, then summary.
  const wb = print.filter((p) => p.selectors.includes('.workbench')).map((p) => p.body).join(';');
  assert.match(wb, /grid-template-columns:\s*minmax\(0, 1fr\)\s*!important/);
  assert.match(wb, /grid-template-areas:\s*'center' 'parts' 'summary'\s*!important/);
});

test("the drawing's own light colours are all turned dark in print", () => {
  const css = readFileSync('src/styles.css', 'utf8');
  const print = printRules(css);
  const hidden = printHidden(css);
  // The near-white colours written straight into a rule rather than through the drawing's colour variables.
  const LIGHT = /rgba\(234,\s*243,\s*255|#ffd27a|#9ff0bf|#eaf3ff/i;
  const DARK = /^(#000|#999|none|transparent)(\s*!important)?$/;
  const found: string[] = [];
  for (const r of screenRules(css)) {
    for (const decl of r.body.split(';').map((d) => d.trim()).filter((d) => LIGHT.test(d))) {
      const prop = decl.slice(0, decl.indexOf(':')).trim();
      const family = prop.split('-')[0];
      for (const sel of r.selectors) {
        if (hidden.some((h) => sel === h || sel.startsWith(`${h} `) || sel.startsWith(`${h}.`) || sel.startsWith(`${h}:`))) continue;
        if (/:hover|:focus/.test(sel)) continue;
        // The drawing and its title block only: the card thumbnails (.thumb, .tier-badge) are on other pages.
        if (!/^(:root|\.blueprint|\.bp|\.title-block|\.tb-)/.test(sel)) continue;
        found.push(`${sel} ${prop}`);
        // The same selector, or a shorter one it starts with that wins with !important, sets that property dark.
        const covers = print.filter((p) => p.selectors.some((ps) => ps === sel || (/!important/.test(p.body) && (sel.startsWith(`${ps} `) || sel.startsWith(`${ps}:`)))));
        const ok = covers.some((p) => p.body.split(';').map((d) => d.trim()).some((d) => {
          const [k, ...v] = d.split(':');
          return k?.trim().split('-')[0] === family && DARK.test(v.join(':').trim());
        }));
        assert.ok(ok, `${sel} { ${decl} } stays light in print`);
      }
    }
  }
  for (const want of ['.bp-part.warn path stroke', '.bp-part.empty path stroke', '.bp-callout path stroke', '.bp-center stroke', '.bp-strip border-bottom']) {
    assert.ok(found.includes(want), want);
  }
  // A warned part (the barrel and stock of a build with a Legal notice) still stands out: a heavier line than the rest.
  const warn = print.filter((p) => p.selectors.includes('.bp-part.warn path')).map((p) => p.body).join(';');
  assert.match(warn, /stroke-width:\s*2\.2/);
});

test('in print the guide pages draw their buttons dark, and store links and the one-store toggles drop their screen marks', () => {
  for (const html of [indexPage(), platformPage(PAGE_VIEWS[0]), guidePage(GUIDES[0])]) {
    const css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).find((c) => c.includes('.site-header{'))!;
    const all = printRules(css).map((r) => r.body).join(';');
    assert.match(all, /--cta-ink:#000/);
    assert.match(all, /--cta:#000/);
    assert.ok(printRules(css).some((r) => r.selectors.includes('.cta') && /border:1px solid #000/.test(r.body)), '.cta keeps an outline');
  }
  const hidden = printHidden(readFileSync('src/styles.css', 'utf8'));
  // The ↗ after a store link's words (a picture for the eye) and the + or − on a store's row in Buy It All from One Store.
  assert.ok(hidden.includes('a[target="_blank"] > span[aria-hidden="true"]'));
  assert.ok(hidden.includes('.chev'));
  const ARROW = renderToStaticMarkup(createElement(Ui.NewTabArrow));
  assert.equal(ARROW, '<span aria-hidden="true"> ↗</span>');
});

/* ---------------------------------------------------------------- Open in Builder on the guide and platform pages */

/** Every Open in Builder link on a guide or platform page: its attributes (with &amp; read back as &) and its words. */
const toBuilderLinks = (html: string) => [...html.matchAll(/<a ([^>]*\bclass="to-builder"[^>]*)>([^<]*)<\/a>/g)].map((m) => {
  const attr = (n: string) => m[1].match(new RegExp(`(?:^|\\s)${n}="([^"]*)"`))?.[1]?.replace(/&amp;/g, '&');
  const href = attr('href') ?? '';
  const url = new URL(href, 'https://example.test');
  return { tag: m[0], id: attr('id'), href, rel: attr('rel'), labelledby: attr('aria-labelledby'), text: m[2], b: url.searchParams.get('b'), part: url.searchParams.get('part'), path: url.pathname, keys: [...url.searchParams.keys()] };
});
/** The text of the element with this id, tags taken out and entities read back. */
const textOfId = (html: string, id: string) => {
  const m = html.match(new RegExp(`<(\\w+)\\b[^>]*\\sid="${id}"[^>]*>([\\s\\S]*?)</\\1>`));
  return m?.[2].replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
};
/** A link's accessible name: the text of what aria-labelledby names, in order, or its own words. */
const accessibleName = (html: string, l: ReturnType<typeof toBuilderLinks>[number]) =>
  l.labelledby ? l.labelledby.split(/\s+/).map((id) => textOfId(html, id) ?? `<missing ${id}>`).join(' ') : l.text;
const builderParts = (pageId: string) => PLATFORMS.find((p) => p.id === builderIdOf(pageId))!.parts;
const shownName = (p: Part) => (p.name.startsWith(p.brand) ? p.name : `${p.brand} ${p.name}`);

test('Open in Builder is one shared constant: the Community cards, Compare and the guide and platform pages all use it', () => {
  assert.equal((Nav as Record<string, unknown>).OPEN_IN_BUILDER, 'Open in Builder');
  assert.equal((Nav as Record<string, unknown>).PART_PARAM, 'part');
  for (const file of ['src/CommunityPage.tsx', 'src/Compare.tsx']) {
    const src = readFileSync(file, 'utf8');
    assert.ok(!src.includes('>Open in Builder<'), `${file} writes the words out`);
    assert.ok(src.includes('{OPEN_IN_BUILDER}</button>'), `${file} uses the constant`);
  }
  assert.ok(readFileSync('src/guides/render.ts', 'utf8').includes('${OPEN_IN_BUILDER}</a>'));
});

test('every part row on every platform page links to the builder once, for that part, on that page\'s own builder', () => {
  let total = 0;
  for (const page of PAGE_VIEWS) {
    const html = platformPage(page);
    const tables = html.match(/<table class="parts">[\s\S]*?<\/table>/g) ?? [];
    const rows = tables.flatMap((t) => t.match(/<tr>[\s\S]*?<\/tr>/g) ?? []);
    assert.equal(rows.length, page.parts.length, `${page.pageId}: one row per part`);
    const seen: string[] = [];
    for (const row of rows) {
      const links = toBuilderLinks(row);
      assert.equal(links.length, 1, `${page.pageId}: one link in ${row.slice(0, 160)}`);
      const [l] = links;
      const named = row.match(/\sid="pn-([^"]+)"/)?.[1];
      assert.ok(named, `${page.pageId}: the row's part name carries an id`);
      assert.equal(l.part, named, `${page.pageId}: the link names the row's own part`);
      assert.ok(builderParts(page.pageId).some((p) => p.id === l.part), `${page.pageId}: ${l.part} is in the builder's catalog`);
      // The page's own builder link (a model's page names its model), plus the part: nothing else.
      assert.equal(l.path, '/');
      assert.equal(l.b, `${page.pageId}~`);
      assert.deepEqual(l.keys, ['b', 'part']);
      assert.equal(l.text, 'Open in Builder');
      assert.equal(l.rel, 'nofollow');
      seen.push(l.part!);
    }
    assert.deepEqual([...seen].sort(), page.parts.map((p) => p.id).sort(), `${page.pageId}: every part, once`);
    // The canonical address stays the page's own.
    assert.ok(html.includes(`<link rel="canonical" href="${Render.SITE}/build/${platformSlug(page)}/" />`), `${page.pageId}: canonical`);
    total += rows.length;
  }
  assert.ok(total > 400, `${total} part rows`);
});

test('every guide pick card links to the builder once, for that card\'s part, on the guide\'s own builder', () => {
  let cards = 0;
  for (const g of GUIDES) {
    const html = guidePage(g);
    const picks = html.match(/<h2>Parts Worth a Look<\/h2>[\s\S]*?<\/section>/)?.[0] ?? '';
    const list = picks.split('<div class="card">').slice(1);
    assert.ok(list.length > 0, `${g.slug}: pick cards`);
    for (const card of list) {
      const links = toBuilderLinks(card);
      assert.equal(links.length, 1, `${g.slug}: one link in ${card.slice(0, 160)}`);
      const [l] = links;
      const named = card.match(/<p class="pname" id="pn-([^"]+)">/)?.[1];
      assert.ok(named, `${g.slug}: the card's part name carries an id`);
      assert.equal(l.part, named, `${g.slug}: the link names the card's own part`);
      assert.ok(builderParts(g.platform).some((p) => p.id === l.part), `${g.slug}: ${l.part} is in the builder's catalog`);
      assert.equal(l.path, '/');
      assert.equal(l.b, `${g.platform}~`);
      assert.deepEqual(l.keys, ['b', 'part']);
      assert.equal(l.text, 'Open in Builder');
      assert.equal(l.rel, 'nofollow');
      cards++;
    }
    // Nowhere else on a guide: the charts, starters and related links stay as they were.
    assert.equal(toBuilderLinks(html).length, list.length, `${g.slug}: links only on the pick cards`);
  }
  assert.ok(cards > 50, `${cards} pick cards`);
});

test('a part its builder doesn\'t list gets no Open in Builder link', () => {
  const openPartHtml = (Render as Record<string, unknown>).openPartHtml as (page: (typeof PAGE_VIEWS)[number], p: Part) => string;
  assert.equal(typeof openPartHtml, 'function');
  const page = PAGE_VIEWS.find((p) => p.pageId === 'ar15')!;
  const real = page.parts[0];
  assert.ok(openPartHtml(page, real).includes('class="to-builder"'));
  // A made-up part, and a real part from another builder.
  assert.equal(openPartHtml(page, { ...real, id: 'made-up-part' }), '');
  assert.equal(openPartHtml(page, glock.parts[0]), '');
});

test('the Open in Builder links on a page have different accessible names: the words, then the part\'s own name', () => {
  const pages = [...PAGE_VIEWS.map((p) => [p.pageId, platformPage(p), p.pageId]), ...GUIDES.map((g) => [g.slug, guidePage(g), g.platform])];
  for (const [name, html, pageId] of pages) {
    const links = toBuilderLinks(html);
    assert.ok(links.length > 0, name);
    const names = links.map((l) => accessibleName(html, l));
    for (const [i, l] of links.entries()) {
      // Labelled by its own words and the part's name, so a screen reader's list of links tells them apart.
      assert.equal(l.labelledby, `${l.id} pn-${l.part}`, `${name}: ${l.tag}`);
      const p = builderParts(pageId).find((x) => x.id === l.part)!;
      assert.equal(names[i], `Open in Builder ${shownName(p)}`, `${name}: ${l.tag}`);
    }
    assert.equal(new Set(names).size, names.length, `${name}: ${names.filter((n, i) => names.indexOf(n) !== i).join(' | ')}`);
    // And every id on the page is used once.
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, `${name}: ${ids.filter((x, i) => ids.indexOf(x) !== i).join(', ')}`);
  }
});

test('in print the guide and platform pages leave the Open in Builder links off', () => {
  for (const html of [platformPage(PAGE_VIEWS[0]), guidePage(GUIDES[0])]) {
    const css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).find((c) => c.includes('.site-header{'))!;
    const print = css.slice(css.indexOf('@media print{'));
    assert.match(print, /(^|[{}])[^{}]*\.to-builder[^{}]*\{display:none!important\}/);
  }
});

test('the builder reads the part an Open in Builder link names, only from that builder\'s catalog, and ignores anything else', () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'location');
  const at = (search: string) => Object.defineProperty(globalThis, 'location', { value: { search, origin: 'https://example.test', pathname: '/' }, configurable: true });
  const linkedPart = (Store as Record<string, unknown>).linkedPart as (platform: string) => Part | null;
  assert.equal(typeof linkedPart, 'function');
  try {
    const barrel = ar15.parts.find((p) => p.slot === 'barrel')!;
    at(`?b=ar15~&part=${barrel.id}`);
    assert.equal(linkedPart('ar15'), barrel);
    // A model's page names its model; the part is looked up in the whole builder.
    const g26 = PAGE_VIEWS.find((p) => p.pageId === 'glock26')!;
    const g26Part = g26.parts.find((p) => p.slot === 'barrel')!;
    at(`?b=glock26~&part=${g26Part.id}`);
    assert.equal(readSharedLink()?.platform, 'glock9');
    assert.equal(linkedPart('glock9'), g26Part);
    // Unknown, junk, empty, missing, a mark, or another builder's part: nothing.
    for (const search of ['?b=ar15~&part=made-up-part', '?b=ar15~&part=', '?b=ar15~', '?b=ar15~&part=%3Cscript%3E', `?b=ar15~&part=${glock.parts[0].id}`, '?b=ar15~&part=own-barrel', `?b=ar15~&part=${barrel.id}.${barrel.id}`, '']) {
      at(search);
      assert.equal(linkedPart('ar15'), null, search);
    }
    at(`?b=ar15~&part=${barrel.id}`);
    assert.equal(linkedPart('unicorn'), null);
    // A location that can't be read is nothing too.
    Object.defineProperty(globalThis, 'location', { get() { throw new Error('no location'); }, configurable: true });
    assert.equal(linkedPart('ar15'), null);
  } finally {
    if (had) Object.defineProperty(globalThis, 'location', had);
    else delete (globalThis as { location?: unknown }).location;
  }
});

test('an Open in Builder link keeps the visitor\'s own build: it opens it, or the factory build when there is none, and changes nothing', () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'location');
  const at = (search: string) => Object.defineProperty(globalThis, 'location', { value: { search, origin: 'https://example.test', pathname: '/' }, configurable: true });
  try {
    const base = baseSelection(ar15);
    const barrel = ar15.parts.find((p) => p.slot === 'barrel' && p.id !== base.barrel)!;
    const mine = { ...base, barrel: ar15.parts.find((p) => p.slot === 'barrel' && p.id !== base.barrel && p.id !== barrel.id)!.id };
    const theirGlock = baseSelection(glock);
    // The part named doesn't go into the build: the link reads exactly as the plain builder link.
    at('?b=ar15~');
    const plain = readSharedLink();
    at(`?b=ar15~&part=${barrel.id}`);
    const shared = readSharedLink();
    assert.deepEqual(shared, plain);
    assert.equal(linkNamesNoParts(), true);
    // A build in progress on that builder stays exactly as it is, with no Undo toast; so do builds on other builders.
    const kept = { platform: 'glock9', selections: { ar15: mine, glock9: theirGlock } };
    const opened = openDraft(kept, keptOpen(null), shared, linkNamesNoParts(), []);
    assert.equal(opened.draft.platform, 'ar15');
    assert.deepEqual(opened.draft.selections, { ar15: mine, glock9: theirGlock });
    assert.equal(opened.undo, null);
    assert.equal(opened.said, '');
    // No build there yet: the factory build, still with nothing replaced and no toast.
    const fresh = openDraft({ platform: 'glock9', selections: { glock9: theirGlock } }, keptOpen(null), shared, linkNamesNoParts(), []);
    assert.deepEqual(fresh.draft.selections, { glock9: theirGlock, ar15: base });
    assert.equal(fresh.undo, null);
  } finally {
    if (had) Object.defineProperty(globalThis, 'location', had);
    else delete (globalThis as { location?: unknown }).location;
  }
});

test('the app opens the linked part\'s picker with the part first, as a home page price drop does, and never puts it in the build', () => {
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  // The part starts as the price drop's does: the builder opens on its slot's picker, which lists it first.
  assert.ok(app.includes('  const [startPart, setStartPart] = useState<Part | null>(() => (shared ? linkedPart(shared.platform) : null));'));
  assert.ok(app.includes("  useEffect(() => { if (route === 'build') setStartPart(null); }, [route]);"));
  assert.equal(app.match(/linkedPart\(/g)?.length, 1, 'read once, only for the opening state');
  // The link's address is cleaned before the picker's own Back entry is made (the picker's effect runs before the
  // app's own effects), so Back from that picker stays on the builder.
  assert.ok(app.includes("  useBeforePaint(() => { if (shared) history.replaceState(null, '', location.pathname + (location.hash || '#build')); }, [shared]);"));
  assert.equal(app.match(/history\.replaceState\(null, '', location\.pathname/g)?.length, 1);
  const builder = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.ok(builder.includes('const [openSlot, setOpenSlot] = useState<string | null>(startPart?.slot ?? null);'));
  assert.ok(builder.includes('focusId={startPart?.slot === openSlotObj.id ? startPart.id : undefined}'));
  // The picker lists it first, with its prices open, even for another model, and Hide Conflicts never hides it.
  const picker = readFileSync('src/Picker.tsx', 'utf8');
  assert.ok(picker.includes('sortCandidates(all.filter((c) => !hideConflicts || c.sev !== \'error\' || c.part.id === selectedId || c.part.id === focusId), sort, focusId, selectedId)'));
  assert.ok(picker.includes('  const conflicts = all.filter((c) => c.sev === \'error\' && c.part.id !== selectedId && c.part.id !== focusId).length;'));
  assert.ok(picker.includes('open={c.part.id === focusId || c.part.id === selectedId}'));
  assert.ok(picker.includes('useState(!!focusId && !!model?.parts && !model.parts(platform.parts.find((p) => p.id === focusId)!))'));
});

test('Back from a picker an Open in Builder link opened stays on the builder: the address is cleaned in a layout effect, the drawer\'s entry is made in a passive one', () => {
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  // A layout effect in the browser (it runs before every passive effect, the picker's included); a plain effect when
  // the home page is drawn ahead of time.
  assert.ok(app.includes("\nconst useBeforePaint = typeof document === 'undefined' ? useEffect : useLayoutEffect;\n"));
  assert.equal(app.match(/useLayoutEffect/g)?.length, 2, 'the import and the one definition');
  assert.equal(app.match(/useBeforePaint/g)?.length, 2, 'the definition and the one use');
  assert.equal(app.match(/useBeforePaint\(\(\) => \{ if \(shared\) history\.replaceState/g)?.length, 1);
  // useDrawer gives the drawer its history entry in a passive effect, so App's layout effect has already cleaned the
  // address by then. A layout effect there would run first (children before parents) and the clean-up would replace it.
  const ui = readFileSync('src/ui.tsx', 'utf8').replace(/\r\n/g, '\n');
  const start = ui.indexOf('export function useDrawer(');
  const body = ui.slice(start, ui.indexOf('\n}\n', start));
  assert.ok(start > 0);
  assert.ok(body.includes('\n  // A passive effect on purpose: App cleans an opened link\'s address in a layout effect, which must come before\n  // this drawer\'s history entry (holdDrawer), or Back from a picker the link opened would leave the builder.\n  useEffect(() => {\n'));
  assert.ok(!/useLayoutEffect|useBeforePaint/.test(body));
  assert.ok(body.indexOf('holdDrawer(') > body.indexOf('useEffect(() => {'));
});

test('the Open in Builder links write their & as &amp; in the page', () => {
  const html = platformPage(PAGE_VIEWS.find((p) => p.pageId === 'ar15')!);
  const first = ar15.parts[0];
  assert.ok(html.includes(`href="/?b=ar15~&amp;part=`));
  assert.ok(!/href="\/\?b=[^"]*&part=/.test(html), 'a bare & in an href');
  assert.ok(html.includes(`href="/?b=ar15~&amp;part=${first.id}"`), first.id);
  const guide = guidePage(GUIDES[0]);
  assert.ok(guide.includes(`~&amp;part=`));
  assert.ok(!/href="\/\?b=[^"]*&part=/.test(guide));
});

test('the part is honoured only on the bare builder links the site writes, never on a link that carries a build', () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'location');
  const at = (search: string) => Object.defineProperty(globalThis, 'location', { value: { search, origin: 'https://example.test', pathname: '/' }, configurable: true });
  const linkedPart = (Store as Record<string, unknown>).linkedPart as (platform: string) => Part | null;
  try {
    const base = baseSelection(ar15);
    const barrel = ar15.parts.find((p) => p.slot === 'barrel' && p.id !== base.barrel)!;
    at(`?b=ar15~&part=${barrel.id}`);
    assert.equal(linkedPart('ar15'), barrel);
    // A link naming parts (it replaces the build, with Undo): no picker over that toast.
    for (const b of [`ar15~${base.barrel}`, `ar15~${Object.values(base).join('.')}`, `ar15~${barrel.id}`, 'ar15~made-up-part']) {
      at(`?b=${encodeURIComponent(b)}&part=${barrel.id}`);
      assert.equal(linkedPart('ar15'), null, b);
    }
    // No builder link at all.
    at(`?part=${barrel.id}`);
    assert.equal(linkedPart('ar15'), null);
  } finally {
    if (had) Object.defineProperty(globalThis, 'location', had);
    else delete (globalThis as { location?: unknown }).location;
  }
});

// Interface audit coverage (check-data, scripts/interface-audit.ts): the fit rules it used to skip.
import { IFACES, NEEDS, auditInterfaces, interfaceValueProblems } from './interface-audit';

/** The catalog with `id`'s builder changed by `change`. */
const auditWith = (id: string, change: (p: Platform) => Platform) => PLATFORMS.map((p) => (p.id === id ? change(p) : p));
/** A builder with extra parts added. */
const withParts = (...extra: Part[]) => (p: Platform): Platform => ({ ...p, parts: [...p.parts, ...extra] });
/** A builder whose rules have lost their hard conflicts between two slots. */
const losingRule = (sa: string, sb: string) => (p: Platform): Platform =>
  ({ ...p, rules: (b, place) => p.rules(b, place).filter((i) => !(i.severity === 'error' && i.slots.includes(sa) && i.slots.includes(sb))) });
/** A copy of one of the builder's parts under a new id, with some attrs changed (undefined removes one). */
const seed = (id: string, from: string, attrs: Record<string, unknown>): Part => {
  const base = PLATFORMS.find((p) => p.id === id)!.parts.find((x) => x.id === from)!;
  const next = { ...base.attrs, ...attrs } as Record<string, unknown>;
  for (const [k, v] of Object.entries(attrs)) if (v === undefined) delete next[k];
  return { ...base, id: `${from}-seeded`, sameAs: undefined, attrs: next as Part['attrs'] };
};

// Each newly covered rule: [builder, slot a, slot b, a seeded part that makes the catalog hold a conflicting pair
// (none where the catalog already has one)].
const NEW_RULES: [string, string, string, Part[]][] = [
  ['ar10', 'lower', 'upper', [seed('ar10', 'a10-upper-aero', { pattern: 'armalite' })]],
  ['ar10', 'lower', 'lpk', []],
  ['ar10', 'upper', 'handguard', [seed('ar10', 'a10-hg-atlas', { pattern: 'armalite' })]],
  ['ar10', 'upper', 'barrel', [seed('ar10', 'a10-bbl-psa18', { family: 'Armalite' })]],
  ['ar10', 'upper', 'bcg', []],
  ['ar10', 'upper', 'gastube', [seed('ar10', 'a10-gt-mid', { family: 'Armalite' })]],
  ['ar10', 'upper', 'charging', [seed('ar10', 'a10-ch-dpms', { family: 'Armalite' })]],
  ['ar10', 'lower', 'mag', [seed('ar10', 'a10-mag-pmag', { family: 'M14' })]],
  ['ar9', 'lower', 'lpk', []],
  ['ar9', 'barrel', 'muzzle', [seed('ar9', 'a9-mz-kak', { thread: '5/8x24' })]],
  ['ar15', 'handguard', 'gasblock', []],
  ['ar15', 'handguard', 'barrel', []],
  ['ar15', 'stock', 'buffer', []],
  ['glock9', 'frame', 'fcg', []],
  ['glock20', 'frame', 'slide', []],
  ['p320', 'grip', 'slide', []],
  ['p320', 'slide', 'mag', []],
];

test('the interface audit covers the AR-10, AR-9, AR-15, Glock, G20/21 and P320 rules it used to skip', () => {
  for (const [id, sa, sb] of NEW_RULES)
    assert.ok(IFACES.some((f) => f.platform === id && ((f.a === sa && f.b === sb) || (f.a === sb && f.b === sa))), `${id} ${sa}/${sb}`);
  // The 29 interfaces it checked before are all still there.
  assert.ok(IFACES.length >= 29 + NEW_RULES.length);
});

test('the interface audit passes on the catalog, also with each seeded part added', () => {
  assert.deepEqual(auditInterfaces(PLATFORMS).problems, []);
  assert.deepEqual(interfaceValueProblems(PLATFORMS), []);
  for (const [id, sa, sb, extra] of NEW_RULES) {
    if (!extra.length) continue;
    const cat = auditWith(id, withParts(...extra));
    assert.deepEqual(auditInterfaces(cat).problems, [], `${id} ${sa}/${sb}`);
    assert.deepEqual(interfaceValueProblems(cat), [], `${id} ${sa}/${sb}`);
  }
});

test('the interface audit catches each newly covered rule going missing', () => {
  for (const [id, sa, sb, extra] of NEW_RULES) {
    const { problems } = auditInterfaces(auditWith(id, (p) => losingRule(sa, sb)(withParts(...extra)(p))));
    const hit = problems.filter((l) => l.startsWith(`${id}: `) && l.includes('NOT flagged'));
    assert.ok(hit.length > 0, `${id} ${sa}/${sb}: ${problems.join(' | ') || 'no problems'}`);
  }
});

test('the interface audit catches a part missing the value its rules read, or carrying an unknown one', () => {
  const cases: [string, Part, RegExp][] = [
    // ar10.ts reads `part.attrs.family &&`: an AR-10 barrel, BCG or gas tube with no family would fit every upper.
    ['ar10', seed('ar10', 'a10-bbl-psa18', { family: undefined }), /a10-bbl-psa18-seeded has family=undefined/],
    ['ar10', seed('ar10', 'a10-bcg-psa', { family: undefined }), /a10-bcg-psa-seeded has family=undefined/],
    ['ar10', seed('ar10', 'a10-gt-mid', { family: undefined }), /a10-gt-mid-seeded has family=undefined/],
    ['ar10', seed('ar10', 'a10-upper-aero', { pattern: 'Armalite' }), /a10-upper-aero-seeded has pattern="Armalite"/],
    ['ar10', seed('ar10', 'a10-lpk-dpms', { family: 'dpms' }), /a10-lpk-dpms-seeded has family="dpms"/],
    ['ar9', seed('ar9', 'a9-lpk-psa', { epc: undefined }), /a9-lpk-psa-seeded has epc=undefined/],
    ['ar9', seed('ar9', 'a9-buf-std', { oz: undefined }), /a9-buf-std-seeded has oz=undefined/],
    ['ar15', seed('ar15', 'ar-gb-aero750', { profile: undefined }), /ar-gb-aero750-seeded has profile=undefined/],
    ['ar15', seed('ar15', 'ar-hg-moe', { dropIn: undefined }), /ar-hg-moe-seeded has dropIn=undefined/],
    ['ar15', seed('ar15', 'ar-hg-psa', { freeFloat: undefined }), /ar-hg-psa-seeded has freeFloat=undefined/],
    ['ar15', seed('ar15', 'ar-stock-psa', { fits: ['carbine', 'A5'] }), /ar-stock-psa-seeded has fits=\["carbine","A5"\]/],
    ['ar15', seed('ar15', 'ar-buf-psa', { tube: undefined }), /ar-buf-psa-seeded has tube=undefined/],
    ['glock9', seed('glock9', 'g19-frame-g5', { gen: 'Gen5' }), /g19-frame-g5-seeded has gen="Gen5"/],
    ['glock9', seed('glock9', 'g-fcg-oem5', { family: 'gen5' }), /g-fcg-oem5-seeded has family="gen5"/],
    ['glock20', seed('glock20', 'gl-slide-20g4', { gen: undefined }), /gl-slide-20g4-seeded has gen=undefined/],
    ['glock20', seed('glock20', 'gl-frame-g3', { gen: 'Gen3' }), /gl-frame-g3-seeded has gen="Gen3"/],
    ['p320', seed('p320', 'p-grip-45', { caliber: '.45 ACP' }), /p-grip-45-seeded has caliber="\.45 ACP"/],
    ['p320', seed('p320', 'p-grip-carry', { size: 'xcarry' }), /p-grip-carry-seeded has size="xcarry"/],
    ['p320', seed('p320', 'p-slide-compact', { length: 'carry' }), /p-slide-compact-seeded has length="carry"/],
  ];
  for (const [id, part, want] of cases) {
    const problems = interfaceValueProblems(auditWith(id, withParts(part)));
    assert.ok(problems.some((l) => want.test(l)), `${part.id}: ${problems.join(' | ') || 'no problems'}`);
  }
  // The silent pass itself: with no family the AR-10 rules let the barrel onto an upper; the pairing audit reports it.
  const { problems } = auditInterfaces(auditWith('ar10', withParts(seed('ar10', 'a10-bbl-psa18', { family: undefined }))));
  assert.ok(problems.some((l) => l.includes('a10-bbl-psa18-seeded') && l.includes('NOT flagged')), problems.join(' | '));
  // A broken stock list makes the AR-15 rule throw; the audit reports it instead of stopping.
  const thrown = auditInterfaces(auditWith('ar15', withParts(seed('ar15', 'ar-stock-psa', { fits: undefined })))).problems;
  assert.ok(thrown.some((l) => l.includes('ar-stock-psa-seeded') && l.includes('the rules failed')), thrown.join(' | '));
});

test('the interface audit reads no nightly file: no data imports, and prices and weights change nothing', () => {
  const src = readFileSync('scripts/interface-audit.ts', 'utf8');
  const imports = [...src.matchAll(/^import\b[^;]*?from\s+'([^']+)'/gm)].map((m) => m[1]);
  assert.deepEqual(imports.sort(), ['../src/engine', '../src/types']);
  assert.ok(!/readFileSync|require\(|data\/|\.json/.test(src.replace(/^\/\/.*$/gm, '')), 'the audit reads a file');
  // The engine it uses imports only types.
  const engine = readFileSync('src/engine.ts', 'utf8');
  for (const m of engine.matchAll(/^import\b([^;]*?)from\s+'([^']+)'/gm)) assert.ok(/^\s*type\b/.test(m[1]), `src/engine.ts imports ${m[2]}`);
  // Same result with every price and weight gone, or every price changed.
  const stripped = PLATFORMS.map((p) => ({ ...p, parts: p.parts.map((x) => ({ ...x, offers: [], weight: undefined, pausedThrough: undefined })) }));
  const doubled = PLATFORMS.map((p) => ({ ...p, parts: p.parts.map((x) => ({ ...x, offers: x.offers.map((o) => ({ ...o, price: o.price * 2, inStock: !o.inStock })) })) }));
  const real = auditInterfaces(PLATFORMS);
  assert.deepEqual(auditInterfaces(stripped), real);
  assert.deepEqual(auditInterfaces(doubled), real);
  assert.deepEqual(interfaceValueProblems(stripped), interfaceValueProblems(PLATFORMS));
  assert.ok(NEEDS.length > 0);
});

test('the interface audit still has each of the 29 interfaces it checked before', () => {
  const ORIGINAL: [string, string, string, string, string][] = [
    ['ar15', 'barrel', 'thread', 'muzzle', 'thread'], ['ar15', 'barrel', 'journal', 'gasblock', 'journal'],
    ['ar15', 'barrel', 'gas', 'gastube', 'length'], ['ar15', 'barrel', 'bolt', 'bcg', 'bolt'],
    ['ar10', 'barrel', 'thread', 'muzzle', 'thread'], ['ar9', 'lower', 'mag', 'mag', 'family'],
    ['ar10', 'barrel', 'journal', 'gasblock', 'journal'], ['ar10', 'barrel', 'gas', 'gastube', 'length'],
    ['glock9', 'barrel', 'thread', 'muzzle', 'thread'], ['glock9', 'slide', 'family', 'barrel', 'family'],
    ['glock9', 'slide', 'bbl', 'barrel', 'len'], ['glock9', 'slide', 'family', 'spk', 'family'],
    ['glock9', 'slide', 'rsa', 'rsa', 'rsa'], ['glock43x', 'slide', 'len', 'barrel', 'len'],
    ['p320', 'slide', 'length', 'barrel', 'length'], ['p320', 'slide', 'caliber', 'barrel', 'caliber'],
    ['p320', 'slide', 'length', 'spring', 'length'], ['glock20', 'barrel', 'thread', 'muzzle', 'thread'],
    ['glock20', 'slide', 'cal', 'barrel', 'cal'], ['glock20', 'slide', 'rsa', 'rsa', 'rsa'],
    ['glock20', 'slide', 'cal', 'mag', 'cal'], ['p365', 'slide', 'barrelLen', 'barrel', 'len'],
    ['p365', 'slide', 'springLen', 'spring', 'len'], ['mp2', 'slide', 'size', 'barrel', 'size'],
    ['mp2', 'slide', 'size', 'rsa', 'size'], ['mp2', 'barrel', 'thread', 'muzzle', 'thread'],
    ['hellcat', 'slide', 'size', 'barrel', 'size'], ['hellcat', 'slide', 'size', 'rsa', 'size'],
    ['hellcat', 'barrel', 'thread', 'muzzle', 'thread'],
  ];
  assert.equal(ORIGINAL.length, 29);
  for (const [id, a, ka, b, kb] of ORIGINAL)
    assert.ok(IFACES.some((f) => f.platform === id && f.a === a && f.b === b && f.label === `${a}.${ka} = ${b}.${kb}`), `${id} ${a}.${ka} = ${b}.${kb}`);
});

test('the interface audit checks the remaining fit values: AR-10 patterns and families, P320 slide caliber, AR-9 hold-open', () => {
  const cases: [string, Part, RegExp][] = [
    ['ar10', seed('ar10', 'a10-lower-aero', { pattern: 'DPMS-high' }), /a10-lower-aero-seeded has pattern="DPMS-high"/],
    ['ar10', seed('ar10', 'a10-hg-atlas', { pattern: undefined }), /a10-hg-atlas-seeded has pattern=undefined/],
    ['ar10', seed('ar10', 'a10-ch-dpms', { family: undefined }), /a10-ch-dpms-seeded has family=undefined/],
    ['ar10', seed('ar10', 'a10-mag-pmag', { family: undefined }), /a10-mag-pmag-seeded has family=undefined/],
    // p320.ts tests slide caliber === '.45 ACP', so a slide spelled '45' would take the 9mm grip silently.
    ['p320', seed('p320', 'p-slide-45', { caliber: '45' }), /p-slide-45-seeded has caliber="45"/],
    // ar9.ts tests lrbho === 'aero', so a misspelled EPC-9 lower would take a standard parts kit silently.
    ['ar9', seed('ar9', 'a9-lower-aero', { lrbho: 'Aero' }), /a9-lower-aero-seeded has lrbho="Aero"/],
  ];
  for (const [id, part, want] of cases) {
    const problems = interfaceValueProblems(auditWith(id, withParts(part)));
    assert.ok(problems.some((l) => want.test(l)), `${part.id}: ${problems.join(' | ') || 'no problems'}`);
  }
  // A lower with no hold-open of its own (like the Colt-magazine a9-lower-spikes) is fine.
  assert.deepEqual(interfaceValueProblems(auditWith('ar9', withParts(seed('ar9', 'a9-lower-psa', { lrbho: undefined })))), []);
  assert.ok(NEEDS.some((n) => n.platform === 'p320' && n.slot === 'slide' && n.attr === 'caliber'));
  assert.ok(NEEDS.some((n) => n.platform === 'ar9' && n.slot === 'lower' && n.attr === 'lrbho'));
});

test('the interface audit reports a checked slot that has no parts left', () => {
  const cat = auditWith('ar10', (p) => ({ ...p, parts: p.parts.filter((x) => x.slot !== 'charging') }));
  assert.ok(interfaceValueProblems(cat).includes('ar10: no parts in charging (charging.family)'), interfaceValueProblems(cat).join(' | '));
  assert.ok(auditInterfaces(cat).problems.some((l) => l.startsWith('ar10: no parts in charging')), auditInterfaces(cat).problems.join(' | '));
});

/* ------------------------------------------------ Compare table semantics (PR 4, 2026-12-11) */

/** The Compare page with two builds, as the tests above draw it. */
const comparePair = (a: CompareItemLike, b: CompareItemLike) => strip(renderToStaticMarkup(createElement(ComparePage, {
  items: [{ kind: 'Saved', platform: 'ar15', ...a }, { kind: 'Saved', platform: 'ar15', ...b }], onSet: noop, saved: [], current: null, lastPlatform: 'ar15', onOpen: noop,
})));
type CompareItemLike = { name: string; selection: Selection; platform?: string };

/** Each `role="table"` on the page: its label id and its rows, each row's cells as [role, opening tag, text]. */
function compareTables(html: string) {
  return html.split('<div role="table"').slice(1).map((chunk) => {
    const body = chunk.slice(0, chunk.indexOf('</section>'));
    const labelledBy = body.match(/^ aria-labelledby="([^"]+)">/)?.[1];
    const rows = body.split(/(?=<div [^>]*role="row")/).slice(1).map((row) => ({
      tag: row.match(/^<div [^>]*>/)![0],
      cells: [...row.matchAll(/<span ([^>]*role="(cell|rowheader|columnheader)"[^>]*)>(.*?)<\/span>(?=<span [^>]*role="(?:cell|rowheader|columnheader)"|<\/div>)/g)]
        .map((m) => ({ role: m[2], attrs: m[1], text: m[3].replace(/<[^>]+>/g, '') })),
    }));
    return { labelledBy, rows };
  });
}

test('Compare: At a Glance and Part by Part are tables a screen reader can walk, with each column named for its build', () => {
  const sa = { ...baseSelection(ar15), ...CLEAN_SHORT_AR15['ar-bbl-ba115'] };
  const html = comparePair({ name: 'Lightweight 11.5', selection: sa }, { name: 'Basic Rifle', selection: baseSelection(ar15) });
  const tables = compareTables(html);
  assert.equal(tables.length, 2, 'one table per section');
  // Each table takes its name from its section's own visible heading.
  const titles = ['At a Glance', 'Part by Part'];
  tables.forEach((t, i) => {
    assert.ok(t.labelledBy, titles[i]);
    assert.ok(html.includes(`<h2 class="card-title" id="${t.labelledBy}">${titles[i]}</h2>`), titles[i]);
  });
  for (const t of tables) {
    // The first row names the columns, hidden from sight: an empty corner, then Build A and Build B by name.
    const [head, ...rows] = t.rows;
    assert.equal(head.tag, '<div class="sr" role="row">');
    assert.deepEqual(head.cells.map((c) => [c.role, c.text]), [['cell', ''], ['columnheader', 'Build A: Lightweight 11.5'], ['columnheader', 'Build B: Basic Rifle']]);
    assert.ok(rows.length > 0);
    // Every row has the same three cells: its label as the row header, then one cell per build.
    for (const r of rows) {
      assert.match(r.tag, /^<div class="cmp-grid cmp-row[^"]*" role="row">$/, r.tag);
      assert.deepEqual(r.cells.map((c) => c.role), ['rowheader', 'cell', 'cell'], r.tag + r.cells.map((c) => c.text).join('|'));
      assert.match(r.cells[0].attrs, /^class="cmp-label" role="rowheader"$/);
      for (const c of r.cells.slice(1)) assert.match(c.attrs, /^class="cmp-cell[^"]*" role="cell"$/);
    }
  }
  // One part row per slot, in the platform's order.
  assert.deepEqual(tables[1].rows.slice(1).map((r) => r.cells[0].text), ar15.slots.map((s) => s.name));
  assert.equal(tables[0].rows[1].cells[0].text, 'Total at Best Prices');
  // The ids on the page are still all different.
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'unique ids');
});

test('Compare: the table semantics add no visible words and leave the visible markup as it was', () => {
  const sa = { ...baseSelection(ar15), ...CLEAN_SHORT_AR15['ar-bbl-ba115'] };
  const html = comparePair({ name: 'Side One', selection: sa }, { name: 'Side Two', selection: baseSelection(ar15) });
  // The only new words are the two hidden column headers, plain labels with the builds' own names.
  const heads = [...html.matchAll(/<div class="sr" role="row">(.*?)<\/div>/g)].map((m) => m[1]);
  assert.equal(heads.length, 2);
  for (const h of heads) assert.equal(h, '<span role="cell"></span><span role="columnheader">Build A: Side One</span><span role="columnheader">Build B: Side Two</span>');
  const seen = html.replace(/<div class="sr" role="row">.*?<\/div>/g, '');
  assert.doesNotMatch(seen, /Build A:|Build B:/, 'no build label outside the hidden rows');
  // Take away just the hidden rows, the roles, the table wrappers and the heading ids: the old markup is what's left.
  const old = seen
    .replace(/<div role="table" aria-labelledby="[^"]+">/g, '')
    .replace(/ role="(?:row|rowheader|cell)"/g, '')
    .replace(/(<h2 class="card-title") id="[^"]+"/g, '$1');
  assert.ok(old.includes('<section class="card cmp-table" aria-label="Totals"><h2 class="card-title">At a Glance</h2><div class="cmp-grid cmp-row"><span class="cmp-label">Total at Best Prices</span><span class="cmp-cell'), 'At a Glance');
  assert.ok(old.includes('<span>Only Show Differences</span></label></div><div class="cmp-grid cmp-row'), 'Part by Part');
  // The wrappers carry no class or style, so the card's padding and the rows' grid are untouched on every screen size.
  assert.equal(html.split('<div role="table"').length - 1, 2);
  assert.doesNotMatch(html, /role="table"[^>]*(class|style)=/);
  // Each table closes inside its own section: two closing tags where one row used to end the section.
  assert.equal((old.match(/<\/div><\/div><\/section>/g) ?? []).length, 2);
});

test('Compare: Only Show Differences keeps the table whole, and two identical builds show the plain sentence, not an empty table', () => {
  // The facts the page builds, through the page itself: one changed slot.
  const a = baseSelection(ar15);
  const other = ar15.parts.find((p) => p.slot === 'grip' && p.id !== a.grip)!;
  const b: Selection = { ...a, grip: other.id };
  const item = (name: string, selection: Selection) => factsOf({ kind: 'Saved', name, platform: 'ar15', selection });
  type Facts = ReturnType<typeof factsOf>;
  const rows = (fa: Facts, fb: Facts, onlyDiff: boolean) => strip(renderToStaticMarkup(createElement(PartRows, { fa, fb, onlyDiff })));
  const diff = rows(item('One', a), item('Two', b), true);
  const [t] = compareTables(`<div role="table"${diff.slice('<div role="table"'.length)}</section>`);
  assert.ok(diff.startsWith('<div role="table" aria-labelledby="'), diff.slice(0, 80));
  assert.deepEqual(t.rows[0].cells.map((c) => c.text), ['', 'Build A: One', 'Build B: Two']);
  assert.deepEqual(t.rows.slice(1).map((r) => r.cells[0].text), [ar15.slots.find((s) => s.id === 'grip')!.name]);
  assert.deepEqual(t.rows[1].cells.map((c) => c.role), ['rowheader', 'cell', 'cell']);
  // Nothing differs: the existing sentence alone, with no table around it.
  assert.equal(rows(item('One', a), item('Two', a), true), '<p class="dim cmp-none">These two builds use the same parts.</p>');
});

test('Compare: a slot one platform lacks and an own part not in our list still fill one cell each, so every row keeps three', () => {
  // An AR-15 with its own grip (not in our list) against a Glock: every slot is missing on one side or the other.
  const a: Selection = { ...baseSelection(ar15), grip: '', '+grip': 'other' };
  assert.ok(ownedOf(a).other.has('grip'), 'the own-part mark took');
  const html = comparePair({ name: 'Rifle', selection: a }, { name: 'Pistol', selection: baseSelection(glock), platform: glock.id });
  const [, parts] = compareTables(html);
  const [head, ...rows] = parts.rows;
  assert.deepEqual(head.cells.map((c) => [c.role, c.text]), [['cell', ''], ['columnheader', 'Build A: Rifle'], ['columnheader', 'Build B: Pistol']]);
  assert.equal(rows.length, ar15.slots.length + glock.slots.filter((s) => !ar15.slots.some((x) => x.id === s.id)).length);
  for (const r of rows) assert.deepEqual(r.cells.map((c) => c.role), ['rowheader', 'cell', 'cell'], r.cells.map((c) => c.text).join('|'));
  // The two branches, each inside its own cell.
  const own = rows.find((r) => r.cells[0].text === ar15.slots.find((s) => s.id === 'grip')!.name)!;
  assert.equal(own.cells[1].text, 'Your own part, not in our listYou Own It');
  assert.match(own.cells[1].attrs, /^class="cmp-cell" role="cell"$/);
  const notOnGlock = `Not on a ${glock.name}`;
  const notOnAr = `Not on a ${ar15.name}`;
  assert.ok(rows.some((r) => r.cells[2].text === notOnGlock && r.cells[2].attrs === 'class="cmp-cell dim" role="cell"'), notOnGlock);
  assert.ok(rows.some((r) => r.cells[1].text === notOnAr && r.cells[1].attrs === 'class="cmp-cell dim" role="cell"'), notOnAr);
  assert.ok(html.includes(`<span class="cmp-cell dim" role="cell">${notOnGlock}</span>`));
  assert.ok(html.includes('<span class="cmp-cell" role="cell"><span class="dim">Your own part, not in our list</span>'));
});

/* ------------------------------------------------------------------ card drawings wait until the card comes near the screen */

/** A stand-in IntersectionObserver: it keeps what it was handed, so a test can say when a card comes near. */
class FakeObserver {
  static made: FakeObserver[] = [];
  watched: Element[] = [];
  disconnected = 0;
  constructor(readonly call: (entries: { isIntersecting: boolean }[]) => void, readonly options: { rootMargin?: string }) { FakeObserver.made.push(this); }
  observe(el: Element) { this.watched.push(el); }
  disconnect() { this.disconnected += 1; }
}
/** A stand-in page for watchNear: the observer above, and the beforeprint listeners it was given. */
const fakePage = (observer: unknown = FakeObserver) => {
  const listeners = new Set<() => void>();
  return {
    IntersectionObserver: observer, listeners,
    addEventListener: (type: string, f: () => void) => { assert.equal(type, 'beforeprint'); listeners.add(f); },
    removeEventListener: (type: string, f: () => void) => { assert.equal(type, 'beforeprint'); listeners.delete(f); },
  };
};
/** Waits (a few turns at most) for the drawing code, which every card test below needs drawn. */
async function drawingsReady() {
  for (let i = 0; i < 50; i++) {
    if (!renderToStaticMarkup(createElement(Drawings.Blueprint, { platform: ar15, build: toBuild(ar15, baseSelection(ar15)), place: {}, states: {}, compact: true })).includes('bp-loading')) return;
    await new Promise((done) => setTimeout(done, 10));
  }
  assert.fail('the drawings never loaded');
}
/** A card's thumbnail box, as drawn. */
const thumbOf = (card: string) => card.match(/<div class="thumb">(.*?)<\/div><div class="build-card-body">/)![1];
const lazyCard = (p: Platform, sel: Selection) => strip(renderToStaticMarkup(createElement(BuildCard, { platformId: p.id, selection: sel, title: 'A build', titleId: 'card-a', meta: 'meta', actions: null })));
const PLACEHOLDER = '<svg class="bp bp-loading bp-thumb" aria-hidden="true"></svg>';

test('card drawings: with no IntersectionObserver (these tests, old browsers, the pre-built page) every card draws at once, as before', async () => {
  await drawingsReady();
  assert.equal(typeof (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver, 'undefined');
  for (const { p, sel } of DRAWN_BUILDS) {
    const build = toBuild(p, sel);
    const place = placementOf(sel);
    // The card's thumbnail is exactly the drawing every page drew before.
    const drawn = renderToStaticMarkup(createElement(Drawings.Blueprint, { platform: p, build, place, states: statesFor(p, build, place).states, compact: true }));
    assert.ok(drawn.startsWith('<svg class="bp bp-thumb"'), drawn.slice(0, 60));
    assert.equal(thumbOf(lazyCard(p, sel)), drawn, `${p.id} ${JSON.stringify(sel)}`);
  }
  // The whole Community page, All, with shared builds: every card drawn, none left waiting.
  forgetPlace();
  try {
    const shared = PLATFORMS.map((p, i) => sharedBuild(`lazy${i}`, p.id, `Shared ${i}`));
    CommunityView.rememberCommunity({ builds: shared });
    const html = communityHtml();
    const cards = drawnCards(html).length;
    assert.ok(cards >= FEATURED.length + shared.length, String(cards));
    assert.equal(html.match(/<svg class="bp bp-thumb"/g)?.length, cards);
    assert.doesNotMatch(html, /bp-loading/);
  } finally { forgetPlace(); }
});

test('card drawings: where the browser can watch, a card shows the same-size placeholder until it comes near, with the same name', async (t) => {
  await drawingsReady();
  const g = globalThis as { IntersectionObserver?: unknown };
  const sel = presetSelection(ar15, 'value');
  const eager = lazyCard(ar15, sel);
  g.IntersectionObserver = FakeObserver;
  t.after(() => { delete g.IntersectionObserver; });
  const lazy = lazyCard(ar15, sel);
  // Only the drawing differs: the placeholder the drawings already show while they load, in the same thumbnail box
  // (bp-thumb fills it, so nothing moves when the drawing arrives), hidden from screen readers.
  assert.equal(thumbOf(lazy), PLACEHOLDER);
  assert.equal(lazy.replace(PLACEHOLDER, thumbOf(eager)), eager);
  // The card is named by its title in both, and the placeholder adds no name or role of its own.
  for (const html of [eager, lazy]) {
    assert.ok(html.startsWith('<article class="build-card card" aria-labelledby="card-a">'), html.slice(0, 80));
    assert.ok(html.includes('<h3 id="card-a">A build</h3>'));
  }
  assert.doesNotMatch(thumbOf(lazy), /role=|aria-label=/);
  assert.match(thumbOf(eager), /^<svg class="bp bp-thumb" viewBox="[^"]+" role="img" aria-label="AR-15 build drawing">/);
  // The home page's tiles and Compare's heads are not cards: they draw at once even here, so the pre-built home is unchanged.
  const home = renderToStaticMarkup(createElement(HomePage, { onPick: noop, onStart: noop, onBrowse: noop }));
  assert.ok(home.includes('<svg class="bp bp-thumb"'));
  assert.doesNotMatch(home, /bp-loading/);
  for (const file of ['Compare.tsx', 'HomePage.tsx', 'BuilderPage.tsx']) assert.doesNotMatch(readFileSync(`src/${file}`, 'utf8'), /LazyBlueprint/, file);
  assert.doesNotMatch(readFileSync('scripts/prerender-home.tsx', 'utf8'), /BuildCard|LazyBlueprint/);
});

test('card drawings: watchNear draws a card once it comes within 600px of the screen, then stops watching, so it stays drawn', () => {
  const watchNear = (Drawings as unknown as { watchNear: (el: Element, near: (printing: boolean) => void, page: unknown) => (() => void) | null }).watchNear;
  assert.equal(typeof watchNear, 'function');
  assert.equal((Drawings as unknown as { NEAR_SCREEN: string }).NEAR_SCREEN, '600px');
  const el = {} as Element;
  // Coming near.
  FakeObserver.made = [];
  let page = fakePage();
  const calls: boolean[] = [];
  const stop = watchNear(el, (printing) => calls.push(printing), page);
  assert.equal(typeof stop, 'function');
  assert.equal(FakeObserver.made.length, 1);
  const [seen] = FakeObserver.made;
  assert.deepEqual(seen.options, { rootMargin: '600px' });
  assert.deepEqual(seen.watched, [el]);
  assert.equal(page.listeners.size, 1, 'it listens for printing');
  seen.call([{ isIntersecting: false }]);
  assert.deepEqual(calls, [], 'still far off');
  seen.call([{ isIntersecting: false }, { isIntersecting: true }]);
  assert.deepEqual(calls, [false]);
  assert.equal(seen.disconnected, 1);
  assert.equal(page.listeners.size, 0);
  // Once drawn, nothing takes it back or draws it again: scrolling away, coming back, printing.
  seen.call([{ isIntersecting: false }]);
  seen.call([{ isIntersecting: true }]);
  assert.deepEqual(calls, [false]);
  stop!();
  assert.deepEqual(calls, [false]);

  // Printing first: drawn at once, said to be for printing, and watching stops.
  FakeObserver.made = [];
  page = fakePage();
  const printed: boolean[] = [];
  watchNear(el, (printing) => printed.push(printing), page);
  [...page.listeners][0]();
  assert.deepEqual(printed, [true]);
  assert.equal(FakeObserver.made[0].disconnected, 1);
  assert.equal(page.listeners.size, 0);
  FakeObserver.made[0].call([{ isIntersecting: true }]);
  assert.deepEqual(printed, [true]);

  // A card that leaves the page first stops watching and is never drawn.
  FakeObserver.made = [];
  page = fakePage();
  const left: boolean[] = [];
  watchNear(el, (printing) => left.push(printing), page)!();
  assert.equal(FakeObserver.made[0].disconnected, 1);
  assert.equal(page.listeners.size, 0);
  FakeObserver.made[0].call([{ isIntersecting: true }]);
  assert.deepEqual(left, []);

  // No IntersectionObserver: nothing to watch with, so the card draws at once (null), and nothing is listened for.
  page = fakePage(null);
  assert.equal(watchNear(el, () => assert.fail('not called'), page), null);
  assert.equal(page.listeners.size, 0);
});

test('card drawings: the card asks for its drawing through LazyBlueprint, which starts drawn where nothing can watch and never goes back', () => {
  const ui = readFileSync('src/ui.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(ui.includes("import { LazyBlueprint } from './drawings';"));
  assert.ok(ui.includes('        <LazyBlueprint platform={platform} build={build} place={place} states={states} compact />'));
  assert.doesNotMatch(ui, /<Blueprint /);
  const src = readFileSync('src/drawings.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(src.includes(`export function LazyBlueprint(props: DrawingProps) {
  const [near, setNear] = useState(() => typeof IntersectionObserver !== 'function');
  const box = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (near || !box.current) return;
    const stop = watchNear(box.current, (printing) => (printing ? flushSync(() => setNear(true)) : startTransition(() => setNear(true))));
    if (!stop) setNear(true);
    return stop ?? undefined;
  }, [near]);
  return near ? <Blueprint {...props} /> : <Placeholder platform={props.platform} compact={props.compact} box={box} />;
}
`));
  // The placeholder is the one the drawings show while they load: written once, used by both.
  assert.equal(src.match(/bp-loading/g)?.length, 1);
  assert.ok(src.includes('  if (drawings) return <drawings.Blueprint {...props} />;\n  return <Placeholder platform={props.platform} compact={props.compact} />;\n'));
});

/* ---------------------------------------------- Compatibility card: Change / Add buttons and the dock's Fix badge */

test('the fix labels are owner-approved wording in constants', () => {
  const src = readFileSync('src/BuilderPage.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.equal(Builder.FIX_CHANGE_LABEL, 'Change');
  assert.equal(Builder.FIX_ADD_LABEL, 'Add');
  assert.equal(Builder.FIX_BADGE_LABEL, 'Fix');
  assert.ok(src.includes("/** Owner-approved wording (2026-12-11). */\nexport const FIX_CHANGE_LABEL = 'Change';"));
  assert.ok(src.includes("/** Owner-approved wording (2026-12-11). */\nexport const FIX_ADD_LABEL = 'Add';"));
  assert.ok(src.includes("/** Owner-approved wording (2026-12-11). */\nexport const FIX_BADGE_LABEL = 'Fix';"));
  assert.equal(Builder.SUMMARY_COMPAT_ID, 'summary-compat');
});

test('fixSlots: one button per named slot (at most two) on Conflict and Check items, none on Legal, Notes or no slot', () => {
  const build = toBuild(ar15, baseSelection(ar15));
  const none = ownedOf({});
  const filled = ar15.slots.find((s) => build[s.id])!;
  const empty = ar15.slots.find((s) => !build[s.id])!;
  const third = ar15.slots.find((s) => build[s.id] && s.id !== filled.id)!;
  const fix = (i: Issue, owned = none) => Builder.fixSlots(ar15, build, owned, i).map((f) => [f.slot.id, f.label]);
  // A filled slot reads Change <slot name>, an empty one Add <slot name>: the slot's name in title case, as the picker's title shows it.
  assert.deepEqual(fix({ severity: 'error', slots: [filled.id, empty.id], message: 'E' }), [[filled.id, `Change ${titleCase(filled.name)}`], [empty.id, `Add ${titleCase(empty.name)}`]]);
  assert.deepEqual(fix({ severity: 'warn', slots: [empty.id], message: 'W' }), [[empty.id, `Add ${titleCase(empty.name)}`]]);
  // Title case, not the list's sentence case: "Gas tube" reads "Gas Tube".
  assert.deepEqual(fix({ severity: 'error', slots: ['gastube'], message: 'E' }), [['gastube', 'Change Gas Tube']]);
  // A slot holding the builder's own unlisted part counts as filled.
  assert.deepEqual(fix({ severity: 'warn', slots: [empty.id], message: 'W' }, { owned: new Set(), other: new Set([empty.id]) }), [[empty.id, `Change ${titleCase(empty.name)}`]]);
  // Never more than two; a slot named twice gets one button; unknown slots get none. Two slots keep the issue's order.
  // Past two, empty slots come first (often the missing part is the fix), the rest in the issue's order.
  assert.deepEqual(fix({ severity: 'warn', slots: [filled.id, filled.id, third.id, empty.id], message: 'W' }).map((f) => f[0]), [empty.id, filled.id]);
  assert.deepEqual(fix({ severity: 'warn', slots: [filled.id, filled.id, third.id], message: 'W' }).map((f) => f[0]), [filled.id, third.id]);
  assert.deepEqual(fix({ severity: 'warn', slots: [filled.id, third.id, 'no-such-slot'], message: 'W' }).map((f) => f[0]), [filled.id, third.id]);
  assert.deepEqual(fix({ severity: 'error', slots: ['no-such-slot', filled.id], message: 'E' }).map((f) => f[0]), [filled.id]);
  // No buttons: legal points (a Change button beside a legal notice reads as advice), notes, and issues naming no slot.
  assert.deepEqual(fix({ severity: 'warn', slots: [filled.id], message: 'L', legal: true }), []);
  assert.deepEqual(fix({ severity: 'info', slots: [filled.id], message: 'N' }), []);
  assert.deepEqual(fix({ severity: 'error', slots: [], message: 'E' }), []);
});

test('the Compatibility card shows Change and Add buttons that open the slot\'s picker, and leaves Legal rows as they were', () => {
  const noop = () => {};
  const build = toBuild(ar15, baseSelection(ar15));
  const owned = ownedOf({});
  const filled = ar15.slots.find((s) => build[s.id])!;
  const empty = ar15.slots.find((s) => !build[s.id])!;
  const issues: Issue[] = [
    { severity: 'error', slots: [filled.id, empty.id], message: 'Conflict text' },
    { severity: 'warn', slots: [empty.id], message: 'Check text' },
    { severity: 'warn', slots: [filled.id], message: SBR_TEXT, legal: true },
    { severity: 'info', slots: [filled.id], message: 'Note text' },
    { severity: 'error', slots: [], message: 'Loose text' },
  ];
  const { states } = statesFor(ar15, build);
  const props = {
    platform: ar15, build, issues, aware: [], states, status: buildStatus(ar15, build, issues), total: totalOf(ar15, build), owned, openSaved: null,
    onSave: noop, onShare: async () => {}, onCopyLink: noop, onOpen: noop, onCompare: noop, onFindOwned: noop,
  };
  const html = renderToStaticMarkup(createElement(Summary, props));
  // The card is the dock badge's target: an id, focusable by script only, named by its title.
  assert.ok(html.includes('<section class="card" id="summary-compat" tabindex="-1" aria-labelledby="summary-compat-title"><h2 class="card-title" id="summary-compat-title">Compatibility</h2>'), 'card');
  assert.equal(html.split('id="summary-compat"').length - 1, 1);
  // Conflict: the text, then one button per slot on a line of their own, each described by the issue's text.
  const F = titleCase(filled.name);
  const E = titleCase(empty.name);
  assert.ok(html.includes(`<li class="issue error"><span class="issue-tag">Conflict</span><span><span id="summary-compat-0">Conflict text</span><span class="issue-fixes"><button type="button" class="chip" aria-describedby="summary-compat-0">Change ${F}</button><button type="button" class="chip" aria-describedby="summary-compat-0">Add ${E}</button></span></span></li>`), 'conflict row');
  assert.ok(html.includes(`<li class="issue warn"><span class="issue-tag">Check</span><span><span id="summary-compat-1">Check text</span><span class="issue-fixes"><button type="button" class="chip" aria-describedby="summary-compat-1">Add ${E}</button></span></span></li>`), 'check row');
  // The buttons' line wraps, and a long label wraps inside its button, so nothing runs off a narrow phone.
  const css = readFileSync('src/styles.css', 'utf8');
  assert.match(css, /\n\.issue-fixes \{ display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; \}\r?\n\.issue-fixes \.chip \{ white-space: normal; text-align: left; \}\r?\n/);
  // Legal: byte for byte the row it always was (the pin in the short-barrel test), no button.
  assert.ok(html.includes(`<li class="issue warn legal"><span class="issue-tag">Legal</span><span>${reactEsc(SBR_TEXT)}</span></li>`), 'legal row');
  // Notes and issues without a slot: unchanged, no button.
  assert.ok(html.includes('<li class="issue info"><span class="issue-tag">Note</span><span>Note text</span></li>'), 'note row');
  assert.ok(html.includes('<li class="issue error"><span class="issue-tag">Conflict</span><span>Loose text</span></li>'), 'no-slot row');
  assert.equal(html.split('aria-describedby="summary-compat-').length - 1, 3);
  // A press opens that slot's picker, through the same onOpen the parts list rows use.
  const opened: string[] = [];
  const press = (label: string) => (tree: ReactElement[]) => {
    const b = tree.find((e) => e.type === 'button' && e.props.children === label);
    assert.ok(b, label);
    b.props.onClick();
  };
  treeAfter(Summary, { ...props, onOpen: (s: string) => opened.push(s) }, [press(`Change ${F}`)]);
  treeAfter(Summary, { ...props, onOpen: (s: string) => opened.push(s) }, [press(`Add ${E}`)]);
  assert.deepEqual(opened, [filled.id, empty.id]);
  // Given onFix (the builder gives it), a press goes there instead, so the builder knows where focus goes back.
  const fixed: string[] = [];
  opened.length = 0;
  treeAfter(Summary, { ...props, onOpen: (s: string) => opened.push(s), onFix: (s: string) => fixed.push(s) }, [press(`Add ${E}`)]);
  assert.deepEqual([opened, fixed], [[], [empty.id]]);
  // The builder hands the summary its own picker opener, the parts list's; its onFix notes the slot, then opens the same picker.
  const src = readFileSync('src/BuilderPage.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.match(src, /<PartsList [^>]*onOpen=\{setOpenSlot\}/);
  assert.match(src, /<Summary[\s\S]*?onOpen=\{setOpenSlot\}[\s\S]*?onFix=\{openFromFix\}/);
  assert.ok(src.includes('  const openFromFix = (id: string) => { fixFor.current = id; setOpenSlot(id); };\n'));
});

test('after a picker a Compatibility button opened closes and the button has gone, focus goes to the card, else to the slot\'s row', () => {
  // The slot's row button in the parts list carries an id to come back to.
  assert.equal(Builder.rowOpenId('barrel'), 'row-open-barrel');
  const noop = () => {};
  const build = toBuild(ar15, baseSelection(ar15));
  const { issues, states } = statesFor(ar15, build);
  const list = renderToStaticMarkup(createElement(PartsList, { platform: ar15, build, issues, states, hover: null, onHover: noop, onOpen: noop, onRemove: noop, mounts: {}, onMount: noop, owned: ownedOf({}), onToggleOwn: noop }));
  for (const s of ar15.slots) assert.equal(list.split(`<button class="part-main" id="row-open-${s.id}">`).length - 1, 1, s.id);
  // Focus is on nothing (the page's body): the card if it's still there, else the row.
  const focused: string[] = [];
  const body = { tag: 'body' };
  const page = (activeElement: unknown, ids: string[]) => ({ activeElement, body, getElementById: (id: string) => (ids.includes(id) ? { focus: () => focused.push(id) } : null) });
  Builder.returnFromFix(page(body, ['summary-compat', 'row-open-barrel']) as never, 'barrel');
  Builder.returnFromFix(page(body, ['row-open-barrel']) as never, 'barrel');
  Builder.returnFromFix(page(null, ['row-open-gastube']) as never, 'gastube');
  // Focus is somewhere (the drawer gave it back to the button, or the visitor moved on): left alone.
  Builder.returnFromFix(page({ tag: 'button' }, ['summary-compat', 'row-open-barrel']) as never, 'barrel');
  assert.deepEqual(focused, ['summary-compat', 'row-open-barrel', 'row-open-gastube']);
  // The builder runs it once the picker has closed (after the drawer's own focus return), only for a picker a fix button opened.
  const src = readFileSync('src/BuilderPage.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(src.includes('  useEffect(() => {\n    if (openSlot !== null || !fixFor.current) return;\n    const slot = fixFor.current;\n    fixFor.current = null;\n    returnFromFix(document, slot);\n  }, [openSlot]);\n'));
  const ui = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.ok(ui.includes('focusById(doc, [SUMMARY_COMPAT_ID, rowOpenId(slotId)]);'));
});

test('the MOS plate Check offers Add Optic Plate first', () => {
  const base = baseSelection(glock);
  const slide = glock.parts.find((p) => p.slot === 'slide' && p.attrs.cut === 'mos')!;
  const optic = glock.parts.find((p) => p.slot === 'optic')!;
  assert.ok(slide && optic);
  const sel: Selection = { ...base, slide: slide.id, optic: optic.id };
  delete sel.plate;
  const build = toBuild(glock, sel);
  const { issues } = statesFor(glock, build);
  const mos = issues.find((i) => i.slots.join() === 'slide,optic,plate')!;
  assert.ok(mos, 'the MOS plate Check');
  assert.deepEqual(Builder.fixSlots(glock, build, ownedOf(sel), mos).map((f) => f.label), ['Add Optic Plate', 'Change Slide']);
  assert.ok(summaryHtml(glock, sel).includes('aria-describedby="summary-compat-' ) && summaryHtml(glock, sel).includes('>Add Optic Plate</button><button type="button" class="chip" aria-describedby="summary-compat-'));
});

test('a real conflict gets buttons for both its slots', () => {
  const base = baseSelection(ar15);
  const b0 = toBuild(ar15, base);
  assert.ok(b0.barrel && b0.gastube, 'the base build has a barrel and a gas tube');
  const tube = ar15.parts.find((p) => p.slot === 'gastube' && p.attrs.length !== b0.barrel!.attrs.gas)!;
  assert.ok(tube, 'a gas tube that does not match');
  const html = summaryHtml(ar15, { ...base, gastube: tube.id });
  assert.match(html, new RegExp(`<li class="issue error"><span class="issue-tag">Conflict</span><span><span id="summary-compat-\\d+">[^<]+</span><span class="issue-fixes"><button type="button" class="chip" aria-describedby="summary-compat-\\d+">Change Barrel</button><button type="button" class="chip" aria-describedby="summary-compat-\\d+">Change Gas Tube</button></span></span></li>`));
});

test('the dock shows a Fix badge only with a conflict, and it jumps to the Compatibility card', () => {
  const dock = (fix?: boolean, legal = false) => renderToStaticMarkup(createElement(Dock, { total: 100, status: { cls: 'error', text: '1 conflict to fix' }, toBuy: false, noPrice: '', legal, fix }));
  // Its name is the word it shows; it controls the card and is described by the card's title ("Compatibility").
  const badge = '<button class="dock-fix" aria-controls="summary-compat" aria-describedby="summary-compat-title">Fix</button>';
  assert.ok(dock(true).includes(`<p class="status error">1 conflict to fix ${badge}</p>`), dock(true));
  assert.doesNotMatch(dock(true), /aria-label="Fix/);
  assert.doesNotMatch(dock(false), /dock-fix/);
  assert.doesNotMatch(dock(false, true), /dock-fix/);
  assert.doesNotMatch(dock(undefined), /dock-fix/);
  // Both badges together: Fix, then Legal, each as it is alone.
  const both = dock(true, true);
  assert.ok(both.includes(badge) && both.includes('<button class="dock-legal" aria-label="Legal notice: see the summary" aria-controls="summary-legal">Legal</button>'));
  assert.ok(both.indexOf('dock-fix') < both.indexOf('dock-legal'));
  // Conflicts only: Checks alone (and legal points, which are Checks) don't show it. The builder works it out from the issues.
  const src = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.ok(src.match(/<Dock [^\n]*/)?.[0].includes(" fix={issues.some((i) => i.severity === 'error')} "), 'the builder passes fix');
  assert.ok(src.includes('onClick={() => toCompatibility()}'));
  // The badge looks like the Legal badge: the same rule.
  const css = readFileSync('src/styles.css', 'utf8');
  assert.match(css, /\.dock-legal, \.dock-fix \{ font: 700 10\.5px\/1/);
  assert.match(css, /\.dock-legal:focus-visible, \.dock-fix:focus-visible \{/);
  // The jump: scroll the card to the middle (instant under reduced motion, as the Legal badge does), then focus it.
  const calls: string[] = [];
  const el = { scrollIntoView: (o: unknown) => calls.push(`scroll ${JSON.stringify(o)}`), focus: (o: unknown) => calls.push(`focus ${JSON.stringify(o)}`) };
  const asked: string[] = [];
  Builder.toCompatibility({ getElementById: (id: string) => (asked.push(id), el as unknown as HTMLElement) });
  assert.deepEqual(asked, ['summary-compat']);
  assert.deepEqual(calls, ['scroll {"behavior":"smooth","block":"center"}', 'focus {"preventScroll":true}']);
  Builder.toCompatibility({ getElementById: () => null });
  const had = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  Object.defineProperty(globalThis, 'matchMedia', { value: () => ({ matches: true }), configurable: true, writable: true });
  try {
    calls.length = 0;
    Builder.toCompatibility({ getElementById: () => el as unknown as HTMLElement });
    assert.deepEqual(calls, ['scroll {"behavior":"auto","block":"center"}', 'focus {"preventScroll":true}']);
  } finally {
    if (had) Object.defineProperty(globalThis, 'matchMedia', had);
    else delete (globalThis as { matchMedia?: unknown }).matchMedia;
  }
});

/* ------------------------------------------------------------------ the low point on the picker's price chart */

/** Fixed points, so nothing here reads tonight's prices: the low ($250) is drawn twice, on Oct 20 and Nov 15. */
const LOW_POINTS: [string, number][] = [['2026-10-09', 300], ['2026-10-20', 250], ['2026-11-02', 270], ['2026-11-15', 250], ['2026-12-01', 280]];
const lowChart = (points: [string, number][], showLow = true) =>
  renderToStaticMarkup(createElement(Chart.PriceChart, { points, label: 'L', showLow }));

test('the low point\'s words are one owner-approved constant', () => {
  assert.deepEqual(Chart.PRICE_LOW_NOTE, { low: 'Low', on: ' on ' });
  assert.match(readFileSync('src/PriceChart.tsx', 'utf8'), /\/\*\* Owner-approved wording \(2026-12-11\)\. \*\/\r?\nexport const PRICE_LOW_NOTE = /);
});

test('the low point is the lowest drawn point, the most recent of a tie, and only when it is below the last price', () => {
  assert.deepEqual(Chart.lowPoint(LOW_POINTS), ['2026-11-15', 250], 'a tie: the most recent');
  assert.deepEqual(Chart.lowPoint([['2026-10-09', 200], ['2026-12-01', 300]]), ['2026-10-09', 200], 'the first point counts');
  // At or above today's (the last) price: no low point.
  assert.equal(Chart.lowPoint([['2026-10-09', 300], ['2026-12-01', 250]]), null, 'the last is the low');
  assert.equal(Chart.lowPoint([['2026-10-09', 250], ['2026-11-01', 300], ['2026-12-01', 250]]), null, 'the last ties the low');
  assert.equal(Chart.lowPoint([['2026-10-09', 250], ['2026-12-01', 250]]), null, 'flat');
  // Points the chart doesn't draw (fewer than two) give nothing.
  assert.equal(Chart.lowPoint([['2026-10-09', 250]]), null);
  assert.equal(Chart.lowPoint([]), null);
});

test('the picker chart caption adds the low point, with the chart\'s day format and the site\'s money', () => {
  const html = lowChart(LOW_POINTS);
  assert.ok(html.includes('<span class="pc-read">$300.00 → <b>$280.00</b><span class="pc-low"> · Low $250.00 on Nov 15</span></span>'), html);
  // The screen-reader summary says the same.
  assert.ok(html.includes('aria-label="L: $300.00 on Oct 9, $280.00 now, Low $250.00 on Nov 15"'), html);
  assert.equal(html.split('Low $').length - 1, 2, 'once in the caption, once in the summary');
  // No period claim of its own.
  assert.doesNotMatch(html, /\d+-day|Lowest/i);
});

test('the caption has no low point when today\'s price is the low, ties it, or the chart is not the picker\'s', () => {
  for (const [points, why] of [
    [[['2026-10-09', 300], ['2026-12-01', 250]], 'the last is the low'],
    [[['2026-10-09', 250], ['2026-11-01', 300], ['2026-12-01', 250]], 'the last ties the low'],
    [[['2026-10-09', 250], ['2026-12-01', 250]], 'flat'],
  ] as const) {
    const html = lowChart(points as unknown as [string, number][]);
    assert.doesNotMatch(html, /Low/, why);
    assert.match(html, /<span class="pc-read">\$[\d,.]+ → <b>\$[\d,.]+<\/b><\/span>/, why);
  }
  // The Build Total chart on the saved page (no showLow) reads as before.
  const saved = lowChart(LOW_POINTS, false);
  assert.ok(saved.includes('<span class="pc-read">$300.00 → <b>$280.00</b></span>'));
  assert.ok(saved.includes('aria-label="L: $300.00 on Oct 9, $280.00 now"'));
  assert.doesNotMatch(saved, /Low/);
  assert.doesNotMatch(readFileSync('src/SavedPage.tsx', 'utf8'), /showLow/);
});

test('the picker passes showLow, and its low ignores the points its chart drops (a paused store\'s)', (t) => {
  assert.ok(readFileSync('src/Picker.tsx', 'utf8').includes('<PriceChart points={partSeries(part, daysAgo(90))} label="Best Price, Last 90 Days" showLow />'));
  // Days relative to today, since the picker draws the last 90 days. $200 is the lowest recorded, and is before the pause.
  const SERIES: [string, number][] = [[daysAgo(60), 200], [daysAgo(20), 250], [daysAgo(5), 290]];
  setPrice(t, liveOffer(290), SERIES);
  const day = (n: number) => Chart.fmtDay(daysAgo(n));
  assert.ok(candidate(part(ar15, MOVER)).includes(` · Low $200.00 on ${day(60)}</span>`), 'no pause: the $200 point');
  // Paused through 30 days ago: the $200 point isn't drawn, so the low is $250, drawn on the chart's first day and on
  // the day 20 days ago. The most recent of the two is named.
  part(ar15, MOVER).pausedThrough = daysAgo(30);
  const html = candidate(part(ar15, MOVER));
  assert.ok(html.includes(` · Low $250.00 on ${day(20)}</span>`), html);
  assert.doesNotMatch(html, /\$200\.00/);
  // Under an estimate there is still no chart, so no low.
  setPrice(t, estimateOffer(290), SERIES);
  assert.doesNotMatch(candidate(part(ar15, MOVER)), /Low \$/);
});

test('a long chart caption can wrap under its label on a phone instead of running off the card', () => {
  assert.match(readFileSync('src/styles.css', 'utf8'), /\.price-chart figcaption \{ display: flex; flex-wrap: wrap; justify-content: space-between;/);
});

test('hovering the picker chart keeps the low note in the layout, hidden, so the caption keeps its height', () => {
  const note = 'Low $250.00 on Nov 15';
  const read = (hover: [string, number] | null, lowNote: string) =>
    renderToStaticMarkup(createElement(Chart.ChartReading, { hover, first: 300, last: 280, lowNote }));
  // At rest: the reading, then the low note as its own element.
  assert.equal(read(null, note), '<span class="pc-read">$300.00 → <b>$280.00</b><span class="pc-low"> · Low $250.00 on Nov 15</span></span>');
  // Hovering: the day's price, with the low note still there but hidden (visibility, not display) and kept from screen readers.
  assert.equal(read(['2026-11-15', 1099], note),
    '<span class="pc-read">Nov 15: <b>$1,099.00</b><span class="pc-low off" aria-hidden="true"> · Low $250.00 on Nov 15</span></span>');
  const css = readFileSync('src/styles.css', 'utf8');
  assert.match(css, /\.price-chart \.pc-low\.off \{ visibility: hidden; \}/);
  assert.doesNotMatch(css, /\.pc-low[^{]*\{[^}]*display: none/);
  // The chart draws its reading with ChartReading, so this is what a hover shows.
  assert.match(readFileSync('src/PriceChart.tsx', 'utf8'), /<ChartReading hover=\{h\} first=\{first\} last=\{last\} lowNote=\{lowNote\} \/>/);
});

test('hovering shows "date: price" exactly as before, and with no low note nothing else is added', () => {
  const read = (hover: [string, number] | null) =>
    renderToStaticMarkup(createElement(Chart.ChartReading, { hover, first: 300, last: 280, lowNote: '' }));
  assert.equal(read(['2026-11-15', 1099]), '<span class="pc-read">Nov 15: <b>$1,099.00</b></span>');
  assert.equal(read(null), '<span class="pc-read">$300.00 → <b>$280.00</b></span>');
  // The saved page's chart (no showLow) renders its caption exactly as on the base branch.
  assert.ok(lowChart(LOW_POINTS, false).includes('<span class="pc-read">$300.00 → <b>$280.00</b></span>'));
  assert.doesNotMatch(lowChart(LOW_POINTS, false), /pc-low/);
});

// ---- Unsaved changes to an open saved build (PR 1 fix/unsaved-changes, owner decision Q1 A, 2026-12-11) ----
// (SavedView is the SavedPage module, imported at the top.)

/** A saved AR-15 build with a moved light and an owned lower, for the unsaved-changes tests below. */
const RANGE_SEL: Selection = { ...baseSelection(ar15), light: 'r-light-hlx', '@light': 'r45', '+lower': 'own' };
const rangeBuild = (selection: Selection = RANGE_SEL): SavedBuild => ({ id: 'range-1', name: 'Range AR', platform: 'ar15', selection: { ...selection }, savedAt: '2026-12-01T12:00:00.000Z' });
/** The same keys and values, written in the reverse order. */
const reversed = (sel: Selection): Selection => Object.fromEntries(Object.entries(sel).reverse());

test('unsaved changes: the same parts in another order are saved; a moved light, an owned mark or a part change is not', () => {
  const same = reversed(RANGE_SEL);
  assert.notEqual(JSON.stringify(same), JSON.stringify(RANGE_SEL), 'really a different key order');
  assert.equal(Drafts.sameSelection(RANGE_SEL, same), true);
  assert.equal(Drafts.sameSelection(RANGE_SEL, { ...RANGE_SEL }), true);
  // A light moved along the rail (its placement) is a change.
  assert.equal(Drafts.sameSelection(RANGE_SEL, { ...RANGE_SEL, '@light': 'r60' }), false);
  const unplaced = { ...RANGE_SEL };
  delete unplaced['@light'];
  assert.equal(Drafts.sameSelection(RANGE_SEL, unplaced), false, 'placement dropped');
  // An owned mark toggled either way is a change.
  const unowned = { ...RANGE_SEL };
  delete unowned['+lower'];
  assert.equal(Drafts.sameSelection(RANGE_SEL, unowned), false, 'owned mark removed');
  assert.equal(Drafts.sameSelection(RANGE_SEL, { ...RANGE_SEL, '+upper': 'own' }), false, 'owned mark added');
  assert.equal(Drafts.sameSelection(RANGE_SEL, { ...RANGE_SEL, '+lower': 'other' }), false, 'own part not in the catalog instead');
  // A part swapped, added or removed is a change.
  assert.equal(Drafts.sameSelection(RANGE_SEL, { ...RANGE_SEL, light: 'r-light-other' }), false);
  const noLight = { ...RANGE_SEL };
  delete noLight.light;
  assert.equal(Drafts.sameSelection(RANGE_SEL, noLight), false);
  // Both ways round.
  assert.equal(Drafts.sameSelection(noLight, RANGE_SEL), false);
  assert.equal(Drafts.sameSelection({}, {}), true);

  // unsavedEdits: only an open saved build can have unsaved changes.
  const s = rangeBuild();
  assert.equal(Drafts.unsavedEdits(s, same), false);
  assert.equal(Drafts.unsavedEdits(s, { ...RANGE_SEL, '@light': 'r60' }), true);
  assert.equal(Drafts.unsavedEdits(s, unowned), true);
  assert.equal(Drafts.unsavedEdits(null, { ...RANGE_SEL, '@light': 'r60' }), false, 'a new build that was never saved');
  assert.equal(Drafts.unsavedEdits(null, {}), false);
  // Edits undone by hand (the light moved back) are saved again.
  assert.equal(Drafts.unsavedEdits(s, reversed({ ...RANGE_SEL, '@light': 'r45' })), false);
  // Save Changes writes the builder's selection into the saved build (App.tsx saveBuild), after which nothing is unsaved.
  const edited = { ...RANGE_SEL, '@light': 'r60', '+upper': 'own' };
  const [after] = [s].map((x) => (x.id === s.id ? { ...x, name: x.name, selection: { ...edited } } : x));
  assert.equal(Drafts.unsavedEdits(after, edited), false);
});

test('unsaved changes: the builder heading line shows the marker only while an open saved build differs from what is saved', () => {
  assert.equal(Drafts.UNSAVED_MARK, '· Unsaved changes');
  assert.match(readFileSync('src/draft.ts', 'utf8').replace(/\r\n/g, '\n'), /\/\*\* Owner-approved wording \(2026-12-11\)\.[^\n]*\*\/\nexport const UNSAVED_MARK = '· Unsaved changes';/);
  const kicker = (openSaved: SavedBuild | null, selection: Selection) => {
    const html = strip(renderToStaticMarkup(createElement(Builder.BuilderPage, {
      platformId: 'ar15', startPart: null, setPlatformId: noop, selection, setSelection: noop, startOver: noop, openSaved, communityOpen: null,
      onSave: noop, onShare: async () => {}, onCopyLink: noop, onBuyClick: noop, onBrowseFeatured: noop, onCompare: noop,
    })));
    return { kicker: html.match(/<p class="kicker">[^<]*<\/p>/)![0], html };
  };
  // Just opened (or saved): no marker, in any key order.
  assert.equal(kicker(rangeBuild(), RANGE_SEL).kicker, '<p class="kicker">My Builds · Range AR</p>');
  assert.equal(kicker(rangeBuild(), reversed(RANGE_SEL)).kicker, '<p class="kicker">My Builds · Range AR</p>');
  // Edited: a moved light, an owned mark, a part.
  const marked = '<p class="kicker">My Builds · Range AR · Unsaved changes</p>';
  assert.equal(kicker(rangeBuild(), { ...RANGE_SEL, '@light': 'r60' }).kicker, marked);
  const unowned = { ...RANGE_SEL };
  delete unowned['+lower'];
  assert.equal(kicker(rangeBuild(), unowned).kicker, marked);
  const noLight = { ...RANGE_SEL };
  delete noLight.light;
  delete noLight['@light'];
  assert.equal(kicker(rangeBuild(), noLight).kicker, marked);
  // A new build (never saved) has no marker, however much it has.
  for (const sel of [{}, RANGE_SEL, { ...RANGE_SEL, '@light': 'r60' }]) assert.doesNotMatch(kicker(null, sel).html, /Unsaved changes/);
  // The Save Changes button reads the same either way (its own pin, above, stays as it was).
  assert.match(kicker(rangeBuild(), RANGE_SEL).html, /<button class="btn primary">Save Changes<\/button>/);
  assert.match(kicker(rangeBuild(), { ...RANGE_SEL, '@light': 'r60' }).html, /<button class="btn primary">Save Changes<\/button>/);
});

/** A stand-in window for the leave prompt: its listeners by type, and the page's address. */
const leaveWindow = (href = 'https://site.example.test/') => {
  const on: Record<string, ((e: never) => void)[]> = {};
  return {
    location: { href }, on,
    addEventListener: (type: string, f: (e: never) => void) => { (on[type] ??= []).push(f); },
    removeEventListener: (type: string, f: (e: never) => void) => { on[type] = (on[type] ?? []).filter((g) => g !== f); },
    count: () => Object.values(on).reduce((n, list) => n + list.length, 0),
  };
};
/** A link on the page, as the click listener sees it (closest('a[href]')). */
const fakeLink = (href: string, attrs: Record<string, string> = {}) => {
  const all: Record<string, string> = { href, ...attrs };
  const a = { getAttribute: (k: string) => all[k] ?? null, hasAttribute: (k: string) => k in all, closest: (sel: string) => (sel === 'a[href]' ? a : null) };
  return a;
};
/** A click event: a plain main-button click on `target` unless told otherwise. */
const fakeClick = (target: unknown, over: Record<string, unknown> = {}) => ({ target, defaultPrevented: false, button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...over });
/** A beforeunload event that records whether it asked the browser to warn. */
const fakeUnload = () => {
  const e = { prevented: false, returnValue: undefined as unknown, preventDefault() { e.prevented = true; } };
  return e;
};

test('leave prompt: a plain click on one of the site\'s own links that loads another page is told apart from everything else', () => {
  const here = { href: 'https://site.example.test/#build' };
  const own = (href: string, attrs?: Record<string, string>, over?: Record<string, unknown>) => Nav.leavesForOwnPage(fakeClick(fakeLink(href, attrs), over) as never, here);
  // The site's own pages that load in this tab (guides, FAQ, footer pages): the draft survives those.
  assert.equal(own('./faq/'), true);
  assert.equal(own('/faq/glock-19-build/'), true);
  assert.equal(own('/privacy/'), true);
  assert.equal(own('https://site.example.test/terms/'), true);
  assert.equal(own('/?b=ar15~'), true, 'another address on the same page loads it again');
  // A click inside the link (its text or icon) counts as the link's.
  const link = fakeLink('/faq/');
  assert.equal(Nav.leavesForOwnPage(fakeClick({ closest: (sel: string) => (sel === 'a[href]' ? link : null) }) as never, here), true);
  // Not a page load in this tab: another site, a new tab, a download, a key held or another button, a hash on this page,
  // or a link the app handled itself (its header links call preventDefault).
  assert.equal(own('https://store.example.com/part'), false);
  assert.equal(own('/faq/', { target: '_blank' }), false);
  assert.equal(own('/faq/', { target: '_self' }), true);
  assert.equal(own('/faq/', { download: '' }), false);
  for (const key of ['metaKey', 'ctrlKey', 'shiftKey', 'altKey']) assert.equal(own('/faq/', {}, { [key]: true }), false, key);
  assert.equal(own('/faq/', {}, { button: 1 }), false);
  assert.equal(own('#saved'), false);
  assert.equal(own('/#community'), false);
  assert.equal(own('/faq/', {}, { defaultPrevented: true }), false);
  // A click on no link at all, or on nothing.
  assert.equal(Nav.leavesForOwnPage(fakeClick({ closest: () => null }) as never, here), false);
  assert.equal(Nav.leavesForOwnPage(fakeClick(null) as never, here), false);
  assert.equal(own('http://[bad'), false, 'an address that does not parse');
});

test('leave prompt: added only while there are unsaved changes, quiet for the site\'s own links, and gone after Save or Undo', () => {
  const win = leaveWindow();
  // No unsaved changes: nothing is added at all.
  assert.equal(Nav.leaveGuard(false, win as never), undefined);
  assert.equal(win.count(), 0);
  // Unsaved changes: one click listener and one beforeunload listener.
  let t = 1000;
  const stop = Nav.leaveGuard(true, win as never, () => t)!;
  assert.equal(typeof stop, 'function');
  assert.equal(win.on.beforeunload.length, 1);
  assert.equal(win.on.click.length, 1);
  const unload = () => { const e = fakeUnload(); for (const f of win.on.beforeunload) f(e as never); return e; };
  const click = (e: unknown) => { for (const f of win.on.click) f(e as never); };
  // Closing the tab or reloading asks the browser for its own warning (preventDefault, and returnValue for older browsers).
  const closing = unload();
  assert.equal(closing.prevented, true);
  assert.equal(closing.returnValue, '');
  // A plain click on one of the site's own links that loads another page: the unload right after it is let through.
  click(fakeClick(fakeLink('/faq/')));
  t += 50;
  const viaLink = unload();
  assert.equal(viaLink.prevented, false);
  assert.equal(viaLink.returnValue, undefined);
  // Only right after the click: a later close warns again.
  t += Nav.LEAVE_GRACE_MS;
  assert.equal(unload().prevented, true);
  // A click on another site's link, a new-tab click or a click on no link: the next close still warns.
  for (const e of [fakeClick(fakeLink('https://store.example.com/p')), fakeClick(fakeLink('/faq/'), { ctrlKey: true }), fakeClick({ closest: () => null })]) {
    click(fakeClick(fakeLink('/faq/')));
    click(e);
    t += 10;
    assert.equal(unload().prevented, true);
  }
  // Removed on cleanup: the same two listeners go.
  stop();
  assert.equal(win.count(), 0);

  // As the app runs it: the effect runs again only when "unsaved" changes, and React calls the cleanup first.
  const runs = (states: boolean[]) => {
    const w = leaveWindow();
    const seen: number[] = [];
    let prev: boolean | undefined;
    let cleanup: (() => void) | undefined;
    for (const unsaved of states) {
      if (unsaved !== prev) { cleanup?.(); cleanup = Nav.leaveGuard(unsaved, w as never); prev = unsaved; }
      seen.push(w.on.beforeunload?.length ?? 0);
    }
    return seen;
  };
  // Open a saved build, edit it twice, Save Changes: listening only between the first edit and the save.
  assert.deepEqual(runs([false, true, true, false]), [0, 1, 1, 0]);
  // Edit, then put it back by hand (or Undo): gone again.
  assert.deepEqual(runs([false, true, false, true, false]), [0, 1, 0, 1, 0]);
  // The app wires it to the open saved build and the builder's selection, for every page (closing the tab from My Builds
  // loses the edits too), and the builder heading reads the same helper.
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(app.includes('  const unsaved = unsavedEdits(openSaved, selOf(platformId));\n'));
  assert.ok(app.includes('  useEffect(() => leaveGuard(unsaved), [unsaved]);\n'));
  assert.equal(app.match(/beforeunload/g), null, 'only nav.ts adds the listener');
  assert.equal(readFileSync('src/nav.ts', 'utf8').match(/addEventListener\('beforeunload'/g)?.length, 1);
  const builder = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.ok(builder.includes('<>My Builds · {openSaved.name}{unsavedEdits(openSaved, selection) && <> {UNSAVED_MARK}</>}</>'));
});

test('Rename on My Builds: Escape cancels it, keeps the old name and gives focus back to the Rename button', () => {
  const renamed: string[] = [];
  const props = { saved: [rangeBuild()], alerts: null, onOpen: noop, onRename: (id: string, name: string) => renamed.push(`${id} ${name}`), onDuplicate: noop, onDelete: noop, onCopyLink: noop, onCompare: noop, onCompareAll: noop, onStart: noop, onBrowse: noop };
  // A card's name and buttons are BuildCard props (title, actions), so they are walked too.
  const flat = (tree: ReactElement[]) => tree.flatMap((e) => (e.type === BuildCard ? [e, ...elementsIn(e.props.title), ...elementsIn(e.props.actions)] : [e]));
  const card = (tree: ReactElement[]) => tree.find((e) => e.type === BuildCard)!;
  const button = (tree: ReactElement[], text: string) => flat(tree).find((e) => e.type === 'button' && e.props.children === text);
  const input = (tree: ReactElement[]) => flat(tree).find((e) => e.type === 'input' && e.props.id === 'rename-range-1');
  const pressRename = (tree: ReactElement[]) => button(tree, 'Rename')!.props.onClick();
  const type = (text: string) => (tree: ReactElement[]) => input(tree)!.props.onChange({ target: { value: text } });
  const keys: string[] = [];
  const key = (k: string) => (tree: ReactElement[]) => input(tree)!.props.onKeyDown({ key: k, nativeEvent: { isComposing: false }, preventDefault: () => keys.push(`prevent ${k}`) });
  // Another key leaves the rename open.
  const typing = treeAfter(SavedView.SavedPage, props, [pressRename, type('Range AR mk2'), key('a')]);
  assert.equal(input(typing)!.props.value, 'Range AR mk2');
  assert.deepEqual(keys, []);
  // Escape: the form goes, the card shows its old name, nothing is renamed, and the Rename button is back.
  const after = treeAfter(SavedView.SavedPage, props, [pressRename, type('Range AR mk2'), key('Escape')]);
  assert.equal(input(after), undefined);
  assert.ok(button(after, 'Rename'));
  assert.deepEqual(renamed, []);
  assert.deepEqual(keys, ['prevent Escape']);
  assert.equal(card(after).props.title, 'Range AR', 'the old name');
  // Renaming again starts from the old name, not the cancelled text.
  const again = treeAfter(SavedView.SavedPage, props, [pressRename, type('Range AR mk2'), key('Escape'), pressRename]);
  assert.equal(input(again)!.props.value, 'Range AR');
  // Focus goes back to the Rename button the same way Save sends it there.
  const src = readFileSync('src/SavedPage.tsx', 'utf8');
  assert.ok(src.includes(`onKeyDown={(e) => { if (e.key === 'Escape' && !e.nativeEvent.isComposing) { e.preventDefault(); setRenaming(null); focusLater([renameId(s.id), tid]); } }}`));
  assert.ok(src.includes(`if (draft.trim()) onRename(s.id, draft.trim()); setRenaming(null); focusLater([renameId(s.id), tid]); }}>`), 'Save as before');
});

// ---- Fix round for PR 1 (reviewer S1-S3, 2026-12-11) ----

test('unsaved changes: re-picking the light\'s side or dragging it back to its spot writes nothing, so no marker appears', () => {
  const unplaced = { ...RANGE_SEL };
  delete unplaced['@light'];
  for (const sel of [unplaced, RANGE_SEL]) {
    const writes: Selection[] = [];
    const page = { platformId: 'ar15', startPart: null, setPlatformId: noop, selection: sel, setSelection: (s: Selection) => writes.push(s), startOver: noop, openSaved: rangeBuild(sel), communityOpen: null,
      onSave: noop, onShare: async () => {}, onCopyLink: noop, onBuyClick: noop, onBrowseFeatured: noop, onCompare: noop };
    const label = '@light' in sel ? 'placed' : 'default spot';
    treeAfter(Builder.BuilderPage, page, [(tree) => {
      const list = tree.find((e) => typeof e.props.onMount === 'function' && e.props.mounts)!;
      const drawing = tree.find((e) => typeof e.props.onMove === 'function')!;
      const m = list.props.mounts.light;
      assert.ok(m, label);
      // The side already picked, at the spot it already has: from the side buttons, the range input and the drawing.
      list.props.onMount('light', m.side, m.at);
      drawing.props.onMove('light', m.at);
      // A drag that lets go a little off the spot snaps back to the same spot.
      drawing.props.onMove('light', m.at + m.step / 4);
      assert.deepEqual(writes, [], label);
      // A real move still writes: another side, or another spot.
      list.props.onMount('light', 'left', m.at);
      drawing.props.onMove('light', m.at - 2 * m.step);
      assert.equal(writes.length, 2, label);
      assert.match(writes[0]['@light'], /^l\d+$/, label);
      assert.equal(Drafts.unsavedEdits(rangeBuild(sel), writes[0]), true, label);
      assert.equal(Drafts.unsavedEdits(rangeBuild(sel), writes[1]), true, label);
    }]);
  }
});

test('unsaved changes: a saved build with a retired id, a part in the wrong slot, a placement and an owned mark stays saved through open, tab keep and reload', () => {
  const stored = [{ id: 'old-43x', name: 'Old 43X', platform: 'glock43x', savedAt: '2026-11-01T12:00:00.000Z',
    selection: { ...baseSelection(slim), rsa: OLD_SLIM_SPRING, barrel: 'gs-slide-48', '+slide': 'own', '@light': 'r45' } }];
  const had = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let raw = JSON.stringify(stored);
  Object.defineProperty(globalThis, 'localStorage', { value: { getItem: (k: string) => (k === Store.SAVED_KEY ? raw : null), setItem: noop, removeItem: noop }, configurable: true });
  try {
    // Loaded from My Builds: the retired spring is its stand-in and the misplaced part is gone, as the loader always did.
    const [s] = loadSavedBuilds(new Set());
    assert.equal(s.selection.rsa, SLIM_SPRING);
    assert.equal(s.selection.barrel, undefined);
    assert.equal(s.selection['+slide'], 'own');
    assert.equal(s.selection['@light'], 'r45');
    // Opened in the builder (Open on My Builds).
    const empty: Draft = { platform: 'ar15', selections: {}, openSavedId: null, community: null };
    const opened = replaceDraft(empty, s.platform, s.selection, s.id).next;
    assert.equal(Drafts.unsavedEdits(s, opened.selections.glock43x), false, 'just opened');
    // Kept for the tab, then read back on a reload.
    const back = Drafts.keptDraft(JSON.parse(JSON.stringify(draftEntry(opened))))!;
    assert.equal(Drafts.unsavedEdits(s, back.selections.glock43x), false, 'after the tab kept it');
    // My Builds is read again on the reload too, from what it stored.
    raw = JSON.stringify([s]);
    const [again] = loadSavedBuilds(new Set());
    assert.equal(Drafts.unsavedEdits(again, back.selections.glock43x), false, 'after the reload');
    assert.equal(Drafts.unsavedEdits(again, opened.selections.glock43x), false);
  } finally {
    if (had) Object.defineProperty(globalThis, 'localStorage', had); else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
});

test('Rename on My Builds: Escape while an input method is still composing text leaves the rename open', () => {
  const props = { saved: [rangeBuild()], alerts: null, onOpen: noop, onRename: noop, onDuplicate: noop, onDelete: noop, onCopyLink: noop, onCompare: noop, onCompareAll: noop, onStart: noop, onBrowse: noop };
  const flat = (tree: ReactElement[]) => tree.flatMap((e) => (e.type === BuildCard ? [e, ...elementsIn(e.props.title), ...elementsIn(e.props.actions)] : [e]));
  const input = (tree: ReactElement[]) => flat(tree).find((e) => e.type === 'input' && e.props.id === 'rename-range-1');
  const pressRename = (tree: ReactElement[]) => flat(tree).find((e) => e.type === 'button' && e.props.children === 'Rename')!.props.onClick();
  let prevented = 0;
  const escape = (isComposing: boolean) => (tree: ReactElement[]) => input(tree)!.props.onKeyDown({ key: 'Escape', nativeEvent: { isComposing }, preventDefault: () => { prevented++; } });
  const composing = treeAfter(SavedView.SavedPage, props, [pressRename, escape(true)]);
  assert.ok(input(composing), 'still open');
  assert.equal(prevented, 0);
  const done = treeAfter(SavedView.SavedPage, props, [pressRename, escape(false)]);
  assert.equal(input(done), undefined);
  assert.equal(prevented, 1);
  assert.ok(readFileSync('src/SavedPage.tsx', 'utf8').includes(`onKeyDown={(e) => { if (e.key === 'Escape' && !e.nativeEvent.isComposing) { e.preventDefault(); setRenaming(null); focusLater([renameId(s.id), tid]); } }}`));
});

// ---- PR 2 feat/undo-remove (owner decision Q2 A, 2026-12-11) ----

/** The builder page as App hands it over, with what it writes and what Undo toasts it asks for. */
function undoPage(platformId: string, selection: Selection, openSaved: SavedBuild | null = null) {
  const writes: Selection[] = [];
  const offers: [string, string, Selection][] = [];
  const page = { platformId, startPart: null, setPlatformId: noop, selection, setSelection: (s: Selection) => writes.push(s), startOver: noop, openSaved, communityOpen: null,
    onSave: noop, onShare: async () => {}, onCopyLink: noop, onBuyClick: noop, onBrowseFeatured: noop, onCompare: noop,
    onSlotUndo: (said: string, slot: string, before: Selection) => offers.push([said, slot, before]) };
  return { page, writes, offers };
}
const partsListIn = (tree: ReactElement[]) => tree.find((e) => e.type === PartsList)!;
const pickerIn = (tree: ReactElement[]) => tree.find((e) => e.type === Picking.Picker);
const openRow = (slot: string) => (tree: ReactElement[]) => partsListIn(tree).props.onOpen(slot);

test('Undo after the parts list ×, the picker\'s Remove and Use My Own puts back the slot\'s part, rail position and owned mark, and nothing else', () => {
  // A rifle light with a dragged position, owned; a pistol light that's owned; a pistol slide that's owned.
  const rifle: Selection = { ...baseSelection(ar15), light: 'r-light-hlx', '@light': 'r45', '+light': 'own', '+lower': 'own' };
  const pistol: Selection = { ...baseSelection(glock), light: 'p-light-tlr7a', '+light': 'own', '+slide': 'own' };
  assert.ok(part(ar15, 'r-light-hlx') && part(glock, 'p-light-tlr7a'), 'real parts');
  const cases: [string, Selection, string, ((tree: ReactElement[]) => void)[], string][] = [
    ['ar15', rifle, 'light', [(tree) => partsListIn(tree).props.onRemove('light')], 'Removed the weapon light.'],
    ['glock9', pistol, 'light', [(tree) => partsListIn(tree).props.onRemove('light')], 'Removed the weapon light.'],
    ['ar15', rifle, 'light', [openRow('light'), (tree) => pickerIn(tree)!.props.onRemove()], 'Removed the weapon light.'],
    ['glock9', pistol, 'light', [openRow('light'), (tree) => pickerIn(tree)!.props.onRemove()], 'Removed the weapon light.'],
    ['ar15', rifle, 'light', [openRow('light'), (tree) => pickerIn(tree)!.props.onOwnOther()], 'Marked your own weapon light.'],
    ['glock9', pistol, 'slide', [openRow('slide'), (tree) => pickerIn(tree)!.props.onOwnOther()], 'Marked your own slide.'],
  ];
  for (const [pid, sel, slot, steps, said] of cases) {
    const label = `${pid} ${slot} ${said}`;
    const snapshot = JSON.stringify(sel);
    const { page, writes, offers } = undoPage(pid, sel);
    treeAfter(Builder.BuilderPage, page, steps);
    // One write and one Undo toast, from the same press (so the toast arrives in the same draw as the change and stays).
    assert.equal(writes.length, 1, label);
    assert.equal(offers.length, 1, label);
    const [text, offeredSlot, before] = offers[0];
    assert.equal(text, said, label);
    assert.equal(offeredSlot, slot, label);
    assert.deepEqual(before, sel, label);
    // The press took the part, its position and its owned mark (Use My Own leaves its own mark).
    const after = writes[0];
    assert.equal(after[slot], undefined, label);
    assert.equal(after['@' + slot], undefined, label);
    assert.equal(after['+' + slot], said.startsWith('Marked') ? 'other' : undefined, label);
    // Undo: all three back exactly, every other key as it is now.
    const back = Drafts.slotPutBack(after, before, slot);
    assert.deepEqual(back, sel, label);
    assert.equal(back[slot], sel[slot], label);
    assert.equal(back['@' + slot], sel['@' + slot], label);
    assert.equal(back['+' + slot], sel['+' + slot], label);
    const later = { ...after, optic: 'changed-since' };
    assert.deepEqual(Drafts.slotPutBack(later, before, slot), { ...sel, optic: 'changed-since' }, `${label}: nothing else changes`);
    assert.equal(JSON.stringify(sel), snapshot, `${label}: the build it was given is untouched`);
  }
  // A slot with nothing to put back has its keys taken away again: Undo of Use My Own on an empty slot empties it.
  const empty = { ...baseSelection(ar15) };
  assert.equal(empty.light, undefined);
  assert.deepEqual(Drafts.slotPutBack({ ...empty, '+light': 'other' }, empty, 'light'), empty);
  // Use My Own on a slot already marked as your own, with nothing else in it, changes nothing: no Undo toast.
  const mine = { ...baseSelection(ar15), '+light': 'other' };
  const same = undoPage('ar15', mine);
  treeAfter(Builder.BuilderPage, same.page, [openRow('light'), (tree) => pickerIn(tree)!.props.onOwnOther()]);
  assert.deepEqual(same.offers, []);
  // Parts I Own's Mark as Owned stays as it was: its drawer stays open over the page, so no toast under it.
  const finder = undoPage('glock9', pistol);
  treeAfter(Builder.BuilderPage, finder.page, [
    (tree) => tree.find((e) => e.type === 'button' && e.props.className === 'chip chip-own')!.props.onClick(),
    (tree) => tree.find((e) => typeof e.props.onOwnOther === 'function' && typeof e.props.onSwitch === 'function')!.props.onOwnOther('slide'),
  ]);
  assert.equal(finder.writes.length, 1);
  assert.deepEqual(finder.offers, []);
});

test('the remove and Use My Own Undo toasts read with the slot\'s name in lower case, in the approved wording', () => {
  assert.equal(Drafts.removedText('Weapon light'), 'Removed the weapon light.');
  assert.equal(Drafts.markedOwnText('Weapon light'), 'Marked your own weapon light.');
  assert.equal(Drafts.removedText('Iron Sights'), 'Removed the iron sights.');
  assert.equal(Drafts.removedText('Muzzle device'), 'Removed the muzzle device.');
  assert.equal(Drafts.markedOwnText('Trigger & frame parts'), 'Marked your own trigger & frame parts.');
  assert.equal(Drafts.markedOwnText('Stock or brace'), 'Marked your own stock or brace.');
  assert.equal(Drafts.markedOwnText('Base pistol'), 'Marked your own base pistol.');
  // The same lower-case slot name the parts list's own-part line uses ("Your own weapon light").
  const builder = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.ok(builder.includes('Your own {slot.name.toLowerCase()}'));
  // Every slot on every platform: one sentence, ending in its lower-case name and a full stop.
  for (const p of PLATFORMS) for (const s of p.slots) {
    assert.equal(Drafts.removedText(s.name), `Removed the ${s.name.toLowerCase()}.`, `${p.id} ${s.id}`);
    assert.equal(Drafts.markedOwnText(s.name), `Marked your own ${s.name.toLowerCase()}.`, `${p.id} ${s.id}`);
  }
  // Both are constants marked as the owner's wording.
  const src = readFileSync('src/draft.ts', 'utf8').replace(/\r\n/g, '\n');
  for (const name of ['removedText', 'markedOwnText'])
    assert.match(src, new RegExp(`/\\*\\* Owner-approved wording \\(2026-12-11\\)\\.[^\\n]*\\*/\\nexport const ${name} = `), name);
});

test('the remove Undo toast goes on the next edit, when a drawer opens, or when the page or platform changes, and the newest toast wins', () => {
  // App makes it the same Undo toast as a whole-build replace: words and an Undo button.
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(app.includes('onSlotUndo={(said, slot, before) => setToast(slotUndo(said, platformId, slot, before))}'));
  assert.ok(app.includes(`  const slotUndo = (said: string, pid: string, slot: string, before: Selection): Toast => ({ text: said, undo: () => { setSelections((s) => ({ ...s, [pid]: slotPutBack(s[pid] ?? {}, before, slot) })); setToast(null); focusLater([rowOpenId(slot)]); } });\n`));
  const toast = { text: Drafts.removedText('Weapon light'), undo: noop };
  // The rule every Undo toast follows: a drawer opening, or the page, platform or build changing afterwards, clears it.
  assert.equal(toastAfterChange(toast), null);
  assert.equal(toastHideMs(toast), null, 'it times itself, like the other Undo toasts');
  assert.ok(app.includes(`  useEffect(() => { if (drawnToast.current === toast) setToast(toastAfterChange); }, [route, platformId, selections]);\n`));
  assert.ok(app.includes(`    const onDrawer = () => setToast(toastAfterChange);\n`));
  // One toast at a time: it takes the place of whatever was up, and a later toast takes its place. It is never the
  // whole-build replace's offer, so a replace after it undoes one level (undoAfter sees another toast up).
  assert.equal(app.match(/const \[toast, setToast\] = useState/g)?.length, 1);
  assert.doesNotMatch(app, /offered\.current = \{ toast: slotUndo/);
  assert.equal(app.match(/slotUndo\(/g)?.length, 1, 'made in one place');
  // It draws as the Undo toast does.
  const html = renderToStaticMarkup(createElement(ToastView, { toast, onClose: noop }));
  assert.equal(html, `<div class="toast toast-undo" role="status"><span id="${TOAST_UNDO_TEXT_ID}">Removed the weapon light.</span><button type="button" class="btn" aria-describedby="${TOAST_UNDO_TEXT_ID}">${UNDO_LABEL}</button></div>`);
});

test('after Undo, focus goes to the slot\'s row in the parts list, and required slots still have no ×', () => {
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(app.includes('  const focusLater = useFocusLater();\n'));
  assert.ok(app.includes('focusLater([rowOpenId(slot)]);'));
  assert.equal(Builder.rowOpenId('light'), 'row-open-light');
  // Required slots: no × in the parts list and no Remove in the picker, on every platform.
  for (const p of PLATFORMS) {
    const sel = baseSelection(p);
    const build = toBuild(p, sel);
    const { issues, states } = statesFor(p, build);
    const rows = treeAfter(PartsList, { platform: p, build, issues, states, hover: null, onHover: noop, onOpen: noop, onRemove: noop, mounts: {}, onMount: noop, owned: ownedOf(sel), onToggleOwn: noop, onBuyClick: noop });
    const xs = rows.filter((e) => e.type === 'button' && e.props.className === 'x').map((e) => e.props['aria-label']);
    for (const s of p.slots.filter((x) => x.required)) assert.ok(!xs.includes(`Remove ${s.name}`), `${p.id} ${s.id}`);
    const required = p.slots.find((s) => s.required && sel[s.id])!;
    const { page } = undoPage(p.id, sel);
    assert.equal(pickerIn(treeAfter(Builder.BuilderPage, page, [openRow(required.id)]))!.props.onRemove, undefined, `${p.id} ${required.id}`);
  }
});

test('Undo of a remove on an open saved build back to what was saved clears the unsaved marker', () => {
  const saved = rangeBuild();
  const kicker = (selection: Selection) => strip(renderToStaticMarkup(createElement(Builder.BuilderPage, undoPage('ar15', selection, saved).page))).match(/<p class="kicker">[^<]*<\/p>/)![0];
  assert.equal(kicker(RANGE_SEL), '<p class="kicker">My Builds · Range AR</p>');
  const { page, writes, offers } = undoPage('ar15', RANGE_SEL, saved);
  treeAfter(Builder.BuilderPage, page, [(tree) => partsListIn(tree).props.onRemove('light')]);
  assert.equal(Drafts.unsavedEdits(saved, writes[0]), true);
  assert.equal(kicker(writes[0]), '<p class="kicker">My Builds · Range AR · Unsaved changes</p>');
  const back = Drafts.slotPutBack(writes[0], offers[0][2], 'light');
  assert.equal(Drafts.unsavedEdits(saved, back), false);
  assert.equal(kicker(back), '<p class="kicker">My Builds · Range AR</p>');
});

/* ------------------------------------------------------------------ Parts I Own: one wrong letter, when nothing else finds a part */

const glock9 = platform('glock9');
const NOTHING = { here: [], elsewhere: [] };
/** The whole words of a part's brand, name and slot name, the only words a misspelt query word is read against. */
const partWords = (p: Platform, x: Part) => `${x.brand} ${x.name} ${p.slots.find((s) => s.id === x.slot)?.name ?? ''}`.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const anyPartWord = (w: string) => PLATFORMS.some((p) => p.parts.some((x) => partWords(p, x).includes(w)));

test('Parts I Own: a misspelt brand or name finds the part when nothing else finds anything', () => {
  // A letter swapped (glcok), left out (holosn) or one too few (trjicon) still finds the part, here and on other platforms.
  assert.ok(hereIds('glcok slide', glock9).includes('g17-slide-g3'));
  assert.ok(hereIds('holosn 507', glock9).includes('g-opt-507c'));
  assert.ok(hereIds('holosn 507', glock9).includes('g-opt-507k'));
  assert.ok(hereIds('holosn 507', platform('p320')).includes('p-opt-507c'));
  assert.ok(hereIds('trjicon rmr', glock9).includes('g-opt-rmr'));
  assert.ok(foundIds(findParts('trjicon rmr', ar15).elsewhere).includes('g-opt-rmr'));
  // A misspelt read finds only parts the right spelling finds too, here and elsewhere.
  for (const [typo, right] of [['glcok slide', 'glock slide'], ['holosn 507', 'holosun 507'], ['trjicon rmr', 'trijicon rmr'], ['sldie glcok', 'slide glock']])
    for (const p of PLATFORMS) {
      const got = findParts(typo, p);
      const want = findParts(right, p);
      for (const id of foundIds(got.here)) assert.ok(foundIds(want.here).includes(id), `${p.id} ${typo}: ${id}`);
      for (const f of got.elsewhere) assert.ok(want.elsewhere.some((w) => w.part.id === f.part.id && w.platform.id === f.platform.id), `${p.id} ${typo}: ${f.part.id}`);
    }
  // Every word still has to match: as typed, or one letter off a whole word of the part's brand, name or slot.
  assert.ok(hereIds('sldie glcok', glock9).includes('g17-slide-g3'), 'two misspelt words');
  for (const p of PLATFORMS) {
    assert.deepEqual(findParts('glcok banana', p), NOTHING, p.id);
    assert.deepEqual(findParts('glcok slide holster', p), NOTHING, p.id);
  }
  for (const f of findParts('glcok slide', glock9).here) {
    assert.ok(partWords(glock9, f.part).includes('glock'), f.part.id);
    assert.ok(ownText(glock9, f.part, 'slide'), f.part.id);
  }
});

test('Parts I Own: a misspelt brace word, or a word one letter from one, finds exactly what it found before', () => {
  // Each of these is one letter off a word that is in the catalog and is not a brace word, so only the brace rule keeps
  // them from finding something: base and brake for "brase", black for "brack".
  for (const w of ['base', 'brake', 'black', 'brace']) assert.ok(anyPartWord(w), w);
  // What the plain read finds for them: nothing, on every platform (the tests passed before the misspelt read existed).
  for (const q of ['brase', 'brack', 'breace', 'braec', 'brce', 'brase stock', 'glcok brase', 'breace slide', 'brace glcok', 'brack slide', 'stock brase', 'brase.'])
    for (const p of PLATFORMS) assert.deepEqual(findParts(q, p), NOTHING, `${p.id} ${q}`);
  // A typed brace word still finds what it always did.
  assert.ok(hereIds('brace', platform('ar9')).length > 0);
});

test('Parts I Own: the misspelt read never changes a search that finds something', () => {
  // "block" is one letter from "black", and a part says block without saying black; a search for black still finds only black parts.
  assert.ok(PLATFORMS.some((p) => p.parts.some((x) => partWords(p, x).includes('block') && !ownText(p, x, 'black'))));
  for (const p of PLATFORMS) {
    const r = findParts('black', p);
    for (const f of r.here) assert.ok(ownText(p, f.part, 'black'), `${p.id}: ${f.part.id}`);
    for (const f of r.elsewhere) assert.ok(ownText(f.platform, f.part, 'black'), `${p.id}: ${f.part.id}`);
  }
  // The right spelling is read as before: everything an ordinary search found comes first, in the same order.
  for (const q of ['glock slide', 'holosun 507', 'trijicon rmr', 'holosun', 'slide'])
    for (const p of PLATFORMS) assert.deepEqual(hereIds(q, p).slice(0, asBefore(q, p).length), asBefore(q, p), `${p.id} ${q}`);
});

test('Parts I Own: numbers, part numbers, lengths and short words are never read as misspelt', () => {
  // A number one keystroke off (570 for 507) finds nothing, even beside a misspelt word that would be read.
  for (const p of PLATFORMS) {
    for (const q of ['holosn 570', 'holosun 570', 'glcok5 slide', 'glcok slide 4.5"', 'trjicon rmr2', 'holosn 507k2'])
      assert.deepEqual(findParts(q, p), NOTHING, `${p.id} ${q}`);
  }
  // A part number with two neighbouring characters swapped finds the part only if its text has that too.
  let swapped = 0;
  for (const p of PLATFORMS)
    for (const x of p.parts.filter((y) => y.mpn && /\d/.test(y.mpn))) {
      const m = x.mpn!.toLowerCase().replace(/[^a-z0-9]/g, '');
      const i = [...m].findIndex((c, k) => k + 1 < m.length && c !== m[k + 1]);
      if (i < 0) continue;
      const q = m.slice(0, i) + m[i + 1] + m[i] + m.slice(i + 2);
      if (!ownText(p, x, q)) { swapped += 1; assert.ok(!hereIds(q, p).includes(x.id), `${x.id} by ${q}`); }
    }
  assert.ok(swapped > 0);
  // A word of four letters or fewer is read only as typed: glck is one letter from glock, and finds nothing.
  assert.ok(anyPartWord('glock'));
  for (const p of PLATFORMS) {
    assert.deepEqual(findParts('glck slide', p), NOTHING, p.id);
    assert.deepEqual(findParts('glck', p), NOTHING, p.id);
  }
  assert.ok(hereIds('glcok', glock9).length > 0, 'five letters are read');
});

test('Parts I Own: the misspelt read is the Parts I Own search alone; the part picker has no typed search', () => {
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
  const users = files('src').filter((f) => /\.tsx?$/.test(f) && f !== 'src/find.ts' && /from '\.{1,2}\/(?:\.\.\/)*find'/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(users, ['src/OwnedFinder.tsx']);
  assert.doesNotMatch(readFileSync('src/Picker.tsx', 'utf8'), /find'|findParts/);
});

test('Parts I Own: the misspelt read never finds a part whose text says brace, even through its slot name', () => {
  // The AR-9 slot is "Stock or brace": "stock" as typed finds the braces there, as it always has.
  const ar9 = platform('ar9');
  const braceText = (p: Platform, x: Part) => searchText(p, x).toLowerCase().includes('brac');
  assert.ok(findParts('stock', ar9).here.some((f) => braceText(ar9, f.part)));
  // One letter off "stock" finds the AR-15 stocks, never a part whose own text or slot name says brace, here or elsewhere.
  // So on the AR-9, where the slot itself says brace, it finds none of that slot's parts there; other platforms' stocks show.
  for (const q of ['stokc', 'sotck', 'stocck']) {
    assert.ok(findParts(q, ar15).here.length > 0, q);
    assert.ok(!findParts(q, ar9).here.some((f) => f.part.slot === 'stock'), q);
    assert.ok(findParts(q, ar9).elsewhere.length > 0, q);
    for (const p of PLATFORMS) {
      const got = findParts(q, p);
      for (const f of [...got.here, ...got.elsewhere]) assert.ok(!braceText(f.platform, f.part), `${p.id} ${q}: ${f.part.id}`);
    }
  }
});

test('Parts I Own: a word one letter from a brace word is read only as typed, while the other words may still be misspelt', () => {
  // bravo (braco) and brake (brace) are one letter from a brace word; they now match as typed and the misspelt word beside them is read.
  assert.ok(hereIds('bravo compny').length > 0);
  for (const id of hereIds('bravo compny')) assert.equal(part(ar15, id).brand, 'Bravo Company', id);
  assert.deepEqual(hereIds('bravo compny').slice().sort(), hereIds('bravo company').slice().sort());
  assert.ok(hereIds('muzle brake').includes('ar-mz-vg6'));
  assert.deepEqual(hereIds('muzle brake').slice().sort(), hereIds('muzzle brake').slice().sort());
  // Such a word gets no allowance of its own: brase is one letter from brake but finds nothing, beside a right or a misspelt word.
  for (const p of PLATFORMS)
    for (const q of ['muzzle brase', 'muzle brase', 'bravo brase', 'brase brake', 'glcok brase', 'brase', 'breace', 'brack'])
      assert.deepEqual(findParts(q, p), NOTHING, `${p.id} ${q}`);
  // A real brace word anywhere in the query still means no misspelt read at all.
  for (const p of PLATFORMS) for (const q of ['brace compny', 'muzle brace', 'braces glcok', 'brac muzle'])
    assert.deepEqual(findParts(q, p), NOTHING, `${p.id} ${q}`);
});

test('Parts I Own: the misspelt read never finds a part marked as a brace, whatever its name and slot say', (t) => {
  const brace = findPart(t, ar15, 'typo-brace', 'Zzqxy Holder', { attrs: { brace: true } });
  const plain = findPart(t, ar15, 'typo-plain', 'Zzqxy Holder Two');
  const run = (q: string) => hereIds(q).filter((id) => id.startsWith('syn-find-typo-'));
  // Neither name nor slot (Barrel) says brace; as typed both are found.
  assert.deepEqual(run('zzqxy holder').sort(), [brace.id, plain.id].sort());
  assert.deepEqual(run('zzqxy holdre'), [plain.id]);
  assert.deepEqual(run('zzqxy hloder'), [plain.id]);
});

test('Parts I Own: a quoted query is read misspelt without its quotes', () => {
  const glock9 = platform('glock9');
  assert.ok(hereIds('"glcok 19"', glock9).includes('g19-frame-g3'));
  assert.deepEqual(hereIds('"glcok 19"', glock9), hereIds('glcok 19', glock9));
  assert.deepEqual(hereIds("'glcok 19'", glock9), hereIds('glcok 19', glock9));
});

test('Parts I Own: a misspelt word may stand for a slot name word, never for a word only in the specs or part number', (t) => {
  const slotted = findPart(t, ar15, 'typo-slot', 'Zzqxy Piece', { slot: 'handguard' });
  const specced = findPart(t, ar15, 'typo-spec', 'Zzqxy Widget', { specs: ['Cerakoted', 'Anodized'], mpn: 'QWERTYU' });
  const run = (q: string) => hereIds(q).filter((id) => id.startsWith('syn-find-typo-'));
  // The slot name (Handguard) is not in the part's own name.
  assert.deepEqual(run('zzqxy handgaurd'), [slotted.id]);
  assert.deepEqual(run('zzqxy handguard'), [slotted.id]);
  // Words only in the specs or part number are found as typed, never misspelt.
  assert.deepEqual(run('zzqxy cerakoted'), [specced.id]);
  assert.deepEqual(run('zzqxy anodized'), [specced.id]);
  assert.deepEqual(run('zzqxy qwertyu'), [specced.id]);
  for (const q of ['zzqxy cerakotd', 'zzqxy anodzied', 'zzqxy qwretyu', 'zzqxy qwertyy']) assert.deepEqual(run(q), [], q);
});

test('Parts I Own: a word with a digit is never misspelt, even one keystroke from a real model', () => {
  // SureFire's X300U-A is in the catalog; x300v is one letter off x300u and finds nothing.
  assert.ok(PLATFORMS.some((p) => p.parts.some((x) => x.brand === 'SureFire' && x.name.startsWith('X300U'))));
  assert.ok(hereIds('surefire x300u', platform('glock9')).length > 0);
  for (const p of PLATFORMS) for (const q of ['surefire x300v', 'surefire x3o0u', 'surefre x300v', 'x300v'])
    assert.deepEqual(findParts(q, p), NOTHING, `${p.id} ${q}`);
});

test('Parts I Own: a misspelt conversion word finds nothing', () => {
  // No part says switch or sear; "auto" is in the catalog (an M16 Auto Rated carrier, 10mm Auto), but is too short to be misspelt toward.
  for (const w of ['switch', 'switches', 'sear']) assert.ok(!anyPartWord(w), w);
  assert.ok(anyPartWord('auto'));
  for (const p of PLATFORMS) for (const q of ['swtich', 'swich', 'switchs', 'auto saer', 'autoo sear', 'auto-sear', 'glock swtich', 'drop in auot sear'])
    assert.deepEqual(findParts(q, p), NOTHING, `${p.id} ${q}`);
});

/* ------------------------------------------------------------------ link previews per model and on every indexable page */

/** The models inside a builder (the double-stack 9mm Glocks), each with its own page and now its own card. */
const MODEL_IDS = PLATFORMS.flatMap((p) => (p.models ?? []).map((m) => m.id));
const ogPicture = (html: string) => html.match(/<meta property="og:image" content="([^"]*)" \/>/)?.[1];
const ogCard = (id: string) => `https://dropinbuilds.com/og/${id}.png`;
const pageView = (id: string) => PAGE_VIEWS.find((v) => v.pageId === id)!;
/** The tags every page with a card carries, in this order (as the platform and guide pages always have). */
const ogTags = (image: string) => `<meta property="og:image" content="${image}" />\n<meta property="og:image:width" content="1200" />\n<meta property="og:image:height" content="630" />\n<meta name="twitter:card" content="summary_large_image" />\n`;
/** Every page in the sitemap that the guides step writes (the home page is index.html, with its own tags). */
const indexablePages = (): [string, string][] => [
  ['/build/', allPlatformsPage()],
  ...PAGE_VIEWS.map((v): [string, string] => [`/build/${platformSlug(v)}/`, platformPage(v)]),
  ['/faq/', indexPage()],
  ...GUIDES.map((g): [string, string] => [`/faq/${g.slug}/`, guidePage(g)]),
  ['/privacy/', privacyPage()],
  ['/terms/', termsPage()],
];

test("each Glock model's page shows its own card; the whole builder's page keeps the builder card", () => {
  assert.deepEqual(MODEL_IDS, ['glock17', 'glock19', 'glock19x', 'glock26', 'glock34', 'glock45', 'glock47']);
  // The card's title is "<model name> build", as the builder cards are: "Glock 26 build".
  assert.deepEqual(MODEL_IDS.map((id) => pageView(id).name), ['Glock 17', 'Glock 19', 'Glock 19X', 'Glock 26', 'Glock 34', 'Glock 45', 'Glock 47']);
  for (const id of MODEL_IDS) {
    const html = platformPage(pageView(id));
    assert.equal(ogPicture(html), ogCard(id), id);
    assert.ok(html.includes(ogTags(ogCard(id))), `${id}: tags`);
  }
  assert.equal(ogPicture(platformPage(pageView('glock9'))), ogCard('glock9'));
  // Builders with no models keep their own card.
  for (const p of PLATFORMS.filter((x) => !x.models)) assert.equal(ogPicture(platformPage(pageView(p.id))), ogCard(p.id), p.id);
  // No model card can take the name of a builder card, the site card, the index the Worker reads or the community folder.
  for (const id of MODEL_IDS) assert.ok(!PLATFORMS.some((p) => p.id === id) && !['site', 'index', 'c'].includes(id), id);
});

test("a guide shows the card of the page its breadcrumb leads to: a model's guides the model's card, the wider Glock guides the builder card", () => {
  const of = (slug: string) => ogPicture(guidePage(guideBySlug(slug)));
  for (const slug of ['glock-19-slide-compatibility', 'glock-red-dot-footprints', 'glock-19-threaded-barrels']) assert.equal(of(slug), ogCard('glock19'), slug);
  for (const slug of ['glock-magazine-compatibility', 'glock-trigger-upgrade-compatibility']) assert.equal(of(slug), ogCard('glock9'), slug);
  for (const g of GUIDES) {
    const html = guidePage(g);
    const href = html.match(/<nav class="crumbs" aria-label="Breadcrumb">.*?<a href="(\/build\/[^"]*)">/)?.[1];
    if (!href) {
      assert.equal(ogPicture(html), ogCard('site'), `${g.slug}: a plain breadcrumb label shows the site card`);
      continue;
    }
    const home = PAGE_VIEWS.find((v) => `/build/${platformSlug(v)}/` === href);
    assert.ok(home, `${g.slug}: ${href} is a platform page`);
    assert.equal(ogPicture(html), ogPicture(platformPage(home)), `${g.slug}: the card of ${href}`);
    assert.equal(ldBlocks(html).find((b) => b['@type'] === 'Article')!.image, ogPicture(html), `${g.slug}: structured data`);
  }
});

test('the og step draws one card per model, from the builder card template, and still writes the builder cards and the index the Worker reads', () => {
  const og = readFileSync('scripts/og-cards.tsx', 'utf8');
  // The builder cards keep their names (glock9.png and the rest; the Worker's share pages use them).
  assert.match(og, /^for \(const p of PLATFORMS\) png\(platformCard\(p\), `\$\{OUT\}\/\$\{p\.id\}\.png`\);\r?$/m);
  // One card per model: the builder's template with the model's name and base drawing, at og/<model id>.png.
  assert.match(og, /^for \(const p of PLATFORMS\) for \(const m of p\.models \?\? \[\]\) png\(platformCard\(\{ \.\.\.p, name: m\.name, base: m\.base, presets: m\.presets \}\), `\$\{OUT\}\/\$\{m\.id\}\.png`\);\r?$/m);
  // The index the Worker reads is written once, from the published index, as before.
  assert.equal(og.match(/index\.json/g)?.length, 3, 'the header comment, the write and the size log line');
  assert.match(og, /^writeFileSync\(`\$\{OUT\}\/index\.json`, JSON\.stringify\(index\)\);\r?$/m);
  // Every card a page names is one the og step draws.
  const drawn = new Set(['site', ...PLATFORMS.map((p) => p.id), ...MODEL_IDS].map(ogCard));
  for (const [path, html] of indexablePages()) assert.ok(drawn.has(ogPicture(html)!), `${path}: ${ogPicture(html)}`);
});

test('every indexable page has exactly one og:image and one twitter:card; pages with no card of their own show the site card; noindex pages have none', () => {
  const pages = indexablePages();
  // The same pages as the sitemap, less the home page.
  const locs = [...sitemap().matchAll(/<loc>https:\/\/dropinbuilds\.com([^<]*)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(pages.map(([path]) => path).sort(), locs.filter((l) => l !== '/').sort());
  for (const [path, html] of pages) {
    assert.doesNotMatch(html, /name="robots" content="noindex"/, path);
    assert.equal(html.match(/<meta property="og:image" /g)?.length, 1, `${path}: one og:image`);
    assert.equal(html.match(/<meta name="twitter:card" /g)?.length, 1, `${path}: one twitter:card`);
    assert.ok(html.includes(ogTags(ogPicture(html)!)), `${path}: the same tags as every other page`);
  }
  const of = new Map(pages);
  for (const path of ['/build/', '/faq/', '/privacy/', '/terms/']) assert.equal(ogPicture(of.get(path)!), ogCard('site'), path);
  // The 404 and feedback pages stay out of search and get no preview tags.
  for (const html of [notFoundPage(), feedbackPage()]) {
    assert.match(html, /<meta name="robots" content="noindex" \/>/);
    assert.doesNotMatch(html, /og:image|twitter:card/);
  }
});

/** Owner-approved wording (2026-12-11). */
const FAQ_DESCRIPTION = 'How Drop-In Builds works, plus fit charts for Glock, Sig, S&W M&P 2.0, Springfield Hellcat, AR-15, AR-10 and AR-9 parts: slides, frames, barrels, optics and more.';

test("the FAQ page's description names every platform with a guide, in the owner's words; its title is unchanged", () => {
  const html = indexPage();
  const escaped = FAQ_DESCRIPTION.replace(/&/g, '&amp;');
  assert.ok(html.includes(`<meta name="description" content="${escaped}" />`));
  assert.ok(html.includes(`<meta property="og:description" content="${escaped}" />`));
  assert.ok(html.includes('<title>FAQ: Glock, Sig, M&amp;P, Hellcat and AR-15 Parts Compatibility</title>'));
  const source = readFileSync('src/guides/render.ts', 'utf8');
  const quoted = FAQ_DESCRIPTION.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  assert.match(source, new RegExp(`/\\*\\* Owner-approved wording \\(2026-12-11\\)\\. \\*/\\r?\\n {4}description: '${quoted}',\\r?$`, 'm'));
});

/* ------------------------------------------------ Compare: fair verdicts and required-part counts (PR 1, 2026-12-11 evening) */

/** At a Glance on the Compare page: each row's label and its two cells, as [text, opening attributes]. */
function glanceRows(html: string) {
  const [glance] = compareTables(html);
  return new Map(glance.rows.slice(1).map((r) => [r.cells[0].text, r.cells.slice(1).map((c) => ({ text: c.text, attrs: c.attrs }))]));
}
/** A selection holding only a platform's required slots. */
const requiredOnly = (p: typeof ar15, sel: Selection): Selection => Object.fromEntries(Object.entries(sel).filter(([k]) => p.slots.some((s) => s.id === k && s.required)));
const starter = (name: string) => FEATURED.find((f) => f.name === name)!;
/** The builder page as first drawn, for a build on any platform. */
const builderOn = (platformId: string, selection: Selection) => strip(renderToStaticMarkup(createElement(Builder.BuilderPage, {
  platformId, startPart: null, setPlatformId: noop, selection, setSelection: noop, startOver: noop, openSaved: null, communityOpen: null,
  onSave: noop, onShare: async () => {}, onCopyLink: noop, onBuyClick: noop, onBrowseFeatured: noop, onCompare: noop,
})));
const titleBlockParts = (html: string) => html.match(/<figcaption class="title-block">.*?<div><span>Parts<\/span><b>(.*?)<\/b><\/div>/)![1];

test('Compare: a build missing a required part wins nothing: no "less" and no "lighter", though both figures still show', () => {
  const full = baseSelection(ar15);
  const { barrel: _barrel, ...half } = full;
  assert.ok(!factsOf({ kind: 'Saved', name: 'Half', platform: 'ar15', selection: half }).status.complete, 'the half build is missing its barrel');
  assert.ok(factsOf({ kind: 'Saved', name: 'Full', platform: 'ar15', selection: full }).status.complete, 'the full build is complete');
  for (const [a, b] of [[half, full], [full, half]]) {
    const html = comparePair({ name: 'One', selection: a }, { name: 'Two', selection: b });
    const rows = glanceRows(html);
    for (const [label, cells] of rows) {
      for (const c of cells) {
        assert.doesNotMatch(c.text, / less$| lighter$/, `${label}: ${c.text}`);
        assert.doesNotMatch(c.attrs, /better/, label);
      }
    }
    assert.doesNotMatch(html, /class="cmp-diff"/);
    // The figures themselves are still there: both totals and both weights.
    const total = rows.get('Total at Best Prices')!;
    for (const c of total) assert.match(c.text, /^\$/);
    for (const c of rows.get('Weight, Unloaded')!) assert.match(c.text, /lb$/);
  }
});

test('Compare: a side with its own unlisted part gets no weight verdict, but the price verdict still shows when both builds are complete', () => {
  // Side A: the base AR-15 with the builder's own grip, which has no weight here. Side B: the Premium AR-15.
  const a: Selection = { ...baseSelection(ar15), grip: '', '+grip': 'other' };
  const b = starter('Premium AR-15').selection;
  const fa = factsOf({ kind: 'Saved', name: 'Own', platform: 'ar15', selection: a });
  const fb = factsOf({ kind: 'Saved', name: 'Premium', platform: 'ar15', selection: b });
  assert.ok(fa.status.complete && fb.status.complete, 'both complete: an own part counts as filled');
  assert.ok(Math.abs(fa.weight.oz - fb.weight.oz) >= 0.5, 'their weights differ, so a verdict would show today');
  assert.ok(fa.toBuy < fb.toBuy - 0.5, 'side A costs less to finish');
  const rows = glanceRows(comparePair({ name: 'Own', selection: a }, { name: 'Premium', selection: b }));
  const price = rows.get('Left to Buy')!;
  assert.ok(price[0].text.endsWith(`${money(fb.toBuy - fa.toBuy)} less`), price[0].text);
  assert.match(price[0].attrs, /^class="cmp-cell better" role="cell"$/);
  assert.match(price[1].attrs, /^class="cmp-cell" role="cell"$/);
  for (const c of rows.get('Weight, Unloaded')!) {
    assert.doesNotMatch(c.text, /lighter/, c.text);
    assert.match(c.attrs, /^class="cmp-cell" role="cell"$/);
  }
  // The other way round too.
  const flipped = glanceRows(comparePair({ name: 'Premium', selection: b }, { name: 'Own', selection: a }));
  for (const c of flipped.get('Weight, Unloaded')!) assert.doesNotMatch(c.text, /lighter/, c.text);
  assert.ok(flipped.get('Left to Buy')![1].text.endsWith(`${money(fb.toBuy - fa.toBuy)} less`));
});

test('Compare: a chosen part with no weight on either side means no weight verdict', () => {
  // Every AR-15 part has a weight today, so one loses its weight here, in place, and gets it back after.
  const a = baseSelection(ar15);
  const b = starter('Premium AR-15').selection;
  const grip = part(ar15, a.grip as string);
  const kept = grip.weight;
  assert.ok(kept, 'the base grip has a weight to take away');
  try {
    grip.weight = undefined;
    const fa = factsOf({ kind: 'Saved', name: 'A', platform: 'ar15', selection: a });
    const fb = factsOf({ kind: 'Saved', name: 'B', platform: 'ar15', selection: b });
    assert.ok(fa.status.complete && fa.weight.missing === 1, 'complete, one part unweighed');
    assert.ok(fa.weight.counted > 0 && Math.abs(fa.weight.oz - fb.weight.oz) >= 0.5, 'the figures differ, so a verdict would show today');
    for (const [x, y] of [[a, b], [b, a]]) {
      const rows = glanceRows(comparePair({ name: 'A', selection: x }, { name: 'B', selection: y }));
      for (const c of rows.get('Weight, Unloaded')!) assert.doesNotMatch(c.text, /lighter/, c.text);
      // The price verdict doesn't depend on weights.
      assert.ok(rows.get('Total at Best Prices')!.some((c) => c.text.endsWith(' less')));
    }
  } finally {
    grip.weight = kept;
  }
});

test('Compare: two complete builds keep the verdicts they show today, word for word', () => {
  const a = baseSelection(ar15);
  const b = starter('Premium AR-15').selection;
  const fa = factsOf({ kind: 'Saved', name: 'Base', platform: 'ar15', selection: a });
  const fb = factsOf({ kind: 'Saved', name: 'Premium', platform: 'ar15', selection: b });
  assert.ok(fa.status.complete && fb.status.complete);
  assert.equal(fa.weight.missing + fb.weight.missing, 0, 'every chosen part has a weight');
  assert.ok(fa.toBuy < fb.toBuy - 0.5 && fa.weight.oz < fb.weight.oz - 0.5, 'the base build is cheaper and lighter');
  const rows = glanceRows(comparePair({ name: 'Base', selection: a }, { name: 'Premium', selection: b }));
  const less = `${money(fb.toBuy - fa.toBuy)} less`;
  const lighter = `${formatWeight(fb.weight.oz - fa.weight.oz, true)} lighter`;
  const [pa, pb] = rows.get('Total at Best Prices')!;
  assert.equal(pa.text, `${money(fa.toBuy)}${fa.toBuyNote ? ` ${fa.toBuyNote}` : ''}${less}`);
  assert.match(pa.attrs, /^class="cmp-cell better" role="cell"$/);
  assert.doesNotMatch(pb.text, /less/);
  const [wa, wb] = rows.get('Weight, Unloaded')!;
  assert.ok(wa.text.endsWith(lighter), wa.text);
  assert.match(wa.attrs, /^class="cmp-cell better" role="cell"$/);
  assert.doesNotMatch(wb.text, /lighter/);
  // Two complete pistols compare the same way: the verdict text is as it was ("N.N oz lighter").
  const g = factsOf({ kind: 'Saved', name: 'G', platform: glock.id, selection: baseSelection(glock) });
  const gp = factsOf({ kind: 'Saved', name: 'GP', platform: glock.id, selection: starter('Premium Glock 19').selection });
  assert.ok(g.status.complete && gp.status.complete);
  assert.equal(g.weight.missing + gp.weight.missing, 0, 'every chosen Glock part has a weight');
  const d = gp.weight.oz - g.weight.oz;
  assert.ok(Math.abs(d) >= 0.5, 'the two Glocks weigh differently');
  const grows = glanceRows(comparePair({ name: 'G', selection: baseSelection(glock), platform: glock.id }, { name: 'GP', selection: gp.item.selection, platform: glock.id }));
  const cell = grows.get('Weight, Unloaded')![d > 0 ? 0 : 1];
  assert.ok(cell.text.endsWith(`${formatWeight(Math.abs(d), false)} lighter`), cell.text);
});

test('Compare and the drawing count required parts: "<n> of <R> required", plus optional parts when there are any', () => {
  const g19 = starter('Budget Glock 19');
  const hc = starter('Premium Springfield Hellcat');
  const cases: [string, typeof ar15, Selection, string][] = [
    ['AR-15 required only', ar15, requiredOnly(ar15, baseSelection(ar15)), '13 of 13 required'],
    ['AR-15 base', ar15, baseSelection(ar15), '13 of 13 required · 1 optional'],
    ['Budget AR-15', ar15, starter('Budget AR-15').selection, '13 of 13 required · 2 optional'],
    ['AR-15 empty', ar15, {}, '0 of 13 required'],
    ['AR-15 half, own grip', ar15, (({ barrel: _b, ...rest }) => ({ ...rest, grip: '', '+grip': 'other' }))(requiredOnly(ar15, baseSelection(ar15))), '12 of 13 required'],
    ['Glock 19 required only', glock, requiredOnly(glock, g19.selection), '7 of 7 required'],
    ['Budget Glock 19', glock, g19.selection, '7 of 7 required · 1 optional'],
    ['Hellcat pistol only', hellcat, requiredOnly(hellcat, hc.selection), '1 of 1 required'],
    ['Premium Hellcat', hellcat, hc.selection, '1 of 1 required · 4 optional'],
  ];
  for (const [label, p, sel, want] of cases) {
    // Compare: the Parts row, the same text on both sides.
    const rows = glanceRows(comparePair({ name: 'A', selection: sel, platform: p.id }, { name: 'B', selection: sel, platform: p.id }));
    assert.deepEqual(rows.get('Parts')!.map((c) => c.text), [want, want], label);
    // The drawing's title block.
    assert.equal(titleBlockParts(builderOn(p.id, sel)), want, label);
  }
  // Two platforms side by side: each counts its own slots.
  const mixed = glanceRows(comparePair({ name: 'Rifle', selection: starter('Budget AR-15').selection }, { name: 'Pistol', selection: hc.selection, platform: hellcat.id }));
  assert.deepEqual(mixed.get('Parts')!.map((c) => c.text), ['13 of 13 required · 2 optional', '1 of 1 required · 4 optional']);
});

test('the required-parts count is the owner-approved wording, kept in one marked constant', () => {
  assert.deepEqual(Status.PARTS_COUNT_WORDS, { of: 'of', required: 'required', between: ' · ', optional: 'optional' });
  assert.match(readFileSync('src/status.ts', 'utf8'), /\/\*\* Owner-approved wording \(2026-12-11\)\. \*\/\r?\nexport const PARTS_COUNT_WORDS = /);
  // Neither the Compare page nor the builder writes the old "<n> of <all slots>" count any more.
  assert.doesNotMatch(readFileSync('src/Compare.tsx', 'utf8'), /slots\.length\}`/);
  assert.doesNotMatch(readFileSync('src/BuilderPage.tsx', 'utf8'), /\{chosen\} of \{platform\.slots\.length\}/);
});

/* Fix round (2026-12-11): verdicts held back on full prices with own parts, conflicts and mixed platforms. */

/** No "less" or "lighter", and no green cell, anywhere in At a Glance. */
function assertNoVerdicts(rows: ReturnType<typeof glanceRows>, label: string) {
  for (const [row, cells] of rows) for (const c of cells) {
    assert.doesNotMatch(c.text, / less$| lighter$/, `${label}, ${row}: ${c.text}`);
    assert.doesNotMatch(c.attrs, /better/, `${label}, ${row}`);
  }
}

test('Compare: Full Price, New names no cheaper build when either side holds its own unlisted part; Left to Buy keeps its verdict', () => {
  const a: Selection = { ...baseSelection(ar15), grip: '', '+grip': 'other' };
  const b = starter('Premium AR-15').selection;
  const fa = factsOf({ kind: 'Saved', name: 'Own', platform: 'ar15', selection: a });
  const fb = factsOf({ kind: 'Saved', name: 'Premium', platform: 'ar15', selection: b });
  assert.ok(fa.full < fb.full - 0.5, 'the full prices differ, so a verdict would show today');
  for (const [x, y] of [[a, b], [b, a]]) {
    const rows = glanceRows(comparePair({ name: 'X', selection: x }, { name: 'Y', selection: y }));
    for (const c of rows.get('Full Price, New')!) {
      assert.doesNotMatch(c.text, /less/, c.text);
      assert.match(c.attrs, /^class="cmp-cell" role="cell"$/);
      assert.match(c.text, /^\$/, 'the figure still shows');
    }
    assert.ok(rows.get('Left to Buy')!.some((c) => c.text.endsWith(`${money(fb.toBuy - fa.toBuy)} less`)));
  }
});

test('Compare: a build with a conflict wins nothing, though a warning alone does not hold the verdicts back', () => {
  // The Gen5 base Glock with a Gen3/4 trigger kit: every required part in, one conflict.
  const clash: Selection = { ...baseSelection(glock), fcg: 'g-fcg-oem34' };
  const other = starter('Premium Glock 19').selection;
  const fa = factsOf({ kind: 'Saved', name: 'Clash', platform: glock.id, selection: clash });
  const fb = factsOf({ kind: 'Saved', name: 'Premium', platform: glock.id, selection: other });
  assert.ok(fa.allRequired && fa.errors > 0, 'complete but in conflict');
  assert.equal(fb.errors, 0);
  assert.equal(fa.weight.missing + fb.weight.missing, 0, 'weights for every part');
  assert.ok(Math.abs(fa.toBuy - fb.toBuy) >= 0.5 && Math.abs(fa.weight.oz - fb.weight.oz) >= 0.5, 'a verdict would show today');
  for (const [x, y] of [[clash, other], [other, clash]]) {
    assertNoVerdicts(glanceRows(comparePair({ name: 'X', selection: x, platform: glock.id }, { name: 'Y', selection: y, platform: glock.id })), 'conflict');
  }
  // The same pair without the conflict shows its verdicts.
  const clean = glanceRows(comparePair({ name: 'X', selection: baseSelection(glock), platform: glock.id }, { name: 'Y', selection: other, platform: glock.id }));
  assert.ok(clean.get('Total at Best Prices')!.some((c) => c.text.endsWith(' less')));
  assert.ok(clean.get('Weight, Unloaded')!.some((c) => c.text.endsWith(' lighter')));
  // A short-barrel AR-15 carries only a warning (the Legal notice): its verdicts still show.
  const short = { ...baseSelection(ar15), ...CLEAN_SHORT_AR15['ar-bbl-ba115'] };
  const fs = factsOf({ kind: 'Saved', name: 'Short', platform: 'ar15', selection: short });
  assert.ok(fs.errors === 0 && fs.checks > 0, 'warnings only');
  const warned = glanceRows(comparePair({ name: 'Short', selection: short }, { name: 'Premium', selection: starter('Premium AR-15').selection }));
  assert.ok(warned.get('Total at Best Prices')!.some((c) => c.text.endsWith(' less')));
});

test('Compare: builds on two different platforms get no verdicts; their figures and Parts rows still show', () => {
  const rifle = starter('Budget AR-15').selection;
  const pistol = starter('Premium Springfield Hellcat').selection;
  const rows = glanceRows(comparePair({ name: 'Rifle', selection: rifle }, { name: 'Pistol', selection: pistol, platform: hellcat.id }));
  assertNoVerdicts(rows, 'AR-15 vs Hellcat');
  for (const c of rows.get('Total at Best Prices')!) assert.match(c.text, /^\$/);
  for (const c of rows.get('Weight, Unloaded')!) assert.match(c.text, / (lb|oz)$/);
  assert.deepEqual(rows.get('Parts')!.map((c) => c.text), ['13 of 13 required · 2 optional', '1 of 1 required · 4 optional']);
  // Two Glock models share one builder (one platform id), so they still compare.
  const g17 = starter('Budget Glock 17');
  const g19 = starter('Premium Glock 19');
  assert.equal(g17.platform.id, g19.platform.id);
  const glocks = glanceRows(comparePair({ name: 'G17', selection: g17.selection, platform: glock.id }, { name: 'G19', selection: g19.selection, platform: glock.id }));
  assert.ok(glocks.get('Total at Best Prices')!.some((c) => c.text.endsWith(' less')));
});

test('Compare: an own-part mark for a slot the platform does not have holds back no weight verdict', () => {
  const a: Selection = { ...baseSelection(ar15), '+x': 'other' };
  const b = starter('Premium AR-15').selection;
  const fa = factsOf({ kind: 'Saved', name: 'A', platform: 'ar15', selection: a });
  const fb = factsOf({ kind: 'Saved', name: 'B', platform: 'ar15', selection: b });
  assert.ok(fa.owned.other.has('x'), 'the stray mark is read');
  const rows = glanceRows(comparePair({ name: 'A', selection: a }, { name: 'B', selection: b }));
  assert.ok(rows.get('Weight, Unloaded')![0].text.endsWith(`${formatWeight(fb.weight.oz - fa.weight.oz, true)} lighter`), rows.get('Weight, Unloaded')![0].text);
  assert.ok(rows.get('Full Price, New')![0].text.endsWith(`${money(fb.full - fa.full)} less`), rows.get('Full Price, New')![0].text);
});

/* ------------------------------------------------------------------ unpriced parts last ("cheapest first") */

// The slot tables on the platform and model pages, as [slot heading, [part id, priced?][]], in page order.
const slotTables = (html: string) =>
  [...html.matchAll(/<section class="slot">\s*<h3>([^<]*)<\/h3>([\s\S]*?)<\/section>/g)].map(
    ([, name, body]) => [name, [...body.matchAll(/<tr><th scope="row"><span id="pn-([^"]+)">[\s\S]*?<td>(<p class="price">)?/g)].map(([, id, priced]) => [id, !!priced] as const)] as const,
  );
// The cards under "Parts Worth a Look" on a guide page, by part id.
const pickIds = (html: string) => {
  const section = html.match(/<h2>Parts Worth a Look<\/h2>([\s\S]*?)<\/section>/)![1];
  return [...section.matchAll(/<p class="pname" id="pn-([^"]+)">/g)].map(([, id]) => id);
};
const offerAt = (price: number) => [{ retailer: 'BRN', price, inStock: true }];

test('slot tables put parts with no price last, keeping the catalog order among the unpriced and among equal prices', () => {
  const view = PAGE_VIEWS.find((v) => v.pageId === 'ar9')!;
  const bcgs = view.parts.filter((x) => x.slot === 'bcg');
  assert.ok(bcgs.length >= 5, 'five AR-9 bolts to work with');
  // Catalog order: no price, $300, no price, $100, $100. Cheapest first, the two $100s in catalog order, the
  // two with no price after every priced part, also in catalog order.
  const prices = [undefined, 300, undefined, 100, 100];
  const made = bcgs.slice(0, 5).map((x, i) => ({ ...x, offers: prices[i] == null ? [] : offerAt(prices[i]!) }));
  const synthetic = { ...view, parts: [...view.parts.filter((x) => x.slot !== 'bcg'), ...made] };
  const table = slotTables(platformPage(synthetic)).find(([name]) => name === 'Bolt Carrier Group')!;
  assert.ok(table, 'the bolt table');
  const ids = made.map((x) => x.id);
  assert.deepEqual(table[1], [[ids[3], true], [ids[4], true], [ids[1], true], [ids[0], false], [ids[2], false]]);
  // The range text still reads lowest to highest priced part.
  assert.ok(platformPage(synthetic).includes(`5 options, ${money(100)} to ${money(300)}`), 'range text');
});

test('the guide picks fallback puts parts with no price last', () => {
  // A slot with no Pick parts shows its three cheapest parts. Here the AR-9 bolts have no picks and the first two
  // in catalog order have no price, so they go after the priced ones (and drop off the three-card list).
  const view = PAGE_VIEWS.find((v) => v.pageId === 'ar9')!;
  const saved = view.parts;
  const bcgs = saved.filter((x) => x.slot === 'bcg');
  const prices = [undefined, undefined, 250, 150, 200];
  const made = bcgs.slice(0, 5).map((x, i) => ({ ...x, pick: undefined, offers: prices[i] == null ? [] : offerAt(prices[i]!) }));
  const guide = { ...GUIDES[0], platform: 'ar9', charts: [], picks: ['bcg'] };
  try {
    view.parts = [...saved.filter((x) => x.slot !== 'bcg'), ...made];
    assert.deepEqual(pickIds(guidePage(guide)), [made[3].id, made[4].id, made[2].id]);
    // With only one priced bolt, the two with no price follow it, in catalog order.
    view.parts = [...saved.filter((x) => x.slot !== 'bcg'), ...made.slice(0, 2), made[3]];
    assert.deepEqual(pickIds(guidePage(guide)), [made[3].id, made[0].id, made[1].id]);
  } finally {
    view.parts = saved;
  }
  assert.equal(PAGE_VIEWS.find((v) => v.pageId === 'ar9')!.parts, saved);
});

test('on the real pages, no slot table lists a part with no price above a priced one', () => {
  for (const v of PAGE_VIEWS)
    for (const [name, rows] of slotTables(platformPage(v))) {
      const firstUnpriced = rows.findIndex(([, priced]) => !priced);
      if (firstUnpriced >= 0) assert.deepEqual(rows.slice(firstUnpriced).filter(([, priced]) => priced), [], `${v.pageId} ${name}`);
      // Among the unpriced, catalog order.
      const unpriced = rows.filter(([, priced]) => !priced).map(([id]) => id);
      assert.deepEqual(unpriced, v.parts.filter((x) => unpriced.includes(x.id)).map((x) => x.id), `${v.pageId} ${name} unpriced order`);
    }
  // The tables that led with a part with no price before this fix: the AR-9 bolts and the Glock optic plates
  // (the Glock builder page and its seven model pages). Their first row has a price whenever any of their parts has one.
  const first = (pageId: string, slot: string, heading: string) => {
    const v = PAGE_VIEWS.find((x) => x.pageId === pageId)!;
    const table = slotTables(platformPage(v)).find(([name]) => name === heading)!;
    assert.ok(table, `${pageId} ${heading}`);
    if (v.parts.some((x) => x.slot === slot && bestOffer(x))) assert.equal(table[1][0][1], true, `${pageId} ${heading} first row`);
  };
  first('ar9', 'bcg', 'Bolt Carrier Group');
  for (const id of ['glock9', 'glock17', 'glock19', 'glock19x', 'glock26', 'glock34', 'glock45', 'glock47']) first(id, 'plate', 'Optic Plate');
});

test('the slot tables\' option counts and price ranges still read lowest to highest priced part', () => {
  for (const pageId of ['ar15', 'ar9', 'ar10', 'glock19', 'glock20', 'hellcat']) {
    const v = PAGE_VIEWS.find((x) => x.pageId === pageId)!;
    const html = platformPage(v);
    for (const slot of v.slots) {
      const parts = v.parts.filter((x) => x.slot === slot.id);
      if (!parts.length) continue;
      const prices = parts.map((x) => bestOffer(x)?.price).filter((n): n is number => n != null);
      const lo = Math.min(...prices);
      const hi = Math.max(...prices);
      const range = !prices.length ? '' : lo === hi ? `, ${money(lo)}` : `, ${money(lo)} to ${money(hi)}`;
      assert.ok(html.includes(`<p class="muted">${parts.length} option${parts.length > 1 ? 's' : ''}${range}`), `${pageId} ${slot.id}`);
    }
  }
});

// "More Fit Questions" at the foot of each guide: same platform first, then a guide on the same slot, then the same
// maker, with ties going to the guide linked from the fewest guides so far, so every guide is reached from another.
const relatedSlugs = (html: string) => {
  const parts = html.split('<h2>More Fit Questions</h2>');
  assert.equal(parts.length, 2, 'one More Fit Questions section');
  return [...parts[1].split('</section>')[0].matchAll(/href="\/faq\/([^/"]+)\/"/g)].map((m) => m[1]);
};
const guideSlots = (g: (typeof GUIDES)[number]) =>
  new Set([...g.picks, ...g.charts.flatMap((c) => ('slot' in c ? [c.slot] : [c.a, c.b]))]);

test('every guide lists 4 other guides under More Fit Questions, never itself, and every guide is listed somewhere', () => {
  const linkedFrom = new Map(GUIDES.map((g) => [g.slug, 0]));
  for (const g of GUIDES) {
    const slugs = relatedSlugs(guidePage(g));
    assert.equal(slugs.length, Math.min(4, GUIDES.length - 1), g.slug);
    assert.equal(new Set(slugs).size, slugs.length, `${g.slug} repeats a link`);
    assert.ok(!slugs.includes(g.slug), `${g.slug} links to itself`);
    for (const s of slugs) {
      assert.ok(linkedFrom.has(s), `${g.slug} links to unknown ${s}`);
      linkedFrom.set(s, linkedFrom.get(s)! + 1);
    }
  }
  for (const [slug, n] of linkedFrom) assert.ok(n >= 1, `${slug} is linked from no other guide`);
});

const guideBySlugRel = (slug: string) => GUIDES.find((x) => x.slug === slug)!;
const guideFamily = (g: (typeof GUIDES)[number]) => PAGE_VIEWS.find((v) => v.pageId === g.platform)!.family;

test('the Hellcat red-dot guide lists red-dot guides from at least two other platforms', () => {
  // The old ranking reached only the Glock red-dot guide, by GUIDES order.
  const slugs = relatedSlugs(guidePage(guideBySlugRel('hellcat-red-dot-compatibility')));
  const optic = slugs.filter((s) => guideBySlugRel(s).platform !== 'hellcat' && guideSlots(guideBySlugRel(s)).has('optic'));
  assert.ok(optic.length >= 2, slugs.join(', '));
});

test('guides list same-platform, then same-family same-topic, then other same-family guides, and never another family while their own has enough', () => {
  // Tier 3: same platform. Tier 2: same family (Rifle or Pistol) and a shared slot. Tier 1: same family. Tier 0: another family.
  for (const g of GUIDES) {
    const mine = guideSlots(g);
    const tier = (x: (typeof GUIDES)[number]) =>
      x.platform === g.platform ? 3 : guideFamily(x) !== guideFamily(g) ? 0 : [...guideSlots(x)].some((s) => mine.has(s)) ? 2 : 1;
    const slugs = relatedSlugs(guidePage(g));
    const listed = slugs.map((s) => tier(guideBySlugRel(s)));
    const best = GUIDES.filter((x) => x !== g).map(tier).sort((a, b) => b - a).slice(0, slugs.length);
    assert.deepEqual(listed, best, `${g.slug}: ${slugs.join(', ')}`);
    const sameFamily = GUIDES.filter((x) => x !== g && guideFamily(x) === guideFamily(g)).length;
    if (sameFamily >= 4) for (const s of slugs) assert.equal(guideFamily(guideBySlugRel(s)), guideFamily(g), `${g.slug} links ${s} from another family`);
  }
});

test('a guide that is not in GUIDES fails the page build instead of showing no related guides', () => {
  assert.throws(() => guidePage({ ...GUIDES[0], slug: 'not-a-guide' }), /not-a-guide is not in GUIDES/);
  // A copy of a real guide (as the picks tests use) gets that guide's own links.
  assert.deepEqual(relatedSlugs(guidePage({ ...GUIDES[0] })), relatedSlugs(guidePage(GUIDES[0])));
});

test('More Fit Questions: exact lists for a pistol, a Sig, a rifle and a Glock guide', () => {
  // Pinned so a change to the ranking (dropping the maker term, reordering the tiers, the tie rule) shows up here.
  const pins: Record<string, string[]> = {
    'mp-2-0-full-size-vs-compact-parts': ['mp-2-0-red-dot-optic-plates', 'sig-p365-slide-grip-compatibility', 'sig-p320-red-dot-compatibility', 'glock-20-vs-21-parts-compatibility'],
    'sig-p320-grip-module-compatibility': ['sig-p320-red-dot-compatibility', 'sig-p365-slide-grip-compatibility', 'glock-43x-48-slide-swap', 'mp-2-0-red-dot-optic-plates'],
    'ar-10-dpms-vs-armalite': ['ar-9-glock-vs-colt-magazines', 'ar-9-handguard-length-chart', 'ar-9-last-round-bolt-hold-open', 'ar-15-barrel-compatibility'],
    'glock-43x-48-slide-swap': ['glock-20-vs-21-parts-compatibility', 'glock-20-red-dot-mos', 'glock-19-slide-compatibility', 'glock-red-dot-footprints'],
  };
  for (const [slug, want] of Object.entries(pins)) assert.deepEqual(relatedSlugs(guidePage(guideBySlugRel(slug))), want, slug);
});

// ---- Form focus, feedback time limit, required build name (fix/form-focus-timeout) ----
import * as SavedForms from '../src/SavedPage';

test('the alerts panel heading takes the focus after a sign-up or Turn Off works, and the error is tied to the email input', async () => {
  const ID = 'alerts-heading';
  assert.equal(SavedForms.ALERTS_HEADING_ID, ID);
  // Each panel's heading can take the focus by code (not by Tab), under the one id.
  const panel = (signup: AlertSignup | null) => strip(renderToStaticMarkup(createElement(AlertsPanel, { signup, hasBuilds: true, onSignUp: async () => {}, onRefresh: noop, onStop: async () => {} })));
  assert.ok(panel(null).includes(`<h2 id="${ID}" tabindex="-1">Get Price Alerts by Email</h2>`));
  assert.ok(panel(signupX).includes(`<h2 id="${ID}" tabindex="-1">Check Your Inbox</h2>`));
  assert.ok(panel({ ...signupX, confirmed: true }).includes(`<h2 id="${ID}" tabindex="-1">Price Alert Emails Are On</h2>`));
  // A sign-up or Turn Off that works moves the focus to the heading of the panel that replaces the form; one that fails
  // keeps it where it is and gives its error.
  const focused: (readonly string[])[] = [];
  const focus = (ids: readonly string[]) => focused.push(ids);
  // The focus is on nothing (the page) once the form it was in is gone.
  const onPage = { body: {}, activeElement: null, getElementById: () => null } as unknown as Document;
  assert.equal(await SavedForms.alertsAction(async () => {}, focus, onPage), null);
  assert.deepEqual(focused, [[ID]]);
  assert.equal(await SavedForms.alertsAction(async () => { throw new Error('That email address doesn\'t look right.'); }, focus, onPage), 'That email address doesn\'t look right.');
  assert.deepEqual(focused, [[ID]]);
  // The focus moves only once the action has finished (the new panel is drawn by then).
  let done = false;
  await SavedForms.alertsAction(async () => { await Promise.resolve(); done = true; }, () => assert.ok(done), onPage);
  // Both buttons go through it, sign-up and Turn Off (or Cancel).
  const src = readFileSync('src/SavedPage.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(src.includes('const message = await alertsAction(run, focusLater, document);'));
  assert.ok(src.includes('onClick={() => void act(onStop)}'), 'Turn Off');
  assert.ok(src.includes('void act(() => onSignUp(email.trim()));'), 'sign-up');
  // The error line is tied to the input while it shows, and the input is marked invalid only then.
  assert.ok(src.includes('aria-invalid={error ? true : undefined} aria-describedby={error ? ALERTS_ERROR_ID : undefined}'));
  assert.ok(src.includes('{error && <p className="form-error" id={ALERTS_ERROR_ID} role="alert">{error}</p>}'));
  assert.equal(SavedForms.ALERTS_ERROR_ID, 'alert-email-error');
  assert.doesNotMatch(panel(null), /aria-invalid|aria-describedby/);
});

test('Save Build: the Build Name input is required, and Save as New and Cancel are not form submits', () => {
  const src = readFileSync('src/BuilderPage.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(src.includes('<input id="build-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={60} required />'));
  // Save as New and Cancel don't submit the form, so an empty name never blocks Cancel; Update Saved Build and Save Build
  // submit it, which is where the browser's own message shows.
  const form = src.slice(src.indexOf('<form className="save-form" onSubmit={(e) => { e.preventDefault(); submit(!openSaved); }}>'));
  const save = form.slice(0, form.indexOf('</form>'));
  assert.ok(save.includes('<button type="submit" className="btn primary">Update Saved Build</button>'));
  assert.ok(save.includes('<button type="button" className="btn" onClick={() => submit(true)}>Save as New</button>'));
  assert.ok(save.includes('<button type="button" className="btn ghost" onClick={() => setSaving(false)}>Cancel</button>'));
  assert.ok(save.includes('<button type="submit" className="btn primary">Save Build</button>'));
});

/**
 * Runs public/feedback.js against a made-up page and fetch; `send()` fills the form and submits it. `abortSignal` stands
 * in for the page's AbortSignal (null: the page has none).
 */
function feedbackRun(fetch: (url: string, init: { signal?: AbortSignal; body: string }) => Promise<unknown>, abortSignal: unknown = AbortSignal) {
  const code = readFileSync('public/feedback.js', 'utf8');
  let onSubmit: ((e: { preventDefault(): void }) => Promise<void>) | null = null;
  const error = { textContent: '', hidden: true };
  const button = { disabled: false, textContent: 'Send Feedback' };
  const heading = { focused: false, focus() { heading.focused = true; } };
  const field = (value: string) => ({ value, focus: noop, checkValidity: () => true });
  const elements = { message: field('The handguard picker is slow.'), email: field(''), page: field(''), website: field('') };
  const form = { hidden: false, elements, dataset: { api: 'https://api.example' }, querySelector: (q: string) => (q === '.form-error' ? error : button),
    addEventListener: (_: string, fn: typeof onSubmit) => { onSubmit = fn; } };
  const sent = { hidden: true, querySelector: (q: string) => (q === 'h2' ? heading : { setAttribute: noop }) };
  const document = { referrer: '', getElementById: (id: string) => (id === 'feedback' ? form : sent) };
  const context: Record<string, unknown> = { document, location: { search: '', origin: 'https://site.example' }, URL, URLSearchParams, fetch, JSON, TypeError, Error };
  if (abortSignal !== null) context.AbortSignal = abortSignal;
  runInNewContext(code, context);
  const send = () => onSubmit!({ preventDefault: noop });
  return { send, error, button, form, sent, heading };
}
const FEEDBACK_UNREACHABLE = 'We couldn\'t reach the server. Check your connection and try again.';
const FEEDBACK_FAILED = 'Something went wrong. Please try again.';
const answer = (status: number, body: unknown) => Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body) });

test('feedback: a send that hangs is given up on after 10 seconds, shows the could-not-reach line and frees the button', async () => {
  // A stand-in for AbortSignal.timeout that runs out when the test says so.
  const limits: number[] = [];
  const timers: (() => void)[] = [];
  const FakeSignal = { timeout(ms: number) { limits.push(ms); const c = new AbortController(); timers.push(() => c.abort(new DOMException('signal timed out', 'TimeoutError'))); return c.signal; } };
  const hang = (_: string, init: { signal?: AbortSignal }) => new Promise((_ok, fail) => init.signal?.addEventListener('abort', () => fail(init.signal!.reason)));
  const page = feedbackRun(hang, FakeSignal);
  const sending = page.send();
  await new Promise((r) => setImmediate(r));
  assert.deepEqual([page.button.disabled, page.button.textContent], [true, 'Sending…']);
  assert.deepEqual(limits, [10000]);
  timers.forEach((fire) => fire());
  await sending;
  assert.deepEqual([page.error.textContent, page.error.hidden], [FEEDBACK_UNREACHABLE, false]);
  assert.deepEqual([page.button.disabled, page.button.textContent], [false, 'Send Feedback']);
  assert.deepEqual([page.form.hidden, page.sent.hidden], [false, true]);

  // Time runs out while the answer is still arriving: there's no answer to read, so it's the same line.
  const late = feedbackRun((_, init) => Promise.resolve({ ok: true, status: 200, json: () => { timers.at(-1)!(); return Promise.reject(init.signal!.reason); } }), FakeSignal);
  await late.send();
  assert.deepEqual([late.error.textContent, late.form.hidden, late.button.disabled], [FEEDBACK_UNREACHABLE, false, false]);

  // No network at all: the same line, as before.
  const offline = feedbackRun(() => Promise.reject(new TypeError('Failed to fetch')));
  await offline.send();
  assert.deepEqual([offline.error.textContent, offline.button.disabled], [FEEDBACK_UNREACHABLE, false]);
});

test('feedback: only a text error from the server is shown; anything else gives the general line, never [object Object]', async () => {
  const shown = async (status: number, body: unknown) => {
    const page = feedbackRun(() => answer(status, body));
    await page.send();
    assert.equal(page.button.disabled, false);
    assert.equal(page.form.hidden, false);
    return page.error.textContent;
  };
  assert.equal(await shown(429, { error: 'Too many messages. Try again later.' }), 'Too many messages. Try again later.');
  for (const body of [{ error: { code: 1 } }, { error: ['x'] }, { error: 5 }, { error: '' }, {}, null, 'text', []])
    assert.equal(await shown(500, body), FEEDBACK_FAILED, JSON.stringify(body));
  // An answer that isn't JSON at all.
  const page = feedbackRun(() => Promise.resolve({ ok: false, status: 502, json: () => Promise.reject(new SyntaxError('Unexpected token')) }));
  await page.send();
  assert.equal(page.error.textContent, FEEDBACK_FAILED);
  assert.doesNotMatch(page.error.textContent, /object Object/);
});

test('feedback: still sends, with no time limit, where AbortSignal.timeout does not exist', async () => {
  // No AbortSignal at all, and one without timeout.
  for (const signal of [null, {}]) {
    const sends: { signal?: AbortSignal; body: string }[] = [];
    const page = feedbackRun((_, init) => { sends.push(init); return answer(200, { ok: true }); }, signal);
    await page.send();
    assert.equal(sends.length, 1);
    assert.equal('signal' in sends[0], false);
    assert.deepEqual(JSON.parse(sends[0].body), { message: 'The handguard picker is slow.', email: '', page: '', website: '' });
    assert.deepEqual([page.form.hidden, page.sent.hidden, page.heading.focused, page.error.hidden], [true, false, true, true]);
  }
  // Where it exists, the request carries the signal.
  const sends: { signal?: AbortSignal }[] = [];
  await feedbackRun((_, init) => { sends.push(init); return answer(200, { ok: true }); }).send();
  assert.ok(sends[0].signal instanceof AbortSignal);
});

test('alerts: a sign-up or Turn Off that works leaves the focus alone when the visitor has moved it out of the panel', async () => {
  const ID = 'alerts-heading';
  // A made-up page: the alerts section, something inside it, and something elsewhere.
  const body = { name: 'body' };
  const inside = { name: 'button in the panel' };
  const outside = { name: 'link elsewhere' };
  const section = { contains: (el: unknown) => el === inside };
  const heading = { closest: (q: string) => (q === 'section' ? section : null) };
  const page = (activeElement: unknown, drawn = true) =>
    ({ body, activeElement, getElementById: (id: string) => (id === ID && drawn ? heading : null) }) as unknown as Document;
  const moved = async (doc: Document) => {
    const focused: (readonly string[])[] = [];
    assert.equal(await SavedForms.alertsAction(async () => {}, (ids) => focused.push(ids), doc), null);
    return focused;
  };
  // Focus on the page, on nothing, or still in the panel: the heading takes it.
  assert.deepEqual(await moved(page(body)), [[ID]]);
  assert.deepEqual(await moved(page(null)), [[ID]]);
  assert.deepEqual(await moved(page(inside)), [[ID]]);
  // The visitor has moved on while the answer came: the focus stays where they put it.
  assert.deepEqual(await moved(page(outside)), []);
  assert.deepEqual(await moved(page(outside, false)), []);
  // A failure never moves it.
  const focused: unknown[] = [];
  await SavedForms.alertsAction(async () => { throw new Error('No.'); }, (ids) => focused.push(ids), page(body));
  assert.deepEqual(focused, []);
});

test('alerts: a failure with no text reason shows the general line, never an empty error', async () => {
  const onPage = { body: {}, activeElement: null, getElementById: () => null } as unknown as Document;
  const shown = (thrown: unknown) => SavedForms.alertsAction(async () => { throw thrown; }, noop, onPage);
  for (const thrown of [new Error(''), {}, { message: 42 }, { message: { a: 1 } }, null, undefined, 'text', 7])
    assert.equal(await shown(thrown), 'Something went wrong. Please try again.', String(thrown));
  assert.equal(await shown(new Error('That email address doesn\'t look right.')), 'That email address doesn\'t look right.');
  assert.equal(await shown({ message: 'Too many sign-ups. Try again later.' }), 'Too many sign-ups. Try again later.');
});

test('alerts: an error belongs to the panel it came from, so a Turn Off error never marks the sign-up email invalid', () => {
  const on = { ...signupX, confirmed: true };
  // A Turn Off that failed while alerts were on.
  const failed = SavedForms.alertsFailure(on, 'Something went wrong. Please try again.');
  assert.equal(SavedForms.alertsErrorFor(failed, on), 'Something went wrong. Please try again.');
  assert.equal(SavedForms.alertsErrorFor(failed, { ...on }), 'Something went wrong. Please try again.', 'the same signup read again');
  // Alerts turned off another way (another tab, the link expired), confirmed, or replaced: the error goes.
  assert.equal(SavedForms.alertsErrorFor(failed, null), null);
  assert.equal(SavedForms.alertsErrorFor(SavedForms.alertsFailure(signupX, 'x'), on), null);
  assert.equal(SavedForms.alertsErrorFor(failed, { ...on, token: 'another-token' }), null);
  // A sign-up that failed stays shown on the sign-up form, and goes once a signup exists.
  const signUpFailed = SavedForms.alertsFailure(null, 'That email address doesn\'t look right.');
  assert.equal(SavedForms.alertsErrorFor(signUpFailed, null), 'That email address doesn\'t look right.');
  assert.equal(SavedForms.alertsErrorFor(signUpFailed, signupX), null);
  assert.equal(SavedForms.alertsErrorFor(null, null), null);
  // The panel shows only that error; the input's invalid mark and description follow it.
  const src = readFileSync('src/SavedPage.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(src.includes('const error = alertsErrorFor(failed, signup);'));
  assert.ok(src.includes('setFailed(message === null ? null : alertsFailure(at, message));'));
});


/* ------------------------------------------------- distinct names for new saves (2026-12-12) */

test('a new save is offered the plain name, or the lowest free number from 2 when a saved build already has it', () => {
  const name = Builder.freeBuildName;
  assert.equal(name('My AR-15 build', []), 'My AR-15 build', 'nothing saved');
  assert.equal(name('My AR-15 build', ['My AR-15 build']), 'My AR-15 build 2');
  assert.equal(name('My AR-15 build', ['My AR-15 build', 'My AR-15 build 2']), 'My AR-15 build 3');
  assert.equal(name('My AR-15 build', ['My AR-15 build 2', 'My AR-15 build', 'My AR-15 build 3']), 'My AR-15 build 4', 'in any order');
  assert.equal(name('My AR-15 build', ['My AR-15 build', 'My AR-15 build 3']), 'My AR-15 build 2', 'a gap is filled');
  assert.equal(name('My AR-15 build', ['My AR-15 build 2']), 'My AR-15 build', 'only a numbered one saved: the plain name is free');
  // Case and spaces around a saved name don't make it a different name.
  assert.equal(name('My AR-15 build', ['  my ar-15 BUILD ']), 'My AR-15 build 2');
  assert.equal(name('My AR-15 build', ['MY AR-15 BUILD', ' my ar-15 build 2\t']), 'My AR-15 build 3');
  // Names that only look alike are other names.
  assert.equal(name('My AR-15 build', ['My AR-15  build', 'My AR-15 build (copy)', 'My AR-15 builds', 'My AR-15 build 02']), 'My AR-15 build');
  // Builds on other platforms count only when their name is the same text.
  assert.equal(name('My AR-15 build', ['My AR-10 build', 'My Glock 19 build', 'My AR-9 build 2']), 'My AR-15 build');
  assert.equal(name('My Glock 19 build', ['My Glock 17 build', 'My Glock 19X build']), 'My Glock 19 build');
  assert.equal(name('My AR-15 build', ['My AR-15 build']), 'My AR-15 build 2', 'a name is a name, whatever build it is on');
  // The wording is marked as the owner's.
  const src = readFileSync('src/BuilderPage.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.match(src, /\/\*\* Owner-approved wording \(2026-12-12\)\.[^\n]*\*\/\nexport function freeBuildName\(/);
});

/** The Build Name the summary's Save form offers once Save Build (or Save Changes) is pressed. */
function offeredSaveName(p: Platform, sel: Selection, savedNames?: string[], openSaved: SavedBuild | null = null): string {
  const build = toBuild(p, sel);
  const { issues, states } = statesFor(p, build);
  const props = {
    platform: p, build, issues, aware: [], states, status: buildStatus(p, build, issues), total: totalOf(p, build), owned: ownedOf(sel), openSaved,
    onSave: noop, onShare: async () => {}, onCopyLink: noop, onOpen: noop, onCompare: noop, onFindOwned: noop, ...(savedNames ? { savedNames } : {}),
  };
  const label = openSaved ? 'Save Changes' : 'Save Build';
  const tree = treeAfter(Summary, props, [(t) => {
    const save = t.filter((e) => e.type === 'button' && e.props.children === label);
    assert.equal(save.length, 1, label);
    save[0].props.onClick();
  }]);
  const input = tree.filter((e) => e.type === 'input' && e.props.id === 'build-name');
  assert.equal(input.length, 1, 'the Save form is open');
  return input[0].props.value;
}

test("the builder's Save form offers the free name, with the platform or model label as it is today", () => {
  for (const p of PLATFORMS) {
    const sel = baseSelection(p);
    const build = toBuild(p, sel);
    // The label is formed as before: the model the parts make where the builder covers several, else the platform name.
    const plain = `My ${p.modelOf?.(build)?.name ?? p.name} build`;
    assert.equal(offeredSaveName(p, sel), plain, `${p.id}: no saved builds handed in`);
    assert.equal(offeredSaveName(p, sel, []), plain, `${p.id}: nothing saved`);
    assert.equal(offeredSaveName(p, sel, [plain]), `${plain} 2`, p.id);
    assert.equal(offeredSaveName(p, sel, [` ${plain.toUpperCase()} `, `${plain} 2`]), `${plain} 3`, p.id);
    assert.equal(offeredSaveName(p, sel, [plain, `${plain} 3`]), `${plain} 2`, p.id);
  }
  // A few worked by hand.
  assert.equal(offeredSaveName(ar15, baseSelection(ar15), ['My AR-15 build']), 'My AR-15 build 2');
  assert.equal(offeredSaveName(ar15, baseSelection(ar15), ['My AR-10 build', 'My AR-9 build']), 'My AR-15 build');
  const g = baseSelection(glock);
  const model = glock.modelOf!(toBuild(glock, g))!.name;
  assert.equal(offeredSaveName(glock, g, [`My ${model} build`]), `My ${model} build 2`);
  assert.equal(offeredSaveName(glock, g, ['My Glock build']), `My ${model} build`, 'the model name, not the family');
});

test("Save Changes on an open saved build offers that build's own name, even though a saved build has it", () => {
  const sel = baseSelection(ar15);
  const open = { id: 's1', name: 'My AR-15 build', platform: 'ar15', savedAt: '2026-12-01T00:00:00.000Z', selection: sel } as unknown as SavedBuild;
  assert.equal(offeredSaveName(ar15, sel, ['My AR-15 build', 'My AR-15 build 2'], open), 'My AR-15 build');
  const other = { ...open, name: '  Range day ' } as SavedBuild;
  assert.equal(offeredSaveName(ar15, sel, ['  Range day ', 'My AR-15 build'], other), '  Range day ', 'as saved, untouched');
});

test('the saved build names reach the Save form: App hands every saved name to the builder, which hands them to the summary', () => {
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.ok(app.includes('savedNames={saved.map((s) => s.name)}'));
  assert.equal(app.match(/savedNames=/g)?.length, 1);
  const builder = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.equal(builder.match(/savedNames=\{savedNames\}/g)?.length, 1);
  // The builder page passes what it's given to its one summary.
  const page = { platformId: 'ar15', startPart: null, setPlatformId: noop, selection: baseSelection(ar15), setSelection: noop, startOver: noop, openSaved: null,
    communityOpen: null, onSave: noop, onShare: async () => {}, onCopyLink: noop, onBuyClick: noop, onBrowseFeatured: noop, onCompare: noop };
  const names = ['My AR-15 build', 'Range day'];
  const drawn = treeAfter(Builder.BuilderPage, { ...page, savedNames: names }).filter((e) => e.type === Summary);
  assert.equal(drawn.length, 1);
  assert.deepEqual(drawn[0].props.savedNames, names);
  // Only the offered default changes: the save still takes whatever name is typed, trimmed, repeats included.
  assert.ok(builder.includes('const submit = (asNew: boolean) => { if (name.trim()) { onSave(name.trim(), asNew); setSaving(false); } };'));
});

test('Share to Community, Duplicate and the copied parts list keep their names as they were', () => {
  const builder = readFileSync('src/BuilderPage.tsx', 'utf8').replace(/\r\n/g, '\n');
  // Share offers the plain name; numbering is for telling saved builds apart in My Builds.
  assert.ok(builder.includes('const startShare = () => { setName(openSaved?.name ?? defaultName); setNote(\'\'); setShareError(null); setSharing(true); setSaving(false); };'));
  assert.ok(builder.includes('const defaultName = `My ${platform.modelOf?.(build)?.name ?? platform.name} build`;'));
  // Duplicate: "(copy)", as pinned (owner's decision, 2026-12-08).
  const app = readFileSync('src/App.tsx', 'utf8');
  assert.ok(app.includes('onDuplicate={(s) => setSaved((list) => [{ ...s, id: newId(), name: `${s.name} (copy)`, savedAt: new Date().toISOString() }, ...list])}'));
  // The parts list's first line is the plain name, as before.
  const sel = baseSelection(ar15);
  const build = toBuild(ar15, sel);
  assert.ok(BuyList.partsListText(ar15, build, ownedOf(sel), []).startsWith(`My AR-15 build: ${money(totalOf(ar15, build))} at the best prices we found\n`));
});

/* ------------------------------------------------------------------ Parts I Own: the Owned toggle, and the 404's platform link */

test("Parts I Own: a result already owned is the same Owned toggle as the builder's row, and pressing it unmarks that part", () => {
  const sel: Selection = { ...baseSelection(ar15), '+barrel': 'own' };
  const build = toBuild(ar15, sel);
  // No offers, so the row doesn't depend on any night's prices.
  const barrel = { ...build.barrel!, offers: [] };
  const toggled: Part[] = [];
  const props = { f: { part: barrel, platform: ar15 } as never, build, owned: ownedOf(sel), onOwn: noop, onToggleOwn: (p: Part) => toggled.push(p) };
  const html = strip(renderToStaticMarkup(createElement(FoundRow, props)));
  const own = html.match(/<button class="own-btn on" aria-pressed="true" aria-describedby="([^"]*)" title="([^"]*)">([^<]*)<\/button>/);
  assert.ok(own, html);
  const [, describedby, title, words] = own;
  // The words and tooltip the builder's row and the picker use.
  assert.equal(words, '✓ Owned');
  assert.equal(title, reactEsc(Builder.ownHint(true)));
  // Described by the part's name, then a hidden copy of the tooltip, like the builder's row.
  const [nameId, hintId] = describedby.split(' ');
  assert.ok(nameId && hintId && nameId !== hintId, describedby);
  assert.ok(html.includes(`<span class="sr" id="${nameId}" aria-hidden="true">${reactEsc(barrel.brand)} ${reactEsc(barrel.name)}</span>`), html);
  assert.ok(html.includes(`<span class="sr" id="${hintId}" aria-hidden="true">${title}</span>`), html);
  assert.doesNotMatch(html, /<span class="own-btn/);
  assert.doesNotMatch(html, /I Own This/);
  // Pressing it hands the toggle that part.
  const button = elementsIn(FoundRow(props)).find((e) => e.type === 'button' && (e.props as { 'aria-pressed'?: boolean })['aria-pressed'] === true)!;
  assert.ok(button);
  (button.props as { onClick: () => void }).onClick();
  assert.deepEqual(toggled, [barrel]);
  // The builder hands Parts I Own its own toggle, by the part's slot.
  const src = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.equal(src.split('<OwnedFinder ').length - 1, 1);
  const finderTag = src.slice(src.indexOf('<OwnedFinder '), src.indexOf('/>', src.indexOf('<OwnedFinder ')));
  assert.ok(finderTag.includes('onToggleOwn={(part) => toggleOwn(part.slot)}'), finderTag);
  assert.ok(readFileSync('src/OwnedFinder.tsx', 'utf8').includes(' onOwn={onOwn} onToggleOwn={onToggleOwn} />'));
});

test('Parts I Own: a result not owned keeps its I Own This button as it was, and the button stays in place when it turns into Owned', () => {
  const sel = baseSelection(ar15);
  const build = toBuild(ar15, sel);
  const barrel = { ...build.barrel!, offers: [] };
  const other = ar15.parts.find((x) => x.slot === 'barrel' && x.id !== barrel.id)!;
  for (const p of [barrel, { ...other, offers: [] }]) {
    const base = { f: { part: p, platform: ar15 } as never, build, owned: ownedOf(sel), onOwn: noop };
    const before = strip(renderToStaticMarkup(createElement(FoundRow, base)));
    const after = strip(renderToStaticMarkup(createElement(FoundRow, { ...base, onToggleOwn: noop })));
    assert.equal(after, before, p.id);
    assert.ok(after.includes('<div class="found-act"><button class="btn primary">I Own This</button></div>'), after);
    assert.doesNotMatch(after, /aria-pressed|own-btn/);
  }
  // Owned or not, the control is a button at the same place among the found-act's children, so React keeps the same
  // element when it turns, and keyboard focus stays on it.
  const actKids = (s: Selection) => {
    const tree = elementsIn(FoundRow({ f: { part: barrel, platform: ar15 } as never, build: toBuild(ar15, s), owned: ownedOf(s), onOwn: noop, onToggleOwn: noop }));
    const act = tree.find((e) => (e.props as { className?: string }).className === 'found-act')!;
    return (act.props as { children: unknown[] }).children;
  };
  const at = (kids: unknown[]) => kids.findIndex((k) => isValidElement(k) && k.type === 'button');
  const off = actKids(sel);
  const on = actKids({ ...sel, '+barrel': 'own' });
  assert.ok(at(off) >= 0 && at(off) === at(on), `${at(off)} ${at(on)}`);
  assert.equal(off.length, on.length);
});

test("the 404 page links to the platform list once, after Start a Build, in the home page's words", () => {
  const html = notFoundPage();
  assert.equal(html.match(/href="\/build\/"/g)?.length, 1);
  assert.ok(html.includes('<p><a href="/">Go to the Home Page</a> · <a href="/#build">Start a Build</a> · <a href="/build/">See All Platforms</a> · <a href="/faq/">Read the FAQ</a></p>'), html);
  // The home page's own link, word for word.
  assert.ok(readFileSync('src/HomePage.tsx', 'utf8').includes('<a href="./build/">See All Platforms</a>'));
});

/* ------------------------------------------------------------------ drawing: fit states for screen readers, and the legend */

/**
 * An AR-15 with a part in each fit state: the 11.5" barrel with the default stock is a Legal notice on both, the
 * 5/8x24 brake on that 1/2x28 barrel is a Conflict on both (so the barrel is a Conflict and a Legal point at once),
 * and a Picatinny light on the M-LOK rail is a Check. The lower and the rest fit.
 */
const FIT_STATES_SEL: Selection = { ...baseSelection(ar15), barrel: 'ar-bbl-ba115', handguard: 'ar-hg-bcm10', muzzle: 'ar-mz-pa', light: 'r-light-m600' };
/** Each drawn part's name in the builder's drawing, by slot number (a part drawn in several pieces has one name). */
const drawnNames = (html: string) => new Map([...html.matchAll(/ role="button" tabindex="0" aria-label="([^"]*)"/g)].map((m) => [Number(m[1].match(/^(\d+)\./)![1]), m[1]]));

test("each drawn part's name ends with its fit tag's word: Conflict, Check or Legal, and nothing more when it fits", () => {
  const build = toBuild(ar15, FIT_STATES_SEL);
  const place = placementOf(FIT_STATES_SEL);
  const { issues, states } = statesFor(ar15, build, place);
  assert.deepEqual([states.barrel, states.muzzle, states.stock, states.light, states.lower], ['error', 'error', 'warn', 'warn', 'ok']);
  const words = Builder.drawnFitWords(ar15, issues, states, new Set<string>());
  // The words the parts list's fit tags show, and only for the parts that don't simply fit.
  assert.deepEqual(words, { stock: 'Legal', barrel: 'Conflict', muzzle: 'Conflict', light: 'Check' });
  const props = { platform: ar15, build, place, states, onPick: noop, onHover: noop, onMove: noop };
  const html = renderToStaticMarkup(createElement(Drawing.Blueprint, { ...props, fitWords: words }));
  const names = drawnNames(html);
  const no = (id: string) => ar15.slots.findIndex((s) => s.id === id) + 1;
  assert.equal(names.get(no('barrel')), `${no('barrel')}. Barrel: Ballistic Advantage 11.5&quot; 5.56 Government Carbine, Modern Series, Conflict`);
  assert.equal(names.get(no('muzzle')), `${no('muzzle')}. Muzzle device: Precision Armament M4-72 Severe Duty Brake (5/8x24), Conflict`);
  assert.equal(names.get(no('stock')), `${no('stock')}. Stock: Palmetto State Armory Classic M4 Stock, Legal`);
  // The light can be moved along the rail: its fit word follows the part, and the rail instructions stay last.
  assert.match(names.get(no('light'))!, new RegExp(`^${no('light')}\\. Weapon light: SureFire M600DF Scout Light, Check(, [\\d.]+ inches from the receiver\\. Arrow keys move it along the rail)?$`));
  // Every other drawn part, the lower among them, says nothing new.
  assert.ok(names.has(no('lower')));
  for (const [n, name] of names) {
    if ([no('barrel'), no('muzzle'), no('stock'), no('light')].includes(n)) continue;
    assert.doesNotMatch(name, /, (Conflict|Check|Legal)\b/, name);
  }
  // Without the words (every drawing but the builder's) the names are as they were: the same markup, less the four words.
  const plain = renderToStaticMarkup(createElement(Drawing.Blueprint, props));
  assert.equal(html.replace(/, (Conflict|Check|Legal)(?=["|,])/g, ''), plain);
  // The builder hands its drawing these words.
  const builder = readFileSync('src/BuilderPage.tsx', 'utf8');
  assert.ok(builder.includes(' fitWords={drawnFitWords(platform, issues, states, owned.other)}'));
});

test("the drawn names' fit words are the fit tag's own, with the same precedence, from one place", () => {
  // Synthetic issues and states on real AR-15 slots: what the tag shows is what the drawing says.
  const legal = { severity: 'warn', slots: ['barrel', 'stock'], message: 'a legal point', legal: true } as Issue;
  const check = { severity: 'warn', slots: ['stock', 'light'], message: 'a check' } as Issue;
  const conflict = { severity: 'error', slots: ['barrel', 'muzzle'], message: 'a conflict' } as Issue;
  const info = { severity: 'info', slots: ['light', 'barrel'], message: 'a note' } as Issue;
  const states = { barrel: 'error', stock: 'warn', light: 'warn', muzzle: 'error', lower: 'ok', optic: 'empty', grip: 'warn' } as Record<string, Drawing.RegionState>;
  const words = Builder.drawnFitWords(ar15, [legal, check, conflict, info], states, new Set(['grip']));
  // Barrel: a Conflict and a Legal point gives Conflict. Stock: a Legal point and a Check gives Check. Light: a Check and a
  // note gives Check. The grip is the builder's own part, not in our list, so its fit isn't checked and nothing is said.
  assert.deepEqual(words, { barrel: 'Conflict', stock: 'Check', light: 'Check', muzzle: 'Conflict' });
  assert.deepEqual(Builder.drawnFitWords(ar15, [legal], { barrel: 'warn', stock: 'warn' }, new Set<string>()), { barrel: 'Legal', stock: 'Legal' });
  // The tag and the words come from one table in ui.tsx.
  const tag = (state: Drawing.RegionState, legal?: boolean) => renderToStaticMarkup(createElement(Ui.FitTag, { state, legal })).replace(/<[^>]+>/g, '');
  for (const state of ['empty', 'ok', 'warn', 'error'] as Drawing.RegionState[]) {
    for (const l of [false, true]) assert.equal(Ui.fitWord(state, l), tag(state, l), `${state} ${l}`);
  }
  // The tag and the builder's drawn words write none of the words themselves: both ask fitWord.
  const fitTag = readFileSync('src/ui.tsx', 'utf8').replace(/\r\n/g, '\n').match(/\nexport function FitTag\([\s\S]*?\n\}\n/)![0];
  const drawn = readFileSync('src/BuilderPage.tsx', 'utf8').replace(/\r\n/g, '\n').match(/\nexport function drawnFitWords\([\s\S]*?\n\}\n/)![0];
  for (const src of [fitTag, drawn]) {
    assert.doesNotMatch(src, /'(Conflict|Check|Legal|Fits|Empty)'|>(Conflict|Check|Legal|Fits|Empty)</, src);
    assert.match(src, /fitWord\(/);
  }
});

test('the drawing legend adds Check after Conflict, in the Check colour, and a Check callout gets that colour too', () => {
  const src = readFileSync('src/BuilderPage.tsx', 'utf8').replace(/\r\n/g, '\n');
  const legend = src.match(/<span className="bp-legend" aria-hidden="true">([\s\S]*?)\n\s*<\/span>\n/)![1];
  assert.deepEqual([...legend.matchAll(/<span className="lg ([\w-]+)">([^<]+)<\/span>/g)].map((m) => [m[1], m[2]]),
    [['lg-sel', 'Selected'], ['lg-hid', 'Internal'], ['lg-emp', 'Empty'], ['lg-err', 'Conflict'], ['lg-warn', 'Check']]);
  const css = readFileSync('src/styles.css', 'utf8');
  const rules = screenRules(css);
  const body = (sel: string) => rules.filter((r) => r.selectors.includes(sel)).map((r) => r.body).join(';');
  // One Check colour, the one the drawing already strokes a Check part with; the Selected colour is unchanged.
  assert.match(body(':root'), /--bp-warn:\s*#ffd27a;/);
  assert.match(body(':root'), /--bp-hi:\s*#ffc35c;/);
  assert.match(body('.bp-part.warn path'), /stroke:\s*#ffd27a/);
  assert.match(body('.lg-warn::before'), /border-color:\s*var\(--bp-warn\)/);
  assert.match(body('.lg-sel::before'), /border-color:\s*var\(--bp-hi\)/);
  // Callout bubbles: Conflict as before, and Check in the Check colour.
  assert.match(body('.bp-callout.error .bubble'), /stroke:\s*var\(--bp-err\)/);
  assert.match(body('.bp-callout.warn .bubble'), /stroke:\s*var\(--bp-warn\)/);
  // In print the Check colour turns black, like Conflict's.
  assert.ok(printRules(css).some((r) => r.selectors.includes(':root') && /--bp-warn:\s*#000 !important/.test(r.body)));
  // A Check part's callout carries the warn class (and a Conflict's the error class) for those rules to reach.
  const build = toBuild(ar15, FIT_STATES_SEL);
  const place = placementOf(FIT_STATES_SEL);
  const { states } = statesFor(ar15, build, place);
  const html = renderToStaticMarkup(createElement(Drawing.Blueprint, { platform: ar15, build, place, states, onPick: noop, onHover: noop }));
  const callouts = [...html.matchAll(/<g class="bp-callout ([\w ]+)" aria-hidden="true"/g)].map((m) => m[1]);
  assert.equal(callouts.filter((c) => c === 'warn').length, 2, callouts.join());
  assert.equal(callouts.filter((c) => c === 'error').length, 2, callouts.join());
});

test('the drawing legend shows on phones, as its own wrapping row under the strip, and still not in print', () => {
  const css = readFileSync('src/styles.css', 'utf8');
  const rules = screenRules(css).filter((r) => r.selectors.includes('.bp-legend'));
  assert.ok(rules.length >= 2);
  for (const r of rules) assert.doesNotMatch(r.body, /display:\s*none/, r.body);
  const text = css.replace(/\r\n/g, '\n');
  assert.ok(!text.includes('@media (max-width: 559px) { .bp-legend { display: none; } }'));
  // Below 560px: the strip may wrap, its title shrinks beside Zoom In, and the legend takes a full row of its own.
  const phone = text.match(/\n@media \(max-width: 559px\) \{\n([\s\S]*?)\n\}\n/)![1];
  assert.match(phone, /\.bp-strip \{[^}]*flex-wrap:\s*wrap/);
  assert.match(phone, /\.bp-strip > span:first-child \{[^}]*flex:\s*1 1 0/);
  assert.match(phone, /\.bp-legend \{[^}]*flex:\s*0 0 100%/);
  assert.match(body(screenRules(css), '.bp-legend'), /flex-wrap:\s*wrap/);
  assert.ok(printHidden(css).includes('.bp-legend'));
  function body(rs: { selectors: string[]; body: string }[], sel: string) { return rs.filter((r) => r.selectors.includes(sel)).map((r) => r.body).join(';'); }
});

/* ------------------------------------------------------------------ Parts I Own: Not in Our List? says what it replaces */
import * as Finder from '../src/OwnedFinder';

/**
 * Draws Parts I Own as a plain function (see treeAfter) on a made-up page, so its drawer's contents can be read and
 * pressed. Hands back the last tree, its HTML and the ids the code focused.
 */
function finderAfter(props: Parameters<typeof Finder.OwnedFinder>[0], steps: ((tree: ReactElement[]) => void)[] = []) {
  const focused: string[] = [];
  const g = globalThis as { document?: unknown };
  const had = Object.getOwnPropertyDescriptor(g, 'document');
  g.document = { nodeType: 9, body: { nodeType: 1 }, activeElement: null, getElementById: (id: string) => ({ focus: () => focused.push(id) }) };
  try {
    // The drawer is a portal on the page's body; its contents are what it draws.
    const tree = treeAfter((p: typeof props) => (Finder.OwnedFinder(p) as unknown as { children: unknown }).children, props, steps);
    return { tree, focused, html: strip(renderToStaticMarkup(tree[0])) };
  } finally {
    if (had) Object.defineProperty(g, 'document', had); else delete g.document;
  }
}
const ownOtherSelect = (tree: ReactElement[]) => tree.find((e) => e.type === 'select' && e.props.id === 'own-other-slot')!;
const pickOwnOther = (slot: string) => (tree: ReactElement[]) => ownOtherSelect(tree).props.onChange({ target: { value: slot } });
const pressMarkOwned = (tree: ReactElement[]) => tree.find((e) => e.type === 'button' && e.props.children === 'Mark as Owned')!.props.onClick();
/** The select's markup, and the text of the element its aria-describedby names (null: it names none). */
const ownOtherNote = (html: string) => {
  const select = html.match(/<select id="own-other-slot"[^>]*>/)![0];
  const id = select.match(/ aria-describedby="([^"]+)"/)?.[1];
  if (!id) return { select, note: null };
  const note = html.match(new RegExp(`<p class="row-issue" id="${id}">([^<]*)</p>`));
  assert.ok(note, `the note ${id} is drawn: ${html}`);
  return { select, note: note[1] };
};

test('Parts I Own, Not in Our List?: a part type whose slot holds a listed part shows the search result\'s Replaces line under the select, tied to it', () => {
  // A made-up slide in the build (no offers, so nothing depends on a night's prices), with a name that needs escaping.
  const real = glock.parts.find((p) => p.slot === 'slide')!;
  const slide = { ...real, brand: 'Acme & Sons', name: 'Test "Slide" <G19>', offers: [] };
  const sel: Selection = { ...baseSelection(glock) };
  const build: ReturnType<typeof toBuild> = { ...toBuild(glock, sel), slide };
  const props = { platform: glock, build, owned: ownedOf(sel), onOwn: noop, onToggleOwn: noop, onOwnOther: noop, onSwitch: noop, onClose: noop };
  // Nothing chosen: no note.
  assert.equal(ownOtherNote(finderAfter(props).html).note, null);
  // The slide: the note names the slide in the build, and the select points at it.
  const chosen = ownOtherNote(finderAfter(props, [pickOwnOther('slide')]).html);
  assert.equal(chosen.note, reactEsc('Replaces the Acme & Sons Test "Slide" <G19> in your build.'));
  // Word for word what a search result for another slide says about the same build.
  const other = { ...glock.parts.find((p) => p.slot === 'slide' && p.id !== real.id)!, offers: [] };
  const row = strip(renderToStaticMarkup(createElement(FoundRow, { f: { part: other, platform: glock } as never, build, owned: ownedOf(sel), onOwn: noop })));
  assert.equal(row.match(/<span class="row-issue">([^<]*)<\/span>/)?.[1], chosen.note, row);
  // A listed part you own is taken out too, so it says so.
  const ownSel: Selection = { ...sel, '+slide': 'own' };
  assert.equal(ownOtherNote(finderAfter({ ...props, owned: ownedOf(ownSel) }, [pickOwnOther('slide')]).html).note, chosen.note);
  // An empty slot: nothing to replace, no note, and the select points at nothing.
  const empty = glock.slots.find((s) => !build[s.id])!;
  assert.ok(empty, 'the base build leaves a slot empty');
  const none = ownOtherNote(finderAfter(props, [pickOwnOther(empty.id)]).html);
  assert.equal(none.note, null);
  assert.doesNotMatch(none.select, /aria-describedby/);
  // A slot already marked as your own (not in our list): no note.
  const mineSel: Selection = { ...sel, ['+' + empty.id]: 'other' };
  const mine = finderAfter({ ...props, owned: ownedOf(mineSel) }, [pickOwnOther(empty.id)]);
  assert.equal(ownOtherNote(mine.html).note, null);
  assert.doesNotMatch(mine.html, /class="row-issue"/);
  // One source for the words: the sentence is written once in Parts I Own.
  const src = readFileSync('src/OwnedFinder.tsx', 'utf8');
  assert.equal(src.split('Replaces the').length - 1, 1);
});

test('Parts I Own, Not in Our List?: Mark as Owned moves the focus to the part type select, since the button it was on turns disabled; still no toast', () => {
  const sel: Selection = { ...baseSelection(glock) };
  const marked: string[] = [];
  const props = { platform: glock, build: toBuild(glock, sel), owned: ownedOf(sel), onOwn: noop, onToggleOwn: noop, onOwnOther: (slot: string) => marked.push(slot), onSwitch: noop, onClose: noop };
  // Choosing a part type moves nothing.
  assert.deepEqual(finderAfter(props, [pickOwnOther('slide')]).focused, []);
  const after = finderAfter(props, [pickOwnOther('slide'), pressMarkOwned]);
  assert.deepEqual(marked, ['slide']);
  assert.deepEqual(after.focused, ['own-other-slot']);
  // The select is back to Choose a part type, its note gone, and the button disabled.
  assert.equal(ownOtherSelect(after.tree).props.value, '');
  assert.equal(ownOtherNote(after.html).note, null);
  assert.equal(after.tree.find((e) => e.type === 'button' && e.props.children === 'Mark as Owned')!.props.disabled, true);
  // Still no toast or Undo: from the builder, marking a filled slot this way writes the build once and offers nothing.
  const finder = undoPage('glock9', sel);
  treeAfter(Builder.BuilderPage, finder.page, [
    (tree) => tree.find((e) => e.type === 'button' && e.props.className === 'chip chip-own')!.props.onClick(),
    (tree) => tree.find((e) => typeof e.props.onOwnOther === 'function' && typeof e.props.onSwitch === 'function')!.props.onOwnOther('slide'),
  ]);
  assert.equal(finder.writes.length, 1);
  assert.equal(finder.writes[0].slide, undefined);
  assert.equal(finder.writes[0]['+slide'], 'other');
  assert.deepEqual(finder.offers, []);
  assert.doesNotMatch(readFileSync('src/OwnedFinder.tsx', 'utf8'), /toast|onSlotUndo/i);
});

/* ------------------------------------------------------------------ Focus after the platform menu and Compare swaps */

/**
 * Draws the Change Platform menu as a plain function (see treeAfter) on a made-up page, so its items can be read and
 * pressed. Hands back the last tree, its HTML, the platforms it handed on and the ids the code focused.
 */
function platformMenuAfter(current: typeof ar15, steps: ((tree: ReactElement[]) => void)[] = []) {
  const picked: string[] = [];
  const focused: string[] = [];
  const g = globalThis as { document?: unknown };
  const had = Object.getOwnPropertyDescriptor(g, 'document');
  g.document = { nodeType: 9, body: { nodeType: 1 }, activeElement: null, getElementById: (id: string) => ({ focus: () => focused.push(id) }) };
  try {
    const tree = treeAfter(Ui.PlatformMenu, { current, onPick: (id: string) => picked.push(id) }, steps);
    return { tree, picked, focused, html: strip(renderToStaticMarkup(tree[0])) };
  } finally {
    if (had) Object.defineProperty(g, 'document', had); else delete g.document;
  }
}
const platformButton = (tree: ReactElement[]) => tree.find((e) => e.type === 'button' && e.props.className === 'pmenu-btn')!;
const openPlatformMenu = (tree: ReactElement[]) => platformButton(tree).props.onClick();
const platformItems = (tree: ReactElement[]) => tree.filter((e) => e.type === 'button' && typeof e.props.role === 'string' && e.props.role.startsWith('menuitem'));
const platformPanel = (tree: ReactElement[]) => tree.filter((e) => e.props.role === 'menu');
/** The focus leaves something in the menu: for another element in the menu (true), one outside it (false), or none (null). */
const platformMenuBlur = (to: boolean | null) => (tree: ReactElement[]) =>
  tree.find((e) => e.props.className === 'pmenu')!.props.onBlur({ relatedTarget: to === null ? null : { nodeType: 1 }, currentTarget: { contains: () => to === true } });

test('Change Platform: picking a platform hands it on, closes the menu and puts the focus back on the Change Platform button', () => {
  // Another platform, and the one already on screen: either way the item goes, so the focus goes to the button.
  for (const target of [glock, ar15]) {
    const r = platformMenuAfter(ar15, [openPlatformMenu, (tree) => platformItems(tree).find((e) => e.key === target.id)!.props.onClick()]);
    assert.deepEqual(r.picked, [target.id]);
    assert.deepEqual(platformPanel(r.tree), [], 'closed');
    assert.equal(typeof Ui.PLATFORM_MENU_BUTTON_ID, 'string');
    assert.deepEqual(r.focused, [Ui.PLATFORM_MENU_BUTTON_ID]);
    assert.equal(platformButton(r.tree).props.id, Ui.PLATFORM_MENU_BUTTON_ID);
    assert.ok(r.html.includes(`id="${Ui.PLATFORM_MENU_BUTTON_ID}"`));
  }
  // Opening it moves nothing here (the menu's own open focus is an effect, and the button keeps its id).
  assert.deepEqual(platformMenuAfter(ar15, [openPlatformMenu]).focused, []);
  // The builder draws the menu once, so the id is on the page once; its onPick line is unchanged (pinned elsewhere).
  assert.equal(readFileSync('src/BuilderPage.tsx', 'utf8').match(/<PlatformMenu /g)?.length, 1);
});

test('Change Platform: the focus leaving the menu closes it and moves the focus nowhere; moving inside it, or to nothing, leaves it open', () => {
  assert.equal(platformPanel(platformMenuAfter(ar15, [openPlatformMenu]).tree).length, 1, 'open');
  // Tab past the last item (or Shift+Tab before the button): the focus is somewhere else on the page.
  const out = platformMenuAfter(ar15, [openPlatformMenu, platformMenuBlur(false)]);
  assert.deepEqual(platformPanel(out.tree), [], 'closed');
  assert.deepEqual(out.focused, []);
  assert.deepEqual(out.picked, []);
  // To another item or the button: still open.
  assert.equal(platformPanel(platformMenuAfter(ar15, [openPlatformMenu, platformMenuBlur(true)]).tree).length, 1);
  // To nothing (a press on a spot that takes no focus, as Safari does with buttons): still open, so the press itself
  // lands. A press outside the menu still closes it, as before (the mousedown handler).
  assert.equal(platformPanel(platformMenuAfter(ar15, [openPlatformMenu, platformMenuBlur(null)]).tree).length, 1);
  // A closed menu stays closed.
  assert.deepEqual(platformPanel(platformMenuAfter(ar15, [platformMenuBlur(false)]).tree), []);
});

test('Change Platform: every item is a menuitemradio and exactly one, the platform on screen, is checked', () => {
  for (const p of PLATFORMS) {
    const { tree, html } = platformMenuAfter(p, [openPlatformMenu]);
    const items = platformItems(tree);
    assert.equal(items.length, PLATFORMS.length, p.id);
    for (const e of items) {
      assert.equal(e.props.role, 'menuitemradio', `${p.id} ${e.key}`);
      assert.equal(e.props['aria-checked'], e.key === p.id, `${p.id} ${e.key}`);
      // The look stays as it was: the current one is still drawn as active.
      assert.equal(e.props.className.split(' ').includes('active'), e.key === p.id, `${p.id} ${e.key}`);
    }
    assert.equal(html.split('aria-checked="true"').length - 1, 1, p.id);
    assert.equal(html.split('aria-checked="false"').length - 1, PLATFORMS.length - 1, p.id);
    assert.equal(html.split('role="menuitemradio"').length - 1, PLATFORMS.length, p.id);
    assert.equal(html.split('role="menu"').length - 1, 1, 'the panel is still the menu');
  }
  // The arrow keys and the open focus find the items by their new role, and open on the checked one.
  const ui = readFileSync('src/ui.tsx', 'utf8');
  assert.ok(ui.includes(`querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]')`));
  assert.ok(!ui.includes('"menuitem"'), 'no plain menuitem left');
  assert.ok(ui.includes(`x.getAttribute('aria-checked') === 'true'`));
});

test('Compare: Change brings back the chooser and the focus goes to its Choose a Build heading, unless the visitor has moved it', () => {
  const A = { kind: 'Saved', name: 'A', platform: 'ar15', selection: baseSelection(ar15) };
  const B = { ...A, name: 'B' };
  // Each side's chooser heading can take the focus, with its own id.
  const html = strip(renderToStaticMarkup(createElement(ComparePage, { items: [null, null], onSet: noop, saved: [], current: null, lastPlatform: 'ar15', onOpen: noop })));
  assert.equal(typeof compareModule.chooserTitleId, 'function');
  assert.notEqual(compareModule.chooserTitleId(0), compareModule.chooserTitleId(1));
  for (const i of [0, 1]) assert.ok(html.includes(`<h2 id="${compareModule.chooserTitleId(i)}" tabindex="-1">Choose a Build</h2>`), html);
  // Change on either side asks for that side's chooser.
  for (const i of [0, 1]) {
    const set: unknown[] = [];
    treeAfter(ComparePage, { items: [A, B], onSet: (k: number, item: unknown) => set.push([k, item]), saved: [], current: null, lastPlatform: 'ar15', onOpen: noop },
      [(tree) => tree.filter((e) => e.type === 'button' && e.props.children === 'Change')[i].props.onClick()]);
    assert.deepEqual(set, [[i, null]]);
  }
  // Once the page has drawn the chooser, its heading is focused through the one helper; nothing is asked for on first load.
  const src = readFileSync('src/Compare.tsx', 'utf8');
  assert.ok(src.includes('const [focusTo, setFocusTo] = useState<string | null>(null);'));
  assert.ok(src.includes('useEffect(() => { if (focusTo === null) return; focusIfLost(document, focusTo); setFocusTo(null); }, [focusTo]);'));
  assert.ok(src.includes('onClick={() => { onSet(i, null); setFocusTo(chooserTitleId(i)); }}>Change</button>'));
  // The helper: the focus on nothing (the pressed button went with the swap) goes to the heading; anywhere else, the
  // visitor has moved on and it stays.
  const focused: string[] = [];
  const page = (active: 'body' | null | object, has = true) => {
    const body = { nodeType: 1 };
    return { body, activeElement: active === 'body' ? body : active, getElementById: (id: string) => (has ? { focus: () => focused.push(id) } : null) } as never;
  };
  compareModule.focusIfLost(page('body'), 'x');
  compareModule.focusIfLost(page(null), 'y');
  compareModule.focusIfLost(page({ nodeType: 1 }), 'z');
  compareModule.focusIfLost(page('body', false), 'gone');
  assert.deepEqual(focused, ['x', 'y']);
});

test('Compare: picking a build focuses that side\'s new card container (a group with no name of its own), unless the visitor has moved the focus', () => {
  const A = { kind: 'Saved', name: 'Side "One" & Co', platform: 'ar15', selection: baseSelection(ar15) };
  const B = { ...A, name: 'Side Two' };
  const html = strip(renderToStaticMarkup(createElement(ComparePage, { items: [A, B], onSet: noop, saved: [], current: null, lastPlatform: 'ar15', onOpen: noop })));
  assert.equal(typeof compareModule.cardId, 'function');
  assert.notEqual(compareModule.cardId(0), compareModule.cardId(1));
  for (const i of [0, 1]) {
    const open = html.match(new RegExp(`<div class="cmp-head card"[^>]* id="${compareModule.cardId(i)}"[^>]*>`))?.[0];
    assert.ok(open, html);
    assert.match(open, / tabindex="-1"/);
    assert.match(open, / role="group"/);
    // No name of its own: a screen reader reads on into the card (its kicker, then its heading). No new words.
    assert.doesNotMatch(open, /aria-label/);
  }
  // The heading itself is untouched.
  assert.ok(html.includes(`<h2>${reactEsc(A.name)}</h2>`) && html.includes('<h2>Side Two</h2>'));
  const src = readFileSync('src/Compare.tsx', 'utf8');
  // A pick on either side hands the build on and asks for that side's card once the page has drawn it.
  for (const i of [0, 1]) {
    const set: unknown[] = [];
    treeAfter(ComparePage, { items: [null, null], onSet: (k: number, item: unknown) => set.push([k, item]), saved: [], current: null, lastPlatform: 'ar15', onOpen: noop },
      [(tree) => tree.filter((e) => typeof e.props.onPick === 'function' && typeof e.props.label === 'string')[i].props.onPick(B)]);
    assert.deepEqual(set, [[i, B]]);
  }
  assert.ok(src.includes('onPick={(item) => { onSet(i, item); setFocusTo(cardId(i)); }}'));
  assert.ok(src.includes('useEffect(() => { if (focusTo === null) return; focusIfLost(document, focusTo); setFocusTo(null); }, [focusTo]);'));
  // No new focus ring: like the tabIndex -1 headings, the card has no :focus rule of its own, only the page's :focus-visible.
  assert.doesNotMatch(readFileSync('src/styles.css', 'utf8'), /\.cmp-head[^{]*:focus/);
});

/* ------------------------------------------------ Compare busy link check and phone column labels (PR 4, 2026-12-12) */

/** Side A's chooser on an empty Compare page, run as a component with its own props, plus what it picked. */
function linkChooser() {
  const page = treeAfter(ComparePage, { items: [null, null], onSet: noop, saved: [], current: null, lastPlatform: 'ar15', onOpen: noop });
  const el = page.filter((e) => typeof e.props.onPick === 'function' && typeof e.props.label === 'string')[0];
  const picked: unknown[] = [];
  const props = { ...el.props, onPick: (item: unknown) => picked.push(item), onNote: noop };
  return { component: el.type as (p: typeof props) => unknown, props, picked };
}
/** The steps that open Paste a Link, type `link` and press Compare. */
const pasteSteps = (link: string): ((tree: ReactElement[]) => void)[] => [
  (tree) => tree.find((e) => e.type === 'button' && e.props.children === 'Paste a Link')!.props.onClick(),
  (tree) => tree.find((e) => e.type === 'input' && e.props.type === 'url')!.props.onChange({ target: { value: link } }),
  (tree) => {
    // Typed, not yet pressed: nothing is busy.
    assert.equal(tree.find((e) => e.type === 'form')!.props['aria-busy'], undefined);
    assert.equal(tree.find((e) => e.type === 'button' && e.props.type === 'submit')!.props.disabled, false);
    tree.find((e) => e.type === 'form')!.props.onSubmit({ preventDefault: noop });
  },
];
const settle = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); };

test('Compare: while a pasted community link is checked, the Compare button is disabled and the form is busy, with no new words', async (t) => {
  const COMMUNITY_LINK = 'https://share.dropinbuilds.com/c/abc123def0';
  for (const [what, answer, picks] of [['found', { ok: true, status: 200, json: async () => ({ build: sentBuild('abc123def0') }) }, 1], ['not found', { ok: false, status: 404, json: async () => ({ error: 'Not found' }) }, 0]] as const) {
    let release!: (x: unknown) => void;
    const waiting = new Promise((r) => { release = r; });
    await withFakeFetch(t, () => waiting, async (seen) => {
      const { component, props, picked } = linkChooser();
      const tree = treeAfter(component, props, [
        ...pasteSteps(COMMUNITY_LINK),
        // Pressing Compare (or Enter) again while it is checked sends nothing more.
        (tree) => tree.find((e) => e.type === 'form')!.props.onSubmit({ preventDefault: noop }),
      ]);
      const form = tree.find((e) => e.type === 'form')!;
      const html = renderToStaticMarkup(form);
      assert.ok(html.startsWith('<form class="cmp-link" aria-busy="true">'), html);
      assert.ok(html.includes('<button class="btn primary" type="submit" disabled="">Compare</button>'), html);
      // No new words: the form's text is the hidden label and the button, as before, and no error line yet.
      assert.equal(strip(html).replace(/<[^>]+>/g, ''), 'Build linkCompare', what);
      assert.equal(seen.calls.length, 1, what);
      // The answer comes: the build is picked, or nothing is (the chooser shows the error it already had words for).
      release(answer);
      await settle();
      assert.equal(picked.length, picks, what);
    });
  }
  // A link that isn't one never goes busy: its error is said at once.
  await withFakeFetch(t, async () => { throw new Error('nothing is asked'); }, async (seen) => {
    const { component, props } = linkChooser();
    const tree = treeAfter(component, props, [...pasteSteps('not a link'), noop]);
    assert.equal(tree.find((e) => e.type === 'form')!.props['aria-busy'], undefined);
    assert.equal(tree.find((e) => e.type === 'button' && e.props.type === 'submit')!.props.disabled, false);
    assert.equal(seen.calls.length, 0);
  });
});

test('Compare: the busy mark goes on before a pasted link is checked and comes off after an answer and after an error', async () => {
  const { whileBusy } = compareModule as unknown as { whileBusy?: <T>(setBusy: (b: boolean) => void, work: () => Promise<T>) => Promise<T> };
  assert.equal(typeof whileBusy, 'function');
  // An answer.
  let marks: boolean[] = [];
  let release!: (x: string) => void;
  const done = whileBusy!((b) => marks.push(b), () => new Promise<string>((r) => { release = r; }));
  assert.deepEqual(marks, [true], 'busy while it waits');
  release('answer');
  assert.equal(await done, 'answer');
  assert.deepEqual(marks, [true, false], 'clear after an answer');
  // An error.
  marks = [];
  let fail!: (e: Error) => void;
  const failed = whileBusy!((b) => marks.push(b), () => new Promise<string>((_, no) => { fail = no; }));
  assert.deepEqual(marks, [true]);
  fail(new Error('no answer'));
  await assert.rejects(failed, /no answer/);
  assert.deepEqual(marks, [true, false], 'clear after an error');
  // The chooser wraps the community check in it, keeps the form and button marks on that one flag, and ignores a
  // second press while busy. The error lines are the ones it already had (the test above for linkedCommunityBuild).
  const src = readFileSync('src/Compare.tsx', 'utf8');
  assert.ok(src.includes('const found = await whileBusy(setBusy, async () => await linkedCommunityBuild(got.communityId, community));'));
  assert.ok(src.includes('<form className="cmp-link" aria-busy={busy || undefined} onSubmit={(e) => { e.preventDefault(); void pasteLink(); }}>'));
  assert.ok(src.includes('<button className="btn primary" type="submit" disabled={busy || !link.trim()}>Compare</button>'));
  assert.ok(src.includes('    if (busy) return;\n') || src.includes('    if (busy) return;\r\n'));
  assert.equal(src.match(/setBusy\(/g)?.length, 2, 'only whileBusy sets it (its definition, and nothing else by hand)');
});

test('Compare: on phone screens the Build A / Build B row shows at the top of both tables, one line each, cut short; desktop and print still hide it', () => {
  const css = readFileSync('src/styles.css', 'utf8').replace(/\r\n/g, '\n');
  const ROW = '.cmp-table .sr[role="row"]';
  // The app-wide .sr rule is unchanged, so every other hidden label stays hidden.
  const sr = css.match(/^\.sr \{ (.*) \}$/m)![1];
  assert.equal(sr, 'position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap;');
  // One block for it, screens below 720px only: print never matches it, so a printed page is as it was.
  const blocks = [...css.matchAll(/\n@media ([^{]*)\{\n((?:  .*\n)*?)\}\n/g)].filter((m) => m[2].includes('.sr[role="row"]'));
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0][1], 'screen and (max-width: 719px) ');
  const phone = blocks[0][2];
  // Nothing outside that block names the row, so on desktop (and in the print block) .sr keeps hiding it.
  assert.equal(css.split('.sr[role="row"]').length, phone.split('.sr[role="row"]').length);
  const rule = (sel: string) => phone.match(new RegExp(`^  ${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{ (.*) \\}$`, 'm'))?.[1];
  const decls = (body: string | undefined) => Object.fromEntries((body ?? '').split(';').map((d) => d.trim()).filter(Boolean).map((d) => [d.slice(0, d.indexOf(':')), d.slice(d.indexOf(':') + 1).trim()]));
  const row = decls(rule(ROW));
  // Every property .sr sets is undone for the row.
  for (const d of sr.split(';').map((x) => x.trim()).filter(Boolean)) {
    const prop = d.slice(0, d.indexOf(':'));
    assert.ok(prop in row, `the row sets ${prop}`);
    assert.notEqual(`${prop}: ${row[prop]}`, d, prop);
  }
  assert.equal(row.position, 'static');
  // Laid out like the rows under it on a phone: two build columns.
  assert.equal(row.display, 'grid');
  assert.equal(row['grid-template-columns'], 'minmax(0, 1fr) minmax(0, 1fr)');
  // Each build's label: one line, cut short with an ellipsis.
  const head = decls(rule(`${ROW} > [role="columnheader"]`));
  assert.equal(head['white-space'], 'nowrap');
  assert.equal(head.overflow, 'hidden');
  assert.equal(head['text-overflow'], 'ellipsis');
  assert.equal(head['min-width'], '0');
  // The empty corner stays in the row (a screen reader still counts three cells) and takes up no column of its own.
  const corner = decls(rule(`${ROW} > [role="cell"]`));
  assert.equal(corner['grid-column'], '1 / -1');
  assert.ok(!('display' in corner));
  // The phone layout's other rules are as they were.
  assert.ok(css.includes('\n@media (max-width: 719px) {\n  .cmp-grid { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }\n  .cmp-grid > .cmp-label { grid-column: 1 / -1; }\n'));
});

test('Compare: the phone column labels are the hidden header row itself, its words unchanged and never cut short in the page', () => {
  const sa = { ...baseSelection(ar15), ...CLEAN_SHORT_AR15['ar-bbl-ba115'] };
  const longName = 'My Very Long Lightweight Eleven and a Half Inch Rifle Build';
  const html = comparePair({ name: longName, selection: sa }, { name: 'Basic Rifle', selection: baseSelection(ar15) });
  const tables = compareTables(html);
  assert.equal(tables.length, 2);
  for (const t of tables) {
    // The row the phone rule shows is each table's first row, inside its .cmp-table section, with the whole names.
    assert.equal(t.rows[0].tag, '<div class="sr" role="row">');
    assert.deepEqual(t.rows[0].cells.map((c) => [c.role, c.attrs, c.text]), [
      ['cell', 'role="cell"', ''], ['columnheader', 'role="columnheader"', `Build A: ${longName}`], ['columnheader', 'role="columnheader"', 'Build B: Basic Rifle'],
    ]);
  }
  assert.equal(html.split('<section class="card cmp-table"').length - 1, 2);
  for (const chunk of html.split('<section class="card cmp-table"').slice(1)) assert.ok(chunk.slice(0, chunk.indexOf('</section>')).includes('<div class="sr" role="row">'));
  // The one .sr row on the page per table: nothing else picks up the phone rule.
  assert.equal(html.split('class="sr" role="row"').length - 1, 2);
  // Written once in the source, as before.
  const src = readFileSync('src/Compare.tsx', 'utf8');
  assert.ok(src.includes('      <div className="sr" role="row">'));
  assert.ok(src.includes('        <span role="columnheader">{`Build A: ${fa.item.name}`}</span>'));
  assert.ok(src.includes('        <span role="columnheader">{`Build B: ${fb.item.name}`}</span>'));
});

test('Compare: an answer for a pasted link is dropped when the visitor has changed the link or the tab meanwhile', async (t) => {
  const COMMUNITY_LINK = 'https://share.dropinbuilds.com/c/abc123def0';
  const found = { ok: true, status: 200, json: async () => ({ build: sentBuild('abc123def0') }) };
  const changes: [string, ((tree: ReactElement[]) => void)[]][] = [
    ['an edit to the link', [(tree) => tree.find((e) => e.type === 'input' && e.props.type === 'url')!.props.onChange({ target: { value: `${COMMUNITY_LINK}x` } })]],
    ['another tab', [(tree) => tree.find((e) => e.type === 'button' && e.props.children === 'Starter Builds')!.props.onClick()]],
    // Away and back again still counts: the answer is for a box the visitor left.
    ['another tab and back', [
      (tree) => tree.find((e) => e.type === 'button' && e.props.children === 'Starter Builds')!.props.onClick(),
      (tree) => tree.find((e) => e.type === 'button' && e.props.children === 'Paste a Link')!.props.onClick(),
    ]],
  ];
  for (const [what, change] of changes) {
    let release!: (x: unknown) => void;
    const waiting = new Promise((r) => { release = r; });
    await withFakeFetch(t, () => waiting, async (seen) => {
      const { component, props, picked } = linkChooser();
      treeAfter(component, props, [...pasteSteps(COMMUNITY_LINK), ...change]);
      assert.equal(seen.calls.length, 1, what);
      release(found);
      await settle();
      assert.equal(picked.length, 0, what);
    });
  }
  // Nothing changed: the same answer is picked (the first busy test shows it too).
  let release!: (x: unknown) => void;
  const waiting = new Promise((r) => { release = r; });
  await withFakeFetch(t, () => waiting, async () => {
    const { component, props, picked } = linkChooser();
    treeAfter(component, props, [...pasteSteps(COMMUNITY_LINK), noop]);
    release(found);
    await settle();
    assert.equal(picked.length, 1);
  });
  // A dropped answer says nothing and moves no focus: the check for it comes before the error line and the refocus,
  // and the busy mark is cleared by whileBusy before it (the test above).
  const src = readFileSync('src/Compare.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(src.includes([
    '      const asked = changed.current.n;',
    '      const found = await whileBusy(setBusy, async () => await linkedCommunityBuild(got.communityId, community));',
    '      // The visitor changed the link or the tab while it was checked: the answer is for a box they have left.',
    '      if (changed.current.n !== asked) return;',
    "      if ('error' in found) { setError(found.error); setRefocus(true); return; }",
  ].join('\n')));
  assert.ok(src.includes('  const changed = useRef({ link, src, n: 0 });\n  if (changed.current.link !== link || changed.current.src !== src) changed.current = { link, src, n: changed.current.n + 1 };\n'));
});

test('Compare: after a pasted link fails, the focus goes back to the Compare button, only if it was lost; a pick still goes to the card', () => {
  const { focusLinkButtonIfLost } = compareModule as unknown as { focusLinkButtonIfLost?: (doc: unknown, inputId: string) => void };
  assert.equal(typeof focusLinkButtonIfLost, 'function');
  // The button has no id of its own (its markup is pinned): it is found as the submit button of the box's own form.
  const focused: string[] = [];
  const button = { focus: () => focused.push('button') };
  const input = { form: { querySelector: (sel: string) => (sel === 'button[type="submit"]' ? button : null) } };
  const page = (active: 'body' | null | object, has = true) => {
    const body = { nodeType: 1 };
    return { body, activeElement: active === 'body' ? body : active, getElementById: (id: string) => (has && id === 'cmp-link-A' ? input : null) } as never;
  };
  focusLinkButtonIfLost!(page('body'), 'cmp-link-A');
  focusLinkButtonIfLost!(page(null), 'cmp-link-A');
  assert.deepEqual(focused, ['button', 'button'], 'the disabled button lost the focus to the page');
  focusLinkButtonIfLost!(page({ nodeType: 1 }), 'cmp-link-A');
  focusLinkButtonIfLost!(page('body', false), 'cmp-link-A');
  focusLinkButtonIfLost!(page('body'), 'cmp-link-B');
  assert.deepEqual(focused, ['button', 'button'], 'the visitor moved on, or the box is gone');
  // The page's box is that input, in the same form as its Compare button.
  const html = strip(renderToStaticMarkup(createElement(ComparePage, { items: [null, null], onSet: noop, saved: [], current: null, lastPlatform: 'ar15', onOpen: noop })));
  assert.ok(!html.includes('cmp-link-A'), 'the link box shows only on its tab');
  const { component, props } = linkChooser();
  const form = renderToStaticMarkup(treeAfter(component, props, [(tree) => tree.find((e) => e.type === 'button' && e.props.children === 'Paste a Link')!.props.onClick()]).find((e) => e.type === 'form')!);
  assert.match(form, /^<form class="cmp-link"><label class="sr" for="cmp-link-A">Build link<\/label><input id="cmp-link-A" [^>]*\/><button class="btn primary" type="submit" disabled="">Compare<\/button><\/form>$/);
  // Once the page has drawn the cleared form (the button enabled again), only the error path asks for it; a pick still
  // focuses the card (#198), and a parse error never disabled the button.
  const src = readFileSync('src/Compare.tsx', 'utf8');
  assert.ok(src.includes('  useEffect(() => { if (!refocus) return; focusLinkButtonIfLost(document, `cmp-link-${label}`); setRefocus(false); }, [refocus, label]);'));
  assert.equal(src.match(/setRefocus\(true\)/g)?.length, 1);
  assert.ok(src.includes('onPick={(item) => { onSet(i, item); setFocusTo(cardId(i)); }}'));
});

/**
 * The FAQ index's section headings and the ids they carry (2026-12-12). Each id is made from the heading's own words,
 * so it stays the same if the sections are reordered, and links to it keep working.
 */
const FAQ_SECTION_IDS: Record<string, string> = {
  'About Drop-In Builds': 'about-drop-in-builds',
  'Using the Builder': 'using-the-builder',
  'Prices and Alerts': 'prices-and-alerts',
  'Buying and the Law': 'buying-and-the-law',
  'Glock Fit Questions': 'glock-fit-questions',
  'Sig Sauer Fit Questions': 'sig-sauer-fit-questions',
  'AR Platform Fit Questions': 'ar-platform-fit-questions',
  'Smith & Wesson Fit Questions': 'smith-and-wesson-fit-questions',
  'Springfield Armory Fit Questions': 'springfield-armory-fit-questions',
};
const unEsc = (s: string) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
/** The FAQ index's sections in page order: each heading's id and words, as drawn. */
const faqSections = (html: string) => [...html.matchAll(/<section>\s*<h2(?: id="([^"]*)")?>(.*?)<\/h2>/g)].map((m) => ({ id: m[1], text: unEsc(m[2]) }));
const pageIds = (html: string) => [...html.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1]);

test('every FAQ section heading has its own id, made from its own words, and no id repeats on the page', () => {
  const html = indexPage();
  const sections = faqSections(html);
  assert.equal(sections.length, 9);
  assert.deepEqual(sections.map((s) => s.text).sort(), Object.keys(FAQ_SECTION_IDS).sort());
  for (const s of sections) {
    assert.equal(s.id, FAQ_SECTION_IDS[s.text], s.text);
    assert.equal(s.id, s.text.toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''), s.text);
  }
  const ids = pageIds(html);
  assert.equal(new Set(ids).size, ids.length, ids.join(', '));
});

test('the FAQ index has an "On This Page" list under its intro linking to all 9 section headings, in order, in their own words', () => {
  const html = indexPage();
  const nav = html.match(/<nav class="on-page" aria-labelledby="on-this-page"><h2 id="on-this-page">On This Page<\/h2><ul class="guide-list cols">(.*?)<\/ul><\/nav>/s);
  assert.ok(nav, 'the list');
  assert.equal(html.split('<nav class="on-page"').length, 2, 'one list');
  // Right under the intro, before the first section.
  const lede = html.indexOf('<p class="lede">');
  assert.ok(lede > 0 && lede < nav.index! && nav.index! < html.indexOf('<section>'), 'placement');
  assert.equal(html.slice(html.indexOf('</p>', lede) + 4, nav.index!).trim(), '', 'nothing between the intro and the list');
  const links = [...nav[1].matchAll(/<li><a href="#([^"]*)">(.*?)<\/a><\/li>/g)].map((m) => ({ id: m[1], text: unEsc(m[2]) }));
  assert.equal(nav[1].replace(/<li><a href="#[^"]*">.*?<\/a><\/li>/g, '').trim(), '', 'only links in the list');
  assert.deepEqual(links, faqSections(html));
  assert.equal(links.length, 9);
  // Every link lands on exactly one element.
  for (const l of links) assert.equal(pageIds(html).filter((x) => x === l.id).length, 1, l.id);
  // "On This Page" is the only new wording, and it is marked as approved.
  const src = readFileSync('src/guides/render.ts', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(src.includes("/** Owner-approved wording (2026-12-12). */\nconst ON_THIS_PAGE = 'On This Page';"), 'approved wording');
});

test('the two sideways-scrolling chart tables are keyboard-scrollable named regions, labelled by their own chart heading, with a focus ring', () => {
  let boxes = 0;
  for (const g of GUIDES) {
    const html = guidePage(g);
    for (const m of html.matchAll(/<div class="grid-wrap"([^>]*)><table class="grid">/g)) {
      boxes++;
      const label = m[1].match(/^ tabindex="0" role="region" aria-labelledby="([^"]+)"$/)?.[1];
      assert.ok(label, `${g.slug}: ${m[1]}`);
      assert.equal(pageIds(html).filter((x) => x === label).length, 1, `${g.slug}: ${label}`);
      // The label is the heading of the chart the table sits in.
      const chart = html.slice(html.lastIndexOf('<section class="chart">', m.index!), m.index!);
      const heading = chart.match(/^<section class="chart">\s*<h2 id="([^"]+)">([^<]+)<\/h2>/);
      assert.equal(heading?.[1], label, g.slug);
      const c = g.charts!.find((x) => !('slot' in x) && x.columns && titleCase(x.heading) === unEsc(heading![2]));
      assert.ok(c, `${g.slug}: ${heading?.[2]}`);
    }
  }
  assert.equal(boxes, 2);
  for (const slug of ['ar-15-handguard-length-chart', 'ar-9-handguard-length-chart']) {
    assert.equal(guidePage(GUIDES.find((g) => g.slug === slug)!).split('role="region"').length, 2, slug);
  }
  // The focus ring is the site's own: the app's :focus-visible outline.
  const css = [...indexPage().matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).find((x) => x.includes('.site-header{'))!;
  assert.ok(css.includes('.grid-wrap[tabindex]:focus-visible{outline:2px solid var(--cta);outline-offset:2px}'), 'focus ring');
  assert.ok(readFileSync('src/styles.css', 'utf8').includes(':focus-visible { outline: 2px solid var(--cta); outline-offset: 2px; }'), "the app's own ring");
});

test('the /privacy/ table box is left as it was: not focusable, not a region', () => {
  const html = privacyPage();
  const boxes = [...html.matchAll(/<div class="grid-wrap"[^>]*>/g)].map((m) => m[0]);
  assert.ok(boxes.length > 0);
  for (const b of boxes) assert.equal(b, '<div class="grid-wrap">');
  assert.doesNotMatch(html, /tabindex="0"|role="region"/);
});

test("the FAQ index's FAQPage structured data is unchanged, byte for byte", () => {
  const scripts = [...indexPage().matchAll(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g)].map((m) => m[0]).filter((s) => s.includes('"@type":"FAQPage"'));
  assert.equal(scripts.length, 1);
  assert.equal(scripts[0].length, 5956);
  assert.equal(createHash('sha256').update(scripts[0]).digest('hex'), 'a36dc0228db3ccf6ffc528724d36f96c4b3de6242fc5e7644b222c29c76a551e');
});

// ---- Alert panel words (copy/alert-panel-words; owner-approved wording, 2026-12-12) ----
import * as AlertWords from '../src/alerts';

const ALERTS_OFF_TEXT = 'Price alert emails are off.';
const ALERTS_CANCELED_TEXT = 'Price alert sign-up canceled.';
const ALERT_RULE_TEXT = 'moves by $20 and 10% or more';
const SIGNUP_RULE_TEXT = 'One email a day at most, only when a part moves by $20 and 10% or more.';
const alertsPanelText = (signup: AlertSignup | null, hasBuilds = true) =>
  strip(renderToStaticMarkup(createElement(AlertsPanel, { signup, hasBuilds, onSignUp: async () => {}, onRefresh: noop, onStop: async () => {} })));
const alertsStoppedText = () => (AlertWords as Record<string, unknown>).alertsStoppedText as ((s: AlertSignup | null) => string) | undefined;

test('Cancel on a sign-up that was never confirmed toasts "Price alert sign-up canceled.", in the owner-approved words', () => {
  const stopped = alertsStoppedText();
  assert.equal(typeof stopped, 'function', 'alertsStoppedText is exported from src/alerts.ts');
  // The panel showed "Check Your Inbox" with Cancel: the emails were never on, so the toast doesn't say they are off.
  assert.ok(alertsPanelText(signupX).includes('<h2 id="alerts-heading" tabindex="-1">Check Your Inbox</h2>'));
  assert.ok(alertsPanelText(signupX).includes('>Cancel</button>'));
  assert.equal(stopped!(signupX), ALERTS_CANCELED_TEXT);
  assert.equal((AlertWords as Record<string, unknown>).ALERTS_CANCELED, ALERTS_CANCELED_TEXT);
  assert.match(readFileSync('src/alerts.ts', 'utf8'), /\/\*\* Owner-approved wording \(2026-12-12\)\. \*\/\r?\nexport const ALERTS_CANCELED = 'Price alert sign-up canceled\.';/);
  // The app decides from the signup as it was before Cancel clears it, and shows nothing else.
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(app.includes('onStop={async () => { const stopped = alertsStoppedText(signup); if (signup) await stopAlerts(signup); setSignup(null); setToast(stopped); }} />'));
  assert.equal(app.match(/alertsStoppedText\(/g)?.length, 1);
  assert.ok(!app.includes(ALERTS_OFF_TEXT), 'the toast words live in src/alerts.ts only');
  assert.ok(!app.includes(ALERTS_CANCELED_TEXT), 'the toast words live in src/alerts.ts only');
});

test('Turn Off on confirmed price alerts still toasts "Price alert emails are off.", unchanged', () => {
  const stopped = alertsStoppedText();
  assert.equal(typeof stopped, 'function', 'alertsStoppedText is exported from src/alerts.ts');
  const confirmed = { ...signupX, confirmed: true };
  assert.ok(alertsPanelText(confirmed).includes('<h2 id="alerts-heading" tabindex="-1">Price Alert Emails Are On</h2>'));
  assert.ok(alertsPanelText(confirmed).includes('>Turn Off</button>'));
  assert.equal(stopped!(confirmed), ALERTS_OFF_TEXT);
  assert.equal((AlertWords as Record<string, unknown>).ALERTS_OFF, ALERTS_OFF_TEXT);
  // No signup at all (the panel has no button then) keeps today's words.
  assert.equal(stopped!(null), ALERTS_OFF_TEXT);
});

test('the sign-up panel says one email a day at most, only when a part moves by $20 and 10% or more (owner-approved, 2026-12-12)', () => {
  const tail = ` ${SIGNUP_RULE_TEXT} We only use your address for these alerts. See our <a href="/privacy/">Privacy Policy</a>.</p>`;
  assert.ok(alertsPanelText(null, true).includes(`<p>We&#x27;ll email you when parts in your saved builds get cheaper or more expensive.${tail}`), 'with saved builds');
  assert.ok(alertsPanelText(null, false).includes(`<p>Save a build, then get an email when its parts get cheaper or more expensive.${tail}`), 'without saved builds');
  for (const hasBuilds of [true, false]) assert.doesNotMatch(alertsPanelText(null, hasBuilds), /something changed/);
  assert.equal((SavedForms as Record<string, unknown>).ALERTS_SIGNUP_RULE, SIGNUP_RULE_TEXT);
  assert.match(readFileSync('src/SavedPage.tsx', 'utf8'), /\/\*\* Owner-approved wording \(2026-12-12\)\. \*\/\r?\nexport const ALERTS_SIGNUP_RULE = 'One email a day at most, only when a part moves by \$20 and 10% or more\.';/);
});

test('the confirmed panel says a part in your saved builds moves by $20 and 10% or more, at most once a day (owner-approved, 2026-12-12)', () => {
  const html = alertsPanelText({ ...signupX, confirmed: true });
  assert.ok(html.includes('<p>We&#x27;ll email <b>builder@example.com</b> when a part in your saved builds moves by $20 and 10% or more, at most once a day. Builds you save here are added automatically.</p>'), html);
  assert.doesNotMatch(html, /go up or down/);
  // The waiting panel is unchanged.
  assert.ok(alertsPanelText(signupX).includes('<p>We sent a link to <b>builder@example.com</b>. Press it to turn on price alerts.</p>'));
  const src = readFileSync('src/SavedPage.tsx', 'utf8').replace(/\r\n/g, '\n');
  assert.ok(src.includes("? /** Owner-approved wording (2026-12-12). */ <>We'll email <b>{signup.email}</b> when a part in your saved builds moves by $20 and 10% or more, at most once a day. Builds you save here are added automatically.</>"));
});

test("the site's \"$20 and 10%\" alert wording matches the Worker's email rule (FAQ, both panels, worker/src/alerts.js)", () => {
  // The Worker decides which moves get emailed. Its file is read as text, never imported or changed here, so if its rule
  // changes, the site's wording fails loudly until both are brought back together.
  const worker = readFileSync('worker/src/alerts.js', 'utf8');
  const one = (re: RegExp, what: string) => { const all = [...worker.matchAll(re)]; assert.equal(all.length, 1, what); return all[0][1]; };
  const dollars = Number(one(/^export const EMAIL_MIN_DOLLARS = (\S+);\r?$/gm, 'EMAIL_MIN_DOLLARS declared once'));
  const share = Number(one(/^export const EMAIL_MIN_SHARE = (\S+);\r?$/gm, 'EMAIL_MIN_SHARE declared once'));
  assert.equal(dollars, 20);
  assert.equal(share, 0.1);
  const rule = one(/^export const worthTelling = (.*);\r?$/gm, 'worthTelling declared once, on one line');
  assert.equal(rule, '(was, now) => Math.abs(was - now) >= Math.max(EMAIL_MIN_DOLLARS, was * EMAIL_MIN_SHARE)');
  // The words every page uses, built from the Worker's own figures.
  const words = `moves by $${dollars} and ${Math.round(share * 100)}% or more`;
  assert.equal(words, ALERT_RULE_TEXT);
  const faq = indexPage();
  assert.ok(faq.includes(`only when a part in a saved build ${words}.`), 'FAQ');
  assert.ok(alertsPanelText(null).includes(`only when a part ${words}.`), 'sign-up panel');
  assert.ok(alertsPanelText({ ...signupX, confirmed: true }).includes(`when a part in your saved builds ${words}, at most once a day.`), 'confirmed panel');
});
