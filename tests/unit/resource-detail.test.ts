import { describe, expect, it } from 'vitest';
import { isResourceSlug, resourceDetailHref } from '../../src/lib/resource-detail';

describe('public resource detail URL', () => {
  it.each(['quick-start-guide', '123', 'new-resource-2', 'a'.repeat(80)])(
    'accepts canonical slug %s',
    (slug) => {
      expect(isResourceSlug(slug)).toBe(true);
    },
  );
  it.each([
    '',
    '/',
    '../admin',
    '%2f',
    'A',
    'a--b',
    'a-',
    '-b',
    'عربي',
    'a'.repeat(81),
    'a?b',
    'a b',
  ])('rejects invalid slug %s', (slug) => {
    expect(isResourceSlug(slug)).toBe(false);
  });
  it('creates locale-aware relative links and encodes unsafe path segments', () => {
    expect(resourceDetailHref('ar', 'quick-start-guide')).toBe('/resources/quick-start-guide');
    expect(resourceDetailHref('en', 'quick-start-guide')).toBe('/en/resources/quick-start-guide');
    expect(resourceDetailHref('en', 'a/b?c')).toBe('/en/resources/a%2Fb%3Fc');
  });
});
