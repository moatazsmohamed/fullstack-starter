# Semantic starter design tokens

Public surfaces now use the CSS custom properties in
[`src/app/globals.css`](../src/app/globals.css). Customize that palette rather
than scattering color literals through route CSS. Both Arabic RTL and English
LTR use the same roles; color never sets language or direction. The existing
Arabic-only admin uses its scoped `--admin-*` palette, sharing the new
higher-contrast control-border and focus roles.

| Public token (prefix `--starter-`)                                            | Use and intended pair                                                                                |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `canvas`, `surface`                                                           | Page background (#f5f7f2) and opaque cards/controls (#ffffff).                                       |
| `ink`, `base-ink`, `muted`                                                    | Main/body text and supporting text on light backgrounds.                                             |
| `brand`, `secondary-action`, `selected`                                       | Dark green hero or action; underlined public links; active control with surface-colored text.        |
| `brand-mark-text`, `hero-text`, `hero-accent`, `hero-muted`, `hero-chip-text` | Light text on dark `brand` only.                                                                     |
| `metric-surface`, `metric-text`, `metric-accent`                              | Dark metric tile and its own light label/value colors.                                               |
| `code-surface`, `code-text`, `badge-surface`                                  | Resource identifier (code text) or category (brand text) on tinted light surface.                    |
| `warning-surface`, `warning-text`, `detail-warning-text`                      | Text-labelled fallback state, not a color-only status.                                               |
| `empty-text`                                                                  | Empty catalog message on surface.                                                                    |
| `control-border`, `focus`                                                     | Darkened field/button edge (#687f70) and visible keyboard outline (#a15913) on light surface/canvas. |
| `divider`, `hero-border`, `empty-border`, `language-border`                   | Decorative grouping; never use these as the only indication of an interactive control.               |

The documented opaque foreground/background pairs are tested at 4.5:1 for
normal text, and control-border/focus at 3:1 against both light surfaces.
The actual AR/EN Chromium a11y flow also calculates computed contrast for hero,
card title/paragraph, selected locale, search field/select borders, keyboard
focus and detail heading/body; it uses the rendered CSS rather than assuming
the token values were applied. Existing axe checks, keyboard reading order and
320px reflow tests still run.

The admin has its own ink/muted/surface, accent/accent-dark, warning and danger
palette; use text labels for states and errors, preserve native validation
and visible keyboard focus. Its input/select/textarea border and outline now
use the shared roles. Decorative borders, translucent shadows, native disabled
controls, forced-colors, screen-reader usability and any new surface still
need separate review. These specific numerical checks and zero automated
violations do not establish full accessibility compliance.

When changing a token, adjust its paired foreground/background together; run
`npm test`, `npm run lint`, and the real `npm run test:a11y` on the documented
isolated build before publishing. Avoid moving light hero colors onto white or
using muted decorative dividers for field boundaries.
