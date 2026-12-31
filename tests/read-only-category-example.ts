// Run by catalog-fixtures.mjs on the newly created CI-only database.
// No writes, secrets, real rows or public deployment.
import assert from 'node:assert/strict';
import { getPrisma } from '../src/lib/db';
import { getCategorySummary } from '../examples/read-only-category-summary';

const target = new URL(process.env.DATABASE_URL ?? '');
assert.ok(
  process.env.GITHUB_ACTIONS === 'true' &&
    process.env.STARTER_FIXTURE_TEST === '1' &&
    target.protocol === 'postgresql:' &&
    target.hostname === '127.0.0.1' &&
    /^\/starter_catalog_disposable_[a-f0-9]{24}$/.test(target.pathname) &&
    !target.search &&
    !target.hash,
  'Optional example must use the owned disposable catalog fixture.',
);
const scenario = process.argv[2];
assert.ok(scenario === 'empty' || scenario === 'populated');
const db = getPrisma();
try {
  const before = await db.resource.findMany({ orderBy: { id: 'asc' } });
  const response = await getCategorySummary();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const body = await response.json();
  // Expected independently of the query implementation. The populated fixture is
  // checked by its creator: 13 guides + two seed rows, archived/draft decoys.
  const expected = { general: 0, guides: 0, frontend: 0, backend: 0 };
  if (scenario === 'populated') {
    expected.guides = 13;
    expected.frontend = 1;
    expected.backend = 1;
  }
  assert.deepEqual(body, {
    categories: Object.entries(expected).map(([category, publishedCount]) => ({
      category,
      publishedCount,
    })),
  });
  assert.deepEqual(await db.resource.findMany({ orderBy: { id: 'asc' } }), before);
  console.log(
    'Optional category example (' +
      scenario +
      '): actual Prisma/PostgreSQL GET projection and unchanged rows verified.',
  );
} finally {
  await db.$disconnect();
}
