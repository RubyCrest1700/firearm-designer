// Types for scripts/starter-price-guard.mjs, so check-presets.ts and unit.test.ts can import it under tsc.

/** Starter parts priced by a live price alone, allowed on purpose (2026-12-10). */
export const LIVE_ONLY_STARTERS: readonly string[];

export interface CatalogPriceData {
  /** The ids in RETAILERS (src/data/retailers.ts). */
  retailers: Iterable<string>;
  /** The paused stores ("paused" in data/sources.json). */
  paused: Iterable<string>;
  /** Each part's estimate offers as written in src/data, by its own id: [store, price, in stock?]. */
  inline: Readonly<Record<string, readonly (readonly [string, number, boolean?])[] | undefined>>;
  /** data/list-prices.json. */
  listPrices?: unknown;
}

/** Whether a part has a price written in src/data or data/list-prices.json at a store the site shows. */
export function catalogPriced(part: { id: string; sameAs?: string }, data: CatalogPriceData): boolean;

export function starterPriceProblems(
  builds: readonly { name: string; parts: readonly { id: string; sameAs?: string }[] }[],
  data: CatalogPriceData & {
    /** The live-only list (LIVE_ONLY_STARTERS). */
    allowed: Iterable<string>;
    /** data/prices.json, read for the notes only. */
    prices?: unknown;
    /** data/sources.json, read for the notes only (links and links-only stores). */
    sources?: unknown;
  },
): { problems: string[]; liveOnly: string[]; noLiveTonight: string[] };
