// Called only at the end of the existing guarded fixture test. No real data,
// permanent index, migration, query logging, or modification to the original DB.
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';

const count = 30_000;
const pageSize = 6;
const fixedCases = [
  { label: 'broad-first', q: 'probe-', page: 1, total: 24_000 },
  { label: 'broad-deep', q: 'probe-', page: 1000, total: 24_000 },
  { label: 'translated-sparse', q: 'raretranslation', page: 1, total: 24 },
];

function summarizePlan(result) {
  const report = result.rows[0]['QUERY PLAN'][0];
  const plan = report.Plan;
  const nodes = (node) => [node, ...(node.Plans ?? []).flatMap(nodes)];
  return {
    executionMs: report['Execution Time'],
    sharedBlocks: (plan['Shared Hit Blocks'] ?? 0) + (plan['Shared Read Blocks'] ?? 0),
    returnedRows: plan['Actual Rows'],
    tempBlocks: (plan['Temp Read Blocks'] ?? 0) + (plan['Temp Written Blocks'] ?? 0),
    nodes: nodes(plan).map((node) => node['Node Type']),
    sortMethods: nodes(plan)
      .map((node) => node['Sort Method'])
      .filter(Boolean),
  };
}

export async function profileLargeCatalog(client, page, baseUrl) {
  // Defense in depth: this function must receive the newly created catalog DB
  // from catalog-fixtures, never the owner database or a regular local app DB.
  const identity = (await client.query('SELECT current_database() AS name')).rows[0].name;
  assert.match(identity, /^starter_catalog_disposable_[a-f0-9]{24}$/);
  assert.equal(process.env.STARTER_FIXTURE_TEST, '1');
  assert.equal(process.env.GITHUB_ACTIONS, 'true');
  assert.equal(
    (await client.query('SELECT count(*)::int AS n FROM "Resource" WHERE slug LIKE \'probe-%\''))
      .rows[0].n,
    0,
  );
  await client.query(
    `
    INSERT INTO "Resource" (id, slug, title, description, "titleEn", "descriptionEn", status, category)
    SELECT 'probe-' || lpad(n::text, 5, '0'), 'probe-' || lpad(n::text, 5, '0'),
           'مورد تجريبي ' || lpad((n % 1000)::text, 4, '0'),
           repeat('synthetic sample text ', 12),
           CASE WHEN n % 1001 = 0 THEN 'raretranslation' ELSE 'Synthetic title' END,
           'Synthetic translation',
           CASE WHEN n % 5 = 0 THEN 'draft' ELSE 'published' END::"ResourceStatus",
           CASE WHEN n % 2 = 0 THEN 'guides' ELSE 'frontend' END::"ResourceCategory"
    FROM generate_series(1, $1::integer) AS n
  `,
    [count],
  );
  await client.query('ANALYZE "Resource"');
  const where = `WHERE status='published' AND (title ILIKE $1 OR description ILIKE $1 OR slug ILIKE $1 OR "titleEn" ILIKE $1 OR "descriptionEn" ILIKE $1)`;
  const explain = 'EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON, TIMING OFF) ';
  for (const item of fixedCases) {
    const params = ['%' + item.q + '%'];
    // This mirrors discoverResources for a non-example English search. No
    // claims of exact Prisma SQL/production latency; the actual HTTP entrypoint
    // below verifies the same count, ordering, limits and private exclusions.
    const countSql = 'SELECT count(*)::int AS n FROM "Resource" ' + where;
    const listSql =
      'SELECT slug,title,description,"titleEn","descriptionEn",category FROM "Resource" ' +
      where +
      ' ORDER BY title,slug LIMIT 6 OFFSET $2';
    assert.equal((await client.query(countSql, params)).rows[0].n, item.total);
    const args = [...params, (item.page - 1) * pageSize];
    const wideRows = (await client.query(listSql, args)).rows;
    const expected = wideRows.map((row) => row.slug);
    assert.equal(expected.length, pageSize);
    const countPlan = summarizePlan(await client.query(explain + countSql, params));
    const listPlan = summarizePlan(await client.query(explain + listSql, args));
    // Same data and parameters, compare actual old wide sort with the new key
    // projection plus bounded hydration. This mirrors ORM operations, not traced
    // SQL. EXPLAIN separately accounts for the hydration query.
    const keysSql =
      'SELECT slug FROM "Resource" ' + where + ' ORDER BY title,slug LIMIT 6 OFFSET $2';
    const keys = (await client.query(keysSql, args)).rows.map((row) => row.slug);
    assert.deepEqual(keys, expected);
    const hydrateSql =
      'SELECT slug,title,description,"titleEn","descriptionEn",category FROM "Resource" ' +
      where +
      ' AND slug=ANY($2::text[])';
    const hydrateArgs = [...params, keys];
    const hydrated = (await client.query(hydrateSql, hydrateArgs)).rows;
    assert.deepEqual(
      keys.map((slug) => hydrated.find((row) => row.slug === slug)),
      wideRows,
    );
    const keyPlan = summarizePlan(await client.query(explain + keysSql, args));
    const hydrationPlan = summarizePlan(await client.query(explain + hydrateSql, hydrateArgs));
    if (item.label === 'broad-deep') {
      assert.equal(hydrationPlan.returnedRows, 6);
      // If this runner spills the wide sort, the narrower path must reduce
      // temp-page I/O. No assertion on timing or a specific sort algorithm.
      if (listPlan.tempBlocks > 0)
        assert.ok(keyPlan.tempBlocks + hydrationPlan.tempBlocks < listPlan.tempBlocks);
    }
    const href = baseUrl + '/en?' + new URLSearchParams({ q: item.q, page: String(item.page) });
    const times = [];
    for (let i = 0; i < 3; i++) {
      const start = performance.now();
      assert.equal((await page.goto(href)).status(), 200);
      assert.deepEqual(await page.locator('article code').allTextContents(), expected);
      const status = await page.getByRole('status').allTextContents();
      assert.ok(
        status.includes('Matching resources: ' + new Intl.NumberFormat('en-EG').format(item.total)),
      );
      times.push(Math.round(performance.now() - start));
    }
    times.sort((a, b) => a - b);
    console.log(
      '[catalog-profile] ' +
        item.label +
        ' ' +
        JSON.stringify({
          countPlan,
          listPlan,
          keyPlan,
          hydrationPlan,
          browserMedianMs: times[1],
          browserSamplesMs: times,
        }),
    );
  }

  // Make enough exact literal matches in one category to exercise the deep
  // branch, including clamping. Keep hidden rows and a wrong-category decoy.
  const literal = 'deep_%\\marker';
  const escaped = literal.replace(/[\\%_]/g, '\\$&');
  await client.query(
    "UPDATE \"Resource\" SET description=$1 WHERE slug BETWEEN 'probe-00001' AND 'probe-02000'",
    [literal],
  );
  await client.query(
    "UPDATE \"Resource\" SET description=$1 WHERE slug BETWEEN 'probe-02001' AND 'probe-03000'",
    ['deepXYYYmarker'],
  );
  const exact = (
    await client.query(
      "SELECT slug FROM \"Resource\" WHERE status='published' AND category='guides' AND description ILIKE $1 ORDER BY title,slug",
      ['%' + escaped + '%'],
    )
  ).rows.map((row) => row.slug);
  assert.equal(exact.length, 800);
  const last = Math.ceil(exact.length / pageSize);
  for (const [home, label, locale] of [
    ['/', 'نتائج البحث', 'ar-EG'],
    ['/en', 'Matching resources', 'en-EG'],
  ]) {
    for (const requested of [100, 1000]) {
      const actual = Math.min(requested, last);
      const href =
        baseUrl +
        home +
        '?' +
        new URLSearchParams({
          q: literal,
          page: String(requested),
          category: 'guides',
        });
      assert.equal((await page.goto(href)).status(), 200);
      assert.deepEqual(
        await page.locator('article code').allTextContents(),
        exact.slice((actual - 1) * pageSize, actual * pageSize),
      );
      assert.ok(
        (await page.getByRole('status').allTextContents()).includes(
          label + ': ' + new Intl.NumberFormat(locale).format(exact.length),
        ),
      );
    }
  }

  // English fallback is part of the same original WHERE predicate. Recreate a
  // missing synthetic example with its exact Arabic source and no translation;
  // compare exact total and results with the old full-row predicate.
  await client.query(
    `INSERT INTO "Resource" (id,slug,title,description) VALUES
      ('profile-rtl-sample','rtl-interface-notes','ملاحظات واجهات RTL',
       'قواعد عملية لبناء واجهة عربية واضحة وسهلة القراءة.')`,
  );
  await client.query(
    "UPDATE \"Resource\" SET \"titleEn\"='RTL interface notes' WHERE slug BETWEEN 'probe-00001' AND 'probe-01000'",
  );
  const translated = (
    await client.query(
      `SELECT slug FROM "Resource"
       WHERE status='published' AND (title ILIKE $1 OR description ILIKE $1 OR slug ILIKE $1
       OR "titleEn" ILIKE $1 OR "descriptionEn" ILIKE $1 OR
       (slug='rtl-interface-notes' AND title='ملاحظات واجهات RTL'
        AND description='قواعد عملية لبناء واجهة عربية واضحة وسهلة القراءة.'
        AND "titleEn" IS NULL AND "descriptionEn" IS NULL))
       ORDER BY title,slug`,
      ['%RTL interface notes%'],
    )
  ).rows.map((row) => row.slug);
  assert.equal(translated.length, 801);
  assert.ok(translated.includes('rtl-interface-notes'));
  const fallbackPage = Math.floor(translated.indexOf('rtl-interface-notes') / pageSize) + 1;
  for (const requested of new Set([100, fallbackPage])) {
    const href =
      baseUrl +
      '/en?' +
      new URLSearchParams({
        q: 'RTL interface notes',
        page: String(requested),
      });
    assert.equal((await page.goto(href)).status(), 200);
    assert.deepEqual(
      await page.locator('article code').allTextContents(),
      translated.slice((requested - 1) * pageSize, requested * pageSize),
    );
    assert.ok(
      (await page.getByRole('status').allTextContents()).includes('Matching resources: 801'),
    );
  }
  assert.equal((await page.goto(baseUrl + '/?q=RTL+interface+notes&page=100')).status(), 200);
  assert.deepEqual(await page.locator('article code').allTextContents(), []);
  console.log(
    '[catalog-profile] Deep literal wildcard, category, clamping, exact English fallback and Arabic exclusion verified.',
  );

  // For n=1..30000, exactly 6000 hidden rows remain hidden. No data is
  // deleted: the already disposable CI volume is removed in its usual cleanup.
  assert.equal(
    (
      await client.query(
        "SELECT count(*)::int AS n FROM \"Resource\" WHERE slug LIKE 'probe-%' AND status='draft'",
      )
    ).rows[0].n,
    6000,
  );
}
