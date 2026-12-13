import { useEffect, useState, type ReactNode } from 'react';
import { PLATFORMS } from './data';
import { money, ownedOf, ownsAny, partIds, partsLabel } from './engine';
import { buildOf, estimatedOf, priceChanges, totalParts, unpricedOf, type SavedBuild } from './store';
import { totalSeries } from './data/history';
import { PriceChart } from './PriceChart';
import { ALERTS_BEHIND, type AlertSignup } from './alerts';
import { BuildCard, nextFocus, savedNowText, shortDate, titleId, useFocusLater } from './ui';
import { useLinkLabel } from './sendLink';

/** The id of the alerts panel's heading, which takes the focus when a sign-up or Turn Off swaps the panel. */
export const ALERTS_HEADING_ID = 'alerts-heading';
/** The id of the sign-up form's error line, which the email input points at while it shows. */
export const ALERTS_ERROR_ID = 'alert-email-error';
/** Owner-approved wording (2026-12-12). */
export const ALERTS_SIGNUP_RULE = 'One email a day at most, only when a part moves by $20 and 10% or more.';

type FocusPage = Pick<Document, 'activeElement' | 'body' | 'getElementById'>;

/**
 * Whether code may still move the focus to the alerts panel's heading, after an answer that took a while: the focus
 * is on nothing (the page's body), or still inside the alerts panel. Anywhere else, the visitor has moved on.
 */
function alertsFocusFree(doc: FocusPage) {
  const at = doc.activeElement;
  if (!at || at === doc.body) return true;
  const panel = doc.getElementById(ALERTS_HEADING_ID)?.closest('section');
  return !!panel && panel.contains(at);
}

/**
 * Runs a sign-up or Turn Off. When it works, the heading of the panel that replaces the form (and the button that had
 * the focus) takes the focus, so it isn't lost to the page, unless the visitor has moved the focus elsewhere while it
 * ran. Returns the error to show (its own words when it has text, else the general line), or null.
 */
export async function alertsAction(run: () => Promise<void>, focus: (ids: readonly string[]) => void, doc: FocusPage): Promise<string | null> {
  try { await run(); } catch (err) {
    const message = (err as { message?: unknown } | null | undefined)?.message;
    return typeof message === 'string' && message ? message : 'Something went wrong. Please try again.';
  }
  if (alertsFocusFree(doc)) focus([ALERTS_HEADING_ID]);
  return null;
}

/** A failed sign-up or Turn Off, with the panel it came from (the signup then: its token and whether it was confirmed). */
export type AlertsFailure = { panel: string; message: string };
const alertsPanelOf = (signup: AlertSignup | null) => (signup ? `${signup.token} ${signup.confirmed}` : '');
export const alertsFailure = (signup: AlertSignup | null, message: string): AlertsFailure => ({ panel: alertsPanelOf(signup), message });
/** The error to show: only one from the panel now on the page, so an old Turn Off error never marks the email input. */
export const alertsErrorFor = (failed: AlertsFailure | null, signup: AlertSignup | null) =>
  failed && failed.panel === alertsPanelOf(signup) ? failed.message : null;

/** Email alerts for every saved build in this browser: sign up, waiting to confirm, or on. */
export function AlertsPanel({ signup, hasBuilds, behind, onSignUp, onRefresh, onStop }: {
  signup: AlertSignup | null; hasBuilds: boolean; onSignUp: (email: string) => Promise<void>; onRefresh: () => void; onStop: () => Promise<void>;
  /** The last send of the saved builds to the alert service failed, so the emailed list is behind this page. */
  behind?: boolean;
}) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<AlertsFailure | null>(null);
  const error = alertsErrorFor(failed, signup);
  const focusLater = useFocusLater();
  const act = async (run: () => Promise<void>) => {
    const at = signup;
    setBusy(true); setFailed(null);
    const message = await alertsAction(run, focusLater, document);
    setFailed(message === null ? null : alertsFailure(at, message));
    setBusy(false);
  };
  useEffect(() => {
    if (!signup || signup.confirmed) return;
    const onFocus = () => onRefresh();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [signup, onRefresh]);

  if (signup) return (
    <section className="alerts-panel card on">
      <div>
        <h2 id={ALERTS_HEADING_ID} tabIndex={-1}>{signup.confirmed ? 'Price Alert Emails Are On' : 'Check Your Inbox'}</h2>
        <p>{signup.confirmed
          ? /** Owner-approved wording (2026-12-12). */ <>We'll email <b>{signup.email}</b> when a part in your saved builds moves by $20 and 10% or more, at most once a day. Builds you save here are added automatically.</>
          : <>We sent a link to <b>{signup.email}</b>. Press it to turn on price alerts.</>}</p>
        {behind && <p className="alerts-behind" role="status">{ALERTS_BEHIND}</p>}
      </div>
      <button className="btn ghost" disabled={busy} onClick={() => void act(onStop)}>{signup.confirmed ? 'Turn Off' : 'Cancel'}</button>
      {error && <p className="form-error" role="alert">{error}</p>}
    </section>
  );
  return (
    <section className="alerts-panel card">
      <div>
        <h2 id={ALERTS_HEADING_ID} tabIndex={-1}>Get Price Alerts by Email</h2>
        <p>{hasBuilds ? 'We\'ll email you when parts in your saved builds get cheaper or more expensive.' : 'Save a build, then get an email when its parts get cheaper or more expensive.'} {ALERTS_SIGNUP_RULE} We only use your address for these alerts. See our <a href="/privacy/">Privacy Policy</a>.</p>
      </div>
      <form onSubmit={(e) => {
        e.preventDefault();
        void act(() => onSignUp(email.trim()));
      }}>
        <label className="sr" htmlFor="alert-email">Email address</label>
        <input id="alert-email" type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254}
          aria-invalid={error ? true : undefined} aria-describedby={error ? ALERTS_ERROR_ID : undefined} />
        <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Sending…' : 'Email Me'}</button>
        {error && <p className="form-error" id={ALERTS_ERROR_ID} role="alert">{error}</p>}
      </form>
    </section>
  );
}

/** The id of the page's heading, which takes the focus when the last build is deleted. */
export const SAVED_HEADING_ID = 'saved-heading';
/** The id of a saved build's Rename button, which takes the focus back when the rename is done. */
const renameId = (id: string) => `${titleId('saved', id)}-rename`;
/** The id of a saved build's Delete button, which takes the focus back when Keep is pressed. */
const deleteId = (id: string) => `${titleId('saved', id)}-delete`;

/** What the build's parts cost now against when it was saved: the net change and the biggest movers. */
function PriceSinceSaved({ s }: { s: SavedBuild }) {
  const { changes, drop } = priceChanges(s);
  if (!s.prices || !Object.keys(s.prices).length) return null;
  const { build, platform } = buildOf(s.platform, s.selection);
  const { owned } = ownedOf(s.selection);
  const chart = <PriceChart points={totalSeries(totalParts(platform, build, owned), s.savedAt.slice(0, 10))} label="Build Total Since You Saved It" />;
  // An estimate isn't compared, and neither is a part that has lost its price, so "same price" can't be said of a build
  // that has either still to buy.
  const uncompared = estimatedOf(platform, build, owned) > 0 || unpricedOf(platform, build, owned) > 0;
  if (Math.abs(drop) < 1) return <>{!uncompared && <p className="since-saved flat">Same price as when you saved it</p>}{chart}</>;
  return (
    <div className={'since-saved ' + (drop > 0 ? 'down' : 'up')}>
      {chart}
      <p className="since-total">{drop > 0 ? <>↓ {money(drop)} less than when you saved it</> : <>↑ {money(-drop)} more than when you saved it</>}</p>
      <ul>
        {changes.slice(0, 3).map((c) => (
          <li key={c.part.id}><span>{c.part.brand} {c.part.name}</span><span className="sr">{savedNowText(c.was, c.now)}</span><s aria-hidden="true">{money(c.was)}</s><b aria-hidden="true">{money(c.now)}</b></li>
        ))}
        {changes.length > 3 && <li className="more">and {changes.length - 3} more</li>}
      </ul>
    </div>
  );
}

export function SavedPage({ saved, alerts, onOpen, onRename, onDuplicate, onDelete, onCopyLink, onCompare, onCompareAll, onStart, onBrowse }: {
  saved: SavedBuild[]; alerts: ReactNode; onOpen: (s: SavedBuild) => void; onRename: (id: string, name: string) => void;
  onDuplicate: (s: SavedBuild) => void; onDelete: (id: string) => void; onCopyLink: (s: SavedBuild) => void;
  onCompare: (s: SavedBuild) => void; onCompareAll: () => void; onStart: () => void; onBrowse: () => void;
}) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const linkText = useLinkLabel();
  const focusLater = useFocusLater();
  return (
    <div className="wrap page">
      <div className="page-head">
        <p className="kicker">My Builds</p>
        <h1 id={SAVED_HEADING_ID} tabIndex={-1}>Your Saved Builds</h1>
        <p className="lede">Builds are saved in this browser. We check prices every night at the stores we track, and each build shows what changed since you saved it. Use Copy Link to open one on another device or send it to someone.</p>
        {saved.length > 0 && <button className="btn" onClick={onCompareAll}>Compare Two Builds</button>}
      </div>
      {alerts}
      {saved.length === 0 ? (
        <div className="empty-state card">
          <h2>No Saved Builds Yet</h2>
          <p>Put a build together and press Save Build, or save one from the Community page to start from.</p>
          <div className="build-card-actions">
            <button className="btn primary" onClick={onStart}>Start a Build</button>
            <button className="btn" onClick={onBrowse}>Browse Community Builds</button>
          </div>
        </div>
      ) : (<>
        {/* The cards' own heading, for screen readers: without it they'd sit under the alerts panel's. */}
        <h2 className="sr">My Builds</h2>
        <div className="card-grid">
          {saved.map((s) => {
            const platform = PLATFORMS.find((p) => p.id === s.platform)!;
            const tid = titleId('saved', s.id);
            return (
              <BuildCard
                key={s.id}
                platformId={s.platform}
                selection={s.selection}
                titleId={tid}
                focusTitle
                title={renaming === s.id ? (
                  <form className="rename" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) onRename(s.id, draft.trim()); setRenaming(null); focusLater([renameId(s.id), tid]); }}>
                    <label className="sr" htmlFor={`rename-${s.id}`}>Build Name</label>
                    <input id={`rename-${s.id}`} value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus maxLength={60}
                      onKeyDown={(e) => { if (e.key === 'Escape' && !e.nativeEvent.isComposing) { e.preventDefault(); setRenaming(null); focusLater([renameId(s.id), tid]); } }} />
                    <button className="btn primary" type="submit">Save</button>
                  </form>
                ) : s.name}
                meta={<>{platform.name} · {partsLabel(partIds(s.selection).length)}{ownsAny(s.selection) ? ` (${ownedOf(s.selection).owned.size + ownedOf(s.selection).other.size} owned)` : ''} · Saved {shortDate(s.savedAt, true)}</>}
                body={<PriceSinceSaved s={s} />}
                actions={confirmDelete === s.id ? (
                  <>
                    <span className="confirm">Delete this build?</span>
                    <button className="btn danger" aria-describedby={tid} onClick={() => {
                      const next = nextFocus(saved.map((x) => x.id), s.id);
                      onDelete(s.id); setConfirmDelete(null);
                      focusLater(next === null ? [SAVED_HEADING_ID] : [titleId('saved', next), SAVED_HEADING_ID]);
                    }}>Delete</button>
                    <button className="btn ghost" aria-describedby={tid} autoFocus onClick={() => { setConfirmDelete(null); focusLater([deleteId(s.id), tid]); }}>Keep</button>
                  </>
                ) : (
                  <>
                    <button className="btn primary" aria-describedby={tid} onClick={() => onOpen(s)}>Open</button>
                    <button className="btn" aria-describedby={tid} onClick={() => onCopyLink(s)}>{linkText}</button>
                    <button className="btn ghost" id={renameId(s.id)} aria-describedby={tid} onClick={() => { setRenaming(s.id); setDraft(s.name); }}>Rename</button>
                    <button className="btn ghost" aria-describedby={tid} onClick={() => onCompare(s)}>Compare</button>
                    <button className="btn ghost" aria-describedby={tid} onClick={() => onDuplicate(s)}>Duplicate</button>
                    <button className="btn ghost" id={deleteId(s.id)} aria-describedby={tid} onClick={() => setConfirmDelete(s.id)}>Delete</button>
                  </>
                )}
              />
            );
          })}
        </div>
      </>)}
    </div>
  );
}
