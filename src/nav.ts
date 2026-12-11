/**
 * Moving between the app's pages (Home, Build, My Builds, Community, Compare) without a page load: the header's
 * links, and where keyboard focus goes afterwards.
 */

/**
 * Whether a click on a header link should change the page in place. A click with Ctrl, Cmd, Shift or Alt held, or
 * with any button but the main one, is left to the browser, so the link opens in a new tab or window as links do.
 */
export const plainClick = (e: { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }) =>
  e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

/**
 * Moves focus to the new page's main heading after the page changes, so a screen reader announces it and the Tab
 * key carries on from the top of the page rather than from the header link just used. The heading takes focus
 * from code only (tabindex -1): it is never a Tab stop, and the page doesn't scroll.
 *
 * Focus stays where it is in two cases. Inside a toast (class `toast`: its Undo button or link field took focus as
 * it appeared, and the toast is only up for a short time). And outside the page (`#root`), which is a drawer or
 * dialog drawn beside it. Focus on nothing (the document body) counts as the page.
 */
export function focusHeading(doc: { querySelector: Document['querySelector']; activeElement?: Element | null } = document) {
  const at = doc.activeElement;
  if (at && (at.closest('.toast') || !(at.closest('#root') || at.matches('body, html')))) return;
  const h1 = doc.querySelector<HTMLElement>('.site-main h1');
  if (!h1) return;
  h1.setAttribute('tabindex', '-1');
  h1.focus({ preventScroll: true });
}

/** The id of each page's main landmark, which the skip link goes to. */
export const MAIN_ID = 'main';

/** Owner-approved wording (2026-12-10). */
export const SKIP_LINK_TEXT = 'Skip to Main Content';

/**
 * The words on what opens a build, or a part, in the builder: the Community and starter cards, Compare, and each part
 * on the guide and platform pages (owner decision 2026-12-10: the Community cards' existing wording).
 */
export const OPEN_IN_BUILDER = 'Open in Builder';

/**
 * The address parameter naming the part an Open in Builder link on a guide or platform page opens, beside the page's
 * own builder link: `/?b=ar15~&part=<id>`. The builder opens that part's picker with it listed first (store.ts, linkedPart).
 */
export const PART_PARAM = 'part';

/**
 * The app's skip link: moves focus to the main landmark, which scrolls it into view. The app's pages are picked by the
 * address's hash, so the link never sets #main: that would open the home page. The landmark is made focusable from code
 * (tabindex -1) only here, as focusHeading does for a heading: a main that is always focusable would take focus from
 * clicks on its plain areas. A click with a key held or another button (plainClick) is left to the browser.
 */
export function skipToMain(e: Parameters<typeof plainClick>[0] & { preventDefault(): void }, doc: Pick<Document, 'getElementById'> = document) {
  if (!plainClick(e)) return;
  e.preventDefault();
  const main = doc.getElementById(MAIN_ID);
  if (!main) return;
  main.setAttribute('tabindex', '-1');
  main.focus();
  // Once focus moves on, the landmark goes back to never taking focus, so later clicks on it don't either.
  main.addEventListener('blur', () => main.removeAttribute('tabindex'), { once: true });
}

/** The media query for a visitor who has asked their system for less motion. */
export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/** How a scroll the page makes by itself should move: instant ('auto') for a visitor who asked for less motion, else smooth. */
export function scrollBehavior(win: { matchMedia?: (query: string) => { matches: boolean } } = globalThis): ScrollBehavior {
  return win.matchMedia?.(REDUCED_MOTION_QUERY).matches ? 'auto' : 'smooth';
}

/** A link on the page, as much of it as leavesForOwnPage reads. */
type LinkLike = { getAttribute(name: string): string | null; hasAttribute(name: string): boolean };
/** A click, as much of it as leavesForOwnPage reads. */
type ClickLike = Parameters<typeof plainClick>[0] & { defaultPrevented: boolean; target: unknown };

/**
 * Whether a click is about to load another of the site's own pages in this tab (a guide, the FAQ, the Privacy Policy):
 * a plain click (plainClick) the app didn't handle itself (its header links call preventDefault), on a same-site link
 * that doesn't open a new tab or a download and isn't only a #place on this page. The build in progress is kept for
 * the tab (sessionStorage), so it is still there when the visitor comes back: no warning is needed for these.
 */
export function leavesForOwnPage(e: ClickLike, here: { href: string }): boolean {
  if (e.defaultPrevented || !plainClick(e)) return false;
  const target = e.target as { closest?: (selector: string) => LinkLike | null } | null;
  const a = target?.closest?.('a[href]');
  if (!a || a.hasAttribute('download')) return false;
  const opensIn = a.getAttribute('target');
  if (opensIn && opensIn !== '_self') return false;
  try {
    const from = new URL(here.href);
    const to = new URL(a.getAttribute('href') ?? '', from);
    if (to.origin !== from.origin) return false;
    // Only the #place changes: the page stays, so nothing unloads.
    return !(to.pathname === from.pathname && to.search === from.search && to.hash !== '');
  } catch {
    return false;
  }
}

/** How long after a click on one of the site's own links (leavesForOwnPage) the page's unload is taken to be that link's. */
export const LEAVE_GRACE_MS = 1000;

/** The window, as much of it as the leave prompt uses. */
type LeaveWindow = {
  location: { href: string };
  addEventListener(type: 'click' | 'beforeunload', listener: (e: Event) => void): void;
  removeEventListener(type: 'click' | 'beforeunload', listener: (e: Event) => void): void;
};

/**
 * The browser's own "Leave site?" prompt, for edits to an open saved build that aren't saved yet: closing the tab or
 * reloading it asks first, in the browser's words (we add none). It stays quiet when the page unloads because of a
 * plain click on one of the site's own links (leavesForOwnPage), within LEAVE_GRACE_MS of that click: the build is
 * kept for the tab, so following those loses nothing. The app's in-page moves (Home, Build, My Builds, Community,
 * Compare) never unload the page, so they never prompt. The click listener is on the window, below every other
 * listener, so it sees whether the app handled the click. Returns the clean-up, which removes both listeners.
 */
export function guardLeave(win: LeaveWindow, now: () => number = Date.now): () => void {
  let ownLinkAt = -Infinity;
  const onClick = (e: Event) => { ownLinkAt = leavesForOwnPage(e as unknown as ClickLike, win.location) ? now() : -Infinity; };
  const onLeave = (event: Event) => {
    const e = event as unknown as { preventDefault(): void; returnValue: unknown };
    if (now() - ownLinkAt < LEAVE_GRACE_MS) return;
    e.preventDefault();
    e.returnValue = ''; // older browsers ask only when this is set
  };
  win.addEventListener('click', onClick);
  win.addEventListener('beforeunload', onLeave);
  return () => { win.removeEventListener('click', onClick); win.removeEventListener('beforeunload', onLeave); };
}

/**
 * The app's effect for the leave prompt: listening only while there are unsaved changes (`unsaved`), and nothing at
 * all otherwise. The clean-up it returns is what React calls when `unsaved` changes (after Save, or edits undone).
 */
export function leaveGuard(unsaved: boolean, win?: LeaveWindow, now?: () => number): (() => void) | undefined {
  if (!unsaved) return undefined;
  return guardLeave(win ?? window, now);
}
