/* How large the drawing's callout numbers are drawn. Apart from the drawing code, so it loads and tests without it. */

/** The size the callout numbers are designed at (and their bubbles' radius), in the drawing's own units. */
export const CALLOUT_PX = 12;
/** How far apart two bubbles in a row sit at the designed size, and the margin kept at each end of a row. */
const GAP = 30;
const MARGIN = 24;

/**
 * How many times larger than designed the callouts are drawn, so their numbers come out at CALLOUT_PX on screen when
 * the drawing itself is shown smaller than designed. `shown` is the drawing's width on screen in px (0: not asked
 * for, or not measured yet), `width` its designed width, `perRow` the most callouts in one row: a crowded row caps
 * the size so its bubbles still fit side by side. Never less than 1, so a drawing shown at full size or larger, and
 * any drawing nobody asked this for, is exactly as designed.
 */
export function calloutScale(shown: number, width: number, perRow: number): number {
  if (!(shown > 0) || shown >= width) return 1;
  const fits = width / (GAP * (Math.max(1, perRow) - 1) + 2 * MARGIN);
  return Math.max(1, Math.min(width / shown, fits));
}
