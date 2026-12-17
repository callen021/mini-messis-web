/** What the window says about itself, and where the bottom bar really is. */
export interface ScreenReading {
  installed: boolean;
  inner: number;
  screen: number;
  visual: number;
  offsetTop: number;
  scrollY: number;
  insetBottom: number;
  /** The bar's bottom edge, measured from the top of the window; null with no bar on the page. */
  barBottom: number | null;
  portrait: boolean;
}

/** One sentence on what is wrong, or null when the bar is where it should be. */
export function screenProblem(r: ScreenReading): string | null {
  if (r.scrollY > 0 || r.offsetTop > 0)
    return `The page is shifted up by ${Math.max(r.scrollY, r.offsetTop)} points, and the bar with it.`;
  if (r.barBottom !== null && Math.abs(r.barBottom - r.inner) > 1)
    return `The bar ends ${r.inner - r.barBottom} points above the bottom of the window.`;
  // an installed app on a phone held upright fills the screen: a shorter window leaves a band
  if (r.installed && r.portrait && r.screen - r.inner > 1)
    return `The window is ${r.screen - r.inner} points shorter than the screen.`;
  return null;
}
