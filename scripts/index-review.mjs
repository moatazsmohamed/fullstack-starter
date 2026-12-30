import 'dotenv/config';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import pg from 'pg';

export function validateIndexReviewTarget(connectionString, nodeEnv) {
  let parsed;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error('Index review requires a dedicated loopback PostgreSQL database.');
  }
  if (
    nodeEnv === 'production' ||
    parsed.protocol !== 'postgresql:' ||
    !['127.0.0.1', '[::1]'].includes(parsed.hostname) ||
    !/^\/starter_(?:audit|index)_disposable_[a-z0-9_]+$/.test(parsed.pathname) ||
    parsed.search ||
    parsed.hash
  )
    throw new Error('Index review requires a non-production numeric loopback disposable database.');
  return { url: connectionString, name: parsed.pathname.slice(1) };
}

const queries = {
  publicCatalog:
    'SELECT slug, title, description FROM pg_temp."ReviewResource" WHERE status = \'published\' ORDER BY title, slug LIMIT 12',
  publicCategory:
    "SELECT slug, title, description FROM pg_temp.\"ReviewResource\" WHERE status = 'published' AND category = 'guides' ORDER BY title, slug LIMIT 12",
  adminResources:
    'SELECT id, slug, title FROM pg_temp."ReviewResource" ORDER BY title, slug LIMIT 12',
  resourceSlug:
    "SELECT slug, title FROM pg_temp.\"ReviewResource\" WHERE slug = 'review-1536' AND status = 'published'",
  productLatest:
    'SELECT id, name FROM pg_temp."ReviewProduct" ORDER BY "createdAt" DESC, id DESC LIMIT 12',
  sessionExpiry:
    'SELECT digest FROM pg_temp."ReviewSession" WHERE "expiresAt" <= TIMESTAMP \'2026-01-15\'',
  auditRetention:
    'SELECT id FROM pg_temp."ReviewAudit" WHERE "occurredAt" < TIMESTAMPTZ \'2026-01-15 00:00:00+00\'',
};
const candidates = [
  {
    id: 'public-sort',
    sql: 'CREATE INDEX review_resource_public_sort ON pg_temp."ReviewResource" (status, title, slug)',
    queries: ['publicCatalog', 'publicCategory'],
  },
  {
    id: 'public-category-sort',
    sql: 'CREATE INDEX review_resource_category_sort ON pg_temp."ReviewResource" (status, category, title, slug)',
    queries: ['publicCatalog', 'publicCategory'],
  },
  {
    id: 'admin-sort',
    sql: 'CREATE INDEX review_resource_admin_sort ON pg_temp."ReviewResource" (title, slug)',
    queries: ['adminResources'],
  },
];

const walk = (node) => [node, ...(node.Plans ?? []).flatMap(walk)];
export async function measure(client, query) {
  const result = await client.query('EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON, TIMING OFF) ' + query);
  const plan = result.rows[0]['QUERY PLAN'][0];
  const root = plan.Plan;
  const rows = (await client.query(query)).rows;
  return {
    rows,
    summary: {
      nodes: walk(root).map((n) => n['Node Type']),
      indexes: walk(root)
        .map((n) => n['Index Name'])
        .filter(Boolean),
      cost: root['Total Cost'],
      actualRows: root['Actual Rows'],
      localBlocks: (root['Local Hit Blocks'] ?? 0) + (root['Local Read Blocks'] ?? 0),
    },
  };
}

export function hasMaterialBenefit(before, after) {
  return (
    before.cost > 0 &&
    after.cost <= before.cost * 0.8 &&
    before.localBlocks > 0 &&
    after.localBlocks <= before.localBlocks * 0.8 &&
    after.actualRows === before.actualRows &&
    after.indexes.length > 0
  );
}

export async function reviewIndexes(connectionString, nodeEnv = process.env.NODE_ENV) {
  const target = validateIndexReviewTarget(connectionString, nodeEnv);
  const client = new pg.Client({ connectionString: target.url, connectionTimeoutMillis: 5000 });
  await client.connect();
  try {
    assert.equal(
      (await client.query('SELECT current_database() AS name')).rows[0].name,
      target.name,
    );
    await client.query('BEGIN');
    try {
      // Existing migration schema and indexes copied into session-local temp tables.
      // No real rows are read; even the test database's public tables remain untouched.
      await client.query("SET LOCAL statement_timeout = '30s'");
      await client.query(
        'CREATE TEMP TABLE "ReviewResource" (LIKE public."Resource" INCLUDING ALL) ON COMMIT DROP',
      );
      await client.query(
        'CREATE TEMP TABLE "ReviewProduct" (LIKE public."Product" INCLUDING ALL) ON COMMIT DROP',
      );
      await client.query(
        'CREATE TEMP TABLE "ReviewSession" (LIKE public."AdminSession" INCLUDING ALL) ON COMMIT DROP',
      );
      await client.query(
        'CREATE TEMP TABLE "ReviewAudit" (LIKE public."AdminAudit" INCLUDING ALL) ON COMMIT DROP',
      );

      await client.query(`
        INSERT INTO pg_temp."ReviewResource" (id, slug, title, description, status, category)
        SELECT 'fixture-' || n, 'review-' || n, 'بند ' || lpad((n % 5000)::text, 5, '0'),
               repeat('public synthetic test ', 12),
               (CASE WHEN n % 5 < 3 THEN 'published' WHEN n % 5 = 3 THEN 'draft' ELSE 'archived' END)::"ResourceStatus",
               (CASE n % 4 WHEN 0 THEN 'general' WHEN 1 THEN 'guides' WHEN 2 THEN 'frontend' ELSE 'backend' END)::"ResourceCategory"
        FROM generate_series(1, 20000) n
      `);
      await client.query(`
        INSERT INTO pg_temp."ReviewProduct" (id, name, description, "priceCents", "createdAt", "updatedAt")
        SELECT 'fixture-' || n, 'Product ' || n, repeat('synthetic ', 8), n,
               TIMESTAMP '2026-01-01' + n * INTERVAL '1 minute',
               TIMESTAMP '2026-01-01' + n * INTERVAL '1 minute'
        FROM generate_series(1, 20000) n
      `);
      await client.query(`
        INSERT INTO pg_temp."ReviewSession" (digest, "expiresAt")
        SELECT lpad(n::text, 64, '0'), TIMESTAMP '2026-01-14' + n * INTERVAL '1 minute'
        FROM generate_series(1, 20000) n
      `);
      await client.query(`
        INSERT INTO pg_temp."ReviewAudit" (id, action, "targetId", "occurredAt")
        SELECT 'fixture-' || n, 'product_deleted'::"AdminAuditAction", 'target-' || n,
               TIMESTAMPTZ '2026-01-14 00:00:00+00' + n * INTERVAL '1 minute'
        FROM generate_series(1, 20000) n
      `);
      for (const table of ['ReviewResource', 'ReviewProduct', 'ReviewSession', 'ReviewAudit'])
        await client.query('ANALYZE pg_temp."' + table + '"');
      const baseline = {};
      for (const [name, query] of Object.entries(queries)) {
        baseline[name] = await measure(client, query);
        console.log(
          '[index-review] baseline ' + name + ' ' + JSON.stringify(baseline[name].summary),
        );
      }
      assert.equal(baseline.resourceSlug.rows.length, 1);
      assert.equal(baseline.publicCatalog.rows.length, 12);
      assert.equal(baseline.publicCategory.rows.length, 12);
      assert.equal(baseline.productLatest.rows.length, 12);
      assert.ok(baseline.sessionExpiry.rows.length > 0);
      assert.ok(baseline.auditRetention.rows.length > 0);
      const helpful = [];
      for (const candidate of candidates) {
        // Savepoint makes comparisons independent: each candidate is tested alone and discarded.
        await client.query('SAVEPOINT candidate');
        try {
          await client.query(candidate.sql);
          const indexName = /CREATE INDEX ([a-z_]+) ON/.exec(candidate.sql)[1];
          const size = (
            await client.query('SELECT pg_relation_size(to_regclass($1))::int AS bytes', [
              'pg_temp.' + indexName,
            ])
          ).rows[0].bytes;
          for (const name of candidate.queries) {
            const after = await measure(client, queries[name]);
            assert.deepEqual(after.rows, baseline[name].rows);
            const beneficial =
              hasMaterialBenefit(baseline[name].summary, after.summary) &&
              after.summary.indexes.includes(indexName);
            console.log(
              '[index-review] candidate ' +
                candidate.id +
                ' ' +
                name +
                ' ' +
                JSON.stringify({ ...after.summary, bytes: size, materialBenefit: beneficial }),
            );
            if (beneficial) helpful.push(candidate.id + '/' + name);
          }
        } finally {
          await client.query('ROLLBACK TO SAVEPOINT candidate');
          await client.query('RELEASE SAVEPOINT candidate');
        }
      }
      if (helpful.length)
        console.log(
          '[index-review] candidate benefit on synthetic workload: ' +
            helpful.join(', ') +
            '. Permanent schema change not authorized; review write cost and migration separately.',
        );
      else
        console.log(
          '[index-review] no candidate met both cost and local-block thresholds; no permanent index proposed.',
        );
      return helpful;
    } finally {
      // Even success is rolled back, including temp indexes and generated rows.
      await client.query('ROLLBACK');
    }
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await reviewIndexes(process.env.DATABASE_URL);
  } catch {
    console.error(
      'Index review failed. Verify a fresh migrated disposable PostgreSQL database and configuration; diagnostics withheld.',
    );
    process.exitCode = 1;
  }
}
