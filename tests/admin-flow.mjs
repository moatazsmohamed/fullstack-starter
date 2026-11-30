import 'dotenv/config';
import assert from 'node:assert/strict';
import pg from 'pg';
import { randomBytes } from 'node:crypto';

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
  return fetch(`${baseUrl}${path}`, { headers, redirect: 'manual' });
}

async function postForm(baseUrl, path, fields, cookie) {
  const headers = {
    'Content-Type': FORM_CONTENT_TYPE,
    Origin: baseUrl,
  };
  if (cookie) headers.Cookie = cookie;
  return fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers,
    body: formBody(fields),
    redirect: 'manual',
  });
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
      await deleteTestProducts(pool, [productName, updatedProductName, unauthenticatedName]);
    } finally {
      await pool.end();
    }
  }
}
