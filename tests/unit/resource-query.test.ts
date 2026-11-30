import { describe, expect, it } from 'vitest';

import {
  parseResourceLimit,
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
