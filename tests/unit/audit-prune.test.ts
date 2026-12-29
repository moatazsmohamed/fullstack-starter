import { describe, expect, it } from 'vitest';
import { validateAuditPruneTarget } from '../../scripts/audit-prune.mjs';

describe('audit prune safety boundaries', () => {
  const url = 'postgresql://app:example@127.0.0.1:5432/starter_audit_disposable_test';
  it('allows only explicitly named numeric loopback development databases', () => {
    expect(validateAuditPruneTarget(url, 'development')).toBe(url);
    expect(validateAuditPruneTarget(url.replace('127.0.0.1', '[::1]'), 'test')).toContain('[::1]');
  });
  it.each([
    ['production mode', url, 'production'],
    ['remote database', url.replace('127.0.0.1', 'example.invalid'), 'test'],
    ['normal local database', url.replace('starter_audit_disposable_test', 'app'), 'test'],
    ['query override', url + '?host=example.invalid', 'test'],
    ['hostname alias', url.replace('127.0.0.1', 'localhost'), 'test'],
    ['invalid URL', 'not a URL', 'test'],
  ])('rejects %s', (_, connectionString, nodeEnv) => {
    expect(() => validateAuditPruneTarget(connectionString, nodeEnv)).toThrow();
  });
});
