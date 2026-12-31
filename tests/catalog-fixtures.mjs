// Explicit integration test: use only the disposable PostgreSQL service in CI.
// Create a new database, never clear any existing database or schema.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, existsSync, readFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createServer } from 'node:net';
import pg from 'pg';
import { chromium } from 'playwright';
import { profileLargeCatalog } from './large-catalog-profile.mjs';
import { disposableTarget, postgresSupported } from '../scripts/toolchain-check.mjs';

const require = createRequire(import.meta.url);
const host = '127.0.0.1';
const sampleSlugs = ['quick-start-guide', 'rtl-interface-notes', 'safe-api-basics'];
const locales = [
  {
    home: '/',
    lang: 'ar',
    dir: 'rtl',
    total: 'إجمالي الموارد',
    matches: 'نتائج البحث',
    empty: 'لا توجد موارد بعد. أضف بيانات المثال لعرض أول مجموعة.',
    intl: 'ar-EG',
  },
  {
    home: '/en',
    lang: 'en',
    dir: 'ltr',
    total: 'Total resources',
    matches: 'Matching resources',
    empty: 'No resources yet. Seed the example data to display the first collection.',
    intl: 'en-EG',
  },
];

function targetForTest() {
  const url = disposableTarget(process.env.DATABASE_URL, process.env.NODE_ENV);
  assert.ok(
    process.env.STARTER_FIXTURE_TEST === '1' &&
      process.env.GITHUB_ACTIONS === 'true' &&
      url?.hostname === host &&
      url.pathname === '/starter_audit_disposable_ci',
    'Catalog fixtures require explicit CI-only disposable PostgreSQL authorization.',
  );
  return url;
}

async function openPort() {
  const socket = createServer();
  await new Promise((resolve, reject) => {
    socket.once('error', reject).listen(0, host, resolve);
  });
  const port = socket.address().port;
  await new Promise((resolve, reject) =>
    socket.close((error) => (error ? reject(error) : resolve())),
  );
  return port;
}

function npm(args, env, cwd = process.cwd()) {
  const output = spawnSync('npm', args, { cwd, env, encoding: 'utf8', timeout: 120_000 });
  assert.equal(output.status, 0, 'Synthetic fixture CLI command failed.');
  return output.stdout;
}

function categoryExample(scenario, env) {
  const output = spawnSync(
    process.execPath,
    ['--import', 'tsx', 'tests/read-only-category-example.ts', scenario],
    { env, encoding: 'utf8', timeout: 45_000 },
  );
  assert.equal(output.status, 0, 'Optional category example failed for ' + scenario);
  assert.match(
    output.stdout,
    /actual Prisma\/PostgreSQL GET projection and unchanged rows verified/,
  );
  console.log('Optional category example: ' + scenario + ' actual DB projection verified.');
}

// Export a new local project with tracked sources only, never an existing
// checkout's local environment, secrets, git history, or generated build.
function exportTemplate(folder) {
  const archive = join(folder, 'template.tar');
  for (const [command, args] of [
    ['git', ['archive', '--format=tar', '--output=' + archive, 'HEAD']],
    ['tar', ['-xf', archive, '-C', folder]],
  ]) {
    assert.equal(spawnSync(command, args, { encoding: 'utf8', timeout: 30_000 }).status, 0);
  }
  for (const path of ['.git', '.env', '.next', 'src/generated', 'node_modules'])
    assert.ok(!existsSync(join(folder, path)), 'Template export must contain source only.');
  assert.deepEqual(
    readFileSync(join(folder, 'package-lock.json')),
    readFileSync('package-lock.json'),
  );
  // CI has already performed npm ci on these exact lock bytes. Reuse that
  // installed toolchain for this isolated export rather than reinstalling it.
  symlinkSync(resolve('node_modules'), join(folder, 'node_modules'), 'dir');
}

async function ready(url, server) {
  for (let attempt = 0; attempt < 180; attempt++) {
    assert.equal(server.exitCode, null, 'Synthetic fixture server exited.');
    const response = await fetch(url).catch(() => null);
    if (response?.ok) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('Synthetic fixture server did not become ready.');
}

async function stop(server) {
  if (!server || server.exitCode !== null || server.signalCode !== null) return;
  await new Promise((resolve) => {
    server.once('exit', resolve);
    server.kill('SIGTERM');
    const timer = setTimeout(() => server.kill('SIGKILL'), 5_000);
    timer.unref();
    server.once('exit', () => clearTimeout(timer));
  });
}

async function snapshot(client) {
  return {
    resources: (await client.query('SELECT * FROM "Resource" ORDER BY id')).rows,
    products: (await client.query('SELECT * FROM "Product" ORDER BY id')).rows,
  };
}

async function apiSlugs(baseUrl, query, expected) {
  const response = await fetch(baseUrl + '/api/resources' + query);
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.deepEqual(Object.keys(payload), ['resources']);
  assert.deepEqual(
    payload.resources.map((row) => row.slug),
    expected,
  );
  for (const row of payload.resources)
    assert.deepEqual(Object.keys(row).sort(), ['description', 'slug', 'title']);
}

async function catalog(page, baseUrl, locale, query, total, expected, pagination) {
  const response = await page.goto(baseUrl + locale.home + query);
  assert.equal(response.status(), 200);
  assert.equal(await page.locator('html').getAttribute('lang'), locale.lang);
  assert.equal(await page.locator('html').getAttribute('dir'), locale.dir);
  assert.deepEqual(await page.locator('article code').allTextContents(), expected);
  const messages = await page.getByRole('status').allTextContents();
  const label = query ? locale.matches : locale.total;
  assert.ok(messages.includes(label + ': ' + new Intl.NumberFormat(locale.intl).format(total)));
  if (!total) assert.ok(messages.includes(locale.empty), 'Expected empty catalog, not an error.');
  const nav = page.locator('nav').filter({ has: page.locator('a[rel="next"], a[rel="prev"]') });
  assert.equal(await nav.count(), pagination ? 1 : 0);
  if (pagination) {
    assert.equal(await nav.locator('a[rel="prev"]').count(), pagination.prev ? 1 : 0);
    assert.equal(await nav.locator('a[rel="next"]').count(), pagination.next ? 1 : 0);
    for (const [relation, expectedPage] of [
      ['prev', pagination.prev],
      ['next', pagination.next],
    ]) {
      if (!expectedPage) continue;
      const href = new URL(
        await nav.locator('a[rel="' + relation + '"]').getAttribute('href'),
        baseUrl,
      );
      assert.equal(href.pathname, locale.home);
      assert.equal(href.searchParams.get('q'), 'fixture-catalog-');
      assert.equal(href.searchParams.get('category'), 'guides');
      assert.equal(href.searchParams.get('page') || '1', String(expectedPage));
    }
  }
}

let stage = 'validate target';
async function main() {
  const original = targetForTest();
  const owner = new pg.Client({ connectionString: original.href });
  const name = 'starter_catalog_disposable_' + randomBytes(12).toString('hex');
  const target = new URL(original.href);
  target.pathname = '/' + name;

  let fixture, server, browser, template;
  try {
    stage = 'verify original CI database';
    await owner.connect();
    const identity = (
      await owner.query(
        "SELECT current_database() AS name, current_setting('server_version_num') AS version",
      )
    ).rows[0];
    assert.equal(identity.name, original.pathname.slice(1));
    assert.ok(postgresSupported(identity.version));
    const originalRows = await snapshot(owner);
    assert.equal(originalRows.resources.length, 3);

    stage = 'create new fixture database';
    // Identifier is generated here from a fixed prefix and random hex, not input.
    await owner.query('CREATE DATABASE "' + name + '"');
    fixture = new pg.Client({ connectionString: target.href });
    await fixture.connect();
    assert.equal((await fixture.query('SELECT current_database() AS name')).rows[0].name, name);
    assert.equal(
      (
        await fixture.query(
          "SELECT count(*)::integer AS n FROM information_schema.tables WHERE table_schema='public'",
        )
      ).rows[0].n,
      0,
    );

    const env = {
      ...Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^PG/.test(key))),
      DATABASE_URL: target.href,
      ADMIN_PASSWORD: '',
      ADMIN_ORIGIN: '',
      NEXT_TELEMETRY_DISABLED: '1',
    };
    stage = 'new source-only template export and migrate without seed';
    template = mkdtempSync(join(tmpdir(), 'starter-template-copy-'));
    exportTemplate(template);
    npm(['run', 'db:generate'], env, template);
    npm(['run', 'db:deploy'], env, template);
    assert.equal(
      (
        await fixture.query(
          'SELECT count(*)::integer AS n FROM "_prisma_migrations" WHERE finished_at IS NOT NULL',
        )
      ).rows[0].n,
      7,
    );
    stage = 'template exact preservation';
    assert.deepEqual(await snapshot(fixture), { resources: [], products: [] });

    stage = 'launch local built server and Chromium';
    const port = await openPort();
    const baseUrl = 'http://' + host + ':' + port;
    const adminPassword = randomBytes(32).toString('hex');
    server = spawn(
      process.execPath,
      [require.resolve('next/dist/bin/next'), 'start', '--hostname', host, '--port', String(port)],
      {
        env: {
          ...env,
          ADMIN_PASSWORD: adminPassword,
          ADMIN_ORIGIN: baseUrl,
          PUBLIC_SITE_URL: baseUrl,
          HOSTNAME: host,
          PORT: String(port),
        },
        stdio: 'ignore',
      },
    );
    await ready(baseUrl + '/', server);
    browser = await chromium.launch();
    const page = await browser.newPage();

    stage = 'empty catalog';
    // Empty is a successful, localized state, not the unavailable/error state.
    for (const locale of locales) await catalog(page, baseUrl, locale, '', 0, [], null);
    await apiSlugs(baseUrl, '', []);
    categoryExample('empty', env);
    assert.equal((await fetch(baseUrl + '/api/category-summary')).status, 404);

    stage = 'three seed rows';
    // Seed CLI adds exactly three examples and the small catalog has no pagination.
    assert.match(npm(['run', 'db:seed'], env, template), /Added 3 missing example resources/);
    const seeded = await snapshot(fixture);
    assert.deepEqual(seeded.resources.map((row) => row.slug).sort(), sampleSlugs);
    const ordered = (
      await fixture.query('SELECT slug FROM "Resource" ORDER BY title,slug')
    ).rows.map((row) => row.slug);
    for (const locale of locales) await catalog(page, baseUrl, locale, '', 3, ordered, null);
    await apiSlugs(baseUrl, '', ordered);

    stage = 'seed preservation';
    // User edit of a sample slug must survive entirely, as must a custom resource/product.
    await fixture.query(
      'UPDATE "Resource" SET title=$1,description=$2,"titleEn"=$3,"descriptionEn"=$4,revision=9,status=\'archived\',category=\'general\' WHERE slug=$5',
      ['مثال معدل', 'وصف مخصص', 'Edited sample', 'Custom translation', 'quick-start-guide'],
    );
    await fixture.query(
      'INSERT INTO "Resource" (id,slug,title,description,"titleEn","descriptionEn",revision,status,category) VALUES ($1,$2,$3,$4,$5,$6,7,\'draft\',\'backend\')',
      ['custom-resource', 'custom-resource', 'مورد خاص', 'وصف خاص', 'Custom', 'Custom description'],
    );
    await fixture.query(
      'INSERT INTO "Product" (id,name,description,"priceCents","updatedAt") VALUES ($1,$2,$3,$4,CURRENT_TIMESTAMP)',
      ['custom-product', 'منتج خاص', 'Synthetic owner record', 12345],
    );
    const custom = await snapshot(fixture);
    for (let i = 0; i < 2; i++) {
      assert.match(npm(['run', 'db:seed'], env), /Added 0 missing example resources/);
      assert.deepEqual(await snapshot(fixture), custom);
    }
    console.log(
      'Seed: three missing examples inserted; two reruns preserve all fields of edited sample and custom resource/product.',
    );

    stage = 'multipage catalog';
    // Thirteen matching published rows share a title. Insert in reverse order to
    // verify slug tie-breaking independently of ID and insertion order.
    const slugs = Array.from(
      { length: 13 },
      (_, i) => 'fixture-catalog-' + String(i + 1).padStart(2, '0'),
    );
    for (const slug of [...slugs].reverse()) {
      await fixture.query(
        'INSERT INTO "Resource" (id,slug,title,description,"titleEn","descriptionEn",category) VALUES ($1,$1,$2,$3,$4,$5,\'guides\')',
        [slug, 'مورد تجريبي موحد', 'وصف تجريبي', 'Shared fixture title', 'Synthetic description'],
      );
    }
    for (const status of ['draft', 'archived']) {
      const slug = 'fixture-catalog-' + status;
      await fixture.query(
        'INSERT INTO "Resource" (id,slug,title,description,status,category) VALUES ($1,$1,$2,$3,$4,\'guides\')',
        [slug, 'مورد تجريبي موحد', 'Synthetic hidden decoy', status],
      );
      assert.equal((await fetch(baseUrl + '/api/resources/' + slug)).status, 404);
    }
    const query = '?q=fixture-catalog-&category=guides';
    for (const locale of locales) {
      await catalog(page, baseUrl, locale, query, 13, slugs.slice(0, 6), { next: 2 });
      await catalog(page, baseUrl, locale, query + '&page=2', 13, slugs.slice(6, 12), {
        prev: 1,
        next: 3,
      });
      await catalog(page, baseUrl, locale, query + '&page=3', 13, slugs.slice(12), { prev: 2 });
      await catalog(page, baseUrl, locale, query + '&page=999', 13, slugs.slice(12), { prev: 2 });
    }
    await apiSlugs(baseUrl, query, slugs.slice(0, 6));
    await apiSlugs(baseUrl, query + '&page=2', slugs.slice(6, 12));
    await apiSlugs(baseUrl, query + '&page=3', slugs.slice(12));
    await apiSlugs(baseUrl, query + '&page=4', []);
    stage = 'optional read-only entity example';
    const beforeExample = await snapshot(fixture);
    categoryExample('populated', env);
    assert.deepEqual(await snapshot(fixture), beforeExample);
    assert.equal((await fetch(baseUrl + '/api/category-summary')).status, 404);
    stage = 'protected entity editing and opt-in example removal';
    // Work exclusively with the generated fixture database and its new local admin.
    const resourceRoute = '/admin/resources/submit';
    const post = (path, fields, cookie, origin = baseUrl) =>
      fetch(baseUrl + path, {
        method: 'POST',
        headers: {
          Origin: origin,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
          ...(cookie ? { Cookie: cookie } : {}),
        },
        body: new URLSearchParams(fields),
        redirect: 'manual',
      });
    stage = 'protected login';
    const login = await post('/admin/login/submit', { password: adminPassword, area: 'resources' });
    assert.equal(login.status, 303);
    const cookie = login.headers.get('set-cookie')?.split(';', 1)[0];
    stage = 'protected session cookie';
    assert.ok(cookie && /^product-admin-local=[a-f0-9]{64}$/.test(cookie));
    stage = 'protected fixture selection';
    const customId = custom.resources.find((row) => row.slug === 'custom-resource').id;
    const originalCustom = (await snapshot(fixture)).resources.find((row) => row.id === customId);
    const revision = String(originalCustom.revision);
    const edit = {
      intent: 'update',
      id: customId,
      revision,
      slug: 'custom-resource',
      title: 'مورد خاص معدل',
      description: 'وصف خاص معدل',
      titleEn: 'Edited custom resource',
      descriptionEn: 'Edited synthetic translation',
      category: 'frontend',
    };
    const editBefore = await snapshot(fixture);
    stage = 'protected absent session';
    const absent = await post(resourceRoute, edit);
    assert.equal(absent.status, 401);
    assert.deepEqual(await absent.json(), { ok: false, error: 'login' });
    stage = 'protected wrong origin';
    const foreign = await post(resourceRoute, edit, cookie, 'https://untrusted.example');
    assert.equal(foreign.status, 403);
    stage = 'protected invalid field';
    const unexpected = await post(resourceRoute, { ...edit, status: 'published' }, cookie);
    assert.equal(unexpected.status, 400);
    assert.equal((await unexpected.json()).error, 'invalid');
    stage = 'protected translation pair';
    const wrongTranslation = await post(resourceRoute, { ...edit, titleEn: '' }, cookie);
    assert.equal(wrongTranslation.status, 400);
    assert.deepEqual(await wrongTranslation.json(), {
      ok: false,
      error: 'invalid',
      fields: { titleEn: 'pair', descriptionEn: 'pair' },
    });
    stage = 'protected rejected edits preserve fixture';
    assert.deepEqual(await snapshot(fixture), editBefore);
    stage = 'protected valid edit response';
    const edited = await post(resourceRoute, edit, cookie);
    assert.equal(edited.status, 200);
    assert.ok(
      edited.headers
        .get('cache-control')
        ?.split(',')
        .map((value) => value.trim())
        .includes('no-store'),
    );
    assert.deepEqual(await edited.json(), { ok: true, status: 'updated' });
    stage = 'protected valid edit exact snapshot';
    const editedSnapshot = await snapshot(fixture);
    const afterCustom = editedSnapshot.resources.find((row) => row.id === customId);
    assert.deepEqual(afterCustom, {
      ...originalCustom,
      title: edit.title,
      description: edit.description,
      titleEn: edit.titleEn,
      descriptionEn: edit.descriptionEn,
      category: edit.category,
      revision: originalCustom.revision + 1,
    });
    assert.deepEqual(
      editedSnapshot.resources.filter((row) => row.id !== customId),
      editBefore.resources.filter((row) => row.id !== customId),
    );
    assert.deepEqual(editedSnapshot.products, editBefore.products);
    stage = 'protected stale revision';
    const stale = await post(resourceRoute, { ...edit, title: 'Stale write' }, cookie);
    assert.equal(stale.status, 409);
    assert.deepEqual(await stale.json(), { ok: false, error: 'conflict' });
    assert.deepEqual(await snapshot(fixture), editedSnapshot);
    stage = 'protected draft remains private';
    assert.equal((await fetch(baseUrl + '/api/resources/custom-resource')).status, 404);
    console.log(
      'Protected entity guide: direct unauthenticated and foreign-origin edits, extra status and partial translation refused, current revision edited exactly one draft, stale revision refused.',
    );

    // Archive and individually delete only two known unedited sample rows.
    // Preserve the edited sample slug, custom resource, all other rows and products.
    stage = 'template remove fixture selection';
    const removeIds = seeded.resources
      .filter((row) => row.slug !== 'quick-start-guide')
      .map((row) => row.id);
    for (const id of removeIds) {
      const sample = seeded.resources.find((row) => row.id === id);
      assert.deepEqual(
        (await snapshot(fixture)).resources.find((row) => row.id === id),
        sample,
      );
      stage = 'template archive seed';
      const archived = await post(
        resourceRoute,
        { intent: 'archive', id, revision: String(sample.revision) },
        cookie,
      );
      assert.equal(archived.status, 200);
      assert.deepEqual(await archived.json(), { ok: true, status: 'archived' });
      stage = 'template archive hides public API';
      const hidden = await fetch(baseUrl + '/api/resources/' + sample.slug);
      assert.equal(hidden.status, 404);
      stage = 'template delete archived seed';
      const deleted = await post(
        resourceRoute,
        { intent: 'delete', id, revision: String(sample.revision + 1), confirm: 'yes' },
        cookie,
      );
      assert.equal(deleted.status, 200);
      assert.deepEqual(await deleted.json(), { ok: true, status: 'deleted' });
    }
    assert.deepEqual(await snapshot(fixture), {
      resources: editedSnapshot.resources.filter((row) => !removeIds.includes(row.id)),
      products: editedSnapshot.products,
    });
    for (const id of removeIds) {
      stage = 'template audit actions';
      const actions = (
        await fixture.query(
          'SELECT action FROM "AdminAudit" WHERE "targetId"=$1 ORDER BY "occurredAt", id',
          [id],
        )
      ).rows;
      assert.deepEqual(
        actions.map((row) => row.action),
        ['resource_archived', 'resource_deleted'],
      );
      const sample = seeded.resources.find((row) => row.id === id);
      for (const locale of locales)
        assert.equal(
          (await fetch(baseUrl + (locale.home === '/' ? '' : '/en') + '/resources/' + sample.slug))
            .status,
          404,
        );
    }
    stage = 'protected logout';
    const logout = await post('/admin/logout', {}, cookie);
    assert.equal(logout.status, 303);
    console.log(
      'Template guide: clean tracked source export, migrate without seed, explicit synthetic seed, two reviewed examples archived and removed individually; edited sample and other records preserved.',
    );
    stage = 'synthetic large catalog profile';
    await profileLargeCatalog(fixture, page, baseUrl);
    stage = 'verify original database unchanged';
    assert.deepEqual(await snapshot(owner), originalRows, 'Original CI database changed.');
    console.log(
      'Catalog: empty and three-row AR/EN pages, thirteen matching published rows across 6/6/1 pages, hidden rows excluded, stable ties, filter links, UI clamp and API contract checked; original database unchanged.',
    );
  } finally {
    if (browser) await browser.close();
    await stop(server);
    if (fixture) await fixture.end();
    if (template) rmSync(template, { recursive: true, force: true });
    await owner.end();
    // No DROP or TRUNCATE. The owned CI service and its disposable volume are
    // removed by the workflow's existing cleanup step after the entire suite.
  }
}

main().catch(() => {
  console.error(
    'Catalog fixture regression failed at: ' +
      stage +
      '. Check the disposable test setup and assertions.',
  );
  process.exitCode = 1;
});
