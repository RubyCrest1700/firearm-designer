import { useEffect, useRef, useState } from 'react';
import { loadWithRetry } from './drawings';
import type { FitRowProps } from './FitDetails';
import type { Fit } from './makeFit';
import type { Part } from './types';

type FitCode = typeof import('./FitDetails');
let loaded: FitCode | null = null;
let loading: Promise<FitCode | null> | null = null;
/** The search and what it draws, downloaded once. Null when that fails: the picker then has no offers, and the next one tries again. */
export const loadFitCode = () => (loading ??= loadWithRetry(() => import('./FitDetails')).then((code) => { if (!code) loading = null; return (loaded = code); }));
/** The search, once it's here. The queue starts only then. */
export const findFit: FitCode['findFit'] = (...of) => loaded!.findFit(...of);

/** What runs the searches, so the tests can hand in a stand-in. `afterDraw` and `later` each return what cancels them. */
export interface FitClock { now: () => number; afterDraw: (run: () => void) => () => void; later: (run: () => void) => () => void }
const pageClock: FitClock = {
  now: () => performance.now(),
  // The frame's own callback runs before it is painted, so the work waits for the task after it, and for its code.
  afterDraw: (run) => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = () => { if (!stopped) timer = setTimeout(run); };
    const frame = requestAnimationFrame(() => { timer = setTimeout(() => void loadFitCode().then((code) => code && start())); });
    return () => { stopped = true; cancelAnimationFrame(frame); clearTimeout(timer); };
  },
  later: (run) => { const timer = setTimeout(run); return () => clearTimeout(timer); },
};
/** How long the searches run before they let the page draw and answer a press. */
export const FIT_SLICE_MS = 8;

/** The answers for one picker and one build. A build that changes gets a new queue, so an old answer can't reach it. */
export interface FitQueue {
  /** null: no fix to offer. Nothing under a part's id: not searched yet. */
  answers: ReadonlyMap<string, Fit | null>;
  /** Calls `tell` when the part's answer comes. Returns what stops that. */
  watch: (id: string, tell: (fit: Fit | null) => void) => () => void;
  /** Searches these parts in order, skipping those answered, from after the next draw. Returns what stops it. */
  run: (parts: readonly Part[]) => () => void;
}

export function createFitQueue(find: (option: Part) => Fit | null, clock: FitClock = pageClock): FitQueue {
  const answers = new Map<string, Fit | null>();
  const watchers = new Map<string, (fit: Fit | null) => void>();
  return {
    answers,
    watch: (id, tell) => { watchers.set(id, tell); return () => { if (watchers.get(id) === tell) watchers.delete(id); }; },
    run: (parts) => {
      const left = parts.filter((p) => !answers.has(p.id));
      if (!left.length) return () => {};
      const slice = () => {
        const until = clock.now() + FIT_SLICE_MS;
        const done: Part[] = [];
        do {
          const part = left.shift()!;
          answers.set(part.id, find(part));
          done.push(part);
        } while (left.length && clock.now() < until);
        // Told together at the end, so the cards measure where they are before any of them changes.
        for (const p of done) watchers.get(p.id)?.(answers.get(p.id)!);
        if (left.length) stop = clock.later(slice);
      };
      let stop = clock.afterDraw(slice);
      return () => stop();
    },
  };
}

/** How far under the drawer's bottom edge a card's empty room must be to close up: more than a fast scroll covers before the page hears of it. */
const OUT_OF_SIGHT = 300;
export const outOfSight = (room: Pick<HTMLElement, 'closest' | 'getBoundingClientRect'> | null) => {
  const drawer = room?.closest('.drawer');
  return !!room && !!drawer && room.getBoundingClientRect().top > drawer.getBoundingClientRect().bottom + OUT_OF_SIGHT;
};

/**
 * The offer at the bottom of a conflicting option, once the search has found one. Until then the card holds an empty
 * room of the row's own height, so the row arrives without moving anything, in any browser. When there's no fix the room
 * closes only where the visitor can't see it, below the screen; elsewhere it stays until they change the list (`view`).
 */
export function FitOffer({ queue, view, option, ...row }: { queue: FitQueue; view: string } & Omit<FitRowProps, 'fit'>) {
  const [answer, setAnswer] = useState(() => queue.answers.get(option.id));
  /** The list as it was when this card had to keep its empty room. */
  const [keptFor, setKeptFor] = useState<string | null>(null);
  const room = useRef<HTMLDivElement>(null);
  const seen = useRef(view);
  seen.current = view;
  useEffect(() => queue.watch(option.id, (fit) => {
    if (!fit && !outOfSight(room.current)) setKeptFor(seen.current);
    setAnswer(fit);
  }), [queue, option.id]);
  if (answer && loaded) return <loaded.FitRow option={option} fit={answer} {...row} />;
  return answer === undefined || keptFor === view ? <div className="fit-room" ref={room} /> : null;
}
