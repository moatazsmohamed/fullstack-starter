import { describe, expect, it } from 'vitest';
import { validateMigrationTarget } from '../migration-recovery.mjs';

describe('migration recovery target guard', () => {
  const valid = 'postgresql://fixture:synthetic@127.0.0.1:55432/starter_migration_disposable_unit';

  it('accepts only explicitly named, numeric-loopback disposable targets', () => {
    expect(validateMigrationTarget(valid, 'test').pathname).toBe(
      '/starter_migration_disposable_unit',
    );
    expect(
      validateMigrationTarget(
        'postgresql://fixture:synthetic@[::1]:55432/starter_audit_disposable_ci',
        'development',
      ).hostname,
    ).toBe('[::1]');
  });

  it.each([
    '',
    valid.replace('127.0.0.1', 'localhost'),
    valid.replace('127.0.0.1', 'db.example.test'),
    valid.replace(':55432', ''),
    valid.replace(':synthetic', ''),
    valid.replace('starter_migration_disposable_unit', 'app'),
    valid + '?schema=public',
    valid + '#fragment',
  ])('rejects an unsafe target without leaking its value', (url) => {
    expect(() => validateMigrationTarget(url, 'test')).toThrow(
      'Use a dedicated disposable PostgreSQL database on numeric loopback.',
    );
  });

  it('rejects production mode even with a disposable database name', () => {
    expect(() => validateMigrationTarget(valid, 'production')).toThrow();
  });
});
