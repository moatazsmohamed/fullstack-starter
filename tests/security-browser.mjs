import assert from 'node:assert/strict';
import { chromium } from 'playwright';

// No network access to any third-party origin. A synthetic external destination
// is fulfilled in the browser route; it observes the actual navigation headers.
export async function runSecurityBrowserFlow(baseUrl, adminPassword) {
  const local = new URL(baseUrl);
  assert.equal(local.protocol, 'http:');
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(local.hostname));
  assert.ok(!local.username && !local.password);
  const browser = await chromium.launch(
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : {},
  );
  const probe = 'https://referrer-probe.invalid/';
  try {
    const context = await browser.newContext();
    let crossOriginHeaders;
    await context.route('**/*', async (route) => {
      const request = route.request();
      const target = new URL(request.url());
      if (target.origin === baseUrl) return route.continue();
      if (request.url() === probe && request.isNavigationRequest()) {
        crossOriginHeaders = await request.allHeaders();
        return route.fulfill({
          status: 200,
          contentType: 'text/html',
          body: '<h1>Local intercepted fixture</h1>',
        });
      }
      return route.abort();
    });
    await context.addInitScript(() => {
      // Keep only directive/status information; never collect URLs or script samples.
      window.policyEvents = [];
      document.addEventListener('securitypolicyviolation', (event) => {
        window.policyEvents.push({
          directive: event.effectiveDirective,
          disposition: event.disposition,
        });
      });
    });
    const page = await context.newPage();
    const checkPolicy = async (label) => {
      assert.deepEqual(
        await page.evaluate(() => window.policyEvents),
        [],
        `${label}: unexpected policy violations`,
      );
    };
    for (const [path, copyLabel] of [
      ['/resources/quick-start-guide', 'نسخ الرابط'],
      ['/en/resources/quick-start-guide', 'Copy link'],
    ]) {
      await page.goto(baseUrl + path);
      const status = page.getByRole('status');
      const initial = await status.textContent();
      await page.getByRole('button', { name: copyLabel, exact: true }).click();
      // Either clipboard success or the existing localized failure fallback proves hydration.
      await page.waitForFunction(
        (text) => document.querySelector('[role=status]')?.textContent !== text,
        initial,
      );
      await checkPolicy(path);
    }
    // DENY blocks even an otherwise permitted same-origin frame. Use the real
    // loopback page so Chromium does not reject a synthetic public origin at
    // its unrelated private-network-access boundary before evaluating headers.
    await page.goto(baseUrl + '/');
    const frameDenied = page.waitForEvent('console', {
      predicate: (event) => /X-Frame-Options.*deny/i.test(event.text()),
    });
    const frameResponse = page.waitForResponse(
      (response) => response.url() === baseUrl + '/admin/login',
    );
    await page.evaluate((url) => {
      const frame = document.createElement('iframe');
      frame.title = 'Unauthorized frame';
      frame.src = url;
      document.body.append(frame);
    }, baseUrl + '/admin/login');
    assert.equal((await (await frameResponse).allHeaders())['x-frame-options'], 'DENY');
    await frameDenied;
    await page.goto(baseUrl + '/admin/login?area=products&probe=synthetic');
    await checkPolicy('login');
    const nativePost = page.waitForRequest(
      (r) => r.url() === baseUrl + '/admin/login/submit' && r.method() === 'POST',
    );
    await page.locator('input[name=password]').fill(adminPassword);
    await Promise.all([
      page.waitForURL(baseUrl + '/admin'),
      page.getByRole('button', { name: 'تسجيل الدخول', exact: true }).click(),
    ]);
    const loginRequest = await nativePost;
    assert.equal(
      (await loginRequest.allHeaders()).origin,
      baseUrl,
      'same-origin native form Origin must remain valid',
    );
    await checkPolicy('products');
    await page.goto(baseUrl + '/admin/resources?q=synthetic');
    await checkPolicy('resources');
    // Navigate to a non-existent external origin intercepted locally. This is a
    // browser referrer-policy assertion, not a request to an outside service.
    await page.evaluate((url) => {
      const link = document.createElement('a');
      link.href = url;
      link.textContent = 'Referrer fixture';
      document.body.append(link);
    }, probe);
    await Promise.all([
      page.waitForURL(probe),
      page.getByRole('link', { name: 'Referrer fixture' }).click(),
    ]);
    assert.ok(crossOriginHeaders, 'synthetic navigation must be intercepted');
    assert.equal(
      crossOriginHeaders.referer,
      undefined,
      'admin URL must not be exposed cross-origin',
    );
    await page.goto(baseUrl + '/admin');
    await Promise.all([
      page.waitForURL(baseUrl + '/admin/login'),
      page.getByRole('button', { name: 'تسجيل الخروج', exact: true }).click(),
    ]);
    console.log(
      '[security] Chromium: both locale hydration paths, admin pages, native same-origin login/logout and intercepted cross-origin referrer and denied framing checked.',
    );
    await context.close();
  } finally {
    await browser.close();
  }
}
