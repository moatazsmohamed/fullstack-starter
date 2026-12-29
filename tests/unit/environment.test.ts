import { describe, expect, it } from 'vitest';
import { databaseUrl, environmentDiagnostic, validateEnvironment } from '../../src/lib/environment';

describe('non-invasive environment validation', () => {
  const db = 'postgresql://user:fixture-secret@127.0.0.1:5432/app?sslmode=disable';
  it('accepts valid connection syntax without checking connectivity and permits absent optional settings', () => {
    expect(databaseUrl(db)).toBe(db);
    expect(databaseUrl(db.replace('postgresql:', 'postgres:'))).not.toBeNull();
    expect(validateEnvironment({ DATABASE_URL: db })).toEqual([]);
  });
  it('rejects missing or malformed connections without printing supplied values', () => {
    for (const input of [
      undefined,
      '',
      'https://fixture-secret.invalid/db',
      'postgresql:fixture-secret',
      'postgresql://127.0.0.1/app#fixture-secret',
    ]) {
      const issues = validateEnvironment({ DATABASE_URL: input });
      expect(issues.map(({ key, severity }) => ({ key, severity }))).toEqual([
        { key: 'DATABASE_URL', severity: 'error' },
      ]);
      expect(issues.map(environmentDiagnostic).join('\n')).not.toContain('fixture-secret');
    }
  });
  it('shares admin and site syntax constraints without exposing credentials in diagnostics', () => {
    expect(
      validateEnvironment({
        DATABASE_URL: db,
        ADMIN_PASSWORD: 'long-private-password',
        ADMIN_ORIGIN: 'https://admin.example',
        PUBLIC_SITE_URL: 'https://example.test/',
      }),
    ).toEqual([]);
    const issues = validateEnvironment({
      DATABASE_URL: db,
      ADMIN_PASSWORD: 'fixture-secret',
      ADMIN_ORIGIN: 'https://fixture-secret@admin.example',
      PUBLIC_SITE_URL: 'https://example.test/path/fixture-secret',
    });
    expect(issues.map((i) => i.key)).toEqual(['ADMIN_PASSWORD', 'ADMIN_ORIGIN', 'PUBLIC_SITE_URL']);
    expect(issues.map(environmentDiagnostic).join('\n')).not.toContain('fixture-secret');
    expect(
      validateEnvironment({ DATABASE_URL: db, ADMIN_PASSWORD: 'long-private-password' }).map(
        (i) => i.key,
      ),
    ).toEqual(['ADMIN_ORIGIN']);
  });
});
