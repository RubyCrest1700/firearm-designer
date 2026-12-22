import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { SEARCH_WORD, buyUrl, isSearchLink, retailerName } from './data/retailers';
import { OUT_OF_STOCK_LABEL, bestOffer, candidateIssues, isEstimate, isLiveOutOfStock, listedParts, money, offersInStoreOrder, priceLabel, priceText, stockedRange, worst, type Owned } from './engine';
import type { RegionState } from './Blueprint';
import { FitOffer, createFitQueue, findFit } from './FitOffer';
import type { Fit } from './makeFit';
import { TIER_LABEL } from './store';
import { daysAgo, hasHistory, partSeries } from './data/history';
import { PriceChart } from './PriceChart';
import { isPlural, titleCase, withArticle } from './text';
import type { Build, Issue, Part, Placement, Platform, PlatformModel, Severity, Slot } from './types';
import { ChangeChip, FitTag, NewTabArrow, NewTabNote, datedPriceLabel, issueClass, legalOnly, offerAgeText, shortDate, titleId, useDrawer } from './ui';

type SortKey = 'fit' | 'price' | 'picks';
const SORT_KEYS: SortKey[] = ['fit', 'price', 'picks'];

/**
 * The picker's sort and "hide conflicts" choice, remembered from one slot's picker to the next for as long as the
 * page stays open in this tab. It is held in the page's memory and never written to the device, so a reload
 * starts again from Best Fit (the Privacy Policy lists what the site keeps on the device; this adds nothing to it).
 */
const remembered: { sort: SortKey; hideConflicts: boolean } = { sort: 'fit', hideConflicts: false };
/** What the next picker opens with (a copy). */
export const pickerChoice = () => ({ ...remembered });
/** Remembers a change to either choice. A sort that isn't one of the three is ignored. */
export function rememberPicker(change: { sort?: SortKey; hideConflicts?: boolean }) {
  if (change.sort !== undefined && SORT_KEYS.includes(change.sort)) remembered.sort = change.sort;
  if (change.hideConflicts !== undefined) remembered.hideConflicts = change.hideConflicts;
}

export function Picker({ platform, slot, focusId: focusProp, number, model, build, place, other, selectedId, ownsSelected, onChoose, onToggleOwn, onOwnOther, onRemove, onClose, onBuyClick, owned, onFit }: {
  /** `other`: slots holding the builder's own unlisted part, for the fit rules. */
  platform: Platform; slot: Slot; focusId?: string; number: number; model?: PlatformModel; build: Build; place: Placement; other?: ReadonlySet<string>; selectedId?: string; ownsSelected: boolean;
  onChoose: (id: string, own: boolean) => void; onToggleOwn: () => void; onOwnOther: () => void; onRemove?: () => void; onClose: () => void; onBuyClick: () => void;
  /** With both, a conflicting option offers the smallest set of other changes that clears every conflict (FitOffer.tsx). */
  owned?: Owned; onFit?: (option: Part, fit: Fit) => void;
}) {
  const [sort, setSort] = useState<SortKey>(() => pickerChoice().sort);
  const [hideConflicts, setHideConflicts] = useState(() => pickerChoice().hideConflicts);
  // A part opened from a home page price drop, or from a guide or platform page's Open in Builder link, is listed
  // first, with its prices open, even if it's for another model.
  const [focusId] = useState(focusProp);
  const [allModels, setAllModels] = useState(!!focusId && !!model?.parts && !model.parts(platform.parts.find((p) => p.id === focusId)!));
  const closeRef = useRef<HTMLButtonElement>(null);
  useDrawer(onClose, closeRef);

  // In a builder with models, the list starts with the current model's parts (frames, slides, barrels...).
  const inSlot = listedParts(platform, slot.id);
  const forModel = model?.parts ? inSlot.filter((p) => model.parts!(p) || p.id === selectedId) : inSlot;
  const all = (allModels ? inSlot : forModel).map((p) => {
    const iss = candidateIssues(platform, build, p, place, other);
    const best = bestOffer(p);
    return { part: p, issues: iss, sev: worst(iss) ?? ('ok' as const), price: best?.price ?? Infinity, soldOut: !!best && isLiveOutOfStock(best) };
  });
  // "Hide conflicts" never hides the part already in the build: on a phone the picker is the one place its
  // I Own This button is. Nor the part the picker was opened on, which the visitor came to see. So the box counts,
  // and hides, only the other parts that conflict.
  const conflicts = all.filter((c) => c.sev === 'error' && c.part.id !== selectedId && c.part.id !== focusId).length;
  const candidates = sortCandidates(all.filter((c) => !hideConflicts || c.sev !== 'error' || c.part.id === selectedId || c.part.id === focusId), sort, focusId, selectedId);

  // The offers are searched for after the list has drawn, top card first. A new build gets a new queue; the owned mark on
  // this picker's own slot, which can change while it's open, never matters to the search.
  const fitKey = onFit && owned ? JSON.stringify([Object.entries(build).map(([s, p]) => [s, p?.id]), place, [...owned.owned].filter((s) => s !== slot.id), [...owned.other]]) : '';
  const fits = useMemo(() => (owned && fitKey ? createFitQueue((option) => findFit(platform, build, place, owned, option)) : null), [platform, fitKey]);
  const view = `${sort} ${allModels} ${hideConflicts}`;
  useEffect(() => fits?.run(candidates.filter((c) => c.sev === 'error' && c.part.id !== selectedId).map((c) => c.part)), [fits, view]);

  return createPortal(
    <div className="drawer-wrap">
      <div className="scrim" onClick={onClose} />
      <div className="drawer" role="dialog" aria-modal="true" aria-labelledby="picker-title">
        <header className="drawer-head">
          <div>
            <p className="kicker">Item {number} · {platform.name}</p>
            <h2 id="picker-title">{titleCase(slot.name)}</h2>
            <p className="drawer-hint">{slot.hint}</p>
          </div>
          <button ref={closeRef} className="icon-btn" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="drawer-tools">
          {model && forModel.length < inSlot.length && (
            <div className="segctl" role="group" aria-label="Show parts for">
              <button aria-pressed={!allModels} className={allModels ? '' : 'on'} onClick={() => setAllModels(false)}>{model.short} Parts ({forModel.length})</button>
              <button aria-pressed={allModels} className={allModels ? 'on' : ''} onClick={() => setAllModels(true)}>All Models ({inSlot.length})</button>
            </div>
          )}
          <div className="segctl" role="group" aria-label="Sort by">
            {([['fit', 'Best Fit'], ['price', 'Lowest Price'], ['picks', 'Our Picks']] as [SortKey, string][]).map(([k, label]) => (
              <button key={k} aria-pressed={sort === k} className={sort === k ? 'on' : ''} onClick={() => { rememberPicker({ sort: k }); setSort(k); }}>{label}</button>
            ))}
          </div>
          {conflicts > 0 && (
            <label className="toggle" htmlFor={`hide-${slot.id}`}>
              <input id={`hide-${slot.id}`} type="checkbox" checked={hideConflicts} onChange={(e) => { rememberPicker({ hideConflicts: e.target.checked }); setHideConflicts(e.target.checked); }} />
              <span>Hide {conflicts} That Conflict</span>
            </label>
          )}
        </div>
        <ul className="cands">
          {candidates.map((c) => (
            <Candidate key={c.part.id} part={c.part} open={c.part.id === focusId || c.part.id === selectedId} issues={c.issues} sev={c.sev} selected={c.part.id === selectedId} owned={c.part.id === selectedId && ownsSelected}
              onChoose={(own) => (c.part.id === selectedId ? onToggleOwn() : onChoose(c.part.id, own))} onBuyClick={onBuyClick}
              clear={fits && owned && c.sev === 'error' && c.part.id !== selectedId
                ? <FitOffer key={fitKey} queue={fits} view={view} platform={platform} build={build} owned={owned} option={c.part} nameId={titleId('option', c.part.id)} onApply={(fit) => onFit?.(c.part, fit)} />
                : undefined} />
          ))}
          {candidates.length === 0 && <li className="cand-empty">Every option conflicts with your current build. Turn off the filter to see why.</li>}
        </ul>
        <div className="own-other">
          <p>Already have {withArticle(slot.name)} that {isPlural(slot.name) ? "aren't" : "isn't"} listed here?</p>
          <button className="btn" onClick={onOwnOther}>Use My Own {titleCase(slot.name)}</button>
          <p className="dim">It's left out of the total. We can't check its fit, so double-check it with the maker.</p>
        </div>
        {onRemove && <button className="btn ghost wide" onClick={onRemove}>Remove {titleCase(slot.name)} from Build</button>}
      </div>
    </div>,
    document.body,
  );
}

const RANK = { ok: 0, info: 0, warn: 1, error: 2 } as const;

/**
 * The picker's list in order (a new array). A part opened from a home page price drop comes first, then the part
 * already in the build, in every sort, so the builder sees what they have before the alternatives. Best Fit lists
 * sold-out parts after the others with the same fit result, and parts with no price after those (owner decision
 * 2026-12-22); the other sorts don't look at stock.
 */
export function sortCandidates<T extends { part: Part; sev: Severity | 'ok'; price: number; soldOut?: boolean }>(list: T[], sort: SortKey, focusId?: string, selectedId?: string): T[] {
  const stock = (c: T) => (c.price === Infinity ? 2 : c.soldOut ? 1 : 0);
  const lead = (c: T) => (focusId && c.part.id === focusId ? 0 : selectedId && c.part.id === selectedId ? 1 : 2);
  return [...list].sort((a, b) => {
    if (lead(a) !== lead(b)) return lead(a) - lead(b);
    // Every sort lists parts that conflict with the build after the ones that fit.
    const clash = Number(a.sev === 'error') - Number(b.sev === 'error');
    if (sort === 'price') return clash || a.price - b.price;
    if (sort === 'picks') return clash || Number(!!b.part.pick) - Number(!!a.part.pick) || a.price - b.price;
    return RANK[a.sev] - RANK[b.sev] || stock(a) - stock(b) || a.price - b.price;
  });
}

/** One option in the picker (exported for the unit tests). */
export function Candidate({ part, open, issues, sev, selected, owned, onChoose, onBuyClick, clear }: {
  part: Part; open?: boolean; issues: Issue[]; sev: Severity | 'ok'; selected: boolean; owned: boolean; onChoose: (own: boolean) => void; onBuyClick: () => void;
  /** The offer to clear its conflicts, above the retailers. */
  clear?: ReactNode;
}) {
  const [showPrices, setShowPrices] = useState(!!open);
  const best = bestOffer(part);
  const [lo, hi] = stockedRange(part);
  const fit: RegionState = sev === 'ok' || sev === 'info' ? 'ok' : sev;
  const label = best ? datedPriceLabel(best) : '';
  // The part's name describes each of the option's buttons to a screen reader.
  const tid = titleId('option', part.id);
  return (
    <li className={'cand ' + fit + (selected ? ' selected' : '')}>
      <div className="cand-top">
        <FitTag state={fit} legal={legalOnly(issues)} />
        {part.pick && <span className={'pick ' + part.pick.tier}>{TIER_LABEL[part.pick.tier]} Pick</span>}
        {part.serialized && <span className="ffl">FFL</span>}
        {selected && <span className="in-build">{owned ? 'In Your Build · You Own It' : 'In Your Build'}</span>}
      </div>
      <div className="cand-mid">
        <div className="cand-body">
          <h3 className="cand-name" id={tid}><span className="brand-dim">{part.brand}</span> {part.name}</h3>
          <ul className="specs">{part.specs.map((s) => <li key={s}>{s}</li>)}{part.weight && <li className="spec-weight" title={part.weight.published ? 'Listed weight' : 'Estimated weight'}>{part.weight.published ? '' : '≈ '}{part.weight.oz} oz</li>}</ul>
          {part.pick && <p className="pick-note">{part.pick.note}</p>}
          {issues.map((i, n) => <p key={n} className={issueClass('row-issue', i)}>{i.message}</p>)}
        </div>
        <div className="cand-buy">
          {best ? <span className="amt">{priceText(best)}</span> : <span className="amt dim">—</span>}
          {best && <span className="src">{retailerName(best.retailer)}{label ? ` · ${label}` : ''}{isLiveOutOfStock(best) && <>{'\u00a0· '}<span className="oos">{OUT_OF_STOCK_LABEL}</span></>}</span>}
          <ChangeChip part={part} long />
          {!selected && <button className="btn primary" aria-describedby={tid} onClick={() => onChoose(false)}>Add to Build</button>}
          <button className={'own-btn' + (owned ? ' on' : '')} aria-pressed={owned} aria-describedby={tid} onClick={() => onChoose(true)}>{owned ? '✓ Owned' : 'I Own This'}</button>
        </div>
      </div>
      {clear}
      {/* A part with no offers (sold only by a paused retailer) has no retailers to compare. */}
      {part.offers.length > 0 && <button className="compare" aria-expanded={showPrices} aria-describedby={tid} onClick={() => setShowPrices(!showPrices)}>
        <span>{part.offers.length > 1 ? `Compare ${part.offers.length} Retailers` : 'View Retailer'}</span>
        {hi > lo && !part.offers.some(isEstimate) && <span className="save">Save Up to {money(hi - lo)}</span>}
        <span className="chev" aria-hidden="true">{showPrices ? '−' : '+'}</span>
      </button>}
      {showPrices && part.offers.length > 0 && (
        <div className="offers-wrap">
          {/* Only under a live price: the chart ends at the last live low, which an estimate shown instead may not match. */}
          {hasHistory(part) && best && !isEstimate(best) && <PriceChart points={partSeries(part, daysAgo(90))} label="Best Price, Last 90 Days" showLow />}
          <table className="offers">
            <thead><tr><th>Retailer</th><th className="num">Price</th><th>Stock</th><th>Checked</th><th><span className="sr">Link</span></th></tr></thead>
            <tbody>
              {offersInStoreOrder(part).map((o) => { const href = buyUrl(o, `${part.brand} ${part.name}`); return (
                <tr key={o.retailer} className={best && o.retailer === best.retailer ? (isEstimate(o) ? 'best est' : 'best') : ''}>
                  <td>{retailerName(o.retailer)}</td>
                  <td className="num">{priceText(o)}</td>
                  <td>{!o.checkedAt ? 'Check store' : o.inStock ? 'In Stock' : <span className="oos">Out</span>}</td>
                  <td className="dim">{o.checkedAt ? offerAgeText(o.checkedAt) : o.asOf ? `${priceLabel(o)} ${shortDate(o.asOf)}` : priceLabel(o)}</td>
                  <td className="num">{href && <a href={href} target="_blank" rel="sponsored noopener" onClick={onBuyClick}>{isSearchLink(o) ? SEARCH_WORD : 'View'}<NewTabArrow /><NewTabNote /></a>}</td>
                </tr>
              ); })}
            </tbody>
          </table>
        </div>
      )}
    </li>
  );
}
