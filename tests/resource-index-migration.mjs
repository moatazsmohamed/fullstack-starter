import 'dotenv/config';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
import {
  hasMaterialBenefit,
  measure,
  validateIndexReviewTarget,
} from '../scripts/index-review.mjs';

const migration = new URL(
  '../prisma/migrations/0008_resource_list_indexes/migration.sql',
  import.meta.url,
);
const proposals = {
  Resource_title_slug_status_category_idx: ['title', 'slug', 'status', 'category'],
};
const legacy = { Resource_pkey: ['id'], Resource_slug_key: ['slug'] };
const names = Object.keys(proposals);
const baseline = 'pg_temp."IndexBaseline"';
const upgraded = 'pg_temp."Resource"';
const quote = (value) => '"' + value.replaceAll('"', '""') + '"';

async function indexes(client, table) {
  return (
    await client.query(
      `SELECT c.relname AS name, i.indisvalid AS valid, i.indisready AS ready,
              i.indisunique AS unique, i.indisprimary AS primary, am.amname AS method,
              i.indpred IS NULL AS unfiltered,
              ARRAY(SELECT pg_get_indexdef(i.indexrelid, n, true)
                    FROM generate_series(1, i.indnkeyatts) n) AS columns,
              pg_relation_size(c.oid)::int AS bytes
       FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid
       JOIN pg_am am ON am.oid = c.relam WHERE i.indrelid = to_regclass($1)`,
      [table],
    )
  ).rows;
}

function verifyIndexShape(rows, expected) {
  assert.deepEqual(rows.map((row) => row.name).sort(), Object.keys(expected).sort());
  for (const row of rows) {
    assert.deepEqual(row.columns, expected[row.name]);
    assert.equal(row.method, 'btree');
    assert.equal(row.valid && row.ready && row.unfiltered, true);
    assert.equal(row.unique, Object.hasOwn(legacy, row.name));
    assert.equal(row.primary, row.name === 'Resource_pkey');
  }
}

const fixture = (distribution) => `
  INSERT INTO TABLE_NAME (id, slug, title, description, status, category)
  SELECT 'fixture-' || n, 'review-' || lpad(n::text, 6, '0'),
         'بند ' || lpad((n % 5000)::text, 5, '0'),
         repeat('public synthetic test ', 12),
         (${distribution})::"ResourceStatus",
         (CASE n % 4 WHEN 0 THEN 'general' WHEN 1 THEN 'guides'
           WHEN 2 THEN 'frontend' ELSE 'backend' END)::"ResourceCategory"
  FROM generate_series(1, 20000) n
`;

const queries = {
  publicCatalog:
    "SELECT slug, title, description FROM TABLE_NAME WHERE status = 'published' ORDER BY title, slug LIMIT 12",
  publicCategory:
    "SELECT slug, title, description FROM TABLE_NAME WHERE status = 'published' AND category = 'guides' ORDER BY title, slug LIMIT 12",
  adminResources: 'SELECT id, slug, title FROM TABLE_NAME ORDER BY title, slug LIMIT 12',
  publicPage:
    "SELECT slug, title, description FROM TABLE_NAME WHERE status = 'published' ORDER BY title, slug LIMIT 12 OFFSET 24",
  adminDraft:
    "SELECT id, slug, title FROM TABLE_NAME WHERE status = 'draft' ORDER BY title, slug LIMIT 12",
  substring:
    "SELECT slug, title FROM TABLE_NAME WHERE status = 'published' AND (title ILIKE '%001%' OR description ILIKE '%001%' OR slug ILIKE '%001%') ORDER BY title, slug LIMIT 12",
  publicationCount: "SELECT count(*) FROM TABLE_NAME WHERE status = 'published'",
  slugLookup:
    "SELECT slug, title FROM TABLE_NAME WHERE slug = 'review-000265' AND status = 'published'",
};

const on = (sql, table) => sql.replaceAll('TABLE_NAME', table);
const emit = (label, value) =>
  console.log('[resource-index-migration] ' + label + ' ' + JSON.stringify(value));

async function snapshot(client, table) {
  return (await client.query('SELECT * FROM ' + table + ' ORDER BY id')).rows;
}

async function queryPair(client, scenario) {
  const originals = {};
  for (const [key, sql] of Object.entries(queries)) {
    const before = await measure(client, on(sql, baseline));
    const after = await measure(client, on(sql, upgraded));
    assert.deepEqual(after.rows, before.rows, key + ' returned different ordered results');
    originals[key] = after;
    emit(scenario + ' ' + key, { baseline: before.summary, indexed: after.summary });
    if (['publicCatalog', 'publicCategory', 'adminResources'].includes(key))
      assert.ok(hasMaterialBenefit(before.summary, after.summary), key + ' has no material gain');
  }
  return originals;
}

// Compare two-index hybrids and the original three narrow keys. The compact
// migration is judged against the existing schema, not an arbitrary speed quota
// relative to more expensive alternatives. No alternative index persists.
async function compareAlternatives(client, scenario, original) {
  const alternatives = [
    { name: 'compact-plus-status', keys: [['status', 'title', 'slug']] },
    { name: 'compact-plus-category', keys: [['status', 'category', 'title', 'slug']] },
    {
      name: 'three-narrow-keys',
      replace: true,
      keys: [
        ['title', 'slug'],
        ['status', 'title', 'slug'],
        ['status', 'category', 'title', 'slug'],
      ],
    },
  ];
  for (const alternative of alternatives) {
    await client.query('SAVEPOINT compare_alternative');
    try {
      if (alternative.replace) await client.query('DROP INDEX pg_temp.' + quote(names[0]));
      for (const [i, key] of alternative.keys.entries()) {
        await client.query(
          'CREATE INDEX ' +
            quote('review_alternative_' + i) +
            ' ON ' +
            upgraded +
            ' (' +
            key.map(quote).join(', ') +
            ')',
        );
      }
      const metrics = {};
      for (const key of [
        'publicCatalog',
        'publicCategory',
        'adminResources',
        'publicPage',
        'adminDraft',
      ]) {
        const result = await measure(client, on(queries[key], upgraded));
        assert.deepEqual(result.rows, original[key].rows);
        metrics[key] = result.summary;
      }
      const bytes = (await indexes(client, upgraded))
        .filter((row) => !row.unique)
        .reduce((sum, row) => sum + row.bytes, 0);
      emit(scenario + ' alternative ' + alternative.name, { bytes, metrics });
    } finally {
      await client.query('ROLLBACK TO SAVEPOINT compare_alternative');
      await client.query('RELEASE SAVEPOINT compare_alternative');
    }
  }
}

async function writeSample(client, table) {
  await client.query('SAVEPOINT synthetic_write');
  try {
    const mutations = {
      insert: `INSERT INTO TABLE_NAME (id, slug, title, description, status, category)
        SELECT 'write-' || n, 'write-' || lpad(n::text, 6, '0'), 'New ' || n,
               repeat('synthetic ', 12), 'published', 'guides' FROM generate_series(1, 2000) n`,
      update: `UPDATE TABLE_NAME SET title = title || ' changed', status = 'draft', category = 'backend'
        WHERE slug BETWEEN 'write-000001' AND 'write-002000'`,
      delete: `DELETE FROM TABLE_NAME WHERE slug BETWEEN 'write-000001' AND 'write-002000'`,
    };
    const samples = {};
    for (const [key, sql] of Object.entries(mutations)) {
      const result = await client.query(
        'EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON, TIMING OFF) ' + on(sql, table),
      );
      const report = result.rows[0]['QUERY PLAN'][0];
      const root = report.Plan;
      samples[key] = {
        milliseconds: report['Execution Time'],
        blocks: (root['Local Hit Blocks'] ?? 0) + (root['Local Read Blocks'] ?? 0),
      };
      const { rows } = await client.query(
        'SELECT count(*)::int AS count FROM ' +
          table +
          " WHERE slug BETWEEN 'write-000001' AND 'write-002000'" +
          (key === 'update'
            ? " AND status = 'draft' AND category = 'backend' AND title LIKE '% changed'"
            : ''),
      );
      assert.equal(rows[0].count, key === 'delete' ? 0 : 2000);
    }
    return samples;
  } finally {
    await client.query('ROLLBACK TO SAVEPOINT synthetic_write');
    await client.query('RELEASE SAVEPOINT synthetic_write');
  }
}

const median = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)];

async function writeComparison(client) {
  const measurements = { baseline: [], indexed: [] };
  for (let sample = 0; sample < 5; sample++) {
    // Alternate order to limit warm-cache bias; noisy timing is informational, not a CI gate.
    const order = sample % 2 ? ['indexed', 'baseline'] : ['baseline', 'indexed'];
    for (const variant of order)
      measurements[variant].push(
        await writeSample(client, variant === 'baseline' ? baseline : upgraded),
      );
  }
  for (const key of ['insert', 'update', 'delete']) {
    const summarize = (samples) => ({
      milliseconds: median(samples.map((sample) => sample[key].milliseconds)),
      localBlocks: median(samples.map((sample) => sample[key].blocks)),
    });
    emit('five-run median 2000 row ' + key, {
      baseline: summarize(measurements.baseline),
      indexed: summarize(measurements.indexed),
    });
  }
}

async function main() {
  const target = validateIndexReviewTarget(process.env.DATABASE_URL, process.env.NODE_ENV);
  const client = new pg.Client({ connectionString: target.url, connectionTimeoutMillis: 5000 });
  await client.connect();
  try {
    assert.equal(
      (await client.query('SELECT current_database() AS name')).rows[0].name,
      target.name,
    );
    const fresh = await indexes(client, 'public."Resource"');
    verifyIndexShape(fresh, { ...legacy, ...proposals });
    const ddl = (await readFile(migration, 'utf8'))
      .split('\n')
      .filter((line) => line && !line.startsWith('--'));
    const expected = [
      'BEGIN;',
      "SET LOCAL lock_timeout = '5s';",
      ...Object.entries(proposals).map(
        ([name, columns]) =>
          'CREATE INDEX ' + quote(name) + ' ON "Resource" (' + columns.map(quote).join(', ') + ');',
      ),
      'COMMIT;',
    ];
    assert.deepEqual(ddl, expected, 'Unexpected migration statements');
    await client.query('BEGIN');
    try {
      await client.query("SET LOCAL statement_timeout = '60s'");
      await client.query('SET LOCAL search_path TO pg_temp, public');
      for (const table of [baseline, upgraded]) {
        await client.query(
          'CREATE TEMP TABLE ' +
            table.replace('pg_temp.', '') +
            ' (LIKE public."Resource" INCLUDING ALL EXCLUDING INDEXES) ON COMMIT DROP',
        );
        await client.query('ALTER TABLE ' + table + ' ADD PRIMARY KEY (id), ADD UNIQUE (slug)');
        await client.query(
          on(
            fixture(
              "CASE WHEN n % 5 < 3 THEN 'published' WHEN n % 5 = 3 THEN 'draft' ELSE 'archived' END",
            ),
            table,
          ),
        );
        await client.query('ANALYZE ' + table);
        assert.equal((await indexes(client, table)).length, 2);
      }
      // Create the indexes through the migration on the populated temporary table.
      // Its BEGIN/COMMIT are represented by this outer transaction, always rolled back.
      assert.equal(
        (
          await client.query(
            `SELECT to_regclass('"Resource"') = to_regclass('pg_temp."Resource"') AS local`,
          )
        ).rows[0].local,
        true,
      );
      const rows = await snapshot(client, baseline);
      assert.equal(rows.length, 20000);
      assert.deepEqual(await snapshot(client, upgraded), rows);
      await client.query(ddl.slice(1, -1).join('\n'));
      assert.deepEqual(await snapshot(client, upgraded), rows);
      verifyIndexShape(await indexes(client, upgraded), { ...legacy, ...proposals });
      await client.query('ANALYZE ' + upgraded);
      const dense = await queryPair(client, 'dense');
      await compareAlternatives(client, 'dense', dense);
      const indexBytes = (await indexes(client, upgraded))
        .filter((row) => names.includes(row.name))
        .map((row) => ({ name: row.name, bytes: row.bytes }));
      emit('added index sizes', indexBytes);
      for (const [scenario, distribution] of [
        [
          'sparse',
          "CASE WHEN n % 53 = 0 THEN 'published' WHEN n % 2 = 0 THEN 'draft' ELSE 'archived' END",
        ],
        [
          'ultra-sparse',
          "CASE WHEN n % 199 = 0 THEN 'published' WHEN n % 2 = 0 THEN 'draft' ELSE 'archived' END",
        ],
      ]) {
        for (const table of [baseline, upgraded]) {
          await client.query('TRUNCATE TABLE ' + table);
          await client.query(on(fixture(distribution), table));
          await client.query('ANALYZE ' + table);
        }
        assert.deepEqual(await snapshot(client, upgraded), await snapshot(client, baseline));
        const results = await queryPair(client, scenario);
        await compareAlternatives(client, scenario, results);
        if (scenario === 'sparse') await writeComparison(client);
        assert.deepEqual(await snapshot(client, upgraded), await snapshot(client, baseline));
      }
      assert.deepEqual(await snapshot(client, upgraded), await snapshot(client, baseline));
    } finally {
      await client.query('ROLLBACK');
    }
  } finally {
    await client.end();
  }
}

try {
  await main();
} catch (error) {
  // No database URLs, private values or query parameters in diagnostics.
  console.error(
    'Resource index candidate failed: ' +
      (error instanceof assert.AssertionError
        ? error.message.split('\n')[0]
        : 'verify disposable migrated database'),
  );
  process.exitCode = 1;
}
