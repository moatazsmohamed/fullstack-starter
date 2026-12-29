import 'dotenv/config';
import pg from 'pg';
import { pathToFileURL } from 'node:url';

// This example is intentionally limited to explicitly named disposable local databases.
// No external hosts, query-string connection overrides, Unix sockets or production mode.
export function validateAuditPruneTarget(connectionString, nodeEnv) {
  let parsed;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error('A disposable loopback PostgreSQL DATABASE_URL is required');
  }
  if (
    nodeEnv === 'production' ||
    parsed.protocol !== 'postgresql:' ||
    !['127.0.0.1', '[::1]'].includes(parsed.hostname) ||
    !/^\/starter_audit_disposable_[a-z0-9_]+$/.test(parsed.pathname) ||
    parsed.search ||
    parsed.hash
  )
    throw new Error('Audit pruning requires a non-production numeric loopback disposable database');
  return connectionString;
}

export const RETENTION_DAYS = 90;

export async function pruneAudit(
  connectionString,
  { apply = false, nodeEnv = process.env.NODE_ENV } = {},
) {
  validateAuditPruneTarget(connectionString, nodeEnv);
  const pool = new pg.Pool({ connectionString, max: 1 });
  try {
    const predicate = '"occurredAt" < CURRENT_TIMESTAMP - ($1::integer * INTERVAL \'1 day\')';
    if (apply) {
      const result = await pool.query('DELETE FROM "AdminAudit" WHERE ' + predicate, [
        RETENTION_DAYS,
      ]);
      return result.rowCount;
    }
    const result = await pool.query(
      'SELECT count(*)::int AS count FROM "AdminAudit" WHERE ' + predicate,
      [RETENTION_DAYS],
    );
    return result.rows[0].count;
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    if (args.length > 1 || (args.length === 1 && args[0] !== '--apply'))
      throw new Error('Use no arguments (preview) or --apply');
    const apply = args[0] === '--apply';
    const count = await pruneAudit(process.env.DATABASE_URL, {
      apply,
      nodeEnv: process.env.NODE_ENV,
    });
    console.log(
      `${apply ? 'Pruned' : 'Would prune'} ${count} audit records older than ${RETENTION_DAYS} days.`,
    );
  } catch {
    // Database errors may contain a connection string or credentials.
    console.error(
      'Audit prune failed. Check the disposable database configuration, migration and arguments.',
    );
    process.exitCode = 1;
  }
}
