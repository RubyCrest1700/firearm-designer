/* The browser's Back button closes an open drawer (the picker, Parts I Own) instead of leaving the builder. */

/** The parts of `window` this needs, so the tests can hand it a stand-in. */
export interface DrawerWindow {
  history: { readonly state: unknown; pushState(state: unknown, unused: string): void; replaceState(state: unknown, unused: string): void; back(): void };
  addEventListener(type: 'popstate', listener: () => void): void;
  removeEventListener(type: 'popstate', listener: () => void): void;
}

/** The name that marks a history entry as a drawer's: `{ drawer: n }`. */
const DRAWER_ENTRY = 'drawer';
const isDrawerEntry = (state: unknown) => typeof state === 'object' && state !== null && DRAWER_ENTRY in state;

/**
 * One keeper for the page, made as the page opens. `hold(onBack)` is called as a drawer opens: it gives the drawer a
 * history entry of its own, at the page's own address (so the app's own page routing hears nothing), and calls
 * `onBack` when Back is pressed. Two drawers open at once get an entry each, and Back closes the newest.
 * It returns `release`, called as the drawer goes: if the drawer was closed another way (Close, Escape, choosing a
 * part) its entry is removed by stepping back once; if Back closed it, or the app has since moved to another page,
 * the history is left alone. A browser that refuses history changes just gets drawers as they were before.
 *
 * A page that opens on a drawer's entry (a reload, or a restored tab, with a drawer open) has no drawer to go with it,
 * so the keeper steps back off it, once, as it is made. That entry was added from the builder at the builder's own
 * address, so the step lands on the builder, changes no address, and can't leave the site. It is never repeated.
 */
export function createDrawerHistory(win: DrawerWindow) {
  /** Drawers that are open, oldest first: Back closes the newest. */
  const open: (() => void)[] = [];
  /** Steps back this code asked for whose popstate hasn't arrived yet: they aren't the visitor's Back. */
  let ownSteps = 0;
  let listening = false;
  let entries = 0;
  const onPop = () => {
    if (ownSteps > 0) { ownSteps--; return; }
    open.pop()?.();
  };
  const listen = () => { if (!listening) { win.addEventListener('popstate', onPop); listening = true; } };
  try {
    // The page opened on a drawer's leftover entry: one step back, counted as ours so no drawer takes it for Back.
    if (isDrawerEntry(win.history.state)) { listen(); win.history.back(); ownSteps++; }
  } catch { /* refused: the entry stays, which costs one extra Back press */ }
  return function hold(onBack: () => void): () => void {
    try {
      listen();
      // A drawer entry that is current with no drawer open (Forward onto a closed drawer's old entry) is used again.
      // Not while another drawer is open, which needs that entry for itself, and not while one of our own steps back
      // is still on its way: that step would take this drawer's entry with it.
      const entry = { [DRAWER_ENTRY]: ++entries };
      if (isDrawerEntry(win.history.state) && ownSteps === 0 && open.length === 0) win.history.replaceState(entry, '');
      else win.history.pushState(entry, '');
    } catch {
      return () => {};
    }
    open.push(onBack);
    return () => {
      const at = open.indexOf(onBack);
      if (at < 0) return; // Back closed it: its entry is already gone
      open.splice(at, 1);
      try {
        // Only while a drawer's entry is the current one. If the app has moved on, a step back would undo that.
        if (!isDrawerEntry(win.history.state)) return;
        ownSteps++;
        win.history.back();
      } catch { /* refused: the entry stays, which costs one extra Back press */ }
    };
  };
}
