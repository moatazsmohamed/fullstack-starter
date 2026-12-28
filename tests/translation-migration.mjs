import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';

export async function verifyTranslationMigration() {
  const databaseUrl = process.env.DATABASE_URL;
  assert.ok(databaseUrl, 'DATABASE_URL is required for migration proof');
  const parsed = new URL(databaseUrl);
  assert.equal(parsed.protocol, 'postgresql:');
  assert.ok(
    ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname),
    'Migration proof requires loopback disposable database',
  );
  // A random schema inside a transaction guarantees no public-table mutation.
  const schema = 'translation_probe_' + randomBytes(8).toString('hex');
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query('CREATE SCHEMA "' + schema + '"');
    await client.query('SET LOCAL search_path TO "' + schema + '"');
    await client.query(
      await readFile(
        new URL('../prisma/migrations/0001_init/migration.sql', import.meta.url),
        'utf8',
      ),
    );
    const row = ['legacy-arabic', 'legacy-arabic', 'عنوان قديم', 'وصف عربي موجود قبل الترحيل'];
    await client.query(
      'INSERT INTO "Resource" (id,slug,title,description) VALUES ($1,$2,$3,$4)',
      row,
    );
    const before = (await client.query('SELECT id,slug,title,description FROM "Resource"')).rows;
    await client.query(
      await readFile(
        new URL('../prisma/migrations/0003_resource_translation/migration.sql', import.meta.url),
        'utf8',
      ),
    );
    const after = (await client.query('SELECT id,slug,title,description FROM "Resource"')).rows;
    assert.deepEqual(after, before, 'migration preserves Arabic row byte-for-byte');
    assert.deepEqual(
      (await client.query('SELECT "titleEn","descriptionEn" FROM "Resource"')).rows,
      [{ titleEn: null, descriptionEn: null }],
    );
    await client.query('SAVEPOINT incomplete_translation');
    await assert.rejects(
      client.query('UPDATE "Resource" SET "titleEn"=$1 WHERE id=$2', ['Partial', 'legacy-arabic']),
      { code: '23514' },
    );
    await client.query('ROLLBACK TO SAVEPOINT incomplete_translation');
    await client.query('UPDATE "Resource" SET "titleEn"=$1,"descriptionEn"=$2 WHERE id=$3', [
      'English title',
      'English body',
      'legacy-arabic',
    ]);
    assert.deepEqual(
      (await client.query('SELECT id,slug,title,description FROM "Resource"')).rows,
      before,
    );
    await client.query(
      await readFile(
        new URL('../prisma/migrations/0004_resource_revision/migration.sql', import.meta.url),
        'utf8',
      ),
    );
    assert.deepEqual(
      (await client.query('SELECT id,slug,title,description FROM "Resource"')).rows,
      before,
    );
    assert.deepEqual(
      (await client.query('SELECT revision, "titleEn", "descriptionEn" FROM "Resource"')).rows,
      [{ revision: 0, titleEn: 'English title', descriptionEn: 'English body' }],
    );
    await client.query(
      await readFile(
        new URL('../prisma/migrations/0005_resource_publication/migration.sql', import.meta.url),
        'utf8',
      ),
    );
    assert.deepEqual(
      (await client.query('SELECT id,slug,title,description FROM "Resource"')).rows,
      before,
    );
    assert.deepEqual(
      (await client.query('SELECT status,revision,"titleEn","descriptionEn" FROM "Resource"')).rows,
      [
        {
          status: 'published',
          revision: 0,
          titleEn: 'English title',
          descriptionEn: 'English body',
        },
      ],
    );
    const beforeCategory = (await client.query('SELECT * FROM "Resource"')).rows;
    await client.query(
      await readFile(
        new URL('../prisma/migrations/0006_resource_category/migration.sql', import.meta.url),
        'utf8',
      ),
    );
    const afterCategory = (await client.query('SELECT * FROM "Resource"')).rows;
    assert.deepEqual(
      afterCategory.map((record) =>
        Object.fromEntries(Object.entries(record).filter(([key]) => key !== 'category')),
      ),
      beforeCategory,
    );
    assert.equal(afterCategory[0].category, 'general');
    await client.query('SAVEPOINT invalid_category');
    await assert.rejects(client.query('UPDATE "Resource" SET category = $1', ['made-up']), {
      code: '22P02',
    });
    await client.query('ROLLBACK TO SAVEPOINT invalid_category');
    await client.query('UPDATE "Resource" SET category = $1', ['frontend']);
    assert.equal(
      (await client.query('SELECT category FROM "Resource"')).rows[0].category,
      'frontend',
    );
    console.log(
      'Category migration proof passed: existing rows retain every field and default to general; invalid enum keys rejected.',
    );
    console.log(
      'Translation and revision migration proof passed: legacy Arabic record and authored pair preserved, partial pair rejected, existing revision starts at zero.',
    );
  } finally {
    try {
      await client.query('ROLLBACK');
    } finally {
      await client.end();
    }
  }
}
