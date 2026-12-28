import { describe, expect, it } from 'vitest';
import { publicMetadata, publicPaths, siteOrigin } from '../../src/lib/site-metadata';

describe('public site metadata', () => {
  it.each(['https://example.com', 'https://example.com/', 'http://127.0.0.1:3000'])(
    'validates origin %s',
    (origin) => {
      expect(siteOrigin(origin)).toBe(new URL(origin).origin);
    },
  );
  it.each([
    '',
    'http://example.com',
    'https://example.com/path',
    'https://u:p@example.com',
    'https://example.com?q=x',
    'https://example.com#x',
    'file:///tmp/x',
    'not a URL',
  ])('rejects ambiguous origin %s', (value) => {
    expect(siteOrigin(value)).toBeNull();
  });
  it('only generates canonical public paths for distinct valid slugs', () => {
    expect(publicPaths(['quick-start-guide', 'quick-start-guide', '../admin', 'bad/path'])).toEqual(
      ['/', '/en', '/resources/quick-start-guide', '/en/resources/quick-start-guide'],
    );
  });
  it('gives both locales separate favicon and copy', () => {
    expect(publicMetadata('ar').icons).toEqual({
      icon: { url: '/icon-ar.svg', type: 'image/svg+xml' },
    });
    expect(publicMetadata('en').icons).toEqual({
      icon: { url: '/icon-en.svg', type: 'image/svg+xml' },
    });
    expect(publicMetadata('ar').title).not.toEqual(publicMetadata('en').title);
  });
});
