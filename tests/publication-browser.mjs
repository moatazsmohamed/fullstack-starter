import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { chromium } from 'playwright';

export async function runPublicationBrowserFlow(baseUrl, password) {
  const url = new URL(baseUrl);
  assert.equal(url.protocol, 'http:');
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
  const browser = await chromium.launch(
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : {},
  );
  const slug = 'browser-publication-' + randomBytes(8).toString('hex');
  const title = 'مسودة المتصفح ' + slug;
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route('**/*', (route) =>
      new URL(route.request().url()).origin === baseUrl ? route.continue() : route.abort(),
    );
    const page = await context.newPage();
    await page.goto(baseUrl + '/admin/login');
    await page.locator('input[name="password"]').fill(password);
    await Promise.all([
      page.waitForURL(baseUrl + '/admin'),
      page.locator('button[type="submit"]').click(),
    ]);
    await page.goto(baseUrl + '/admin/resources');
    const form = page
      .locator('form')
      .filter({ has: page.locator('input[name="intent"][value="create"]') });
    await form.locator('input[name="title"]').fill(title);
    await form.locator('input[name="slug"]').fill(slug);
    await form.locator('textarea[name="description"]').fill('محتوى تجريبي');
    await form.getByRole('combobox', { name: 'التصنيف' }).selectOption('backend');
    await form.getByRole('button', { name: 'حفظ مسودة' }).click();
    await page.waitForURL((url) => url.searchParams.get('status') === 'created');
    const search = async () => {
      await page.goto(baseUrl + '/admin/resources?q=' + slug);
    };
    await search();
    const card = page.locator('article').filter({ hasText: title });
    const status = async (expected) =>
      assert.equal(
        await card.locator('[data-resource-status]').getAttribute('data-resource-status'),
        expected,
      );
    const publicDetail = async (expected) => {
      for (const path of ['/resources/', '/en/resources/'])
        assert.equal((await context.request.get(baseUrl + path + slug)).status(), expected);
    };
    const action = async (label, success) => {
      await card.getByRole('button', { name: label, exact: true }).click();
      await page.waitForURL((url) => url.searchParams.get('status') === success);
      await search();
    };
    await status('draft');
    assert.equal(await card.getByRole('combobox', { name: 'التصنيف' }).inputValue(), 'backend');
    await card.getByRole('combobox', { name: 'التصنيف' }).selectOption('frontend');
    await card.getByRole('button', { name: 'حفظ التعديلات', exact: true }).click();
    await page.waitForURL((url) => url.searchParams.get('status') === 'updated');
    await search();
    assert.equal(await card.getByRole('combobox', { name: 'التصنيف' }).inputValue(), 'frontend');
    await publicDetail(404);
    await action('نشر المورد', 'published');
    await status('published');
    await publicDetail(200);
    const filtered = await context.request.get(baseUrl + '/en?category=frontend&q=' + slug);
    assert.ok((await filtered.text()).includes('data-category="frontend"'));
    const mismatched = await context.request.get(baseUrl + '/en?category=backend&q=' + slug);
    assert.ok(!(await mismatched.text()).includes('data-category="backend"'));
    await action('أرشفة المورد', 'archived');
    await status('archived');
    await publicDetail(404);
    await action('استعادة كمسودة', 'restored');
    await status('draft');
    await publicDetail(404);
    await action('أرشفة المورد', 'archived');
    await card.getByRole('checkbox').check();
    await card.getByRole('button', { name: 'حذف المورد نهائيًا', exact: true }).click();
    await page.waitForURL((url) => url.searchParams.get('status') === 'deleted');
    await search();
    assert.equal(await card.count(), 0);
    await publicDetail(404);
    console.log(
      'Browser publication lifecycle passed at 390px: draft, explicit publish, archive, private restore and confirmed permanent deletion.',
    );
    await context.close();
  } finally {
    await browser.close();
  }
}
