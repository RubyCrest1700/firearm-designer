// Types for scripts/starter-price-guard.mjs, so check-presets.ts and unit.test.ts can import it under tsc.
export function starterPriceProblems(
  builds: readonly { name: string; parts: readonly { id: string; sameAs?: string }[] }[],
  data: {
    /** The ids in RETAILERS (src/data/retailers.ts). */
    retailers: Iterable<string>;
    /** The paused stores ("paused" in data/sources.json). */
    paused: Iterable<string>;
    /** Each part's estimate offers as written in src/data, by its own id: [store, price, in stock?]. */
    inline: Readonly<Record<string, readonly (readonly [string, number, boolean?])[] | undefined>>;
    /** data/list-prices.json. */
    listPrices?: unknown;
    /** data/prices.json. */
    prices?: unknown;
  },
): { problems: string[]; liveOnly: string[] };
