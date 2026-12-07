# ADR-003: Shared design system with Angular Material M3 + Tailwind v4

**Status:** Proposed
**Date:** 2026-12-06
**Deciders:** Darshan Bangoria

## Context
- The public site uses Tailwind 3 with an `ayurveda` palette (`#6b7c5e` olive, `#b8a896` sand, `#f5f3f0` background, `#d4af37` gold). It has many hardcoded hex values (`#4A4C3F`, `#5A5C4A`) in templates and uses the Inter/Lato fonts.
- The admin uses Angular Material with an **M2** theme built on the same olive, more than 80 manual `--mdc-*` overrides, Bootstrap 5, and Roboto.
- The user wants a "similar base theme", Material, and animations.
- `@angular/animations` is deprecated in favour of native `animate.enter` / `animate.leave` and CSS.

## Decision
- **One token source** (`styles/_tokens.scss`) defines brand colours, type scale, radii, elevation and motion as CSS custom properties.
- **Angular Material 22 with an M3 theme** via `mat.theme()`. The primary palette is generated from olive `#6b7c5e` and the tertiary from sand/gold. Component tweaks go through `mat.<component>-overrides()` instead of raw `--mdc-*` variables. Used in **both** areas: forms, dialogs, menus, snackbars and tables.
- **Tailwind v4** (`@theme` mapped to the same CSS variables) handles layout, spacing and marketing sections on the public site. **Bootstrap is removed.**
- **Motion:** `animate.enter/leave`, CSS keyframes, router `withViewTransitions()`, and an `appReveal` IntersectionObserver directive. Everything is gated by `prefers-reduced-motion`. `@angular/animations` is removed.
- **Fonts:** self-hosted. A display serif for headings and Lato for body (final choice: PRD Q5).

## Options considered

### A. Material M3 + Tailwind v4 on shared tokens (**chosen**)
| Complexity | Medium | Cost | $0 | Familiarity | Both already in use |

**Pros:** accessible, well-tested components plus fast layout utilities; one palette everywhere. **Cons:** two styling systems to keep in sync, which tokens reduce.

### B. Material only (no Tailwind)
**Pros:** one system. **Cons:** rewriting all of the public site's utility markup as SCSS; marketing layouts are slower to build.

### C. Tailwind only + headless CDK (no Material)
**Pros:** full visual control. **Cons:** rebuilding datepicker, table, dialog and form fields for admin; conflicts with the "use Material" request.

## Trade-off analysis
Material gives the admin its components for free. Tailwind keeps the public redesign fast. Pointing both at the same CSS variables avoids drift. The cost is a small bridging layer (`@theme { --color-primary: var(--app-primary) … }`).

## Consequences
- Easier: brand tweaks happen in one file; admin and public look like one product; dark mode becomes possible later.
- Harder: check WCAG contrast for olive on sand (`#6b7c5e` on `#f5f3f0` needs verifying for small text; darken it for body text if needed).
- Revisit: if Tailwind usage shrinks to near zero after the redesign, consider dropping it.

## Action items
1. [ ] Build `_tokens.scss`, `_theme.scss`, `tailwind.css`; remove M2 palette and `--mdc-*` overrides.
2. [ ] Shared primitives in `shared/ui` + dev-only kitchen-sink route for review.
3. [ ] Motion tokens + `appReveal` directive; delete `@angular/animations` usage.
4. [ ] Contrast audit of every token pair.
