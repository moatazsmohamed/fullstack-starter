import 'dotenv/config';
import assert from 'node:assert/strict';
import pg from 'pg';
import { randomBytes, createHmac } from 'node:crypto';
import { assertAdminHeaders } from './security-headers.mjs';

const { Pool } = pg;
const FORM_CONTENT_TYPE = 'application/x-www-form-urlencoded';

function isLoopbackHost(hostname) {
  const normalized = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  return (
    normalized === 'localhost' ||
    normalized === '::1' ||
    /^127\.(?:\d{1,3}\.){2}\d{1,3}$/.test(normalized)
  );
}

function assertLoopbackBaseUrl(baseUrl) {
  const parsed = new URL(baseUrl);
  assert.equal(
    parsed.protocol,
    'http:',
    'the admin flow must use HTTP on the disposable local service',
  );
  assert.ok(
    isLoopbackHost(parsed.hostname),
    `the admin flow target must be loopback: ${parsed.hostname}`,
  );
  assert.ok(
    !parsed.username && !parsed.password,
    'the admin flow URL must not contain credentials',
  );
}

function assertLoopbackDatabase() {
  const databaseUrl = process.env.DATABASE_URL;
  assert.ok(databaseUrl, 'DATABASE_URL is required for the admin integration flow');
  const parsed = new URL(databaseUrl);
  assert.equal(parsed.protocol, 'postgresql:', 'the admin integration flow requires PostgreSQL');
  assert.ok(
    isLoopbackHost(parsed.hostname),
    `DATABASE_URL must use a loopback host: ${parsed.hostname}`,
  );
  return databaseUrl;
}

function formBody(fields) {
  return new URLSearchParams(fields).toString();
}

function redirectPath(response, baseUrl) {
  const location = response.headers.get('location');
  assert.ok(location, `HTTP ${response.status} response should include a Location header`);
  return new URL(location, baseUrl).pathname;
}

function sessionCookie(response) {
  const setCookies = response.headers.getSetCookie?.() ?? [];
  const setCookie = setCookies[0] ?? response.headers.get('set-cookie');
  assert.ok(setCookie, 'successful login should set an admin session cookie');
  assert.match(setCookie, /;\s*HttpOnly(?:;|$)/i, 'admin session cookie should be HttpOnly');
  assert.match(
    setCookie,
    /;\s*SameSite=Strict(?:;|$)/i,
    'admin session cookie should use SameSite=Strict',
  );
  const cookie = setCookie.split(';', 1)[0];
  assert.match(cookie, /^[^=;]+=.+$/, 'admin session cookie should have a value');
  return cookie;
}

async function get(baseUrl, path, cookie) {
  const headers = cookie ? { Cookie: cookie } : undefined;
  const response = await fetch(`${baseUrl}${path}`, { headers, redirect: 'manual' });
  return path === '/admin' || path.startsWith('/admin?') || path.startsWith('/admin/')
    ? assertAdminHeaders(response, `GET ${path}`)
    : response;
}

async function postForm(baseUrl, path, fields, cookie) {
  const headers = {
    'Content-Type': FORM_CONTENT_TYPE,
    Origin: baseUrl,
  };
  if (cookie) headers.Cookie = cookie;
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers,
    body: formBody(fields),
    redirect: 'manual',
  });
  return assertAdminHeaders(response, `POST ${path} (${response.status})`);
}

async function queryProduct(pool, name) {
  const result = await pool.query(
    'SELECT "id", "name", "description", "priceCents" FROM "Product" WHERE "name" = $1',
    [name],
  );
  return result.rows[0] ?? null;
}

async function deleteTestProducts(pool, names) {
  await pool.query('DELETE FROM "Product" WHERE "name" = ANY($1::text[])', [names]);
}

function uniqueProductName() {
  return `admin-smoke-${randomBytes(12).toString('hex')}`;
}

export async function runAdminFlow({ baseUrl, adminPassword }) {
  assertLoopbackBaseUrl(baseUrl);
  assert.ok(
    typeof adminPassword === 'string' && adminPassword.length >= 20,
    'admin password must be generated per test',
  );
  const databaseUrl = assertLoopbackDatabase();
  const pool = new Pool({ connectionString: databaseUrl, max: 1 });
  const productName = uniqueProductName();
  const updatedProductName = `${productName}-updated`;
  const unauthenticatedName = `${productName}-unauthenticated`;
  const description = 'Created by the local admin integration flow.';
  const updatedDescription = 'Updated by the local admin integration flow.';
  let cookie;
  const discoverySlugs = [];
  const productFixtures = [];
  const auditTargetIds = [];
  const auditActions = async (id) =>
    (
      await pool.query(
        'SELECT "action" FROM "AdminAudit" WHERE "targetId" = $1 ORDER BY "occurredAt", "id"',
        [id],
      )
    ).rows.map((row) => row.action);
  const resourceSlug = 'smoke-' + randomBytes(12).toString('hex');
  const resourceTitle = 'AAA ' + resourceSlug + ' مورد تجريبي';
  const resourceFields = {
    intent: 'create',
    slug: resourceSlug,
    title: resourceTitle,
    description: 'وصف اختباري',
  };
  const resourceRoute = '/admin/resources/submit';
  const lookupResource = async () =>
    (
      await pool.query(
        'SELECT "id", "title", "description", "revision", "status", "category" FROM "Resource" WHERE "slug" = $1',
        [resourceSlug],
      )
    ).rows[0] ?? null;
  const result = (response, key) =>
    new URL(response.headers.get('location'), baseUrl).searchParams.get(key);

  try {
    const unauthenticatedPage = await get(baseUrl, '/admin');
    assert.ok(
      [301, 302, 303, 307, 308].includes(unauthenticatedPage.status),
      'unauthenticated /admin should redirect',
    );
    assert.equal(redirectPath(unauthenticatedPage, baseUrl), '/admin/login');

    const unauthenticatedWrite = await postForm(baseUrl, '/admin/products', {
      intent: 'create',
      name: unauthenticatedName,
      description,
      price: '12.35',
    });
    assert.ok(
      [301, 302, 303, 307, 308, 401, 403].includes(unauthenticatedWrite.status),
      'unauthenticated product writes must be rejected',
    );
    if (unauthenticatedWrite.status >= 300 && unauthenticatedWrite.status < 400) {
      assert.equal(redirectPath(unauthenticatedWrite, baseUrl), '/admin/login');
    }
    assert.equal(
      await queryProduct(pool, unauthenticatedName),
      null,
      'unauthenticated product write must not create a row',
    );

    const noResourceAccess = await get(baseUrl, '/admin/resources');
    assert.equal(redirectPath(noResourceAccess, baseUrl), '/admin/login');
    const anonymousResource = await postForm(baseUrl, resourceRoute, resourceFields);
    assert.equal(redirectPath(anonymousResource, baseUrl), '/admin/login');
    assert.equal(await lookupResource(), null);

    const wrongLogin = await postForm(baseUrl, '/admin/login/submit', {
      password: `${adminPassword}-wrong`,
    });
    assert.ok(
      [303, 400, 401].includes(wrongLogin.status),
      'wrong admin login should be handled as an authentication failure',
    );
    if (wrongLogin.status >= 300 && wrongLogin.status < 400) {
      assert.equal(redirectPath(wrongLogin, baseUrl), '/admin/login');
    }
    assert.equal(
      wrongLogin.headers.get('set-cookie'),
      null,
      'wrong admin login must not issue a session',
    );

    const successfulLogin = await postForm(baseUrl, '/admin/login/submit', {
      password: adminPassword,
    });
    assert.equal(successfulLogin.status, 303, 'successful admin login should redirect with 303');
    assert.equal(redirectPath(successfulLogin, baseUrl), '/admin');
    cookie = sessionCookie(successfulLogin);

    const authenticatedPage = await get(baseUrl, '/admin', cookie);
    assert.equal(
      authenticatedPage.status,
      200,
      'the session cookie should authenticate GET /admin',
    );
    const initialAdminHtml = await authenticatedPage.text();
    assert.ok(
      !initialAdminHtml.includes(productName),
      'the generated product name should be isolated before creation',
    );

    const createProduct = await postForm(
      baseUrl,
      '/admin/products',
      {
        intent: 'create',
        name: productName,
        description,
        price: '12.35',
      },
      cookie,
    );
    assert.equal(createProduct.status, 303, 'creating a product should redirect with 303');
    assert.equal(new URL(createProduct.headers.get('location'), baseUrl).pathname, '/admin');
    assert.equal(
      new URL(createProduct.headers.get('location'), baseUrl).searchParams.get('status'),
      'created',
    );

    const createdProduct = await queryProduct(pool, productName);
    assert.ok(createdProduct, 'the authenticated create should persist a product');
    assert.equal(createdProduct.priceCents, 1235, '12.35 should persist as 1235 cents');
    auditTargetIds.push(createdProduct.id);
    const afterCreateHtml = await (await get(baseUrl, '/admin', cookie)).text();
    assert.ok(
      afterCreateHtml.includes(productName),
      'the admin listing should show the created product',
    );

    const updateProduct = await postForm(
      baseUrl,
      '/admin/products',
      {
        intent: 'update',
        id: createdProduct.id,
        name: updatedProductName,
        description: updatedDescription,
        price: '18.75',
      },
      cookie,
    );
    assert.equal(updateProduct.status, 303, 'updating a product should redirect with 303');
    assert.equal(new URL(updateProduct.headers.get('location'), baseUrl).pathname, '/admin');
    assert.equal(
      new URL(updateProduct.headers.get('location'), baseUrl).searchParams.get('status'),
      'updated',
    );

    const updatedProduct = await queryProduct(pool, updatedProductName);
    assert.ok(updatedProduct, 'the update should persist the new product name');
    assert.equal(updatedProduct.id, createdProduct.id, 'the update should retain the product id');
    assert.equal(updatedProduct.priceCents, 1875, 'the updated price should persist as 1875 cents');
    assert.equal(
      await queryProduct(pool, productName),
      null,
      'the old product name should no longer be present',
    );

    // Flat JSON codes only; invalid or repeated fields must not write and must not echo input.
    const productJson = async (fields, session = cookie, path = '/admin/products') =>
      assertAdminHeaders(
        await fetch(baseUrl + path, {
          method: 'POST',
          headers: {
            Origin: baseUrl,
            Cookie: session,
            'Content-Type': FORM_CONTENT_TYPE,
            Accept: 'application/json',
          },
          body: typeof fields === 'string' ? fields : formBody(fields),
          redirect: 'manual',
        }),
        `POST ${path} (JSON)`,
      );
    const invalidEdit = await productJson({
      intent: 'update',
      id: createdProduct.id,
      name: ' ',
      price: '12.345',
      description: 'x'.repeat(2001),
    });
    assert.equal(invalidEdit.status, 400);
    assert.match(invalidEdit.headers.get('cache-control'), /no-store/);
    assert.deepEqual(await invalidEdit.json(), {
      ok: false,
      error: 'invalid',
      fields: { name: 'required', price: 'format', description: 'length' },
    });
    const duplicatePrice = await productJson(
      formBody({ intent: 'update', id: createdProduct.id, name: 'Changed', price: '0.29' }) +
        '&price=0.30',
    );
    assert.deepEqual(await duplicatePrice.json(), {
      ok: false,
      error: 'invalid',
      fields: { price: 'duplicate' },
    });
    assert.deepEqual(await queryProduct(pool, updatedProductName), updatedProduct);
    const exactPrice = await productJson({
      intent: 'update',
      id: createdProduct.id,
      name: updatedProductName,
      description: updatedDescription,
      price: '٠٫٢٩',
    });
    assert.equal(exactPrice.status, 200);
    assert.deepEqual(await exactPrice.json(), { ok: true, status: 'updated' });
    assert.equal((await queryProduct(pool, updatedProductName)).priceCents, 29);

    // Tied timestamps and escaped SQL LIKE characters provide deterministic literal search.
    const productPrefix = 'smoke-products-' + randomBytes(10).toString('hex');
    for (let i = 0; i < 10; i++) {
      const id = productPrefix + '-' + String(i).padStart(2, '0');
      productFixtures.push(id);
      await pool.query(
        'INSERT INTO "Product" ("id","name","description","priceCents","createdAt","updatedAt") VALUES ($1,$2,$3,29,$4,$4)',
        [id, productPrefix + ' item ' + i, 'fixture_%', new Date('2024-01-01T00:00:00Z')],
      );
    }
    const productPage = async (query) => (await get(baseUrl, '/admin?' + query, cookie)).text();
    const q = 'q=' + encodeURIComponent(productPrefix);
    const p1 = await productPage(q);
    const p2 = await productPage(q + '&page=2');
    for (const id of productFixtures.slice(2).reverse())
      assert.ok(p1.includes('>' + id + '</span>'));
    for (const id of productFixtures.slice(0, 2)) {
      assert.ok(!p1.includes('>' + id + '</span>'));
      assert.ok(p2.includes('>' + id + '</span>'));
    }
    assert.ok(
      p1.indexOf('>' + productFixtures[9] + '</span>') <
        p1.indexOf('>' + productFixtures[8] + '</span>'),
    );
    assert.match(p1, /page=2#products/);
    assert.match(await productPage(q + '&page=999999999'), /صفحة .*2.* من .*2/);
    assert.match(await productPage('q=does-not-exist-' + productPrefix), /لا توجد منتجات مطابقة/);
    assert.ok(
      (await productPage('q=' + encodeURIComponent('fixture_%'))).includes(productFixtures[9]),
    );
    assert.match(
      await productPage('q=' + encodeURIComponent('fixture__')),
      /لا توجد منتجات مطابقة/,
    );
    const contextWrite = await postForm(
      baseUrl,
      '/admin/products?' + q + '&page=2',
      {
        intent: 'update',
        id: productFixtures[0],
        name: productPrefix + ' updated',
        price: '9999999.99',
      },
      cookie,
    );
    assert.equal(result(contextWrite, 'q'), productPrefix);
    assert.equal(result(contextWrite, 'page'), '2');
    assert.equal(result(contextWrite, 'status'), 'updated');
    assert.equal((await queryProduct(pool, productPrefix + ' updated')).priceCents, 999999999);
    await pool.query('DELETE FROM "Product" WHERE "id" = ANY($1::text[])', [productFixtures]);

    const deleteWithoutConfirmation = await postForm(
      baseUrl,
      '/admin/products',
      {
        intent: 'delete',
        id: createdProduct.id,
      },
      cookie,
    );
    assert.ok(
      [303, 400, 422].includes(deleteWithoutConfirmation.status),
      'deletion without confirmation should be rejected',
    );
    assert.ok(
      await queryProduct(pool, updatedProductName),
      'deletion without confirm=yes must retain the product',
    );

    assert.deepEqual(await auditActions(createdProduct.id), []);
    // Fault injection is limited to this synthetic record in the disposable test DB.
    // If the log cannot be persisted, the matching product deletion must roll back.
    const constraint = 'audit_smoke_failure_' + randomBytes(8).toString('hex');
    assert.match(createdProduct.id, /^[A-Za-z0-9_-]+$/);
    await pool.query(
      'ALTER TABLE "AdminAudit" ADD CONSTRAINT "' +
        constraint +
        '" CHECK ("targetId" <> \'' +
        createdProduct.id +
        "') NOT VALID",
    );
    try {
      const failure = await productJson({
        intent: 'delete',
        id: createdProduct.id,
        confirm: 'yes',
      });
      assert.equal(failure.status, 503);
      assert.deepEqual(await failure.json(), { ok: false, error: 'unavailable' });
      assert.ok(await queryProduct(pool, updatedProductName));
      assert.deepEqual(await auditActions(createdProduct.id), []);
    } finally {
      await pool.query('ALTER TABLE "AdminAudit" DROP CONSTRAINT "' + constraint + '"');
    }
    const deleteProduct = await postForm(
      baseUrl,
      '/admin/products',
      {
        intent: 'delete',
        id: createdProduct.id,
        confirm: 'yes',
      },
      cookie,
    );
    assert.equal(deleteProduct.status, 303, 'confirmed deletion should redirect with 303');
    assert.equal(new URL(deleteProduct.headers.get('location'), baseUrl).pathname, '/admin');
    assert.equal(
      new URL(deleteProduct.headers.get('location'), baseUrl).searchParams.get('status'),
      'deleted',
    );
    assert.equal(
      await queryProduct(pool, updatedProductName),
      null,
      'confirm=yes should delete the product',
    );

    assert.deepEqual(await auditActions(createdProduct.id), ['product_deleted']);
    const repeatedDelete = await postForm(
      baseUrl,
      '/admin/products',
      {
        intent: 'delete',
        id: createdProduct.id,
        confirm: 'yes',
      },
      cookie,
    );
    assert.equal(result(repeatedDelete, 'error'), 'missing');
    assert.deepEqual(await auditActions(createdProduct.id), ['product_deleted']);

    const resourcePage = await get(baseUrl, '/admin/resources', cookie);
    assert.equal(resourcePage.status, 200);
    assert.match(await resourcePage.text(), /إدارة الموارد/);
    const crossOrigin = await fetch(baseUrl + resourceRoute, {
      method: 'POST',
      headers: {
        'Content-Type': FORM_CONTENT_TYPE,
        Origin: 'https://example.invalid',
        Cookie: cookie,
      },
      body: formBody(resourceFields),
      redirect: 'manual',
    });
    assert.equal(crossOrigin.status, 403);
    assertAdminHeaders(crossOrigin, 'cross-origin resource rejection');
    for (const path of ['/admin/login/submit', '/admin/logout', '/admin/products']) {
      const rejected = await fetch(baseUrl + path, {
        method: 'POST',
        headers: {
          Origin: 'https://example.invalid',
          'Content-Type': FORM_CONTENT_TYPE,
          Cookie: cookie,
        },
        body: '',
        redirect: 'manual',
      });
      assert.equal(rejected.status, 403);
      assertAdminHeaders(rejected, `cross-origin ${path}`);
    }
    assert.equal(await lookupResource(), null);
    const invalidResource = await postForm(
      baseUrl,
      resourceRoute,
      { ...resourceFields, slug: 'bad/slug' },
      cookie,
    );
    assert.equal(result(invalidResource, 'error'), 'invalid');
    const createdResource = await postForm(
      baseUrl,
      resourceRoute,
      { ...resourceFields, initialStatus: 'draft' },
      cookie,
    );
    assert.equal(createdResource.status, 303);
    assert.equal(result(createdResource, 'status'), 'created');
    const resource = await lookupResource();
    auditTargetIds.push(resource.id);
    const adminSearch = await (
      await get(baseUrl, '/admin/resources?q=' + resourceSlug, cookie)
    ).text();
    assert.match(adminSearch, /data-translation="original"/);
    assert.ok(adminSearch.includes(resourceTitle));
    const unmatchedAdmin = await (
      await get(baseUrl, '/admin/resources?q=nonexistent-smoke-admin-query', cookie)
    ).text();
    assert.match(unmatchedAdmin, /لا توجد موارد مطابقة/);

    assert.ok(resource);
    assert.equal(resource.status, 'draft');
    assert.equal(resource.category, 'general');
    const assertPrivate = async () => {
      const privateDetail = await get(baseUrl, '/api/resources/' + resourceSlug);
      assert.equal(privateDetail.status, 404);
      assert.deepEqual(await privateDetail.json(), { error: 'resource_not_found' });
      assert.deepEqual(await (await get(baseUrl, '/api/resources?q=' + resourceSlug)).json(), {
        resources: [],
      });
      for (const path of ['/?q=', '/en?q=']) {
        const html = await (await get(baseUrl, path + encodeURIComponent(resourceSlug))).text();
        assert.ok(!html.includes('<code') || !html.includes('>' + resourceSlug + '</code>'));
        assert.ok(!html.includes(resourceTitle));
      }
      for (const path of ['/?category=frontend&q=', '/en?category=frontend&q=']) {
        const html = await (await get(baseUrl, path + resourceSlug)).text();
        assert.ok(!html.includes(resourceTitle));
      }
      for (const path of ['/resources/', '/en/resources/']) {
        const detail = await get(baseUrl, path + resourceSlug);
        assert.equal(detail.status, 404);
        assert.ok(!(await detail.text()).includes(resourceTitle));
      }
      assert.ok(
        !(await (await get(baseUrl, '/api/resources?limit=12')).json()).resources.some(
          (item) => item.slug === resourceSlug,
        ),
      );
      assert.ok(
        !(await (await get(baseUrl, '/sitemap.xml')).text()).includes('/resources/' + resourceSlug),
      );
    };
    const lifecycle = async (intent, revision, extra = {}) =>
      postForm(
        baseUrl,
        resourceRoute,
        {
          intent,
          id: resource.id,
          revision: revision ?? String((await lookupResource()).revision),
          ...extra,
        },
        cookie,
      );
    await assertPrivate();
    assert.match(adminSearch, /data-resource-status="draft"/);
    assert.equal(result(await lifecycle('restore'), 'error'), 'conflict');
    assert.equal(result(await lifecycle('delete', '0', { confirm: 'yes' }), 'error'), 'conflict');
    assert.equal(result(await lifecycle('publish'), 'status'), 'published');
    assert.equal((await lookupResource()).status, 'published');
    assert.equal(result(await lifecycle('archive', '0'), 'error'), 'conflict');
    const publicArabic = await (await get(baseUrl, '/')).text();
    assert.ok(publicArabic.includes(resourceTitle));
    const publicEnglish = await (await get(baseUrl, '/en')).text();
    assert.ok(publicEnglish.includes(resourceTitle));
    assert.ok(publicEnglish.includes('Original Arabic content'));
    const publicApi = await (await get(baseUrl, '/api/resources?limit=12')).json();
    assert.ok(
      publicApi.resources.some(
        (item) => item.slug === resourceSlug && item.title === resourceTitle,
      ),
    );
    const publicDetail = await get(baseUrl, '/api/resources/' + resourceSlug);
    assert.equal(publicDetail.status, 200);
    assert.deepEqual(await publicDetail.json(), {
      resource: publicApi.resources.find((item) => item.slug === resourceSlug),
    });
    const fallbackDetail = await get(baseUrl, '/en/resources/' + resourceSlug);
    assert.equal(fallbackDetail.status, 200);
    const fallbackHtml = await fallbackDetail.text();
    assert.ok(fallbackHtml.includes(resourceTitle));
    assert.match(fallbackHtml, /<article[^>]*lang="ar"[^>]*dir="rtl"/);
    assert.match(fallbackHtml, /Original Arabic content/);
    const titleEn = 'English smoke translation ' + resourceSlug;
    const translated = await postForm(
      baseUrl,
      resourceRoute,
      {
        ...resourceFields,
        intent: 'update',
        id: resource.id,
        revision: String((await lookupResource()).revision),
        titleEn,
        descriptionEn: 'Independent English description',
        category: 'frontend',
      },
      cookie,
    );
    assert.equal(result(translated, 'status'), 'updated');
    assert.equal((await lookupResource()).category, 'frontend');
    for (const [path, label] of [
      ['/en', 'Frontend'],
      ['/', 'الواجهات'],
    ]) {
      const filtered = await (
        await get(baseUrl, path + '?category=frontend&q=' + resourceSlug)
      ).text();
      assert.match(filtered, /data-category="frontend"/);
      assert.ok(filtered.includes(label));
      const wrong = await (await get(baseUrl, path + '?category=backend&q=' + resourceSlug)).text();
      assert.equal([...wrong.matchAll(/<article(?:\s|>)/g)].length, 0);
    }
    const beforeInvalidCategory = await lookupResource();
    const categoryError = await fetch(baseUrl + resourceRoute, {
      method: 'POST',
      headers: {
        Origin: baseUrl,
        Cookie: cookie,
        'Content-Type': FORM_CONTENT_TYPE,
        Accept: 'application/json',
      },
      body: formBody({
        ...resourceFields,
        intent: 'update',
        id: resource.id,
        revision: String(beforeInvalidCategory.revision),
        category: 'bogus',
      }),
      redirect: 'manual',
    });
    assertAdminHeaders(categoryError, 'resource enhanced response');
    assert.equal(categoryError.status, 400);
    assert.deepEqual(await categoryError.json(), {
      ok: false,
      error: 'invalid',
      fields: { category: 'format' },
    });
    const categoryDuplicate = await fetch(baseUrl + resourceRoute, {
      method: 'POST',
      headers: {
        Origin: baseUrl,
        Cookie: cookie,
        'Content-Type': FORM_CONTENT_TYPE,
        Accept: 'application/json',
      },
      body:
        formBody({
          ...resourceFields,
          intent: 'update',
          id: resource.id,
          revision: String(beforeInvalidCategory.revision),
          category: 'guides',
        }) + '&category=backend',
      redirect: 'manual',
    });
    assertAdminHeaders(categoryDuplicate, 'resource enhanced response');
    assert.equal(categoryDuplicate.status, 400);
    assert.deepEqual(await categoryDuplicate.json(), {
      ok: false,
      error: 'invalid',
      fields: { category: 'duplicate' },
    });
    assert.deepEqual(await lookupResource(), beforeInvalidCategory);

    assert.match(
      await (await get(baseUrl, '/admin/resources?q=' + resourceSlug, cookie)).text(),
      /data-translation="authored"/,
    );

    const translatedPage = await (await get(baseUrl, '/en/resources/' + resourceSlug)).text();
    assert.ok(translatedPage.includes(titleEn));
    assert.match(translatedPage, /<article[^>]*lang="en"[^>]*dir="ltr"/);
    assert.ok(
      (await (await get(baseUrl, '/en?q=' + encodeURIComponent(titleEn))).text()).includes(titleEn),
    );
    assert.ok(
      (await (await get(baseUrl, '/resources/' + resourceSlug)).text()).includes(resourceTitle),
    );
    const originalApi = await (await get(baseUrl, '/api/resources?limit=12')).json();
    const originalItem = originalApi.resources.find((item) => item.slug === resourceSlug);
    assert.deepEqual(originalItem, {
      slug: resourceSlug,
      title: resourceTitle,
      description: resourceFields.description,
    });
    const afterLegacyEdit = await postForm(
      baseUrl,
      resourceRoute,
      {
        ...resourceFields,
        intent: 'update',
        id: resource.id,
        revision: String((await lookupResource()).revision),
      },
      cookie,
    );
    assert.equal(result(afterLegacyEdit, 'status'), 'updated');
    assert.equal((await lookupResource()).category, 'frontend');
    assert.ok(
      (await (await get(baseUrl, '/en/resources/' + resourceSlug)).text()).includes(titleEn),
    );
    assert.ok(
      (await (await get(baseUrl, '/sitemap.xml')).text()).includes('/resources/' + resourceSlug),
    );
    const half = await postForm(
      baseUrl,
      resourceRoute,
      {
        ...resourceFields,
        intent: 'update',
        id: resource.id,
        revision: String((await lookupResource()).revision),
        titleEn: 'Half',
      },
      cookie,
    );
    assert.equal(result(half, 'error'), 'invalid');
    const cleared = await postForm(
      baseUrl,
      resourceRoute,
      {
        ...resourceFields,
        intent: 'update',
        id: resource.id,
        revision: String((await lookupResource()).revision),
        titleEn: '',
        descriptionEn: '',
      },
      cookie,
    );
    assert.equal(result(cleared, 'status'), 'updated');
    assert.match(
      await (await get(baseUrl, '/en/resources/' + resourceSlug)).text(),
      /Original Arabic content/,
    );
    const duplicate = await postForm(baseUrl, resourceRoute, resourceFields, cookie);
    assert.equal(result(duplicate, 'error'), 'duplicate');
    const changedTitle = resourceTitle + ' updated';
    const updated = await postForm(
      baseUrl,
      resourceRoute,
      {
        ...resourceFields,
        intent: 'update',
        id: resource.id,
        revision: String((await lookupResource()).revision),
        title: changedTitle,
      },
      cookie,
    );
    assert.equal(result(updated, 'status'), 'updated');
    assert.equal((await lookupResource()).title, changedTitle);
    const revision = String((await lookupResource()).revision);
    const updateA = {
      ...resourceFields,
      intent: 'update',
      id: resource.id,
      revision,
      title: changedTitle,
    };
    const updateB = { ...updateA, title: changedTitle + ' concurrent' };
    const sameVersion = await Promise.all([
      postForm(baseUrl, resourceRoute, updateA, cookie),
      postForm(baseUrl, resourceRoute, updateB, cookie),
    ]);
    assert.equal(
      sameVersion.filter((response) => result(response, 'status') === 'updated').length,
      1,
    );
    assert.equal(
      sameVersion.filter((response) => result(response, 'error') === 'conflict').length,
      1,
    );
    const staleDelete = await postForm(
      baseUrl,
      resourceRoute,
      { intent: 'delete', id: resource.id, revision, confirm: 'yes' },
      cookie,
    );
    assert.equal(result(staleDelete, 'error'), 'conflict');
    const winner = await lookupResource();
    assert.equal(winner.revision, Number(revision) + 1);
    assert.ok([updateA.title, updateB.title].includes(winner.title));
    const noVersion = await postForm(
      baseUrl,
      resourceRoute,
      { ...resourceFields, intent: 'update', id: resource.id },
      cookie,
    );
    assert.equal(result(noVersion, 'error'), 'conflict');
    const invalidJson = await fetch(baseUrl + resourceRoute, {
      method: 'POST',
      headers: {
        Origin: baseUrl,
        Cookie: cookie,
        'Content-Type': FORM_CONTENT_TYPE,
        Accept: 'application/json',
      },
      body: formBody({ ...resourceFields, titleEn: 'Half', descriptionEn: '' }),
      redirect: 'manual',
    });
    assertAdminHeaders(invalidJson, 'resource enhanced response');
    assert.equal(invalidJson.status, 400);
    const fieldResult = await invalidJson.json();
    assert.deepEqual(fieldResult, {
      ok: false,
      error: 'invalid',
      fields: { titleEn: 'pair', descriptionEn: 'pair' },
    });
    const updatedPublic = await (await get(baseUrl, '/api/resources?limit=12')).json();
    assert.ok(
      updatedPublic.resources.some(
        (item) => item.slug === resourceSlug && item.title === winner.title,
      ),
    );
    assert.equal(
      result(
        await lifecycle('delete', String((await lookupResource()).revision), { confirm: 'yes' }),
        'error',
      ),
      'conflict',
    );
    assert.deepEqual(await auditActions(resource.id), []);
    const beforeArchive = await lookupResource();
    assert.equal(result(await lifecycle('archive'), 'status'), 'archived');
    assert.equal((await lookupResource()).status, 'archived');
    assert.deepEqual(await auditActions(resource.id), ['resource_archived']);
    assert.equal((await lookupResource()).title, beforeArchive.title);
    assert.match(
      await (await get(baseUrl, '/admin/resources?q=' + resourceSlug, cookie)).text(),
      /data-resource-status="archived"/,
    );
    await assertPrivate();
    assert.equal(result(await lifecycle('publish'), 'error'), 'conflict');
    assert.equal(result(await lifecycle('restore'), 'status'), 'restored');
    assert.equal((await lookupResource()).status, 'draft');
    await assertPrivate();
    assert.equal(result(await lifecycle('publish'), 'status'), 'published');
    assert.equal((await get(baseUrl, '/en/resources/' + resourceSlug)).status, 200);
    assert.equal(result(await lifecycle('archive'), 'status'), 'archived');
    const missingConfirm = await postForm(
      baseUrl,
      resourceRoute,
      { intent: 'delete', id: resource.id, revision: String((await lookupResource()).revision) },
      cookie,
    );
    assert.equal(result(missingConfirm, 'error'), 'confirm');
    assert.ok(await lookupResource());
    assert.deepEqual(await auditActions(resource.id), ['resource_archived', 'resource_archived']);
    const confirmedDelete = await postForm(
      baseUrl,
      resourceRoute,
      {
        intent: 'delete',
        id: resource.id,
        revision: String((await lookupResource()).revision),
        confirm: 'yes',
      },
      cookie,
    );
    assert.equal(result(confirmedDelete, 'status'), 'deleted');
    assert.deepEqual(await auditActions(resource.id), [
      'resource_archived',
      'resource_archived',
      'resource_deleted',
    ]);
    assert.equal(await lookupResource(), null);
    assert.equal((await get(baseUrl, '/en/resources/' + resourceSlug)).status, 404);
    assert.ok(
      !(await (await get(baseUrl, '/sitemap.xml')).text()).includes('/resources/' + resourceSlug),
    );
    const deletedDetail = await get(baseUrl, '/api/resources/' + resourceSlug);
    assert.equal(deletedDetail.status, 404);
    assert.deepEqual(await deletedDetail.json(), { error: 'resource_not_found' });
    const deletedPublic = await (await get(baseUrl, '/api/resources?limit=12')).json();
    assert.ok(!deletedPublic.resources.some((item) => item.slug === resourceSlug));

    // Eight matching resources with tied source titles prove deterministic pagination.
    const prefix = 'discovery-' + randomBytes(8).toString('hex');
    for (let index = 0; index < 8; index++) {
      const slug = prefix + '-' + index;
      discoverySlugs.push(slug);
      const response = await postForm(
        baseUrl,
        resourceRoute,
        {
          ...resourceFields,
          slug,
          title: prefix,
          description: 'Pagination fixture',
          category: 'guides',
        },
        cookie,
      );
      assert.equal(result(response, 'status'), 'created');
    }
    const apiPage1 = await (
      await get(baseUrl, '/api/resources?q=' + prefix + '&category=guides&limit=3')
    ).json();
    const apiPage2 = await (
      await get(baseUrl, '/api/resources?q=' + prefix + '&category=guides&limit=3&page=2')
    ).json();
    const apiPage3 = await (
      await get(baseUrl, '/api/resources?q=' + prefix + '&category=guides&limit=3&page=3')
    ).json();
    assert.deepEqual(
      [...apiPage1.resources, ...apiPage2.resources, ...apiPage3.resources].map(
        (item) => item.slug,
      ),
      discoverySlugs,
    );
    assert.deepEqual(
      await (
        await get(baseUrl, '/api/resources?q=' + prefix + '&category=guides&page=1000')
      ).json(),
      { resources: [] },
    );
    const discoveryPage1 = await (
      await get(baseUrl, '/en?q=' + prefix + '&category=guides')
    ).text();
    const discoveryPage2 = await (
      await get(baseUrl, '/en?q=' + prefix + '&category=guides&page=2')
    ).text();
    assert.equal([...discoveryPage1.matchAll(/<article(?:\s|>)/g)].length, 6);
    assert.equal([...discoveryPage2.matchAll(/<article(?:\s|>)/g)].length, 2);
    assert.match(discoveryPage1, /rel="next"/);
    assert.match(discoveryPage1, /href="\/en\?q=[^"]+&amp;category=guides&amp;page=2"/);
    assert.match(discoveryPage2, /rel="prev"/);
    assert.match(discoveryPage2.replace(/<!--.*?-->/g, ''), /aria-current="page">Page 2 of 2/);
    for (let index = 0; index < 8; index++) {
      const slug = discoverySlugs[index];
      const item = new RegExp('<code[^>]*>' + slug + '</code>');
      assert.equal(item.test(discoveryPage1), index < 6);
      assert.equal(item.test(discoveryPage2), index >= 6);
    }
    const clamped = await (await get(baseUrl, '/en?q=' + prefix + '&page=999')).text();
    assert.match(clamped.replace(/<!--.*?-->/g, ''), /aria-current="page">Page 2 of 2/);
    for (let index = 8; index < 10; index++) {
      const slug = prefix + '-' + index;
      discoverySlugs.push(slug);
      const response = await postForm(
        baseUrl,
        resourceRoute,
        { ...resourceFields, slug, title: prefix, description: 'Admin pagination fixture' },
        cookie,
      );
      assert.equal(result(response, 'status'), 'created');
    }
    const adminPage1 = await (await get(baseUrl, '/admin/resources?q=' + prefix, cookie)).text();
    const adminPage2 = await (
      await get(baseUrl, '/admin/resources?q=' + prefix + '&page=2', cookie)
    ).text();
    assert.equal([...adminPage1.matchAll(/<article(?:\s|>)/g)].length, 8);
    assert.equal([...adminPage2.matchAll(/<article(?:\s|>)/g)].length, 2);
    assert.match(adminPage1, /page=2#resources/);
    assert.match(
      await (await get(baseUrl, '/admin/resources?q=%25', cookie)).text(),
      /لا توجد موارد مطابقة/,
    );
    await pool.query('DELETE FROM "Resource" WHERE "slug" = ANY($1::text[])', [discoverySlugs]);

    // Expire only this synthetic session; do not replay a mutation at re-login.
    const token = cookie.split('=')[1];
    const digest = createHmac('sha256', adminPassword).update(token).digest('hex');
    const expiredSession = await pool.query(
      'UPDATE "AdminSession" SET "expiresAt" = TIMESTAMP \'2000-01-01 00:00:00\' WHERE "digest" = $1',
      [digest],
    );
    assert.equal(expiredSession.rowCount, 1);
    const expiredName = productName + '-expired';
    const expiredPayload = { intent: 'create', name: expiredName, price: '10' };
    const expiredJson = await productJson(expiredPayload);
    assert.equal(expiredJson.status, 401);
    assert.deepEqual(await expiredJson.json(), { ok: false, error: 'login' });
    const expiredNative = await postForm(baseUrl, '/admin/products', expiredPayload, cookie);
    assert.equal(expiredNative.status, 303);
    assert.equal(result(expiredNative, 'error'), 'expired');
    assert.match(
      await (await get(baseUrl, '/admin/login?error=expired', cookie)).text(),
      /انتهت جلسة الإدارة/,
    );
    const expiredResource = await fetch(baseUrl + resourceRoute, {
      method: 'POST',
      headers: {
        Origin: baseUrl,
        Cookie: cookie,
        'Content-Type': FORM_CONTENT_TYPE,
        Accept: 'application/json',
      },
      body: formBody(resourceFields),
      redirect: 'manual',
    });
    assertAdminHeaders(expiredResource, 'resource enhanced response');
    assert.equal(expiredResource.status, 401);
    assert.deepEqual(await expiredResource.json(), { ok: false, error: 'login' });
    const expiredResourceNative = await postForm(baseUrl, resourceRoute, resourceFields, cookie);
    assert.equal(result(expiredResourceNative, 'area'), 'resources');
    const reLogin = await postForm(baseUrl, '/admin/login/submit', {
      password: adminPassword,
      area: 'resources',
      next: 'https://example.invalid',
    });
    assert.equal(redirectPath(reLogin, baseUrl), '/admin/resources');
    assert.equal(await queryProduct(pool, expiredName), null);
    assert.equal(await lookupResource(), null);
    cookie = sessionCookie(reLogin);
    const tamperedLogin = await postForm(baseUrl, '/admin/login/submit', {
      password: adminPassword,
      area: 'https://example.invalid',
    });
    assert.equal(redirectPath(tamperedLogin, baseUrl), '/admin');
    const tamperedCookie = sessionCookie(tamperedLogin);
    await postForm(baseUrl, '/admin/logout', {}, tamperedCookie);

    const logout = await postForm(baseUrl, '/admin/logout', {}, cookie);
    assert.equal(logout.status, 303, 'logout should redirect with 303');
    assert.equal(redirectPath(logout, baseUrl), '/admin/login');
    const afterLogout = await get(baseUrl, '/admin', cookie);
    assert.ok(
      [301, 302, 303, 307, 308].includes(afterLogout.status),
      'logout should invalidate the previous session',
    );
    assert.equal(redirectPath(afterLogout, baseUrl), '/admin/login');
  } finally {
    try {
      await deleteTestProducts(pool, [
        productName,
        updatedProductName,
        unauthenticatedName,
        productName + '-expired',
      ]);
      await pool.query('DELETE FROM "AdminAudit" WHERE "targetId" = ANY($1::text[])', [
        auditTargetIds,
      ]);
      await pool.query('DELETE FROM "Product" WHERE "id" = ANY($1::text[])', [productFixtures]);
      await pool.query('DELETE FROM "Resource" WHERE "slug" = $1', [resourceSlug]);
      await pool.query('DELETE FROM "Resource" WHERE "slug" = ANY($1::text[])', [discoverySlugs]);
    } finally {
      await pool.end();
    }
  }
}
