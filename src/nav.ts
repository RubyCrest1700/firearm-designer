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
