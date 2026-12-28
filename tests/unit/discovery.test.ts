import { describe, expect, it } from 'vitest';
import {
  parseDiscoveryParams,
  discoveryPageCount,
  escapeSearch,
  discoveryHref,
} from '../../src/lib/discovery';
import { matchingTranslatedSources } from '../../src/lib/localization';

describe('bounded public discovery', () => {
  it('normalizes search and prevents control characters and excessive length', () => {
    expect(parseDiscoveryParams({ q: '  دليل\u0000 API  ', page: '2' })).toEqual({
      q: 'دليل API',
      page: 2,
    });
    expect(parseDiscoveryParams({ q: 'x'.repeat(500), page: '99999999' })).toEqual({
      q: 'x'.repeat(80),
      page: 1000,
    });
  });
  it('rejects ambiguous duplicate params', () => {
    expect(parseDiscoveryParams({ q: ['a', 'b'], page: ['1', '2'] })).toEqual({ q: '', page: 1 });
  });
  it.each(['0', '-1', '1.5', 'Infinity', '1e2', '9999999999999999', 'abc'])(
    'defaults invalid page %s',
    (page) => {
      expect(parseDiscoveryParams({ page }).page).toBe(1);
    },
  );
  it('escapes literal SQL LIKE wildcards and backslashes', () => {
    expect(escapeSearch('%_\\')).toBe('\\%\\_\\\\');
  });
  it('derives bounded pages including empty results', () => {
    expect([0, 1, 6, 7, 12, 13, 999999].map(discoveryPageCount)).toEqual([1, 1, 1, 2, 2, 3, 1000]);
  });
  it('preserves query across locale switches and pagination with safe URL encoding', () => {
    expect(discoveryHref('en', { q: 'a&b', page: 2 })).toBe('/en?q=a%26b&page=2');
    expect(discoveryHref('ar', { q: '', page: 1 })).toBe('/');
  });
  it('finds localized seed copy using exact persisted Arabic source predicates', () => {
    expect(matchingTranslatedSources('QUICK-START GUIDE', 'en')).toEqual([
      {
        slug: 'quick-start-guide',
        title: 'دليل البدء السريع',
        description: 'خطوات قصيرة لتشغيل المشروع وفهم بنيته الأساسية.',
      },
    ]);
    expect(matchingTranslatedSources('quick-start guide', 'ar')).toEqual([]);
    expect(matchingTranslatedSources('not found', 'en')).toEqual([]);
  });
});
