# Extending the registration-free admin

The starter is deliberately **one operator**, not an identity system. A shared
server-only `ADMIN_PASSWORD` and exact `ADMIN_ORIGIN` enable the admin; absent
or invalid configuration disables it. Use a long unique secret from a secret
manager, HTTPS (loopback HTTP is for development only), and never put the
password in a public/client variable, log, fixture or URL. Login uses an atomic
shared attempt window and revocable database-backed 8-hour sessions. The
cookie is HttpOnly, SameSite=Strict and secure on HTTPS; the server stores a
digest, not a reusable browser token. The shared rate limit is not multi-user
rate limiting. The audit records operations, not the identity of an individual.

## A safe extension to the existing single-operator surface

Use the existing products/resources route implementations as tested templates:
`src/app/admin/resources/page.tsx` and
`src/app/admin/resources/submit/route.ts`. Keep the following invariants.

1. On each protected page, check `isAdmin()` **before** reading data. A failed
   lookup or missing session denies access. Include `robots: { index: false,
follow: false }`, dynamic rendering and the existing admin no-store headers.
   Hiding a link, middleware, or robots directives alone is not authorization.
2. Treat every mutation handler as independently reachable, even when it is
   normally called from the page. Require the exact configured origin
   (`validOrigin(request)`), then the server-side `isAdmin()` check before
   parsing form data or querying the writable entity. Missing/invalid origin
   is 403; no live session is 401 for JSON or a fixed login redirect for HTML;
   database/auth failures must fail closed.
3. Keep the bounded, strict `readForm(request)` parser and explicit validated
   fields/intent; reject duplicates, invalid lengths/types and malformed
   encodings. Never use incoming object spreads as a database update or
   caller-defined redirect targets.
4. For updates, use validated identity/revision/status predicates and atomic
   conditional writes; for destructive operations require explicit confirmation
   and transactionally record the intended audit action. Return fixed error
   codes, not database error strings or submitted personal data. Never add GET
   mutations.
5. Follow the closed login-area allowlist (`src/lib/admin-session.ts`). If
   adding a new area, extend both the allowed destinations and regression tests;
   do not accept `returnTo` URLs. Preserve logout revocation and no-store
   response behavior.

## When to replace this design

Use a maintained multi-user identity/auth framework or provider before adding
individual sign-in/registration, roles or permissions, per-person auditing,
multiple organizations, or shared administration by different people.
Model users/tenancies explicitly, enforce resource-level authorization on the
server for every read/write, isolate tenant-owned data, support account recovery,
per-principal throttling and session revocation, and verify cross-tenant denial.
Do not simulate individual accounts by assigning different shared passwords,
appending a role to a client cookie, trusting a request user ID, or relying on
the current global session flag. This guide is not a multi-user implementation
or a security certification. Plan, review and test that migration separately.

## Verification

With the disposable local PostgreSQL and build described in [quickstart](quickstart.md),
run the existing `npm run test:auth-security` (it refuses non-disposable targets)
and `npm run test:a11y -- --input-security` with the isolated admin setup used in
CI. The actual HTTP extension regression checks direct resource submissions with
absent/expired sessions and wrong origins with a valid session, verifies no
synthetic resource was written, and proves the resources login destination is
fixed while hostile and duplicate area values fall back to `/admin`. Existing
tests cover disabled config, rate limiting, revocation, validated edits, and
resource status transitions. Extend these tests for any new handler; passing
them does not establish individual-user/tenant isolation.
