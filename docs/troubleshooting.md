# Troubleshooting | حل مشاكل التشغيل المحلي

**Start with diagnosis, not deletion.** This guide is for your own dedicated,
disposable local development environment. Keep production credentials and data
out of it. The [quickstart](quickstart.md) provisions a new Compose project,
database, numeric loopback address and random credentials. Never paste
DATABASE_URL, passwords or raw environment dumps into issues.

| Symptom                                                                               | What to check                                                                                                                       | Safe next step                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Environment rejected before connection                                                | `npm run env:check` confirms syntax only, not database health.                                                                      | Fix the named variable privately; make the Compose connection values and DATABASE_URL agree.                                                                                                       |
| DB unreachable or wrong major                                                         | `docker compose ps db`, then `npm run toolchain:check -- --database` **only** on the explicitly named disposable database.          | Start your own DB with `docker compose up -d --wait db`; verify the numeric loopback port, credentials and PostgreSQL 17. Existing volumes retain their original DB/user settings.                 |
| Syntax and connectivity succeed, but the catalog says unavailable and API returns 503 | A database can be reachable without the tables. Use `npm run db:deploy` only after verifying this is the intended disposable DB.    | Apply checked-in migrations; an empty migrated DB should return HTTP 200 with an empty resources list. Seed only to add synthetic examples.                                                        |
| Migration failed or interrupted                                                       | Stop, inspect the failure privately and read [migration recovery](migration-recovery.md).                                           | Verify DB identity, take an authorized backup for valuable data, and follow reviewed recovery. Never use `migrate reset`, drop, truncate, or delete a volume to fix an unknown schema problem.     |
| App port already in use                                                               | Check the port printed in the terminal. An explicit occupied port can fail with EADDRINUSE.                                         | Choose a different free loopback port, e.g. `npm run start -- --hostname 127.0.0.1 --port 3001`; update ADMIN_ORIGIN and PUBLIC_SITE_URL if configured. Do not terminate unknown processes.        |
| Arabic/English layout or translation seems wrong                                      | Open / for Arabic RTL, /en for English LTR and inspect the root HTML lang/dir. The JSON endpoint intentionally returns source text. | Use the locale switch rather than changing CSS direction manually. If an English translation is missing, fill both English fields in the admin editor; no translation does not mean broken locale. |
| Admin redirects or shows unavailable                                                  | Both admin variables must be configured privately; exact scheme, hostname and port matter.                                          | Leave both empty for public-only development; for an intended private admin check the [environment reference](environment.md). Refresh a stale admin form before reapplying edits.                 |

لو الاتصال صحيح لكن صفحة الموارد بتعرض «الموارد غير متاحة مؤقتًا»، ده ممكن
يكون بسبب قاعدة غير مجهزة بالترحيلات، مش بالضرورة مشكلة كلمة المرور. تأكد من
القاعدة المقصودة قبل تنفيذ أي ترحيل. لو الصفحة بالإنجليزي والبيانات لسه عربي،
راجع الترجمة نفسها مش اتجاه التصميم.

## Reproducible failure evidence

The normal CI [staging rehearsal](hosting-rehearsal.md) explicitly creates a
new unmigrated PostgreSQL 17 database. The URL passes environment syntax validation
and the database identity query succeeds, but the built app returns the localized
unavailable states with a sanitized 503 JSON response. Applying the seven existing
migrations to that fixture changes the same app to the expected empty 200 state;
explicit optional seed produces the three examples. The original CI database is
left unchanged. A second built server targeting the occupied fixture app port
must fail with EADDRINUSE; the first server remains reachable. The linked locale
routes and search-preserving language switch are verified against real HTML.

The separate `npm run test:missing-db` checks empty/malformed URL rejection,
safe diagnostics and API fallback without connecting to the configured DB.
The separate migration recovery test probes the checked-in migration history
with synthetic fixtures. Do not deliberately break an existing database or
browser session to reproduce any of these cases.

For a bug report include the command, Node/npm/PostgreSQL major versions, locale,
expected and actual result, and sanitized status/error class. Do not attach
configuration files, real admin errors, personal data or raw database dumps.
