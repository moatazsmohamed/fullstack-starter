import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { chromium } from 'playwright';
import { assertAdminHeaders } from './security-headers.mjs';

const MEDIA = 'application/x-www-form-urlencoded';
const MAX = 48 * 1024;
const productRoute = '/admin/products';
const resourceRoute = '/admin/resources/submit';
const loginRoute = '/admin/login/submit';
const bodyOf = (fields) => new URLSearchParams(fields).toString();

// This suite writes synthetic fixtures, so fail closed before connecting to a
// shared/production database. The CI database is created and removed per run.
export function inputSecurityDatabase(baseUrl) {
  const base = new URL(baseUrl);
  assert.equal(base.protocol, 'http:');
  assert.ok(['127.0.0.1', '[::1]'].includes(base.hostname));
  assert.ok(!base.username && !base.password);
  let db;
  try {
    db = new URL(process.env.DATABASE_URL ?? '');
  } catch {
    throw new Error('Input regression requires a local dedicated disposable database.');
  }
  assert.equal(db.protocol, 'postgresql:');
  assert.ok(['127.0.0.1', '[::1]'].includes(db.hostname));
  assert.ok(!db.search && !db.hash);
  assert.match(db.pathname, /^\/starter_(?:audit|input)_disposable_[a-z0-9_]+$/);
  return { url: process.env.DATABASE_URL, name: db.pathname.slice(1) };
}

function chunked(encoded) {
  const bytes = new TextEncoder().encode(encoded);
  let offset = 0;
  return new ReadableStream({
    pull(controller) {
      if (offset === bytes.length) return controller.close();
      const next = Math.min(offset + 4096, bytes.length);
      controller.enqueue(bytes.subarray(offset, next));
      offset = next;
    },
  });
}

export async function runInputSecurityFlow(baseUrl, password) {
  const db = inputSecurityDatabase(baseUrl);
  const pool = new pg.Pool({ connectionString: db.url, max: 1 });
  const prefix = 'input-' + randomBytes(12).toString('hex');
  const productName = 'دليل API ' + prefix;
  const resourceSlug = prefix + '-base';
  const productFields = {
    intent: 'create',
    name: productName,
    description: 'شرح + % _ \\ & = 😀',
    price: '١۲٫٣۵',
  };
  const resourceFields = {
    intent: 'create',
    slug: resourceSlug,
    title: 'دليل API ' + prefix,
    description: 'شرح + % _ \\ & = 😀',
  };
  let cookie;
  let ownsFixture = false;
  let browser;
  const post = async (path, body, { type = MEDIA, native = false, authenticated = true } = {}) => {
    const headers = { 'Content-Type': type, Origin: baseUrl };
    if (!native) headers.Accept = 'application/json';
    if (authenticated && cookie) headers.Cookie = cookie;
    return assertAdminHeaders(
      await fetch(baseUrl + path, {
        method: 'POST',
        headers,
        body,
        redirect: 'manual',
        signal: AbortSignal.timeout(20000),
        ...(body instanceof ReadableStream ? { duplex: 'half' } : {}),
      }),
      path + ' input regression',
    );
  };
  const json = async (path, fields, status, expected) => {
    const response = await post(path, bodyOf(fields));
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), expected);
  };
  const fixtureCounts = async () => {
    const products = await pool.query(
      'SELECT count(*)::int AS n FROM "Product" WHERE strpos(name, $1) > 0',
      [prefix],
    );
    const resources = await pool.query(
      'SELECT count(*)::int AS n FROM "Resource" WHERE strpos(slug, $1) = 1',
      [prefix],
    );
    return [products.rows[0].n, resources.rows[0].n];
  };
  const authCounts = async () =>
    (
      await pool.query(
        'SELECT (SELECT count(*)::int FROM "AdminSession") AS sessions, (SELECT count(*)::int FROM "AdminLoginWindow") AS windows',
      )
    ).rows[0];
  try {
    assert.equal((await pool.query('SELECT current_database() AS name')).rows[0].name, db.name);
    assert.deepEqual(await fixtureCounts(), [0, 0]);
    ownsFixture = true;

    // #60: malformed requests with a valid password must never sign in or
    // consume an attempt. Password is synthetic per built-server process.
    const before = await authCounts();
    assert.equal(before.windows, 0, 'No pre-existing login window allowed.');
    for (const malformed of [
      [bodyOf({ password }), 'text/plain'],
      [bodyOf({ password }) + '&probe=%GG', MEDIA],
      [bodyOf({ password }) + '&probe=%FF', MEDIA],
      [bodyOf({ password }) + '&password=second', MEDIA],
      [bodyOf({ password }) + '&pad=' + 'x'.repeat(MAX), MEDIA],
    ]) {
      const denied = await post(loginRoute, malformed[0], {
        type: malformed[1],
        native: true,
        authenticated: false,
      });
      assert.equal(denied.status, 303);
      assert.equal(denied.headers.get('location'), '/admin/login?error=invalid');
      assert.equal(denied.headers.get('set-cookie'), null);
    }
    assert.deepEqual(await authCounts(), before);
    const login = await post(loginRoute, bodyOf({ password }), {
      native: true,
      authenticated: false,
    });
    assert.equal(login.status, 303);
    assert.equal(login.headers.get('location'), '/admin');
    cookie = login.headers.get('set-cookie').split(';')[0];

    // Across both real mutation endpoints: valid intent/identity but incorrect
    // media type, malformed percent escape/key/value, and oversized bodies.
    for (const [path, fields] of [
      [productRoute, productFields],
      [resourceRoute, resourceFields],
    ]) {
      const valid = bodyOf(fields);
      const malformed = [
        [valid, 'application/json'],
        [valid, 'multipart/form-data; boundary=synthetic'],
        [valid, 'application/x-www-form-urlencoded; charset=iso-8859-1'],
        [valid.replace(/description=[^&]*/, 'description=%'), MEDIA],
        [valid.replace(/description=[^&]*/, 'description=%C0%AF'), MEDIA],
        [valid.replace(/description=[^&]*/, 'description=%ED%A0%80'), MEDIA],
        [valid + '&%GG=bad', MEDIA],
        [
          Buffer.concat([
            Buffer.from(valid.replace(/description=[^&]*/, 'description=broken')),
            Buffer.from([0xc3, 0x28]),
          ]),
          MEDIA,
        ],
        [valid + '&pad=' + 'x'.repeat(MAX), MEDIA],
        [chunked(valid + '&pad=' + 'x'.repeat(MAX)), MEDIA],
      ];
      for (const [body, type] of malformed) {
        const denied = await post(path, body, { type });
        assert.equal(denied.status, 400);
        assert.deepEqual(await denied.json(), { ok: false, error: 'invalid' });
      }
      const native = await post(path, valid.replace(/description=[^&]*/, 'description=%FF'), {
        native: true,
      });
      assert.equal(native.status, 303);
      assert.equal(
        new URL(native.headers.get('location'), baseUrl).searchParams.get('error'),
        'invalid',
      );
    }
    assert.deepEqual(await fixtureCounts(), [0, 0]);
    // Positive form decode: both plus/percent escaping and UTF-8 exactly preserved.
    const positive = await post(productRoute, bodyOf(productFields), {
      type: MEDIA + '; charset=UTF-8',
    });
    assert.equal(positive.status, 201);
    const savedProduct = (
      await pool.query(
        'SELECT "name", "description", "priceCents" FROM "Product" WHERE name = $1',
        [productName],
      )
    ).rows[0];
    assert.deepEqual(savedProduct, {
      name: productName,
      description: productFields.description,
      priceCents: 1235,
    });
    const savedResource = await post(resourceRoute, bodyOf(resourceFields), { native: true });
    assert.equal(savedResource.status, 303);
    assert.equal(savedResource.headers.get('location'), '/admin/resources?status=created');
    const stored = (
      await pool.query('SELECT title, description FROM "Resource" WHERE slug = $1', [resourceSlug])
    ).rows[0];
    assert.deepEqual(stored, {
      title: resourceFields.title,
      description: resourceFields.description,
    });
    console.log(
      '[input #60] Built server: unsupported media/charset, malformed key/percent/raw UTF-8, duplicate login password, declared and chunked 48 KiB overflow rejected with no fixture/auth mutation. Valid native and enhanced UTF-8 round-trip.',
    );

    // #61: meaningful field codes, exact ID/slug limits and mixed script.
    await json(productRoute, { ...productFields, name: productName + '\u0000' }, 400, {
      ok: false,
      error: 'invalid',
      fields: { name: 'format' },
    });
    await json(productRoute, { ...productFields, description: 'a\u0085b' }, 400, {
      ok: false,
      error: 'invalid',
      fields: { description: 'format' },
    });
    await json(resourceRoute, { ...resourceFields, title: resourceFields.title + '\t' }, 400, {
      ok: false,
      error: 'invalid',
      fields: { title: 'format' },
    });
    const validSlug = prefix + 'a'.repeat(80 - prefix.length);
    for (const [slug, issue] of [
      [validSlug + 'a', 'length'],
      [prefix + '-UPPER', 'format'],
      [prefix + '-control\n', 'format'],
    ]) {
      await json(resourceRoute, { ...resourceFields, slug }, 400, {
        ok: false,
        error: 'invalid',
        fields: { slug: issue },
      });
    }
    await json(
      resourceRoute,
      {
        ...resourceFields,
        slug: validSlug,
        title: 'مختلط العربية English 日本語 😀',
        description: 'سطر أول\r\nLine 2\t中文',
      },
      201,
      { ok: true, status: 'created' },
    );
    const id = prefix + 'X'.repeat(128 - prefix.length);
    await json(productRoute, { ...productFields, intent: 'update', id }, 404, {
      ok: false,
      error: 'missing',
    });
    for (const badId of [id + 'a', id + '\n']) {
      await json(productRoute, { ...productFields, intent: 'update', id: badId }, 400, {
        ok: false,
        error: 'invalid',
        fields: {},
      });
      await json(
        resourceRoute,
        { ...resourceFields, intent: 'update', id: badId, revision: '0' },
        400,
        { ok: false, error: 'invalid', fields: {} },
      );
    }
    await json(resourceRoute, { ...resourceFields, intent: 'update', id, revision: '0' }, 409, {
      ok: false,
      error: 'conflict',
    });
    for (const slug of [validSlug + 'a', prefix + '-UPPER', prefix + '-control\n']) {
      const result = await fetch(baseUrl + '/api/resources/' + encodeURIComponent(slug));
      assert.equal(result.status, 404);
      assert.deepEqual(await result.json(), { error: 'resource_not_found' });
    }
    assert.equal((await fetch(baseUrl + '/api/resources/' + validSlug)).status, 200);
    assert.deepEqual(await fixtureCounts(), [1, 2]);
    console.log(
      '[input #61] Mixed Arabic/Persian/English/Japanese/emoji accepted; controls and invalid IDs/slugs rejected; 80-character slug accepted, 128-character IDs safely missing/conflict, 129 rejected.',
    );

    // #62: positive literal LIKE matches and decoys distinguish escaped from
    // wildcard broadening; a real browser checks the rendered DOM in both locales.
    const fixtures = [];
    const markerSymbols = ['%', '_', '\\', 'X', ''];
    for (const [index, symbol] of markerSymbols.entries()) {
      const marker = prefix + symbol + 'literal';
      const slug = prefix + '-wild-' + index;
      const tag = '<em data-input-probe="' + prefix + '">literal</em>';
      const title = 'دليل ' + marker + ' ' + tag;
      const titleEn = 'Guide ' + marker + ' ' + tag;
      const description = 'شرح & "quoted" ' + tag;
      const descriptionEn = 'Details & "quoted" ' + tag;
      await json(
        resourceRoute,
        { intent: 'create', slug, title, titleEn, description, descriptionEn },
        201,
        { ok: true, status: 'created' },
      );
      await json(
        productRoute,
        { intent: 'create', name: marker, description: 'Product literal fixture', price: '1' },
        201,
        { ok: true, status: 'created' },
      );
      fixtures.push({ marker, slug, title, titleEn, description, descriptionEn });
    }
    browser = await chromium.launch(
      process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
        ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
        : {},
    );
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route('**/*', (route) =>
      new URL(route.request().url()).origin === baseUrl ? route.continue() : route.abort(),
    );
    await context.addCookies([
      { name: cookie.split('=')[0], value: cookie.split('=')[1], url: baseUrl },
    ]);
    const page = await context.newPage();
    const probe = '[data-input-probe="' + prefix + '"]';
    for (const fixture of fixtures.slice(0, 3)) {
      const query = '?q=' + encodeURIComponent(fixture.marker);
      const api = await fetch(baseUrl + '/api/resources' + query);
      assert.equal(api.status, 200);
      assert.deepEqual(await api.json(), {
        resources: [
          {
            slug: fixture.slug,
            title: fixture.title,
            description: fixture.description,
          },
        ],
      });
      for (const [locale, root, title, description] of [
        ['ar', '/', fixture.title, fixture.description],
        ['en', '/en', fixture.titleEn, fixture.descriptionEn],
      ]) {
        assert.equal((await page.goto(baseUrl + root + query)).status(), 200);
        const card = page.locator('article');
        assert.equal(await card.count(), 1);
        assert.equal(await card.locator('h3 bdi').textContent(), title);
        assert.equal(await card.locator('p bdi').textContent(), description);
        assert.equal(await card.locator('code').textContent(), fixture.slug);
        assert.equal(await page.locator(probe).count(), 0);
        const destination = (locale === 'ar' ? '' : '/en') + '/resources/' + fixture.slug;
        assert.equal(await card.locator('h3 a').getAttribute('href'), destination);
        assert.equal((await page.goto(baseUrl + destination)).status(), 200);
        const detail = page.locator('article');
        assert.equal(await detail.locator('h1 bdi').textContent(), title);
        assert.equal(await detail.locator('p bdi').textContent(), description);
        assert.equal(await page.locator(probe).count(), 0);
      }
      assert.equal((await page.goto(baseUrl + '/admin/resources' + query)).status(), 200);
      assert.equal(await page.locator('article').count(), 1);
      assert.equal(await page.locator('article h3 bdi').textContent(), fixture.title);
      assert.equal(await page.locator(probe).count(), 0);
      assert.equal((await page.goto(baseUrl + '/admin' + query)).status(), 200);
      assert.equal(await page.locator('article').count(), 1);
      assert.equal(await page.locator('article input[name=name]').inputValue(), fixture.marker);
    }
    await context.close();
    console.log(
      '[input #62] Real PostgreSQL literal %, _ and backslash positive vs decoy matches: exact API, both AR/EN Chromium catalog/detail, admin resource/product search; HTML-looking text remains literal DOM text, no injected element.',
    );
  } finally {
    try {
      try {
        await browser?.close();
      } finally {
        if (cookie) await post('/admin/logout', '', { native: true });
      }
    } finally {
      try {
        if (ownsFixture) {
          await pool.query('DELETE FROM "Product" WHERE strpos(name, $1) > 0', [prefix]);
          await pool.query('DELETE FROM "Resource" WHERE strpos(slug, $1) = 1', [prefix]);
        }
      } finally {
        await pool.end();
      }
    }
  }
}
