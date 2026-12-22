import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { PLATFORMS } from './data';
import { buyUrl, retailerName, storeLinkText } from './data/retailers';
import { OUT_OF_STOCK_LABEL, TOTAL_EXCLUDES, bestOffer, encodeMount, estimateNote, estimatedCount, isEstimate, isLiveOutOfStock, money, noPriceNote, ownedOf, placementOf, presetSelection, baseSelection, singleRetailerCarts, stockedRange, toBuild, totalNotes, unpricedCount, type Owned, type RetailerCart, type Selection } from './engine';
import { CONFIRM_PRICE_NOTE, COPY_BY_HAND_LABEL, COPY_PARTS_LABEL, WHERE_TO_BUY_TITLE, buyRows, notListedLine, partsListText } from './partsList';
import type { Offer } from './types';
import type { RegionState } from './Blueprint';
import { Blueprint, useDrawings } from './drawings';
import { buildStatus, missingCount, missingText, nextPartLabel, nextRequired, partsCountText, statesFor } from './status';
import { TIER_LABEL, estimatedOf, savedRows, totalOf, unpricedOf, type SavedBuild, type SavedRow } from './store';
import { type CommunityBuild } from './community';
import { awarenessFor, type Aware } from './awareness';
import { buildWeight, formatWeight } from './weight';
import { MOVABLE, SIDE_LABEL, fromReceiverText, mountsFor, railLength, type Resolved } from './data/addons';
import { titleCase, withArticle } from './text';
import { CLEARED_TEXT, UNSAVED_MARK, applyFit, changedText, markedOwnText, removedText, sameSelection, slotPutBack, startedOverText, switchedText, unsavedEdits } from './draft';
import type { Build, Issue, Part, Platform, Side, Slot, Tier } from './types';
import { GuideLinks } from './GuideLinks';
import type { Fit } from './makeFit';
import { OwnedFinder } from './OwnedFinder';
import { Picker } from './Picker';
import { useLinkLabel } from './sendLink';
import { scrollBehavior } from './nav';
import { ChangeChip, FitTag, SinceSavedChip, datedPriceLabel, fitWord, LegalNotice, NewTabArrow, NewTabNote, PHONE_QUERY, PlatformMenu, SUMMARY_LEGAL_ID, TOAST_CLOSE, focusById, issueClass, issueLabel, legalOnly, titleId, useFocusLater, useMedia } from './ui';

export function BuilderPage({ platformId, startPart, setPlatformId, selection, setSelection, startOver, openSaved, savedNames, communityOpen, onSave, onShare, onCopyLink, onBuyClick, onBrowseFeatured, onCompare, onCopyParts, shareLink, onSlotUndo, onFitUndo }: {
  platformId: string; startPart: Part | null; setPlatformId: (id: string) => void; selection: Selection; setSelection: (s: Selection) => void;
  /**
   * Replaces the whole build, leaving the saved or community build it came from: the next save is a new build.
   * `said` is the Undo toast's words, shown when the replace lost a build.
   */
  startOver: (s: Selection, said: string) => void;
  openSaved: SavedBuild | null; communityOpen: CommunityBuild | null; onSave: (name: string, asNew: boolean) => void;
  /** The names of every saved build, handed to the summary's Save form. */
  savedNames?: readonly string[];
  onShare: (name: string, note: string) => Promise<void>; onCopyLink: () => void; onBuyClick: () => void; onBrowseFeatured: () => void;
  onCompare: () => void;
  /** Copies the parts list as text; false when the browser won't, and the summary then shows the text. */
  onCopyParts?: (text: string) => Promise<boolean>;
  /** The build's share link, the one Copy Link gives; the copied parts list ends with it. */
  shareLink?: () => string;
  /**
   * A part was just removed from a slot, or the slot marked as the builder's own: shows an Undo toast with `said` that
   * puts back that slot as it was in `before` (its part, rail position and owned mark). Asked in the same press as the change.
   */
  onSlotUndo?: (said: string, slot: string, before: Selection) => void;
  /** The same for the picker's Make These Changes: every slot in `slots` goes back at once. The first is the option's own. */
  onFitUndo?: (said: string, slots: string[], before: Selection) => void;
}) {
  const [openSlot, setOpenSlot] = useState<string | null>(startPart?.slot ?? null);
  /** The slot whose picker a Compatibility button opened, for focus to come back to when it closes (returnFromFix). */
  const fixFor = useRef<string | null>(null);
  const openFromFix = (id: string) => { fixFor.current = id; setOpenSlot(id); };
  // Runs after the picker's own clean-up (useDrawer), which gives focus back to the button if it's still there.
  useEffect(() => {
    if (openSlot !== null || !fixFor.current) return;
    const slot = fixFor.current;
    fixFor.current = null;
    returnFromFix(document, slot);
  }, [openSlot]);
  /** The slot of the option Make These Changes just put in. Its row takes the focus when closing the picker left it on nothing. */
  const fitted = useRef<string | null>(null);
  useEffect(() => {
    if (openSlot !== null || !fitted.current) return;
    const row = document.getElementById(rowOpenId(fitted.current));
    fitted.current = null;
    if (!document.activeElement || document.activeElement === document.body) row?.focus({ preventScroll: true });
  }, [openSlot]);
  const [finding, setFinding] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [zoom, setZoom] = useState(false);
  /** Phones: whether the Start Over button's starter builds are showing. */
  const [startOpen, setStartOpen] = useState(false);
  const startButton = useRef<HTMLButtonElement>(null);
  const phone = useMedia(PHONE_QUERY);
  const canvasRef = useRef<HTMLDivElement>(null);
  const platform = PLATFORMS.find((p) => p.id === platformId) ?? PLATFORMS[0];
  // Zooming in on a phone widens the drawing; start the view on its middle.
  useEffect(() => {
    const el = canvasRef.current;
    if (el) el.scrollLeft = zoom ? (el.scrollWidth - el.clientWidth) / 2 : 0;
  }, [zoom, platformId]);
  const build = toBuild(platform, selection);
  const place = placementOf(selection);
  const owned = ownedOf(selection);
  const { issues, states } = statesFor(platform, build, place, owned.other);
  const drawings = useDrawings();
  const spec = drawings ? drawings.sceneFor(platform, build, place).spec : '';
  const railLen = railLength(build, platform.id === 'ar10');
  const mounts = platform.family === 'Rifle' ? mountsFor(build, place, railLen) : {};
  /**
   * Moves a light, laser or grip. A move that leaves it where it already sits (its side picked again, or a drag that
   * snaps back to its spot, its default spot included) writes nothing, so an open saved build isn't marked as changed.
   */
  const setMount = (slot: string, side: Side, at: number) => {
    const next = { ...selection, ['@' + slot]: encodeMount(side, at) };
    const now = mounts[slot];
    const after = mountsFor(build, placementOf(next), railLen)[slot];
    if (now && after && now.side === after.side && now.at === after.at) return;
    setSelection(next);
  };
  const status = buildStatus(platform, build, issues, owned.other);
  const next = nextRequired(platform, build, owned.other);
  const total = totalOf(platform, build, owned.owned);
  const noPrice = noPriceNote(unpricedOf(platform, build, owned.owned));
  const estimates = estimateNote(estimatedOf(platform, build, owned.owned));
  // While a saved build of this builder is open, its parts' rows show the change since it was saved (My Builds' figures).
  const sinceSaved = openSaved && openSaved.platform === platform.id ? savedRows(openSaved) : undefined;
  const ownsSome = owned.owned.size + owned.other.size > 0;
  const chosen = platform.slots.filter((s) => build[s.id] || owned.other.has(s.id)).length;
  // The Start Over choices close when the build is cleared or the platform changes, so they aren't standing open on the next build.
  useEffect(() => setStartOpen(false), [platformId, chosen === 0]);
  const rifle = platform.family === 'Rifle';
  const weight = buildWeight(platform, build);
  const weightTitle = `Unloaded, as built (not counting the case or holster). ${weight.estimated ? `${weight.estimated} of ${weight.counted} part weights are estimates.` : 'All part weights are listed figures.'}`;
  const openSlotObj = platform.slots.find((s) => s.id === openSlot);
  // A builder with models (the double-stack 9mm Glocks): the model the chosen parts make, and the model the
  // starter builds and part lists follow (the one made, else the last one picked, else the default).
  const [modelPick, setModelPick] = useState<Record<string, string>>({});
  const made = platform.modelOf?.(build);
  const model = platform.models?.find((m) => m.id === (made?.id ?? modelPick[platform.id])) ?? platform.models?.find((m) => m.presets === platform.presets);
  const starter = model ? { ...platform, presets: model.presets, base: model.base } : platform;
  const baseNote = rifle ? 'Base is a plain rifle: standard parts, no sights or optic.' : 'Base is the factory gun as it comes in the box.';

  /** Puts a part in its slot; `own` marks it as one the builder already has. */
  const choose = (slot: string, partId: string, own = false) => {
    const next = { ...selection, [slot]: partId };
    if (own) next['+' + slot] = 'own'; else delete next['+' + slot];
    setSelection(next);
    setOpenSlot(null);
  };
  /** The picker's Make These Changes: the option and the other parts that clear its conflicts, in one write with one Undo. */
  const makeFit = (option: Part, fit: Fit) => {
    const next = applyFit(platform, selection, option, fit);
    if (!next) return;
    setSelection(next);
    onFitUndo?.(changedText(platform.slots.find((s) => s.id === option.slot)?.name ?? option.slot, fit.changes.length), [option.slot, ...fit.changes.map((c) => c.slot)], selection);
    fitted.current = option.slot;
    setOpenSlot(null);
  };
  /** Writes a change to one slot and, when it changed that slot, asks for an Undo toast (onSlotUndo) that puts the slot back. */
  const changeSlot = (slot: string, next: Selection, said: (slotName: string) => string) => {
    setSelection(next);
    if (!sameSelection(slotPutBack(next, selection, slot), next)) onSlotUndo?.(said(platform.slots.find((s) => s.id === slot)?.name ?? slot), slot, selection);
  };
  const remove = (slot: string) => { const next = { ...selection }; delete next[slot]; delete next['@' + slot]; delete next['+' + slot]; changeSlot(slot, next, removedText); };
  const toggleOwn = (slot: string) => {
    const next = { ...selection };
    if (next['+' + slot]) delete next['+' + slot]; else next['+' + slot] = 'own';
    setSelection(next);
  };
  /**
   * Fills a slot with the builder's own part that isn't in our catalog. `undoable`: the picker's Use My Own, which offers
   * Undo. Parts I Own's Mark as Owned doesn't: its drawer stays open over the page, so the toast would be out of reach.
   */
  const ownOther = (slot: string, undoable = false) => {
    const next = { ...selection, ['+' + slot]: 'other' };
    delete next[slot]; delete next['@' + slot];
    if (undoable) changeSlot(slot, next, markedOwnText); else setSelection(next);
    setOpenSlot(null);
  };

  return (
    <>
      <div className="wrap builder">
        <div className="builder-head">
          <p className="kicker">{communityOpen ? <>Community Build · {communityOpen.name}</> : openSaved ? <>My Builds · {openSaved.name}{unsavedEdits(openSaved, selection) && <> {UNSAVED_MARK}</>}</> : <>{platform.family} Build · {platform.maker}</>}</p>
          <div className="title-row">
            <h1>Build Your {platform.name}</h1>
            <PlatformMenu current={platform} onPick={(id) => { setPlatformId(id); setOpenSlot(null); }} />
          </div>
          <p className="lede">{platform.blurb}</p>
          {platform.models && (
            <div className="model-row" role="group" aria-label="Model">
              <span className="tb-label">Model</span>
              {platform.models.map((m) => (
                <button key={m.id} className={'chip' + (made?.id === m.id ? ' on' : '')} aria-pressed={made?.id === m.id} title={`${m.name}: ${m.blurb}`}
                  onClick={() => { setModelPick({ ...modelPick, [platform.id]: m.id }); startOver(baseSelection({ ...platform, presets: m.presets, base: m.base }), switchedText(m.short)); setOpenSlot(null); }}>
                  {m.short}
                </button>
              ))}
              {made && !made.id && <span className="model-made">{made.name}</span>}
            </div>
          )}
        </div>

        <div className="workbench">
          <div className="wb-center">
            <div className={'bp-toolbar' + (chosen > 0 ? ' has-build' : '') + (startOpen ? ' open' : '')} role="toolbar" aria-label="Build actions">
              <span className="tb-label">{chosen === 0 ? 'Start From' : 'Start Over From'}</span>
              {/* Phones, once the build has a part: the starter builds fold away behind this one button (styles.css). Wider screens never show it. */}
              {chosen > 0 && (
                <button ref={startButton} type="button" className="chip start-over" aria-expanded={startOpen} aria-controls={START_MENU_ID} onClick={() => setStartOpen(!startOpen)}>
                  {START_OVER_LABEL}
                  <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" /></svg>
                </button>
              )}
              {/* A choice closes the list, which hides the chip that was pressed: the focus goes to the Start Over button
                  instead of falling to the top of the page (and the Undo toast can hand it back there). Wider screens
                  have no such button to take it, so the pressed chip keeps it. */}
              <div className="start-menu" id={START_MENU_ID} onClick={() => { setStartOpen(false); startButton.current?.focus({ preventScroll: true }); }}>
              <button className="chip" title={baseNote} onClick={() => { startOver(baseSelection(starter), startedOverText('Base')); setOpenSlot(null); }}>
                Base{model ? ` ${model.short}` : ''} <ChipTotal platform={platform} sel={baseSelection(starter)} />
              </button>
              {(['budget', 'value', 'premium'] as Tier[]).map((t) => {
                const sel = presetSelection(starter, t);
                const optic = opticTag(platform.parts.find((p) => p.id === sel.optic));
                return (
                  <button key={t} className="chip" onClick={() => { startOver(sel, startedOverText(TIER_LABEL[t])); setOpenSlot(null); }}>
                    {TIER_LABEL[t]}{model ? ` ${model.short}` : ''} <ChipTotal platform={platform} sel={sel} />
                    {optic && <> <span className="chip-tag">{optic}</span></>}
                  </button>
                );
              })}
              <button className="chip" onClick={onBrowseFeatured}>Community Builds</button>
              <p className="tb-note">{baseNote} Budget, Best Value and Premium are builds from our parts list.</p>
              </div>
              <button className="chip chip-own" onClick={() => setFinding(true)}>Parts I Own</button>
              {chosen > 0 && <button className="chip chip-clear" onClick={() => { startOver({}, CLEARED_TEXT); setOpenSlot(null); }}>Clear Build</button>}
            </div>
            <figure className="blueprint">
              <div className="bp-strip">
                <span>DWG FD-{platform.id.toUpperCase()} · Side Elevation</span>
                <button className="bp-zoom" aria-pressed={zoom} onClick={() => setZoom(!zoom)}>{zoom ? 'Fit Drawing' : 'Zoom In'}</button>
                <span className="bp-legend" aria-hidden="true">
                  <span className="lg lg-sel">Selected</span>
                  <span className="lg lg-hid">Internal</span>
                  <span className="lg lg-emp">Empty</span>
                  <span className="lg lg-err">Conflict</span>
                  <span className="lg lg-warn">Check</span>
                </span>
              </div>
              <div className={'bp-canvas' + (zoom ? ' zoomed ' + platform.family.toLowerCase() : '')} ref={canvasRef}>
                <Blueprint platform={platform} build={build} place={place} states={states} active={hover ?? openSlot} onPick={setOpenSlot} onHover={setHover}
                  onMove={(slot, at) => setMount(slot, mounts[slot]?.side ?? MOVABLE[slot].side, at)} bigCallouts={phone}
                  fitWords={drawnFitWords(platform, issues, states, owned.other)} />
              </div>
              <figcaption className="title-block">
                <div>{platform.models ? <><span>Model</span><b>{made?.name ?? '—'}</b></> : <><span>Platform</span><b>{platform.name}</b></>}</div>
                <div><span>Spec</span><b>{spec}</b></div>
                <div><span>Parts</span><b>{partsCountText(platform, build, owned.other)}</b></div>
                <div><span>Status</span><b className={'tb-' + status.cls}>{status.text}</b></div>
                <div><span>Weight</span><b title={weightTitle}>{chosen ? `${weight.estimated ? '≈ ' : ''}${formatWeight(weight.oz, rifle)}` : '—'}</b></div>
                <div><span>{ownsSome ? 'To Buy' : 'Total'}</span><b title={totalNotes(estimates, noPrice) || undefined}>{money(total)}</b></div>
              </figcaption>
            </figure>
            <p className="hint">{zoom ? 'Zoomed in. Swipe the drawing sideways to see the rest, or tap a part to change it. ' : ''}{chosen === 0 ? 'Blank build. Pick parts from the list or click any part on the drawing, or start from a ready-made build above.' : Object.keys(mounts).length ? 'Select any part to change it. Drag a light, laser or grip along the rail to move it; pick its side in the parts list. Parts on the left side show as dashed lines.' : 'Select any part on the drawing or in the list to change it. The drawing updates with every part you choose.'}</p>
          </div>
          <PartsList platform={platform} build={build} issues={issues} states={states} hover={hover} onHover={setHover} onOpen={setOpenSlot} onRemove={remove}
            mounts={mounts} onMount={setMount} owned={owned} onToggleOwn={toggleOwn} onBuyClick={onBuyClick} sinceSaved={sinceSaved} />
          <Summary
            key={platform.id}
            platform={platform} build={build} issues={issues} aware={awarenessFor(platform, build)} states={states} status={status} total={total}
            owned={owned} openSaved={openSaved} onSave={onSave} onShare={onShare} onCopyLink={onCopyLink} onOpen={setOpenSlot} onFix={openFromFix} onCompare={onCompare}
            onFindOwned={() => setFinding(true)} onBuyClick={onBuyClick} onCopyParts={onCopyParts} shareLink={shareLink} next={next}
            savedNames={savedNames}
          />
        </div>
      </div>

      <Dock total={total} status={status} toBuy={ownsSome} noPrice={noPrice} estimates={estimates} next={next} onNext={setOpenSlot} legal={issues.some((i) => i.legal)} fix={issues.some((i) => i.severity === 'error')} />

      {openSlotObj && (
        <Picker
          key={platform.id + openSlotObj.id}
          platform={platform}
          slot={openSlotObj}
          focusId={startPart?.slot === openSlotObj.id ? startPart.id : undefined}
          number={platform.slots.indexOf(openSlotObj) + 1}
          model={model}
          build={build}
          place={place}
          other={owned.other}
          owned={owned}
          onFit={makeFit}
          selectedId={build[openSlotObj.id]?.id}
          ownsSelected={owned.owned.has(openSlotObj.id)}
          onChoose={(id, own) => choose(openSlotObj.id, id, own)}
          onToggleOwn={() => toggleOwn(openSlotObj.id)}
          onOwnOther={() => ownOther(openSlotObj.id, true)}
          onRemove={build[openSlotObj.id] && !openSlotObj.required ? () => { remove(openSlotObj.id); setOpenSlot(null); } : undefined}
          onClose={() => setOpenSlot(null)}
          onBuyClick={onBuyClick}
        />
      )}

      {finding && (
        <OwnedFinder platform={platform} build={build} owned={owned}
          onOwn={(part) => choose(part.slot, part.id, true)}
          onToggleOwn={(part) => toggleOwn(part.slot)}
          onOwnOther={ownOther}
          onSwitch={(id) => { setPlatformId(id); setOpenSlot(null); }}
          onClose={() => setFinding(false)} />
      )}
    </>
  );
}

/** Owner-approved wording (2026-12-12). The name a new save is offered: `base`, or when a saved build already has it, `base` with the lowest free number from 2 ("My AR-15 build 2"). Case and surrounding spaces are ignored when comparing. */
export function freeBuildName(base: string, taken: readonly string[]): string {
  const key = (s: string) => s.trim().toLowerCase();
  const used = new Set(taken.map(key));
  if (!used.has(key(base))) return base;
  let n = 2;
  while (used.has(key(`${base} ${n}`))) n++;
  return `${base} ${n}`;
}

/** Owner-approved wording (2026-11-27). The phone button that opens the starter builds once the build has a part. */
export const START_OVER_LABEL = 'Start Over';
/** The id of the starter builds the Start Over button shows and hides. */
const START_MENU_ID = 'start-menu';

/**
 * The button that opens the picker for the next required part still missing ("Next: choose a barrel"), in the
 * summary under the status line and in the phone's bottom bar. Nothing when no required part is missing.
 */
export function NextPart({ slot, onOpen }: { slot?: Slot | null; onOpen?: (slotId: string) => void }) {
  if (!slot) return null;
  return <button type="button" className="btn next-part" onClick={() => onOpen?.(slot.id)}>{nextPartLabel(slot)}</button>;
}

/** A starter build's total on its chip, with notes when some of its prices are estimates or some of its parts have no price. */
export function ChipTotal({ platform, sel }: { platform: Platform; sel: Selection }) {
  const build = toBuild(platform, sel);
  const note = noPriceNote(unpricedOf(platform, build));
  const estimates = estimateNote(estimatedOf(platform, build));
  return <><span className="chip-amt">{money(totalOf(platform, build))}</span>{estimates && <> <span className="chip-tag">{estimates}</span></>}{note && <> <span className="chip-tag">{note}</span></>}</>;
}

/** The tag on a starter build's chip saying what optic it comes with, if any. */
function opticTag(optic?: Part) {
  if (!optic) return null;
  return optic.attrs.kind === 'lpvo' || optic.attrs.kind === 'scope' ? 'Scope' : 'Red Dot';
}

/**
 * A store's name as a link to the part there: its product page when we have one, else the store's search for the
 * part (buyUrl), read "Search <store>" then (storeLinkText), marked and counted like the picker's retailer links, and
 * ending with the screen-reader-only new-tab words. A store we can't link shows as plain text. A cart passes the
 * part's name as children, which shows instead. These are plain links to the store, not affiliate links.
 */
export function StoreLink({ offer, part, onBuyClick, children }: { offer: Offer; part: Part; onBuyClick?: () => void; children?: ReactNode }) {
  const href = buyUrl(offer, `${part.brand} ${part.name}`);
  const text = children ?? storeLinkText(offer, retailerName(offer.retailer));
  return href ? <a href={href} target="_blank" rel="sponsored noopener" onClick={onBuyClick}>{text}<NewTabArrow /><NewTabNote /></a> : <>{text}</>;
}

/**
 * "· " and OUT_OF_STOCK_LABEL after a live price the store marked as not in stock (isLiveOutOfStock), in the picker's
 * red (.oos), the same in the parts list and the Where to Buy card; nothing for any other price. Words, so it isn't
 * shown by colour alone.
 */
export function OutOfStockTag({ offer }: { offer: Offer }) {
  return isLiveOutOfStock(offer) ? <>{'\u00a0· '}<span className="oos">{OUT_OF_STOCK_LABEL}</span></> : null;
}

/** The FFL tag on a serialized part, the same in the parts list, the Where to Buy card and an opened one-store cart. */
function FflTag({ part }: { part: Part }) {
  return part.serialized ? <span className="ffl" title="Serialized: ships to an FFL">FFL</span> : null;
}

/** What an opened one-store cart shows: each part the store carries, linked to it there, and the slots it leaves out. */
export function CartParts({ platform, cart, onBuyClick }: { platform: Platform; cart: RetailerCart; onBuyClick?: () => void }) {
  const missing = notListedLine(platform, cart.missing);
  return (
    <>
      <ul className="cart-parts">
        {cart.items.map(({ part, offer }) => {
          const label = datedPriceLabel(offer);
          return (
            <li key={part.id}>
              <span className="buy-slot">{platform.slots.find((s) => s.id === part.slot)?.name ?? part.slot}:</span>{' '}
              <StoreLink offer={offer} part={part} onBuyClick={onBuyClick}>{part.brand} {part.name}</StoreLink><FflTag part={part} />{' '}
              <span className="amt">{money(offer.price)}</span>{label ? `\u00a0· ${label}` : ''}
            </li>
          );
        })}
      </ul>
      {missing && <p className="cart-missing">{missing}</p>}
    </>
  );
}

/** The id of the field that holds the parts list when the browser won't copy it. */
const PARTS_TEXT_ID = 'parts-text';

/** The parts list in a field to copy by hand, shown when the browser refuses to copy it. */
export function PartsTextBox({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <div className="parts-text">
      <label htmlFor={PARTS_TEXT_ID}>{COPY_BY_HAND_LABEL}</label>
      <textarea id={PARTS_TEXT_ID} readOnly rows={text.split('\n').length} value={text} onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className="btn" onClick={onClose}>{TOAST_CLOSE}</button>
    </div>
  );
}

function groupSlots(slots: Slot[]): [string, Slot[]][] {
  const m = new Map<string, Slot[]>();
  for (const s of slots) m.set(s.group, [...(m.get(s.group) ?? []), s]);
  return [...m.entries()];
}

/** The issues a slot's row lists: a note under its first slot only, anything else under every slot it names. */
const slotIssues = (issues: Issue[], slotId: string) => issues.filter((i) => i.severity === 'info' ? i.slots[0] === slotId : i.slots.includes(slotId));

/**
 * The word each drawn part's name ends with, for a screen reader: its row's fit tag word (Conflict, Check or Legal),
 * for the slots that don't simply fit. A part of the builder's own that isn't in our list (`other`) has no fit tag.
 */
export function drawnFitWords(platform: Platform, issues: Issue[], states: Record<string, RegionState>, other: Set<string>): Record<string, string> {
  const words: Record<string, string> = {};
  for (const slot of platform.slots) {
    const state = states[slot.id];
    if (other.has(slot.id) || (state !== 'warn' && state !== 'error')) continue;
    words[slot.id] = fitWord(state, legalOnly(slotIssues(issues, slot.id)));
  }
  return words;
}

/** A row's I Own This tooltip: what pressing it does now. */
export const ownHint = (own: boolean) => (own ? "Count this part's price in the total again" : 'Already have this part? It stays in the fit checks but leaves the total.');
/** The id of the row's hidden copy of that tooltip, which describes the button with the part's name. */
export const ownHintId = (slotId: string) => `${titleId('row', slotId)}-hint`;

export function PartsList({ platform, build, issues, states, hover, onHover, onOpen, onRemove, mounts, onMount, owned, onToggleOwn, onBuyClick, sinceSaved }: {
  platform: Platform; build: Build; issues: Issue[]; states: Record<string, RegionState>; hover: string | null;
  onHover: (s: string | null) => void; onOpen: (s: string) => void; onRemove: (s: string) => void;
  mounts: Record<string, Resolved>; onMount: (slot: string, side: Side, at: number) => void;
  owned: Owned; onToggleOwn: (s: string) => void; onBuyClick?: () => void;
  /** The open saved build's parts by slot (savedRows): their rows show the change since saving instead of the 30-day one. */
  sinceSaved?: Record<string, SavedRow>;
}) {
  return (
    <section className="card parts" aria-label="Parts list">
      <div className="parts-head" aria-hidden="true">
        <span>#</span><span>Component</span><span className="r">Best Price</span><span className="r">Fit</span>
      </div>
      {groupSlots(platform.slots).map(([group, slots]) => (
        <div className="parts-group" key={group}>
          <h2 className="parts-group-title">{group}</h2>
          <ol className="parts-rows">
            {slots.map((slot) => {
              const part = build[slot.id];
              const offer = part && bestOffer(part);
              // Joined to the store name below by a non-breaking space, so a wrapped row never starts with the dot.
              const label = offer ? datedPriceLabel(offer) : '';
              const own = owned.owned.has(slot.id);
              const other = owned.other.has(slot.id);
              const rowIssues = slotIssues(issues, slot.id);
              // A part the open saved build was saved with, and moved enough since: its change since saving in place of the 30-day one.
              const since = part && sinceSaved?.[slot.id]?.id === part.id ? sinceSaved[slot.id].change : undefined;
              return (
                <li key={slot.id} className={'part-row ' + (other ? 'other' : states[slot.id]) + (own ? ' owned' : '') + (hover === slot.id ? ' hover' : '')}
                  onMouseEnter={() => onHover(slot.id)} onMouseLeave={() => onHover(null)}>
                  <span className="part-no">{platform.slots.indexOf(slot) + 1}</span>
                  <button className="part-main" id={rowOpenId(slot.id)} onClick={() => onOpen(slot.id)}>
                    <span className="part-slot">{slot.name}{!slot.required && <span className="opt">Optional</span>}</span>
                    {part ? (
                      <span className="part-name picked"><span className="part-text" id={titleId('row', slot.id)}><span className="brand-dim">{part.brand}</span> {part.name}</span><FflTag part={part} /><span className="sr">. Change</span></span>
                    ) : other ? (
                      <span className="part-name">Your own {slot.name.toLowerCase()} <span className="brand-dim">(not in our list, so its fit isn't checked)</span></span>
                    ) : (
                      <span className="part-name choose">{slot.required ? `Choose ${withArticle(slot.name)}` : 'Add one'} →</span>
                    )}
                    {rowIssues.map((i, k) => <span key={k} className={issueClass('row-issue', i)}>{i.message}</span>)}
                  </button>
                  <span className="part-price">
                    {other ? <span className="src owned-note">You Own It</span>
                      : own && offer ? <><s className="amt dim">{money(offer.price)}</s><span className="src owned-note">You Own It</span></>
                      : offer ? <><span className="amt">{money(offer.price)}</span><span className="src">{part && <StoreLink offer={offer} part={part} onBuyClick={onBuyClick} />}{label ? `\u00a0· ${label}` : ''}<OutOfStockTag offer={offer} /></span>{part && (since ? <SinceSavedChip was={since.was} now={since.now} /> : <ChangeChip part={part} />)}</> : <span className="amt dim">—</span>}
                    {part && (<>
                      <button className={'own-btn' + (own ? ' on' : '')} aria-pressed={own} aria-describedby={`${titleId('row', slot.id)} ${ownHintId(slot.id)}`} onClick={() => onToggleOwn(slot.id)}
                        title={ownHint(own)}>
                        {own ? '✓ Owned' : 'I Own This'}
                      </button>
                      {/* The same words as the button's tooltip, for a screen reader (a description replaces the tooltip there). Read only through the button. */}
                      <span className="sr" id={ownHintId(slot.id)} aria-hidden="true">{ownHint(own)}</span>
                    </>)}
                  </span>
                  <span className="part-fit">
                    {other ? <span className="fit-tag empty">Not Checked</span> : <FitTag state={states[slot.id]} legal={legalOnly(rowIssues)} />}
                    {(part || other) && !slot.required && <button className="x" onClick={() => onRemove(slot.id)} aria-label={`Remove ${slot.name}`} title="Remove">×</button>}
                  </span>
                  {/* Phones: shows that the row opens the picker. A picture of the row's own button, so a tap on it does the same and screen readers skip it. */}
                  <span className="part-chev" aria-hidden="true" onClick={() => onOpen(slot.id)}>›</span>
                  {mounts[slot.id] && <MountControl slot={slot} m={mounts[slot.id]} onMount={(side, at) => onMount(slot.id, side, at)} />}
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </section>
  );
}

// While required parts are missing, these words follow "unloaded" on the weight line (in place of the rifle's bare weight).
/** Owner-approved wording (2026-12-12). */
export const weightSoFar = (missing: number) => `so far (${missingText(missing)})`;
// And the parts and retailers line under the total ends " · 3 required parts missing".
/** Owner-approved wording (2026-12-12). */
export const totalMissing = (missing: number) => ` · ${missingText(missing)}`;

/** `missing`: required parts still missing. While any are, the line gives the chosen parts' weight and that count, without the rifle's bare weight. */
function WeightLine({ platform, build, missing }: { platform: Platform; build: Build; missing: number }) {
  const rifle = platform.family === 'Rifle';
  const w = buildWeight(platform, build);
  const bare = buildWeight(platform, build, true);
  return (
    <p className="weight-line">
      <b>{w.estimated ? 'About ' : ''}{formatWeight(w.oz, rifle)}</b> unloaded{missing ? ` ${weightSoFar(missing)}` : rifle && bare.oz < w.oz ? `, ${formatWeight(bare.oz, rifle)} without optic, magazine and add-ons` : ''}.
      {w.estimated > 0 && <span className="dim"> {w.estimated === w.counted ? 'Part weights are estimates' : `${w.estimated} of ${w.counted} part weights are estimates`} until we confirm the makers' listings.</span>}
    </p>
  );
}

/** The id of the line under a disabled Share to Community button (in the summary) that says why it can't be used. */
const SHARE_REASON_ID = 'share-reason';

/** The summary's Save, Copy Parts List and Share to Community buttons: focus goes back to them when their form or box closes. */
export const SAVE_BUTTON_ID = 'summary-save';
export const COPY_PARTS_ID = 'summary-copy-parts';
export const SHARE_BUTTON_ID = 'summary-share';
/** The Share form's Build Name field, where focus goes when sharing fails. */
export const SHARE_NAME_ID = 'share-name';

/**
 * Whether Share's answer may still move the focus: it is on nothing (the page's body), or still in the Share form
 * (found by its Build Name field). Anywhere else, the visitor has moved on while it was sending.
 */
export function shareFocusFree(doc: Pick<Document, 'activeElement' | 'body' | 'getElementById'>) {
  const at = doc.activeElement;
  if (!at || at === doc.body) return true;
  const form = doc.getElementById(SHARE_NAME_ID)?.closest('form');
  return !!form && form.contains(at);
}

/**
 * Runs Share and says what the summary does next: `ok` closes the form, otherwise `error` is the message it shows.
 * `focus` is the id that takes the focus once that is drawn (Share to Community, or the Build Name field after a
 * failure), or null when the visitor moved the focus elsewhere while it was sending.
 */
export async function shareAnswer(run: () => Promise<void>, doc: Pick<Document, 'activeElement' | 'body' | 'getElementById'>): Promise<{ ok: boolean; error: string; focus: string | null }> {
  let ok = true;
  let error = '';
  try { await run(); } catch (e) { ok = false; error = (e as Error).message; }
  return { ok, error, focus: shareFocusFree(doc) ? (ok ? SHARE_BUTTON_ID : SHARE_NAME_ID) : null };
}

/** Side and rail position for a light, laser or grip. Dragging it on the drawing does the same. */
function MountControl({ slot, m, onMount }: { slot: Slot; m: Resolved; onMount: (side: Side, at: number) => void }) {
  const sides = MOVABLE[slot.id].sides;
  return (
    <div className="mount-ctl">
      {sides.length > 1 && (
        <div className="segctl small" role="group" aria-label={`${slot.name} side`}>
          {sides.map((sd) => (
            <button key={sd} aria-pressed={m.side === sd} className={m.side === sd ? 'on' : ''} onClick={() => onMount(sd, m.at)}>{SIDE_LABEL[sd]}</button>
          ))}
        </div>
      )}
      {m.fits && (
        <label className="mount-pos">
          <input type="range" min={m.min} max={m.max} step={m.step} value={m.at} aria-label={`${slot.name} distance from the receiver`} aria-valuetext={fromReceiverText(m.at)}
            onChange={(e) => onMount(m.side, Number(e.target.value))} />
          <span>{m.at.toFixed(1)}" from receiver</span>
        </label>
      )}
    </div>
  );
}

export function Summary({ platform, build, issues, aware, states, status, total, owned, openSaved, savedNames = [], onSave, onShare, onCopyLink, onOpen, onFix, onCompare, onFindOwned, onBuyClick, onCopyParts, shareLink, next }: {
  platform: Platform; build: Build; issues: Issue[]; aware: Aware[]; states: Record<string, RegionState>; status: { cls: string; text: string; complete: boolean }; total: number;
  owned: Owned; openSaved: SavedBuild | null; onSave: (name: string, asNew: boolean) => void; onShare: (name: string, note: string) => Promise<void>;
  /** The names of every saved build, so a new save is offered one not already used. */
  savedNames?: readonly string[];
  onCopyLink: () => void; onOpen: (s: string) => void; onCompare: () => void; onFindOwned: () => void;
  /** A Compatibility item's Change or Add button: opens that slot's picker (onOpen when not given). */
  onFix?: (s: string) => void;
  onBuyClick?: () => void; onCopyParts?: (text: string) => Promise<boolean>; shareLink?: () => string;
  /** The next required part still missing, if any: a button under the status line opens its picker. */
  next?: Slot | null;
}) {
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [sharing, setSharing] = useState(false);
  const [note, setNote] = useState('');
  const [shareError, setShareError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const linkText = useLinkLabel();
  // A part that isn't in our catalog can't go on the Community page, where every part has to be checkable.
  const canShare = status.complete && owned.other.size === 0;
  /** Why not, shown under the disabled Share button and as its tooltip. */
  const shareReason = owned.other.size ? 'Choose a listed part for every slot to share it' : 'Finish the build and fix any conflicts to share it';
  const all = platform.slots.map((s) => build[s.id]).filter((p): p is Part => !!p);
  const chosen = all.filter((p) => !owned.owned.has(p.slot));
  const ownedParts = all.filter((p) => owned.owned.has(p.slot));
  const ownedCount = ownedParts.length + owned.other.size;
  const ownedWorth = ownedParts.reduce((sum, p) => sum + (bestOffer(p)?.price ?? 0), 0);
  // The copied list names owned parts too (owner, 2026-12-14), so it can be copied once anything is chosen or owned.
  const canCopy = chosen.length > 0 || ownedCount > 0;
  // The saving the total line shows against each part's highest price, from live prices only: a part with an estimate
  // among its prices is left out, as the picker's Save Up to leaves it out (owner's rule, 2026-12-08).
  const below = chosen.filter((p) => !p.offers.some(isEstimate)).reduce((sum, p) => sum + stockedRange(p)[1] - stockedRange(p)[0], 0);
  // A part with no price has no retailer, so it isn't counted as one.
  const retailers = new Set(chosen.map((p) => bestOffer(p)?.retailer).filter(Boolean)).size;
  const noPrice = noPriceNote(unpricedCount(chosen));
  const estimates = estimateNote(estimatedCount(chosen));
  const carts = singleRetailerCarts(chosen).slice(0, 4);
  // Required parts still missing, counted as the status line counts them.
  const missing = missingCount(platform, build, owned.other);
  const [openCart, setOpenCart] = useState<string | null>(null);
  /** Whether the parts list is shown as text for copying by hand. It follows the build while it's up. */
  const [partsShown, setPartsShown] = useState(false);
  const partsText = () => partsListText(platform, build, owned, issues, shareLink?.());
  const copyParts = async () => setPartsShown(!(await onCopyParts?.(partsText())));
  // Closing a form or the copy box removes what held the focus, so it goes back to the button that opened it.
  const focusLater = useFocusLater();
  const closeParts = () => { setPartsShown(false); focusLater([COPY_PARTS_ID]); };
  const [dollars, cents] = money(total).split('.');

  // Name new builds after the model when the builder covers several ("My Glock 19 build").
  const defaultName = `My ${platform.modelOf?.(build)?.name ?? platform.name} build`;
  // A new save skips names already in My Builds, so their cards can be told apart; Share keeps the plain name.
  const startSave = () => { setName(openSaved?.name ?? freeBuildName(defaultName, savedNames)); setSaving(true); };
  const submit = (asNew: boolean) => { if (name.trim()) { onSave(name.trim(), asNew); setSaving(false); focusLater([SAVE_BUTTON_ID]); } };
  const cancelSave = () => { setSaving(false); focusLater([SAVE_BUTTON_ID]); };
  const startShare = () => { setName(openSaved?.name ?? defaultName); setNote(''); setShareError(null); setSharing(true); setSaving(false); };
  const submitShare = async () => {
    if (name.trim().length < 3) { setShareError('Give the build a name of at least 3 characters.'); return; }
    setBusy(true);
    try {
      const answer = await shareAnswer(() => onShare(name.trim(), note.trim()), document);
      if (answer.ok) setSharing(false); else setShareError(answer.error);
      if (answer.focus) focusLater([answer.focus]);
    } finally { setBusy(false); }
  };
  const cancelShare = () => { setSharing(false); focusLater([SHARE_BUTTON_ID]); };

  return (
    <aside className="summary" id="summary" aria-label="Build summary">
      <section className="card total-card">
        <h2 className="kicker">{ownedCount ? 'Left to Buy at Best Prices' : 'Build Total at Best Prices'}</h2>
        <p className="total"><span>{dollars}</span><small>.{cents}</small></p>
        <p className="total-sub">
          {chosen.length} part{chosen.length === 1 ? '' : 's'}{ownedCount ? ' to buy' : ''} from {retailers} retailer{retailers === 1 ? '' : 's'}
          {below > 0 && <> · {money(below)} below the highest prices</>}
          {estimates && <> · <span className="est-note">{estimates}</span></>}
          {noPrice && <> · <span className="no-price">{noPrice}</span></>}
          {missing > 0 && totalMissing(missing)}
        </p>
        <p className="total-sub">{TOTAL_EXCLUDES}</p>
        {ownedCount > 0 && (
          <p className="owned-line">
            You already own {ownedCount} part{ownedCount === 1 ? '' : 's'}{ownedWorth > 0 && <>, about {money(ownedWorth)} at today's prices</>}. {ownedCount === 1 ? "It's" : "They're"} left out of the total but still checked for fit{owned.other.size ? ', except parts that aren\'t in our list' : ''}.
          </p>
        )}
        {all.length > 0 && <WeightLine platform={platform} build={build} missing={missing} />}
        <div className="segments" aria-hidden="true">
          {platform.slots.map((s) => (
            <button key={s.id} tabIndex={-1} className={'seg ' + states[s.id] + (s.required ? '' : ' optional')} title={s.name} onClick={() => onOpen(s.id)} />
          ))}
        </div>
        <p className={'status ' + status.cls}>{status.text}</p>
        <NextPart slot={next} onOpen={onOpen} />
        <LegalNotice issues={issues} id={SUMMARY_LEGAL_ID} />

        {sharing ? (
          <form className="save-form" onSubmit={(e) => { e.preventDefault(); void submitShare(); }}>
            <label htmlFor="share-name">Build Name</label>
            <input id={SHARE_NAME_ID} value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={60} />
            <label htmlFor="share-note">What's It For? <span className="dim">(Optional)</span></label>
            <textarea id="share-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={280} rows={3} placeholder="Daily carry, competition, home defense…" />
            <p className="form-note">Shared builds are public on the Community page. Just the name, note and parts list are shared.</p>
            {shareError && <p className="form-error" role="alert">{shareError}</p>}
            <div className="save-actions">
              <button type="submit" className="btn primary" disabled={busy}>{busy ? 'Sharing…' : 'Share Build'}</button>
              <button type="button" className="btn ghost" onClick={cancelShare}>Cancel</button>
            </div>
          </form>
        ) : saving ? (
          <form className="save-form" onSubmit={(e) => { e.preventDefault(); submit(!openSaved); }}>
            <label htmlFor="build-name">Build Name</label>
            <input id="build-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={60} required />
            <div className="save-actions">
              {openSaved ? (
                <>
                  <button type="submit" className="btn primary">Update Saved Build</button>
                  <button type="button" className="btn" onClick={() => submit(true)}>Save as New</button>
                </>
              ) : <button type="submit" className="btn primary">Save Build</button>}
              <button type="button" className="btn ghost" onClick={cancelSave}>Cancel</button>
            </div>
          </form>
        ) : (
          <div className="total-actions">
            <button id={SAVE_BUTTON_ID} className="btn primary" onClick={startSave}>{openSaved ? 'Save Changes' : 'Save Build'}</button>
            <button id={COPY_PARTS_ID} className="btn" onClick={() => void copyParts()} disabled={!canCopy}>{COPY_PARTS_LABEL}</button>
            <button className="btn" onClick={onCopyLink}>{linkText}</button>
            <button id={SHARE_BUTTON_ID} className="btn wide-row" onClick={startShare} disabled={!canShare} title={canShare ? 'Post this build to the Community page' : shareReason} aria-describedby={canShare ? undefined : SHARE_REASON_ID}>
              Share to Community
            </button>
            {/* The reason as words on the page: a tooltip on a disabled button can't be read on a phone or by keyboard. */}
            {!canShare && <p className="form-note share-reason" id={SHARE_REASON_ID}>{shareReason}</p>}
            <button className="btn ghost" onClick={onCompare} disabled={all.length === 0 && owned.other.size === 0}>Compare</button>
            <button className="btn ghost" onClick={onFindOwned}>Parts I Own</button>
          </div>
        )}
        {partsShown && canCopy && <PartsTextBox text={partsText()} onClose={closeParts} />}
      </section>

      {issues.length > 0 && (
        <section className="card" id={SUMMARY_COMPAT_ID} tabIndex={-1} aria-labelledby={`${SUMMARY_COMPAT_ID}-title`}>
          <h2 className="card-title" id={`${SUMMARY_COMPAT_ID}-title`}>Compatibility</h2>
          <ul className="issues">
            {issues.map((i, n) => {
              const fixes = fixSlots(platform, build, owned, i);
              // Each button names its slot; the issue's text tells two "Change Barrel" buttons apart.
              const textId = `${SUMMARY_COMPAT_ID}-${n}`;
              return (
                <li key={n} className={issueClass('issue', i)}><span className="issue-tag">{issueLabel(i)}</span>
                  {fixes.length ? (
                    <span><span id={textId}>{i.message}</span><span className="issue-fixes">{fixes.map((f) => (
                      <button key={f.slot.id} type="button" className="chip" aria-describedby={textId} onClick={() => (onFix ?? onOpen)(f.slot.id)}>{f.label}</button>
                    ))}</span></span>
                  ) : <span>{i.message}</span>}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {aware.length > 0 && (
        <section className="card">
          <h2 className="card-title">Heads Up</h2>
          <p className="card-note">Things to know about this build. None of them stop it from working.</p>
          <ul className="issues">
            {aware.map((a, n) => (
              <li key={n} className={'issue aware ' + a.level}>
                <span className="issue-tag">{a.level === 'caution' ? 'Caution' : 'Note'}</span>
                <span>
                  <b>{a.title}.</b> {a.message}
                  <span className="aware-basis">
                    {a.basis}
                    {a.source && <> · <a href={a.source.url} target="_blank" rel="noopener noreferrer">{a.source.label}<NewTabNote /></a></>}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {chosen.length > 0 && <section className="card where-to-buy">
        <h2 className="card-title">{WHERE_TO_BUY_TITLE}</h2>
        <ul className="buy-rows">
          {buyRows(platform, build, owned).map(({ slot, part, offer }) => {
            const label = offer ? datedPriceLabel(offer) : '';
            return (
              <li key={slot.id}>
                <span className="buy-slot">{slot.name}:</span><FflTag part={part} />{' '}
                {offer ? <><span className="amt">{money(offer.price)}</span> at <StoreLink offer={offer} part={part} onBuyClick={onBuyClick} />{label ? `\u00a0· ${label}` : ''}<OutOfStockTag offer={offer} /></> : <span className="amt dim">—</span>}
              </li>
            );
          })}
        </ul>
        {noPrice && <p className="buy-note no-price">{noPrice}</p>}
        <p className="buy-note">{CONFIRM_PRICE_NOTE}</p>
      </section>}

      {carts.length > 0 && <section className="card">
        <h2 className="card-title">Buy It All from One Store</h2>
        {/** Owner-approved wording (2026-10-31, revised the same day to say what the cart actually leaves out). */}
        <p className="card-note">Fewer shipments can beat a lower parts total. Leaves out parts the store doesn't list or that are marked out of stock. Estimates are included and marked.</p>
        <table className="carts">
          <tbody>
            {carts.map((c) => {
              const open = openCart === c.retailer;
              return (
                <Fragment key={c.retailer}>
                  <tr>
                    <td>
                      <button className="cart-toggle" aria-expanded={open} onClick={() => setOpenCart(open ? null : c.retailer)}>
                        {retailerName(c.retailer)}{c.estimates > 0 && <small className="to-buy"> Includes estimates</small>}<span className="chev" aria-hidden="true">{open ? '−' : '+'}</span>
                      </button>
                    </td>
                    <td className="num dim">{c.carried} of {chosen.length}</td>
                    <td className="num">{money(c.total)}</td>
                  </tr>
                  {open && <tr className="cart-detail"><td colSpan={3}><CartParts platform={platform} cart={c} onBuyClick={onBuyClick} /></td></tr>}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </section>}

      <GuideLinks platformId={platform.id} modelId={platform.modelOf?.(build)?.id} />
    </aside>
  );
}

/** Owner-approved wording (2026-12-11). */
export const FIX_CHANGE_LABEL = 'Change';
/** Owner-approved wording (2026-12-11). */
export const FIX_ADD_LABEL = 'Add';
/** Owner-approved wording (2026-12-11). */
export const FIX_BADGE_LABEL = 'Fix';

/** The summary's Compatibility card: the dock's Fix badge scrolls to it and focuses it. */
export const SUMMARY_COMPAT_ID = 'summary-compat';

/**
 * The slots a Compatibility item offers to change, in the issue's own order and at most two: "Change <slot>" for a
 * filled slot (the builder's own unlisted part counts), "Add <slot>" for an empty one. Conflicts and Checks only:
 * legal points get none (a Change button beside a legal notice reads as advice), and neither do notes.
 */
export function fixSlots(platform: Platform, build: Build, owned: Owned, issue: Issue): { slot: Slot; label: string }[] {
  if (issue.legal || issue.severity === 'info') return [];
  const filled = (slot: Slot) => !!build[slot.id] || owned.other.has(slot.id);
  let slots = [...new Set(issue.slots)].map((id) => platform.slots.find((s) => s.id === id)).filter((s): s is Slot => !!s);
  // Past two, the empty slots first (the missing part is often the fix, as with an MOS slide's plate), the rest in order.
  if (slots.length > 2) slots = [...slots.filter((s) => !filled(s)), ...slots.filter(filled)];
  return slots.slice(0, 2).map((slot) => ({ slot, label: `${filled(slot) ? FIX_CHANGE_LABEL : FIX_ADD_LABEL} ${titleCase(slot.name)}` }));
}

/** The id of a slot's row button in the parts list, for focus to come back to. */
export const rowOpenId = (slotId: string) => `row-open-${slotId}`;

/**
 * After a picker a Compatibility button opened has closed: if focus is on nothing (the button went with the problem it
 * fixed), it goes to the Compatibility card if that's still there, else to the slot's row in the parts list.
 */
export function returnFromFix(doc: Pick<Document, 'activeElement' | 'body' | 'getElementById'>, slotId: string) {
  if (doc.activeElement && doc.activeElement !== doc.body) return;
  focusById(doc, [SUMMARY_COMPAT_ID, rowOpenId(slotId)]);
}

/** Scroll the element with this id to the middle of the screen and move focus to it, so a screen reader reads it next. */
function toCard(id: string, doc: Pick<Document, 'getElementById'>) {
  const el = doc.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
  el.focus({ preventScroll: true });
}

/** Scroll to the summary's Legal notice and move focus to it, so a screen reader reads it next. */
export function toLegalNotice(doc: Pick<Document, 'getElementById'> = document) {
  toCard(SUMMARY_LEGAL_ID, doc);
}

/** Scroll to the summary's Compatibility card and move focus to it (the dock's Fix badge). */
export function toCompatibility(doc: Pick<Document, 'getElementById'> = document) {
  toCard(SUMMARY_COMPAT_ID, doc);
}

/** The CSS variable holding the phone bottom bar's drawn height, so the toast can sit just above it (styles.css `.toast`). */
export const DOCK_HEIGHT_VAR = '--dock-h';

type DockWindow = {
  ResizeObserver?: new (onResize: () => void) => { observe(target: Element): void; disconnect(): void };
  addEventListener(type: 'resize', listener: () => void): void;
  removeEventListener(type: 'resize', listener: () => void): void;
};

/**
 * Keeps DOCK_HEIGHT_VAR on the page root at the bar's drawn height (its home-bar padding included), following it as its
 * rows wrap or appear (the window's resize where ResizeObserver is missing). The returned cleanup stops that and removes
 * the variable, so a page without the bar gives the toast no offset for it.
 */
export function trackDockHeight(
  el: Element,
  root: { style: Pick<CSSStyleDeclaration, 'setProperty' | 'removeProperty'> } = document.documentElement,
  win: DockWindow = window,
) {
  const measure = () => root.style.setProperty(DOCK_HEIGHT_VAR, Math.ceil(el.getBoundingClientRect().height) + 'px');
  measure();
  let stop: () => void;
  if (win.ResizeObserver) {
    const watch = new win.ResizeObserver(measure);
    watch.observe(el);
    stop = () => watch.disconnect();
  } else {
    win.addEventListener('resize', measure);
    stop = () => win.removeEventListener('resize', measure);
  }
  return () => { stop(); root.style.removeProperty(DOCK_HEIGHT_VAR); };
}

/**
 * The phone's bottom bar. `legal`: the build has a Legal notice, so a small badge leads to it in the summary.
 * `next`: the next required part still missing, if any; its button (on a row of its own) opens that part's picker.
 * `fix`: the build has a conflict, so a Fix badge (before the Legal one) leads to the summary's Compatibility card.
 */
export function Dock({ total, status, toBuy, noPrice, estimates = '', legal, fix, next, onNext }: {
  total: number; status: { cls: string; text: string }; toBuy: boolean; noPrice: string; estimates?: string; legal: boolean;
  fix?: boolean; next?: Slot | null; onNext?: (slotId: string) => void;
}) {
  const toSummary = () => document.getElementById('summary')?.scrollIntoView({ behavior: scrollBehavior() });
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => (bar.current ? trackDockHeight(bar.current) : undefined), []);
  return (
    <div className="dock" ref={bar} role="region" aria-label="Build total">
      <div>
        <div className="dock-total"><span className="dock-lead">{money(total)}{toBuy && <small> to buy</small>}{(estimates || noPrice) && <small> ·</small>}</span>{estimates && <> <small className="dock-note">{estimates}{noPrice && ' ·'}</small></>}{noPrice && <> <small className="dock-note">{noPrice}</small></>}</div>
        <p className={'status ' + status.cls}>{status.text}{fix && <> <button className="dock-fix" aria-controls={SUMMARY_COMPAT_ID} aria-describedby={`${SUMMARY_COMPAT_ID}-title`} onClick={() => toCompatibility()}>{FIX_BADGE_LABEL}</button></>}{legal && <> <button className="dock-legal" aria-label="Legal notice: see the summary" aria-controls={SUMMARY_LEGAL_ID} onClick={() => toLegalNotice()}>Legal</button></>}</p>
      </div>
      <button className="btn" onClick={toSummary}>Summary</button>
      <NextPart slot={next} onOpen={onNext} />
    </div>
  );
}

/* ------------------------------------------------------------------ picker */
