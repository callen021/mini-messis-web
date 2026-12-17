/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// vitest runs with css: false, so a stylesheet import is empty: read the files themselves
const here = dirname(fileURLToPath(import.meta.url));
const read = (p: string) => readFileSync(resolve(here, p), 'utf8');
const html = read('../../../index.html');
const base = read('../base.css');
const components = read('../components.css');

/**
 * The bottom tab bar reaches the bottom of an iPhone's screen in the installed app only while a
 * handful of lines agree with each other (D110, D111, D150). Playwright cannot run home-screen
 * mode, so these are checked where they are written: change one and this fails.
 */
/** The declarations of the first rule whose selector is exactly `selector`. */
const rule = (css: string, selector: string): string => {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\})\\s*${esc}\\s*\\{([^}]*)\\}`, 'm').exec(css)?.[1] ?? '';
};
const decl = (block: string, prop: string): string[] =>
  [...block.matchAll(new RegExp(`(?:^|;|\\s)${prop}:\\s*([^;]+);`, 'g'))].map((m) => (m[1] ?? '').trim());

describe('the app shell keeps the tab bar on the bottom edge of an iPhone', () => {
  it('the page covers the whole screen, under the status bar and the home indicator', () => {
    expect(html).toMatch(/<meta name="viewport" content="[^"]*viewport-fit=cover[^"]*"/);
    expect(html).toMatch(/<meta name="apple-mobile-web-app-capable" content="yes"/);
    expect(html).toMatch(/<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"/);
  });

  it('the document never scrolls: main is the scroller, exactly one viewport tall', () => {
    expect(decl(rule(base, 'body'), 'overflow')).toEqual(['hidden']);
    expect(base).toMatch(/html,\s*body,\s*#root\s*\{\s*height:\s*100%;\s*\}/);
    // D151: the document is taller by the status bar so the installed iPhone app gets the whole screen
    expect(decl(rule(base, 'html'), 'min-height')).toEqual(['calc(100% + env(safe-area-inset-top))']);
    const main = rule(base, '.app-main');
    // 100vh first as the fallback, then the dynamic unit
    expect(decl(main, 'height')).toEqual(['100vh', '100dvh']);
    expect(decl(main, 'overflow-y')).toEqual(['auto']);
  });

  it('the bar is fixed to the bottom edge and holds the home-indicator inset inside its own height', () => {
    const bar = rule(components, '.tabbar');
    expect(decl(bar, 'position')).toEqual(['fixed']);
    expect(decl(bar, 'bottom')).toEqual(['0']);
    expect(decl(bar, 'left')).toEqual(['0']);
    expect(decl(bar, 'right')).toEqual(['0']);
    expect(decl(bar, 'height')).toEqual(['calc(var(--tab-h) + env(safe-area-inset-bottom))']);
    expect(decl(bar, 'padding-bottom')).toEqual(['env(safe-area-inset-bottom)']);
    // nothing lifts it: no margin, no transform, no bottom offset anywhere else for the bottom bar
    expect(decl(bar, 'margin')).toEqual([]);
    expect(decl(bar, 'margin-bottom')).toEqual([]);
    expect(decl(bar, 'transform')).toEqual([]);
  });

  it('the page clears the bar by the same amount', () => {
    expect(decl(rule(base, '.app-main'), 'padding-bottom')).toEqual([
      'calc(var(--tab-h) + 16px + env(safe-area-inset-bottom))',
    ]);
  });
});
