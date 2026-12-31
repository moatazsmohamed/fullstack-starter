import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const labels = new Map([
  ['catalog', 'Public catalog'],
  ['search', 'Resource search'],
  ['detail', 'Resource detail'],
  ['api', 'Public API'],
  ['language', 'Language switch'],
  ['network', 'Local network guard'],
]);
const locales = new Map([
  ['ar', 'Arabic / RTL'],
  ['en', 'English / LTR'],
  ['setup', 'Browser setup'],
]);

// Deliberately rebuild a synthetic diagnostic rather than photographing live
// app DOM: even a failing public page can leak a URL, form field or error.
export async function renderFailureFixture(locale, checkpoint, target) {
  assert.ok(locales.has(locale) && labels.has(checkpoint), 'Unknown synthetic fixture label.');
  const browser = await chromium.launch({
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : {}),
    args: ['--disable-background-networking'],
  });
  try {
    const context = await browser.newContext({
      offline: true,
      serviceWorkers: 'block',
      viewport: { width: 900, height: 480 },
    });
    await context.route('**/*', (route) => route.abort());
    await context.routeWebSocket('**/*', (socket) => socket.close());
    const page = await context.newPage();
    await page.setContent(`<!doctype html><html lang="en"><head><meta charset="utf-8">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
      <style>
      *{box-sizing:border-box}body{margin:0;padding:48px;background:#f0f5f4;color:#142927;font:20px system-ui}
      main{background:#fff;border:2px solid #b9c9c6;border-radius:16px;padding:32px}
      h1{margin:14px 0;font-size:32px}p{margin:10px 0}strong{color:#992923}
      small{display:block;margin-top:24px;color:#495e5a;font-size:16px}
      </style></head><body><main>
      <p>FULLSTACK STARTER · SYNTHETIC DIAGNOSTIC</p><h1>Browser smoke failure</h1>
      <p>Locale: ${locales.get(locale)}</p><p>Checkpoint: ${labels.get(checkpoint)}</p>
      <p>Expected: pass · Observed: <strong>failed</strong></p>
      <small>Reconstructed from fixed test labels. No live page, error log or user data captured.</small>
      </main></body></html>`);
    assert.equal(await page.locator('h1').textContent(), 'Browser smoke failure');
    assert.equal(await page.locator('strong').textContent(), 'failed');
    const screenshot = await page.screenshot({ type: 'png' });
    assert.equal(screenshot.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    // Refuse to overwrite even a pre-existing file at the controlled path.
    await writeFile(target, screenshot, { flag: 'wx', mode: 0o600 });
  } finally {
    await browser.close();
  }
}

export async function captureCiBrowserFailure(locale, checkpoint) {
  if (
    process.env.GITHUB_ACTIONS !== 'true' ||
    process.env.STARTER_CAPTURE_FIXTURE_FAILURE !== '1' ||
    !isAbsolute(process.env.RUNNER_TEMP || '')
  )
    return;
  try {
    // CI-only, fresh directory, fixed filename. Never capture admin/browser state.
    const directory = join(process.env.RUNNER_TEMP, 'starter-browser-failure');
    await mkdir(directory, { mode: 0o700 });
    await renderFailureFixture(locale, checkpoint, join(directory, 'browser-failure.png'));
    console.log('[browser smoke] Safe synthetic failure diagnostic captured.');
  } catch {
    // Preserve the original failure and never log capture error details.
    console.warn('[browser smoke] Synthetic failure diagnostic unavailable.');
  }
}

// Actual deliberately failed browser assertion in a separate subprocess. It
// captures through the same handler and exits nonzero without echoing the error.
async function deliberateFailure() {
  const browser = await chromium.launch({
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE }
      : {}),
    args: ['--disable-background-networking'],
  });
  try {
    const context = await browser.newContext({ offline: true, serviceWorkers: 'block' });
    await context.route('**/*', (route) => route.abort());
    await context.routeWebSocket('**/*', (socket) => socket.close());
    const page = await context.newPage();
    const marker = 'private-synthetic-canary-93';
    await page.setContent('<h1>' + marker + '</h1>');
    assert.equal(await page.locator('h1').textContent(), marker);
    try {
      assert.equal(await page.locator('h1').textContent(), 'Expected synthetic fixture');
      throw new Error('Unreachable fixture.');
    } catch (error) {
      assert.ok(error instanceof assert.AssertionError);
      assert.ok(error.message.includes(marker));
      await captureCiBrowserFailure('ar', 'search');
      process.exitCode = 7;
    }
  } finally {
    await browser.close();
  }
}

async function proveFailureCapture() {
  const directory = await mkdtemp(join(tmpdir(), 'starter-screenshot-proof-'));
  try {
    const result = spawnSync(process.execPath, [process.argv[1], '--deliberate-failure'], {
      encoding: 'utf8',
      timeout: 90000,
      maxBuffer: 1024 * 1024,
      env: {
        ...process.env,
        GITHUB_ACTIONS: 'true',
        STARTER_CAPTURE_FIXTURE_FAILURE: '1',
        RUNNER_TEMP: directory,
      },
    });
    assert.equal(result.status, 7, 'Expected deliberate assertion failure subprocess.');
    const marker = 'private-synthetic-canary-93';
    assert.ok(!((result.stdout ?? '') + (result.stderr ?? '')).includes(marker));
    const file = join(directory, 'starter-browser-failure', 'browser-failure.png');
    const bytes = await readFile(file);
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(bytes.readUInt32BE(16), 900);
    assert.equal(bytes.readUInt32BE(20), 480);
    assert.ok(bytes.length > 1000);
    // The renderer takes only allowlisted labels; the canary cannot be supplied.
    await assert.rejects(renderFailureFixture(marker, 'search', file));
    await assert.rejects(renderFailureFixture('ar', marker, file));
    await assert.rejects(renderFailureFixture('ar', 'search', file));
    assert.deepEqual(await readFile(file), bytes);
    console.log(
      '[screenshot fixture] Deliberate browser failure subprocess exited 7; fixed PNG verified, overwrite and arbitrary labels refused.',
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--deliberate-failure')) await deliberateFailure();
  else await proveFailureCapture();
}
