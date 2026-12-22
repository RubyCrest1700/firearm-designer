export type Severity = 'error' | 'warn' | 'info';
export type Tier = 'budget' | 'value' | 'premium';

/** One retailer listing: [retailer id, price in USD, in stock (default true)] */
export type OfferTuple = [string, number, boolean?];

export interface Offer {
  retailer: string;
  price: number;
  inStock: boolean;
  /** Direct product page, when known */
  url?: string;
  /** ISO time the price was read by the nightly job; absent for sample prices (shown as Estimate, see isEstimate) */
  checkedAt?: string;
  /**
   * How to read a price that isn't a plain store price: 'from' is the holster's base price before a light option,
   * 'list' a list price we checked by hand, 'factory' a factory part no tracked store sells, priced by hand when it
   * has a date and estimated when it doesn't (data/list-prices.json).
   */
  basis?: 'from' | 'list' | 'factory';
  /** Day (YYYY-MM-DD) a 'list' or 'factory' price was checked by hand */
  asOf?: string;
}

export interface Part {
  id: string;
  slot: string;
  brand: string;
  name: string;
  /** Short spec chips shown under the name */
  specs: string[];
  /** Machine-readable attributes the compatibility rules read */
  attrs: Record<string, string | number | boolean | string[]>;
  offers: Offer[];
  /** Editorial recommendation shown as a badge */
  pick?: { tier: Tier; note: string };
  /** Maker's part number or SKU, when we have it. The "Parts I Own" search matches it. */
  mpn?: string;
  /**
   * This part is the same product as the part with this id (the main copy). It shares the main copy's store links,
   * live and list prices and price history; fit attrs, slot and specs stay its own.
   */
  sameAs?: string;
  /** Serialized part (marked FFL): ships to a licensed dealer */
  serialized?: boolean;
  /** Weight as sold, from data/weights.json. `published` is false when it's our typical-figure estimate. */
  weight?: { oz: number; published: boolean; src?: string };
  /**
   * The latest pause date ("since" in data/sources.json) of a paused retailer that priced this part, live or sample.
   * Price history recorded on or before it is ignored (src/data/history.ts), as its lows may be that retailer's.
   */
  pausedThrough?: string;
}

export interface Slot {
  id: string;
  name: string;
  group: string;
  required: boolean;
  hint: string;
}

export interface Issue {
  severity: Severity;
  slots: string[];
  message: string;
  /**
   * A legal point (short barrel with a stock, a vertical foregrip on a short pistol) rather than a fit problem. It
   * doesn't stop the build: the builder, build cards and Compare show its message in a "Legal notice".
   */
  legal?: true;
  /**
   * The part comes stripped, so the build needs small parts its total leaves out. The picker's "Make These Changes"
   * ranks a fix that brings one in as if it had one more new Check (makeFit.ts). It's shown as any other issue.
   */
  stripped?: true;
}

export type Build = Record<string, Part | undefined>;

/** Where an accessory sits on the handguard: which side, and inches from the receiver to its rear end. */
export type Side = 'top' | 'right' | 'left' | 'bottom';
export interface Mount { side: Side; at: number }
export type Placement = Record<string, Mount>;

export interface Platform {
  id: string;
  name: string;
  family: string;
  /** Maker group in the platform menu, e.g. 'AR Platform', 'Glock', 'Sig Sauer'. */
  maker: string;
  blurb: string;
  slots: Slot[];
  parts: Part[];
  /** `other`: slots holding the builder's own unlisted part (Use My Own), which the rules can't check but can know are filled. */
  rules: (b: Build, place?: Placement, other?: ReadonlySet<string>) => Issue[];
  presets: Record<Tier, string[]>;
  /** The plain factory build the builder opens on: stock trigger, muzzle and magazine, iron sights, no add-ons. Defaults to the budget starter. */
  base?: string[];
  /**
   * Named starting points inside one builder, such as the Glock 17, 19 and 26 in the double-stack 9mm Glock builder. Each
   * gets its own starter builds and search page, and its id still opens old links and saved builds.
   */
  models?: PlatformModel[];
  /** For a builder with models: which model the chosen parts make (its id), or how they mix ("G17 slide on a G19 frame"). */
  modelOf?: (b: Build) => { id?: string; name: string } | undefined;
}

export interface PlatformModel {
  /** The id the model had as its own platform; old links and saved builds use it. */
  id: string;
  name: string;
  /** Short name for the model picker, such as "G19". */
  short: string;
  blurb: string;
  presets: Record<Tier, string[]>;
  base?: string[];
  /** The parts its own page lists (the builder still offers every part). */
  parts?: (p: Part) => boolean;
}
