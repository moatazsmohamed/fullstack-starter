# Contributing

Use a focused fork/branch from a clean checkout. Discuss substantial behavior
changes first, keep the existing license, and preserve compatibility unless a
breaking change is specifically agreed.

## Reproduce before opening a PR

Follow the [isolated quickstart](docs/quickstart.md): Node 22.13+ on major 22,
npm 10/11, PostgreSQL 17, new numeric-loopback disposable database, locked
`npm ci`, then `npm run setup`. Verify the toolchain, run the checks in
sequence, and leave the database running for the remaining smoke tests:

```sh
npm run toolchain:check -- --database
npm run format:check
npm run lint
npm run env:check
npm run typecheck
npm test
npm run build
npm run test:smoke
npx playwright install chromium
npm run test:browser
npm run test:a11y
```

For Chromium on a fresh Linux host, use `npx playwright install --with-deps chromium`
if system libraries are missing. The smoke commands start and stop the built app.
Do not run these commands against a shared, production or other person's database.

CI uses the pinned Playwright Chromium build for actual public Arabic RTL and
English LTR browser navigation, search, detail, locale switch and automated
accessibility checks at 320 CSS px. Native screen-reader speech, Firefox,
WebKit/Safari, and physical mobile devices are **not verified by this matrix**.
For browser/UI changes, report actual browser/version, viewport, locale, keyboard
and visible behavior; consult [accessibility verification](docs/ACCESSIBILITY.md).

For protected behavior changes, use a separate disposable database as described
in the README and run the relevant `npm run test:auth-security`, then
`RUN_ADMIN_SMOKE=1 npm run test:a11y -- --input-security`. Never point fixture
mutation commands at real data. For database or configuration changes, see
[migration recovery](docs/migration-recovery.md), [troubleshooting](docs/troubleshooting.md)
and [hosting rehearsal](docs/hosting-rehearsal.md); use the corresponding
existing CI test rather than modifying production. Review the complete
[CI workflow](.github/workflows/ci.yml), including audit information, protected
flows, staging rehearsal and conditional failure diagnostics.

## Pull request acceptance

- [ ] Explain why the change is needed, exactly what is changed, and what is out of scope.
- [ ] Add tests that fail on the old behavior where practical; record actual commands and results (including skipped or unavailable checks).
- [ ] Verify existing API fields/statuses and locale/RTL/LTR behavior for affected paths.
- [ ] Use synthetic inputs, no vault/production credentials or personal data. For mutations, migration or recovery, show the actual disposable target and retained invariants without printing its credentials.
- [ ] Inspect the exact PR head's push and pull-request CI runs, including failures/skips, not an older successful run.
- [ ] Update affected public docs and links; distinguish repository art, actual screenshots and simulations.
- [ ] Report dependency, schema, license, deployment or data/retention changes explicitly and obtain separate approval when required. Passing CI is not production deployment approval.
- [ ] Report known limitations and unverified browsers, devices or assistive technology. Use [SECURITY.md](SECURITY.md) for vulnerability reporting, not public secrets.

The [public claims audit](docs/public-claims.md) checks the README and contributor
entry points against the actual built fixture and script names. A green CI run
supports the covered behavior only; it is not a guarantee of security,
accessibility compliance or compatibility on untested devices.
