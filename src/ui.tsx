import { Component, useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { PLATFORMS } from './data';
import { estimateNote, money, noPriceNote, ownedOf, priceLabel, type Selection } from './engine';
import type { RegionState } from './Blueprint';
import { LazyBlueprint } from './drawings';
import { buildStatus, statesFor } from './status';
import { buildOf, estimatedOf, totalOf, unpricedOf } from './store';
import { recentChange } from './data/history';
import { NEW_TAB_NOTE } from './data/retailers';
import { createDrawerHistory } from './drawerHistory';
import { clearTabBuilds } from './draft';
import type { Issue, Offer, Part, Platform, Severity } from './types';

export const FAMILIES = ['Rifle', 'Pistol'];

export const SEV_LABEL: Record<Severity, string> = { error: 'Conflict', warn: 'Check', info: 'Note' };
/** An issue's tag: "Legal" for a legal point (Issue.legal), else its severity's label. */
export const issueLabel = (i: Issue) => (i.legal ? 'Legal' : SEV_LABEL[i.severity]);
/** The class for an issue's row or list item: its severity, plus "legal" for a legal point. */
export const issueClass = (base: string, i: Issue) => `${base} ${i.severity}${i.legal ? ' legal' : ''}`;
/** Whether a part's issues are legal points only (notes aside), so its fit tag reads Legal rather than Check. */
export const legalOnly = (issues: Issue[]) => issues.some((i) => i.legal) && issues.every((i) => i.legal || i.severity === 'info');

/** The screen-reader-only words at the end of every store link, which opens in a new tab: NEW_TAB_NOTE, hidden by .sr. */
export function NewTabNote() {
  return <span className="sr">{` ${NEW_TAB_NOTE}`}</span>;
}

/** The arrow after every store link's words, there for the eye only: screen readers skip it and read NewTabNote instead. */
export function NewTabArrow() {
  return <span aria-hidden="true"> ↗</span>;
}

/** The id of the builder summary's Legal notice, which the phone dock's Legal badge scrolls to and focuses. */
export const SUMMARY_LEGAL_ID = 'summary-legal';

/**
 * The build's legal points (short barrel with a stock, a vertical foregrip on a short pistol), each message once and
 * word for word. Nothing when there are none. `compact` is the smaller version for build cards and Compare. `id`
 * makes it a focus target (tabIndex -1), for the summary's notice. The "Legal notice" title names the note for screen
 * readers (aria-labelledby); it stays a paragraph, not a heading, because the notice sits inside cards and columns
 * whose heading levels differ.
 */
export function LegalNotice({ issues, compact, id }: { issues: Issue[]; compact?: boolean; id?: string }) {
  const titleId = useId();
  const messages = [...new Set(issues.filter((i) => i.legal).map((i) => i.message))];
  if (!messages.length) return null;
  return (
    <div className={'legal-notice' + (compact ? ' compact' : '')} role="note" aria-labelledby={titleId} id={id} tabIndex={id ? -1 : undefined}>
      <p className="legal-notice-title" id={titleId}>Legal notice</p>
      {messages.map((m) => <p key={m}>{m}</p>)}
    </div>
  );
}

/** Owner-approved wording (2026-11-10). */
export const ERROR_MESSAGE = 'Something went wrong showing this page. Reload to try again. Your saved builds are still in this browser.';

/**
 * The screen shown in place of the whole site when drawing a page fails, instead of a blank page. It wraps <App/> in
 * src/main.tsx and draws nothing of its own while the page works. Only the error itself goes to the console.
 * Reload also forgets this tab's build in progress and Compare list (clearTabBuilds), in case one of them is what
 * failed; saved builds are never touched.
 */
export class ErrorBoundary extends Component<{ children?: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.error(error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="wrap error-screen">
        <div className="empty-state card" role="alert">
          <p>{ERROR_MESSAGE}</p>
          <button className="btn primary" onClick={() => { clearTabBuilds(); location.reload(); }}>Reload</button>
        </div>
      </div>
    );
  }
}

/**
 * What the toast shows: plain words, a link the browser would not copy, held in a field until it's closed, or words
 * with an Undo button for a whole build that was just replaced.
 */
export type Toast = string | { link: string } | UndoToast;
/** Words and what Undo does. `back`: the id of what takes the focus when the toast goes with the focus in it and the button pressed before it is gone. */
export interface UndoToast { text: string; undo: () => void; back?: string }
/** How long a toast of plain words stays up. */
export const TOAST_MS = 2800;
/** How long an Undo toast stays up, counted again from the start each time the pointer or the focus leaves it. */
export const UNDO_TOAST_MS = 10000;
/** Owner-approved wording (2026-11-27). */
export const UNDO_LABEL = 'Undo';
/**
 * How long the app waits before it hides a toast; null for one it leaves alone: the link stays until it's closed or
 * replaced, and the Undo toast times itself (UndoToastView), because it must not go while it's pointed at or focused.
 */
export const toastHideMs = (toast: Toast): number | null => (typeof toast === 'string' ? TOAST_MS : null);
/** The words before the link (they were the start of the old plain toast). */
export const COPY_LINK_LEAD = 'Copy this link:';
/** Owner-approved wording (2026-11-10). */
export const TOAST_CLOSE = 'Close';

/**
 * The toast once a drawer has opened, or the page, the platform or the build has changed. A link goes: the page under
 * an open drawer can't be used, so its field and Close button would be dead, and after a change the link may no
 * longer be the build on screen. An Undo toast goes for the same reasons: its button would be dead under a drawer, and
 * after a newer change Undo would throw that change away. Plain words stay and hide on their own timer.
 */
export const toastAfterChange = (toast: Toast | null): Toast | null => (toast !== null && typeof toast !== 'string' ? null : toast);
/**
 * Whether a note that waited behind another toast is due: it's owed, a toast was up at the last draw, and none is up
 * now. "A toast was up" keeps it from showing as the page opens, before the toast it waits behind has been drawn.
 */
export const noteDue = (owed: boolean, before: Toast | null, now: Toast | null) => owed && before !== null && now === null;
/** The id of the link toast's field. */
export const TOAST_LINK_ID = 'toast-link';
/** The id of the Undo toast's words, which describe its button to a screen reader that lands on it. */
export const TOAST_UNDO_TEXT_ID = 'toast-undo-text';
/** Selects the whole link. Some in-app phone browsers ignore select() on a read-only field, so the range is set as well. */
const selectAll = (field: HTMLInputElement) => { field.select(); field.setSelectionRange(0, field.value.length); };

/**
 * Moves focus to a link toast's field as it appears (which selects the link), so Escape closes it at once. When it
 * goes, focus returns to what had it before (the Copy Link button), unless something else has taken focus since.
 * Plain words never move focus.
 */
export function useLinkToastFocus(toast: Toast | null) {
  useEffect(() => {
    if (toast === null || typeof toast === 'string') return;
    const before = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    document.getElementById(TOAST_LINK_ID)?.focus();
    return () => { if (document.activeElement === document.body && before?.isConnected) before.focus({ preventScroll: true }); };
  }, [toast]);
}

/** A number of its own for each Undo toast (see ToastView). */
const undoToastKeys = new WeakMap<UndoToast, number>();
let undoToastCount = 0;
function undoToastKey(toast: UndoToast) {
  if (!undoToastKeys.has(toast)) undoToastKeys.set(toast, ++undoToastCount);
  return undoToastKeys.get(toast);
}

/**
 * The toast. A link is one line in a read-only field that selects itself when focused or clicked, with a Close button (Escape closes it too).
 * Each Undo toast is drawn afresh (its key): one that takes the place of another reads for itself where the focus was and starts its own time.
 */
export function ToastView({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  if (typeof toast === 'string') return <div className="toast" role="status">{toast}</div>;
  if ('undo' in toast) return <UndoToastView key={undoToastKey(toast)} toast={toast} onClose={onClose} />;
  return (
    <div className="toast toast-link" role="status" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <label htmlFor={TOAST_LINK_ID}>{COPY_LINK_LEAD}</label>
      <input id={TOAST_LINK_ID} type="text" readOnly value={toast.link} onFocus={(e) => selectAll(e.currentTarget)} onClick={(e) => selectAll(e.currentTarget)} />
      <button type="button" className="btn" onClick={onClose}>{TOAST_CLOSE}</button>
    </div>
  );
}

/**
 * The element a keyboard user was on as the Undo toast appeared, or null for a mouse or touch user (the browser shows
 * a focus ring only after keyboard use). Read while the toast is first drawn, before the pressed button can leave the page.
 */
function keyboardFocus(): HTMLElement | null {
  try {
    const el = document.activeElement;
    return el instanceof HTMLElement && el !== document.body && el.matches(':focus-visible') ? el : null;
  } catch {
    return null; // no page (the pre-built home page), or a browser from before :focus-visible
  }
}

/** What an Undo toast draws: its words and a real Undo button. Escape closes it. `onHold` says when the pointer or the focus enters and leaves. */
export function UndoToastBody({ toast, onClose, onHold, buttonRef }: {
  toast: UndoToast; onClose: () => void; onHold: (how: 'pointer' | 'focus', on: boolean) => void; buttonRef?: RefObject<HTMLButtonElement>;
}) {
  return (
    <div className="toast toast-undo" role="status" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
      onMouseEnter={() => onHold('pointer', true)} onMouseLeave={() => onHold('pointer', false)} onFocus={() => onHold('focus', true)} onBlur={() => onHold('focus', false)}>
      <span id={TOAST_UNDO_TEXT_ID}>{toast.text}</span>
      <button type="button" className="btn" ref={buttonRef} onClick={toast.undo} aria-describedby={TOAST_UNDO_TEXT_ID}>{UNDO_LABEL}</button>
    </div>
  );
}

/** Where the focus goes once an Undo toast has gone and left it on nothing: back to `from` while that's on the page, else to `back`. */
export function focusAfterToast(doc: Pick<Document, 'activeElement' | 'body' | 'getElementById'>, from: HTMLElement | null, back?: string) {
  if (doc.activeElement && doc.activeElement !== doc.body) return;
  (from?.isConnected ? from : back ? doc.getElementById(back) : null)?.focus({ preventScroll: true });
}

/**
 * The Undo toast. It hides itself after UNDO_TOAST_MS, but never while the pointer is on it or the focus is in it.
 * For a keyboard user the focus moves to the Undo button as the toast appears, so Enter undoes and Escape closes at
 * once; when the toast goes, focus returns to where it was if that is still on the page.
 */
function UndoToastView({ toast, onClose }: { toast: UndoToast; onClose: () => void }) {
  const [held, setHeld] = useState({ pointer: false, focus: false });
  const close = useRef(onClose);
  close.current = onClose;
  const button = useRef<HTMLButtonElement>(null);
  const [from] = useState(keyboardFocus);
  useEffect(() => {
    if (held.pointer || held.focus) return;
    const t = setTimeout(() => close.current(), UNDO_TOAST_MS);
    return () => clearTimeout(t);
  }, [toast, held.pointer, held.focus]);
  const focused = useRef(false);
  focused.current = held.focus;
  useEffect(() => {
    if (!from) return;
    button.current?.focus({ preventScroll: true });
    return () => focusAfterToast(document, from, toast.back);
  }, []);
  // For a mouse or touch user it's only moved when they had it in the toast.
  useEffect(() => () => { if (!from && focused.current) focusAfterToast(document, null, toast.back); }, []);
  return <UndoToastBody toast={toast} onClose={onClose} onHold={(how, on) => setHeld((h) => ({ ...h, [how]: on }))} buttonRef={button} />;
}

/** A date with no time ("2026-10-09"): a hand-checked day. */
const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;
/** "Oct 9". A date with no time is that day everywhere (read as UTC, which is how it parses); a full time shows in the visitor's own time zone. */
export const shortDate = (iso: string, year = false) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}), ...(DAY_ONLY.test(iso) ? { timeZone: 'UTC' } : {}) });

/** How long after it was read a price still counts as fresh. */
export const STALE_AFTER_MS = 48 * 60 * 60 * 1000;
/** Whether a price read at this time is more than 48 hours old. A time that can't be read is stale. */
export const isStale = (iso: string, now = Date.now()) => !(now - Date.parse(iso) <= STALE_AFTER_MS);

/** Owner-approved wording (2026-11-10). */
export const STALE_OFFER_LABEL = 'Checked';
/** The words before the date of a live price in the picker's price table: "Live", or "Checked" once the price is stale. */
export const offerAgeLabel = (checkedAt: string, now = Date.now()) => (isStale(checkedAt, now) ? STALE_OFFER_LABEL : 'Live');
/** Those words with the day the price was read ("Live Nov 9", "Checked Nov 9"), or "Checked" alone when the time can't be read. */
export const offerAgeText = (checkedAt: string, now = Date.now()) =>
  Number.isNaN(Date.parse(checkedAt)) ? STALE_OFFER_LABEL : `${offerAgeLabel(checkedAt, now)} ${shortDate(checkedAt)}`;

/** A price's label with the day it was checked by hand, as the picker's price table shows it ("List Price Oct 9"); the plain label otherwise. */
export const datedPriceLabel = (o: Offer) => (o.asOf ? `${priceLabel(o)} ${shortDate(o.asOf)}` : priceLabel(o));

/** Owner-approved wording (2026-11-10). */
export const STALE_PRICES_LABEL = 'Prices last checked';
/**
 * The header's price line for when most prices were read (PRICES_READ_AT): "Prices checked" with the live dot while
 * that time is no more than 48 hours ago (the same clock the picker's rows use), "Prices last checked" without it
 * once it is stale, and nothing (the header then says "Estimated prices") when no price is live. The date is the
 * visitor's own local date.
 */
export function priceStatus(readAt: string | null, now = Date.now()): { live: boolean; lead: string; date: string } | null {
  if (!readAt) return null;
  const stale = isStale(readAt, now);
  return { live: !stale, lead: stale ? STALE_PRICES_LABEL : 'Prices checked', date: shortDate(readAt, true) };
}

/** The id of the Change Platform button, which takes the focus back once a pick closes the menu. */
export const PLATFORM_MENU_BUTTON_ID = 'platform-menu-button';

/**
 * One "Change platform" button next to the builder's title; its panel lists rifles and pistols side by side, grouped by
 * maker, with the platform on screen checked. A pick closes the panel, which takes the pressed item with it, so the focus
 * goes back to the button. The focus moving out of the menu closes it too.
 */
export function PlatformMenu({ current, onPick }: { current: Platform; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  /** Which item to focus once the menu opens: the current platform, or the first or last item. */
  const [focusOn, setFocusOn] = useState<'current' | 'first' | 'last' | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const items = () => [...(ref.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [])];
  useEffect(() => {
    if (!open || !focusOn) return;
    const list = items();
    (focusOn === 'last' ? list[list.length - 1] : focusOn === 'current' ? list.find((x) => x.getAttribute('aria-checked') === 'true') ?? list[0] : list[0])?.focus();
    setFocusOn(null);
  }, [open, focusOn]);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (ref.current?.contains(document.activeElement)) btnRef.current?.focus();
      setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return (
    // Only a move to something outside the menu closes it. A blur to nothing (a press on a spot that takes no focus, as
    // Safari's buttons do) keeps it open, so that press still lands; a press outside closes it through onDown above.
    <div className="pmenu" ref={ref} onBlur={(e) => { if (open && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <button ref={btnRef} id={PLATFORM_MENU_BUTTON_ID} className="pmenu-btn" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(!open)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
          e.preventDefault();
          setOpen(true);
          setFocusOn(e.key === 'ArrowUp' ? 'last' : 'current');
        }}>
        Change Platform
        <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" /></svg>
      </button>
      {open && (
        <div className="pmenu-panel" role="menu" aria-label="Platforms" onKeyDown={(e) => {
          const list = items();
          const at = list.indexOf(document.activeElement as HTMLButtonElement);
          const next = { ArrowDown: at + 1, ArrowUp: at < 0 ? -1 : at - 1, Home: 0, End: list.length - 1 }[e.key];
          if (next === undefined) return;
          e.preventDefault();
          list[(next + list.length) % list.length]?.focus();
        }}>
          {FAMILIES.map((fam) => {
            const list = PLATFORMS.filter((p) => p.family === fam);
            return (
              <div className="pmenu-col" key={fam}>
                <p className="pmenu-fam">{fam}s</p>
                {[...new Set(list.map((p) => p.maker))].map((m) => (
                  <div className="pmenu-group" key={m}>
                    <p className="pmenu-maker">{m}</p>
                    {list.filter((p) => p.maker === m).map((p) => (
                      <button key={p.id} role="menuitemradio" aria-checked={p.id === current.id} className={'pmenu-item' + (p.id === current.id ? ' active' : '')}
                        onClick={() => { onPick(p.id); setOpen(false); focusById(document, [PLATFORM_MENU_BUTTON_ID]); }}>
                        <span>{p.name}</span>
                        <span className="pmenu-blurb">{p.blurb}</span>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** A fit tag's word. `legal`: the part's only checks are legal points, so a warn reads "Legal" rather than "Check". */
export function fitWord(state: RegionState, legal?: boolean) {
  if (legal && state === 'warn') return 'Legal';
  return { empty: 'Empty', ok: 'Fits', warn: 'Check', error: 'Conflict' }[state];
}

export function FitTag({ state, legal }: { state: RegionState; legal?: boolean }) {
  if (legal && state === 'warn') return <span className="fit-tag warn legal">{fitWord(state, legal)}</span>;
  return <span className={'fit-tag ' + state}>{fitWord(state)}</span>;
}

/** The words after the chip's figure: shown in the picker (`long`), and on a builder row for a screen reader only. */
const CHANGE_WHEN = ' this month';

/** Price move over the last 30 days: green when it fell, amber when it rose. */
export function ChangeChip({ part, long }: { part: Part; long?: boolean }) {
  const c = recentChange(part);
  if (!c) return null;
  return (
    <span className={'change-chip ' + (c.by > 0 ? 'down' : 'up')} title={`${money(c.was)} 30 days ago`}>
      {c.by > 0 ? '↓' : '↑'} {money(Math.abs(c.by))}{long ? CHANGE_WHEN : <span className="sr">{CHANGE_WHEN}</span>}
    </span>
  );
}

/** Owner-approved wording (2026-12-13). */
const SINCE_SAVED = ' since saved';
/** Owner-approved wording (2026-12-13). */
const WHEN_SAVED = ' when saved';
/** Owner-approved wording (2026-12-13). */
const WAS = 'was';
/** Owner-approved wording (2026-12-13). */
const NOW = 'now';

/**
 * What a screen reader hears for an old price drawn struck out beside the new one, which are hidden from it: most screen
 * readers don't say a line goes through a price, so it would hear two prices in a row. Home's price drops this week.
 */
export const wasNowText = (was: number, now: number) => `${WAS} ${money(was)}, ${NOW} ${money(now)}`;
/** The same, for My Builds' list of moves since a build was saved. */
export const savedNowText = (was: number, now: number) => `${money(was)}${WHEN_SAVED}, ${money(now)} ${NOW}`;

/**
 * A part's price move since its saved build was saved (store.ts savedRows), on a builder row while that build is open, in
 * place of ChangeChip. The words are visible, so a screen reader needs nothing hidden.
 */
export function SinceSavedChip({ was, now }: { was: number; now: number }) {
  const by = was - now;
  return (
    <span className={'change-chip ' + (by > 0 ? 'down' : 'up')} title={money(was) + WHEN_SAVED}>
      {by > 0 ? '↓' : '↑'} {money(Math.abs(by))}{SINCE_SAVED}
    </span>
  );
}

/** The event every drawer sends on the document as it opens. The app listens, to clear a link toast (toastAfterChange). */
export const DRAWER_OPEN = 'drawer-open';

/**
 * The page's one keeper of drawer history entries (src/drawerHistory.ts), shared by every drawer. It is made as the
 * page opens, before any drawer can, which is when it steps off a drawer entry a reload left behind. None where there is no page.
 */
const drawerHistory = typeof window === 'undefined' ? null : createDrawerHistory(window);
/** Gives an opening drawer its history entry, so the browser's Back button closes it; returns what to call as it goes. */
function holdDrawer(onBack: () => void) {
  return drawerHistory ? drawerHistory(onBack) : () => {};
}

/** Phones: the width at and below which the builder uses its phone layout (the same figure as in styles.css). */
export const PHONE_QUERY = '(max-width: 599px)';
/** Whether the screen matches a media query, kept up to date. False until the page has drawn once, and where there is no screen. */
export function useMedia(query: string) {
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

/**
 * Shared by the side drawers. Focus starts inside the drawer and the page behind it is inert, so Tab stays
 * in the drawer. Escape closes it, and focus goes back to the button that opened it. Drawers render into
 * <body> (a portal) so they sit outside the inert #root. The browser's Back button closes the drawer too,
 * instead of leaving the page (holdDrawer).
 */
export function useDrawer(onClose: () => void, focusRef: RefObject<HTMLElement>) {
  const closeFn = useRef(onClose);
  closeFn.current = onClose;
  // A passive effect on purpose: App cleans an opened link's address in a layout effect, which must come before
  // this drawer's history entry (holdDrawer), or Back from a picker the link opened would leave the builder.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    const page = document.getElementById('root');
    page?.setAttribute('inert', '');
    document.dispatchEvent(new Event(DRAWER_OPEN));
    focusRef.current?.focus();
    const release = holdDrawer(() => closeFn.current());
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeFn.current(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      page?.removeAttribute('inert');
      release();
      if (opener?.isConnected) opener.focus();
    };
  }, []);
}

/**
 * The id of a card's or option's title, which names the card and describes its buttons to a screen reader (each
 * button's own word, then whose it is). The list's name keeps a build shown in two lists apart; anything in the
 * item's id but letters, digits, _ and - becomes _.
 */
export const titleId = (list: string, id: string) => `${list}-title-${id.replace(/[^A-Za-z0-9_-]/g, '_')}`;

/**
 * Which item to focus once one leaves a list: the one after it, the one before it when it was last, or null when
 * none are left (or it wasn't in the list), for the list's heading.
 */
export function nextFocus(ids: readonly string[], removed: string): string | null {
  const at = ids.indexOf(removed);
  if (at < 0) return null;
  return ids[at + 1] ?? ids[at - 1] ?? null;
}

/** Focuses the first of these ids whose element is on the page (later ones are fallbacks), or nothing when none are. */
export function focusById(doc: Pick<Document, 'getElementById'>, ids: readonly string[]) {
  for (const id of ids) {
    const el = doc.getElementById(id);
    if (el) { el.focus(); return; }
  }
}

/**
 * Whether code may still move the focus for a card, after an answer that took a while: the focus is on nothing (the
 * page's body), or still inside that card (found by its title's id). Anywhere else, the visitor has moved on.
 */
export function focusFree(doc: Pick<Document, 'activeElement' | 'body' | 'getElementById'>, cardTitleId: string) {
  const at = doc.activeElement;
  if (!at || at === doc.body) return true;
  const card = doc.getElementById(cardTitleId)?.closest('article');
  return !!card && card.contains(at);
}

/**
 * Returns a function that focuses an element, by its id, once the page has drawn the change that goes with it. Given
 * several ids, the first one on the page is focused.
 */
export function useFocusLater() {
  const [target, setTarget] = useState<readonly string[] | null>(null);
  useEffect(() => { if (target === null) return; focusById(document, target); setTarget(null); }, [target]);
  return (ids: readonly string[]) => setTarget(ids);
}

/**
 * A build card. `titleId` (titleId above) goes on the title, which names the card; the buttons in `actions` point
 * at it themselves. `focusTitle` lets code focus the title, for a list a card can leave.
 */
export function BuildCard({ platformId, selection, badge, title, titleId: tid, focusTitle, meta, body, actions, className }: {
  platformId: string; selection: Selection; badge?: ReactNode; title: ReactNode; titleId?: string; focusTitle?: boolean; meta: ReactNode; body?: ReactNode; actions: ReactNode; className?: string;
}) {
  const { platform, build, place } = buildOf(platformId, selection);
  const owned = ownedOf(selection);
  const { issues, states } = statesFor(platform, build, place, owned.other);
  const status = buildStatus(platform, build, issues, owned.other);
  const ownsSome = owned.owned.size + owned.other.size > 0;
  const noPrice = noPriceNote(unpricedOf(platform, build, owned.owned));
  const estimates = estimateNote(estimatedOf(platform, build, owned.owned));
  return (
    <article className={'build-card card' + (className ? ' ' + className : '')} aria-labelledby={tid}>
      <div className="thumb">
        <LazyBlueprint platform={platform} build={build} place={place} states={states} compact />
        {badge}
      </div>
      <div className="build-card-body">
        <h3 id={tid} tabIndex={focusTitle ? -1 : undefined}>{title}</h3>
        <p className="meta">{meta}</p>
        {body}
        <LegalNotice issues={issues} compact />
        <div className="build-card-foot">
          <span className="amt big">{money(totalOf(platform, build, owned.owned))}{ownsSome && <small className="to-buy"> to buy</small>}{estimates && <small className="to-buy"> · {estimates}</small>}{noPrice && <small className="to-buy"> · {noPrice}</small>}</span>
          <span className={'status small ' + status.cls}>{status.text}</span>
        </div>
        <div className="build-card-actions">{actions}</div>
      </div>
    </article>
  );
}
