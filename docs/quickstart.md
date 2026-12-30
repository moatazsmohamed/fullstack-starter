# Newcomer quickstart | تشغيل نسخة تجريبية محلية

Start in a fresh clone of your own Starter repository. You need Node.js 22.12+ (within major 22), npm, Docker with Compose v2 and OpenSSL. This exercise uses only synthetic examples, a new disposable PostgreSQL volume and numeric loopback. Never run against a real app's database, a tunnel or an existing Compose project's volume.

In a Bash terminal from the repo root, generate a unique Compose project and database name. Choose an unused local port if 55432 is occupied. Do not copy any credentials from an existing .env file. The exported values take precedence and remain available for the smoke command in this same terminal.

```bash
export COMPOSE_PROJECT_NAME="starter-quickstart-$(openssl rand -hex 6)"
export POSTGRES_USER=app
export POSTGRES_DB="starter_audit_disposable_$(openssl rand -hex 6)"
export POSTGRES_HOST=127.0.0.1
export POSTGRES_PORT=55432
export POSTGRES_PASSWORD="$(openssl rand -hex 32)"
export DATABASE_URL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@${POSTGRES_HOST}:${POSTGRES_PORT}/${POSTGRES_DB}"
export SMOKE_HOST=127.0.0.1
export ADMIN_PASSWORD= ADMIN_ORIGIN= PUBLIC_SITE_URL=
export NEXT_TELEMETRY_DISABLED=1

docker compose up -d --wait db
npm ci
npm run setup
npm run env:check
npm run build
npm run test:smoke
```

The public smoke starts the production build on an available local port and exercises the Arabic/English pages and public API with the seed examples. It closes the server afterward. CI explicitly verifies a clean checkout has no generated client, build, dependencies or local environment file, checks Node 22.12+ and npm 10/11, and confirms `npm ci` leaves the manifests unchanged. It uses the same Compose/lockfile/setup/build/public-smoke sequence, then runs additional security, browser accessibility and migration checks on its isolated database. The fixture regression creates a separate randomly named database inside the disposable CI PostgreSQL service to exercise empty, small and multipage public catalogs. It does not erase the existing test database. A successful smoke proves this local sample runs, not that any production host is reachable.

## Optional local Chromium smoke

After the clean quickstart above, with the same disposable database still running, install Chromium once (network required for this installation step):

```bash
npx playwright install chromium
# On a fresh Linux host that lacks browser/system libraries:
# npx playwright install --with-deps chromium
```

Then run:

```bash
npm run test:browser
```

The command launches the production build on a free numeric loopback port, requires an explicitly named local disposable database, and keeps admin disabled. It runs actual Chromium Arabic/English catalog, search, detail, API and language-switch checks. The browser uses a local HTTP-only proxy that forwards only that exact app origin and never opens CONNECT tunnels; browser context routes reject off-origin requests and block service workers and WebSockets. Two HTTP and two WebSocket synthetic canaries are rejected before reaching a remote service, and the proxy refuses a separate off-origin loopback canary. The test verifies that real app traffic passed through the proxy and that the public flows work without loading any external website. This is browser-level isolation after dependencies, browser assets and build are available, not an OS-wide network sandbox or a claim that installation works offline. The app uses only the supplied test database; Next.js telemetry is disabled for this test. If Chromium is already installed separately, `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/absolute/path/to/chromium` is an optional override. Do not set it for CI's pinned Playwright browser.

CI executes the same command after installing Chromium. The final step writes a job summary with fixed step labels and success/failure/skipped/cancelled/unavailable statuses only; it identifies recorded failing steps without copying command output, environment values, URLs, or data. A synthetic failing-process unit fixture verifies no diagnostic bytes appear in the job summary. The final workflow status, which also includes post-action hooks, remains authoritative.

To explore manually after the automated proof:

```bash
npm run start -- --hostname 127.0.0.1 --port 3000
```

Open <http://127.0.0.1:3000/> and <http://127.0.0.1:3000/en>. Arabic is RTL; English is LTR. Visit <http://127.0.0.1:3000/api/resources> to inspect the original slug/title/description JSON contract. The admin is disabled by the empty optional credentials; see the README if you want to configure a separate development admin. Use `npm run dev -- --hostname 127.0.0.1` instead of the built server when editing.

لو ظهرت مشكلة في قاعدة البيانات، تأكد إن Docker شغّال وإن المنفذ مش مستخدم. افتح نفس الطرفية لتحتفظ بمتغيرات الاتصال، ثم نفّذ `npm run env:check`. الأمر يفحص الإعدادات فقط؛ نجاحه لا يضمن الوصول للقاعدة. بعد انتهاء التجربة اضغط Ctrl+C لإيقاف السيرفر، ونفّذ `docker compose stop db` في نفس الطرفية. بيانات التجربة تبقى في وحدة التخزين المنفصلة؛ لا تحذف أي وحدة تخزين موجودة. راجع [دليل استعادة الترحيلات](migration-recovery.md) قبل التعامل مع فشل ترحيل.

Seed behavior: `npm run db:seed` adds the three sample resources only when their slugs are missing. It does not overwrite existing descriptions, translations, categories, publication state, revisions or IDs, even for edited sample slugs. Reruns leave custom resources and products untouched. It is not a backup, reset or content synchronization command; do not seed a production database merely to update examples.
