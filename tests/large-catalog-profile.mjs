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
    const expected = (await client.query(listSql, args)).rows.map((row) => row.slug);
    assert.equal(expected.length, pageSize);
    const countPlan = summarizePlan(await client.query(explain + countSql, params));
    const listPlan = summarizePlan(await client.query(explain + listSql, args));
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
        JSON.stringify({ countPlan, listPlan, browserMedianMs: times[1], browserSamplesMs: times }),
    );
  }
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
