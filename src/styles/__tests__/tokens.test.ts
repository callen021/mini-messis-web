/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// vitest runs with css: false, so a stylesheet import is empty: read the files themselves
const here = dirname(fileURLToPath(import.meta.url));
const read = (p: string) => readFileSync(resolve(here, p), 'utf8');
const css = read('../tokens.css');

/** The light tokens: the first `:root { … }` block. */
const light = /:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
const token = (name: string): string => new RegExp(`--${name}:\\s*([^;]+);`).exec(light)?.[1]?.trim() ?? '';

const lin = (c: number) => {
  const v = c / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) => {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((x) => x + x).join('') : h;
  const n = parseInt(full, 16);
  return 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

describe('light-mode colors are readable (D150)', () => {
  it('the tokens this checks are solid colors', () => {
    for (const name of ['bg', 'panel', 'text2', 'tint']) expect(token(name)).toMatch(/^#[0-9a-f]{3,6}$/i);
  });
  it('secondary text passes 4.5:1 on the page and on a card', () => {
    expect(contrast(token('text2'), token('bg'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('text2'), token('panel'))).toBeGreaterThanOrEqual(4.5);
  });
  it('the accent color (links, the active tab) passes 4.5:1 on both too', () => {
    expect(contrast(token('tint'), token('bg'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(token('tint'), token('panel'))).toBeGreaterThanOrEqual(4.5);
  });
  it('the page is darker than the cards, which stay white', () => {
    expect(token('panel').toLowerCase()).toBe('#ffffff');
    expect(luminance(token('bg'))).toBeLessThan(luminance(token('panel')));
  });
});
