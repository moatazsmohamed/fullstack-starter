# Core coverage and local performance baseline

## Native coverage

The ordinary `npm test` suite remains the broad correctness gate. The native
Node coverage gate deliberately measures only three untransformed leaf source
modules: multilingual controls and truncation, closed category vocabulary, and
publication state transitions. It is not a whole-app coverage metric: routes,
DB IO, generated Prisma, browser behavior and unrelated modules are excluded.
Run from the checkout on supported Node 22 with:

```sh
node --experimental-strip-types --experimental-test-coverage \
  --test-coverage-include=src/lib/input-text.ts \
  --test-coverage-include=src/lib/resource-category.ts \
  --test-coverage-include=src/lib/resource-status.ts \
  --test-coverage-lines=95 --test-coverage-branches=90 \
  --test-coverage-functions=100 --test tests/coverage-core.mjs
```

All three files are imported by the native tests. Coverage comes from the actual
source execution and asserts behaviors, not just invocations. CI fails below 95%
line, 90% branch, or 100% function coverage. Lowering a threshold or excluding a
file requires explicit justification; expand scope only when a defensible
source-mapped metric is available. Existing integration tests remain required.

## Initial route bundle

Use the disposable DB/newcomer procedure in [quickstart](quickstart.md). On Node
22, after `npm ci`, `npm run setup` and `npm run build`, run
`npx playwright install chromium` and `npm run test:browser`. The isolated
browser smoke uses fresh AR/EN contexts, service workers disabled, a local-only
proxy and no external requests. Before interaction, it prints an
`[initial-route bundle]` JSON line per locale, with unique same-origin completed
Next static JS/CSS files and decoded, encoded and transferred bytes. It includes
load-time CSS and JS, not server-side code, HTML, font/image bytes, later
client navigation or chunks loaded after the snapshot; this is not a Lighthouse
score. Transferred includes response overhead; encoded bytes are the actual
browser-reported compressed payload, not a hypothetical gzip. Document TTFB
and load timings are indicative local single observations, not SLA.

Compare the two locales independently, on the same Node/Chromium version and
machine, using a fresh context each run. Re-run three times; compare bytes
first and then timing medians. Inspect larger chunks in DevTools Network before
optimizing. No production URL, third-party service, or production DB is used.

## Large catalog profiling

The existing CI-only catalog integration fixture now uses its newly created
randomly named disposable PostgreSQL 17 database after normal regression tests.
It adds 30,000 deterministic synthetic resources: 24,000 public, 6,000 draft;
24 public matches exist for a translated-only sparse search. No schema/index
change is proposed or applied. The CI job automatically discards the disposable
service volume. Never point this test at real data or use a production URL.

The profile prints `[catalog-profile]` JSON for broad page one, page 1000, and
sparse translated search, including separate count/list actual EXPLAIN ANALYZE
execution time, shared buffer blocks, node types and sort method. It uses SQL
mirroring the English discovery query for non-example search terms (not an
intercepted Prisma trace), asserts exact matching counts, and navigates the real
built English page three times per case to verify displayed count and ordered
six slugs. Browser median includes HTTP, rendering and assertion overhead and
is not a server-only measure. PostgreSQL buffers are shared hit plus read
blocks, not disk-only I/O. Statistics are refreshed before measuring; no
artificial cache flushing or fixed timing threshold.

Inspect count and list separately: broad contains predicates may scan every
published row for exact totals; deep OFFSET may sort/visit substantially more
rows than page one; sparse English search compares both original and translated
text fields. A candidate optimization should preserve literal wildcard,
translation fallback, ordering, hidden rows and exact counts. Evaluate any
candidate against identical fixture cases with before/after buffer, timing and
correctness evidence; index #65 remains a test-only unmerged proposal. Do not
add extensions, indexes or paging contract changes on the basis of timing
noise alone. CI logs hold the measured machine-specific baseline; compare
results from the same runner class rather than treating timings as promises.

### Deep-page experiment

Deep page numbers (100 and higher after clamping) now sort narrow slug/title
keys before reading the full row for each of at most six selected slugs.
Near pages keep the single list query. Count, key selection and hydration
run in a PostgreSQL repeatable-read transaction so a simultaneous
publication, edit or archive cannot change the page within one result.
Ordering is the original DB title/slug order, not locale-dependent
JavaScript sorting. The old API query remains unchanged.

The same synthetic fixture prints the original wide-row list plan alongside
the narrow-key and hydration plans, including shared and temporary buffer
blocks, execution time and sort algorithms. The old and proposed list results
must match every field and order, with reduced temp-block use when the old
deep sort spills. The actual app's deep Arabic/English routes additionally
exercise category filtering, literal percent/underscore/backslash, clamping,
translated-only matches and the exact English sample fallback. This is a
same-fixture mirrored-query comparison; it is not traced Prisma SQL, a
production benchmark, or a claim that every search becomes faster. The
exact count still scans matches. Narrow hydration adds a round trip on
deep pages and snapshot transactions add overhead on near pages.
