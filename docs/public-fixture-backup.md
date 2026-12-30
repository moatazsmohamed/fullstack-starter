# Public resource fixture backup and restore

This **local developer exercise** is not an application or production backup service. It supports synthetic published resources with slugs starting `backup-fixture-`, and excludes all ordinary catalog entries, draft/archived resources, products (admin-only), IDs, revisions, admin sessions, audit records and credentials. Never use it with customer data or a database tunnel. A database name is a guard, not proof that its contents are disposable.

Use a fresh migrated PostgreSQL test database named `starter_backup_disposable_<suffix>` (CI uses `starter_audit_disposable_ci`), assign a dedicated disposable database user and set `DATABASE_URL` explicitly in the shell. Only numeric IPv4/IPv6 loopback, an explicit port, a user, no query overrides and non-production mode are accepted. The script does not load the application's .env automatically. Seed synthetic resources in the declared namespace with the existing admin workflow or fixture tests.

```sh
npm run --silent db:fixture-backup -- export > public-fixture.json
npm run --silent db:fixture-backup -- import public-fixture.json
# On the disposable DB only, after reviewing the dry-run counts:
npm run --silent db:fixture-backup -- import public-fixture.json --apply
```

Format v1, UTF-8 JSON, at most 200 records and 1 MiB including the exported newline. Export uses an explicit column list, deterministic slug order and application input validation. The document must contain exactly these fields; each record's slug must be unique, normalized and in the fixture namespace. English title/description are both non-empty or both null. The category enum is general/guides/frontend/backend. The same title/description/slug constraints as admin apply, including character bounds, controls and whitespace normalization. No other properties are accepted.

```json
{
  "version": 1,
  "kind": "starter-public-resource-fixture",
  "resources": [
    {
      "slug": "backup-fixture-guide",
      "title": "دليل",
      "description": "مثال تجريبي",
      "titleEn": "Guide",
      "descriptionEn": "Synthetic example",
      "category": "guides"
    }
  ]
}
```

Import defaults to a database-enforced read-only preview, emitting only insert, update and unchanged counts. Preview does not reserve the rows; apply revalidates and recalculates inside a serializable transaction. Apply only creates synthetic published records or updates changed published records in place by slug; unchanged rows keep revisions, changed rows increment revision, and existing IDs are preserved. It never deletes or changes publication state. Conflicts with drafts/archives or any DB error abort the entire transaction, and concurrent transaction failures are not automatically retried. No migration, dependency or production configuration changes are needed. Diagnostics do not print database errors or fixture values. Do not redirect to an existing file you need to preserve.

CI runs the actual CLI against disposable PostgreSQL with synthetic published, draft and archived rows, verifies projected export, validates dry-run non-mutation, checks insert/update/idempotency, tests aborted transaction after earlier writes, and removes only the generated fixture keys. For real backups use your organization's approved database backup/recovery tools, access controls and restoration procedures.
