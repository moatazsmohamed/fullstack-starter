import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomBytes, createHmac } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import net from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import pg from 'pg';
import { assertAdminHeaders } from './security-headers.mjs';

const require = createRequire(import.meta.url);
const { Client } = pg;
const HOST = '127.0.0.1';
const password = randomBytes(32).toString('hex');
const wrongPassword = 'synthetic-wrong-password';
const loginPath = '/admin/login/submit';
const cookieName = 'product-admin-local';
const formType = 'application/x-www-form-urlencoded';

// This flow changes the singleton login window. Fail closed before connecting to or
// mutating anything other than a separately provisioned, dedicated local test DB.
function disposableDatabase() {
  const value = process.env.DATABASE_URL;
  assert.ok(value, 'Set DATABASE_URL to a dedicated disposable PostgreSQL database.');
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('Set a valid PostgreSQL connection URL for the disposable test.');
  }
  assert.ok(parsed.protocol === 'postgresql:', 'A PostgreSQL URL is required.');
  assert.ok(
    ['127.0.0.1', '[::1]'].includes(parsed.hostname),
    'Auth security smoke requires a numeric loopback database host.',
  );
  assert.ok(!parsed.search && !parsed.hash, 'Connection overrides are not permitted.');
  assert.ok(
    /^\/starter_(?:audit|auth)_disposable_[a-z0-9_]+$/.test(parsed.pathname),
    'Auth security smoke requires an explicitly named disposable database.',
  );
  return { value, name: parsed.pathname.slice(1) };
}

async function freePort() {
  const socket = net.createServer();
  await new Promise((resolve, reject) => socket.once('error', reject).listen(0, HOST, resolve));
  const port = socket.address().port;
  await new Promise((resolve, reject) =>
    socket.close((error) => (error ? reject(error) : resolve())),
  );
  return port;
}

async function stop(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = new Promise((resolve) => child.once('exit', resolve));
  child.kill('SIGTERM');
  await Promise.race([exited, sleep(5000)]);
  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGKILL');
    await exited;
  }
}

async function withServer(mode, database, run) {
  const port = await freePort();
  const base = `http://${HOST}:${port}`;
  const env = {
    ...process.env,
    DATABASE_URL: database,
    ADMIN_PASSWORD: mode === 'missing-password' ? '' : password,
    ADMIN_ORIGIN: mode === 'invalid-origin' ? base + '/admin' : base,
    PUBLIC_SITE_URL: base,
    HOSTNAME: HOST,
    PORT: String(port),
    NODE_ENV: 'production',
  };
  const child = spawn(
    process.execPath,
    [require.resolve('next/dist/bin/next'), 'start', '--hostname', HOST, '--port', String(port)],
    { env, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let output = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', (chunk) => {
      output = (output + chunk).slice(-16000);
    });
  }
  try {
    const deadline = Date.now() + 45000;
    let ready = false;
    while (Date.now() < deadline && child.exitCode === null) {
      try {
        const response = await fetch(base + '/robots.txt', { signal: AbortSignal.timeout(2000) });
        if (response.ok) {
          await response.arrayBuffer();
          ready = true;
          break;
        }
      } catch {
        // Server is starting.
      }
      await sleep(250);
    }
    assert.ok(ready, `Auth security server did not start (${mode}).`);
    await run(base);
    assert.ok(!output.includes(password), 'The synthetic password appeared in server output.');
  } finally {
    await stop(child);
  }
}

async function get(base, path, cookie) {
  const response = await fetch(base + path, {
    headers: cookie ? { Cookie: cookie } : {},
    redirect: 'manual',
    signal: AbortSignal.timeout(15000),
  });
  return assertAdminHeaders(response, `GET ${path}`);
}

async function post(base, path, fields, { origin = base, cookie } = {}) {
  const headers = { 'Content-Type': formType };
  if (origin !== null) headers.Origin = origin;
  if (cookie) headers.Cookie = cookie;
  const response = await fetch(base + path, {
    method: 'POST',
    headers,
    body: new URLSearchParams(fields),
    redirect: 'manual',
    signal: AbortSignal.timeout(15000),
  });
  return assertAdminHeaders(response, `POST ${path}`);
}

function expectDenied(response, status, location) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get('location'), location);
  assert.equal(response.headers.get('set-cookie'), null, 'Denied login must not create a session.');
}

function expectLoginRedirect(response) {
  assert.ok([303, 307].includes(response.status), 'Protected GET must redirect.');
  assert.match(response.headers.get('location') ?? '', /^\/admin\/login(?:\?|$)/);
  assert.equal(response.headers.get('set-cookie'), null);
}

function loginCookie(response, destination = '/admin') {
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), destination);
  const header = response.headers.get('set-cookie') ?? '';
  assert.match(header, /^product-admin-local=[a-f0-9]{64};/i);
  assert.match(header, /;\s*HttpOnly(?:;|$)/i);
  assert.match(header, /;\s*SameSite=Strict(?:;|$)/i);
  assert.match(header, /;\s*Path=\/(?:;|$)/i);
  assert.match(header, /;\s*Max-Age=28800(?:;|$)/i);
  return header.split(';')[0];
}

const { value: database, name: expectedName } = disposableDatabase();
const db = new Client({ connectionString: database, connectionTimeoutMillis: 5000 });
let ownsFixture = false;
const digests = new Set();

async function resourceMutation(base, cookie, origin = base) {
  const headers = {
    Origin: origin,
    'Content-Type': formType,
    Accept: 'application/json',
  };
  if (cookie) headers.Cookie = cookie;
  return assertAdminHeaders(
    await fetch(base + '/admin/resources/submit', {
      method: 'POST',
      headers,
      body: new URLSearchParams({
        intent: 'create',
        slug: 'synthetic-admin-extension-no-write',
        title: 'مورد تجريبي',
        description: 'وصف تجريبي',
      }),
      redirect: 'manual',
      signal: AbortSignal.timeout(15000),
    }),
    'Direct resource mutation authorization',
  );
}

async function assertExtensionCanaryAbsent() {
  const result = await db.query('SELECT count(*)::int AS count FROM "Resource" WHERE slug = $1', [
    'synthetic-admin-extension-no-write',
  ]);
  assert.equal(result.rows[0].count, 0, 'Unauthorized extension fixture must not be created.');
}

async function windowRow() {
  const result = await db.query(
    'SELECT "attempts", "expiresAt", "expiresAt" > CURRENT_TIMESTAMP AS active FROM "AdminLoginWindow" WHERE id = 1',
  );
  return result.rows[0] ?? null;
}

async function sessionCount() {
  const result = await db.query('SELECT count(*)::int AS count FROM "AdminSession"');
  return result.rows[0].count;
}

async function assertEmpty() {
  assert.equal(await windowRow(), null, 'Expected an empty singleton login window.');
  assert.equal(await sessionCount(), 0, 'Expected no admin sessions.');
}

// Backdate only the current singleton fixture using the database clock: no sleep,
// wall-clock changes, fake production clock or time-dependent application parameters.
async function expireWindow() {
  const result = await db.query(
    'UPDATE "AdminLoginWindow" SET "expiresAt" = CURRENT_TIMESTAMP - INTERVAL \'1 second\' WHERE id = 1',
  );
  assert.equal(result.rowCount, 1);
}

async function recordCookie(response, destination = '/admin') {
  const cookie = loginCookie(response, destination);
  const token = cookie.slice(cookieName.length + 1);
  const digest = createHmac('sha256', password).update(token).digest('hex');
  digests.add(digest);
  const row = await db.query('SELECT "expiresAt" FROM "AdminSession" WHERE digest = $1', [digest]);
  assert.equal(row.rowCount, 1);
  assert.ok(row.rows[0].expiresAt.getTime() > Date.now());
  return { cookie, digest };
}

await db.connect();
try {
  const identity = await db.query('SELECT current_database() AS name');
  assert.equal(identity.rows[0].name, expectedName);
  // A second instance of this smoke refuses to run rather than interleave fixtures.
  const lock = await db.query('SELECT pg_try_advisory_lock(76527, 59) AS acquired');
  assert.equal(lock.rows[0].acquired, true, 'Another auth security smoke is active.');
  const windows = await db.query('SELECT count(*)::int AS count FROM "AdminLoginWindow"');
  assert.equal(windows.rows[0].count, 0, 'Refusing to overwrite existing login-window records.');
  await assertEmpty();
  ownsFixture = true;

  // #57: configuration failures must deny login rather than grant or consume attempts.
  for (const mode of ['missing-password', 'invalid-origin']) {
    await withServer(mode, database, async (base) => {
      const page = await get(base, '/admin/login');
      assert.equal(page.status, 200);
      const html = await page.text();
      assert.match(html, /تسجيل دخول الإدارة غير مفعّل حاليًا/);
      assert.ok(!html.includes('action="/admin/login/submit"'));
      expectDenied(
        await post(base, loginPath, { password }),
        303,
        '/admin/login?error=unavailable',
      );
      expectLoginRedirect(await get(base, '/admin', cookieName + '=' + 'a'.repeat(64)));
    });
    await assertEmpty();
  }

  await withServer('enabled', database, async (base) => {
    for (const origin of [null, 'null', 'https://wrong.example', base + '/admin']) {
      expectDenied(await post(base, loginPath, { password }, { origin }), 403, null);
    }
    for (const fields of [{}, { password: '' }, { password: 'x'.repeat(1025) }]) {
      expectDenied(await post(base, loginPath, fields), 303, '/admin/login?error=invalid');
    }
    for (const badCookie of ['bad-token', 'z'.repeat(64), randomBytes(32).toString('hex')]) {
      const rejectedCookie = cookieName + '=' + badCookie;
      expectLoginRedirect(await get(base, '/admin', rejectedCookie));
      expectLoginRedirect(await get(base, '/admin/resources', rejectedCookie));
      const mutation = await fetch(base + '/admin/products', {
        method: 'POST',
        headers: {
          Origin: base,
          Cookie: rejectedCookie,
          'Content-Type': formType,
          Accept: 'application/json',
        },
        body: new URLSearchParams({ intent: 'create', name: 'should-not-write', price: '10' }),
        redirect: 'manual',
        signal: AbortSignal.timeout(15000),
      });
      assertAdminHeaders(mutation, 'Invalid-cookie mutation');
      assert.equal(mutation.status, 401);
      assert.deepEqual(await mutation.json(), { ok: false, error: 'login' });
    }
    await assertEmpty();
    const { cookie, digest } = await recordCookie(await post(base, loginPath, { password }));
    assert.equal((await get(base, '/admin', cookie)).status, 200);
    const old = await db.query(
      'UPDATE "AdminSession" SET "expiresAt" = CURRENT_TIMESTAMP - INTERVAL \'1 second\' WHERE digest = $1',
      [digest],
    );
    assert.equal(old.rowCount, 1);
    expectLoginRedirect(await get(base, '/admin', cookie));
    expectLoginRedirect(await get(base, '/admin/resources', cookie));
    const revoked = await post(base, '/admin/logout', {}, { cookie });
    assert.equal(revoked.status, 303);
    assert.match(revoked.headers.get('set-cookie') ?? '', /product-admin-local=;.*Max-Age=0/i);
    await assertEmpty();
    console.log(
      '[auth-security] #57: disabled configs, malformed origins/passwords/cookies, no quota use, and expired session rejection verified.',
    );

    // #85: the extension guide must not imply that routes inherit page protection.
    // The real resource mutation is independently protected even without page navigation.
    await assertExtensionCanaryAbsent();
    const missingSession = await resourceMutation(base);
    assert.equal(missingSession.status, 401);
    assert.deepEqual(await missingSession.json(), { ok: false, error: 'login' });
    const resourceSession = await recordCookie(
      await post(base, loginPath, { area: 'resources', password }),
      '/admin/resources',
    );
    assert.equal((await get(base, '/admin/resources', resourceSession.cookie)).status, 200);
    assert.equal(
      (await resourceMutation(base, resourceSession.cookie, 'https://wrong.example')).status,
      403,
    );
    await db.query(
      'UPDATE "AdminSession" SET "expiresAt" = CURRENT_TIMESTAMP - INTERVAL \'1 second\' WHERE digest = $1',
      [resourceSession.digest],
    );
    const expiredMutation = await resourceMutation(base, resourceSession.cookie);
    assert.equal(expiredMutation.status, 401);
    assert.deepEqual(await expiredMutation.json(), { ok: false, error: 'login' });
    await post(base, '/admin/logout', {}, { cookie: resourceSession.cookie });
    for (const fields of [
      { area: 'https://outside.example', password },
      [
        ['area', 'resources'],
        ['area', 'products'],
        ['password', password],
      ],
    ]) {
      const session = await recordCookie(await post(base, loginPath, fields));
      await post(base, '/admin/logout', {}, { cookie: session.cookie });
    }
    await assertExtensionCanaryAbsent();
    await assertEmpty();
    console.log(
      '[auth-security] #85 extension guide: direct absent/expired/cross-origin resource mutations denied; allowlisted destinations and unchanged fixture verified.',
    );

    // #58: exact fixed-window boundaries and saturation, with explicit DB-clock fixtures.
    for (let attempt = 1; attempt <= 10; attempt++) {
      expectDenied(
        await post(base, loginPath, { password: wrongPassword }),
        303,
        '/admin/login?error=invalid',
      );
      assert.equal((await windowRow()).attempts, attempt);
    }
    const full = await windowRow();
    assert.equal(full.active, true);
    for (const input of [wrongPassword, password, wrongPassword]) {
      expectDenied(
        await post(base, loginPath, { password: input }),
        303,
        '/admin/login?error=limited',
      );
      const row = await windowRow();
      assert.equal(row.attempts, 11, 'Limited attempts must saturate instead of growing.');
      assert.equal(row.expiresAt.getTime(), full.expiresAt.getTime(), 'No sliding window.');
    }
    assert.equal(await sessionCount(), 0);
    await expireWindow();
    expectDenied(
      await post(base, loginPath, { password: wrongPassword }),
      303,
      '/admin/login?error=invalid',
    );
    const reset = await windowRow();
    assert.equal(reset.attempts, 1, 'Expired window opens on the next attempt.');
    assert.equal(reset.active, true);
    const next = await recordCookie(await post(base, loginPath, { password }));
    assert.equal(await windowRow(), null, 'A successful login clears the consumed window.');
    await post(base, '/admin/logout', {}, { cookie: next.cookie });
    await assertEmpty();
    console.log(
      '[auth-security] #58: attempts 1–10, 11+ saturation, correct password blocked at limit, fixed expiry/reset, and success cleanup verified.',
    );

    // #59: 16 actual overlapping HTTP requests against two independent Next
    // processes and one disposable PostgreSQL singleton. No timing assumptions about
    // order of winners: only the exact aggregate classifications and DB state.
    await withServer('enabled', database, async (replica) => {
      const attempts = Array.from({ length: 16 }, (_, index) => {
        const target = index % 2 ? base : replica;
        return post(target, loginPath, { password: wrongPassword });
      });
      const responses = await Promise.all(attempts);
      const errors = responses.map((response) => {
        const location = response.headers.get('location');
        assert.equal(response.status, 303);
        assert.equal(response.headers.get('set-cookie'), null);
        assert.ok(['/admin/login?error=invalid', '/admin/login?error=limited'].includes(location));
        return location;
      });
      assert.equal(errors.filter((error) => error.endsWith('invalid')).length, 10);
      assert.equal(errors.filter((error) => error.endsWith('limited')).length, 6);
      assert.equal((await windowRow()).attempts, 11);
      assert.equal(await sessionCount(), 0);
      for (const target of [base, replica]) {
        expectDenied(
          await post(target, loginPath, { password }),
          303,
          '/admin/login?error=limited',
        );
      }
      await expireWindow();
      const recovered = await recordCookie(await post(replica, loginPath, { password }));
      assert.equal((await get(base, '/admin', recovered.cookie)).status, 200);
      assert.equal(await windowRow(), null);
      await post(base, '/admin/logout', {}, { cookie: recovered.cookie });
      expectLoginRedirect(await get(replica, '/admin', recovered.cookie));
      await assertEmpty();
      console.log(
        '[auth-security] #59: 16 concurrent HTTP attempts across two replicas, exactly 10 invalid and 6 limited, shared recovery and revocation verified.',
      );
    });
  });
} finally {
  try {
    if (ownsFixture) {
      // Delete only digests issued by this test; the singleton was initially empty.
      await db.query('DELETE FROM "AdminSession" WHERE digest = ANY($1::text[])', [[...digests]]);
      await db.query('DELETE FROM "AdminLoginWindow" WHERE id = 1');
    }
  } finally {
    await db.end();
  }
}
