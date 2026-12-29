import { describe, expect, it } from 'vitest';
import {
  productAdminQuery,
  productAdminPageCount,
  productAdminUrl,
  productAdminRequestQuery,
} from '../../src/lib/product-admin-navigation';
import { adminArea, adminDestination, adminLoginHref } from '../../src/lib/admin-session';
describe('product admin search and pagination', () => {
  it('bounds and removes duplicate or malformed parameters', () => {
    expect(productAdminQuery({ q: ['one', 'two'], page: ['2', '3'] })).toEqual({ q: '', page: 1 });
    expect(productAdminQuery({ q: ' A\u0000B ', page: '4junk' })).toEqual({ q: 'AB', page: 1 });
    expect(productAdminQuery({ q: 'x'.repeat(100), page: '999999999' })).toEqual({
      q: 'x'.repeat(80),
      page: 1000,
    });
  });
  it('caps pages and handles empty results', () => {
    expect(productAdminPageCount(0)).toBe(1);
    expect(productAdminPageCount(9)).toBe(2);
    expect(productAdminPageCount(999999)).toBe(1000);
  });
  it('encodes a literal query and carries validated page to the action and return', () => {
    const q = { q: 'عربي&%_', page: 2 };
    const action = productAdminUrl(q, { action: true });
    expect(productAdminRequestQuery(new Request('http://localhost' + action))).toEqual(q);
    const returnUrl = new URL(
      productAdminUrl(q, { status: 'updated', anchor: true }),
      'http://localhost',
    );
    expect(returnUrl.pathname).toBe('/admin');
    expect(returnUrl.searchParams.get('q')).toBe(q.q);
    expect(returnUrl.searchParams.get('page')).toBe('2');
    expect(returnUrl.searchParams.get('status')).toBe('updated');
    expect(returnUrl.hash).toBe('#products');
    expect(
      productAdminRequestQuery(
        new Request('http://localhost/admin/products?q=A&q=B&page=2&page=3'),
      ),
    ).toEqual({ q: '', page: 1 });
  });
});
describe('admin reauthentication targets', () => {
  it.each([
    'https://attacker.invalid/',
    '//attacker.invalid',
    '/admin/resources',
    ['resources'],
    'unknown',
    null,
  ])('rejects non-allowlisted area %j', (value) => {
    expect(adminDestination(adminArea(value))).toBe('/admin');
  });
  it('preserves resource area and fixed failure reason only', () => {
    expect(adminLoginHref('resources', 'expired')).toBe(
      '/admin/login?area=resources&error=expired',
    );
    expect(adminDestination(adminArea('resources'))).toBe('/admin/resources');
    expect(adminLoginHref('products')).toBe('/admin/login');
  });
});
