import { describe, expect, it } from 'vitest';
import { copy, discoveryCopy, localeInfo } from '../../src/lib/localization';
import { categoryCopy, resourceCategories } from '../../src/lib/resource-category';
import { detailCopy } from '../../src/lib/resource-detail';

// Runtime validation across the public dictionaries, including nested labels.
// Compare sorted leaf paths in both directions, not the number of keys.
function leafPaths(value: unknown, prefix = ''): string[] {
  if (typeof value === 'string') {
    if (!value.trim()) throw new Error('Blank translation: ' + prefix);
    return [prefix];
  }
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid translation shape: ' + prefix);
  const entries = Object.entries(value);
  if (!entries.length) throw new Error('Empty dictionary: ' + prefix);
  return entries
    .flatMap(([key, child]) => leafPaths(child, prefix ? prefix + '.' + key : key))
    .sort();
}

function assertPair(dictionary: { ar: unknown; en: unknown }) {
  expect(Object.keys(dictionary).sort()).toEqual(['ar', 'en']);
  expect(leafPaths(dictionary.ar)).toEqual(leafPaths(dictionary.en));
}

describe('public translation dictionary parity', () => {
  it.each([
    ['catalog', copy],
    ['discovery', discoveryCopy],
    ['detail', detailCopy],
    ['category', categoryCopy],
    ['locale metadata', localeInfo],
  ])('%s dictionary has the same nonblank leaf keys in both locales', (_, dictionary) => {
    assertPair(dictionary);
  });

  it('matches the complete closed vocabulary used by the category selector', () => {
    for (const locale of ['ar', 'en'] as const) {
      expect(Object.keys(categoryCopy[locale].categories).sort()).toEqual(
        [...resourceCategories].sort(),
      );
    }
  });

  it('rejects missing, extra, blank, wrongly nested, and invalid leaves', () => {
    const arabic = { title: 'عنوان', nested: { label: 'عنوان فرعي' } };
    for (const english of [
      { title: 'Title' },
      { title: 'Title', nested: { label: 'Label', extra: 'Extra' } },
      { title: 'Title', nested: { label: '  ' } },
      { title: 'Title', nested: 'Label' },
      { title: 'Title', nested: { label: 1 } },
      { title: 'Title', nested: [] },
    ]) {
      expect(() => assertPair({ ar: arabic, en: english })).toThrow();
    }
    expect(() =>
      assertPair({ ar: arabic, en: { title: 'Title', nested: { label: 'Label' } } }),
    ).not.toThrow();
  });
});
