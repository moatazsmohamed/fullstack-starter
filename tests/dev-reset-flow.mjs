// CI integration: separate owned Docker project; only read the existing synthetic database.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import pg from 'pg';
import { parse } from 'dotenv';
import { disposableTarget } from '../scripts/toolchain-check.mjs';

const original = disposableTarget(process.env.DATABASE_URL, process.env.NODE_ENV);
assert.ok(
  original && original.pathname === '/starter_audit_disposable_ci',
  'Use the CI disposable fixture only.',
);
const old = new pg.Client({ connectionString: original.href });
let fresh, envFile, env;
function invoke(command, args, options = {}) {
  const r = spawnSync(command, args, { encoding: 'utf8', timeout: 180_000, ...options });
  assert.equal(r.status, 0, 'Disposable command failed.');
  return r.stdout;
}
try {
  await old.connect();
  const before = (await old.query('SELECT id,slug,title,description FROM "Resource" ORDER BY id'))
    .rows;
  assert.ok(before.length > 0);
  const listener = createServer();
  await new Promise((resolve, reject) =>
    listener.once('error', reject).listen(0, '127.0.0.1', resolve),
  );
  const port = listener.address().port;
  await new Promise((resolve, reject) =>
    listener.close((error) => (error ? reject(error) : resolve())),
  );
  const result = invoke(process.execPath, [
    'scripts/dev-reset.mjs',
    '--fresh-disposable',
    '--port',
    String(port),
  ]);
  envFile = result.match(/New private environment: (\.starter-reset-[a-zA-Z0-9]+\/\.env)/)?.[1];
  assert.ok(envFile, 'Missing generated environment path.');
  const generated = parse(await readFile(envFile, 'utf8'));
  assert.match(generated.COMPOSE_PROJECT_NAME, /^starter-reset-[a-f0-9]{24}$/);
  assert.equal(
    generated.POSTGRES_DB,
    'starter_audit_disposable_' + generated.COMPOSE_PROJECT_NAME.slice('starter-reset-'.length),
  );
  assert.notEqual(generated.DATABASE_URL, original.href);
  assert.ok(!result.includes(generated.POSTGRES_PASSWORD), 'Output disclosed a generated secret.');
  env = {
    ...Object.fromEntries(
      Object.entries(process.env).filter(([key]) => !/^(COMPOSE_|DOCKER_|PG)/.test(key)),
    ),
    ...generated,
  };
  const target = disposableTarget(generated.DATABASE_URL, 'development');
  assert.equal(target?.port, String(port));
  fresh = new pg.Client({ connectionString: target.href });
  await fresh.connect();
  assert.equal(
    (await fresh.query('SELECT current_database() AS name')).rows[0].name,
    generated.POSTGRES_DB,
  );
  const slugs = (await fresh.query('SELECT slug FROM "Resource" ORDER BY slug')).rows.map(
    (row) => row.slug,
  );
  assert.deepEqual(slugs, ['quick-start-guide', 'rtl-interface-notes', 'safe-api-basics']);
  assert.equal(
    (
      await fresh.query(
        'SELECT count(*)::integer AS n FROM "_prisma_migrations" WHERE finished_at IS NOT NULL',
      )
    ).rows[0].n,
    7,
  );
  assert.deepEqual(
    (await old.query('SELECT id,slug,title,description FROM "Resource" ORDER BY id')).rows,
    before,
  );
  const diagnostics = invoke(process.execPath, ['scripts/toolchain-check.mjs', '--database'], {
    env,
  });
  assert.match(diagnostics, /PostgreSQL 17 disposable database: OK/);
  assert.ok(!diagnostics.includes(generated.POSTGRES_PASSWORD));
  console.log(
    'Fresh isolated database replacement: seven migrations, three seed resources, original CI rows unchanged, read-only toolchain verified.',
  );
} finally {
  if (fresh) await fresh.end();
  await old.end();
  // Stop only the generated isolated project in the ephemeral CI runner, no volume deletion.
  if (envFile && env)
    invoke(
      'docker',
      [
        '--host',
        'unix:///var/run/docker.sock',
        'compose',
        '-f',
        'compose.yaml',
        '--env-file',
        envFile,
        '-p',
        env.COMPOSE_PROJECT_NAME,
        'stop',
        'db',
      ],
      { env },
    );
}
