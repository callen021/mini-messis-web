import { describe, expect, it } from 'vitest';
import { screenProblem, type ScreenReading } from '../screenCheck';

const ok: ScreenReading = {
  installed: true,
  inner: 844,
  screen: 844,
  visual: 844,
  offsetTop: 0,
  scrollY: 0,
  insetBottom: 34,
  barBottom: 844,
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
    expect(screenProblem({ ...ok, barBottom: 794 })).toMatch(/50 points above/);
  });
  it('names an installed window shorter than the screen', () => {
    expect(screenProblem({ ...ok, inner: 797, barBottom: 797 })).toMatch(/47 points shorter/);
  });
  it('does not mind a shorter window in the browser, or on its side', () => {
    expect(screenProblem({ ...ok, installed: false, inner: 664, barBottom: 664 })).toBeNull();
    expect(screenProblem({ ...ok, portrait: false, inner: 390, barBottom: 390 })).toBeNull();
  });
});
