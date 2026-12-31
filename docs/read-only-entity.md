# Optional read-only entity: category summary

An additional public entity need not mean a new DB table. This example models a
small computed category-summary entity from the existing `Resource` table:
one record for each known category with its **published** count, including zero.

The real, typed example lives in
[`examples/read-only-category-summary.ts`](../examples/read-only-category-summary.ts).
It uses the existing Prisma connection, an explicit published-only database
predicate, a single grouped count query, and a bounded output projection of
four known categories. No resource ID, slug, text, draft/archived row, product,
admin/session/audit information or user-provided query is returned. No migration,
seed change, mutation handler or new route is included in the shipped template.

## Opt in only after reviewing the data classification

If category totals are appropriate for public disclosure in your own project,
create `src/app/api/category-summary/route.ts` with:

```ts
import { getCategorySummary } from '../../../../examples/read-only-category-summary';
export const dynamic = 'force-dynamic';
export const GET = getCategorySummary;
```

Use a server-only route; never import database code into client UI. There is no
POST/PUT/PATCH/DELETE handler. If the entity includes nonpublic data, stop: this
public pattern is not appropriate without an independently reviewed
authorization policy. The original API remains unchanged. The example returns
JSON with the shape `{ categories: [{category, publishedCount}, ...] }`, a
fixed-size list in vocabulary order, a no-store header and a generic 503
response on a failed read. This is not a materialized table or new deployed
endpoint, and it does not estimate query performance for production.

## Verify before enabling

`npm test` covers the response projection, ordering, absent categories, cache
policy and redacted error. The existing CI catalog-fixtures test invokes the
actual example handler in a fresh migrated PostgreSQL DB via a separate
TypeScript subprocess, first empty and then with 13 published guide fixtures,
two published seed resources and draft/archived decoys. It checks exact counts,
unchanged snapshots and that the shipped app still returns 404 for
`/api/category-summary` (not silently installed). The CI job authorizes only its
new named disposable fixture DB. This tests the implementation, not an enabled
network route; if opting in, additionally test the built Next.js GET endpoint
and unsupported methods in a disposable copy of your project.
