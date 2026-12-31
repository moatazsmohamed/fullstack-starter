# Published claim and link audit

This is a reusable source repository, not a hosted store or a production readiness
certificate. The README image `docs/project-profile.svg` is a decorative identity
banner; it is not a screenshot. There are no application screenshots embedded
in the README. The app's two SVG favicons are actual public assets.

The [README](../README.md) and [contribution guide](../CONTRIBUTING.md) describe
the following verification boundaries. Run the [quickstart](quickstart.md) on a
new disposable database; CI additionally runs the existing staging rehearsal and
real Chromium suite.

| Claim / link                                | Evidence                                                                                                                                                                                                                                      |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public Arabic and English resource catalogs | Built server serves / and /en with correct HTML language and text direction; seeded resources have the same stable source slugs.                                                                                                              |
| Three built-in example translations         | Only apply when original text matches; authored translations take precedence, otherwise the original Arabic text and language/dir remain. Existing catalog and admin lifecycle regression tests exercise authored and untranslated cases.     |
| Detail links and language switch            | Follow all six seed detail links, both locale links per detail, and the back-to-catalog link; no external navigation is needed.                                                                                                               |
| Public JSON                                 | Actual list response contains only slug, title and description per row, with original Arabic text; detail has the same three source fields.                                                                                                   |
| Product and resource admin                  | /admin redirects to Arabic login; default configuration has no password input and rejects session creation. The separately opted-in admin smoke covers mutations. There is no public storefront.                                              |
| Source link                                 | App and README identify the same repository. The audit validates the target URL string but does not visit external sites; a successful clone separately establishes repository access, not future availability.                               |
| Local docs and image references             | The audit checks the Markdown repository paths and image src against files in the checkout, and confirms README's image is the decorative banner.                                                                                             |
| Accessibility, performance, safety          | See [accessibility](ACCESSIBILITY.md), [performance](performance-baseline.md) and [hosting rehearsal](hosting-rehearsal.md) for test scope. No device, native assistive technology, production latency or security certification is inferred. |

The CI rehearsal uses the actual built Next.js server and a newly migrated synthetic
database. It reports fixed result labels only. The checks for links, docs and
command names are intentionally scoped to the public README and contributor
entry points; they are not an exhaustive crawler for remote links, every possible
route, or all Markdown syntax. See [troubleshooting](troubleshooting.md) for
negative cases and a safe recovery path.
