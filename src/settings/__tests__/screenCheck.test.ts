import { describe, expect, it } from 'vitest';
import { screenProblem, type ScreenReading } from '../screenCheck';

const ok: ScreenReading = {
  installed: true,
  inner: 844,
  screen: 844,
  visual: 844,
  offsetTop: 0,
  scrollY: 0,
  insetTop: 47,
  insetBottom: 34,
  barBottom: 844,
  pageBottom: 844,
  portrait: true,
};

describe('screenProblem (D150)', () => {
  it('says nothing when the bar ends at the bottom of a full-screen window', () => {
    expect(screenProblem(ok)).toBeNull();
  });
  it('names a shifted page', () => {
    expect(screenProblem({ ...ok, scrollY: 47 })).toMatch(/shifted up by 47/);
    expect(screenProblem({ ...ok, offsetTop: 47 })).toMatch(/shifted up by 47/);
  });
  it('names a bar that ends above the bottom of the window', () => {
    expect(screenProblem({ ...ok, barBottom: 794 })).toMatch(/ends 50 points above the bottom of the screen/);
  });
  it('names an installed window shorter than the screen', () => {
    // the reading from an iPhone that led to D151
    expect(
      screenProblem({ ...ok, inner: 894, screen: 956, visual: 894, barBottom: 894, pageBottom: 894 }),
    ).toMatch(/62 points shorter than the screen/);
  });
  it('is content once the bar reaches the bottom of the screen, even if the window still reports short', () => {
    expect(screenProblem({ ...ok, inner: 797, barBottom: 844 })).toBeNull();
  });
  it('names a page that stops short of a bar on the edge', () => {
    expect(screenProblem({ ...ok, pageBottom: 797 })).toMatch(/page behind it ends 47 points higher/);
  });
  it('does not mind a shorter window in the browser, or on its side', () => {
    expect(
      screenProblem({ ...ok, installed: false, inner: 664, barBottom: 664, pageBottom: 664 }),
    ).toBeNull();
    expect(screenProblem({ ...ok, portrait: false, inner: 390, barBottom: 390, pageBottom: 390 })).toBeNull();
  });
});
