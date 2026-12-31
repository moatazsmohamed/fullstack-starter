import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Fixed labels and statuses only. Never include process stdout/stderr, URLs,
// branch names, step output, caller-supplied descriptions or environment values.
const checks = [
  ['checkout', 'Check out repository'],
  ['node', 'Set up Node'],
  ['clean_checkout', 'Assert clean supported Node checkout'],
  ['database_env', 'Prepare disposable database environment'],
  ['database_start', 'Start PostgreSQL'],
  ['install', 'Install locked dependencies'],
  ['lockfile', 'Verify lockfile unchanged'],
  ['dependency_audit', 'Dependency audit'],
  ['secret_scan', 'Secret signature scan'],
  ['setup', 'Generate client, migrate and seed disposable database'],
  ['format', 'Formatting'],
  ['lint', 'Lint'],
  ['environment', 'Environment check'],
  ['typecheck', 'TypeScript'],
  ['unit', 'Unit tests'],
  ['core_coverage', 'Native source coverage regression'],
  ['build', 'Production build'],
  ['public_smoke', 'Public HTTP smoke'],
  ['auth_security', 'Login security regression'],
  ['browser_install', 'Install Chromium'],
  ['screenshot_fixture', 'Safe synthetic failure screenshot proof'],
  ['screenshot_artifact', 'Synthetic failure screenshot upload'],
  ['browser_smoke', 'Isolated local browser smoke'],
  ['catalog_fixtures', 'Seed and catalog fixtures'],
  ['accessibility', 'Accessibility and admin input checks'],
  ['missing_database', 'Missing database regression'],
  ['audit_prune', 'Audit-prune fixture'],
  ['index_review', 'Synthetic index review'],
  ['fixture_backup', 'Fixture backup and restore'],
  ['migration_recovery', 'Migration recovery fixture'],
  ['toolchain', 'Toolchain diagnostics'],
  ['dev_reset', 'Development reset fixture'],
  ['staging_rehearsal', 'Disposable hosting and staging rehearsal'],
  ['database_cleanup', 'Remove temporary test database'],
];

function normalize(value) {
  return ['success', 'failure', 'cancelled', 'skipped'].includes(value) ? value : 'unavailable';
}

export function summarizeCi(env) {
  const job = normalize(env.STARTER_CI_JOB);
  const outcomes = checks.map(([id, label]) => [
    label,
    normalize(env['STARTER_CI_' + id.toUpperCase()]),
  ]);
  const failures = outcomes.filter(([, status]) => status === 'failure');
  const lines = ['## Fullstack Starter verification', '', 'Job status: **' + job + '**', ''];
  if (failures.length) {
    lines.push('### Failed steps', '', ...failures.map(([label]) => '- ' + label), '');
  } else {
    lines.push(
      job === 'success'
        ? 'No recorded verification step failed.'
        : 'No failure status was supplied; missing outcomes are not passes.',
      '',
    );
  }
  lines.push('| Verification step | Outcome |', '| --- | --- |');
  for (const [label, status] of outcomes) lines.push('| ' + label + ' | ' + status + ' |');
  lines.push(
    '',
    'Only fixed step labels and allowlisted outcomes are included. No command logs, credentials, or test data are copied into this summary.',
    'This is a snapshot before the summary step and post-action hooks finish; consult the final workflow status for the authoritative result.',
    '',
  );
  return lines.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (!process.env.GITHUB_STEP_SUMMARY) throw new Error();
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, summarizeCi(process.env), 'utf8');
  } catch {
    console.error('[ci summary] Unable to write the verification summary.');
    process.exitCode = 1;
  }
}
