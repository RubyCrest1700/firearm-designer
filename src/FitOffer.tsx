import { useEffect, useRef, useState } from 'react';
import { awarenessFor } from './awareness';
import { OUT_OF_STOCK_LABEL, bestOffer, estimateNote, isLiveOutOfStock, money, noPriceNote, priceText, type Owned } from './engine';
import type { Fit } from './makeFit';
import { YOU_OWN_IT, yourOwn } from './partsList';
import { estimatedOf, totalOf, unpricedOf } from './store';
import { isPlural } from './text';
import type { Build, Part, Platform, Slot } from './types';
import { LegalNotice, datedPriceLabel, issueClass, issueLabel } from './ui';

/** Owner-approved wording (2026-12-21). */
export const clearLabel = (parts: number) => `Clear Conflicts by Changing ${parts} Other Part${parts === 1 ? '' : 's'}`;
/** Owner-approved wording (2026-12-21). */
export const MAKE_CHANGES_LABEL = 'Make These Changes';
/** Owner-approved wording (2026-12-21). */
export const FIT_RULES_NOTE = 'Checked against our fit rules only. Confirm fit with the makers before you buy.';
/** Owner-approved wording (2026-12-21). `more`: dollars above the total now (below it when negative), or null when a part has no price to compare. */
export const newTotalText = (total: number, more: number | null, toBuy: boolean) =>
  `New total${toBuy ? ' to buy' : ''} ${money(total)}${more === null ? '' : more === 0 ? ', same as now' : `, ${money(Math.abs(more))} ${more > 0 ? 'more' : 'less'} than now`}`;
/** Owner-approved wording (2026-12-21). */
export const modelText = (name: string) => `Model: ${name}`;
/** Owner-approved wording (2026-12-21). */
export const headsUpText = (titles: string[]) => `Heads Up: ${titles.join(', ')}`;
/** Owner-approved wording (2026-12-21). A slot name that is a plural takes the words its row in the parts list has: "isn't" would read wrong after "sights". */
export const ownPartText = (slot: Slot) => (isPlural(slot.name) ? `${yourOwn(slot)} (not in our list, so its fit isn't checked)` : `${yourOwn(slot)} isn't in our list, so its fit isn't checked.`);

/** What runs the searches, so the tests can hand in a stand-in. `afterDraw` and `later` each return what cancels them. */
export interface FitClock { now: () => number; afterDraw: (run: () => void) => () => void; later: (run: () => void) => () => void }
const pageClock: FitClock = {
  now: () => performance.now(),
  // The frame's own callback runs before it is painted, so the work waits for the task after it.
  afterDraw: (run) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => { timer = setTimeout(run); });
    return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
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
  if (answer) return <FitRow option={option} fit={answer} {...row} />;
  return answer === undefined || keptFor === view ? <div className="fit-room" ref={room} /> : null;
}

interface FitRowProps {
  platform: Platform; build: Build; owned: Owned; option: Part; fit: Fit;
  /** The id of the option's name, which describes both buttons to a screen reader. */
  nameId: string;
  onApply: (fit: Fit) => void;
}

/** The row on the card, and under it, once opened, everything the fix would change. */
export function FitRow(props: FitRowProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="compare fit-row" aria-expanded={open} aria-describedby={props.nameId} onClick={() => setOpen(!open)}>
        <span>{clearLabel(props.fit.changes.length)}</span>
        <span className="chev" aria-hidden="true">{open ? '−' : '+'}</span>
      </button>
      {open && <FitDetails {...props} />}
    </>
  );
}

/** A part in a change line: its name, FFL when serialized, and in brackets its price with its label, or that it's owned. */
function LinePart({ part, own }: { part: Part; own?: boolean }) {
  const offer = bestOffer(part);
  const label = offer && datedPriceLabel(offer);
  return (
    <>
      {part.brand} {part.name}{part.serialized && <> <span className="ffl">FFL</span></>}{' ('}
      {own ? YOU_OWN_IT : !offer ? '—' : <>{priceText(offer)}{label ? `, ${label}` : isLiveOutOfStock(offer) && <>, <span className="oos">{OUT_OF_STOCK_LABEL}</span></>}</>})
    </>
  );
}

export function FitDetails({ platform, build, owned, option, fit, nameId, onApply }: FitRowProps) {
  // Picking the option drops its slot's owned mark, as Add to Build does.
  const but = (marks: Set<string>) => new Set([...marks].filter((s) => s !== option.slot));
  const left: Owned = { owned: but(owned.owned), other: but(owned.other) };
  const total = totalOf(platform, fit.build, left.owned);
  const unpriced = unpricedOf(platform, fit.build, left.owned);
  const more = unpriced || unpricedOf(platform, build, owned.owned) ? null : Math.round((total - totalOf(platform, build, owned.owned)) * 100) / 100;
  const notes = [estimateNote(estimatedOf(platform, fit.build, left.owned)), noPriceNote(unpriced)].filter(Boolean);
  // What the build says now is left out. A note about the law is shown whole, and again when its reason changes.
  const had = awarenessFor(platform, build);
  const aware = awarenessFor(platform, fit.build);
  const law = aware.filter((a) => /\blaw\b/.test(a.message) && !had.some((h) => h.message === a.message && h.basis === a.basis));
  const titles = aware.filter((a) => !/\blaw\b/.test(a.message) && !had.some((h) => h.title === a.title)).map((a) => a.title);
  const model = platform.modelOf?.(fit.build)?.name;
  const slotOf = (id: string) => platform.slots.find((s) => s.id === id)!;
  return (
    <div className="fit-details">
      <ul className="fit-lines">
        {[{ slot: option.slot, from: build[option.slot], to: option }, ...fit.changes].map(({ slot, from, to }) => (
          /** Owner-approved wording (2026-12-21). */
          <li key={slot}><b>{slotOf(slot).name}:</b> {from ? <>swap <LinePart part={from} own={owned.owned.has(slot)} /> for </> : owned.other.has(slot) ? <>swap {yourOwn(slotOf(slot))} ({YOU_OWN_IT}) for </> : 'add '}<LinePart part={to} /></li>
        ))}
      </ul>
      <p><b>{newTotalText(total, more, left.owned.size + left.other.size > 0)}</b></p>
      {notes.map((n) => <p key={n} className="dim">{n}</p>)}
      {fit.newChecks.length + law.length > 0 && (
        <ul className="issues">
          {fit.newChecks.map((i, n) => <li key={n} className={issueClass('issue', i)}><span className="issue-tag">{issueLabel(i)}</span><span>{i.message}</span></li>)}
          {law.map((a) => (
            <li key={a.message} className={'issue aware ' + a.level}>
              <span className="issue-tag">{a.level === 'caution' ? 'Caution' : 'Note'}</span>
              <span><b>{a.title}.</b> {a.message}<span className="aware-basis">{a.basis}</span></span>
            </li>
          ))}
        </ul>
      )}
      {titles.length > 0 && <p>{headsUpText(titles)}</p>}
      {model && model !== platform.modelOf?.(build)?.name && <p>{modelText(model)}</p>}
      {platform.slots.filter((s) => left.other.has(s.id)).map((s) => <p key={s.id}>{ownPartText(s)}</p>)}
      <LegalNotice issues={fit.issues} />
      <p className="dim">{FIT_RULES_NOTE}</p>
      <button type="button" className="btn primary fit-apply" aria-describedby={nameId} onClick={() => onApply(fit)}>{MAKE_CHANGES_LABEL}</button>
    </div>
  );
}
