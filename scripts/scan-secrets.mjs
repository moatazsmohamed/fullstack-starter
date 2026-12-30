import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { resolve, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const signatures = [
  ['private-key-material', /-----BEGIN (?:RSA |EC |DSA |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/],
  ['github-token-shape', /\b(?:gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{80,})\b/],
  ['aws-key-id-shape', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ['stripe-live-secret-shape', /\b(?:sk_live_|rk_live_)[A-Za-z0-9]{20,}\b/],
  ['slack-token-shape', /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/],
];
const MAX_BYTES = 2 * 1024 * 1024;
const envSecret =
  /(?:PASS(?:WORD)?|SECRET|TOKEN|API_KEY|PRIVATE_KEY|DATABASE_URL|CONNECTION_STRING)(?:$|_)/i;
const envTemplate = /^\.env(?:\.[a-z0-9_-]+)*\.(?:example|sample|template)$/i;
const placeholder =
  /^(?:|<[^<>]+>|\$\{[A-Z0-9_]+\}|(?:your|replace|change)[-_]?(?:me|here|this|password|token|secret|key)|example|placeholder)$/i;
const basename = (path) => path.split('/').at(-1);

export function scanText(path, source) {
  const findings = [];
  const name = basename(path);
  const env = /^\.env(?:\.|$)/i.test(name);
  const isTemplate = envTemplate.test(name) || name === '.env.example';
  // No value-based allowlist for files, patterns or individual tokens.
  if (env && !isTemplate) findings.push({ rule: 'tracked-env-file', line: 1 });
  if (/\.(?:pem|key|pfx|p12|jks)$/i.test(name))
    findings.push({ rule: 'tracked-key-file', line: 1 });
  for (const [index, line] of source.split(/\r?\n/).entries()) {
    for (const [rule, pattern] of signatures) {
      if (pattern.test(line)) findings.push({ rule, line: index + 1 });
    }
    if (env) {
      const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
      if (match && envSecret.test(match[1])) {
        const value = match[2].replace(/^(["'])(.*)\1$/, '$2').trim();
        if (!placeholder.test(value))
          findings.push({ rule: 'environment-credential-value', line: index + 1 });
      }
    }
  }
  return findings;
}

export function scanTracked(root) {
  const paths = execFileSync('git', ['ls-files', '-z', '--cached'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  })
    .split('\0')
    .filter(Boolean);
  const findings = [];
  let inspected = 0;
  let skippedBinary = 0;
  for (const path of new Set(paths)) {
    const full = resolve(root, path);
    const rel = relative(root, full);
    if (rel === '..' || rel.startsWith('..' + sep))
      throw new Error('Tracked path escaped scan root.');
    // Reject a worktree path whose intermediate directory has been replaced by a symlink.
    // The scan must not read content outside the current repository.
    if (realpathSync(full) !== full) {
      findings.push({ path, rule: 'uninspected-tracked-file', line: 1 });
      continue;
    }
    const stats = lstatSync(full);
    // A tracked symlink could point at an unrelated private file; never follow it.
    if (!stats.isFile() || stats.isSymbolicLink() || stats.size > MAX_BYTES) {
      findings.push({ path, rule: 'uninspected-tracked-file', line: 1 });
      continue;
    }
    const bytes = readFileSync(full);
    // The path rule still runs on binary material (e.g. a tracked .p12 key).
    if (bytes.includes(0)) {
      findings.push(...scanText(path, '').map((f) => ({ ...f, path })));
      skippedBinary++;
      continue;
    }
    inspected++;
    const source = bytes.toString('utf8');
    findings.push(...scanText(path, source).map((f) => ({ ...f, path })));
  }
  return { inspected, skippedBinary, findings };
}

export function safeFinding(f) {
  // Never report matched bytes or literal lines. Redact unusually shaped filenames.
  const path =
    /^[A-Za-z0-9_./-]+$/.test(f.path) && scanText('path', f.path).length === 0
      ? f.path
      : '[redacted path]';
  return path + ':' + f.line + ' [' + f.rule + ']';
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const report = scanTracked(process.cwd());
    console.log(
      'Tracked secret-shape scan: ' +
        report.inspected +
        ' text files; ' +
        report.skippedBinary +
        ' binary files excluded from content scan.',
    );
    for (const finding of report.findings) console.error(safeFinding(finding));
    if (report.findings.length) {
      console.error(
        'Potential secret material or uninspected tracked files: review privately. Values withheld.',
      );
      process.exitCode = 1;
    } else
      console.log(
        'No supported secret signatures found. This is a narrow heuristic, not history or complete secret scanning.',
      );
  } catch {
    console.error('Tracked secret scan incomplete. No successful scan is claimed.');
    process.exitCode = 1;
  }
}
