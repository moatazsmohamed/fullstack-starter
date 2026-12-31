# Start a separate project without sample content

Use the Starter as a foundation for **your own** project. The existing
repository, live services and databases are not affected. On GitHub, use the
repository's **Use this template → Create a new repository** option if enabled,
and choose the new repo visibility deliberately. If the template option is not
available, export a tracked source snapshot locally into a **new, empty** folder.
Do not copy another working directory's untracked files, credentials or history.

For a local tracked-source export, start inside a clean committed checkout of
Starter; choose a new sibling directory which does not already exist:

```bash
set -euo pipefail
mkdir ../my-starter-project
git archive HEAD | tar -x -C ../my-starter-project
cd ../my-starter-project
git init -b main
```

For a GitHub template clone, skip those commands and work in the new clone.
Keep the MIT license and required copyright notices; set your own README,
project identity, remote and release process. Review the README banner,
`docs/project-profile.svg`, the bilingual labels/metadata in
`src/lib/localization.ts`, and the explicit source link in
`src/components/public-resource-page.tsx`. Retain the Arabic/English dictionary
keys, language/dir values, and logical CSS semantics. Review CI before enabling
it in your new repository; the existing smoke intentionally tests the baseline
sample slugs, so replace those expectations with your own synthetic fixtures as
your new project diverges.

## Start with an empty database

In the new checkout, choose a new unique local Compose project, database and
unused port following [the isolated quickstart](quickstart.md). Never use
another project’s .env, DATABASE_URL or volume. With that environment exported
and your new database running:

```bash
npm ci
npm run db:generate
npm run db:deploy
npm run env:check
npm run build
npm run start -- --hostname 127.0.0.1 --port 3000
```

This deliberately omits `npm run setup` and `npm run db:seed`, because both
would insert sample resources. Open `/`, `/en`, and `/api/resources`: a fresh
database has an empty catalog, not an unavailable/error state. Configure the
separate local single-operator admin using the README only if you need it.

## If you loaded the examples

There is **no bulk removal command**. The three shipped slugs are
`quick-start-guide`, `rtl-interface-notes` and `safe-api-basics`. A slug
alone does not establish ownership: an edited resource using that slug belongs
to your project. Inspect the actual row, description, translation, revision
and category; leave anything customized or uncertain alone. Use the protected
resource editor to archive a selected, unneeded sample first. Check the Arabic
and English public routes and API no longer expose that resource. Archiving
is reversible to draft. If you truly need permanent removal, separately
confirm the deletion of that archived resource in the editor. Do not perform
SQL DELETE/TRUNCATE, reset migrations, or remove a volume to clear examples.
Do not rerun setup/seed after deletion, because missing example slugs would
be inserted again. Update the seed logic in your own project before planning
future seeding; update example-specific fixtures and English fallback mappings
as appropriate. Authored translations and custom resources should never be
discarded merely because their slugs overlap.

## Verification and scope

The CI catalog fixture exports committed tracked files to a fresh isolated
directory and checks the exact lockfile and absence of .git, .env, generated
client, build and dependencies. It reuses CI's already frozen dependency install
for its new source copy, generates the client there and migrates a fresh
randomly named PostgreSQL database **without seeding**. It starts the existing
built template to check real Arabic/English empty catalogs and empty API, then
runs the optional seed from the exported source. It archives and deletes only two reviewed,
unchanged synthetic examples individually through
the real protected endpoint; the edited sample slug, custom resource/product,
all other fixture rows and the original CI database are preserved. Audit
actions and public 404s are checked. This is not an actual remote repository
creation, production cleanup, or deployment.
