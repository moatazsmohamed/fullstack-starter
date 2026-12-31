import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../../src/app/globals.css', import.meta.url), 'utf8');
const values = Object.fromEntries(
  [...css.matchAll(/--starter-([a-z-]+):\s*(#[a-f0-9]{6});/g)].map((match) => [match[1], match[2]]),
);

function luminance(hex) {
  if (!/^#[a-f0-9]{6}$/.test(hex ?? '')) throw new Error('Missing or invalid color token.');
  const values = hex
    .slice(1)
    .match(/../g)
    .map((component) => {
      const channel = parseInt(component, 16) / 255;
      return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
    });
  return values[0] * 0.2126 + values[1] * 0.7152 + values[2] * 0.0722;
}

const contrast = (a, b) => {
  const l = [luminance(values[a]), luminance(values[b])].sort((a, b) => b - a);
  return (l[0] + 0.05) / (l[1] + 0.05);
};

describe('public semantic color pairs from the actual CSS values', () => {
  it.each([
    ['base-ink', 'canvas'],
    ['ink', 'surface'],
    ['ink', 'canvas'],
    ['muted', 'canvas'],
    ['muted', 'surface'],
    ['brand', 'surface'],
    ['brand', 'canvas'],
    ['secondary-action', 'surface'],
    ['surface', 'selected'],
    ['brand-mark-text', 'brand'],
    ['hero-text', 'brand'],
    ['hero-accent', 'brand'],
    ['hero-muted', 'brand'],
    ['hero-chip-text', 'brand'],
    ['metric-text', 'metric-surface'],
    ['metric-accent', 'metric-surface'],
    ['code-text', 'code-surface'],
    ['ink', 'code-surface'],
    ['warning-text', 'warning-surface'],
    ['detail-warning-text', 'warning-surface'],
    ['empty-text', 'surface'],
    ['brand', 'badge-surface'],
  ])('%s on %s meets 4.5:1', (fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['control-border', 'surface'],
    ['control-border', 'canvas'],
    ['focus', 'surface'],
    ['focus', 'canvas'],
  ])('%s on %s meets 3:1 for control edge or focus indicator', (fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(3);
  });
});
