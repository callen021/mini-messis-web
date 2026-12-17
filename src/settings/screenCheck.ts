/** What the window says about itself, and where the bottom bar really is. */
export interface ScreenReading {
  installed: boolean;
  inner: number;
  screen: number;
  visual: number;
  offsetTop: number;
  scrollY: number;
  insetTop: number;
  insetBottom: number;
  /** The bar's bottom edge, measured from the top of the window; null with no bar on the page. */
  barBottom: number | null;
  /** The bottom edge of the scrolling page behind the bar; null with no page. */
  pageBottom: number | null;
  portrait: boolean;
}

/**
 * Where the bar's bottom edge belongs: an installed app on a phone held upright fills the screen,
 * whatever height the window reports (iOS has reported one short by the status bar, D151);
 * anywhere else the window is all there is.
 */
export const screenBottom = (r: ScreenReading): number => (r.installed && r.portrait ? r.screen : r.inner);

/** One sentence on what is wrong, or null when the bar is where it should be. */
export function screenProblem(r: ScreenReading): string | null {
  if (r.scrollY > 0 || r.offsetTop > 0)
    return `The page is shifted up by ${Math.max(r.scrollY, r.offsetTop)} points, and the bar with it.`;
  const bottom = screenBottom(r);
  if (r.barBottom !== null && Math.abs(r.barBottom - bottom) > 1) {
    const gap = bottom - r.barBottom;
    return r.inner < bottom - 1 && Math.abs(r.barBottom - r.inner) <= 1
      ? `The window is ${gap} points shorter than the screen, and the bar ends ${gap} points above the bottom.`
      : `The bar ends ${gap} points above the bottom of the screen.`;
  }
  if (r.barBottom !== null && r.pageBottom !== null && r.barBottom - r.pageBottom > 1)
    return `The bar is on the bottom edge, but the page behind it ends ${r.barBottom - r.pageBottom} points higher.`;
  return null;
}
