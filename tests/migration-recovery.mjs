import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { cp, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import pg from 'pg';

const require = createRequire(import.meta.url);
const root = fileURLToPath(new URL('../', import.meta.url));
const cliPackage = require.resolve('prisma/package.json');
const cliEntry = path.resolve(path.dirname(cliPackage), require(cliPackage).bin.prisma);
const migrations = [
  '0001_init',
  '0002_product_admin',
  '0003_resource_translation',
  '0004_resource_revision',
  '0005_resource_publication',
  '0006_resource_category',
  '0007_admin_audit',
];

export function validateMigrationTarget(connectionString, nodeEnv) {
  let parsed;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error('Use a dedicated disposable PostgreSQL database on numeric loopback.');
  }
  if (
    nodeEnv === 'production' ||
    parsed.protocol !== 'postgresql:' ||
    !['127.0.0.1', '[::1]'].includes(parsed.hostname) ||
    !parsed.port ||
    !parsed.username ||
    !parsed.password ||
    !/^\/starter_(?:migration|audit)_disposable_[a-z0-9_]+$/.test(parsed.pathname) ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error('Use a dedicated disposable PostgreSQL database on numeric loopback.');
  }
  return parsed;
}

async function run() {
  // Never load the application's .env: only an explicit disposable target is accepted.
  const database = validateMigrationTarget(process.env.DATABASE_URL, process.env.NODE_ENV);
  const suffix = randomBytes(8).toString('hex');
  const schema = 'starter_migration_probe_' + suffix;
  const quotedSchema = '"' + schema + '"';
  const client = new pg.Client({ connectionString: database.href });
  let temp;
  let created = false;
  let connected = false;
  try {
    await client.connect();
    connected = true;
    const db = await client.query('SELECT current_database() AS name');
    assert.equal(db.rows[0].name, database.pathname.slice(1));
    await client.query('CREATE SCHEMA ' + quotedSchema);
    created = true;
    await client.query('SET search_path TO ' + quotedSchema);
    const namespace = await client.query('SELECT current_schema() AS name');
    assert.equal(namespace.rows[0].name, schema);

    // Copy only the seven exact checked-in migrations into an isolated CLI directory.
    // Never edit the real migration history or use an unmerged index migration.
    temp = await mkdtemp(path.join(root, '.migration-probe-'));
    const migrationPath = path.join(temp, 'migrations');
    await mkdir(migrationPath);
    await cp(
      path.join(root, 'prisma/migrations/migration_lock.toml'),
      path.join(migrationPath, 'migration_lock.toml'),
    );
    const config = path.join(temp, 'prisma.config.ts');
    await writeFile(
      config,
      "import { defineConfig } from 'prisma/config';\n" +
        'export default defineConfig({ schema: ' +
        JSON.stringify(path.join(root, 'prisma/schema.prisma')) +
        ', migrations: { path: ' +
        JSON.stringify(migrationPath) +
        ' }, datasource: { url: process.env.DATABASE_URL } });\n',
    );
    const stage = async (names) => {
      for (const name of names) {
        await cp(path.join(root, 'prisma/migrations', name), path.join(migrationPath, name), {
          recursive: true,
        });
      }
    };
    const scoped = new URL(database.href);
    scoped.searchParams.set('schema', schema);
    function prisma(args, expectedFailure) {
      const result = spawnSync(
        process.execPath,
        [cliEntry, 'migrate', ...args, '--config', config],
        {
          cwd: root,
          env: { ...process.env, DATABASE_URL: scoped.href },
          encoding: 'utf8',
          timeout: 90_000,
        },
      );
      // Never expose CLI output, which may contain connection information.
      const output = (result.stdout || '') + (result.stderr || '');
      assert.equal(result.error, undefined, 'Prisma CLI could not complete.');
      if (expectedFailure) {
        assert.notEqual(result.status, 0, 'Expected migration failure.');
        assert.ok(output.includes(expectedFailure), 'Unexpected migration failure code.');
      } else {
        assert.equal(result.status, 0, 'Prisma CLI did not complete successfully.');
      }
    }

    await stage(migrations.slice(0, 2));
    prisma(['deploy']);
    const resource = {
      id: 'old-resource',
      slug: 'old-resource',
      title: 'مورد قديم',
      description: 'محتوى عربي موجود قبل الترحيل',
    };
    await client.query('INSERT INTO "Resource" (id,slug,title,description) VALUES ($1,$2,$3,$4)', [
      resource.id,
      resource.slug,
      resource.title,
      resource.description,
    ]);
    await client.query(
      'INSERT INTO "Product" (id,name,description,"priceCents","updatedAt") VALUES ($1,$2,$3,$4,CURRENT_TIMESTAMP)',
      ['old-product', 'منتج قديم', 'اختبار اصطناعي', 12345],
    );
    const oldResource = async () =>
      (await client.query('SELECT id,slug,title,description FROM "Resource"')).rows;
    const oldProduct = async () => (await client.query('SELECT * FROM "Product"')).rows;
    const beforeProduct = await oldProduct();
    assert.deepEqual(await oldResource(), [resource]);

    // Inject a deliberately empty, synthetic column that clashes with the first
    // statement of the actual 0003 migration. No production data or SQL is modified.
    await client.query('ALTER TABLE "Resource" ADD COLUMN "titleEn" TEXT');
    await stage(migrations.slice(2));
    prisma(['deploy'], 'P3018');
    const history = async () =>
      (
        await client.query(
          'SELECT migration_name, finished_at IS NOT NULL AS finished, rolled_back_at IS NOT NULL AS rolled_back FROM "_prisma_migrations" ORDER BY started_at, id',
        )
      ).rows;
    const failed = (await history()).filter((row) => row.migration_name === migrations[2]);
    assert.deepEqual(failed, [
      { migration_name: migrations[2], finished: false, rolled_back: false },
    ]);
    prisma(['deploy'], 'P3009');
    assert.deepEqual(await oldResource(), [resource]);
    assert.deepEqual(await oldProduct(), beforeProduct);

    // Remove only our own empty synthetic obstruction, not an arbitrary user's column.
    const nonempty = await client.query(
      'SELECT count(*)::integer AS n FROM "Resource" WHERE "titleEn" IS NOT NULL',
    );
    assert.equal(nonempty.rows[0].n, 0);
    const existing = await client.query(
      'SELECT column_name FROM information_schema.columns WHERE table_schema=$1 AND table_name=$2 AND column_name IN ($3,$4) ORDER BY column_name',
      [schema, 'Resource', 'titleEn', 'descriptionEn'],
    );
    assert.deepEqual(existing.rows, [{ column_name: 'titleEn' }]);
    await client.query('ALTER TABLE "Resource" DROP COLUMN "titleEn"');
    prisma(['resolve', '--rolled-back', migrations[2]]);
    assert.deepEqual(
      (await history()).filter((row) => row.migration_name === migrations[2]),
      [{ migration_name: migrations[2], finished: false, rolled_back: true }],
    );
    prisma(['deploy']);
    prisma(['deploy']); // Repeated deploy must not rerun or change old rows.
    const successful = (await history()).filter((row) => row.finished && !row.rolled_back);
    assert.deepEqual(
      successful.map((row) => row.migration_name),
      migrations,
    );
    assert.equal((await history()).length, migrations.length + 1);
    assert.deepEqual(await oldResource(), [resource]);
    assert.deepEqual(await oldProduct(), beforeProduct);
    const updated = await client.query(
      'SELECT "titleEn","descriptionEn",revision,status,category FROM "Resource" WHERE id=$1',
      [resource.id],
    );
    assert.deepEqual(updated.rows, [
      { titleEn: null, descriptionEn: null, revision: 0, status: 'published', category: 'general' },
    ]);
    const audit = await client.query('SELECT count(*)::integer AS n FROM "AdminAudit"');
    assert.equal(audit.rows[0].n, 0);

    // This probes only the historical read projection, not an arbitrary old app:
    // schema rollback by dropping columns is neither needed nor demonstrated safe.
    await client.query(
      'UPDATE "Resource" SET "titleEn"=$1,"descriptionEn"=$2,revision=1,category=\'guides\' WHERE id=$3',
      ['Old resource', 'Synthetic translation', resource.id],
    );
    assert.deepEqual(await oldResource(), [resource]);
    assert.deepEqual(await oldProduct(), beforeProduct);
    const newContent = await client.query(
      'SELECT "titleEn","descriptionEn",revision,category FROM "Resource" WHERE id=$1',
      [resource.id],
    );
    assert.deepEqual(newContent.rows, [
      {
        titleEn: 'Old resource',
        descriptionEn: 'Synthetic translation',
        revision: 1,
        category: 'guides',
      },
    ]);
    console.log(
      'Migration recovery: historical rows preserved; seven exact migrations deployed; repeat deploy unchanged.',
    );
    console.log(
      'Migration recovery: real P3018/P3009 failures, rolled-back resolution, successful retry and historical read projection verified.',
    );
  } finally {
    try {
      if (created) {
        // Only the unique schema created by this invocation is cleaned up.
        await client.query('DROP SCHEMA ' + quotedSchema + ' CASCADE');
      }
    } finally {
      if (connected) await client.end();
      if (temp) await rm(temp, { recursive: true, force: true });
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch(() => {
    console.error(
      'Migration recovery probe failed; check disposable database permissions and CI step.',
    );
    process.exitCode = 1;
  });
}
