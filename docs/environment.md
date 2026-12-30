# Environment variable reference

Keep local development values in an untracked `.env`; production must use its own server-side secret configuration. Never paste real connection strings or admin passwords into issues, commit history, screenshot or client-side environment. These examples are placeholders, not working credentials. Do not expose secrets through `NEXT_PUBLIC_*` names.

## Server application

| Variable          | Required?             | Placeholder / meaning                                                                                                                                                                            |
| ----------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`    | For database features | `postgresql://USER:PASSWORD@HOST:PORT/DB` (or `postgres://`); percent-encode special characters in credentials. Configure privately, server-side. Setup, migration and seed also use this value. |
| `ADMIN_PASSWORD`  | Optional              | `<PRIVATE_RANDOM_PASSWORD>`; 16–1024 characters, paired with exact origin. Leave both empty to disable admin.                                                                                    |
| `ADMIN_ORIGIN`    | Optional              | `https://<YOUR_HOST>` (no trailing slash/path/query/credentials); HTTP only for loopback, exact origin including port.                                                                           |
| `PUBLIC_SITE_URL` | Optional              | `https://<PUBLIC_HOST>`; canonical HTTP(S) origin for sitemap/robots, no credentials, path, query or fragment. HTTP only for loopback.                                                           |

## Local Compose database

| Variable               | Placeholder / meaning                                                                                 |
| ---------------------- | ----------------------------------------------------------------------------------------------------- |
| `POSTGRES_USER`        | `<LOCAL_DB_USER>`; isolated local user.                                                               |
| `POSTGRES_PASSWORD`    | `<LOCAL_RANDOM_PASSWORD>`; generate privately, never use example values.                              |
| `POSTGRES_DB`          | `<LOCAL_DB_NAME>`; use independent disposable database names for destructive synthetic test fixtures. |
| `POSTGRES_HOST`        | `127.0.0.1`; local published binding, never use a public interface.                                   |
| `POSTGRES_PORT`        | `<UNUSED_LOCAL_PORT>`; host port; container port is 5432.                                             |
| `COMPOSE_PROJECT_NAME` | `<UNIQUE_LOCAL_PROJECT>`; optional isolated project/volume identity.                                  |

Compose settings must match the local DATABASE_URL. They initialize a fresh volume; changing these values does not reset an old volume. The app uses DATABASE_URL, not the five separate Compose variables. [Fresh local reset by replacement](dev-reset.md) creates an independent private environment.

## Test and runtime controls

| Variable                         | Scope                                                                                                                                           |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `SMOKE_HOST`                     | Local browser/API smoke listening host (numeric loopback recommended).                                                                          |
| `RUN_ADMIN_SMOKE`                | Set to `1` only for the disposable test database to exercise admin fixture mutations.                                                           |
| `PLAYWRIGHT_CHROMIUM_EXECUTABLE` | Optional `<LOCAL_CHROMIUM_PATH>` for installed Chromium.                                                                                        |
| `NEXT_TELEMETRY_DISABLED`        | Set to `1` to disable Next telemetry in local/CI runs.                                                                                          |
| `NODE_ENV`                       | Set by framework/tooling; production mode refuses developer-only destructive fixture commands. Do not override production to circumvent guards. |
| `NEXT_RUNTIME`                   | Set by Next runtime; not an application configuration parameter.                                                                                |

Run `npm run env:check` to validate syntax without connection or value output. `npm run toolchain:check` checks Node 22.12+ (major 22) and npm 10 or 11; the documented Node 22 toolchain is used in CI. For an explicit dedicated disposable numeric-loopback PostgreSQL database whose URL is exported in the shell, `npm run toolchain:check -- --database` additionally verifies the actual PostgreSQL server is major 17 using a read-only version/database identity query. Without that flag there is no database connection. The command rejects production, URL overrides and non-disposable names, and never prints the URL, credentials or server errors. These checks do not prove migrations, app availability or production readiness; use the [quickstart](quickstart.md) smoke and [recovery guide](migration-recovery.md).
