import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PLATFORMS } from './data';
import { bestOffer, partIds, partsLabel, type Selection } from './engine';
import { type CompareItem } from './Compare';
import { FEATURED, TIER_LABEL, buildOf, selectionFromParts, type FeaturedBuild } from './store';
import { communityLive, featuredBuilds, listBuilds, myVotes, reportBuild, setVote, type CommunityBuild, type CommunitySort } from './community';
import type { Build, Part } from './types';
import { BuildCard, focusFree, nextFocus, shortDate, titleId, useFocusLater } from './ui';
import { useLinkLabel } from './sendLink';
import { OPEN_IN_BUILDER } from './nav';

function topParts(build: Build) {
  return Object.values(build).filter((p): p is Part => !!p)
    .sort((a, b) => (bestOffer(b)?.price ?? 0) - (bestOffer(a)?.price ?? 0)).slice(0, 3);
}

/** The id of the All Shared Builds heading, which takes the focus when a report leaves a list with no builds. */
export const SHARED_HEADING_ID = 'shared-heading';
/** The page's two lists of shared builds. A build can be in both, so each card's title id names its list. */
type SharedList = 'featured' | 'shared';
/** The id of a card's Report button, which takes the focus back when the report is cancelled or fails. */
const reportId = (list: SharedList, id: string) => `${titleId(list, id)}-report`;

/** Owner-approved wording (2026-12-12). The bought sort counts clicks on store links, so its label says buy clicks. */
const SORT_LABEL: [CommunitySort, string][] = [['top', 'Top Voted'], ['new', 'Newest'], ['bought', 'Most Buy Clicks']];
/** The platform filter's choices, each with its chip's label: everything, a family, or one platform. */
export const COMMUNITY_FILTERS: [string, string][] = [['all', 'All'], ['Rifle', 'Rifles'], ['Pistol', 'Pistols'], ...PLATFORMS.map((p) => [p.id, p.name] as [string, string])];

/** Where the visitor was on this page: the filter and sort chosen, the lists as loaded, and how far down the page was when a build was opened from it. */
export interface CommunityPlace { filter: string; sort: CommunitySort; builds: CommunityBuild[] | null; featured: CommunityBuild[]; scroll: number | null }

/**
 * Kept while the page stays open, so coming back to this page (Back from a build opened in the builder) shows the same
 * filter, sort and list at the same place. It lives in the page's memory only, like the picker's sort: a reload or a new
 * visit starts again (the Privacy Policy lists what the site keeps on the device; this adds nothing to it).
 */
const place: CommunityPlace = { filter: 'all', sort: 'top', builds: null, featured: [], scroll: null };
/** What the page next opens with (a copy). */
export const communityPlace = (): CommunityPlace => ({ ...place });
/**
 * Remembers a change to any of it. A filter or sort that isn't one of the page's own, or a place that isn't a distance
 * down a page, is ignored. The list remembered always belongs to the filter and sort remembered: a change to either
 * forgets the list (it reads as not loaded) unless the new one's list comes with it.
 */
export function rememberCommunity(change: Partial<CommunityPlace>) {
  const { filter, sort } = place;
  if (change.filter !== undefined && COMMUNITY_FILTERS.some(([k]) => k === change.filter)) place.filter = change.filter;
  if (change.sort !== undefined && SORT_LABEL.some(([k]) => k === change.sort)) place.sort = change.sort;
  if (place.filter !== filter || place.sort !== sort) place.builds = null;
  if (change.builds !== undefined) place.builds = change.builds;
  if (change.featured !== undefined) place.featured = change.featured;
  if (change.scroll === null || (typeof change.scroll === 'number' && Number.isFinite(change.scroll) && change.scroll >= 0)) place.scroll = change.scroll;
}
/** How far down the page was when it was left for a build, handed back once: only the next return goes there. */
export function takeCommunityScroll(): number | null {
  const y = place.scroll;
  place.scroll = null;
  return y;
}
/** Notes how far down the page is, as the visitor leaves it from a card for the builder or Compare. */
const noteScroll = () => rememberCommunity({ scroll: window.scrollY });
/** An effect that runs before the page is painted (a layout effect). Where there is no page to paint (the tests draw this page as text), React warns about one, so it is a plain effect there. */
const useBeforePaint = typeof document === 'undefined' ? useEffect : useLayoutEffect;

export function CommunityPage({ onOpen, onOpenStarter, onSave, onCopyLink, onCompare, onStart, onToast }: {
  onOpen: (b: CommunityBuild) => void; onOpenStarter: (fb: FeaturedBuild) => void; onCopyLink: (b: CommunityBuild) => void;
  onSave: (name: string, platform: string, sel: Selection) => void; onCompare: (item: CompareItem) => void; onStart: () => void; onToast: (t: string) => void;
}) {
  // The page opens on what it remembered (communityPlace): a fresh page on every platform, Top Voted, nothing loaded.
  const [filter, setFilter] = useState<string>(() => communityPlace().filter);
  const [sort, setSort] = useState<CommunitySort>(() => communityPlace().sort);
  const [builds, setBuilds] = useState<CommunityBuild[] | null>(() => communityPlace().builds);
  const [featured, setFeatured] = useState<CommunityBuild[]>(() => communityPlace().featured);
  const [error, setError] = useState<string | null>(null);
  const linkText = useLinkLabel();
  /** Bumped by Try Again to load the list again. */
  const [attempt, setAttempt] = useState(0);
  /** The filter and sort the list on the page was loaded for. While another choice's list is on its way, the list shown isn't that choice's. Empty after a failed load: the empty list left then is no choice's. */
  const listFor = useRef(`${filter} ${sort}`);
  const [votes, setVotes] = useState(myVotes);
  /** The card asking Report this build?: its list and the build's id. */
  const [confirmReport, setConfirmReport] = useState<string | null>(null);
  const focusLater = useFocusLater();
  const isPlatform = PLATFORMS.some((p) => p.id === filter);
  const matches = (pid: string) => {
    const p = PLATFORMS.find((x) => x.id === pid);
    return !!p && (filter === 'all' || p.family === filter || p.id === filter);
  };

  useEffect(() => {
    let live = true;
    setError(null);
    const family = PLATFORMS.filter((p) => p.family === filter).map((p) => p.id).join(',');
    listBuilds(isPlatform ? filter : family || null, sort)
      .then((list) => { if (live) { listFor.current = `${filter} ${sort}`; setBuilds(list.filter((b) => matches(b.platform))); } })
      .catch((e: Error) => { if (live) { listFor.current = ''; setBuilds([]); setError(e.message); } });
    return () => { live = false; };
  }, [filter, sort, attempt]);
  useEffect(() => { featuredBuilds().then(setFeatured).catch(() => setFeatured([])); }, []);
  // The lists are remembered as they load and change. Both are still asked for each time the page opens (above), so a
  // build shared since is there; the remembered ones show until the answer comes. A list that failed, or one loaded
  // for another filter or sort than the one now chosen, is remembered as not loaded.
  useEffect(() => { rememberCommunity({ builds: error || listFor.current !== `${filter} ${sort}` ? null : builds, featured }); }, [builds, featured, error, filter, sort]);
  // Back from a build opened here returns to where the page was, once, before the page is painted. The lists it had are already drawn, so the page is tall enough.
  useBeforePaint(() => { const y = takeCommunityScroll(); if (y !== null) window.scrollTo(0, y); }, []);

  const replace = (b: CommunityBuild | undefined) => {
    if (!b) return;
    setBuilds((list) => list?.map((x) => (x.id === b.id ? b : x)) ?? null);
    setFeatured((list) => list.map((x) => (x.id === b.id ? b : x)));
  };
  const toggleVote = async (b: CommunityBuild) => {
    const on = !votes.has(b.id);
    try { replace(await setVote(b.id, on)); setVotes(myVotes()); } catch (e) { onToast((e as Error).message); }
  };
  const report = async (b: CommunityBuild, list: SharedList) => {
    const tid = titleId(list, b.id);
    try {
      await reportBuild(b.id);
      // The reported card's place goes to the next card in its list, or the one before it, or the list heading; but
      // only if the focus hasn't moved on while the service answered.
      const next = nextFocus((list === 'featured' ? featured : builds ?? []).map((x) => x.id), b.id);
      const move = focusFree(document, tid);
      setBuilds((all) => all?.filter((x) => x.id !== b.id) ?? null);
      setFeatured((all) => all.filter((x) => x.id !== b.id));
      if (move) focusLater(next === null ? [SHARED_HEADING_ID] : [titleId(list, next), SHARED_HEADING_ID]);
      onToast('Thanks. Builds reported by several people are hidden.');
    } catch (e) {
      // The card stays: the focus goes back to its Report button.
      if (focusFree(document, tid)) focusLater([reportId(list, b.id), tid]);
      onToast((e as Error).message);
    }
    setConfirmReport(null);
  };

  const card = (b: CommunityBuild, list: SharedList, rank?: number) => {
    const sel = selectionFromParts(b.platform, b.parts);
    const { platform, build } = buildOf(b.platform, sel);
    const voted = votes.has(b.id);
    const tid = titleId(list, b.id);
    const asking = `${list} ${b.id}`;
    return (
      <BuildCard
        key={b.id}
        platformId={b.platform}
        selection={sel}
        titleId={tid}
        focusTitle
        badge={rank !== undefined ? <span className="tier-badge value">#{rank + 1} This Week</span> : undefined}
        title={b.name}
        meta={<>{platform.name} · {partsLabel(partIds(sel).length)} · Shared {shortDate(b.createdAt, true)}</>}
        body={<>
          {b.note && <p className="summary-text">{b.note}</p>}
          <ul className="highlights">{topParts(build).map((p) => <li key={p.id}><span className="brand-dim">{p.brand}</span> {p.name}</li>)}</ul>
          <p className="community-stats">
            <span>{b.votes} vote{b.votes === 1 ? '' : 's'}</span>
            <span>{b.clicks} buy click{b.clicks === 1 ? '' : 's'}</span>
          </p>
        </>}
        actions={confirmReport === asking ? (
          <>
            <span className="confirm">Report this build?</span>
            <button className="btn danger" aria-describedby={tid} onClick={() => void report(b, list)}>Report</button>
            <button className="btn ghost" aria-describedby={tid} autoFocus onClick={() => { setConfirmReport(null); focusLater([reportId(list, b.id), tid]); }}>Cancel</button>
          </>
        ) : (
          <>
            <button className={'btn vote' + (voted ? ' on' : '')} aria-pressed={voted} aria-describedby={tid} onClick={() => void toggleVote(b)}>
              ▲ {voted ? 'Voted' : 'Vote'}
            </button>
            <button className="btn primary" aria-describedby={tid} onClick={() => { noteScroll(); onOpen(b); }}>{OPEN_IN_BUILDER}</button>
            <button className="btn ghost" aria-describedby={tid} onClick={() => onSave(b.name, b.platform, sel)}>Save</button>
            <button className="btn ghost" aria-describedby={tid} onClick={() => onCopyLink(b)}>{linkText}</button>
            <button className="btn ghost" aria-describedby={tid} onClick={() => { noteScroll(); onCompare({ kind: 'Community', name: b.name, platform: b.platform, selection: sel, communityId: b.id }); }}>Compare</button>
            <button className="btn ghost" id={reportId(list, b.id)} aria-describedby={tid} onClick={() => setConfirmReport(asking)}>Report</button>
          </>
        )}
      />
    );
  };

  const starters = FEATURED.filter((fb) => matches(fb.platform.id));
  return (
    <div className="wrap page">
      <div className="page-head">
        <p className="kicker">Community</p>
        <h1>Builds from the Community</h1>
        <p className="lede">Real builds shared by other builders. Vote for the ones you'd run. The best each week, by votes and by how many people click through to buy the parts, get featured at the top.</p>
      </div>
      {!communityLive && (
        <p className="notice">Preview mode: the community service isn't connected yet, so builds you share here are kept in this browser only.</p>
      )}

      {featured.length > 0 && (
        <section className="community-section">
          <h2 className="section-title">Featured This Week</h2>
          <div className="card-grid">{featured.map((b, i) => card(b, 'featured', i))}</div>
        </section>
      )}

      <section className="community-section">
        <div className="section-head">
          <h2 className="section-title" id={SHARED_HEADING_ID} tabIndex={-1}>All Shared Builds</h2>
          <div className="segctl" role="group" aria-label="Sort by">
            {SORT_LABEL.map(([k, label]) => (
              <button key={k} aria-pressed={sort === k} className={sort === k ? 'on' : ''} onClick={() => { rememberCommunity({ sort: k }); setSort(k); }}>{label}</button>
            ))}
          </div>
        </div>
        <div className="filters" role="group" aria-label="Filter by platform">
          {COMMUNITY_FILTERS.map(([k, label]) => (
            <button key={k} className={'chip' + (filter === k ? ' on' : '')} aria-pressed={filter === k} onClick={() => { rememberCommunity({ filter: k }); setFilter(k); }}>{label}</button>
          ))}
        </div>
        {error ? (
          <div className="load-error">
            <p className="form-error" role="alert">{error}</p>
            <button className="btn" onClick={() => { setBuilds(null); setAttempt(attempt + 1); }}>Try Again</button>
          </div>
        ) : builds === null ? <p className="dim">Loading shared builds…</p> : builds.length === 0 ? (
          <div className="empty-state card">
            <h2>No Shared Builds Here Yet</h2>
            <p>Be the first. Put together a complete build, then press Share to Community.</p>
            <div className="build-card-actions"><button className="btn primary" onClick={onStart}>Start a Build</button></div>
          </div>
        ) : <div className="card-grid">{builds.map((b) => card(b, 'shared'))}</div>}
      </section>

      <section className="community-section">
        <h2 className="section-title">Starter Builds</h2>
        <p className="section-note">Our own Budget, Best Value and Premium lists for each platform. Complete, compatible and a good place to begin.</p>
        <div className="card-grid">
          {starters.map((fb) => {
            const { build } = buildOf(fb.platform.id, fb.selection);
            const tid = titleId('starter', fb.id);
            return (
              <BuildCard
                key={fb.id}
                className="starter"
                platformId={fb.platform.id}
                selection={fb.selection}
                titleId={tid}
                badge={<span className={'tier-badge ' + fb.tier}>{TIER_LABEL[fb.tier]}</span>}
                title={fb.name}
                meta={<>{fb.platform.family} · {partsLabel(partIds(fb.selection).length)}</>}
                body={<>
                  <p className="summary-text">{fb.summary}</p>
                  <ul className="highlights">{topParts(build).map((p) => <li key={p.id}><span className="brand-dim">{p.brand}</span> {p.name}</li>)}</ul>
                </>}
                actions={<>
                  <button className="btn primary" aria-describedby={tid} onClick={() => { noteScroll(); onOpenStarter(fb); }}>{OPEN_IN_BUILDER}</button>
                  <button className="btn" aria-describedby={tid} onClick={() => onSave(fb.name, fb.platform.id, fb.selection)}>Save</button>
                  <button className="btn ghost" aria-describedby={tid} onClick={() => { noteScroll(); onCompare({ kind: 'Starter Build', name: fb.name, platform: fb.platform.id, selection: fb.selection }); }}>Compare</button>
                </>}
              />
            );
          })}
        </div>
      </section>
    </div>
  );
}
