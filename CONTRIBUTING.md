# Contributing

Start with the README setup. Open an issue or discussion first for substantial behavior changes; keep changes focused and preserve the existing license.

1. Fork and create a focused branch.
2. Add regression coverage for behavior changes and update the documentation.
3. Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`; for UI, verify RTL and LTR; for database changes use disposable migrations and seed.
4. Open a pull request with the motivation, scope, reproduction steps, and actual check results. Report any checks that were not run.

Do not commit secrets, personal data, or generated credentials. Use [SECURITY.md](SECURITY.md) for vulnerabilities.
