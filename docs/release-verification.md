# Fullstack Starter — release candidate notes and acceptance matrix

**Candidate, January 1, 2027.** This is source-repository release preparation for
maintainer review. It is not a GitHub release, tag, package publication, hosted
preview, production deployment, security certification, or assertion that every
numbered milestone is complete. The manifest version remains `0.1.0`.

## What's in the candidate

- Arabic RTL and English LTR catalog/detail routes, authored translations with
  source fallback, localized discovery, bounded literal search and pagination,
  and the original public JSON wire contract.
- Closed-by-default, single-operator product/resource administration with scoped
  origin/session checks, publication/archive/restore, validation, revision guards,
  and a minimal transactional destructive-action audit example.
- Seven existing additive migrations, reproducible newcomer setup and safe
  fixture-only backup/import/recovery guides. No new migration, schema, license or
  dependency resolution is part of this candidate.
- Actual Chromium checks, semantic direction/contrast safeguards, isolated browser
  networking, redacted CI diagnostics, dependency review and performance evidence
  for synthetic catalog fixtures.
- Corrected supported development toolchain: Node **22.13.0 or later on major
  22**, npm 10 or 11, and PostgreSQL 17. This corrects a mismatch with existing
  locked ESLint 10 engine requirements; only the root engine declarations change,
  not dependency versions, ranges, integrity values or resolved URLs.

## Exact evidence before this candidate

Baseline `bb1664024476a5c4c46805686541d9999e3218d4` is the merged default branch
following [PR 48](https://github.com/moatazsmohamed/fullstack-starter/pull/48).
Its exact [post-merge CI run](https://github.com/moatazsmohamed/fullstack-starter/actions/runs/53038548664)
passed 38 steps; the failure-only screenshot upload was intentionally skipped.
Exact candidate push and pull-request checks must pass separately; the baseline
result cannot certify a later head. See [ROADMAP](../ROADMAP.md) for the individual
acceptance milestones and historical pull requests.

| Numbered scope | State at baseline                    | Verification and boundary                                                                                                                                                                                             |
| -------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1–20           | Merged/tested                        | Bilingual catalog/discovery, protected resource editor, details, keyboard/reflow/reduced-motion and axe; PRs 20–24.                                                                                                   |
| 21             | **Partial, not counted**             | Semantic tree, keyboard and layout verified; native screen-reader speech and locale pronunciation require actual NVDA/VoiceOver or comparable AT.                                                                     |
| 22–40          | Merged/tested                        | Metadata, robots/sitemap, translation migration/source fallback, resource validation, conflicts, publication, archive and categories; PRs 25–28.                                                                      |
| 41–56          | Merged/tested                        | Product forms and exact cents, reauthentication, minimal audit, stable API, header policy and safe missing-DB responses; PRs 29–33.                                                                                   |
| 57–64          | Merged/tested                        | Synthetic login rate/concurrency, malformed input, wildcard and escaping, advisory reporting and secret scan; PRs 34–36.                                                                                              |
| 65             | **Test-only, not merged or counted** | Existing index review is merged; compact index experiment [draft PR 37](https://github.com/moatazsmohamed/fullstack-starter/pull/37) was explicitly prepared/tested only. The proposed migration is absent from main. |
| 66–80          | Merged/tested                        | Disposable fixture backup/import, migration recovery, newcomer setup, clean Node build, seed preservation, catalog fixtures, network-isolated browser and redacted CI summary; PRs 38–42.                             |
| 81–89          | Merged/tested                        | Synthetic screenshot diagnostics, read-only dependency proposals, direction lint, locale parity, protected-extension walkthroughs, template setup and design tokens; PRs 43–45.                                       |
| 90–95          | Merged/tested                        | Scoped native coverage, measured local bundles, synthetic 30k-row catalog profile, narrowed deep-page query, isolated hosting rehearsal and opt-in test; PRs 46–47. No production latency claim.                      |
| 96–98          | Merged/tested                        | Actual public claims and route/link/API checks, unmigrated DB recovery and occupied port proof, contributor checklist; PR 48.                                                                                         |
| 99             | Candidate                            | Independent supported-minimum reproduction plus local evidence below; requires successful distinct workflow including actual browser.                                                                                 |
| 100            | Candidate                            | This exact evidence matrix and candidate notes; requires candidate review and CI.                                                                                                                                     |

**Count:** baseline has 96 verified, merged milestones (1–20, 22–64, 66–98).
If the two remaining candidate gates pass and are merged, the count becomes
98, not 100. The two explicit exclusions cannot silently become complete.

## Independent reproduction, not the ordinary CI clean-checkout check

The local reproduction used a new Debian 13 x86_64 checkout of the exact baseline,
not a reused CI artifact. Official Node binaries had their SHA-256 hashes verified
against Node's published checksum list. PostgreSQL and distro Chromium packages
were retrieved through Debian's signed package index and extracted under temporary
storage only. No system packages, project dependency resolutions, private data or
hosting settings were changed.

| Gate                                               | Observed local result                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Previous stated minimum, Node 22.12.0 / npm 10.9.0 | Ordinary install emitted unsupported-engine warnings for installed ESLint 10 packages. Strict `npm ci --engine-strict --ignore-scripts` exited 1 (`EBADENGINE`, `@eslint/config-array@0.23.7` requires `^22.13.0` on Node 22). The ordinary lint/unit/build happened to pass; that is not supported engine compatibility.                                                                                       |
| Corrected minimum, Node 22.13.0 / npm 10.9.2       | Second clean clone; strict install succeeded (531 packages). Root manifest and lockfile hashes were identical before/after install. Existing ESLint peer compatibility warnings remain, and are not suppressed. Actual updated diagnostics rejects 22.12.0 with exit 1.                                                                                                                                         |
| PostgreSQL 17.12                                   | New password-protected cluster and fresh numeric-loopback DB. All seven checked-in migrations applied. Host disallows Unix socket binding, so the isolated server used TCP; the usual Prisma seed CLI failed on tsx IPC. On a distinct new empty fixture the exact checked-in seed source executed via `node --import tsx prisma/seed.ts`, inserted three examples, and read-only toolchain diagnostics passed. |
| Runtime/app                                        | Format, lint, environment validation, typecheck, 281/28 unit tests, production Next 16.5.3 build and built HTTP public smoke passed in the corrected working tree.                                                                                                                                                                                                                                              |
| Independent local Chromium                         | Locked Playwright browser download encountered HTTP 403. Signed Debian Chromium 156.0.8078.79 was obtained separately; process startup was refused by host socket/ptrace policy. **No local browser or local axe pass is claimed.**                                                                                                                                                                             |

The distinct [minimum-version reproduction workflow](../.github/workflows/release-reproduction.yml)
uses an Ubuntu 22.04 runner, exact candidate SHA, Node 22.13.0, no cache, strict
install, new runner-owned PostgreSQL 17 service, normal newcomer setup, built
HTTP smoke and real locked Chromium/public and protected axe checks. It runs
only on changes to the listed release/toolchain files. Ordinary CI remains
separate and covers the broader regression suite. Only exact candidate workflow
results, with the browser stage actually passing, complete milestone 99.

## Known limits and release decision

- Native assistive technology and physical devices remain unverified; automated
  axe and Chromium checks do not establish WCAG conformance. See
  [accessibility verification](ACCESSIBILITY.md).
- The application is a single-operator example, not a complete identity platform;
  CSP remains report-only. Enable admin only in a separately configured, intended
  private environment. The advisory workflow reports findings; prior checks
  surfaced minimatch/mysql2 and Prisma's transitive advisory. A passing report
  is not proof of no vulnerabilities. No package update is made here.
- The compact index is explicitly excluded from release scope. Do not apply or
  merge its migration without separate review and approval. Independent synthetic
  query evidence is not a substitute for production workload measurement.
- Hosting and migration rehearsals use isolated synthetic fixtures. Provider,
  DNS, TLS, proxy/CDN behavior, production connections, data retention and backup
  recovery must be separately verified by the actual deployment owner.
- Before accepting: inspect both exact candidate workflow runs and ordinary CI,
  confirm no unintended package/schema/permission/licensing changes, and require
  the maintainer's normal protected-branch review and merge. Leave the release
  tag, package version and any production deployment untouched.
