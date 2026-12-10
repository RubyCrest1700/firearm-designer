import { useEffect, useState } from 'react';

// The link button on the builder, My Builds and Community cards. On a phone that can share, it opens the phone's
// share sheet with the same link Copy Link copies (owner decision 2026-12-10, option A). Nothing is sent to the site
// or kept: the link goes only where the visitor sends it.

export const COPY_LINK = 'Copy Link';
/** Owner-approved wording (2026-12-10). */
export const SEND_LINK = 'Send Link';

/**
 * A phone: the pointer is a finger and the screen is no wider than the site's phone and tablet layouts (979px).
 * Desktop browsers that can share, such as Edge on Windows or Safari on a Mac, don't match, so they keep copying.
 */
export const SEND_QUERY = '(pointer: coarse) and (max-width: 979px)';

/** The parts of the page this reads; tests hand in stand-ins. */
type LinkWindow = {
  navigator?: { share?: unknown };
  matchMedia?: (query: string) => { matches: boolean };
};

/** True on a phone that can share: the button says Send Link and opens the share sheet. Anywhere else, Copy Link. */
export function sendsLink(win: LinkWindow = globalThis as LinkWindow): boolean {
  return typeof win.navigator?.share === 'function' && typeof win.matchMedia === 'function' && win.matchMedia(SEND_QUERY).matches;
}

export const linkLabel = (send: boolean) => (send ? SEND_LINK : COPY_LINK);

/**
 * On a phone that can share, opens the share sheet with the link. True when that dealt with it: the link was
 * sent, the visitor closed the sheet (AbortError), or a second tap came while the sheet was still open
 * (InvalidStateError), and nothing more happens. False when the link should be copied instead: not a phone that
 * can share, or the share was refused or failed. Share is called before anything is awaited, so it stays inside
 * the tap that asked for it.
 */
export async function linkSent(url: string, win: LinkWindow = globalThis as LinkWindow): Promise<boolean> {
  if (!sendsLink(win)) return false;
  try {
    await (win.navigator as { share: (data: { url: string }) => Promise<void> }).share({ url });
    return true;
  } catch (e) {
    const name = (e as { name?: unknown } | null)?.name;
    return name === 'AbortError' || name === 'InvalidStateError';
  }
}

/** The link button's label, right from the first draw, and again whenever the screen changes. */
export function useLinkLabel() {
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
}
