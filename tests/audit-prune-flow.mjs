import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { spawnSync } from 'node:child_process';
import { validateAuditPruneTarget } from '../scripts/audit-prune.mjs';

const url = validateAuditPruneTarget(process.env.DATABASE_URL, process.env.NODE_ENV);
const pool = new pg.Pool({ connectionString: url, max: 1 });
const prefix = 'prune-fixture-' + randomBytes(12).toString('hex');
const old = prefix + '-old';
const recent = prefix + '-recent';
try {
  // A named disposable database must have no unrelated stale records.
  assert.equal(
    (
      await pool.query(
        'SELECT count(*)::int AS count FROM "AdminAudit" WHERE "occurredAt" < CURRENT_TIMESTAMP - INTERVAL \'90 days\'',
      )
    ).rows[0].count,
    0,
  );
  await pool.query(
    'INSERT INTO "AdminAudit" ("id", "action", "targetId", "occurredAt") VALUES ($1::text, \'product_deleted\', $1::text, CURRENT_TIMESTAMP - INTERVAL \'91 days\'), ($2::text, \'resource_archived\', $2::text, CURRENT_TIMESTAMP - INTERVAL \'89 days\')',
    [old, recent],
  );
  const records = async () =>
    (
      await pool.query('SELECT "id" FROM "AdminAudit" WHERE "id" = ANY($1::text[]) ORDER BY "id"', [
        [old, recent],
      ])
    ).rows.map((row) => row.id);
  const command = (...args) => {
    const result = spawnSync(process.execPath, ['scripts/audit-prune.mjs', ...args], {
      env: process.env,
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout;
  };
  assert.match(command(), /Would prune 1 audit records older than 90 days/);
  assert.deepEqual(await records(), [old, recent]);
  assert.match(command('--apply'), /Pruned 1 audit records older than 90 days/);
  assert.deepEqual(await records(), [recent]);
  assert.match(command('--apply'), /Pruned 0 audit records older than 90 days/);
  console.log(
    'Audit pruning: preview non-mutating, old record pruned, recent retained, repeated run idempotent.',
  );
} finally {
  await pool.query('DELETE FROM "AdminAudit" WHERE "id" = ANY($1::text[])', [[old, recent]]);
  await pool.end();
}
