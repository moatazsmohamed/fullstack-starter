import assert from 'node:assert/strict';
import { randomBytes, createHmac } from 'node:crypto';
import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';
import pg from 'pg';

export async function runProductEditorBrowserFlow(baseUrl, password) {
  const url = new URL(baseUrl);
  assert.equal(url.protocol, 'http:');
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
  const dbUrl = new URL(process.env.DATABASE_URL);
  assert.equal(dbUrl.protocol, 'postgresql:');
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(dbUrl.hostname));
  const pool = new pg.Pool({ connectionString: dbUrl.toString(), max: 1 });
  const browser = await chromium.launch(
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : {},
  );
  const name = 'browser-editor-' + randomBytes(8).toString('hex');
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route('**/*', (route) =>
      new URL(route.request().url()).origin === baseUrl ? route.continue() : route.abort(),
    );
    const page = await context.newPage();
    const injectLogin = async (target, url = '/admin/login') => {
      await target.goto(baseUrl + url);
      await target.locator('input[name=password]').fill(password);
      await Promise.all([
        target.waitForURL(baseUrl + '/admin'),
        target.getByRole('button', { name: 'تسجيل الدخول', exact: true }).click(),
      ]);
    };
    await injectLogin(page);
    await page.goto(baseUrl + '/admin?q=' + name);
    const create = page
      .locator('form')
      .filter({ has: page.locator('input[name=intent][value=create]') });
    await create.locator('input[name=name]').fill(name);
    await create.locator('input[name=price]').fill('12.345');
    await create.locator('textarea[name=description]').fill('تجربة تحرير');
    await create.getByRole('button', { name: 'إضافة المنتج' }).click();
    await create.locator('[role=alert]').waitFor();
    await create.locator('input[name=price]:focus').waitFor();
    assert.equal(await create.locator('input[name=price]').getAttribute('aria-invalid'), 'true');
    assert.match(
      await create.locator('input[name=price]').getAttribute('aria-describedby'),
      /new-error-price/,
    );
    assert.equal(await create.locator('input[name=name]').inputValue(), name);
    assert.equal(await create.locator('input[name=price]').inputValue(), '12.345');
    const audit = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    assert.deepEqual(
      audit.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
      [],
    );
    const session = (await context.cookies()).find((c) => c.name === 'product-admin-local');
    assert.ok(session);
    const digest = createHmac('sha256', password).update(session.value).digest('hex');
    const expiredSession = await pool.query(
      'UPDATE "AdminSession" SET "expiresAt"=TIMESTAMP \'2000-01-01 00:00:00\' WHERE "digest"=$1',
      [digest],
    );
    assert.equal(expiredSession.rowCount, 1);
    await create.locator('input[name=price]').fill('٠٫٢٩');
    await create.getByRole('button', { name: 'إضافة المنتج' }).click();
    const recover = create.getByRole('link', { name: 'تسجيل الدخول في تبويب جديد' });
    await recover.waitFor();
    assert.equal(await create.locator('input[name=name]').inputValue(), name);
    assert.equal(await create.locator('input[name=price]').inputValue(), '٠٫٢٩');
    assert.equal(
      (await pool.query('SELECT count(*) FROM "Product" WHERE "name"=$1', [name])).rows[0].count,
      '0',
    );
    const popupPromise = page.waitForEvent('popup');
    await recover.click();
    const popup = await popupPromise;
    await popup.locator('input[name=password]').fill(password);
    await Promise.all([
      popup.waitForURL(baseUrl + '/admin'),
      popup.getByRole('button', { name: 'تسجيل الدخول', exact: true }).click(),
    ]);
    await popup.close();
    assert.equal(
      (await pool.query('SELECT count(*) FROM "Product" WHERE "name"=$1', [name])).rows[0].count,
      '0',
    );
    await create.getByRole('button', { name: 'إضافة المنتج' }).click();
    await page.waitForURL(
      (u) => u.searchParams.get('status') === 'created' && u.searchParams.get('q') === name,
    );
    const card = page
      .locator('article')
      .filter({ has: page.locator('input[name="name"][value="' + name + '"]') });
    await card.waitFor();
    assert.equal(await card.locator('input[name=price]').inputValue(), '0.29');
    const row = (await pool.query('SELECT "priceCents" FROM "Product" WHERE "name"=$1', [name]))
      .rows[0];
    assert.equal(row.priceCents, 29);
    await card.locator('input[name=price]').fill('9999999.99');
    await card.getByRole('button', { name: 'حفظ التعديلات', exact: true }).click();
    await page.waitForURL((u) => u.searchParams.get('status') === 'updated');
    assert.equal(
      (await pool.query('SELECT "priceCents" FROM "Product" WHERE "name"=$1', [name])).rows[0]
        .priceCents,
      999999999,
    );
    await page.getByRole('searchbox', { name: 'البحث في المنتجات' }).fill(name + '-none');
    await page.getByRole('button', { name: 'بحث', exact: true }).click();
    await page.waitForURL((u) => u.searchParams.get('q') === name + '-none');
    await page.getByText('لا توجد منتجات مطابقة.', { exact: true }).waitFor();
    await context.close();
    // Native no-JavaScript form still submits and shows fixed feedback with filter context.
    const native = await browser.newContext({ javaScriptEnabled: false });
    await native.route('**/*', (route) =>
      new URL(route.request().url()).origin === baseUrl ? route.continue() : route.abort(),
    );
    const noJs = await native.newPage();
    await injectLogin(noJs);
    await noJs.goto(baseUrl + '/admin?q=' + name);
    const edit = noJs
      .locator('form')
      .filter({ has: noJs.locator('input[name=intent][value=update]') });
    await edit.locator('input[name=price]').fill('۱۲٫۳۴');
    await edit.getByRole('button', { name: 'حفظ التعديلات', exact: true }).click();
    await noJs.waitForURL(
      (u) => u.searchParams.get('status') === 'updated' && u.searchParams.get('q') === name,
    );
    assert.equal(
      (await pool.query('SELECT "priceCents" FROM "Product" WHERE "name"=$1', [name])).rows[0]
        .priceCents,
      1234,
    );
    await native.close();
    console.log(
      'Product editor browser: mobile field errors, axe audit, exact cents, draft kept across expired session, no replay, native POST and search passed.',
    );
  } finally {
    await browser.close();
    await pool.query('DELETE FROM "Product" WHERE "name"=$1', [name]);
    await pool.end();
  }
}
