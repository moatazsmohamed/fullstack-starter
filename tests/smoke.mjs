import 'dotenv/config';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import net from 'node:net';

const HOST = process.env.SMOKE_HOST;
if (!HOST) throw new Error('Set SMOKE_HOST to a loopback address for the smoke test.');
const require = createRequire(import.meta.url);
const START_TIMEOUT_MS = 45_000;
const POLL_INTERVAL_MS = 250;
const SHUTDOWN_TIMEOUT_MS = 5_000;

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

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
  const port = await findAvailablePort();
  const baseUrl = `http://${HOST}:${port}`;
  const child = spawn(
    process.execPath,
    [require.resolve('next/dist/bin/next'), 'start', '--hostname', HOST, '--port', String(port)],
    {
      env: {
        ...process.env,
        HOSTNAME: HOST,
        PORT: String(port),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  const getOutput = captureOutput(child);

  try {
    const homeResponse = await waitForHttp(`${baseUrl}/`, child, getOutput);
    const homeHtml = await homeResponse.text();
    assert.match(homeHtml, /<html[^>]+dir="rtl"/i);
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

    const title = apiPayload.resources.find((resource) => resource.title.trim())?.title.trim();
    assert.ok(title, 'the resources API should contain at least one non-empty title');
    assert.ok(
      homeHtml.includes(`<h2>${title}</h2>`),
      `the rendered home page should include the seeded title: ${title}`,
    );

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
