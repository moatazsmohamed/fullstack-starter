# Hosting and staging rehearsal

The starter needs a Node.js 22.13+ (major 22) server able to reach PostgreSQL 17.
This is a Next.js server application, not a static export; the catalog, API and
admin request database access at runtime. These instructions describe a test
environment only. Do not connect production databases, existing deployment
projects or real admin accounts. This repository does not deploy to a provider
automatically.

## Build and start the test environment

Follow the [isolated quickstart](quickstart.md) for a new private, numeric-loopback
PostgreSQL instance. Use a separate database and server-only configuration per
environment. The commands below are the standard hosting lifecycle; the
rehearsal uses the already built app with a separate freshly created database
and the same migration/start commands:

```sh
npm ci
npm run db:generate
npm run env:check
npm run db:deploy
npm run build
npm run start -- --hostname 127.0.0.1 --port 3000
```

Use the generated test database URL in the server environment, not in the public
bundle. Set `PUBLIC_SITE_URL=http://127.0.0.1:3000` before starting the server
so canonical robots and sitemap point to the actual test origin. Leave both
`ADMIN_PASSWORD` and `ADMIN_ORIGIN` empty to keep admin unavailable. The
environment's credentials remain private; see [environment](environment.md).

Do not run development migration commands or seed by default on a deploy.
`npm run db:deploy` applies only the checked-in migration history to the
explicitly selected test database. A correctly migrated empty database should
serve both public pages and an empty resources JSON array. In an expressly
synthetic test database only, `npm run db:seed` is an optional demonstration
step. Restarting the server is not a migration, seed, or restore operation.
If migration fails, stop and consult [recovery](migration-recovery.md); never
delete existing records to make a deploy pass.

For a future hosted environment, provision and verify its own database and
environment variables first, map the actual HTTPS origin (no trailing slash
for admin origin), plan reviewed migrations separately, and keep admin disabled
until its private setup is approved. Do not copy a real environment into this
rehearsal. This guide does not verify any provider-specific CLI, DNS, TLS,
connection-pool limits, billing, deployment protections or production access.

## Opt-in staging gate (no remote deployment)

On GitHub, open Actions → **Staging rehearsal (disposable only)** → Run
workflow. Select the intended reviewed branch, inspect that branch's workflow,
and explicitly tick `confirm_disposable`. It defaults to false; the job is
skipped without the checkbox. It requests read-only repository permission,
loads no hosting credentials or deployment environments, generates runner-owned
PostgreSQL credentials and creates a new disposable database within that
service. Nothing is deployed, promoted or uploaded.

The regular CI job runs the same `tests/staging-smoke.mjs` proof with a
disposable service, as an explicitly enabled automated acceptance test. It
also verifies that a false opt-in is refused. The script rejects non-CI,
production, non-loopback or incorrectly named database targets before a
connection. It generates a separate database name, applies the current seven
existing migrations, starts the real built server on a free numeric loopback
port, and checks:

- Arabic RTL and English LTR HTTP responses and empty public API;
- exact configured sitemap/robots origin, no invented detail URLs on empty DB;
- disabled admin login, no session cookie or row after a synthetic POST;
- explicit optional synthetic seed, ordered resource set and six detail routes;
- unchanged original runner database, server stopped at the end.

Cleanup removes only the ephemeral GitHub runner's Compose service volume.
Never run the workflow's cleanup commands outside this isolated context on a
machine with existing service data. Logs identify fixed stages, not database
URLs or passwords. A green rehearsal demonstrates the local production build
and test hosting contract only. A real preview or production deployment needs
separate authorization, provider setup, access verification, and fresh smoke
checks against the correct environment.
