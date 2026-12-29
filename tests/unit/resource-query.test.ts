import { describe, expect, it } from 'vitest';

import {
  parseResourceLimit,
  parseResourceApiDiscovery,
  RESOURCE_LIST_DEFAULT_LIMIT,
  RESOURCE_LIST_MAX_LIMIT,
} from '../../src/lib/resource-query';

describe('parseResourceLimit', () => {
  it('uses the safe default when limit is missing or invalid', () => {
    expect(parseResourceLimit(null)).toBe(RESOURCE_LIST_DEFAULT_LIMIT);
    expect(parseResourceLimit('not-a-number')).toBe(RESOURCE_LIST_DEFAULT_LIMIT);
    expect(parseResourceLimit('0')).toBe(RESOURCE_LIST_DEFAULT_LIMIT);
    expect(parseResourceLimit('1.5')).toBe(RESOURCE_LIST_DEFAULT_LIMIT);
  });

  it('accepts a positive integer and caps an oversized request', () => {
    expect(parseResourceLimit('3')).toBe(3);
    expect(parseResourceLimit('999')).toBe(RESOURCE_LIST_MAX_LIMIT);
  });
});

describe('parseResourceApiDiscovery', () => {
  it('preserves defaults and ignores unknown or duplicated parameters', () => {
    expect(
      parseResourceApiDiscovery(
        new URLSearchParams('locale=en&q=x&q=y&page=2&page=3&category=guides&category=backend'),
      ),
    ).toEqual({ q: '', page: 1 });
  });
  it('normalizes and bounds query and page without treating wildcards as filters', () => {
    const params = new URLSearchParams({
      q: '  %_' + 'x'.repeat(100),
      category: 'frontend',
      page: '999999999',
    });
    expect(parseResourceApiDiscovery(params)).toEqual({
      q: '%_' + 'x'.repeat(78),
      category: 'frontend',
      page: 1000,
    });
  });
  it('ignores unknown categories and invalid pages', () => {
    expect(parseResourceApiDiscovery(new URLSearchParams('category=unknown&page=0.5'))).toEqual({
      q: '',
      page: 1,
    });
  });
});
