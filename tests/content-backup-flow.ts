import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import pg from 'pg';
import { validateTarget } from '../scripts/content-backup';

const target = validateTarget(process.env.DATABASE_URL);
const client = new pg.Client({ connectionString: target.connectionString });
const directory = await mkdtemp(join(tmpdir(), 'starter-backup-test-'));
const run = 'backup-fixture-' + randomBytes(8).toString('hex');
const keys = ['a', 'b', 'c', 'd', 'e'].map((s) => run + '-' + s);
const [a, b, c, d, e] = keys;
const row = (slug: string, title = 'دليل تجريبي') => ({
  slug,
  title,
  description: 'محتوى اختباري',
  titleEn: 'Fixture',
  descriptionEn: 'Synthetic test',
  category: 'guides',
});
const wrap = (resources: ReturnType<typeof row>[]) => ({
  version: 1,
  kind: 'starter-public-resource-fixture',
  resources,
});
const file = join(directory, 'fixture.json');
const fixture = async (resources: ReturnType<typeof row>[]) =>
  writeFile(file, JSON.stringify(wrap(resources)));
function cli(args: string[], success = true, env: NodeJS.ProcessEnv = process.env) {
  const result = spawnSync(
    process.execPath,
    ['--import', 'tsx', 'scripts/content-backup.ts', ...args],
    { encoding: 'utf8', env, timeout: 30000 },
  );
  assert.equal(result.status, success ? 0 : 1, result.stderr);
  if (!success) {
    assert.match(result.stderr, /Fixture backup failed/);
    assert.equal(result.stdout, '');
    return;
  }
  return JSON.parse(result.stdout);
}
await client.connect();
try {
  const snapshot = async () =>
    (
      await client.query(
        'SELECT slug,title,description,"titleEn","descriptionEn",category,status,revision,id FROM public."Resource" WHERE slug=ANY($1::text[]) ORDER BY slug',
        [keys],
      )
    ).rows;
  // Synthetic-only namespace and exact scoped cleanup. Seeded ordinary public entries remain untouched.
  assert.deepEqual(await snapshot(), []);
  await client.query(
    "INSERT INTO public.\"Resource\" (id,slug,title,description,status) VALUES ($1,$1,'Existing fixture','Previous fixture','published'),($2,$2,'Hidden fixture','Hidden synthetic data','draft'),($3,$3,'Archived fixture','Archived synthetic data','archived')",
    [a, d, e],
  );
  const before = await snapshot();
  const exportResult = cli(['export']);
  assert.deepEqual(
    exportResult.resources.map((r: { slug: string }) => r.slug),
    [a],
  );
  assert.deepEqual(
    Object.keys(exportResult.resources[0]).sort(),
    ['category', 'description', 'descriptionEn', 'slug', 'title', 'titleEn'].sort(),
  );
  await fixture([row(a), row(b)]);
  assert.deepEqual(cli(['import', file]), {
    mode: 'dry-run',
    inserts: 1,
    updates: 1,
    unchanged: 0,
  });
  assert.deepEqual(await snapshot(), before);
  assert.deepEqual(cli(['import', file, '--apply']), {
    mode: 'applied',
    inserts: 1,
    updates: 1,
    unchanged: 0,
  });
  const after = await snapshot();
  assert.equal(after[0].revision, 1);
  assert.equal(after[0].id, before[0].id);
  assert.equal(after[1].revision, 0);
  assert.deepEqual(cli(['export']), wrap([row(a), row(b)]));
  assert.deepEqual(cli(['import', file, '--apply']), {
    mode: 'applied',
    inserts: 0,
    updates: 0,
    unchanged: 2,
  });
  assert.deepEqual(await snapshot(), after);
  // Sorted keys force an update and an insert before the hidden-row conflict; rollback must restore both.
  await fixture([row(a, 'Changed'), row(c), row(d)]);
  cli(['import', file, '--apply'], false);
  assert.deepEqual(await snapshot(), after);
  await fixture([row(e)]);
  cli(['import', file], false);
  assert.deepEqual(await snapshot(), after);
  await writeFile(file, JSON.stringify({ ...wrap([row(a)]), extra: 'unsupported' }));
  cli(['import', file, '--apply'], false);
  await writeFile(file, Buffer.alloc(1024 * 1024 + 1));
  cli(['import', file, '--apply'], false);
  await writeFile(file, Buffer.from([0xff, 0xfe]));
  cli(['import', file, '--apply'], false);
  cli(['export'], false, { ...process.env, NODE_ENV: 'production' });
  assert.deepEqual(await snapshot(), after);
  console.log(
    'Public fixture backup: explicit projection, hidden exclusion, read-only preview, exact roundtrip, idempotent apply, rollback and unsafe input rejection verified.',
  );
} finally {
  await client.query('DELETE FROM public."Resource" WHERE slug=ANY($1::text[])', [keys]);
  await client.end();
  await rm(directory, { recursive: true, force: true });
}
