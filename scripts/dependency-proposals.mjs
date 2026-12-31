import { spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Direct registry dependencies only. Never execute a package, pass a caller's
// package spec/URL through, or copy raw registry payloads to a CI summary.
const packageName = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;
const stableVersion = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/;
const simpleRange = /^\^?(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){0,2}$/;

function versionParts(version) {
  if (typeof version !== 'string' || !stableVersion.test(version))
    throw new Error('Unsupported registry version.');
  const parts = version.split('.').map(Number);
  if (!parts.every(Number.isSafeInteger)) throw new Error('Unsupported registry version.');
  return parts;
}

export function directDependencies(manifest, lock) {
  if (lock.lockfileVersion !== 3 || !lock.packages?.['']) throw new Error('Invalid lockfile.');
  const result = [];
  for (const group of ['dependencies', 'devDependencies']) {
    const pairs = Object.entries(manifest[group] ?? {});
    if (pairs.length !== Object.keys(lock.packages[''][group] ?? {}).length)
      throw new Error('Manifest and lockfile differ.');
    for (const [name, range] of pairs) {
      if (!packageName.test(name) || typeof range !== 'string' || !simpleRange.test(range))
        throw new Error('Unsupported direct dependency.');
      if (lock.packages[''][group]?.[name] !== range)
        throw new Error('Manifest and lockfile differ.');
      const current = lock.packages['node_modules/' + name]?.version;
      versionParts(current);
      if (result.some((entry) => entry.name === name)) throw new Error('Duplicate dependency.');
      result.push({ name, group, range, current });
    }
  }
  return result.sort((a, b) => a.name.localeCompare(b.name));
}

export function proposeVersion(entry, latest) {
  const before = versionParts(entry.current);
  const after = versionParts(latest);
  const firstDifference = after.findIndex((part, i) => part !== before[i]);
  const change =
    firstDifference < 0
      ? 'current'
      : after[firstDifference] < before[firstDifference]
        ? 'registry older; investigate'
        : ['major review', 'minor review', 'patch review'][firstDifference];
  return { ...entry, latest, change };
}

export function proposalMarkdown(rows) {
  const result = [
    '## Dependency proposal (direct dependencies only)',
    '',
    '| Package | Scope | Declared | Locked | Registry latest | Review |',
    '| --- | --- | --- | --- | --- | --- |',
  ];
  for (const entry of rows) {
    if (
      !packageName.test(entry.name) ||
      !simpleRange.test(entry.range) ||
      !['dependencies', 'devDependencies'].includes(entry.group)
    )
      throw new Error('Unsafe proposal row.');
    const row = proposeVersion(entry, entry.latest);
    result.push(
      `| ${row.name} | ${row.group} | ${row.range} | ${row.current} | ${row.latest} | ${row.change} |`,
    );
  }
  result.push(
    '',
    'This is a read-only registry snapshot, not a compatibility or security finding.',
    'Review exact package release notes, peer dependencies, advisories and lockfile impact; group coupled Prisma and React packages.',
    'Only after separate maintainer approval, make a small dependency PR, inspect the exact manifest/lock diff and run all CI checks.',
    'This workflow never installs a new package, edits a lockfile, opens a PR or merges anything.',
    '',
  );
  return result.join('\n');
}

function latestVersion(name) {
  if (!packageName.test(name)) throw new Error('Unsupported package.');
  const result = spawnSync(
    process.platform === 'win32' ? 'npm.cmd' : 'npm',
    ['view', name, 'dist-tags.latest', '--json', '--registry=https://registry.npmjs.org'],
    { encoding: 'utf8', timeout: 20000, maxBuffer: 64 * 1024, windowsHide: true },
  );
  if (result.error || result.signal || result.status !== 0)
    throw new Error('Registry unavailable.');
  const latest = JSON.parse(result.stdout);
  versionParts(latest);
  return latest;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const entries = directDependencies(
      JSON.parse(readFileSync('package.json', 'utf8')),
      JSON.parse(readFileSync('package-lock.json', 'utf8')),
    );
    const report = proposalMarkdown(
      entries.map((entry) => proposeVersion(entry, latestVersion(entry.name))),
    );
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
    else console.log(report);
  } catch {
    console.error(
      '[dependency proposals] Registry or lockfile unavailable/unsupported. No proposal generated.',
    );
    process.exitCode = 1;
  }
}
