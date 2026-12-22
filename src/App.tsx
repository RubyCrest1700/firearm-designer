import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PLATFORMS, PRICES_READ_AT } from './data';
import { ownsAny, partIds, baseSelection, selectionTokens, withoutOwned, type Selection } from './engine';
import { ComparePage, compareOpen, comparedCommunity, loadCompare, sourceIds, storeCompare, type CompareItem } from './Compare';
import { droppedBuilds, linkNamesNoParts, linkedPart, loadSavedBuilds, priceChanges, newId, readSharedLink, savedPrices, selectionFromParts, shareUrl, unlistedNote, checkShareLinks, storeSavedBuilds, SAVED_KEY, type SavedBuild } from './store';
import { TAB_DRAFT_KEY, arrivalText, draftEntry, drawCount, keptDraft, keptOpen, linkedCommunity, linkedCommunityId, linkedSaved, openDraft, openedText, replaceDraft, slotPutBack, slotsPutBack, switchPlatform, undoAfter, unsavedEdits, type Draft, type KeptOpen } from './draft';
import { recordBuyClick, shareBuild, type CommunityBuild } from './community';
import { ALERTS_KEY, ALERTS_UNSENT_KEY, alertsAvailable, alertsBehindAfter, alertsStoppedText, checkAlertSignup, loadAlertSignup, loadAlertsUnsent, signUpForAlerts, stopAlerts, storeAlertSignup, syncAlertBuilds, type AlertSignup } from './alerts';
import type { Part } from './types';
import { BuilderPage, rowOpenId } from './BuilderPage';
import { CommunityPage, rememberCommunity } from './CommunityPage';
import { PARTS_COPIED, copyText } from './partsList';
import { linkSent } from './sendLink';
import { HomePage } from './HomePage';
import { MAIN_ID, SKIP_LINK_TEXT, focusHeading, leaveGuard, plainClick, skipToMain } from './nav';
import { AlertsPanel, SavedPage } from './SavedPage';
import { DRAWER_OPEN, ToastView, noteDue, priceStatus, toastAfterChange, toastHideMs, useFocusLater, useLinkToastFocus, type Toast } from './ui';

const STORE_KEY = TAB_DRAFT_KEY;
/** The home page's title, the same as the <title> in index.html. */
const HOME_TITLE = 'Drop-In Builds: Plan Your Firearm Build Part by Part';
type Route = 'home' | 'build' | 'community' | 'saved' | 'compare';

interface Persisted { platform: string; selections: Record<string, Selection> }

/**
 * The build in progress lives only for this browser tab (sessionStorage), so a reload keeps it but every new
 * visit starts blank. Builds are kept only when the user saves them to My builds.
 */
export function loadPersisted(): Persisted | null {
  try {
    localStorage.removeItem(STORE_KEY); // older versions kept the draft forever
    const raw = sessionStorage.getItem(STORE_KEY);
    // What was kept is checked as it's read (keptDraft): a damaged build is dropped, so it can't fail the page on every reload.
    return raw ? keptDraft(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

/**
 * The saved build and the community build that were open in the builder when the tab's draft was last stored, read
 * from the same entry. They're checked again as the page opens (openDraft): the saved build must still exist.
 */
export function loadKeptOpen(): KeptOpen {
  try {
    return keptOpen(JSON.parse(sessionStorage.getItem(STORE_KEY) ?? 'null'));
  } catch {
    return keptOpen(null);
  }
}

const routeFromHash = (): Route => {
  const h = location.hash.replace('#', '');
  if (h === 'community' || h === 'featured') return 'community';
  if (h === 'saved' || h === 'build' || h === 'compare') return h;
  return 'home';
};

const DROPS_SEEN_KEY = 'firearm-designer:drops-seen:v1';

/** A layout effect in the browser; the home page is also drawn ahead of time without one (scripts/prerender-home.tsx). */
const useBeforePaint = typeof document === 'undefined' ? useEffect : useLayoutEffect;

/**
 * What a `storage` event (a change made in another tab) means here: which of My Builds, the alert signup and the
 * failed-send record (the note about changes not reaching price alerts) to read again. A null key is all of storage cleared.
 */
export const storageChange = (key: string | null) => ({ saved: key === null || key === SAVED_KEY, signup: key === null || key === ALERTS_KEY, unsent: key === null || key === ALERTS_UNSENT_KEY });

/** Reads again what storageChange names, and hands each to the page. */
export function readAgainInto(to: { saved: (list: SavedBuild[]) => void; signup: (s: AlertSignup | null) => void; unsent: (token: string | null) => void }) {
  return (changed: ReturnType<typeof storageChange>) => {
    if (changed.saved) to.saved(loadSavedBuilds());
    if (changed.signup) to.signup(loadAlertSignup());
    if (changed.unsent) to.unsent(loadAlertsUnsent());
  };
}

/**
 * The signup to keep once a check or sync made with `token` has answered `next` (null: the service no longer has it).
 * The answer counts only while that signup is still the current one: if another tab has stopped alerts or signed up
 * again since, the current signup stays as it is.
 */
export const signupAfter = (current: AlertSignup | null, token: string, next: AlertSignup | null) => (current?.token === token ? next : current);

export default function App() {
  const persisted = useMemo(loadPersisted, []);
  const shared = useMemo(readSharedLink, []);
  /** What to say about parts the opened link named that the site no longer lists; '' when there's nothing to say. */
  const linkNote = unlistedNote(shared?.unlisted ?? 0);
  const [route, setRoute] = useState<Route>(() => (shared ? 'build' : routeFromHash()));
  const [saved, setSaved] = useState<SavedBuild[]>(loadSavedBuilds);
  /** The Community build a link names beside its build (a `/c/` link), read as the page opens, before the address is cleaned. */
  const linkedId = useMemo(linkedCommunityId, []);
  /**
   * The one saved build in My Builds a link is (the price alert email's Open This Build, or the build's own link), or
   * null: the link then opens that saved build, as My Builds' Open does (linkedSaved).
   */
  const linkSaved = useMemo(() => linkedSaved(shared, linkNamesNoParts(), !!linkedId, saved), []);
  /**
   * The builder as the page opens: what the tab kept, or the build a link names. A link that names no parts (a guide
   * or platform page's builder button) leaves a build in progress as it is.
   */
  const opening = useMemo(() => openDraft(persisted, loadKeptOpen(), shared, linkNamesNoParts(), saved, linkSaved), []);
  /** What the link says when it replaced nothing ('' for none; see arrivalText). Worked out before the address is cleaned too. */
  const arrival = useMemo(() => arrivalText(shared, linkNamesNoParts(), opening.undo, linkSaved?.name), []);
  const [platformId, setPlatformId] = useState(opening.draft.platform);
  const [selections, setSelections] = useState<Record<string, Selection>>(opening.draft.selections);
  /** A builder not opened before starts on its plain factory build. */
  const selOf = (pid: string) => selections[pid] ?? baseSelection(PLATFORMS.find((p) => p.id === pid) ?? PLATFORMS[0]);
  /** The saved build open in the builder, so Save can update it instead of adding a copy. Kept for the tab, so a reload still knows it. */
  const [openSavedId, setOpenSavedId] = useState<string | null>(opening.draft.openSavedId);
  /** The community build open in the builder, so retailer clicks count toward it. Cleared on any edit. Kept for the tab too. */
  const [communityOpen, setCommunityOpen] = useState<CommunityBuild | null>(opening.draft.community);
  /** The builder's state as one value, for replacing a whole build and undoing it (src/draft.ts). */
  const draft: Draft = { platform: platformId, selections, openSavedId, community: communityOpen };
  const latest = useRef(draft);
  latest.current = draft;
  /** Counts every change of the builder's state, so a slow answer can tell the visitor has moved on (drawCount). */
  const moves = useRef({ draft, n: 0 });
  moves.current = drawCount(moves.current, draft);
  /** The note about parts a link named that we no longer list, while it waits behind that link's Undo toast (below). */
  const noteOwed = useRef(false);
  // Replacing the whole build, or putting one back, takes a link's build off the screen, so its note is no longer owed.
  const setDraft = (d: Draft) => { setPlatformId(d.platform); setSelections(d.selections); setOpenSavedId(d.openSavedId); setCommunityOpen(d.community); noteOwed.current = false; };
  /** A platform picked on the home page, in the builder's menu or in the owned finder. The one already on screen keeps its open saved or community build. */
  const showPlatform = (id: string) => { const d = switchPlatform(draft, id); if (d === draft) return; setPlatformId(d.platform); setOpenSavedId(d.openSavedId); setCommunityOpen(d.community); };
  /** The Undo on offer: its toast, the draft its replace left, and what puts the earlier build back (see undoAfter). */
  const offered = useRef<{ toast: Toast; after: Draft; undo: (now: Draft) => Draft } | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  /**
   * The part a home page price drop, or an Open in Builder link on a guide or platform page (linkedPart), opens in the
   * builder: its slot's picker starts open on it, listed first. Used once. It never changes the build.
   */
  const [startPart, setStartPart] = useState<Part | null>(() => (shared ? linkedPart(shared.platform) : null));
  useEffect(() => { if (route === 'build') setStartPart(null); }, [route]);
  /** The two builds on the Compare page, kept for this tab like the build in progress. */
  const [compare, setCompare] = useState<(CompareItem | null)[]>(loadCompare);
  useEffect(() => { storeCompare(compare); }, [compare]);
  /** Builders opened in this tab. Compare offers the build in progress only from one of these. */
  const [opened, setOpened] = useState(() => new Set(Object.keys(selections)));
  useEffect(() => { if (route === 'build' && !opened.has(platformId)) setOpened(new Set(opened).add(platformId)); }, [route, platformId, opened]);

  useEffect(() => { void checkShareLinks(); }, []);
  useEffect(() => {
    const onHash = () => { setRoute(routeFromHash()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [shared]);
  // The link's address goes as the page opens. Before paint, so it comes before a picker the link opened makes its own
  // Back entry (the picker's effects run before this component's): Back from that picker then stays on the builder.
  useBeforePaint(() => { if (shared) history.replaceState(null, '', location.pathname + (location.hash || '#build')); }, [shared]);
  // A Community link opens as that Community build once the service confirms it's the build the link opened (its name,
  // buy clicks counted, its short link); until then, and otherwise, it's a plain link. An answer that comes after any
  // change to the builder is for a build the visitor has left. An Undo on offer still goes back past it, as from any link.
  useEffect(() => {
    if (!linkedId || !shared) return;
    const asked = moves.current.n;
    void linkedCommunity(linkedId, shared).then((b) => {
      if (!b || moves.current.n !== asked) return;
      setCommunityOpen(b);
      if (offered.current?.after === opening.draft) offered.current = { ...offered.current, after: { ...opening.draft, community: b } };
    });
  }, []);
  useEffect(() => {
    try { sessionStorage.setItem(STORE_KEY, JSON.stringify(draftEntry(draft))); } catch { /* not persisted */ }
  }, [platformId, selections, openSavedId, communityOpen]);
  /** The list as another tab stored it, while it's still the list shown: it's already stored and that tab keeps the emailed list, so this tab does neither. */
  const fromOtherTab = useRef<SavedBuild[] | null>(null);
  useEffect(() => { if (saved !== fromOtherTab.current) storeSavedBuilds(saved); }, [saved]);
  const dropped = useMemo(() => droppedBuilds(saved), [saved]);
  const [alertsOn, setAlertsOn] = useState(false);
  const [signup, setSignup] = useState<AlertSignup | null>(loadAlertSignup);
  useEffect(() => { storeAlertSignup(signup); }, [signup]);
  useEffect(() => {
    void alertsAvailable().then(setAlertsOn);
    const s = loadAlertSignup();
    if (s) void checkAlertSignup(s).then((next) => setSignup((cur) => signupAfter(cur, s.token, next)));
  }, []);
  // My Builds and the alert signup follow a change made in another tab, so this tab never stores an older list over it.
  useEffect(() => {
    const readAgain = readAgainInto({
      saved: (list) => { fromOtherTab.current = list; setSaved(list); },
      signup: setSignup,
      // Another tab's send: its success clears the note about changes not reaching price alerts, its failure shows it.
      unsent: setBehindFor,
    });
    const onStorage = (e: StorageEvent) => readAgain(storageChange(e.key));
    // A page brought back by Back or Forward as it was left heard of no change made while it was away: it reads both again.
    const onPageShow = (e: PageTransitionEvent) => { if (e.persisted) readAgain(storageChange(null)); };
    window.addEventListener('storage', onStorage);
    window.addEventListener('pageshow', onPageShow);
    return () => { window.removeEventListener('storage', onStorage); window.removeEventListener('pageshow', onPageShow); };
  }, []);
  // Keep the emailed list in step with My builds; a signup that was unsubscribed by email is forgotten.
  const firstSync = useRef(true);
  /** A change made in this tab that hasn't been sent yet. It's still sent if another tab's list arrives before it goes. */
  const unsent = useRef(false);
  /** The signup (by its token) whose emailed list is behind My Builds because a send failed. Kept in this browser, so the next visit tries again. */
  const [behindFor, setBehindFor] = useState(loadAlertsUnsent);
  /** Counts the sends, so an older send that answers late can't speak for a newer one. */
  const sends = useRef(0);
  /** The signup as it is now, for a send's answer to check that its own signup is still the current one. */
  const signupNow = useRef(signup);
  signupNow.current = signup;
  useEffect(() => {
    // The first draw sends nothing, unless a send failed on an earlier visit: that one is tried again now.
    if (firstSync.current) { firstSync.current = false; if (!signup || behindFor !== signup.token) return; }
    if (saved !== fromOtherTab.current) unsent.current = true;
    if (!signup) { unsent.current = false; return; }
    if (!unsent.current) return;
    const t = setTimeout(() => {
      unsent.current = false;
      const send = ++sends.current;
      void syncAlertBuilds(signup, saved).then((result) => {
        if (result === 'gone') setSignup((cur) => signupAfter(cur, signup.token, null));
        // Only the latest send says whether the emailed list is behind.
        if (send !== sends.current) return;
        if (result === 'failed') unsent.current = true;
        // A signup turned off or replaced while the send was out has nothing recorded for it.
        const behind = alertsBehindAfter(signup.token, result, signupNow.current);
        if (behind !== undefined) setBehindFor(behind);
      });
    }, 1000);
    return () => clearTimeout(t);
  }, [saved]);
  // A link that replaced nothing says which build it opened. Before the other opening toasts, so a price drop or the
  // note about parts the link named that we no longer list shows instead.
  useEffect(() => { if (arrival) setToast(arrival); }, []);
  // Tell a returning visitor once when a saved build gets cheaper; a new drop tells them again.
  useEffect(() => {
    // The note about the link just opened, or that link's Undo toast, shows instead; the drop isn't marked as told, so the next visit tells it.
    if (linkNote || opening.undo) return;
    const seen = dropped.map((s) => `${s.id}:${priceChanges(s).drop.toFixed(2)}`).sort().join(',');
    try {
      if (!seen || localStorage.getItem(DROPS_SEEN_KEY) === seen) return;
      localStorage.setItem(DROPS_SEEN_KEY, seen);
    } catch { return; }
    setToast(dropped.length === 1 ? `Price drop: "${dropped[0].name}" costs less than when you saved it. See My Builds.` : `Price drop: ${dropped.length} of your saved builds cost less than when you saved them. See My Builds.`);
  }, []);
  useEffect(() => { if (linkNote) setToast(linkNote); }, []);
  useEffect(() => {
    // A link the browser would not copy stays until it's closed, another toast takes its place, or one of the changes below.
    const ms = toast ? toastHideMs(toast) : null;
    if (ms === null) return;
    const t = setTimeout(() => setToast(null), ms);
    return () => clearTimeout(t);
  }, [toast]);
  // The link note that waited behind the link's Undo toast shows once no toast is up: the Undo toast timed out, was closed,
  // or went with an edit. It reads the toast the draw before showed (drawnToast, below), so it comes before that is updated.
  useEffect(() => { if (noteDue(noteOwed.current, drawnToast.current, toast)) { noteOwed.current = false; setToast(linkNote); } }, [toast]);
  // A link toast goes when a drawer opens: the page behind a drawer can't be used, and the toast is part of that page.
  useEffect(() => {
    const onDrawer = () => setToast(toastAfterChange);
    document.addEventListener(DRAWER_OPEN, onDrawer);
    return () => document.removeEventListener(DRAWER_OPEN, onDrawer);
  }, []);
  // It also goes when the page, the platform or a build changes, since its link may no longer be the build on screen.
  // Only a toast the draw before already showed: one that arrives in the same draw as the change stays.
  const drawnToast = useRef<Toast | null>(null);
  useEffect(() => { if (drawnToast.current === toast) setToast(toastAfterChange); }, [route, platformId, selections]);
  useEffect(() => { drawnToast.current = toast; });
  useLinkToastFocus(toast);
  // A link that replaced a build in progress says so and offers Undo. This runs after the effects above, so it's the toast that shows.
  // The note about parts the link named that we no longer list waits behind it (noteOwed).
  useEffect(() => { if (opening.undo) { offerUndo(opening.said, opening.draft, opening.undo); noteOwed.current = !!linkNote; } }, []);

  // Each page gets its own history entry, so Back returns to the page before (the hashchange listener follows it).
  const go = (r: Route) => {
    const url = r === 'home' ? location.pathname : `#${r}`;
    try { if (r === route) history.replaceState(null, '', url); else history.pushState(null, '', url); } catch { /* sandboxed */ }
    // A link to the Community page starts it at the top. Only Back (the hashchange listener above) returns to the place it was left at.
    if (r === 'community') rememberCommunity({ scroll: null });
    setRoute(r);
    window.scrollTo(0, 0);
  };
  /** An Undo toast: Undo puts the replaced build back into the builder as it is at that moment, and the toast goes. */
  const undoToast = (text: string, undo: (now: Draft) => Draft): Toast => ({ text, undo: () => { setDraft(undo(latest.current)); setToast(null); } });
  /** Shows an Undo toast and keeps what it offers, for a replace that follows while it's still up. `after` is the draft the replace left. */
  const offerUndo = (said: string, after: Draft, undo: (now: Draft) => Draft) => {
    const shown = undoToast(said, undo);
    offered.current = { toast: shown, after, undo };
    setToast(shown);
  };
  /**
   * Replaces the whole build on a platform and shows that platform: a starter chip, Clear Build, a model chip, or
   * Open in Builder. When that loses a build in progress, a toast says what happened (`said`) and offers Undo.
   * A replace made while an earlier Undo toast is still up, with nothing edited since, keeps that earlier build as
   * what Undo puts back.
   */
  const replaceBuild = (pid: string, sel: Selection, said: string, savedId: string | null = null, community: CommunityBuild | null = null, shown?: Selection) => {
    const { next, undo } = replaceDraft(draft, pid, sel, savedId, community, shown);
    const back = undoAfter(toast === offered.current?.toast ? offered.current : null, draft, undo);
    setDraft(next);
    if (back) offerUndo(said, next, back);
    return next;
  };
  /**
   * Compare's Open in Builder. A side that is still the saved build it was put there from opens as that saved build,
   * so Save updates it (compareOpen). A Community side opens as a plain build, then as that Community build once the
   * service confirms it, unless the builder has changed since: the same count as a Community link, taken at the draw
   * this open leaves. An Undo on offer still goes back past it.
   */
  const openCompared = (item: CompareItem) => {
    const o = compareOpen(item, saved);
    const next = replaceBuild(o.platform, o.selection, openedText(o.name), o.savedId);
    go('build');
    moves.current = drawCount(moves.current, next);
    const asked = moves.current.n;
    void comparedCommunity(o.communityId, o, () => moves.current.n === asked).then((b) => {
      if (!b) return;
      setCommunityOpen(b);
      if (offered.current?.after === next) offered.current = { ...offered.current, after: { ...next, community: b } };
    });
  };
  const focusLater = useFocusLater();
  /**
   * The Undo toast after a part was removed from a slot, or the slot marked as the builder's own. Undo puts back that
   * slot on that platform as it was in `before` (its part, rail position and owned mark), nothing else, and focus goes
   * to the slot's row in the parts list. It goes like every Undo toast (toastAfterChange), and isn't a replace's offer.
   */
  const slotUndo = (said: string, pid: string, slot: string, before: Selection): Toast => ({ text: said, undo: () => { setSelections((s) => ({ ...s, [pid]: slotPutBack(s[pid] ?? {}, before, slot) })); setToast(null); focusLater([rowOpenId(slot)]); } });
  /**
   * The Undo toast after the picker's Make These Changes: the same as slotUndo, for every slot it changed at once. Focus
   * goes to the row of the option that was picked (the first slot), also when the toast goes with the focus in it.
   */
  const fitUndo = (said: string, pid: string, slots: string[], before: Selection): Toast => ({ text: said, back: rowOpenId(slots[0]), undo: () => { setSelections((s) => ({ ...s, [pid]: slotsPutBack(s[pid] ?? {}, before, slots) })); setToast(null); focusLater([rowOpenId(slots[0])]); } });
  const saveCopy = (name: string, pid: string, sel: Selection) => {
    setSaved((list) => [{ id: newId(), name, platform: pid, selection: { ...sel }, ...savedPrices(pid, sel) }, ...list]);
    setToast(`Saved "${name}" to My Builds`);
  };
  const share = async (name: string, note: string) => {
    const sel = selOf(platformId);
    const b = await shareBuild(platformId, name, note, selectionTokens(withoutOwned(sel)));
    setCommunityOpen(b);
    setToast(`Shared "${b.name}". It's on the Community page now.`);
  };
  const saveBuild = (name: string, asNew: boolean) => {
    const sel = selOf(platformId);
    if (!asNew && openSavedId && saved.some((s) => s.id === openSavedId)) {
      setSaved((list) => list.map((s) => (s.id === openSavedId ? { ...s, name, selection: { ...sel }, ...savedPrices(platformId, sel, s.prices) } : s)));
    } else {
      const id = newId();
      setSaved((list) => [{ id, name, platform: platformId, selection: { ...sel }, ...savedPrices(platformId, sel) }, ...list]);
      setOpenSavedId(id);
    }
    setToast(`Saved "${name}" to My Builds`);
  };
  /** Puts a build on the Compare page: the first empty side, or in place of the second build. */
  const addToCompare = (item: CompareItem) => {
    setCompare(([a, b]) => (!a ? [item, b] : !b ? [a, item] : [a, item]));
    go('compare');
  };
  const copyLink = async (pid: string, sel: Selection, communityId?: string) => {
    const url = shareUrl(pid, sel, communityId);
    if (await linkSent(url)) return;
    try {
      await navigator.clipboard.writeText(url);
      setToast('Link copied. Anyone who opens it sees this exact build.');
    } catch {
      setToast({ link: url });
    }
  };

  const openSaved = saved.find((s) => s.id === openSavedId && s.platform === platformId) ?? null;
  /** Edits to the build open from My Builds that aren't saved yet. Only then does closing or reloading the tab ask first (leaveGuard), on every page. */
  const unsaved = unsavedEdits(openSaved, selOf(platformId));
  useEffect(() => leaveGuard(unsaved), [unsaved]);

  // Each page names itself in the browser tab, history and bookmarks.
  useEffect(() => {
    const name = PLATFORMS.find((p) => p.id === platformId)?.name ?? '';
    const page = { home: '', build: `Build Your ${name}`, saved: 'My Builds', community: 'Community Builds', compare: 'Compare Builds' }[route];
    document.title = page ? `${page} | Drop-In Builds` : HOME_TITLE;
  }, [route, platformId]);
  // After a move to another page, focus goes to that page's heading (not on the first draw, which leaves focus alone).
  const drawnRoute = useRef(route);
  useEffect(() => { if (drawnRoute.current !== route) { drawnRoute.current = route; focusHeading(); } }, [route]);

  // The header's price line, worked out against the visitor's clock each time the page draws.
  const prices = priceStatus(PRICES_READ_AT);

  return (
    <div className="site">
      <a className="skip-link" href={`#${MAIN_ID}`} onClick={(e) => skipToMain(e)}>{SKIP_LINK_TEXT}</a>
      <header className="site-header">
        <div className="wrap header-row">
          <a className="brand" href="./" onClick={(e) => { if (plainClick(e)) { e.preventDefault(); go('home'); } }}>
            <Mark />
            <span className="brand-name">Drop-In <b>Builds</b></span>
          </a>
          <nav className="site-nav" aria-label="Main">
            <NavLink active={route === 'home'} href="./" onClick={() => go('home')}>Home</NavLink>
            <NavLink active={route === 'build'} href="#build" onClick={() => go('build')}>Build</NavLink>
            <NavLink active={route === 'saved'} href="#saved" onClick={() => go('saved')}>
              My Builds{saved.length > 0 && <span className="count">{saved.length}</span>}
              {dropped.length > 0 && <span className="count drop" title={`Prices dropped on ${dropped.length} saved build${dropped.length > 1 ? 's' : ''}`}>↓</span>}
            </NavLink>
            <NavLink active={route === 'community'} href="#community" onClick={() => go('community')}>Community</NavLink>
            <a className="nav-link" href="./faq/">FAQ</a>
          </nav>
          <p className="price-status">
            <span className={'pulse' + (prices?.live ? ' live' : '')} aria-hidden="true" />
            {prices ? <>{`${prices.lead} `}{prices.date}</> : <>Estimated prices</>}
          </p>
        </div>
      </header>

      <main id={MAIN_ID} className="site-main">
        {route === 'home' && (
          <HomePage
            onPick={(id, part) => { showPlatform(id); setStartPart(part ?? null); go('build'); }}
            onStart={() => go('build')}
            onBrowse={() => go('community')}
            saved={saved}
            onOpen={(s) => { replaceBuild(s.platform, s.selection, openedText(s.name), s.id); go('build'); }}
            onSaved={() => go('saved')}
          />
        )}
        {route === 'build' && (
          <BuilderPage
            platformId={platformId}
            startPart={startPart}
            setPlatformId={showPlatform}
            selection={selOf(platformId)}
            setSelection={(sel) => { setSelections((s) => ({ ...s, [platformId]: sel })); setCommunityOpen(null); }}
            startOver={(sel, said) => replaceBuild(platformId, sel, said, null, null, selOf(platformId))}
            openSaved={openSaved}
            savedNames={saved.map((s) => s.name)}
            communityOpen={communityOpen?.platform === platformId ? communityOpen : null}
            onSave={saveBuild}
            onShare={share}
            onCopyLink={() => copyLink(platformId, selOf(platformId), communityOpen?.platform === platformId ? communityOpen.id : undefined)}
            onBuyClick={() => { if (communityOpen) void recordBuyClick(communityOpen.id); }}
            onCopyParts={async (text) => { const ok = await copyText(text); if (ok) setToast(PARTS_COPIED); return ok; }}
            shareLink={() => shareUrl(platformId, selOf(platformId), communityOpen?.platform === platformId ? communityOpen.id : undefined)}
            onSlotUndo={(said, slot, before) => setToast(slotUndo(said, platformId, slot, before))}
            onFitUndo={(said, slots, before) => setToast(fitUndo(said, platformId, slots, before))}
            onBrowseFeatured={() => go('community')}
            onCompare={() => addToCompare({ kind: 'Current Build', name: openSaved?.name ?? communityOpen?.name ?? `Your ${PLATFORMS.find((p) => p.id === platformId)?.name} build`, platform: platformId, selection: { ...selOf(platformId) }, ...sourceIds(openSaved?.id, communityOpen?.platform === platformId ? communityOpen.id : null) })}
          />
        )}
        {route === 'community' && (
          <CommunityPage
            onOpen={(b) => { replaceBuild(b.platform, selectionFromParts(b.platform, b.parts), openedText(b.name), null, b); go('build'); }}
            onOpenStarter={(fb) => { replaceBuild(fb.platform.id, fb.selection, openedText(fb.name)); go('build'); }}
            onSave={(name, pid, sel) => saveCopy(name, pid, sel)}
            onCopyLink={(b) => copyLink(b.platform, selectionFromParts(b.platform, b.parts), b.id)}
            onCompare={(item) => addToCompare(item)}
            onStart={() => go('build')}
            onToast={setToast}
          />
        )}
        {route === 'saved' && (
          <SavedPage
            saved={saved}
            alerts={alertsOn ? (
              <AlertsPanel signup={signup} hasBuilds={saved.length > 0} behind={!!signup && behindFor === signup.token}
                onSignUp={async (email) => { const s = await signUpForAlerts(email, saved); setSignup(s); }}
                onRefresh={() => { if (signup) void checkAlertSignup(signup).then((next) => setSignup((cur) => signupAfter(cur, signup.token, next))); }}
                onStop={async () => { const stopped = alertsStoppedText(signup); if (signup) await stopAlerts(signup); setSignup(null); setToast(stopped); }} />
            ) : null}
            onOpen={(s) => { replaceBuild(s.platform, s.selection, openedText(s.name), s.id); go('build'); }}
            onRename={(id, name) => setSaved((list) => list.map((s) => (s.id === id ? { ...s, name } : s)))}
            onDuplicate={(s) => setSaved((list) => [{ ...s, id: newId(), name: `${s.name} (copy)` }, ...list])}
            onDelete={(id) => { setSaved((list) => list.filter((s) => s.id !== id)); if (id === openSavedId) setOpenSavedId(null); }}
            onCopyLink={(s) => copyLink(s.platform, s.selection)}
            onCompare={(s) => addToCompare({ kind: 'My Builds', name: s.name, platform: s.platform, selection: s.selection, ...sourceIds(s.id) })}
            onCompareAll={() => go('compare')}
            onStart={() => go('build')}
            onBrowse={() => go('community')}
          />
        )}
        {route === 'compare' && (
          <ComparePage
            items={compare}
            onSet={(i, item) => setCompare((list) => list.map((x, k) => (k === i ? item : x)))}
            saved={saved}
            current={opened.has(platformId) && (partIds(selOf(platformId)).length || ownsAny(selOf(platformId))) ? { platform: platformId, selection: selOf(platformId), name: openSaved?.name, savedId: openSaved?.id, communityId: communityOpen?.platform === platformId ? communityOpen.id : undefined } : null}
            lastPlatform={platformId}
            onOpen={openCompared}
            onNote={setToast}
          />
        )}
      </main>

      <footer className="site-footer">
        <div className="wrap footer-row">
          <div>
            <p className="brand-name small">Drop-In <b>Builds</b></p>
            <p>Plan a build part by part, check that everything fits, and see where each part costs least. We don't sell anything.</p>
            <p><a className="foot-link" href={`/feedback/?from=${encodeURIComponent(location.pathname + location.hash)}`}>Send Feedback</a> · <a className="foot-link" href="/privacy/">Privacy Policy</a> · <a className="foot-link" href="/terms/">Terms of Use</a></p>
          </div>
          <div>
            <p className="foot-title">Good to Know</p>
            <p>Prices marked Estimate are rough figures, not current store prices. List Price and dated Factory Part prices were checked by hand on that date; undated Factory Part prices are also estimates. A From price is a holster before its light option. Always confirm the price at the retailer.</p>
            <p>Parts marked FFL are serialized and treated as the firearm under federal law, so they ship to a licensed dealer. Laws vary by state.</p>
          </div>
        </div>
      </footer>

      {toast && <ToastView toast={toast} onClose={() => setToast(null)} />}
    </div>
  );
}

/** A header link to one of the app's pages: a real link, so it opens in a new tab like any other. A plain click changes the page in place. */
function NavLink({ active, href, onClick, children }: { active: boolean; href: string; onClick: () => void; children: ReactNode }) {
  return <a className={'nav-link' + (active ? ' active' : '')} href={href} aria-current={active ? 'page' : undefined} onClick={(e) => { if (plainClick(e)) { e.preventDefault(); onClick(); } }}>{children}</a>;
}

function Mark() {
  /* Drop-In Builds header mark (P1): DI monogram inside a hex patch outline. The tab icon (public/favicon.svg) is the solid patch (P2). */
  return (
    <svg className="mark" viewBox="0 0 48 48" aria-hidden="true">
      <path d="M24 3l18.19 10.5v21L24 45 5.81 34.5v-21z" className="hex" />
      <g transform="translate(11.7 10.8) scale(.55)">
        <path d="M4 9h10a15 15 0 0 1 0 30H4z" className="d" />
        <rect x="36" y="9" width="7" height="30" rx="1.5" className="fill" />
      </g>
    </svg>
  );
}
