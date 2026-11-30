import { randomBytes } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { adminConfigured, validOrigin } from '../../src/lib/admin-auth';

afterEach(() => vi.unstubAllEnvs());

describe('admin configuration', () => {
  const site = 'https://shop.example';
  it('requires both a sufficiently long private password and a canonical origin', () => {
    vi.stubEnv('ADMIN_PASSWORD', '');
    vi.stubEnv('ADMIN_ORIGIN', site);
    expect(adminConfigured()).toBe(false);
    vi.stubEnv('ADMIN_PASSWORD', randomBytes(24).toString('hex'));
    vi.stubEnv('ADMIN_ORIGIN', '');
    expect(adminConfigured()).toBe(false);
    vi.stubEnv('ADMIN_ORIGIN', `${site}/admin`);
    expect(adminConfigured()).toBe(false);
    vi.stubEnv('ADMIN_ORIGIN', site.replace('https:', 'http:'));
    expect(adminConfigured()).toBe(false);
  });
  it('accepts requests only from the configured origin', () => {
    vi.stubEnv('ADMIN_PASSWORD', randomBytes(24).toString('hex'));
    vi.stubEnv('ADMIN_ORIGIN', site);
    expect(adminConfigured()).toBe(true);
    expect(validOrigin(new Request(site, { headers: { origin: site } }))).toBe(true);
    expect(validOrigin(new Request(site))).toBe(false);
  });
});
