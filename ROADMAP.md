# Fullstack Starter — 100 numbered acceptance milestones

This is a development roadmap, not a release count or a claim that 100 changes have shipped. Each item must have a concrete artifact, a verification step, and an actual merge before marking it shipped. Consolidate related work into coherent PRs. Keep the package a small, reusable Next.js/PostgreSQL starter; optional integrations belong in documented adapters or examples, not default production credentials. Revisit items that would add disproportionate complexity.

## Foundation

| Update | Acceptance milestone                                                                                                                        | State                                                                                                                                                                                          |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1      | Arabic RTL and English LTR public routes with language and direction metadata, seed translations, fallback, unit tests and production smoke | **Merged** [#20](https://github.com/moatazsmohamed/fullstack-starter/pull/20), main `66f65059`                                                                                                 |
| 2      | Authenticated Arabic resource editor with validated create/update/delete, duplicate protection, public visibility and existing product flow | **Merged** [#21](https://github.com/moatazsmohamed/fullstack-starter/pull/21), main `02745dc1`, CI [52296212652](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52296212652) |
| 3      | Bounded, unambiguous URL query parsing with boundary unit tests                                                                             | **Merged** [#22](https://github.com/moatazsmohamed/fullstack-starter/pull/22), main `d0734355`, CI [52309445911](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52309445911) |
| 4      | Parameterized literal search over persisted title, description and slug, including wildcard escape smoke                                    | **Merged** [#22](https://github.com/moatazsmohamed/fullstack-starter/pull/22), main `d0734355`, CI [52309445911](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52309445911) |
| 5      | English sample translation search only when the original Arabic record still matches                                                        | **Merged** [#22](https://github.com/moatazsmohamed/fullstack-starter/pull/22), main `d0734355`, CI [52309445911](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52309445911) |
| 6      | Six-record paginated discovery, deterministic slug tie-breaking and safe page caps; multi-page fixture smoke                                | **Merged** [#22](https://github.com/moatazsmohamed/fullstack-starter/pull/22), main `d0734355`, CI [52309445911](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52309445911) |
| 7      | Localized accessible native search form, result counts and distinct empty/error states                                                      | **Merged** [#22](https://github.com/moatazsmohamed/fullstack-starter/pull/22), main `d0734355`, CI [52309445911](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52309445911) |
| 8      | Language-switch and pagination links preserve validated search and page parameters                                                          | **Merged** [#22](https://github.com/moatazsmohamed/fullstack-starter/pull/22), main `d0734355`, CI [52309445911](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52309445911) |
| 9      | Reproducible documentation plus loopback smoke for discovery, original API and admin regression                                             | **Merged** [#22](https://github.com/moatazsmohamed/fullstack-starter/pull/22), main `d0734355`, CI [52309445911](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52309445911) |

**Updates 10–15 are merged** [#23](https://github.com/moatazsmohamed/fullstack-starter/pull/23), main `ae4e1849`, CI [52318125969](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52318125969). **Updates 16–20 are merged** [#24](https://github.com/moatazsmohamed/fullstack-starter/pull/24), main `fadc4225`, CI [52321405083](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52321405083). Update 21 remains partial pending native screen-reader verification; **Updates 22–27 are merged** [#25](https://github.com/moatazsmohamed/fullstack-starter/pull/25), main `305280ce`, CI [52323553016](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52323553016). **Updates 28–33 are merged** [#26](https://github.com/moatazsmohamed/fullstack-starter/pull/26), main `b20610b1`, CI [52325518464](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52325518464). **Updates 34–37 are merged** [#27](https://github.com/moatazsmohamed/fullstack-starter/pull/27), main `c9800bd2`, CI [52344171444](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52344171444). **Updates 38–40 are merged** [#28](https://github.com/moatazsmohamed/fullstack-starter/pull/28), main `3c2d1435`, CI [52386958479](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52386958479). **Updates 41–43 are merged** [#29](https://github.com/moatazsmohamed/fullstack-starter/pull/29), main `5ab1d0ab`, CI [52423172058](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52423172058). **Updates 44–47 are merged** [#30](https://github.com/moatazsmohamed/fullstack-starter/pull/30), main `c2d13fe0`, CI [52455003290](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52455003290). **Updates 48–50 are merged** [#31](https://github.com/moatazsmohamed/fullstack-starter/pull/31), main `235194bc`, CI [52487887379](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52487887379). **Updates 51–53 are merged** [#32](https://github.com/moatazsmohamed/fullstack-starter/pull/32), main `636964ce`, CI [52528184693](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52528184693). **Updates 54–56 are merged** [#33](https://github.com/moatazsmohamed/fullstack-starter/pull/33), main `94c46240`, CI [52572901856](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52572901856). **Updates 57–59 are merged** [#34](https://github.com/moatazsmohamed/fullstack-starter/pull/34), main `d5e9925d`, CI [52615051576](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52615051576). **Updates 60–62 are merged** [#35](https://github.com/moatazsmohamed/fullstack-starter/pull/35), main `1fffc03a`, CI [52652706180](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52652706180). **Updates 63–64 are merged** [#36](https://github.com/moatazsmohamed/fullstack-starter/pull/36), main `f902bb23`. Update 65 remains test-only, not merged. **Updates 66–68 are merged** [#38](https://github.com/moatazsmohamed/fullstack-starter/pull/38), main `56d90a70`, CI [52718640697](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52718640697). **Updates 69–71 are merged** [#39](https://github.com/moatazsmohamed/fullstack-starter/pull/39), main `eb9ae91d`, CI [52755969021](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52755969021). **Updates 72–74 are merged** [#40](https://github.com/moatazsmohamed/fullstack-starter/pull/40), main `9ae79a89`, CI [52798745903](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52798745903). **Updates 75–77 are merged** [#41](https://github.com/moatazsmohamed/fullstack-starter/pull/41), main `27a74d5e`, CI [52841483351](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/52841483351). Updates 78–98 are merged as detailed below; 99–100 are candidates in this branch.

## Discovery and accessible interaction

10. Add keyboard skip navigation to the public catalog; verify focus reaches the search results. — **merged** #23.
11. Add a public resource detail route resolving slug and returning a proper 404 for missing records. — **merged** #23.
12. Link resource cards to detail routes with visible keyboard focus and descriptive accessible names. — **merged** #23.
13. Add localized detail metadata and document language/direction; retain original-source fallback. — **merged** #23.
14. Add localized not-found pages with a useful path back to the catalog. — **merged** #23.
15. Provide a URL-safe share/copy-link action with a non-JavaScript fallback. — **merged** #23.
16. Add resource detail breadcrumbs with RTL/LTR layout and semantic navigation. — **merged** #24.
17. Check 320px and 400% zoom layouts and fix any verified overflow. — **merged** #24.
18. Add reduced-motion-safe styling and verify the accessibility preference is honored. — **merged** #24.
19. Add an accessibility audit script with an actionable report for key routes. — **merged** #24.
20. Run automated browser checks for keyboard navigation, focus visibility and form labels. — **merged** #24.
21. Verify screen-reader reading order manually in both locales; document known limits. — **Partial:** Chromium accessibility-tree order is tested and printed for manual review; native assistive-technology speech test remains open.
22. Add localized document titles and descriptions for all public routes. — **merged** #25.
23. Add explicit static and localized favicon assets appropriate to the starter. — **merged** #25.
24. Add a sitemap of public paths excluding admin and noncanonical filtered URLs. — **merged** #25.
25. Add robots rules excluding administration without implying they are authorization. — **merged** #25.

## Content and administration

26. Add English translation fields via a safe optional migration and validate bilingual source editing. — **merged** #25.
27. Preserve existing original Arabic records during migration; prove fixture upgrade. — **merged** #25.
28. Provide locale-aware public content selection that does not overwrite missing translations. — merged #26.
29. Add explicit "translation missing" information to the admin resource list. — merged #26.
30. Add admin resource search with bounded input and stable results. — merged #26.
31. Add admin validation error descriptions associated with individual fields. — merged #26.
32. Preserve safe drafts when validation fails without logging submitted content. — merged #26.
33. Add resource edit conflict detection with a test of concurrent submissions. — merged #26.
34. Add optional resource publication state using migration and explicit publish action. — **merged** #27.
35. Prove unpublished resources never appear on public list, detail, or API. — **merged** #27.
36. Add reversible resource archive and restore behavior rather than immediate permanent removal. — **merged** #27.
37. Document archive versus permanent deletion and test each action. — **merged** #27.
38. Add category labels with predictable query behavior and a safe default. — **merged** #28.
39. Add keyboard-accessible category filters on the public catalog. — **merged** #28.
40. Add admin category edit validation and duplicate handling. — **merged** #28.
41. Add product admin field-specific errors while preserving cents precision. — merged #29; fixed issue codes, accessible field feedback and exact integer cents.
42. Add product admin search and stable paginated sort. — merged #29; bounded literal query, tie-breaker, filter-preserving links and POST.
43. Add stale-session handling on admin form submission without losing trust boundaries. — merged #29; explicit re-login, allowlisted area and no automatic replay.
44. Add a minimal destructive-action audit log excluding secrets and raw request bodies. — merged #30; transactional delete/archive events.
45. Add audit log retention policy, local prune command and tests with synthetic records. — merged #30; guarded 90-day dry-run/apply.

## API, security and data integrity

46. Define a typed resource response contract and add contract tests for old clients. — merged #30; explicit wire type and field projection.
47. Document examples of errors and status codes; align integration assertions. — merged #30; actual route status/error tests and HTTP legacy shape.
48. Provide public resource detail API with bounded lookup and explicit 404. — merged #31.
49. Add documented optional API discovery parameters without changing legacy defaults. — merged #31.
50. Add a compatibility regression test with an old API consumer fixture. — merged #31.
51. Add explicit no-store policies on authenticated pages and form responses; verify headers. — merged #32.
52. Add sensitive-page referrer policy and confirm it via real response checks. — merged #32.
53. Review a minimal CSP against both rendered applications; add a report-only example first. — merged #32.
54. Verify supported security headers and actual Next.js compatibility before enforcement. — merged #33; nosniff and DENY, report-only CSP unchanged.
55. Add a non-invasive startup environment validator with actionable errors and no secret output. — merged #33; shared syntax checks and value-free startup/CLI diagnostics.
56. Test missing database configuration and safe app failure messaging. — merged #33; fresh server with absent and malformed DB URL, safe local fallback.
57. Test invalid admin origin, absent password, malformed cookie and expired session behavior. — merged #34; disabled configurations and denied mutations on built server, malformed request/cookie cases, synthetic expired session.
58. Test login rate limiting with deterministic time fixtures, never live users. — merged #34; 10-attempt boundary, saturation, fixed expiry, explicit database-clock reset and successful-login cleanup.
59. Test concurrent login attempts against the isolated database. — merged #34; 16 overlapping HTTP requests across two independent Next servers, one disposable PostgreSQL singleton; recovery and cross-replica revocation.
60. Add form content-type, malformed encoding and oversized-body integration regression tests. — merged #35; strict UTF-8 component decoding, native/enhanced forms, declared and chunked 48 KiB overflow, denied malformed login without attempt consumption.
61. Expand input tests for mixed-script Unicode, control characters, slug length and case. — merged #35; mixed-script positive/negative bounds, control errors before writes, 80-character slug and 128-character ID, search without half-surrogate.
62. Test escaped database query wildcard behavior and untrusted HTML output. — merged #35; disposable PostgreSQL literal percent, underscore and backslash positives and decoys, API and real AR/EN Chromium catalog/detail/admin, inert HTML-looking text.
63. Add dependency audit reporting to CI; do not silence findings with blanket overrides. — merged #36; all-severity package summary, registry failures distinct from findings, no dependency upgrades.
64. Add a repeatable secret-scanning check with a safe fixture. — merged #36; local tracked-file signature scan with generated fixture tests and redacted diagnostics, not history scanning.
65. Review database indexes using synthetic query plans and add only demonstrably helpful indexes. — partial; disposable index review merged #36; independently tested compact index draft #37 is not merged or applied; permanent changes require separate migration approval.
66. Add fixture-based data backup/export of public content with a documented schema. — merged #38; fixture-only public resource projection and versioned bounded schema.
67. Add validated local-only import dry-run; report proposed inserts/updates without executing. — merged #38; read-only preview with insert/update/unchanged counts.
68. Add transactional import of validated fixture and rollback on error. — merged #38; serializable transaction, hidden-resource conflicts fail closed, synthetic roundtrip and rollback.
69. Verify migration and rollback guidance with a disposable database, preserving old records. — merged #39; exact migration SQL and historical projection with synthetic old resource/product rows.
70. Document recovery from a failed migration without deleting production data. — merged #39; real Prisma P3018/P3009 and tested resolve/retry of a synthetic obstruction; operational recovery guide.

## Developer experience and release readiness

71. Publish a newcomer quickstart that starts a disposable database and proves the running app. — merged #39; isolated Compose setup with dedicated public smoke in CI.
72. Add an optional development reset script restricted to explicit disposable loopback DB targets. — merged #40; replacement with a fresh isolated Compose database, no removal of old data.
73. Add environment variable reference with examples using placeholders only. — merged #40; documented application, local database and test settings.
74. Add a supported-toolchain diagnostics command for Node/npm/PostgreSQL. — merged #40; version-only checks with an opt-in read-only disposable database probe.
75. Run a clean checkout test on the documented supported Node 22 line. — merged #41; explicit clean artifact assertion, Node/npm version gate, unchanged lockfile, build and public smoke.
76. Validate deterministic seed reruns without clobbering custom user records. — merged #41; insert missing examples only, two repeated seeds preserve edited example fields and unrelated rows.
77. Add synthetic test fixtures for empty, small, and multipage catalogs. — merged #41; isolated new database and real Arabic/English Chromium plus API checks for zero, three, and thirteen matching published rows.
78. Add a local browser smoke command documenting its browser installation requirements. — merged #42; documented `npm run test:browser`, same built public app and real AR/EN browser navigation.
79. Make browser smoke independent of network services other than local app/database. — merged #42; exact-origin local proxy, disabled telemetry, browser routes, service-worker block and denied HTTP/WebSocket/off-origin loopback canaries.
80. Add CI test outcome summaries with failed step details and no sensitive logs. — merged #42; always-run fixed step/outcome-only Markdown summary and actual synthetic failure CLI fixture.
81. Add CI artifact capture of safe failure screenshots from synthetic fixture data. — merged #43; fixed-label isolated browser diagnostic only, deliberate assertion failure and PNG proof, conditional retention-limited artifact.
82. Add an explicit dependency update workflow that proposes reviewable changes. — merged #43; manual read-only direct lockfile/registry proposal, no mutation or install.
83. Add lint checks for new public inline RTL/LTR anti-patterns or documented exceptions. — merged #43; scoped ESLint syntax rule and positive/negative config-level fixtures.
84. Add checks for missing locale keys across the public translation dictionaries. — merged #44; recursive locale presence, shape and nonblank-string checks with real dictionaries and negative fixtures.
85. Document extending registration-free admin safely versus needing full multi-user auth. — merged #44; documented route boundary and actual disposable HTTP authorization regression for directly submitted resource mutations and fixed login destinations.
86. Provide a tested example of an additional read-only entity as a separate optional guide. — merged #44; optional category count projection of published resources, isolated real PostgreSQL fixtures, no registered route or schema change.
87. Provide a tested example of validation and protected entity editing as an optional guide. — merged #45; exact real draft update, missing session/wrong origin/unexpected field/partial translation/stale revision denial with unchanged snapshots.
88. Document creating a new project from the template and removing example content. — merged #45; tracked source export, separate migration without seed, reviewed fixture-only archive/delete actions preserve edited sample and custom records.
89. Provide starter design token documentation mapping colors to accessible semantic use. — merged #45; shared public CSS roles, stronger interactive borders, actual CSS contrast pairs and computed AR/EN browser checks.
90. Add CI coverage report for meaningful unit tests and track regressions without gaming counts. — merged #46; native line/branch/function thresholds on three exact core source modules, distinct from full Vitest suite.
91. Measure baseline initial route bundle and document reproducible local performance steps. — merged #46; fresh AR/EN browser contexts and completed route JS/CSS Resource Timing.
92. Profile synthetic large catalog list and report actionable bottlenecks. — merged #46; 30,000 synthetic rows, initial/deep/sparse query plans and actual rendered pages.
93. Fix an evidenced performance bottleneck and demonstrate before/after measurements. — merged #47; narrow deep-page keys and bounded hydration, consistent PostgreSQL snapshot, same-fixture plan comparison and deep search regression.
94. Document hosting configuration and deploy commands with a test environment only. — merged #47; tested built-server hosting contract with distinct empty then seeded fixture database, canonical origin, disabled admin.
95. Add preview/staging smoke workflow with disposable database and explicit opt-in. — merged #47; opt-in manual workflow, same guarded runner test in normal CI plus explicit refusal proof; no hosted preview created.
96. Audit all public claims, screenshots and links against the built project. — merged #48; clarify repository banner, verify tracked doc links/commands and real built catalogs, links, language and API contracts.
97. Add troubleshooting guide covering common DB, port, migration and language setup issues. — merged #48; test valid-but-unmigrated database, 503 fallback, existing migration recovery, occupied port and corrected locale routes in the isolated staging rehearsal.
98. Add contribution guide including test commands, supported browsers and PR acceptance checklist. — merged #48; command-checked contribution guide and exact existing CI/browser scope, explicit unverified cases.
99. Run a clean independent reproducibility check and record exact release candidate limitations. — candidate; strict minimum Node audit, distinct Debian local PostgreSQL/build/HTTP proof, and separate no-cache minimum-version workflow with actual Chromium required.
100.  Prepare release notes and final verified acceptance matrix; only publish/merge after maintainer approval. — candidate; [release candidate verification](docs/release-verification.md), exact merged baseline evidence and explicit open gates.
