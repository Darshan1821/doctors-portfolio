# ADR-001: Merge admin-portal into the public app

**Status:** Proposed
**Date:** 2026-12-06
**Deciders:** Darshan Bangoria

## Context
`admin-portal` and `shreya-portfolio` are separate Angular 19 repos on the same Firebase project. They copy the same `models.ts`, Firebase config and services (doctor, clinic, treatment, feedback, query, faq), and the copies have already drifted (`categoryName` vs `doctorName`/`clinicName`). Each has its own CI and Hosting site, and they use different design stacks (Tailwind vs Material + Bootstrap). A change to the data model needs coordinated edits in both repos.

## Update (2026-12-06, PRD v0.3)
Scope grew from "public + admin" to **four areas in one app**: hero site `/`, patient portal `/patient`, doctor portal `/doctor`, admin `/admin`. The same reasoning applies even more strongly: all four share models, the booking/clinical data layer, the auth/role guards and the design system. The single Firebase Hosting domain (`dr-shreya-patel.web.app`) also makes one origin simplest for Google sign-in and cookies. Each area is a lazy route tree with its own shell. Lint boundaries forbid cross-area imports, and admin code may never import clinical features.

**Repository (owner decision, 2026-12-06):** the unified app is built **greenfield in a new repo, [`doctors-portfolio`](https://github.com/Darshan1821/doctors-portfolio)**. Both legacy repos stay untouched and keep serving until cutover (P10). Legacy code is ported by reading, not by moving git history.

## Decision (original)
Use **one Angular application** in this repo. The public site lives at `/` and the admin area at `/admin`. Both share `data/` (models + repositories), `core/` and the design tokens. Admin routes are lazy-loaded, client-rendered and `noindex`. ESLint boundary rules stop public code importing admin code. The old `admin-portal-76` Hosting site redirects to `/admin`, and the `admin-portal` repo is archived.

## Options considered

### A. Single app, `/admin` lazy route area (**chosen**)
| Dimension | Assessment |
|---|---|
| Complexity | Low: routing + lint boundaries |
| Cost | $0, one Hosting site |
| Scalability | Fine for a clinic site; lazy chunks keep admin code out of public bundle |
| Team familiarity | High: same patterns admin-portal already uses |

**Pros:** one model/repository layer, one theme, one CI. **Cons:** admin and public deploy together; bundle boundaries need discipline.

### B. Angular workspace with two apps + shared library (`projects/public`, `projects/admin`, `projects/shared`)
| Complexity | Medium | Cost | $0 (two Hosting sites) | Scalability | Strong isolation |

**Pros:** independent deploys, hard isolation. **Cons:** library build and config overhead, two app shells, more than this team needs.

### C. Keep separate repos, publish shared npm package
**Cons:** versioning overhead for a two-person project; doesn't solve design drift. Rejected.

## Trade-off analysis
For a single-clinic site, independent deploys (B) are worth less than the simplicity of A. Lazy loading plus lint boundaries give most of B's isolation. If a second consumer appears (e.g. a mobile app), the `data/` folder can be extracted into a library later.

## Consequences
- Easier: one source of truth for models and rules; design changes land everywhere.
- Harder: need to watch that CKEditor, mat-table and similar packages stay in admin chunks (bundle report in CI).
- Revisit: if admin grows a separate team or release cadence.

## Action items
1. [ ] Create `features/admin/**` and port components (P4).
2. [ ] ESLint `no-restricted-imports` boundaries.
3. [ ] Hosting redirect from `admin-portal-76` to `/admin`; archive repo (P6).
