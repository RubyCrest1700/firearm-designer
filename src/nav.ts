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
