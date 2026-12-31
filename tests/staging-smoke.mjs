// A deploy rehearsal, not a deployment. The explicit flag and exact disposable
// CI service guard are checked before importing drivers or making a connection.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { createRequire } from 'node:module';
import { disposableTarget, postgresSupported } from '../scripts/toolchain-check.mjs';

const require = createRequire(import.meta.url);
const loopback = '127.0.0.1';
let stage = 'explicit opt-in and disposable CI target';

async function port() {
  const socket = createServer();
  await new Promise((resolve, reject) => socket.once('error', reject).listen(0, loopback, resolve));
  const chosen = socket.address().port;
  await new Promise((resolve, reject) =>
    socket.close((error) => (error ? reject(error) : resolve())),
  );
  return chosen;
}

async function stop(server) {
  if (!server || server.exitCode !== null || server.signalCode !== null) return;
  await new Promise((resolve) => {
    server.once('exit', resolve);
    server.kill('SIGTERM');
    const timer = setTimeout(() => server.kill('SIGKILL'), 5_000);
    timer.unref();
    server.once('exit', () => clearTimeout(timer));
  });
}

async function ready(url, server) {
  for (let i = 0; i < 160; i++) {
    assert.equal(server.exitCode, null);
    const response = await fetch(url, { redirect: 'manual' }).catch(() => null);
    if (response?.ok) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('Local staging rehearsal did not become ready.');
}

async function state(client) {
  return {
    resources: (await client.query('SELECT * FROM "Resource" ORDER BY id')).rows,
    products: (await client.query('SELECT * FROM "Product" ORDER BY id')).rows,
  };
}

async function main() {
  const original = disposableTarget(process.env.DATABASE_URL, process.env.NODE_ENV);
  assert.ok(
    process.env.STARTER_STAGING_SMOKE === '1' &&
      process.env.GITHUB_ACTIONS === 'true' &&
      original?.hostname === loopback &&
      original.pathname === '/starter_audit_disposable_ci',
  );
  const { default: pg } = await import('pg');
  const owner = new pg.Client({ connectionString: original.href });
  const name = 'starter_staging_disposable_' + randomBytes(12).toString('hex');
  const target = new URL(original.href);
  target.pathname = '/' + name;
  let fixture, server;
  try {
    stage = 'verify isolated PostgreSQL identity';
    await owner.connect();
    const identity = (
      await owner.query(
        "SELECT current_database() AS name,current_setting('server_version_num') AS version",
      )
    ).rows[0];
    assert.equal(identity.name, original.pathname.slice(1));
    assert.ok(postgresSupported(identity.version));
    const before = await state(owner);
    stage = 'provision new empty staging rehearsal database';
    await owner.query('CREATE DATABASE "' + name + '"');
    fixture = new pg.Client({ connectionString: target.href });
    await fixture.connect();
    assert.equal((await fixture.query('SELECT current_database() AS name')).rows[0].name, name);
    const chosen = await port();
    const origin = 'http://' + loopback + ':' + chosen;
    const env = {
      ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^PG/.test(key))),
      DATABASE_URL: target.href,
      PUBLIC_SITE_URL: origin,
      ADMIN_PASSWORD: '',
      ADMIN_ORIGIN: '',
      NEXT_TELEMETRY_DISABLED: '1',
      SMOKE_HOST: loopback,
    };
    const npm = (args) => {
      const result = spawnSync('npm', args, { env, stdio: 'ignore', timeout: 120_000 });
      assert.equal(result.status, 0);
    };
    stage = 'validate hosting environment and apply existing migrations without seed';
    npm(['run', 'env:check']);
    npm(['run', 'db:deploy']);
    assert.deepEqual(await state(fixture), { resources: [], products: [] });
    assert.equal(
      (
        await fixture.query(
          'SELECT count(*)::int AS n FROM "_prisma_migrations" WHERE finished_at IS NOT NULL',
        )
      ).rows[0].n,
      7,
    );
    stage = 'start built production server on numeric loopback';
    server = spawn(
      process.execPath,
      [
        require.resolve('next/dist/bin/next'),
        'start',
        '--hostname',
        loopback,
        '--port',
        String(chosen),
      ],
      { env, stdio: 'ignore' },
    );
    await ready(origin + '/', server);
    const get = async (path, status = 200) => {
      const response = await fetch(origin + path, { redirect: 'manual' });
      assert.equal(response.status, status);
      return response;
    };
    const text = async (path) => (await get(path)).text();
    stage = 'verify empty bilingual pages and canonical configured origin';
    assert.match(await text('/'), /<html[^>]*lang="ar"[^>]*dir="rtl"/);
    assert.match(await text('/en'), /<html[^>]*lang="en"[^>]*dir="ltr"/);
    assert.deepEqual(await (await get('/api/resources')).json(), { resources: [] });
    const locations = (xml) =>
      [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]).sort();
    assert.deepEqual(locations(await text('/sitemap.xml')), [origin + '/', origin + '/en'].sort());
    assert.ok((await text('/robots.txt')).includes('Sitemap: ' + origin + '/sitemap.xml'));
    stage = 'confirm admin disabled and cannot issue a session';
    const login = await text('/admin/login');
    assert.ok(!login.includes('name="password"'));
    const attempt = await fetch(origin + '/admin/login/submit', {
      method: 'POST',
      redirect: 'manual',
      body: new URLSearchParams({ password: 'synthetic-disabled-login' }),
    });
    assert.equal(attempt.status, 303);
    assert.match(attempt.headers.get('location'), /\/admin\/login\?error=unavailable$/);
    assert.equal(attempt.headers.get('set-cookie'), null);
    assert.equal(
      (await fixture.query('SELECT count(*)::int AS n FROM "AdminSession"')).rows[0].n,
      0,
    );
    stage = 'explicit synthetic seed optional, then verify API and sitemap become populated';
    npm(['run', 'db:seed']);
    const payload = await (await get('/api/resources')).json();
    assert.deepEqual(payload.resources.map((row) => row.slug).sort(), [
      'quick-start-guide',
      'rtl-interface-notes',
      'safe-api-basics',
    ]);
    assert.deepEqual(
      locations(await text('/sitemap.xml')),
      [
        origin + '/',
        origin + '/en',
        ...payload.resources.flatMap(({ slug }) => [
          origin + '/resources/' + slug,
          origin + '/en/resources/' + slug,
        ]),
      ].sort(),
    );
    for (const slug of payload.resources.map((row) => row.slug)) {
      assert.equal((await get('/resources/' + slug)).status, 200);
      assert.equal((await get('/en/resources/' + slug)).status, 200);
    }
    stage = 'original disposable database unchanged';
    assert.deepEqual(await state(owner), before);
    console.log(
      '[staging-smoke] Existing migrations, empty AR/EN runtime, canonical sitemap/robots, disabled admin, explicitly seeded six detail routes, and untouched original fixture verified. No hosting deployment.',
    );
  } finally {
    await stop(server);
    if (fixture) await fixture.end();
    await owner.end();
    // No DROP or TRUNCATE; CI owns the entire disposable volume.
  }
}

main().catch(() => {
  console.error('[staging-smoke] Failed at: ' + stage + '. No configuration values printed.');
  process.exitCode = 1;
});
