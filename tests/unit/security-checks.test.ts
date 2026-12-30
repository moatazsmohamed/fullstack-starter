import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { summarizeAudit } from '../../scripts/dependency-audit.mjs';
import { safeFinding, scanText, scanTracked } from '../../scripts/scan-secrets.mjs';

const counts = { info: 0, low: 0, moderate: 0, high: 0, critical: 0, total: 0 };
const report = (metadata = counts, vulnerabilities = {}) =>
  JSON.stringify({
    auditReportVersion: 2,
    metadata: { vulnerabilities: metadata },
    vulnerabilities,
  });

describe('dependency audit reporting', () => {
  it('recognizes a complete zero-advisory report', () => {
    expect(summarizeAudit(report(), 0)).toMatchObject({ total: 0, packages: [] });
  });
  it('keeps low and critical direct/transitive findings visible on npm audit exit 1', () => {
    expect(
      summarizeAudit(
        report(
          { ...counts, low: 1, critical: 1, total: 2 },
          {
            '@test/mock-one': { severity: 'low', isDirect: false },
            'mock-two': { severity: 'critical', isDirect: true },
          },
        ),
        1,
      ),
    ).toMatchObject({
      total: 2,
      counts: { low: 1, critical: 1 },
      packages: [
        { name: '@test/mock-one', severity: 'low', direct: false },
        { name: 'mock-two', severity: 'critical', direct: true },
      ],
    });
  });
  it.each(['<html>offline</html>', '{}', '{"error":{"message":"synthetic"}}'])(
    'fails closed for unavailable reports',
    (value) => {
      expect(() => summarizeAudit(value, 1)).toThrow();
    },
  );
  it('fails on process failure or inconsistent counts rather than interpreting failure as clean', () => {
    expect(() => summarizeAudit(report(), 1)).toThrow();
    expect(() => summarizeAudit(report({ ...counts, high: 1, total: 1 }), 1)).toThrow();
  });
});

describe('tracked secret scan signatures with generated noncredential fixtures', () => {
  // Repeated characters are synthetically constructed offline. Never use working tokens.
  it.each([
    ['github-token-shape', ['ghp', ''].join('_') + 'x'.repeat(36)],
    ['aws-key-id-shape', ['AK', 'IA'].join('') + 'X'.repeat(16)],
    ['private-key-material', ['-----BEGIN', 'PRIVATE KEY-----'].join(' ')],
    ['stripe-live-secret-shape', ['sk', 'live', ''].join('_') + 'x'.repeat(20)],
    ['slack-token-shape', ['xox', 'b', ''].join('') + '-' + 'x'.repeat(20)],
  ])('finds %s without revealing the matched bytes', (rule, fixture) => {
    const finding = scanText('fixture.ts', 'safe\n' + fixture)[0];
    expect(finding).toEqual({ rule, line: 2 });
    const output = safeFinding({ ...finding, path: 'fixture.ts' });
    expect(output).toEqual('fixture.ts:2 [' + rule + ']');
    expect(output).not.toContain(fixture);
  });
  it('allows blank example settings but flags credential-like values and tracked private files', () => {
    expect(scanText('.env.example', 'ADMIN_PASSWORD=\nDATABASE_URL=\nPOSTGRES_USER=app')).toEqual(
      [],
    );
    expect(scanText('.env.example', 'ADMIN_PASSWORD=' + 'synthetic-' + 'value')).toEqual([
      { rule: 'environment-credential-value', line: 1 },
    ]);
    expect(scanText('.env.local', '')).toEqual([{ rule: 'tracked-env-file', line: 1 }]);
    expect(scanText('certificate.p12', '')).toEqual([{ rule: 'tracked-key-file', line: 1 }]);
  });
});

import { hasMaterialBenefit, validateIndexReviewTarget } from '../../scripts/index-review.mjs';

describe('synthetic index review', () => {
  it('only allows explicit numeric loopback dedicated non-production targets without URL overrides', () => {
    expect(
      validateIndexReviewTarget(
        'postgresql://user:example@127.0.0.1/starter_index_disposable_ci',
        'test',
      ).name,
    ).toBe('starter_index_disposable_ci');
    for (const target of [
      'postgresql://user:example@db.example.com/starter_index_disposable_ci',
      'postgresql://user:example@127.0.0.1/production',
      'postgresql://user:example@localhost/starter_index_disposable_ci',
      'postgresql://user:example@127.0.0.1/starter_index_disposable_ci?host=other',
    ])
      expect(() => validateIndexReviewTarget(target, 'test')).toThrow();
    expect(() =>
      validateIndexReviewTarget(
        'postgresql://user:example@127.0.0.1/starter_index_disposable_ci',
        'production',
      ),
    ).toThrow();
  });
  it('requires both materially lower planner cost and observed local blocks with unchanged cardinality', () => {
    const before = { cost: 100, localBlocks: 100, actualRows: 12, indexes: [] };
    const after = { cost: 30, localBlocks: 20, actualRows: 12, indexes: ['candidate'] };
    expect(hasMaterialBenefit(before, after)).toBe(true);
    expect(hasMaterialBenefit(before, { ...after, cost: 90 })).toBe(false);
    expect(hasMaterialBenefit(before, { ...after, localBlocks: 90 })).toBe(false);
    expect(hasMaterialBenefit(before, { ...after, actualRows: 11 })).toBe(false);
    expect(hasMaterialBenefit(before, { ...after, indexes: [] })).toBe(false);
  });
});

describe('scan tracked worktree boundary', () => {
  it('finds a staged synthetic signature, ignores untracked data, and reports only redacted rule locations', () => {
    const dir = mkdtempSync(join(tmpdir(), 'starter-scan-fixture-'));
    try {
      execFileSync('git', ['init', '-q'], { cwd: dir });
      const synthetic = ['ghp', ''].join('_') + 'x'.repeat(36);
      writeFileSync(join(dir, 'tracked.txt'), synthetic);
      writeFileSync(join(dir, 'untracked.txt'), synthetic);
      execFileSync('git', ['add', 'tracked.txt'], { cwd: dir });
      const result = scanTracked(dir);
      expect(result.inspected).toBe(1);
      expect(result.findings.map(safeFinding)).toEqual(['tracked.txt:1 [github-token-shape]']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
