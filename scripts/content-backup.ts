import { randomUUID } from 'node:crypto';
import { open } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { parseResourceInput } from '../src/lib/resource-input';
import type { ResourceCategory } from '../src/lib/resource-category';

const maxBytes = 1024 * 1024;
const maxRows = 200;
const prefix = 'backup-fixture-';
const fields = ['slug', 'title', 'description', 'titleEn', 'descriptionEn', 'category'] as const;
type Resource = {
  slug: string;
  title: string;
  description: string;
  titleEn: string | null;
  descriptionEn: string | null;
  category: ResourceCategory;
};
type Backup = { version: 1; kind: 'starter-public-resource-fixture'; resources: Resource[] };

function invalid(): never {
  throw new Error('Invalid or oversized public-resource fixture.');
}
function exactKeys(value: unknown, expected: readonly string[]): value is Record<string, unknown> {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === expected.length &&
    expected.every((key) => Object.hasOwn(value, key))
  );
}

export function validateBackup(value: unknown): Backup {
  if (
    !exactKeys(value, ['version', 'kind', 'resources']) ||
    value.version !== 1 ||
    value.kind !== 'starter-public-resource-fixture' ||
    !Array.isArray(value.resources) ||
    value.resources.length > maxRows
  )
    invalid();
  const seen = new Set<string>();
  const resources = value.resources.map((row: unknown): Resource => {
    if (!exactKeys(row, fields)) invalid();
    const { slug, title, description, titleEn, descriptionEn, category } = row;
    if (
      typeof slug !== 'string' ||
      !slug.startsWith(prefix) ||
      seen.has(slug) ||
      typeof title !== 'string' ||
      typeof description !== 'string' ||
      typeof category !== 'string' ||
      !(
        (titleEn === null && descriptionEn === null) ||
        (typeof titleEn === 'string' &&
          typeof descriptionEn === 'string' &&
          titleEn.length > 0 &&
          descriptionEn.length > 0)
      )
    )
      invalid();
    const form = new URLSearchParams({
      intent: 'create',
      slug,
      title,
      description,
      titleEn: titleEn ?? '',
      descriptionEn: descriptionEn ?? '',
      category,
    });
    const result = parseResourceInput(form);
    if (
      !result.ok ||
      result.value.intent !== 'create' ||
      !result.value.category ||
      result.value.slug !== slug ||
      result.value.title !== title ||
      result.value.description !== description ||
      result.value.translation?.titleEn !== titleEn ||
      result.value.translation?.descriptionEn !== descriptionEn
    )
      invalid();
    seen.add(slug);
    return { slug, title, description, titleEn, descriptionEn, category: result.value.category };
  });
  resources.sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  const backup = {
    version: 1 as const,
    kind: 'starter-public-resource-fixture' as const,
    resources,
  };
  if (Buffer.byteLength(JSON.stringify(backup)) + 1 > maxBytes) invalid();
  return backup;
}

export function validateTarget(
  connectionString: string | undefined,
  nodeEnv = process.env.NODE_ENV,
) {
  let parsed: URL;
  try {
    parsed = new URL(connectionString ?? '');
  } catch {
    throw new Error('Disposable fixture database required.');
  }
  if (
    nodeEnv === 'production' ||
    parsed.protocol !== 'postgresql:' ||
    !['127.0.0.1', '[::1]'].includes(parsed.hostname) ||
    !parsed.username ||
    !parsed.port ||
    !/^\/starter_(?:audit|backup)_disposable_[a-z0-9_]+$/.test(parsed.pathname) ||
    parsed.search ||
    parsed.hash
  )
    throw new Error('Use a non-production numeric loopback disposable fixture database.');
  return { connectionString: connectionString!, name: parsed.pathname.slice(1) };
}

export async function readBackup(path: string): Promise<Backup> {
  const file = await open(path, 'r');
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > maxBytes) invalid();
    const chunks: Uint8Array[] = [];
    let size = 0;
    // Bound bytes actually read, even if the file grows after stat.
    for await (const chunk of file.createReadStream({ autoClose: false, highWaterMark: 16384 })) {
      size += chunk.length;
      if (size > maxBytes) invalid();
      chunks.push(chunk);
    }
    return validateBackup(
      JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))),
    );
  } finally {
    await file.close();
  }
}

const projection = 'slug, title, description, "titleEn", "descriptionEn", category';
async function withClient<T>(url: string | undefined, work: (client: pg.Client) => Promise<T>) {
  const target = validateTarget(url);
  const client = new pg.Client({
    connectionString: target.connectionString,
    connectionTimeoutMillis: 5000,
    statement_timeout: 10000,
  });
  await client.connect();
  try {
    if ((await client.query('SELECT current_database() AS name')).rows[0].name !== target.name)
      throw new Error('Database mismatch.');
    return await work(client);
  } finally {
    await client.end();
  }
}

export async function exportBackup(url: string | undefined) {
  return withClient(url, async (client) => {
    const rows = (
      await client.query(
        'SELECT ' +
          projection +
          ' FROM public."Resource" WHERE status = \'published\' AND slug LIKE $1 ORDER BY slug LIMIT $2',
        [prefix + '%', maxRows + 1],
      )
    ).rows;
    return validateBackup({ version: 1, kind: 'starter-public-resource-fixture', resources: rows });
  });
}

type Counts = { inserts: number; updates: number; unchanged: number };
export async function importBackup(
  url: string | undefined,
  value: unknown,
  apply = false,
): Promise<Counts> {
  // Validate all rows before opening a database connection.
  const backup = validateBackup(value);
  return withClient(url, async (client) => {
    await client.query(
      apply
        ? 'BEGIN ISOLATION LEVEL SERIALIZABLE'
        : 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY',
    );
    try {
      const counts = { inserts: 0, updates: 0, unchanged: 0 };
      for (const row of backup.resources) {
        const existing = (
          await client.query(
            'SELECT ' +
              projection +
              ', status FROM public."Resource" WHERE slug = $1' +
              (apply ? ' FOR UPDATE' : ''),
            [row.slug],
          )
        ).rows[0];
        const params = [
          row.slug,
          row.title,
          row.description,
          row.titleEn,
          row.descriptionEn,
          row.category,
        ];
        if (!existing) {
          counts.inserts++;
          if (apply)
            await client.query(
              'INSERT INTO public."Resource" (slug,title,description,"titleEn","descriptionEn",category,id,status) VALUES ($1,$2,$3,$4,$5,$6,$7,\'published\')',
              [...params, randomUUID()],
            );
        } else {
          // Never publish, overwrite or restore a hidden resource, even if it shares the fixture namespace.
          if (existing.status !== 'published')
            throw new Error('Fixture conflicts with non-public content.');
          if (fields.every((field) => existing[field] === row[field])) counts.unchanged++;
          else {
            counts.updates++;
            if (apply)
              await client.query(
                'UPDATE public."Resource" SET title=$2,description=$3,"titleEn"=$4,"descriptionEn"=$5,category=$6,revision=revision+1 WHERE slug=$1',
                params,
              );
          }
        }
      }
      await client.query('COMMIT');
      return counts;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    const url = process.env.DATABASE_URL;
    validateTarget(url);
    if (args.length === 1 && args[0] === 'export') {
      const json = JSON.stringify(await exportBackup(url));
      process.stdout.write(json + '\n');
    } else if (
      (args.length === 2 || (args.length === 3 && args[2] === '--apply')) &&
      args[0] === 'import'
    ) {
      const apply = args[2] === '--apply';
      const result = await importBackup(url, await readBackup(args[1]), apply);
      console.log(JSON.stringify({ mode: apply ? 'applied' : 'dry-run', ...result }));
    } else throw new Error('Use export or import FILE [--apply].');
  } catch {
    // No file paths/content, SQL errors, or connection string in CLI diagnostics.
    console.error(
      'Fixture backup failed. Check disposable database, fixture schema and command arguments.',
    );
    process.exitCode = 1;
  }
}
