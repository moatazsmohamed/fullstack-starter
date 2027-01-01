<!-- project-profile:20261227:start -->
<p align="center"><img src="docs/project-profile.svg" alt="Fullstack Starter: Start from a clean, Arabic-first foundation." width="100%" /></p>

<div align="center">

**قالب فل ستاك عربي RTL؛ نقطة بداية صغيرة ومنظمة بدل إعادة بناء الأساس كل مرة.**

[Repository / Use this template](https://github.com/moatazsmohamed/fullstack-starter) · [Database setup](compose.yaml) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

</div>

## Project profile

A reusable Next.js application template with a PostgreSQL-backed resource example, protected resource and product administration, and a local setup path.

- Next.js App Router, React, TypeScript and Tailwind
- Prisma/PostgreSQL example and JSON resources endpoint
- Password-protected admin area, disabled until configured
- Docker Compose development database, Vitest and CI

**Repository status:** Template repository • sample resources, not a live commercial product. The image above is a decorative SVG repository banner, not an application screenshot.

<!-- project-profile:20261227:end -->

---

# قالب فل ستاك | Fullstack Starter

> **English:** An Arabic-first full-stack starter with bilingual RTL/LTR public resource pages at / and /en. Next.js 16 (App Router), TypeScript, Tailwind CSS v4, PostgreSQL with Prisma, Vitest unit tests, a CI smoke test, and a password-protected admin area for products. No secrets are committed: copy `.env.example` to `.env` and fill the empty values locally. Quick start: `docker compose up -d --wait db && npm ci && npm run setup && npm run dev`.

قالب لمشروع **Next.js + Tailwind CSS (RTL) + TypeScript + PostgreSQL + Prisma**. الصفحتان العربية والإنجليزية تقرآن قائمة موارد واحدة من قاعدة البيانات، و`GET /api/resources` يقدّم نفس البيانات بصيغة JSON. يتضمن المشروع أيضًا لوحة مستقلة لإدارة المنتجات في `/admin`، ولا يعرض منتجاتك لزوار صفحة الموارد.

## ابدأ مشروعك

[مرجع إعدادات البيئة](docs/environment.md) يوضح المتغيرات بأمثلة غير حقيقية، و[بدء قاعدة تجريبية جديدة بدل مسح القديمة](docs/dev-reset.md) يشرح أمر التطوير الاختياري.

ابدأ بـ[دليل التشغيل المحلي المنعزل](docs/quickstart.md) لقاعدة تجريبية جديدة وفحص فعلي للواجهة والـAPI. عند ترقية مشروع قائم، راجع [دليل استعادة الترحيلات](docs/migration-recovery.md) بدل إعادة تهيئة بياناتك.

للتجربة على بيئة مرحلية معزولة بدون نشر فعلي، راجع [دليل الاستضافة والفحص التجريبي](docs/hosting-rehearsal.md).

For candidate release notes, reproducible evidence and explicit open acceptance gates, see [release verification](docs/release-verification.md).

1. من صفحة القالب على GitHub اختر **Use this template → Create a new repository**. حدّد **Private** لو عايز مشروعك الجديد خاص؛ كل نسخة لها إعدادات خصوصية مستقلة.
2. نزّل **المستودع الجديد** على جهازك، وافتح الطرفية داخل مجلده. تحتاج Node.js 22 (‏22.13 أو أحدث ضمن نفس الإصدار الرئيسي)، وnpm، وDocker Compose لتشغيل PostgreSQL محليًا. لو تستخدم `nvm` نفّذ `nvm install` ثم `nvm use`.
3. انسخ `.env.example` إلى `.env`، واملأ `POSTGRES_PASSWORD` بقيمة عشوائية خاصة بالتطوير (يمكن توليدها محليًا بـ `openssl rand -hex 32`). في `DATABASE_URL` اكتب رابط PostgreSQL بصيغة `postgresql://USER:PASSWORD@HOST:PORT/DB` باستخدام القيم المطابقة من نفس الملف. استخدم كلمة مرور سداسية لتجنب مشاكل ترميز الرابط، واترك المضيف المحلي كما هو. لا تشارك ملف `.env`.

```bash
docker compose up -d --wait db
npm ci
npm run setup
npm run dev
```

افتح العنوان الذي يطبعه `npm run dev` (العربية)، واختر English للانتقال إلى `/en`، ثم افتح `/api/resources` لعرض JSON. المفروض تشوف عناوين الموارد التجريبية في الصفحة ونفسها في استجابة JSON. أمر `setup` يولّد عميل Prisma، ويطبّق الترحيلات المحفوظة، ويضيف بيانات المثال. تقدر تكرره على قاعدة التطوير.

**بدون Docker:** استخدم قاعدة PostgreSQL موجودة ومخصّصة للمشروع، وضع رابطها في `DATABASE_URL` داخل `.env`، وتخطّ أمر `docker compose`. لإيقاف قاعدة Docker استخدم `docker compose stop db`؛ البيانات تظل محفوظة في وحدة التخزين.

## لوحة إدارة المنتجات

اللوحة مخصّصة لمدير واحد، وهي **مقفولة افتراضيًا**؛ لا توجد كلمة مرور تجريبية أو شاشة تسجيل حسابات.

1. في `.env` المحلي، أو أسرار الاستضافة في الإنتاج، اضبط `ADMIN_PASSWORD` على كلمة مرور فريدة لا تقل عن 16 حرفًا ولا تزيد عن 1024. يمكنك توليد قيمة محليًا بالأمر `openssl rand -hex 24` وحفظها في مدير كلمات المرور. لا تضفها إلى Git.
2. اضبط `ADMIN_ORIGIN` على أصل الموقع الذي ستفتح منه اللوحة: البروتوكول واسم المضيف والمنفذ إن وُجد، **دون مسار أو شرطة في النهاية**. محليًا انسخ عنوان `Local` الذي يطبعه `npm run dev`. في الاستضافة استخدم عنوانك العام بـ **HTTPS**. إذا كان المتصفح يستخدم عنوانًا مختلفًا فستُرفض عمليات الإرسال.
3. لو بتنقل نسخة موجودة للإصدار الجديد، نفّذ `npm run db:generate` و`npm run db:deploy` على قاعدة المشروع، ثم أعد تشغيل التطبيق بعد ضبط المتغيرات. لا يلزم تشغيل بيانات المثال لإدارة المنتجات.
4. افتح `/admin` وسجّل الدخول. أضف اسم المنتج وسعره بالجنيه المصري ووصفًا اختياريًا. يمكنك تعديل المنتج أو حذفه بعد تأكيد الحذف. المنتجات مخزنة في PostgreSQL، ولا تظهر تلقائيًا في الصفحة العامة.

تنتهي جلسة الدخول بعد 8 ساعات. زر **تسجيل الخروج** يبطل الجلسة على الخادم، وتغيير كلمة المرور ثم إعادة التشغيل يبطل الجلسات القائمة. بعد 10 محاولات دخول غير ناجحة خلال نافذة مدتها 10 دقائق، ينتظر المدير حتى تنتهي النافذة. الحد مشترك لحساب الإدارة الوحيد. لو نسيت كلمة المرور، استبدل `ADMIN_PASSWORD` في بيئة التطبيق وأعد تشغيله.

فحص CI يشغّل مسار الدخول والإضافة والتعديل والحذف والخروج على قاعدة مؤقتة. لتشغيله محليًا، استخدم قاعدة اختبار محلية منفصلة ومجهزة بالترحيلات، وابنِ المشروع، ثم شغّل `RUN_ADMIN_SMOKE=1 npm run test:smoke`. لا تستخدم قاعدة إنتاج لهذا الأمر.

The dedicated `npm run test:auth-security` flow runs against the built server before the normal admin smoke in CI. For a local run, use a freshly provisioned dedicated database with a numeric loopback host, no connection overrides, and a name such as `starter_auth_disposable_local`; apply migrations and build first. The flow refuses pre-existing session/login-window rows and a concurrent copy of itself. Never point it at a running application or shared database: it writes the singleton login window and creates only synthetic sessions. It verifies disabled configuration, origin/form/cookie rejection, expiration, the 10-attempt fixed-window limit, deterministic reset via the database clock, and 16 simultaneous HTTP requests split between two local server processes. It does not change production authentication or introduce an application clock override.

The additional input regression runs with `RUN_ADMIN_SMOKE=1 npm run test:a11y -- --input-security` after a local build, database setup and Chromium install. It requires a dedicated numeric-loopback PostgreSQL database named like `starter_input_disposable_local` (CI uses its own disposable database). Form requests use UTF-8 URL encoding with an actual 48 KiB body limit; malformed encodings and unsupported media types are rejected before any mutation. Mixed-script text remains intact, control characters in single-line fields are invalid, and search queries preserve complete Unicode characters at the limit. The isolated fixtures exercise positive and negative literal wildcard searches and rendered HTML-looking text in both locales; no third-party network is used. Never point these tests at a running or shared database.

## Security and query-plan review

- `npm run audit:dependencies` requests npm's audit for the installed lockfile, including development and transitive packages, and reports all severities. Findings are visible and informational; an unavailable/malformed registry report fails rather than masquerading as clean. Review advisories separately; no automatic updates or suppressions.
- `npm run scan:secrets` scans Git-tracked file contents for a limited set of credential shapes, tracked private environment/key filenames, and non-placeholder credential assignments in environment files. It refuses uninspected symlinks or oversized tracked files, reports binary exclusions, and never prints matched values. The scanner is heuristic, not a history scan, and no clean report establishes that secrets are absent. Use only the synthetic unit fixtures and report suspected secrets privately.
- `npm run db:index-review` requires a freshly migrated, explicitly named disposable numeric-loopback PostgreSQL database (`starter_index_disposable_*` or the existing CI disposable database). It clones the migrated schemas and indexes into session-temporary tables, generates 20,000 synthetic rows each, and prints actual query plan node types, indexes, costs and observed local-block counts. It compares isolated hypothetical Resource indexes with the unchanged baseline, checks exact result equality, requires at least 20% lower planner cost **and** touched local blocks for a material candidate, and rolls every candidate and the outer transaction back. No permanent index or production migration is performed; synthetic benefit is not production performance evidence. Never use a shared or production database.

## إدارة الموارد العامة | Resource editor

بعد إعداد إدارة المنتجات بنفس كلمة المرور الموثوقة وتسجيل الدخول في `/admin`، افتح **الموارد** (`/admin/resources`). يمكنك حفظ الموارد العربية كمسودات وتعديلها ونشرها وأرشفتها واستعادتها؛ الحذف النهائي يتطلب الأرشفة والتأكيد. تظهر الموارد المنشورة فقط في الواجهتين العامتين و`GET /api/resources` دون تعديل بنية الاستجابة. صفحات الموارد محدودة العدد؛ قائمة الإدارة مقسمة إلى صفحات. يجب أن يكون المعرّف فريدًا وبأحرف لاتينية صغيرة وأرقام وشرطات (مثل `quick-start-guide`). لا تنشر سرًا أو معلومات خاصة في الموارد. تقدر تضيف عنوانًا ووصفًا إنجليزيين من نفس المحرّر؛ عند عدم وجود ترجمة يُعرض النص العربي الأصلي بإشارة اللغة، ما عدا أمثلة البداية المطابقة تمامًا التي تتوفر لها ترجمة مدمجة. طبّق الترحيلات المرفقة قبل تشغيل التطبيق المحدّث.

The editor uses the same closed-by-default single-admin session, exact Origin check, bounded form body and native POST/redirect workflow as the product panel. The resource API remains public and read-only. The integration smoke tests reject anonymous and cross-origin writes, duplicate identifiers and unconfirmed deletion, then verify the resource lifecycle in the public UI and API.

## فين تعدّل؟

| المكان                                             | دوره                                                         |
| -------------------------------------------------- | ------------------------------------------------------------ |
| `src/app/(arabic)/page.tsx` و`src/app/en/page.tsx` | نقطتا الدخول للواجهة العامة العربية والإنجليزية              |
| `src/components/public-resource-page.tsx`          | واجهة مشتركة متجاوبة بخصائص CSS المنطقية                     |
| `src/lib/localization.ts`                          | نصوص الواجهة واتجاه اللغة وترجمات بيانات المثال              |
| `src/app/api/resources/route.ts`                   | نقطة قراءة JSON؛ جرّب `GET /api/resources?limit=1`            |
| `src/lib/`                                         | اتصال Prisma والاستعلام المشترك والتحقق من المدخلات          |
| `prisma/schema.prisma`                             | نموذج البيانات والعلاقة بقاعدة PostgreSQL                    |
| `prisma/migrations/` و`prisma/seed.ts`             | الترحيلات وبيانات التطوير التجريبية                          |
| `tests/`                                           | اختبارات الوحدات وفحص فعلي يربط الصفحة والـAPI بقاعدة بيانات |
| `.github/workflows/`                               | خطوات فحص المشروع على GitHub                                 |

## أوامر هتحتاجها

| الأمر                                     | الاستخدام                                                                                  |
| ----------------------------------------- | ------------------------------------------------------------------------------------------ |
| `npm run dev`                             | تشغيل بيئة التطوير مع التحديث التلقائي                                                     |
| `npm run db:migrate -- --name add_field`  | إنشاء ترحيل بعد تغيير النموذج على قاعدة التطوير؛ ثم `npm run db:generate`                  |
| `npm run db:deploy`                       | تطبيق الترحيلات الموجودة دون إنشاء ترحيل جديد                                              |
| `npm run db:studio`                       | فتح محرر بيانات Prisma محليًا                                                               |
| `npm run format` / `npm run format:check` | تنسيق الملفات أو التحقق من تنسيقها فقط                                                     |
| `npm run lint` / `npm run typecheck`      | فحص قواعد الكود وأنواع TypeScript                                                          |
| `npm test` / `npm run test:watch`         | تشغيل اختبارات Vitest مرة واحدة أو أثناء التطوير                                           |
| `npm run build` / `npm start`             | بناء نسخة الإنتاج ثم تشغيلها                                                               |
| `npm run test:smoke`                      | بعد `setup` و`build`: تشغيل نسخة الإنتاج مؤقتًا للتأكد من وصول البيانات إلى الـAPI والواجهة |

## قبل النشر

- صفحة الموارد وواجهتها البرمجية للقراءة العامة فقط. لوحة المنتجات وعمليات الكتابة مخصّصة للمدير؛ لا يوجد متجر عام أو حسابات عملاء.
- بيانات الاتصال في `.env.example` مخصّصة للتطوير المحلي فقط. لا ترفع `.env`، واستخدم بيانات اعتماد منفصلة لكل بيئة. خزّن `DATABASE_URL` في أسرار منصة الاستضافة.
- على بيئة البناء: `npm ci` ثم `npm run db:generate` ثم `npm run build`. في خطوة إصدار واحدة طبّق `npm run db:deploy` على قاعدة الهدف قبل تشغيل `npm start`. **لا تشغّل `db:seed` في الإنتاج** إلا إذا كنت تقصد إضافة البيانات التجريبية.
- إعداد GitHub Actions للفحص وليس للنشر. يولّد كلمة مرور عشوائية لكل تشغيل، ويستخدم قاعدة مؤقتة ثم يحذفها؛ لا يحتاج إلى أسرار حسابك أو قاعدة الإنتاج. راجع تبويب **Actions** في المستودع الجديد وتأكد أن التشغيل مسموح. استخدم `package-lock.json` مع `npm ci` لإعادة تثبيت نفس الحزم.

## واجهة متعددة اللغات | Bilingual UI

- صفحة `/` بالعربية (`lang="ar" dir="rtl"`) وصفحة `/en` بالإنجليزية (`lang="en" dir="ltr"`). يمكن مشاركة الرابط مباشرة واختيار اللغة من شريط التنقل، دون JavaScript مخصص أو إعدادات إضافية.
- الواجهتان تعرضان الموارد المنشورة نفسها دون بحث؛ البحث الإنجليزي يشمل الترجمات المتاحة أيضًا. حرّر الحقلين الإنجليزيين من محرّر الإدارة لإضافة ترجمة. بدون ترجمة صريحة، تظل ترجمة الأمثلة الثلاثة في `src/lib/localization.ts` مرتبطة بالنص الأصلي المطابق تمامًا؛ أي مورد آخر يظهر بالنص العربي واتجاهه الحقيقي.
- تنسيق العدد يعتمد على `Intl.NumberFormat`؛ تصميم الصفحة يستخدم CSS منطقيًا للهوامش والمسافات والاتجاه. لا يتطلب اختيار لغة الواجهة حزمةً إضافية؛ عقد API الأصلي مستقل عن اللغة.
- لوحة الإدارة في `/admin` تبقى عربية ومحمية بنفس إعداداتها. لا تعرض الصفحة العامة المنتجات.
- Tailwind imports in `src/app/globals.css` retain theme and utilities without preflight; the public catalog uses a shared CSS module with logical properties. The Arabic admin styles are unchanged.
- Run `npm test` for localization tests and `npm run test:smoke` after setup and build for both public locales and the existing API. The smoke test assumes the original seed examples are installed.

## الترخيص

MIT. انظر ملف [LICENSE](LICENSE).

## Maintainer handoff

For safe browser failure diagnostics, reviewed dependency proposals, public direction lint and locale parity, see [Review workflows](docs/review-workflows.md). For extensions, see [single-operator admin boundaries](docs/admin-extension.md), the [optional read-only entity example](docs/read-only-entity.md), and the [protected editing walkthrough](docs/protected-entity-editing.md). Start a separate project using [the clean-project guide](docs/new-project.md) and customize [semantic design tokens](docs/design-tokens.md).

Before submitting a change, review [CONTRIBUTING.md](CONTRIBUTING.md) and the [CI workflow history](https://github.com/moatazsmohamed/fullstack-starter/actions). For a schema change, verify migrations and seed on a disposable database. See the [public claims audit](docs/public-claims.md) and [troubleshooting guide](docs/troubleshooting.md) for built-app evidence and safe recovery. For UI changes, check both Arabic RTL and English LTR. Keep secrets out of examples and report security problems via [SECURITY.md](SECURITY.md).

## البحث وتصفح الموارد | Resource discovery

الصفحتان `/` و`/en` تدعمان البحث عبر `?q=` والتنقل عبر `&page=2`. يستعلم البحث من PostgreSQL عن العنوان والوصف والمعرّف الأصلي، وتبحث الإنجليزية كذلك في الحقول الإنجليزية المحفوظة أو ترجمة الأمثلة عندما يظل المصدر مطابقًا. تستخدم الواجهة معرّفات فريدة لكسر تعادل العناوين وصفحات من 6 عناصر؛ لا تغير واجهة JSON القديمة أو صلاحيات الإدارة.

Search terms are literal (including SQL wildcard characters), limited to 80 characters and duplicate parameters ignored. Pagination is capped at 1,000 pages; narrow results if there are more. The selected query and category travel with the language switch; the current page is clamped to the available results when needed. The existing `GET /api/resources?limit=` response stays unchanged. See [ROADMAP.md](ROADMAP.md) for numbered acceptance milestones.

### صفحات تفاصيل الموارد | Resource detail routes

Click any resource title to open its shareable detail page: Arabic `/resources/<slug>`, English `/en/resources/<slug>`. The locale switch stays on the same resource. Detail page metadata uses the displayed title and description, and untranslated content is marked with its original Arabic language/direction. Unknown or invalid slugs return a localized 404; temporary storage failures show a distinct unavailable state and request noindex.

The first keyboard Tab reveals a skip link to the resource search. On detail pages use **Copy link** (Clipboard API, if allowed) or the direct link and browser address bar without JavaScript. Only public resource fields are read; the admin and JSON API retain their existing behavior.

### Accessibility verification

Detail breadcrumbs use localized semantic navigation and mark the current resource. The UI honors reduced motion. To run the optional, local-only Chromium accessibility check:

```sh
npm ci
npx playwright install chromium
npm run setup
npm run build
npm run test:a11y
```

Use a disposable loopback PostgreSQL database and `SMOKE_HOST=127.0.0.1` (the same local-only environment as the smoke test). The check starts and stops the built app, runs axe WCAG A/AA rules on both public catalogs and detail routes, prints actionable rule targets on failure, checks accessible search labels and keyboard focus, tests 320 CSS px (the 1280px desktop at 400% reflow equivalent), and proves reduced-motion overrides applied. It prints accessibility-tree order for manual review. On restricted test machines optionally set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to an installed Chromium binary; no browser downloads are needed at runtime.

Automated rule checks and accessibility-tree snapshots are not a full accessibility certification or native screen-reader speech test. Manual screen-reader review in both languages (Update 21) remains outstanding. See [Accessibility verification](docs/ACCESSIBILITY.md) for exact observed counts and the remaining native checklist.

### Public SEO and optional English content

Set `PUBLIC_SITE_URL` to the site's canonical HTTPS origin (loopback HTTP allowed locally), without a path, query, credentials or fragment. When unset/invalid, the sitemap is empty and robots omits the sitemap URL. When configured, `/sitemap.xml` includes only the two public catalogs and detail routes of up to 10,000 valid unique resource slugs (maximum 20,002 URLs); it excludes administration and search query URLs. `/robots.txt` disallows admin/API crawl paths but is not an authorization mechanism. Both languages have a local SVG favicon and localized metadata. Missing-resource pages use the locale layout title/description and Next’s noindex 404 behavior.

For the translation columns, apply the checked-in idempotent deployment sequence `npm run db:deploy` before starting the new app. Migration 0003 adds nullable `titleEn` and `descriptionEn` and requires the pair to be absent or present together; it does not rewrite the original Arabic fields. Use the Arabic admin editor to fill both English fields or clear both. Existing posts that omit both English keys leave the translation unchanged on update. The existing public JSON API intentionally still returns the original slug/title/description contract. The existing three exact seed translations remain available as built-in copy when no authored translation exists.

The protected integration smoke creates a random transaction-scoped schema with a pre-migration Arabic fixture, runs the exact old/new SQL, checks both original fields preserved, verifies a half-translation is rejected, and rolls back the probe. Run this only on a disposable loopback database; no production database or content is accessed.

### Resource editor safety and reliability

The admin list shows whether the English view uses an authored translation, an exact built-in sample, or original Arabic fallback. Admin search accepts bounded literal text across Arabic and English fields and slug with stable pagination; it does not mutate source records.

With JavaScript enabled, create/edit forms enhance the existing same-origin POST route by requesting JSON response codes. Invalid fields have associated errors and focus, and unsuccessful validation keeps the typed draft in the form without logging, storing locally or echoing the submitted values in the URL/response. Native form POST remains available without JavaScript; unsuccessful native submission redirects to an error notice and may require retyping. No-JS drafts are not advertised as preserved.

Migration 0004 adds a nonnegative revision starting at zero. Native and enhanced forms submit the loaded revision on edits/deletes. The backend performs an atomic update or delete by id + revision, increments revisions on successful updates, and returns conflict on stale or unversioned changes. If a conflict occurs, copy your draft before refreshing and reapply it after reviewing the latest record. Old open admin forms must refresh; the public JSON API contract remains unchanged. Apply the additive migrations using `npm run db:deploy` in authorized test environments and follow your own production deployment process.

### Resource publication and archive

The resource editor saves new entries as drafts. Choose **نشر المورد** to make a draft visible in both catalogs, details, the unchanged JSON API, and sitemap. **أرشفة المورد** immediately excludes a draft or published item from all those public surfaces while retaining its source, translation, slug and revision. Choose **استعادة كمسودة** to restore an archive privately; a separate publish action is required. Permanent deletion is only available for an archived entry and requires explicit confirmation. Archive is reversible, deletion is not. Never store secrets or sensitive records here even in drafts: this is not a private-document vault.

Migration `0005_resource_publication` defaults existing records to `published` to preserve prior catalog behavior. The legacy authenticated create form payload without `initialStatus` remains compatible and publishes as before; the updated interface sends `initialStatus=draft`. State actions and deletion require an authenticated same-origin request with the current resource revision; a stale or invalid state transition reports conflict. Apply the additive migration before running updated application code. Validate using `RUN_ADMIN_SMOKE=1 npm run test:smoke` against a disposable loopback PostgreSQL database only.

### Resource categories

The public catalog supports one fixed category at a time (general, guides, frontend, backend), independently of text search. Categories have Arabic and English labels; malformed or repeated category query keys fall back to all categories. Existing resources retain their content, status and revision and default to General after the additive migration. Fresh seed entries have example categories. Repeated example seeds insert only missing slugs; all existing fields and unrelated resources/products remain untouched. Category changes in the admin editor use the same authenticated, origin-checked, revision-guarded route as other fields. Legacy edits that omit the category leave it unchanged; duplicate or unknown category inputs fail validation. The public resource JSON response is unchanged.

### Product administration and reauthentication

The protected Arabic product editor accepts ordinary or Arabic decimal digits and at most two fractional places, persists exact integer cents, and rejects duplicate fields. Enhanced submissions request JSON codes (no submitted field contents) with associated field feedback and focus; recoverable errors keep edits in memory. Native form POST remains supported with a general redirect notice. Bounded literal search on product name, description and ID is available using `/admin?q=...`; pagination preserves the query, uses a creation-time/ID tie-breaker, and caps requests at 1,000 pages.

If the admin session expires, product and resource enhanced forms report HTTP 401 without writing. They retain the in-page draft and provide a link opening the same-origin login page in another tab. Sign in, return to the original tab, review the fields, and explicitly submit again; there is no automatic replay, URL/body echo, or persistent draft storage. Native forms redirect to an expired-session notice and may require retyping. Login targets only the product or resource admin pages; arbitrary destinations are ignored. The smoke test expires only its own synthetic session, verifies re-login and no mutation/replay, and checks product search and cents. The optional browser smoke additionally verifies mobile field feedback, draft recovery, and native no-JavaScript POST using a disposable loopback database.

### Minimal destructive-action audit and retention

Apply migration `0007_admin_audit` before running the updated admin. Successful product deletion, resource archive and permanent resource deletion write a timestamped action and opaque record ID to `AdminAudit` in the **same transaction** as the mutation. A failed log insert rolls back the mutation. Rejected, stale and unconfirmed requests generate no success event. Restores, creates and edits are not logged by this minimal destructive-action example. The single shared admin cannot identify individual operators; do not treat this as a compliance-grade immutable log. The audit table contains no request bodies, names, descriptions, passwords, session digests, cookies or IP addresses and is not exposed by the public API.

Retention example: retain 90 days. `npm run audit:prune` previews the count without changing data; `npm run audit:prune -- --apply` explicitly prunes strictly older records. This example intentionally refuses production mode, remote hosts, query overrides and databases not named `starter_audit_disposable_*` on numeric loopback. Run only against a separately provisioned local disposable database with migration applied. The application does not schedule automatic deletion; production retention requires your own approved access controls, backup and operational policy. CI exercises preview, apply, repeated apply, and preservation of recent synthetic records.

### Stable public resource API

`GET /api/resources?limit=1` retains the original Arabic source text, independent of the public UI's locale. Response examples:

| Status | JSON body                                                                                      | Meaning                                                                      |
| ------ | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 200    | `{"resources":[{"slug":"quick-start-guide","title":"دليل البدء السريع","description":"..."}]}` | Published source records; only these three fields.                           |
| 200    | `{"resources":[]}`                                                                             | No published records.                                                        |
| 503    | `{"resources":[],"error":"resources_unavailable"}`                                             | Resource store unavailable; retry later. No database diagnostic is returned. |

Absent, nonpositive, invalid or fractional limits use the legacy default of 6; positive integer limits cap at 12 (unsafe integer values fall back to 6). The shared wire type is in `src/lib/resource-api.ts`; older clients checking only `resources` retain their existing shape. No translation, publication state, audit records or internal IDs are exposed. The unit route checks and real HTTP smoke assert the legacy success shape and unavailable error behavior.

### Public API detail and opt-in discovery

`GET /api/resources/quick-start-guide` returns `200 {"resource":{"slug":"quick-start-guide","title":"...","description":"..."}}`. Missing, malformed (maximum 80 lowercase ASCII letters/digits and hyphen groups), draft and archived slugs all return `404 {"error":"resource_not_found"}`. An unavailable store returns `503 {"error":"resources_unavailable"}`; no internal errors or unpublished records are exposed. Detail responses are not cached.

Use optional `q` (literal case-insensitive search of source title, description and slug, max 80 characters; SQL wildcards are escaped), `category` (general, guides, frontend, backend), and `page` (1–1000, default 1) with the existing `limit` (default 6, max 12). Example: `GET /api/resources?q=quick&category=guides&limit=3&page=1`. Unknown categories and duplicate new parameters are ignored; invalid pages default to 1, oversized valid numeric pages cap at 1000. The list uses stable source title/slug ordering; pages past the results return an empty list rather than repeating the last page. The response stays exactly `{"resources":[...]}` and the legacy limit-only requests continue to return published source records without a locale or category filter. The frozen v1 consumer fixture runs against actual HTTP in smoke, and admin lifecycle tests verify detail/discovery privacy before publication and after archive/restore.

### Sensitive responses and report-only content policy

Every `/admin` and `/admin/*` response (including login, redirects, rejected and enhanced form submissions) requests `Cache-Control: private, no-store` at the route boundary; existing handlers may supply the stricter `no-store` form and Next can add other non-cacheable directives. Admin data should not be cached by browsers or shared intermediaries. Verify the final response behind your own proxy or CDN, which must preserve these directives. Public assets/API keep their previous caching behavior. HTTP no-store is not a guarantee of purging screenshots, in-memory form drafts or browser history.

Admin responses also set `Referrer-Policy: same-origin`: paths and search parameters are withheld from cross-origin navigation, while same-origin native form POSTs retain their `Origin` for the existing CSRF check. This does **not** hide URLs from local history or same-origin requests. In particular, do not put secrets in a query string. Replacing this policy with `no-referrer` without testing can cause a native POST to send a null Origin and fail authentication.

`next.config.ts` sends a **report-only** CSP on the two public catalogs, detail pages, and admin routes. It starts from deny-by-default, allows required same-origin resources and `data:` images, and currently allows inline scripts/styles for Next hydration and rendered styles. It intentionally has no reporting endpoint, no remote collectors and no enforced CSP; browser console inspection is local, not telemetry. Do not treat `unsafe-inline` or report-only CSP as XSS protection. Before enforcing, review violations in both locale routes and admin flows on a production build, assess nonce/hash strategies and any new external dependencies, and review response headers behind the actual deployment. The report-only policy is not enforced. Separate supported headers below deny framing and MIME sniffing. Development tooling may report expected violations not seen in the built production app.

The built-app smoke asserts headers on real GET/POST, redirect, 401/403, 404, JSON and native form responses, with a separate local Chromium check (`RUN_ADMIN_SMOKE=1 npm run test:a11y`) for both localized hydration paths, real native login/logout and admin referrer behavior. The cross-origin destination is intercepted entirely in the test; no sensitive URL or test fixture is sent to an external server. These are disposable local fixtures, not security certification or production validation.

### Supported response headers and configuration diagnostics

The build sets `X-Content-Type-Options: nosniff` and `X-Frame-Options: DENY` on application responses. The app is designed for top-level navigation, not embedding; direct HTTP smoke verifies these headers on localized documents, admin routes, JSON and SVG, and local Chromium checks normal hydration/forms and blocked framing by an injected same-origin iframe (DENY blocks even same-origin embedding). No remote endpoint receives test data. The CSP above remains report-only; these headers are limited protections, not a claim of strict CSP, XSS immunity, or production proxy configuration. HSTS is deliberately left to a TLS-aware deployment configuration.

Run `npm run env:check` before starting or deploying a configured server. It checks only configuration syntax (not DB reachability), names invalid variables without printing values, never attempts network/database access, and exits 1 for any invalid setting. `DATABASE_URL` is required; both admin variables may be left empty to disable admin login; `PUBLIC_SITE_URL` is optional. The Next Node runtime startup hook emits the same safe diagnostics without stopping the app, allowing its public fallback screens and 503 API responses to remain available. A valid URL does not prove credentials, database reachability, or migrations.

`npm run test:missing-db` runs a built app twice on random loopback ports using explicitly empty and malformed database URLs; it never connects to the configured database. It verifies localized catalog/detail fallback, no-index detail metadata, list/detail 503 no-store JSON, safe sitemap fallback, protected routes and failed login/mutations. On logout failure the local cookie is cleared, but server-side revocation is not claimed; an explicit warning is shown. The test also verifies safe CLI/startup diagnostics with synthetic secrets. No production outage or deployment is exercised.
