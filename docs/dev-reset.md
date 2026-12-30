# Optional development reset by replacement

Use this only if you want a clean local sample database and can keep the existing one unchanged. It creates a new independent Compose project, PostgreSQL 17 volume, database and random credentials, then runs the existing migration and seed commands. It never drops, truncates, deletes or overwrites any existing database or volume, and never edits your current .env. It does not accept a caller-supplied DATABASE_URL. This is an optional replacement of the development environment, not an in-place database reset or production recovery tool.

Requirements: Linux-style local Docker socket `/var/run/docker.sock`, Docker Compose v2, Node 22.12+, npm and installed repository dependencies. No remote Docker context is used. Run from the repository root, select an unused local port (e.g. 55433), and consciously opt in:

```bash
npm ci
npm run db:dev-reset -- --fresh-disposable --port 55433
```

The command prints the relative path of a newly created private environment file (not its contents); the containing folder is private and ignored by Git. A conflicting port, nonempty database, unexpected PostgreSQL version or unavailable local Docker will fail rather than reuse an existing database. Partial setup may leave the newly created isolated project for inspection; the command does not delete it.

In a new terminal, source the printed private environment path yourself. Replace the placeholder with the actual generated path, not an existing .env:

```bash
set -a
source <PRINTED_PRIVATE_ENV_PATH>
set +a
npm run toolchain:check -- --database
npm run build
npm run test:smoke
```

Use the fresh local sample only while these exported variables are in effect. Stop only that generated Compose project from the same configured terminal with `docker compose --env-file <PRINTED_PRIVATE_ENV_PATH> stop db` (the generated COMPOSE_PROJECT_NAME is exported). This preserves the new volume. Switch back to your earlier local settings by opening your previous terminal. Do not share the generated file, do not use these credentials for a real deployment, and do not merge or transfer any personal data into the disposable sample without a separate deliberate plan.

بداية جديدة من غير ما تمسح القديم: الأمر ينشئ قاعدة تجريبية مستقلة، وبيحافظ على بياناتك القديمة وملف الإعدادات الأصلي. لا تستخدمه لاسترجاع بيانات الإنتاج.
