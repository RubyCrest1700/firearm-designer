import { PLATFORMS } from './data';
import { retailerName } from './data/retailers';
import { productKey } from './data/helpers';
import { bestOffer, estimateNote, money, noPriceNote, ownedOf, presetSelection, pricedRetailerCount, baseSelection, toBuild } from './engine';
import { Blueprint } from './drawings';
import { statesFor } from './status';
import { buildOf, estimatedOf, priceChanges, totalOf, unpricedOf, type SavedBuild } from './store';
import { biggestDrops } from './data/history';
import { FAQ_ALL, FAQ_HEADING, FAQ_PICKS } from './guides/picks';
import type { Part } from './types';
import { FAMILIES, shortDate, titleId, wasNowText } from './ui';
import { plainClick } from './nav';

/** How many saved builds the home page shows: the first ones My Builds lists, its newest. */
const HOME_SAVED = 3;

/**
 * What a saved build's short row on the home page shows, from the helpers My Builds' cards use: its platform, save
 * date, total (with the card's notes) and the drop since it was saved. No drawing. Null for a build that can't be
 * read, so it skips its row instead of breaking the page.
 */
function savedRow(s: SavedBuild) {
  try {
    const platform = PLATFORMS.find((p) => p.id === s.platform);
    if (!platform) return null;
    const build = toBuild(platform, s.selection);
    const { owned, other } = ownedOf(s.selection);
    return {
      platform: platform.name,
      date: shortDate(s.savedAt, true),
      total: money(totalOf(platform, build, owned)),
      toBuy: owned.size + other.size > 0,
      estimates: estimateNote(estimatedOf(platform, build, owned)),
      noPrice: noPriceNote(unpricedOf(platform, build, owned)),
      drop: priceChanges(s).drop,
    };
  } catch {
    return null;
  }
}

export function HomePage({ onPick, onStart, onBrowse, saved = [], onOpen = () => {}, onSaved = () => {} }: {
  onPick: (id: string, part?: Part) => void; onStart: () => void; onBrowse: () => void;
  /** This browser's saved builds, as My Builds lists them. None on the pre-built page, so it draws as it always has. */
  saved?: SavedBuild[]; onOpen?: (s: SavedBuild) => void; onSaved?: () => void;
}) {
  // Shared add-ons (lights, cases) are listed under several platforms, under one id or as a copy of a main copy
  // (Part.sameAs); count each once. A retailer counts when it shows a real price on some part, not only estimates;
  // paused retailers (data/sources.json) aren't listed, so they aren't counted.
  const partCount = new Set(PLATFORMS.flatMap((p) => p.parts.map(productKey))).size;
  const retailerCount = pricedRetailerCount(PLATFORMS.flatMap((p) => p.parts));
  const drops = biggestDrops(PLATFORMS.flatMap((p) => p.parts));
  const hero = buildOf('ar15', baseSelection(PLATFORMS.find((p) => p.id === 'ar15')!));
  const rows = saved.slice(0, HOME_SAVED).flatMap((s) => { const row = savedRow(s); return row ? [{ s, row }] : []; });
  return (
    <div className="home">
      <section className="hero">
        <div className="wrap hero-row">
          <div className="hero-copy">
            <p className="kicker">Plan It Before You Buy It</p>
            <h1>Build Your Next Rifle or Pistol, Part by Part</h1>
            <p className="lede">Pick a platform, choose every part, and we check that it all fits and show where each part costs least. We don't sell anything.</p>
            <div className="hero-actions">
              <button className="btn primary big" onClick={onStart}>Start a Build</button>
              <button className="btn big" onClick={onBrowse}>Browse Community Builds</button>
            </div>
            <p className="hero-facts">{PLATFORMS.length} platforms · {partCount} parts · {retailerCount} retailers compared</p>
          </div>
          <div className="hero-art thumb" aria-hidden="true">
            <Blueprint platform={hero.platform} build={hero.build} place={hero.place} states={statesFor(hero.platform, hero.build, hero.place).states} compact />
          </div>
        </div>
      </section>

      <div className="wrap">
        {rows.length > 0 && (
          <section className="home-section">
            <h2 className="home-h2">Your Saved Builds</h2>
            <ul className="home-saved">
              {rows.map(({ s, row }) => {
                const tid = titleId('home', s.id);
                return (
                  <li className="home-saved-row card" key={s.id}>
                    <div className="home-saved-text">
                      <h3 id={tid}>{s.name}</h3>
                      <p className="meta">{row.platform} · Saved {row.date}</p>
                      {row.drop >= 1 && <p className="since-total">↓ {money(row.drop)} less than when you saved it</p>}
                    </div>
                    <div className="home-saved-end">
                      <span className="amt">{row.total}{row.toBuy && <small className="to-buy"> to buy</small>}{row.estimates && <small className="to-buy"> · {row.estimates}</small>}{row.noPrice && <small className="to-buy"> · {row.noPrice}</small>}</span>
                      <button className="btn primary" id={`${tid}-open`} aria-labelledby={`${tid}-open ${tid}`} onClick={() => onOpen(s)}>Open</button>
                    </div>
                  </li>
                );
              })}
            </ul>
            <p className="platform-pages"><a className="link" href="#saved" onClick={(e) => { if (plainClick(e)) { e.preventDefault(); onSaved(); } }}>My Builds</a></p>
          </section>
        )}

        <section className="home-section">
          <h2 className="home-h2">Pick a Platform</h2>
          {FAMILIES.map((fam) => (
            <div className="tile-family" key={fam}>
              <p className="tile-fam">{fam}s</p>
              <div className={'tile-grid ' + fam.toLowerCase()}>
                {PLATFORMS.filter((p) => p.family === fam).map((p) => {
                  const starter = buildOf(p.id, baseSelection(p));
                  const budget = toBuild(p, presetSelection(p, 'budget'));
                  const from = totalOf(p, budget);
                  const noPrice = noPriceNote(unpricedOf(p, budget));
                  const estimates = estimateNote(estimatedOf(p, budget));
                  return (
                    <button className="tile card" key={p.id} onClick={() => onPick(p.id)}>
                      <span className="thumb">
                        <Blueprint platform={p} build={starter.build} place={starter.place} states={statesFor(p, starter.build, starter.place).states} compact />
                      </span>
                      <span className="tile-body">
                        <span className="tile-maker">{p.maker}</span>
                        <span className="tile-name">{p.name}</span>
                        <span className="tile-blurb">{p.blurb}</span>
                        <span className="tile-from">Starter builds from <b>{money(from)}</b>{estimates && <> · {estimates}</>}{noPrice && <> · {noPrice}</>}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <p className="platform-pages">Parts lists and prices by platform: <a href="./build/">See All Platforms</a></p>
        </section>

        {drops.length > 0 && (
          <section className="home-section">
            <h2 className="home-h2">Price Drops This Week</h2>
            <ul className="drops">
              {drops.map(({ part, was, now, by }) => {
                const platform = PLATFORMS.find((p) => p.parts.includes(part))!;
                return (
                  <li key={part.id}>
                    <button className="drop-card card" onClick={() => onPick(platform.id, part)}>
                      <span className="drop-name"><span className="brand-dim">{part.brand}</span> {part.name}</span>
                      <span className="drop-meta">{platform.name} · {retailerName(bestOffer(part)!.retailer)}</span>
                      <span className="drop-price">
                        <span className="sr">{wasNowText(was, now)}</span><s aria-hidden="true">{money(was)}</s> <b aria-hidden="true">{money(now)}</b>
                        <span className="change-chip down">↓ {money(by)} ({Math.round((by / was) * 100)}%)</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <section className="home-section">
          <h2 className="home-h2">How It Works</h2>
          <ol className="steps">
            <li className="card"><b>Pick a Platform</b><span>Start blank, or from a budget, value or premium build that already fits together.</span></li>
            <li className="card"><b>Choose Your Parts</b><span>Every part is checked against the rest of the build. Anything that won't fit, or needs a second look, is flagged before you buy.</span></li>
            {/** Owner-approved wording (2026-12-13). */}
            <li className="card"><b>Buy at the Best Price</b><span>See each part's price at every retailer we list, save the build, and get an email when a part's price moves by $20 and 10% or more.</span></li>
          </ol>
        </section>

        <section className="home-section home-split">
          <div className="card home-panel">
            <h2 className="home-h2">Community Builds</h2>
            <p>See what other builders put together, vote for the best ones, and open any build to make it your own.</p>
            <button className="btn" onClick={onBrowse}>Browse Community Builds</button>
          </div>
          <div className="card home-panel">
            <h2 className="home-h2">{FAQ_HEADING}</h2>
            <ul className="faq-links">
              {FAQ_PICKS.map((g) => <li key={g.slug}><a href={`./faq/${g.slug}/`}>{g.h1}</a></li>)}
            </ul>
            <a className="link" href="./faq/">{FAQ_ALL}</a>
          </div>
        </section>
      </div>
    </div>
  );
}
