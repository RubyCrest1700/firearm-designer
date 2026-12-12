import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ESTIMATE_LABEL, bestOffer, isEstimate, money, type Owned } from './engine';
import { findParts, isLink, type Found } from './find';
import { ownHint } from './BuilderPage';
import { titleCase } from './text';
import type { Build, Part, Platform } from './types';
import { focusById, titleId, useDrawer } from './ui';

/** The part type select under Not in Our List?, and the note under it saying which listed part a mark would replace. */
export const OWN_OTHER_SLOT_ID = 'own-other-slot';
export const OWN_OTHER_NOTE_ID = 'own-other-note';

/** What taking `part` out of the build for another one says, in the search results and under Not in Our List?. */
export const replacesText = (part: Part) => `Replaces the ${part.brand} ${part.name} in your build.`;

/**
 * "Parts I Own": search the catalog by what's on the box or paste a product link, then mark the part as owned.
 * Owned parts stay in the build and its fit checks but leave the total. A part we don't list can still be
 * marked as owned by slot; it fills the slot without a fit check.
 */
export function OwnedFinder({ platform, build, owned, onOwn, onToggleOwn, onOwnOther, onSwitch, onClose }: {
  platform: Platform; build: Build; owned: Owned; onOwn: (p: Part) => void; onToggleOwn: (p: Part) => void; onOwnOther: (slot: string) => void;
  onSwitch: (platformId: string) => void; onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [otherSlot, setOtherSlot] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  useDrawer(onClose, inputRef);
  const { here, elsewhere } = useMemo(() => findParts(query, platform), [query, platform]);
  const shown = here.slice(0, 30);
  const otherPlatforms = [...new Map(elsewhere.map((f) => [f.platform.id, f.platform])).values()];
  const ownedList = platform.slots.filter((s) => owned.owned.has(s.id) || owned.other.has(s.id));
  const searched = query.trim().length > 0;
  // Marking a slot as your own takes its listed part out of the build (owned or not); an empty or own slot loses nothing.
  const otherReplaces = otherSlot && !owned.other.has(otherSlot) ? build[otherSlot] : undefined;

  return createPortal(
    <div className="drawer-wrap">
      <div className="scrim" onClick={onClose} />
      <div className="drawer finder" role="dialog" aria-modal="true" aria-labelledby="finder-title">
        <header className="drawer-head">
          <div>
            <p className="kicker">{platform.name}</p>
            <h2 id="finder-title">Parts I Own</h2>
            <p className="drawer-hint">Upgrading a gun you already have? Find each part you own and we'll leave it out of the total. It still counts in every fit check.</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">×</button>
        </header>
        <label className="finder-search">
          <span className="sr">Search parts</span>
          <input ref={inputRef} type="search" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Brand, model, part number, or paste a product link" autoComplete="off" />
        </label>
        <p className="finder-tip">Try "Glock Gen3 slide", "Holosun 507", "Magpul MOE" or paste the link from the store where you bought it.</p>

        {searched ? (
          <ul className="finder-results">
            {shown.map((f) => <FoundRow key={f.part.id} f={f} build={build} owned={owned} onOwn={onOwn} onToggleOwn={onToggleOwn} />)}
            {here.length > shown.length && <li className="dim finder-more">{here.length - shown.length} more. Add a word to narrow it down.</li>}
            {here.length === 0 && (
              <li className="finder-empty">
                {isLink(query)
                  ? otherPlatforms.length ? <>That link is for a part we list on another build, not the {platform.name}.</> : <>We don't track that product page yet. Search by the part's name instead, or use "Not in Our List" below.</>
                  : <>No {platform.name} parts match "{query.trim()}".</>}
                {otherPlatforms.length > 0 && (
                  <span className="finder-elsewhere">
                    {isLink(query) ? 'It goes with the ' : 'It matches parts for '}{otherPlatforms.map((p, i) => (
                      <span key={p.id}>{i > 0 && (i === otherPlatforms.length - 1 ? ' and ' : ', ')}<button className="link" onClick={() => onSwitch(p.id)}>{p.name}</button></span>
                    ))}. Switch to that build to mark it.
                  </span>
                )}
              </li>
            )}
          </ul>
        ) : ownedList.length > 0 && (
          <section className="finder-owned">
            <h3 className="card-title">Marked as Owned</h3>
            <ul>
              {ownedList.map((s) => <li key={s.id}><span className="part-slot">{s.name}</span> {build[s.id] ? <><span className="brand-dim">{build[s.id]!.brand}</span> {build[s.id]!.name}</> : 'Your own part (not in our list)'}</li>)}
            </ul>
          </section>
        )}

        <section className="own-other">
          <h3 className="card-title">Not in Our List?</h3>
          <p>Pick the part type and we'll count it as one you own. We can't check its fit, so double-check it with the maker.</p>
          <div className="own-other-row">
            <label className="sr" htmlFor={OWN_OTHER_SLOT_ID}>Part type</label>
            <select id={OWN_OTHER_SLOT_ID} value={otherSlot} onChange={(e) => setOtherSlot(e.target.value)} aria-describedby={otherReplaces ? OWN_OTHER_NOTE_ID : undefined}>
              <option value="">Choose a part type</option>
              {platform.slots.map((s) => <option key={s.id} value={s.id}>{titleCase(s.name)}</option>)}
            </select>
            {/* The button turns disabled once pressed, so the focus goes to the select rather than to nothing. */}
            <button className="btn" disabled={!otherSlot} onClick={() => { onOwnOther(otherSlot); setOtherSlot(''); focusById(document, [OWN_OTHER_SLOT_ID]); }}>Mark as Owned</button>
          </div>
          {otherReplaces && <p className="row-issue" id={OWN_OTHER_NOTE_ID}>{replacesText(otherReplaces)}</p>}
        </section>
        <button className="btn primary wide" onClick={onClose}>Done</button>
      </div>
    </div>,
    document.body,
  );
}

/**
 * One search result. A part already marked as owned shows the builder row's Owned toggle (when given `onToggleOwn`), so a
 * wrong mark can be undone here. Owned or not, the control is a button in the same place, so React keeps the element
 * and keyboard focus stays on it when it turns.
 */
export function FoundRow({ f, build, owned, onOwn, onToggleOwn }: { f: Found; build: Build; owned: Owned; onOwn: (p: Part) => void; onToggleOwn?: (p: Part) => void }) {
  const { part, platform } = f;
  const slot = platform.slots.find((s) => s.id === part.slot)!;
  const inBuild = build[part.slot]?.id === part.id;
  const isOwned = inBuild && owned.owned.has(part.slot);
  const replaces = !inBuild && build[part.slot];
  const best = bestOffer(part);
  const toggle = isOwned && !!onToggleOwn;
  const nameId = titleId('found', part.id);
  const hintId = `${nameId}-hint`;
  return (
    <li className={'found' + (isOwned ? ' on' : '')}>
      <div className="found-body">
        <span className="part-slot">{slot.name}{f.byLink && <span className="opt">Exact Match</span>}</span>
        <span className="part-name"><span className="brand-dim">{part.brand}</span> {part.name}</span>
        <span className="found-specs">{part.specs.join(' · ')}{part.mpn ? ` · Part # ${part.mpn}` : ''}</span>
        {replaces && <span className="row-issue">{replacesText(replaces)}</span>}
      </div>
      <div className="found-act">
        {best && <span className="src">{money(best.price)} new{isEstimate(best) ? ` · ${ESTIMATE_LABEL}` : ''}</span>}
        {toggle ? <button className="own-btn on" aria-pressed={true} aria-describedby={`${nameId} ${hintId}`} onClick={() => onToggleOwn(part)} title={ownHint(true)}>✓ Owned</button>
          : isOwned ? <span className="own-btn on">✓ Owned</span>
          : <button className="btn primary" onClick={() => onOwn(part)}>I Own This</button>}
        {/* The part's name, then the tooltip's words, for a screen reader, as on the builder's row. Read only through the button. */}
        {toggle && <span className="sr" id={nameId} aria-hidden="true">{part.brand} {part.name}</span>}
        {toggle && <span className="sr" id={hintId} aria-hidden="true">{ownHint(true)}</span>}
      </div>
    </li>
  );
}
