// The drawings are the biggest part of the site's code, so they load in their own file. The download starts
// as soon as the page does, but the rest of the page shows without waiting for it; each drawing appears
// when the file arrives, in a placeholder the same size so nothing jumps. The pre-built home page
// (scripts/prerender-home.tsx) has the same placeholders, so React can take it over as it is.
import { memo, startTransition, useEffect, useRef, useState, type ComponentProps, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { sameBuild, samePlace, sameRecord } from './drawingKey';

type Drawings = typeof import('./Blueprint');
let loaded: Drawings | null = null;

/**
 * What `load` brings, asking once more after a short wait if the first try fails (a dropped connection while the
 * file downloads). Null when both tries fail: it never throws and never asks a third time.
 */
export async function loadWithRetry<T>(load: () => Promise<T>, waitMs = 2000): Promise<T | null> {
  try {
    return await load();
  } catch {
    await new Promise((done) => setTimeout(done, waitMs));
  }
  try {
    return await load();
  } catch (e) {
    console.error(e);
    return null;
  }
}

/** The drawing code, or null if it couldn't be downloaded: the placeholders then stay as they are. */
const loading = loadWithRetry(() => import('./Blueprint')).then((m) => (loaded = m));

type DrawingProps = ComponentProps<Drawings['Blueprint']>;

/**
 * Whether a drawing asked for again would come out the same, so it can be left as it is. A page builds the build, the
 * placements and the slot states afresh on every redraw, so those three are compared by what they hold (the very same
 * catalog parts in the same slots, the same placements, the same state per slot: drawingKey.ts). Everything else the
 * drawing is handed, now or in future, must be the very same thing, or the drawing is made again.
 */
export function sameDrawing(a: DrawingProps, b: DrawingProps): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof DrawingProps>;
  for (const k of keys) {
    const same = k === 'build' ? sameBuild(a.build, b.build)
      : k === 'place' ? samePlace(a.place, b.place)
      : k === 'states' ? sameRecord(a.states, b.states)
      : Object.is(a[k], b[k]);
    if (!same) return false;
  }
  return true;
}

/**
 * A drawing on the page. When a card, Compare or the home page is drawn again for some other reason (a vote, a letter
 * typed in a name, a toast), a drawing whose build hasn't changed is left alone (`sameDrawing`).
 */
export const Blueprint = memo(function Blueprint(props: DrawingProps) {
  const drawings = useDrawings();
  if (drawings) return <drawings.Blueprint {...props} />;
  return <Placeholder platform={props.platform} compact={props.compact} />;
}, sameDrawing);

/** The empty box a drawing shows until it is drawn, hidden from screen readers. */
function Placeholder({ platform, compact, box }: Pick<DrawingProps, 'platform' | 'compact'> & { box?: Ref<SVGSVGElement> }) {
  // Same shape as the finished drawing: thumbnails fill their box; full drawings are 1000x486 (rifles) or 720x560.
  const view = compact ? undefined : platform.family === 'Rifle' ? '0 0 1000 486' : '0 0 720 560';
  return <svg ref={box} className={'bp bp-loading' + (compact ? ' bp-thumb' : '')} viewBox={view} aria-hidden="true" />;
}

/** How far from the screen a card's drawing is drawn: about a phone screen ahead, so it is there before it scrolls into view. */
export const NEAR_SCREEN = '600px';

/** What watchNear needs from the page: the window, or a stand-in in tests. */
interface Page {
  IntersectionObserver?: typeof IntersectionObserver;
  addEventListener(type: 'beforeprint', listener: () => void): void;
  removeEventListener(type: 'beforeprint', listener: () => void): void;
}

/**
 * Watches `el` until it comes within NEAR_SCREEN of the screen, or the page is about to print, then calls `near` once
 * (`printing` says which) and stops watching. Returns the function that stops watching sooner, or null where the
 * browser can't watch (no IntersectionObserver): the caller then draws at once.
 */
export function watchNear(el: Element, near: (printing: boolean) => void, page: Page = globalThis as unknown as Page): (() => void) | null {
  const Observer = page.IntersectionObserver;
  if (typeof Observer !== 'function') return null;
  let done = false;
  const stop = () => { done = true; seen.disconnect(); page.removeEventListener('beforeprint', print); };
  const reach = (printing: boolean) => { if (done) return; stop(); near(printing); };
  const print = () => reach(true);
  const seen = new Observer((entries) => { if (entries.some((e) => e.isIntersecting)) reach(false); }, { rootMargin: NEAR_SCREEN });
  seen.observe(el);
  page.addEventListener('beforeprint', print);
  return stop;
}

/**
 * A card's drawing, drawn only once the card comes near the screen (watchNear) and kept from then on. Until then it is
 * the placeholder the drawings show while they load, in the same box, so nothing moves. Where the browser can't watch
 * (no IntersectionObserver: these tests, old browsers) it draws at once, as every card did before. A page about to
 * print draws them all first, so no card prints empty.
 */
export function LazyBlueprint(props: DrawingProps) {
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

/** The drawing code once it has loaded, or null before then. */
export function useDrawings(): Drawings | null {
  const [m, setM] = useState(loaded);
  useEffect(() => {
    // As a transition, so drawing a page full of them is done in small steps and the page stays responsive.
    if (!m) void loading.then((d) => { if (d) startTransition(() => setM(d)); });
  }, [m]);
  return m;
}
