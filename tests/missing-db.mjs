import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import net from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { assertAdminHeaders } from './security-headers.mjs';

const require = createRequire(import.meta.url);
const host = '127.0.0.1';
const syntheticPassword = randomBytes(32).toString('hex');
const invalidDb = 'postgresql:fixture-password-must-not-leak';
const cookie = 'product-admin-local=' + 'a'.repeat(64);

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, host, resolve));
  const port = server.address().port;
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  return port;
}

async function checkDatabaseUnavailable(value) {
  const port = await freePort();
  const base = `http://${host}:${port}`;
  const env = {
    ...process.env,
    DATABASE_URL: value, // Explicit empty/invalid value overrides any inherited DB configuration.
    ADMIN_PASSWORD: syntheticPassword,
    ADMIN_ORIGIN: base,
    PUBLIC_SITE_URL: base,
    HOSTNAME: host,
    PORT: String(port),
    NODE_ENV: 'production',
  };
  const cli = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/check-environment.ts'], {
    env,
    encoding: 'utf8',
    timeout: 15_000,
  });
  assert.equal(cli.status, 1);
  assert.match(cli.stderr, /\[starter-env\] ERROR DATABASE_URL:/);
  assert.ok(!`${cli.stdout}${cli.stderr}`.includes('fixture-password-must-not-leak'));
  assert.ok(!`${cli.stdout}${cli.stderr}`.includes(syntheticPassword));
  const child = spawn(
    process.execPath,
    [require.resolve('next/dist/bin/next'), 'start', '--hostname', host, '--port', String(port)],
    { env, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let output = '';
  for (const stream of [child.stdout, child.stderr])
    stream.on('data', (chunk) => {
      output += chunk;
    });
  const get = (path) =>
    fetch(base + path, { redirect: 'manual', signal: AbortSignal.timeout(10_000) });
  const post = (path, fields, extra = {}) =>
    fetch(base + path, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/x-www-form-urlencoded', ...extra },
      body: new URLSearchParams(fields),
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    });
  const visible = async (path, phrase) => {
    const r = await get(path);
    assert.equal(r.status, 200, path);
    const body = await r.text();
    assert.ok(body.includes(phrase), `${path} did not show localized safe fallback`);
    assert.ok(!body.includes('fixture-password-must-not-leak'));
    return body;
  };
  try {
    const deadline = Date.now() + 45_000;
    let ready = false;
    while (Date.now() < deadline && child.exitCode === null) {
      try {
        if ((await get('/robots.txt')).ok) {
          ready = true;
          break;
        }
      } catch {
        /* server starting */
      }
      await sleep(250);
    }
    assert.ok(ready, 'missing-DB server did not start');
    assert.match(output, /\[starter-env\] ERROR DATABASE_URL:/);
    await visible('/', 'الموارد غير متاحة مؤقتًا. حاول مرة أخرى لاحقًا.');
    await visible('/en', 'Resources are temporarily unavailable. Try again later.');
    for (const [path, message] of [
      ['/resources/quick-start-guide', 'المورد غير متاح مؤقتًا'],
      ['/en/resources/quick-start-guide', 'Resource temporarily unavailable'],
    ]) {
      const html = await visible(path, message);
      assert.match(html, /<meta name="robots" content="noindex, follow"/);
    }
    for (const [path, body] of [
      ['/api/resources', { resources: [], error: 'resources_unavailable' }],
      ['/api/resources/quick-start-guide', { error: 'resources_unavailable' }],
    ]) {
      const r = await get(path);
      assert.equal(r.status, 503, path);
      assert.equal(r.headers.get('cache-control'), 'no-store');
      assert.deepEqual(await r.json(), body);
    }
    assert.equal((await get('/api/resources/INVALID')).status, 404);
    const sitemap = await get('/sitemap.xml');
    assert.equal(sitemap.status, 200);
    const xml = await sitemap.text();
    assert.ok(xml.includes(`<loc>${base}/</loc>`));
    assert.ok(xml.includes(`<loc>${base}/en</loc>`));
    assert.ok(!xml.includes('/resources/'));
    const login = await post('/admin/login/submit', { password: syntheticPassword });
    assert.equal(login.status, 303);
    assert.match(login.headers.get('location') ?? '', /^\/admin\/login\?.*error=unavailable$/);
    assertAdminHeaders(login, 'unavailable login');
    assert.equal(login.headers.get('set-cookie'), null);
    const guarded = await fetch(base + '/admin', { headers: { cookie }, redirect: 'manual' });
    assert.ok([303, 307].includes(guarded.status));
    assert.equal(guarded.headers.get('location'), '/admin/login');
    for (const path of ['/admin/products', '/admin/resources/submit']) {
      const response = await post(
        path,
        { intent: 'create' },
        { Cookie: cookie, Accept: 'application/json' },
      );
      assert.equal(response.status, 503);
      assert.deepEqual(await response.json(), { ok: false, error: 'unavailable' });
      assertAdminHeaders(response, 'unavailable mutation');
    }
    const logout = await post('/admin/logout', {}, { Cookie: cookie });
    assert.equal(logout.status, 303);
    assert.equal(logout.headers.get('location'), '/admin/login?error=logout-unavailable');
    assert.match(logout.headers.get('set-cookie') ?? '', /product-admin-local=;.*Max-Age=0/i);
    await visible('/admin/login?error=logout-unavailable', 'تعذّر إلغاؤها على الخادم');
    assert.ok(!output.includes('fixture-password-must-not-leak'));
    assert.ok(!output.includes(syntheticPassword));
    console.log(
      `[missing-db] ${value ? 'malformed' : 'absent'} DB: startup diagnostic, localized catalog/detail, API 503/no-store, sitemap fallback and safe admin failure/revocation warning passed.`,
    );
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGTERM');
      await Promise.race([new Promise((resolve) => child.once('exit', resolve)), sleep(5000)]);
      if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    }
  }
}
await checkDatabaseUnavailable('');
await checkDatabaseUnavailable(invalidDb);
