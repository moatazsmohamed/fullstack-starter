import 'dotenv/config';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { disposableTarget } from '../scripts/toolchain-check.mjs';
import { runAdminFlow } from './admin-flow.mjs';
import { runLegacyResourceClient } from './legacy-resource-client.mjs';
import {
  assertAdminHeaders,
  assertReportOnlyCsp,
  assertSupportedSecurityHeaders,
} from './security-headers.mjs';

const HOST = process.env.SMOKE_HOST;
if (!HOST) throw new Error('Set SMOKE_HOST to a loopback address for the smoke test.');
const require = createRequire(import.meta.url);
const START_TIMEOUT_MS = 45_000;
const POLL_INTERVAL_MS = 250;
const SHUTDOWN_TIMEOUT_MS = 5_000;

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function isLoopbackHost(hostname) {
  const normalized = hostname.replace(/^\[|\]$/g, '').toLowerCase();
  return (
    normalized === 'localhost' ||
    normalized === '::1' ||
    /^127\.(?:\d{1,3}\.){2}\d{1,3}$/.test(normalized)
  );
}

function assertLoopbackSmokeHost() {
  assert.ok(isLoopbackHost(HOST), `SMOKE_HOST must be a loopback address: ${HOST}`);
}

function assertLoopbackDatabase() {
  const databaseUrl = process.env.DATABASE_URL;
  assert.ok(databaseUrl, 'DATABASE_URL is required when RUN_ADMIN_SMOKE=1');
  const parsed = new URL(databaseUrl);
  assert.equal(parsed.protocol, 'postgresql:', 'RUN_ADMIN_SMOKE=1 requires a PostgreSQL database');
  assert.ok(
    isLoopbackHost(parsed.hostname),
    `DATABASE_URL must use a loopback host: ${parsed.hostname}`,
  );
}

function serviceBaseUrl(port) {
  const urlHost = HOST.includes(':') ? `[${HOST}]` : HOST;
  return `http://${urlHost}:${port}`;
}

async function findAvailablePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();

    server.once('error', reject);
    server.listen({ host: HOST, port: 0 }, () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : null;

      server.close((error) => {
        if (error) {
          reject(error);
        } else if (!port) {
          reject(new Error('Unable to select an available local port'));
        } else {
          resolve(port);
        }
      });
    });
  });
}

function captureOutput(child) {
  let output = '';
  const append = (chunk) => {
    output = `${output}${chunk}`.slice(-8_000);
  };

  child.stdout?.on('data', append);
  child.stderr?.on('data', append);
  return () => output;
}

async function waitForHttp(url, child, getOutput) {
  const deadline = Date.now() + START_TIMEOUT_MS;
  let lastError = new Error(`No successful response from ${url}`);

  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Production server exited with code ${child.exitCode}.\n${getOutput()}`);
    }

    try {
      const response = await fetch(url);
      if (response.ok) {
        return response;
      }
      lastError = new Error(`HTTP ${response.status} from ${url}`);
    } catch (error) {
      lastError = error;
    }

    await sleep(POLL_INTERVAL_MS);
  }

  throw new Error(`Timed out waiting for ${url}: ${lastError.message}\n${getOutput()}`);
}

async function readJson(url) {
  const response = await fetch(url);
  assert.equal(response.status, 200, `${url} should return HTTP 200`);
  return response.json();
}

async function stopProcess(child) {
  if (child.exitCode !== null || child.signalCode !== null) {
    return;
  }

  await new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };

    child.once('exit', finish);
    child.kill('SIGTERM');
    setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGKILL');
      }
      finish();
    }, SHUTDOWN_TIMEOUT_MS).unref();
  });
}

async function main() {
  assertLoopbackSmokeHost();
  const runAdminSmoke = process.env.RUN_ADMIN_SMOKE === '1';
  const runA11y = process.argv.includes('--a11y');
  const runBrowser = process.argv.includes('--browser');
  if (runBrowser) {
    assert.ok(
      ['127.0.0.1', '::1'].includes(HOST),
      'Browser smoke requires a numeric loopback SMOKE_HOST.',
    );
    assert.ok(
      disposableTarget(process.env.DATABASE_URL, process.env.NODE_ENV),
      'Browser smoke requires a dedicated disposable local database.',
    );
    assert.ok(
      !runAdminSmoke && !runA11y,
      'Browser smoke is read-only; use the separate admin/a11y command.',
    );
  }
  const runInputSecurity = process.argv.includes('--input-security');
  if (runInputSecurity && !runAdminSmoke)
    throw new Error('Input security regression requires RUN_ADMIN_SMOKE=1.');
  if (runAdminSmoke || runA11y) assertLoopbackDatabase();

  const port = await findAvailablePort();
  const baseUrl = serviceBaseUrl(port);
  const inputSecurity = runInputSecurity ? await import('./input-security.mjs') : null;
  // Validate the dedicated database name before launching the app or any prior writes.
  if (inputSecurity) inputSecurity.inputSecurityDatabase(baseUrl);
  const adminPassword = randomBytes(32).toString('base64url');
  const childEnv = { ...process.env };
  childEnv.PUBLIC_SITE_URL = baseUrl;
  if (runBrowser) childEnv.NEXT_TELEMETRY_DISABLED = '1';
  delete childEnv.ADMIN_PASSWORD;
  delete childEnv.ADMIN_ORIGIN;
  if (runAdminSmoke) {
    childEnv.ADMIN_PASSWORD = adminPassword;
    childEnv.ADMIN_ORIGIN = baseUrl;
  }

  const child = spawn(
    process.execPath,
    [require.resolve('next/dist/bin/next'), 'start', '--hostname', HOST, '--port', String(port)],
    {
      env: {
        ...childEnv,
        HOSTNAME: HOST,
        PORT: String(port),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  const getOutput = captureOutput(child);

  try {
    const homeResponse = await waitForHttp(`${baseUrl}/`, child, getOutput);
    assertReportOnlyCsp(homeResponse, 'Arabic catalog');
    const homeHtml = await homeResponse.text();
    assert.match(homeHtml, /<html[^>]+lang="ar"[^>]+dir="rtl"/i);
    assert.match(homeHtml, /href="\/en"/);
    assert.match(homeHtml, /aria-current="page"/);
    assert.match(homeHtml, /href="\/icon-ar.svg"/);
    const robots = await fetch(baseUrl + '/robots.txt');
    assert.equal(robots.status, 200);
    const robotsText = await robots.text();
    assert.match(robotsText, /Disallow: \/admin/);
    assert.ok(robotsText.includes('Sitemap: ' + baseUrl + '/sitemap.xml'));
    const sitemap = await fetch(baseUrl + '/sitemap.xml');
    assert.equal(sitemap.status, 200);
    const sitemapXml = await sitemap.text();
    assert.ok(sitemapXml.includes(baseUrl + '/resources/quick-start-guide'));
    assert.ok(sitemapXml.includes(baseUrl + '/en/resources/quick-start-guide'));
    assert.ok(!sitemapXml.includes('/admin'));
    assert.ok(!sitemapXml.includes('?q='));
    const icon = await fetch(baseUrl + '/icon-ar.svg');
    assert.equal(icon.status, 200);
    assertSupportedSecurityHeaders(icon, 'public SVG');
    assert.match(icon.headers.get('content-type'), /image\/svg\+xml/);
    assert.equal((await fetch(baseUrl + '/icon-en.svg')).status, 200);

    const apiPayload = await readJson(`${baseUrl}/api/resources`);

    assert.ok(
      apiPayload && typeof apiPayload === 'object' && !Array.isArray(apiPayload),
      'the resources API should return a JSON object',
    );
    assert.ok(Array.isArray(apiPayload.resources), 'resources should be an array');
    assert.ok(apiPayload.resources.length > 0, 'resources should contain seeded data');
    assert.ok(
      apiPayload.resources.every(
        (resource) =>
          resource && typeof resource === 'object' && typeof resource.title === 'string',
      ),
      'every resource should have a string title',
    );

    assert.deepEqual(Object.keys(apiPayload), ['resources']);
    for (const resource of apiPayload.resources)
      assert.deepEqual(Object.keys(resource).sort(), ['description', 'slug', 'title']);
    const one = await fetch(baseUrl + '/api/resources?limit=1');
    assert.equal(one.status, 200);
    assertSupportedSecurityHeaders(one, 'public list API');
    assert.match(one.headers.get('content-type'), /application\/json/);
    assert.deepEqual(await one.json(), { resources: apiPayload.resources.slice(0, 1) });
    assert.deepEqual(await readJson(baseUrl + '/api/resources?limit=invalid'), apiPayload);

    await runLegacyResourceClient(baseUrl, apiPayload.resources);
    const detail = await fetch(baseUrl + '/api/resources/quick-start-guide');
    assert.equal(detail.status, 200);
    assert.equal(detail.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await detail.json(), {
      resource: apiPayload.resources.find((row) => row.slug === 'quick-start-guide'),
    });
    for (const slug of ['unmatched-smoke-resource', 'INVALID', 'a'.repeat(81)]) {
      const missing = await fetch(baseUrl + '/api/resources/' + slug);
      assert.equal(missing.status, 404);
      assert.deepEqual(await missing.json(), { error: 'resource_not_found' });
    }
    assert.deepEqual(
      await readJson(baseUrl + '/api/resources?q=quick-start-guide&category=guides'),
      {
        resources: apiPayload.resources.filter((row) => row.slug === 'quick-start-guide'),
      },
    );
    assert.deepEqual(
      await readJson(baseUrl + '/api/resources?q=quick-start-guide&category=backend'),
      { resources: [] },
    );
    assert.deepEqual(await readJson(baseUrl + '/api/resources?q=%25'), { resources: [] });
    assert.deepEqual(await readJson(baseUrl + '/api/resources?q=one&q=two'), apiPayload);
    assert.deepEqual(await readJson(baseUrl + '/api/resources?page=2&limit=1'), {
      resources: apiPayload.resources.slice(1, 2),
    });

    const title = apiPayload.resources.find((resource) => resource.title.trim())?.title.trim();
    assert.ok(title, 'the resources API should contain at least one non-empty title');
    const escapedTitle = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.ok(
      new RegExp(`<h3[^>]*><a[^>]*><bdi>${escapedTitle}</bdi></a></h3>`).test(homeHtml),
      `the rendered home page should include the seeded title: ${title}`,
    );

    const englishResponse = await fetch(`${baseUrl}/en`);
    assert.equal(englishResponse.status, 200);
    assertReportOnlyCsp(englishResponse, 'English catalog');
    const englishHtml = await englishResponse.text();
    assert.match(englishHtml, /<html[^>]+lang="en"[^>]+dir="ltr"/i);
    assert.match(englishHtml, /href="\/icon-en.svg"/);
    assert.match(englishHtml, /href="\/"/);
    assert.match(englishHtml, /Quick-start guide/);
    assert.match(englishHtml, /RTL interface notes/);
    assert.match(englishHtml, /Safe API basics/);
    assert.deepEqual(await readJson(`${baseUrl}/api/resources`), apiPayload);
    const searchedArabic = await (
      await fetch(baseUrl + '/?q=' + encodeURIComponent('دليل البدء السريع'))
    ).text();
    assert.match(searchedArabic, /<h3[^>]*><a[^>]*><bdi>دليل البدء السريع<\/bdi><\/a><\/h3>/);
    assert.equal([...searchedArabic.matchAll(/<article(?:\s|>)/g)].length, 1);
    const searchedEnglish = await (await fetch(baseUrl + '/en?q=Quick-start+guide')).text();
    assert.match(searchedEnglish, /<h3[^>]*><a[^>]*><bdi>Quick-start guide<\/bdi><\/a><\/h3>/);
    assert.match(searchedEnglish, /href="\/\?q=Quick-start\+guide"/);
    assert.equal([...searchedEnglish.matchAll(/<article(?:\s|>)/g)].length, 1);
    const literalWildcard = await (await fetch(baseUrl + '/en?q=%25')).text();
    assert.match(literalWildcard, /No matching resources/);
    assert.equal([...literalWildcard.matchAll(/<article(?:\s|>)/g)].length, 0);
    const noMatches = await (await fetch(baseUrl + '/en?q=unique-unmatched-smoke-term')).text();
    assert.match(noMatches, /No matching resources/);

    assert.match(homeHtml, /href="#resource-query"/);
    assert.match(englishHtml, /href="\/en\/resources\/quick-start-guide"/);
    const detailArabicResponse = await fetch(baseUrl + '/resources/quick-start-guide');
    assert.equal(detailArabicResponse.status, 200);
    assertReportOnlyCsp(detailArabicResponse, 'Arabic detail');
    const detailArabic = await detailArabicResponse.text();
    assert.match(detailArabic, /<html[^>]+lang="ar"[^>]+dir="rtl"/);
    assert.match(detailArabic, /<title>دليل البدء السريع/);
    assert.match(detailArabic, /<h1><bdi>دليل البدء السريع<\/bdi><\/h1>/);
    assert.match(detailArabic, /href="\/en\/resources\/quick-start-guide"/);
    const detailEnglishResponse = await fetch(baseUrl + '/en/resources/quick-start-guide');
    assert.equal(detailEnglishResponse.status, 200);
    assertReportOnlyCsp(detailEnglishResponse, 'English detail');
    const detailEnglish = await detailEnglishResponse.text();
    assert.match(detailEnglish, /<html[^>]+lang="en"[^>]+dir="ltr"/);
    assert.match(detailEnglish, /<title>Quick-start guide/);
    assert.match(detailEnglish, /<h1><bdi>Quick-start guide<\/bdi><\/h1>/);
    assert.match(detailEnglish, /href="\/resources\/quick-start-guide"/);
    assert.match(detailEnglish, /Copy link/);
    assert.match(detailEnglish, /Direct link/);
    assert.match(detailEnglish, /aria-label="Breadcrumb"/);
    assert.match(detailArabic, /aria-label="مسار التنقّل"/);
    assert.match(detailEnglish, /<li aria-current="page"/);
    for (const [path, message] of [
      ['/resources/fixture-not-found', 'المورد غير موجود'],
      ['/en/resources/fixture-not-found', 'Resource not found'],
      ['/en/resources/UPPERCASE', 'Resource not found'],
    ]) {
      const response = await fetch(baseUrl + path);
      assert.equal(response.status, 404, path + ' should return proper HTTP 404');
      assertReportOnlyCsp(response, path);
      const missingHtml = await response.text();
      assert.ok(missingHtml.includes(message));
      // Next's 404 boundary inherits its locale layout metadata; the visible 404 is localized and noindexed.
      assert.ok(
        missingHtml.includes(
          path.startsWith('/en/')
            ? '<title>Fullstack Starter | Resource library</title>'
            : '<title>قالب فل ستاك | مكتبة الموارد</title>',
        ),
      );
      assert.match(missingHtml, /name="robots" content="noindex/);
    }

    const adminLoginResponse = await fetch(`${baseUrl}/admin/login`);
    assert.equal(adminLoginResponse.status, 200);
    assertAdminHeaders(adminLoginResponse, 'login page');
    const adminUnknown = await fetch(baseUrl + '/admin/not-an-existing-route', {
      redirect: 'manual',
    });
    assert.equal(adminUnknown.status, 404);
    assertAdminHeaders(adminUnknown, 'admin route 404');
    assert.match(await adminLoginResponse.text(), /<html[^>]+lang="ar"[^>]+dir="rtl"/i);

    if (runAdminSmoke) {
      await runAdminFlow({ baseUrl, adminPassword });
      const { verifyTranslationMigration } = await import('./translation-migration.mjs');
      await verifyTranslationMigration();
    }

    if (inputSecurity) await inputSecurity.runInputSecurityFlow(baseUrl, adminPassword);

    if (runBrowser) {
      const { runBrowserSmoke } = await import('./browser-smoke.mjs');
      await runBrowserSmoke(baseUrl);
    }

    if (runA11y) {
      const { runAccessibilityFlow } = await import('./accessibility-flow.mjs');
      await runAccessibilityFlow(baseUrl);
      if (runAdminSmoke) {
        const { runSecurityBrowserFlow } = await import('./security-browser.mjs');
        await runSecurityBrowserFlow(baseUrl, adminPassword);
        const { runPublicationBrowserFlow } = await import('./publication-browser.mjs');
        await runPublicationBrowserFlow(baseUrl, adminPassword);
        const { runProductEditorBrowserFlow } = await import('./product-editor-browser.mjs');
        await runProductEditorBrowserFlow(baseUrl, adminPassword);
      }
    }

    console.log(`Smoke test passed: ${baseUrl}/ rendered ${title}`);
  } finally {
    await stopProcess(child);
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
