# Database migration and recovery

This guide separates application rollback from database recovery. Prisma's migration history describes what happened; it is not a backup. The existing migrations 0001–0007 are additive, but that alone does not make an older application safe against newer data and permissions.

## Before a planned upgrade

- Verify that the target, credentials, deployed app version and intended migration sequence are correct. Test a copy with synthetic or appropriately sanitized records.
- Confirm the backup and restore procedure with the database owner before deployment (including recovery time, access restrictions and point-in-time recovery if provided). A backup that has not been restored and validated is not evidence of recoverability.
- Check the reviewed migration SQL for locks, constraints, data rewrites, and backward compatibility. Plan a maintenance window where needed. Deploy the checked-in SQL with `npm run db:deploy`; use `npm run db:migrate` only in development.
- Verify migration status, application health and data invariants before reopening writes. Do not seed production merely because setup uses the seed command for demos.

## Recover without resetting the database

If a deployment fails, halt the release and avoid additional writes until its effect is understood. Preserve the last known working release and backups. Inspect the failed migration and its actual database effects (including partial statements, constraints, rows and the migration journal) through the approved database administration process. Prisma's failed migration state blocks subsequent deploys.

Choose an approved forward fix or recovery. If the failed migration has been safely reverted or proved to have made no changes, use `prisma migrate resolve --rolled-back MIGRATION_NAME` with the authorized migration configuration, then rerun the reviewed deployment. This changes the journal; it does **not** undo SQL. If the intended changes are already present and independently verified, `--applied` may be an alternative after explicit operator review; that path is not exercised by this probe.

Never use `migrate reset`, drop an existing database, mark an unverified migration applied, or blindly remove a conflicting production column. Restore into a new isolated target and validate before any approved cutover if repair cannot be shown to be safe. An application-only rollback can retain the additive schema, but only after reviewing old application behavior against current data (especially draft/archived visibility, authorization and resource revisions). A compatible SQL projection alone does not establish that the full historical application is safe.

## Reproducible synthetic failure drill

Use a newly provisioned PostgreSQL 17 database on numeric loopback with an explicit port, dedicated credentials and a disposable name matching `starter_migration_disposable_*` or `starter_audit_disposable_*`. No query overrides, tunnels, shared/production database or real records. A database name is a safety guard, not proof the target is disposable. See [local quickstart](quickstart.md) for provisioning; run with its exported local environment.

```sh
npm run test:migration-recovery
```

The probe creates a randomly named schema and copies the exact checked-in migration directories 0001–0007 into a temporary CLI workspace. It applies 0001–0002 with actual Prisma deploy, inserts a synthetic Arabic resource and product, and intentionally creates an empty synthetic column that collides with the first statement of 0003. It checks actual P3018 failure, P3009 refusal to deploy with an unresolved failure, and preservation of both old rows. After verifying the conflicting column is empty and no second translation column exists, it removes only its own synthetic obstruction, marks that failed attempt rolled back, deploys all seven migrations and repeats deploy. It checks the old rows, the new defaults, the audit table, and that the four-column historical read projection still works after adding new translated content.

The probe removes only the random schema and temporary migration workspace it created. It never alters the repository's migrations, application schema, production data, the default schema, or unmerged candidate migrations. It does not simulate every production failure, recover a backup, verify a full historical application rollback, or promise zero downtime. CI runs the actual PostgreSQL/Prisma drill. The unit guard tests refuse remote hosts, production, query overrides and non-disposable names.
