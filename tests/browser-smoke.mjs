import assert from 'node:assert/strict';
import http from 'node:http';
import { chromium } from 'playwright';
import { captureCiBrowserFailure } from './browser-failure-fixture.mjs';

const locales = [
  {
    home: '/',
    detail: '/resources/quick-start-guide',
    lang: 'ar',
    dir: 'rtl',
    title: 'دليل البدء السريع',
    search: 'ابحث في الموارد',
  },
  {
    home: '/en',
    detail: '/en/resources/quick-start-guide',
    lang: 'en',
    dir: 'ltr',
    title: 'Quick-start guide',
    search: 'Search resources',
  },
];

function close(server) {
  return new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  });
}

// Use a local HTTP-only proxy with a single allowed origin. Unlike a browser route
// alone, this also blocks redirected URLs and background browser requests. A proxy
// request is forwarded only after its full origin and method have been checked.
async function startProxy(baseUrl) {
  const counts = { forwarded: 0, denied: 0 };
  const server = http.createServer((req, res) => {
    let url;
    try {
      url = new URL(req.url);
    } catch {
      // The proxy must receive an absolute-form request target.
    }
    if (
      url?.origin !== baseUrl ||
      url.username ||
      url.password ||
      !['GET', 'HEAD'].includes(req.method)
    ) {
      counts.denied++;
      res.writeHead(403).end();
      return;
    }

    counts.forwarded++;
    const headers = { ...req.headers, host: url.host };
    delete headers['proxy-connection'];
    delete headers['proxy-authorization'];
    const upstream = http.request(url, { method: req.method, headers }, (reply) => {
      res.writeHead(reply.statusCode, reply.headers);
      reply.pipe(res);
    });
    upstream.setTimeout(20000, () => upstream.destroy());
    upstream.on('error', () => {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    });
    req.pipe(upstream);
  });
  // Never tunnel, upgrade, or establish an arbitrary socket.
  for (const event of ['connect', 'upgrade']) {
    server.on(event, (_req, socket) => {
      counts.denied++;
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    });
  }
  await new Promise((resolve, reject) =>
    server.once('error', reject).listen(0, '127.0.0.1', resolve),
  );
  const port = server.address().port;
  return { server, port, counts };
}

function probeProxy(port) {
  return new Promise((resolve, reject) => {
    // A numeric off-origin loopback canary; the proxy must reject even a local
    // destination other than the exact app origin, without attempting a connection.
    const request = http.get(
      { hostname: '127.0.0.1', port, path: 'http://127.0.0.1:1/browser-smoke-canary' },
      (response) => {
        response.resume();
        response.once('end', () => resolve(response.statusCode));
      },
    );
    request.setTimeout(5000, () => request.destroy());
    request.once('error', reject);
  });
}

export async function runBrowserSmoke(baseUrl) {
  const app = new URL(baseUrl);
  assert.equal(app.protocol, 'http:');
  assert.ok(['127.0.0.1', '[::1]'].includes(app.hostname));
  assert.equal(app.origin, baseUrl);
  assert.ok(app.port && !app.username && !app.password);

  const proxy = await startProxy(baseUrl);
  let browser;
  let checkpoint = 'network';
  let failureLocale = 'setup';
  try {
    assert.equal(await probeProxy(proxy.port), 403);
    assert.deepEqual(proxy.counts, { forwarded: 0, denied: 1 });
    browser = await chromium.launch({
      ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
        ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
        : {}),
      proxy: { server: 'http://127.0.0.1:' + proxy.port },
      args: ['--proxy-bypass-list=<-loopback>', '--disable-background-networking'],
    });
    const forwardedBefore = proxy.counts.forwarded;
    let blockedHttp = 0;
    let blockedSockets = 0;
    for (const locale of locales) {
      failureLocale = locale.lang;
      checkpoint = 'catalog';
      const context = await browser.newContext({ serviceWorkers: 'block' });
      let appRequests = 0;
      const pageErrors = [];
      try {
        await context.route('**/*', async (route) => {
          if (new URL(route.request().url()).origin === app.origin) {
            appRequests++;
            await route.continue();
          } else {
            blockedHttp++;
            await route.abort();
          }
        });
        await context.routeWebSocket('**/*', async (socket) => {
          blockedSockets++;
          await socket.close();
        });
        const page = await context.newPage();
        page.on('pageerror', () => pageErrors.push('page-error'));
        const before = proxy.counts.forwarded;
        assert.equal((await page.goto(baseUrl + locale.home)).status(), 200);
        assert.equal(await page.locator('html').getAttribute('lang'), locale.lang);
        assert.equal(await page.locator('html').getAttribute('dir'), locale.dir);
        assert.equal(await page.locator('article').count(), 3);
        // Before interaction or client-side navigation, measure a fresh document.
        // Include only same-origin Next static JS/CSS resources completed at load.
        const bundle = await page.evaluate(() => {
          const resources = performance.getEntriesByType('resource');
          const unique = new Map();
          for (const entry of resources) {
            const url = new URL(entry.name);
            if (url.origin !== location.origin || !url.pathname.startsWith('/_next/static/'))
              continue;
            if (!/\.(js|css)$/.test(url.pathname)) continue;
            unique.set(url.pathname, entry);
          }
          const totals = (extension) => {
            const entries = [...unique.values()].filter((entry) =>
              new URL(entry.name).pathname.endsWith(extension),
            );
            return {
              files: entries.length,
              decodedBytes: entries.reduce((n, entry) => n + entry.decodedBodySize, 0),
              encodedBytes: entries.reduce((n, entry) => n + entry.encodedBodySize, 0),
              transferredBytes: entries.reduce((n, entry) => n + entry.transferSize, 0),
            };
          };
          const [navigation] = performance.getEntriesByType('navigation');
          return {
            js: totals('.js'),
            css: totals('.css'),
            documentTtfbMs: Math.round(navigation.responseStart),
            documentLoadMs: Math.round(navigation.loadEventEnd || navigation.domComplete),
          };
        });
        for (const asset of [bundle.js, bundle.css]) {
          assert.ok(asset.files > 0 && asset.decodedBytes > 0 && asset.encodedBytes > 0);
          assert.ok(asset.transferredBytes > 0, 'Expected cold transferred assets.');
        }
        assert.ok(bundle.documentLoadMs >= bundle.documentTtfbMs);
        console.log('[initial-route bundle] ' + locale.lang + ' ' + JSON.stringify(bundle));
        checkpoint = 'search';
        await page.getByRole('searchbox', { name: locale.search, exact: true }).fill(locale.title);
        await page.getByRole('searchbox', { name: locale.search, exact: true }).press('Enter');
        await page.waitForURL((url) => url.searchParams.get('q') === locale.title);
        assert.equal(await page.locator('article').count(), 1);
        checkpoint = 'detail';
        await page.getByRole('link', { name: locale.title, exact: true }).click();
        await page.waitForURL(baseUrl + locale.detail);
        assert.equal(await page.locator('h1').textContent(), locale.title);
        checkpoint = 'api';
        assert.equal(
          await page.evaluate(async () => {
            const response = await fetch('/api/resources?limit=1');
            return response.ok && (await response.json()).resources.length;
          }),
          1,
        );
        checkpoint = 'language';
        const other = locales.find((entry) => entry.lang !== locale.lang);
        await page.locator('a[href="' + other.detail + '"]').click();
        await page.waitForURL(baseUrl + other.detail);
        assert.equal(await page.locator('html').getAttribute('dir'), other.dir);
        assert.equal(await page.locator('h1').textContent(), other.title);
        checkpoint = 'network';
        assert.ok(appRequests > 0);
        assert.ok(
          proxy.counts.forwarded > before,
          'Browser app traffic must traverse the local proxy.',
        );
        assert.equal(
          blockedHttp,
          locale.lang === 'ar' ? 0 : 1,
          'Unexpected nonlocal app HTTP request.',
        );
        assert.equal(blockedSockets, locale.lang === 'ar' ? 0 : 1, 'Unexpected app WebSocket.');
        assert.deepEqual(pageErrors, []);

        // Prove both guards in the real browser. The reserved .invalid hostname
        // is never contacted: HTTP and WebSocket routes reject before connecting.
        const denied = await page.evaluate(async () => {
          const httpDenied = await fetch('https://external-smoke.invalid/canary', {
            mode: 'no-cors',
          }).then(
            () => false,
            () => true,
          );
          const wsDenied = await new Promise((resolve) => {
            const socket = new WebSocket('wss://external-smoke.invalid/canary');
            const timer = setTimeout(() => {
              socket.close();
              resolve(false);
            }, 5000);
            socket.onopen = () => {
              clearTimeout(timer);
              socket.close();
              resolve(false);
            };
            socket.onerror = socket.onclose = () => {
              clearTimeout(timer);
              resolve(true);
            };
          });
          return { httpDenied, wsDenied };
        });
        assert.deepEqual(denied, { httpDenied: true, wsDenied: true });
        assert.equal(blockedHttp, locale.lang === 'ar' ? 1 : 2);
        assert.equal(blockedSockets, locale.lang === 'ar' ? 1 : 2);
        console.log(
          '[browser smoke] ' +
            locale.lang +
            ': catalog, search, detail, API and language switch passed; external canaries denied.',
        );
      } finally {
        await context.close();
      }
    }
    assert.ok(proxy.counts.forwarded > forwardedBefore);
    console.log(
      '[browser smoke] Both locales passed with only the app origin allowed; 2 HTTP and 2 WebSocket canaries rejected.',
    );
  } catch (error) {
    await captureCiBrowserFailure(failureLocale, checkpoint);
    throw error;
  } finally {
    try {
      await browser?.close();
    } finally {
      await close(proxy.server);
    }
  }
}
