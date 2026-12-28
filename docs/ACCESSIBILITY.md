# Accessibility verification, Updates 16–21

This document records the scope of the candidate batch, not a claim of WCAG compliance.

## Reproduce

Use Node 22, the normal development PostgreSQL fixture on loopback, `npm ci`, `npx playwright install chromium`, `npm run setup`, and `npm run build`. Set `SMOKE_HOST=127.0.0.1` and run `npm run test:a11y`. For the complete existing protected admin behavior in the same disposable environment, also set `RUN_ADMIN_SMOKE=1`. The test does not send external browser requests.

- Four routes receive axe WCAG A/AA rule checks (including 2.1 and relevant 2.2 tags).
- Both catalogs must have the correct HTML language and direction, a named search box, and a visible keyboard focus ring. First Tab followed by Enter must focus the search field.
- Both resource detail pages must have a named breadcrumb, a current-page indicator and an accessible library-back link.
- All four pages must reflow without horizontal scrolling at **320 CSS pixels**, the effective viewport for 1280 CSS pixels at 400% zoom. This is viewport-based reflow verification, not a physical browser toolbar zoom exercise.
- Chromium is asked to emulate the reduced-motion preference. A short synthetic style probe checks that animation, transition and smooth-scroll styles are overridden by the actual site stylesheet.
- Accessibility-tree snapshots are printed and an ordered sequence of expected landmarks and elements is asserted.

## Observed on isolated PostgreSQL fixture and real Chromium

| Route                             | Passing axe rules | Violations | Incomplete |
| --------------------------------- | ----------------: | ---------: | ---------: |
| `/`                               |                26 |          0 |          0 |
| `/resources/quick-start-guide`    |                24 |          0 |          0 |
| `/en`                             |                26 |          0 |          0 |
| `/en/resources/quick-start-guide` |                24 |          0 |          0 |

All additional keyboard, reflow, motion and breadcrumb checks passed. The standard production HTTP smoke including protected admin behavior also passed. Results apply only to those four fixture routes, versions and exercised states.

### Manual Chromium accessibility-tree review

The Arabic detail exposes navigation “مسار التنقّل” with a list, library return link and current resource; language navigation follows. The article exposes its Arabic level-one title, description and resource code. The following share region contains its level-two heading, copy button, direct link and status. The English detail exposes the same semantic order with translated labels. This is a manual review of Chromium's accessibility representation and keyboard behavior, **not** a native screen-reader speech review.

### Remaining native verification (Update 21 — partial, not complete)

The test environment does not provide a native screen reader. On a supported computer with a screen reader, e.g. NVDA or VoiceOver, inspect both locales, specifically:

1. Confirm the page language and actual pronunciation when switching language. Test an untranslated Arabic resource on the English route.
2. Navigate from the catalog via landmark and heading shortcuts; verify search label, skip link and result status.
3. Check breadcrumbs, language navigation, level-one title, description and share status announcement.
4. Confirm navigation and reading order using actual assistive technology, not visual order alone.
5. Log browser, screen reader version, test date, observed unexpected announcements or issues. Keep this item partial until this verification is performed.

No full conformance claim is made.
