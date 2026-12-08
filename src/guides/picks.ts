/**
 * FAQ guides the home page links to, with their questions. A copy of their slugs and h1s in content.ts, so the
 * builder doesn't carry every guide's text for four links; npm run check-data checks they still match.
 */
export const FAQ_PICKS = [
  { slug: 'glock-19-slide-compatibility', h1: 'Which slides fit a Glock 19 frame?' },
  { slug: 'glock-red-dot-footprints', h1: 'Which red dots fit a Glock slide?' },
  { slug: 'sig-p365-slide-grip-compatibility', h1: 'Mixing P365 and P365XL Slides, Grips and Barrels' },
  { slug: 'ar-15-barrel-compatibility', h1: 'What has to match your AR-15 barrel?' },
];

/** The heading over a short list of guide links, and the link to all of them: the home page and the builder share both. */
export const FAQ_HEADING = 'Common Questions';
export const FAQ_ALL = 'See All Questions';

/**
 * Every guide's address, question and platform, in content.ts's order: the same kind of copy as FAQ_PICKS, so the
 * builder can link to the open platform's guides. npm run check-data checks it against content.ts, guide for guide.
 */
export const GUIDE_LINKS = [
  { slug: 'glock-19-slide-compatibility', h1: 'Which slides fit a Glock 19 frame?', platform: 'glock19' },
  { slug: 'glock-red-dot-footprints', h1: 'Which red dots fit a Glock slide?', platform: 'glock19' },
  { slug: 'glock-19-threaded-barrels', h1: 'Glock 19 Threaded Barrels: Which Thread, Which Slide, Which Sights', platform: 'glock19' },
  { slug: 'glock-43x-48-slide-swap', h1: 'Can you put a Glock 48 slide on a 43X frame?', platform: 'glock43x' },
  { slug: 'sig-p320-grip-module-compatibility', h1: 'Which slides fit which Sig P320 grip modules?', platform: 'p320' },
  { slug: 'sig-p365-slide-grip-compatibility', h1: 'Mixing P365 and P365XL Slides, Grips and Barrels', platform: 'p365' },
  { slug: 'glock-magazine-compatibility', h1: 'Will Glock 17 mags fit a Glock 19 or 26?', platform: 'glock19' },
  { slug: 'glock-trigger-upgrade-compatibility', h1: 'Which trigger kits fit your Glock?', platform: 'glock19' },
  { slug: 'pistol-weapon-light-compatibility', h1: 'Which weapon lights fit your pistol?', platform: 'glock19' },
  { slug: 'sig-p320-red-dot-compatibility', h1: 'Which red dots fit a Sig P320 slide?', platform: 'p320' },
  { slug: 'ar-15-barrel-compatibility', h1: 'What has to match your AR-15 barrel?', platform: 'ar15' },
  { slug: 'ar-15-handguard-length-chart', h1: 'AR-15 Handguard Length Chart', platform: 'ar15' },
  { slug: 'ar-15-buffer-tube-stock-compatibility', h1: 'Which AR-15 stocks fit which buffer tubes?', platform: 'ar15' },
  { slug: 'ar-10-dpms-vs-armalite', h1: 'Which AR-10 parts fit DPMS and Armalite rifles?', platform: 'ar10' },
  { slug: 'glock-20-vs-21-parts-compatibility', h1: 'Which parts swap between a Glock 20 and a Glock 21?', platform: 'glock20' },
  { slug: 'glock-20-red-dot-mos', h1: 'Which red dots fit a Glock 20 or 21?', platform: 'glock20' },
  { slug: 'mp-2-0-red-dot-optic-plates', h1: 'Which red dots fit an M&P 2.0 Optics Ready slide?', platform: 'mp2' },
  { slug: 'mp-2-0-full-size-vs-compact-parts', h1: 'Do M&P 2.0 Full Size and Compact parts interchange?', platform: 'mp2' },
  { slug: 'hellcat-red-dot-compatibility', h1: 'Which red dots fit a Springfield Hellcat?', platform: 'hellcat' },
  { slug: 'hellcat-pro-slide-on-hellcat', h1: 'Can you put a Hellcat Pro slide on a 3" Hellcat?', platform: 'hellcat' },
  { slug: 'ar-9-glock-vs-colt-magazines', h1: 'Which magazines fit an AR-9: Glock or Colt?', platform: 'ar9' },
  { slug: 'ar-9-last-round-bolt-hold-open', h1: 'Which AR-9 bolts lock open on an empty mag?', platform: 'ar9' },
  { slug: 'ar-9-buffer-and-muzzle-device', h1: 'What buffer and muzzle device does an AR-9 need?', platform: 'ar9' },
  { slug: 'ar-9-pistol-vs-sbr', h1: 'Is a short AR-9 a pistol or an SBR?', platform: 'ar9' },
  { slug: 'ar-9-handguard-length-chart', h1: 'AR-9 Handguard Length Chart', platform: 'ar9' },
];

/** How many guide links the builder shows for a platform. */
export const GUIDE_LINKS_MAX = 4;

/**
 * Guides filed under one model (their platform) that answer for every model in its builder: red dots, magazines,
 * triggers and lights fit the whole double-stack 9mm Glock line. A builder's other model-filed guides are that model's own.
 */
export const MODEL_NEUTRAL_GUIDES: readonly string[] = ['glock-red-dot-footprints', 'glock-magazine-compatibility', 'glock-trigger-upgrade-compatibility', 'pistol-weapon-light-compatibility'];

/**
 * The first few guides for one builder, in content.ts's order. `builderOf` turns a guide's platform (which may be a
 * model inside a builder, such as the Glock 19) into its builder's id. With `modelId`, the model the build makes, that
 * model's own guides and the every-model ones (filed under the builder itself or in MODEL_NEUTRAL_GUIDES) come before
 * another model's, each group still in content.ts's order.
 */
export const guideLinksFor = (builderId: string, builderOf: (platform: string) => string, modelId?: string) => {
  const all = GUIDE_LINKS.filter((g) => builderOf(g.platform) === builderId);
  if (!modelId) return all.slice(0, GUIDE_LINKS_MAX);
  const fits = (g: (typeof GUIDE_LINKS)[number]) => g.platform === modelId || g.platform === builderId || MODEL_NEUTRAL_GUIDES.includes(g.slug);
  return [...all.filter(fits), ...all.filter((g) => !fits(g))].slice(0, GUIDE_LINKS_MAX);
};
