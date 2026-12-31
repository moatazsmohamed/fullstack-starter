# Review workflows

## Safe browser failure screenshot

The local browser smoke's CI-only failure handler creates a fresh, offline Chromium
context and reconstructs a diagnostic from a fixed locale and checkpoint allowlist.
It does **not** photograph the failing application, admin routes, recorded browser
state, URL, assertion/error message, database data, environment values or logs.
This protects against accidentally uploading unexpected content from a broken page.
The uploaded diagnostic is a screenshot of a synthetic test report, **not** visual
evidence of the actual app defect. Use it to identify the check to reproduce on a
disposable database; inspect actual UI locally only. Failure before Chromium can
start may produce no screenshot.

CI uploads only the single fixed PNG if the browser-smoke step fails, with a
three-day retention policy. There is no trace, video, wildcard or log upload.
`node tests/browser-failure-fixture.mjs` exercises a deliberate broken browser
assertion in a subprocess (exit 7), then verifies that logs omit the canary,
the fixed PNG dimensions/signature and refusal of
arbitrary labels and overwrite; it deletes its temporary artifact. The normal app
browser regression remains unchanged in purpose.

## Dependency update proposals

From Actions → **Dependency proposals (read only)** → Run workflow, request a
direct dependency table showing declared range, exact lockfile version, and
official npm registry latest stable version. The same command is
`node scripts/dependency-proposals.mjs` from repository root. No `npm install`,
`npm update` or audit fix runs. The report fails closed when the registry/lock
cannot be validated; do not treat no report as current. Prereleases, aliases and
non-simple manifest ranges are deliberately unsupported. This does not replace
the existing advisory scan, which includes transitive packages.

For each proposed change, read official release notes, check compatibility,
security consequences and peer constraints, then request maintainer approval of
the exact change. Group coupled Prisma or React packages rather than independently
updating them. Only with approval, branch, apply the smallest reviewed manifest
or lockfile change, review the diff, and run format, lint, typecheck, unit,
build and disposable integration CI. No unattended update, PR or merge occurs.

## Public direction lint

The existing `npm run lint` checks JSX in shared `src/components`, Arabic public
routes and English public routes. It flags literal physical classes such as
`ml-4`, `right-0`, `md:text-left`, `rounded-tr-md` and inline style keys such
as `marginLeft` or `textAlign: 'right'`. Prefer `ms-4`, `end-0`,
`text-start`, `rounded-se-md`, `marginInlineStart` and `textAlign: 'end'`.
Use logical CSS properties in modules too. Genuine physical-coordinate cases
(e.g. a map pin whose screen coordinate must not reverse) need a narrowly
scoped ESLint disable comment with a written reason and manual AR/EN review:

```tsx
// eslint-disable-next-line starter-rtl/no-physical-direction -- Physical screen coordinates for map marker.
const marker = <span style={{ left: 20 }} />;
```

This is a static anti-pattern guard, not a full CSS or accessibility audit.
It does not resolve arbitrary dynamic class names, style spreads or CSS modules,
and does not change the separately scoped Arabic-only admin. Review bidi text,
icons, direction-specific transforms and responsive layout in real browsers.

## Keep public translation keys aligned

`npm test` includes a recursive parity check of the actual catalog, discovery,
detail, category and locale metadata dictionaries. Leaf keys must appear in
both languages, with the same nested shape and nonblank strings. The category
keys must exactly match the closed category vocabulary. Keep new public labels
(including accessible names) in the shared dictionaries rather than adding
one-language inline copy. Negative fixtures prove the checks fail on missing,
extra, blank and incorrectly nested values. This checks dictionary structure,
not translation quality, authored database translations or every possible
inline string; review both locales in the actual browser as before.
