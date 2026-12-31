# Optional example: validated, protected entity editing

This is a walkthrough of a **real existing** single-operator editor rather than
a second writable route or a new model. Follow
[`admin-extension.md`](admin-extension.md) before extending it. Use the resource
editor (`/admin/resources` and `POST /admin/resources/submit`) as the tested
reference for a new entity which has a stable ID and revision. It is not a
multi-user authorization design.

## Follow the current implementation

1. In `src/app/admin/resources/page.tsx`, require a valid server-side session
   before reading any private rows. Fetch only the fields an authorized operator
   needs; the public API is separate and reads published resources only.
2. In `src/app/admin/resources/resource-form.tsx`, send the entity ID and current
   revision in hidden fields, not as proof of authorization. Preserve values
   on validation failure. The no-JS form and enhanced form share the same route.
3. In `src/app/admin/resources/submit/route.ts`, enforce the exact configured
   Origin and then `isAdmin()` **on each POST** before reading input. Do not
   trust access to an HTML form as proof of session validity.
4. `readForm()` bounds and decodes the body; `parseResourceInput()` rejects
   unexpected and duplicate keys, validates closed categories, ID syntax,
   required text and lengths, and requires both or neither English translation
   fields. Construct the write explicitly from validated fields, not the
   submitted object. Do not accept publication status from an edit form.
5. Apply an atomic conditional update using both `id` and `revision`, with
   `revision: { increment: 1 }`. A stale version returns a fixed conflict
   response; reload before editing again. Don't automatically resubmit.
6. Return fixed error codes and HTTP statuses (or the fixed native redirect),
   cache disabled, without echoing submitted values or database errors. Separate
   publish/archive/delete from edit and use the current status and revision
   predicates. Audit archive/delete transactionally; an edit does not grant
   permission to publish or delete anything.

The existing product handler demonstrates bounded price/name validation, but
does not have a revision field. Do not claim optimistic concurrency for
products. For a new entity, design the schema, identity, constraints and
authorization separately. Do not copy the resource slug/category validator for
unrelated business data.

## Test the real entry point

The disposable CI catalog regression uses an existing **draft** resource and
a new local admin session. It verifies that a direct missing-session update,
wrong-origin update with a live session, unexpected status field and incomplete
translation all fail without changing any row. The valid enhanced JSON update
returns 200 and increments exactly one row's revision without publishing it;
a stale retry returns 409 and leaves the entire snapshot unchanged. The public
detail API remains 404 for the draft. The regular admin integration also
exercises native forms, expiry and lifecycle transitions.

Run the unchanged existing smoke and unit suites against an isolated local
database as described in [quickstart](quickstart.md). CI executes the additional
protected editing proof on its own new PostgreSQL fixture. No extra writable
route, model, migration or new permission is enabled by this guide.
