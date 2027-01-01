import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import pg from 'pg';

export function nodeSupported(raw) {
  const match = /^v?([0-9]+)\.([0-9]+)\.([0-9]+)$/.exec(raw);
  return !!match && Number(match[1]) === 22 && Number(match[2]) >= 13;
}
export function npmSupported(raw) {
  return /^(10|11)\.[0-9]+\.[0-9]+$/.test(raw);
}
export function postgresSupported(raw) {
  return /^17[0-9]{4}$/.test(raw);
}
export function disposableTarget(raw, nodeEnv) {
  try {
    const u = new URL(raw);
    if (
      nodeEnv !== 'production' &&
      u.protocol === 'postgresql:' &&
      ['127.0.0.1', '[::1]'].includes(u.hostname) &&
      u.port &&
      u.username &&
      u.password &&
      /^\/starter_[a-z]+_disposable_[a-z0-9_]+$/.test(u.pathname) &&
      !u.search &&
      !u.hash
    )
      return u;
  } catch {
    /* fixed diagnostic only */
  }
  return null;
}

async function run(args) {
  if (args.length && (args.length !== 1 || args[0] !== '--database'))
    throw new Error('Unknown diagnostics argument.');
  const nodeOk = nodeSupported(process.version);
  console.log('[starter-toolchain] Node 22.13+ on major 22: ' + (nodeOk ? 'OK' : 'unsupported'));
  const npm = spawnSync('npm', ['--version'], { encoding: 'utf8', timeout: 5000 });
  const npmOk = npm.status === 0 && npmSupported(npm.stdout.trim());
  console.log('[starter-toolchain] npm 10 or 11: ' + (npmOk ? 'OK' : 'unsupported or unavailable'));
  let pgOk = true;
  if (!args.length)
    console.log(
      '[starter-toolchain] PostgreSQL 17: not checked (use --database with a disposable loopback database).',
    );
  else {
    pgOk = false;
    const target = disposableTarget(process.env.DATABASE_URL, process.env.NODE_ENV);
    if (target) {
      const client = new pg.Client({
        connectionString: target.href,
        connectionTimeoutMillis: 5000,
        query_timeout: 5000,
      });
      try {
        await client.connect();
        const result = await client.query(
          "SELECT current_database() AS name, current_setting('server_version_num') AS version",
        );
        pgOk =
          result.rows[0]?.name === target.pathname.slice(1) &&
          postgresSupported(result.rows[0]?.version);
      } catch {
        /* never print host, user, URL, or server errors */
      } finally {
        try {
          await client.end();
        } catch {
          /* no sensitive output */
        }
      }
    }
    console.log(
      '[starter-toolchain] PostgreSQL 17 disposable database: ' +
        (pgOk ? 'OK' : 'unsupported, unreachable, or target refused'),
    );
  }
  if (!nodeOk || !npmOk || !pgOk) process.exitCode = 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2)).catch(() => {
    console.error(
      '[starter-toolchain] Diagnostics failed; use --database only for a dedicated disposable local target.',
    );
    process.exitCode = 1;
  });
}
