import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { summarizeCi } from '../../scripts/ci-summary.mjs';

describe('CI outcome-only summary', () => {
  it('lists fixed failing step labels and unavailable states, not arbitrary values', () => {
    const synthetic = 'synthetic confidential fixture';
    const markdown = summarizeCi({
      STARTER_CI_JOB: 'failure',
      STARTER_CI_BUILD: 'failure',
      STARTER_CI_BROWSER_SMOKE: 'skipped',
      STARTER_CI_UNIT: 'success',
      STARTER_CI_LINT: synthetic,
      STARTER_CI_UNRECOGNIZED: synthetic,
      DATABASE_URL: synthetic,
    });
    expect(markdown).toContain('Job status: **failure**');
    expect(markdown).toContain('### Failed steps\n\n- Production build');
    expect(markdown).toContain('| Isolated local browser smoke | skipped |');
    expect(markdown).toContain('| Unit tests | success |');
    expect(markdown).toContain('| Lint | unavailable |');
    expect(markdown).not.toContain(synthetic);
    expect(markdown).not.toContain('DATABASE_URL');
  });

  it('does not label absent, invalid or cancelled statuses as passes', () => {
    const cancelled = summarizeCi({ STARTER_CI_JOB: 'cancelled', STARTER_CI_LINT: 'cancelled' });
    expect(cancelled).toContain('Job status: **cancelled**');
    expect(cancelled).toContain('| Lint | cancelled |');
    expect(cancelled).toContain('| Production build | unavailable |');
    expect(cancelled).toContain('missing outcomes are not passes');
    expect(summarizeCi({ STARTER_CI_JOB: 'success' })).toContain(
      'No recorded verification step failed.',
    );
    expect(summarizeCi({ STARTER_CI_JOB: 'invalid' })).toContain('Job status: **unavailable**');
  });

  it('runs an actual failing synthetic process and proves the CLI never copies its stdout, stderr or env', () => {
    const marker = 'private-synthetic-' + 'fixture-83';
    const failure = spawnSync(
      process.execPath,
      [
        '-e',
        'console.log(process.env.FIXTURE); console.error(process.env.FIXTURE); process.exitCode = 7',
      ],
      { encoding: 'utf8', env: { ...process.env, FIXTURE: marker } },
    );
    expect(failure.status).toBe(7);
    expect(failure.stdout).toContain(marker);
    expect(failure.stderr).toContain(marker);

    const dir = mkdtempSync(join(tmpdir(), 'starter-ci-summary-'));
    try {
      const output = join(dir, 'summary.md');
      const summary = spawnSync(process.execPath, ['scripts/ci-summary.mjs'], {
        encoding: 'utf8',
        env: {
          ...process.env,
          GITHUB_STEP_SUMMARY: output,
          STARTER_CI_JOB: 'failure',
          STARTER_CI_BROWSER_SMOKE: failure.status === 0 ? 'success' : 'failure',
          STARTER_CI_LINT: failure.stdout,
          STARTER_CI_BUILD: failure.stderr,
          DATABASE_URL: marker,
        },
      });
      expect(summary.status).toBe(0);
      const markdown = readFileSync(output, 'utf8');
      expect(markdown).toContain('### Failed steps\n\n- Isolated local browser smoke');
      expect(markdown).toContain('| Lint | unavailable |');
      expect(markdown).toContain('| Production build | unavailable |');
      expect(markdown).not.toContain(marker);
      expect(summary.stdout + summary.stderr).not.toContain(marker);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
