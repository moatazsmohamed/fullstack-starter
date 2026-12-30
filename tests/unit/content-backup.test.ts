import { describe, expect, test } from 'vitest';
import { validateBackup, validateTarget } from '../../scripts/content-backup';

const resource = {
  slug: 'backup-fixture-docs',
  title: 'دليل',
  description: 'شرح\nمتعدد الأسطر',
  titleEn: 'Guide',
  descriptionEn: 'Example',
  category: 'guides',
};
const envelope = (resources: unknown[]) => ({
  version: 1,
  kind: 'starter-public-resource-fixture',
  resources,
});
describe('public fixture backup', () => {
  test('canonical order, bilingual fields and absent translation', () => {
    const second = { ...resource, slug: 'backup-fixture-abc', titleEn: null, descriptionEn: null };
    expect(validateBackup(envelope([resource, second])).resources).toEqual([second, resource]);
  });
  test.each([
    { ...resource, slug: 'real-catalog' },
    { ...resource, slug: 'backup-fixture-' },
    { ...resource, category: 'unknown' },
    { ...resource, titleEn: null },
    { ...resource, titleEn: '', descriptionEn: '' },
    { ...resource, title: ' x ' },
    { ...resource, title: 'bad\u0000' },
    { ...resource, title: '\uD800' },
    { ...resource, description: 'x'.repeat(1001) },
    { ...resource, id: 'private-id' },
    { ...resource, status: 'draft' },
    { ...resource, revision: 5 },
  ])('rejects invalid or private-shape rows %#', (row) => {
    expect(() => validateBackup(envelope([row]))).toThrow();
  });
  test('rejects duplicate slugs, wrong versions, unknown envelope keys and unbounded arrays', () => {
    for (const invalid of [
      envelope([resource, resource]),
      { ...envelope([]), version: 2 },
      { ...envelope([]), secret: 'fixture-only' },
      envelope(
        Array.from({ length: 201 }, (_, i) => ({ ...resource, slug: 'backup-fixture-' + i })),
      ),
      envelope(
        Array.from({ length: 200 }, (_, i) => ({
          ...resource,
          slug: 'backup-fixture-' + i,
          description: '界'.repeat(1000),
          descriptionEn: '界'.repeat(1000),
          title: '界'.repeat(120),
          titleEn: '界'.repeat(120),
        })),
      ),
    ])
      expect(() => validateBackup(invalid)).toThrow();
  });
  test('dedicated numeric loopback database only; reject production mode', () => {
    const safe = 'postgresql://app:fixture@127.0.0.1:5432/starter_backup_disposable_ci';
    expect(validateTarget(safe, 'test').name).toBe('starter_backup_disposable_ci');
    expect(validateTarget(safe.replace('127.0.0.1', '[::1]'), 'test').name).toBe(
      'starter_backup_disposable_ci',
    );
    for (const unsafe of [
      safe.replace('127.0.0.1', 'localhost'),
      safe.replace('127.0.0.1', '192.0.2.1'),
      safe.replace('starter_backup_disposable_ci', 'production'),
      safe + '?host=example.invalid',
      safe + '#fragment',
      safe.replace(':5432', ''),
      'not-a-url',
      undefined,
    ])
      expect(() => validateTarget(unsafe, 'test')).toThrow();
    expect(() => validateTarget(safe, 'production')).toThrow();
  });
});
