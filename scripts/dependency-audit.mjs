import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const severities = ['info', 'low', 'moderate', 'high', 'critical'];

export function summarizeAudit(raw, exitCode) {
  let report;
  try {
    report = JSON.parse(raw);
  } catch {
    throw new Error('Dependency audit did not return JSON.');
  }
  if (report.error || report.auditReportVersion !== 2 || !report.metadata?.vulnerabilities)
    throw new Error('Dependency audit registry response unavailable or unsupported.');
  const counts = Object.fromEntries(
    severities.map((severity) => [severity, report.metadata.vulnerabilities[severity]]),
  );
  if (!Object.values(counts).every((n) => Number.isSafeInteger(n) && n >= 0))
    throw new Error('Dependency audit returned invalid severity counts.');
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  if (
    report.metadata.vulnerabilities.total !== total ||
    (exitCode !== 0 && !(exitCode === 1 && total > 0))
  )
    throw new Error('Dependency audit returned an incomplete report.');
  if (
    !report.vulnerabilities ||
    typeof report.vulnerabilities !== 'object' ||
    Array.isArray(report.vulnerabilities)
  )
    throw new Error('Dependency audit omitted package findings.');
  const packages = Object.entries(report.vulnerabilities).map(([name, item]) => {
    if (!/^(@[a-z0-9._-]+\/)?[a-z0-9._-]+$/i.test(name) || !severities.includes(item?.severity))
      throw new Error('Dependency audit returned an invalid finding.');
    return { name, severity: item.severity, direct: item.isDirect === true };
  });
  if (packages.length !== total) throw new Error('Dependency audit package/count mismatch.');
  return { total, counts, packages: packages.sort((a, b) => a.name.localeCompare(b.name)) };
}

export function printAudit(report) {
  console.log(
    'Dependency audit (all installed, including development and transitive dependencies)',
  );
  console.log(
    severities.map((s) => s + '=' + report.counts[s]).join(' ') + ' total=' + report.total,
  );
  for (const { name, severity, direct } of report.packages)
    console.log(severity + ' ' + name + ' (' + (direct ? 'direct' : 'transitive') + ')');
  if (report.total)
    console.log(
      'Findings reported, not suppressed. Review packages and remediation separately; no automatic dependency changes.',
    );
  else
    console.log(
      'No advisories returned for this lockfile at scan time; this is not a guarantee of security.',
    );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    // npm supplies the official registry report; the wrapper never prints raw stderr,
    // registry URLs, npm configuration, advisory objects, or a potential credential.
    // A valid finding-bearing report is informational in CI. Unavailable/invalid reports fail.
    const result = spawnSync(
      process.platform === 'win32' ? 'npm.cmd' : 'npm',
      ['audit', '--json', '--include=dev'],
      {
        encoding: 'utf8',
        timeout: 120000,
        maxBuffer: 16 * 1024 * 1024,
        env: { ...process.env, npm_config_audit_level: 'info' },
        windowsHide: true,
      },
    );
    if (result.error || result.signal)
      throw new Error('Dependency audit process did not complete.');
    printAudit(summarizeAudit(result.stdout, result.status));
  } catch {
    console.error(
      'Dependency audit unavailable. Check registry availability and run npm audit locally; no successful audit is claimed.',
    );
    process.exitCode = 1;
  }
}
