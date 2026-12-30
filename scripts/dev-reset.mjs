// Reset by replacement: never point migration/seed at a caller-supplied database.
import { randomBytes } from 'node:crypto';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import pg from 'pg';

const root = fileURLToPath(new URL('../', import.meta.url));
export function resetPort(args, nodeEnv) {
  if (
    nodeEnv === 'production' ||
    args.length !== 3 ||
    args[0] !== '--fresh-disposable' ||
    args[1] !== '--port' ||
    !/^[0-9]{4,5}$/.test(args[2]) ||
    Number(args[2]) < 1024 ||
    Number(args[2]) > 65535
  )
    throw new Error('Use --fresh-disposable --port PORT (1024–65535) in development.');
  return Number(args[2]);
}

function child(command, args, env) {
  const result = spawnSync(command, args, { cwd: root, env, encoding: 'utf8', timeout: 180_000 });
  // Do not echo errors or child output: they may contain generated credentials.
  if (result.status !== 0) throw new Error('Local disposable setup failed.');
}

async function run(args) {
  const port = resetPort(args, process.env.NODE_ENV);
  const id = randomBytes(12).toString('hex');
  const project = 'starter-reset-' + id;
  const db = 'starter_audit_disposable_' + id;
  const password = randomBytes(32).toString('hex');
  const connectionString = 'postgresql://app:' + password + '@127.0.0.1:' + port + '/' + db;
  const values = {
    COMPOSE_PROJECT_NAME: project,
    POSTGRES_USER: 'app',
    POSTGRES_DB: db,
    POSTGRES_HOST: '127.0.0.1',
    POSTGRES_PORT: String(port),
    POSTGRES_PASSWORD: password,
    DATABASE_URL: connectionString,
    SMOKE_HOST: '127.0.0.1',
    ADMIN_PASSWORD: '',
    ADMIN_ORIGIN: '',
    PUBLIC_SITE_URL: '',
  };
  // The new environment is separate from .env and never overwrites existing settings.
  const folder = await mkdtemp(path.join(root, '.starter-reset-'));
  const file = path.join(folder, '.env');
  await writeFile(
    file,
    Object.entries(values)
      .map(([k, v]) => k + '=' + v)
      .join('\n') + '\n',
    { mode: 0o600, flag: 'wx' },
  );
  // Ignore caller's Compose and Docker context overrides. Use only a local Unix socket.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !/^(COMPOSE_|DOCKER_|PG)/.test(k)),
  );
  Object.assign(env, values, { NODE_ENV: 'development' });
  console.log('[starter-reset] New private environment: ' + path.relative(root, file));
  // A random project plus explicit Compose file and env file isolates the volume. No down/reset/drop
  // is ever issued by this command, even if a step fails. A conflicting port causes setup to fail.
  child(
    'docker',
    [
      '--host',
      'unix:///var/run/docker.sock',
      'compose',
      '-f',
      'compose.yaml',
      '--env-file',
      file,
      '-p',
      project,
      'up',
      '-d',
      '--wait',
      'db',
    ],
    env,
  );
  const client = new pg.Client({
    connectionString,
    connectionTimeoutMillis: 5000,
    query_timeout: 5000,
  });
  try {
    await client.connect();
    const target = await client.query(
      "SELECT current_database() AS name, current_setting('server_version_num') AS version",
    );
    if (target.rows[0]?.name !== db || !/^17[0-9]{4}$/.test(target.rows[0].version))
      throw new Error('Unexpected database identity.');
    const count = await client.query(
      "SELECT count(*)::integer AS n FROM information_schema.tables WHERE table_schema='public'",
    );
    if (count.rows[0].n !== 0) throw new Error('New database is not empty; refused.');
  } finally {
    await client.end();
  }
  child('npm', ['run', 'setup'], env);
  console.log(
    '[starter-reset] Fresh sample database ready. Existing databases and volumes have not been removed or reset.',
  );
  console.log(
    '[starter-reset] Source that private environment in a new terminal to use it; see docs/dev-reset.md.',
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run(process.argv.slice(2)).catch(() => {
    console.error(
      '[starter-reset] Refused or failed. Use --fresh-disposable --port PORT in development with a local Docker engine. No database deletion was attempted.',
    );
    process.exitCode = 1;
  });
}
