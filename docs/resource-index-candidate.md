# Resource ordered-list index candidate (#65)

**Review only.** This candidate must remain unmerged until a separate approval. It has not been
applied to any production or shared database. The application SQL and API response shapes do not
change. The migration adds one B-tree index:

`Resource_title_slug_status_category_idx` on `Resource(title, slug, status, category)`.

The leading title/slug keys are the identical deterministic ordering in public catalog and
admin list queries. The trailing status/category keys let PostgreSQL filter index entries before
fetching table rows. This preserves the ordering even without a status/category filter. The
original primary and unique slug keys remain; no extension, text-search index or API changes.
Leading-wildcard substring searches still require filtering, and the publication count did not
improve in these tests. An equally ordered list with different data distribution is not guaranteed
to use this index.

## Reproduction and safeguards

Use a **fresh, dedicated, numeric-loopback** PostgreSQL 17 database named
`starter_index_disposable_*` (CI uses its own disposable audit database) and the repository's
existing development setup. Configure this test database first. Never point these commands at
an application or shared database.

After `npm ci` and migration setup against the isolated target, run:

```bash
node tests/resource-index-migration.mjs
```

The test checks actual migrated index definitions, generates 20,000 synthetic rows in each of
two session-temporary copies of the schema, and applies the migration DDL to one populated
copy. All rows and ordered query results must match. It repeats the comparison for 60%, 1.9%
and 0.5% published rows, and requires material gains for public, category and admin first pages
(20% lower planner cost and observed local-block accesses). It measures two-index hybrids and the
three-index alternative without keeping them. Write tests insert, update and delete 2,000
synthetic rows and report five-run medians, alternating order. Each trial and the outer
transaction roll back. No public-table records are read or changed by the benchmark. Fresh
migration setup itself uses only empty/fixture-only tables.

## Measured read behavior (PostgreSQL 17.12, synthetic fixture)

| Workload / query                    | Baseline blocks | Compact blocks | Compact cost | Three-key blocks |
| ----------------------------------- | --------------- | -------------- | ------------ | ---------------- |
| 60% published / catalog first page  | 910             | 14             | 4.67         | 14               |
| 60% / category first page           | 910             | 14             | 17.60        | 14               |
| 60% / admin first page              | 910             | 14             | 2.94         | 14               |
| 60% / published page with offset 24 | 910             | 38             | 13.43        | 38               |
| 1.9% / catalog first page           | 910             | 19             | 66.70        | 14               |
| 1.9% / category first page          | 910             | 34             | 162.74       | 15               |
| 1.9% / admin first page             | 910             | 14             | 3.03         | 14               |
| 0.5% / catalog first page           | 910             | 35             | 149.32       | 14               |
| 0.5% / category first page          | 910             | 96             | 490.33       | 15               |
| 0.5% / admin first page             | 910             | 14             | 3.03         | 14               |
| Exact slug lookup (all scenarios)   | 3               | 3              | 8.31         | Not compared     |

### Why one rather than three

On the dense populated table, the compact index is 1,187,840 bytes (~1.13 MiB); the three narrow
keys consume 3,203,072 bytes (~3.05 MiB). One is 63% smaller. Adding the status-leading or
status-and-category-leading key increases combined index space to 2,195,456 or 2,375,680 bytes,
respectively. In the sparse workload, compact plus status reads 14/44/14 blocks for public,
category and admin; compact plus category reads 19/15/14. The planner can select an index that
is more expensive in observed blocks (e.g. dense category: compact plus status read 50 blocks
rather than the compact-only 14).

All three narrow keys had individual benefit when the other two remained in an earlier sparse
test. However, **one compact key already delivers material benefit for every target list across
all three distributions.** It uses less space and has less index maintenance than the three
separate structures. The three-key approach can improve very sparse selective reads further,
particularly category read blocks, so it remains a measured alternative rather than a default
template choice. Use representative staging workload data to justify additional indexes.
Partial publication-only indexes were not tested, do not cover unfiltered/admin-status workloads,
and may require separate evaluation of parameterized queries and schema tooling.

## Measured write tradeoff (5-run medians, 2,000 rows per operation)

| Operation             | Baseline ms | Compact ms | Baseline blocks | Compact blocks |
| --------------------- | ----------- | ---------- | --------------- | -------------- |
| Insert                | 13.788      | 18.338     | 16455           | 20455          |
| Update indexed fields | 18.356      | 20.850     | 18280           | 22280          |
| Delete                | 1.250       | 1.378      | 6017            | 6017           |

In the earlier separate three-narrow-index run, median insert/update were 16.859→29.521 ms
(+75%) and 18.361→28.832 ms (+57%). In the compact run they were +33% and +14% relative to
that run's baseline. These are local observations on temporary tables, not production estimates
or a controlled direct latency comparison between the separate runs. The write cost is still
nonzero.

Timing includes table and index accesses on temporary tables, which have different cache and WAL
behavior from durable tables. Savepoint rollback can leave dead tuples and later trials can reuse
pages. The test therefore gates correctness and material read-plan benefit, not absolute write
latency. Production traffic mix, data distribution, collation, index bloat and concurrent writes
are not measured.

## Review and deployment constraints

The migration uses a transaction and a five-second lock timeout. Ordinary index creation can
block application writes while it builds; no online or lock-free deployment is claimed. Before
any separately approved production rollout, review a representative staging dataset, index size
limits for any manually imported title/slug values (the app bounds them), write load, migration
recovery and a maintenance window. If the extra write cost is unacceptable, do not deploy.
No automatic rollout, rollback migration, force merge, or production operation is part of this
review.
