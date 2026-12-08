# Progress tracker

Source of truth for what's done and what's pending. Update in the same commit as the work.
Legend: ✅ done · 🟡 in progress · ⬜ pending · ⛔ blocked · ➖ dropped

**Current phase:** P7 (booking): code done except the Playwright E2E; waiting on owner (Worker redeploy)
**Last updated:** 2026-12-07

## Summary

| Phase                         | Status | Done / Total |
| ----------------------------- | ------ | ------------ |
| PRD & decisions               | 🟡     | 10 / 11      |
| P0: Security hotfix           | 🟡     | 6 / 8        |
| P1: Foundation                | 🟡     | 11 / 13      |
| P2: Design system             | ✅     | 11 / 11      |
| P3: Hero redesign             | 🟡     | 11 / 13      |
| P4: Platform services         | 🟡     | 10 / 14      |
| P5: Admin                     | 🟡     | 8 / 10       |
| P6: Doctor onboarding & setup | ✅     | 10 / 10      |
| P7: Booking                   | 🟡     | 13 / 14      |
| P8: Clinical records          | ✅     | 11 / 11      |
| P9: Engagement & polish       | ⬜     | 0 / 11       |
| P10: Cutover                  | ⬜     | 0 / 9        |

---

## PRD & decisions

- ✅ Review current architecture of both repos
- ✅ PRD v0.1 (merge admin + redesign)
- ✅ PRD v0.2 (zero-cost; Supabase → Cloudflare Worker)
- ✅ PRD v0.3 (hero + patient + doctor + admin platform)
- ✅ PRD v1.0 (owner answers Q11–Q18; reschedule re-approval; EN/GU/HI prescriptions; never delete records)
- ✅ PRD v1.1 (WhatsApp: free click-to-chat + free 24 h service window; paid templates optional)
- ✅ ADR-001…007 (ADR-006 R2 superseded by ADR-007 clinic Google Drive)
- ✅ Free-tier capacity plan (PRD §11)
- ✅ New repo `doctors-portfolio` cloned; docs moved there; legacy repos left untouched
- ⬜ Q20: WhatsApp Cloud API number (coexistence vs new number) — needed by P4
- ✅ Implementation started

## P0: Security hotfix (new repo only; legacy code untouched)

- ✅ Interim `firestore.rules` compatible with legacy apps (admin claim for all writes; validated create-only `queries`/`feedback`; queries private; default deny)
- ✅ Rules test suite `tests/rules/` (catalogue, queries, feedback, content, non-admin users, unknown collections)
- ✅ `scripts/set-admin.mts` (grant/revoke `admin` claim; emulator mode)
- ✅ `firestore.indexes.json` covering legacy + new queries (+2 indexes found live in the console: `treatments(status,name)`, `blogs(status,createdDate desc)`)
- ⛔ Run rules tests locally: needs **JDK 21** (machine has 17); CI runs them with Java 21
- ✅ Owner: service-account key created; `set-admin` run for the admin account (2026-12-07)
- ⬜ Owner: disable public email/password sign-up in Firebase Auth console
- ✅ **Rules + indexes deployed** by owner (2026-12-07); live indexes kept; legacy sites smoke-tested OK

## P1: Foundation

- ✅ Angular 22.3 workspace (Node 24, zoneless, OnPush default, Vitest, TypeScript 6)
- ✅ Static output (`outputMode: 'static'`): hero prerendered, portals client-rendered; Express/SSR server removed
- ✅ Firebase JS SDK v13 via DI (`core/firebase`), no AngularFire; Firestore **Lite** for public reads, full SDK only in portals; Auth only in portals
- ✅ Initial bundle 874 kB → **417 kB raw / 113 kB transfer**
- ✅ Folder structure: `core/`, `data/`, `shared/`, `features/{hero,patient,doctor,admin}`
- ✅ `data/` models + repositories (clinics, treatments, doctors, content/settings)
- ✅ `AuthStore` (Google sign-in, claims → roles) + `requireRole` guard; shared sign-in page; area shells + placeholders
- ✅ Environments (prod / development→emulators); `firebase.json` (hosting rewrites, cache + security headers, emulators)
- ✅ ESLint (angular-eslint) + **boundary rules** (areas can't import each other; Firebase only in `data/`/`core/`), verified with a probe
- ✅ Unit tests: guard, Timestamp conversion, app (5 passing)
- ✅ CI: lint → test → build, rules tests (Java 21), deploy to **preview channels only** (`next` on main, per-PR previews)
- ⬜ Owner: add `FIREBASE_SERVICE_ACCOUNT_DR_SHREYA_PATEL` secret to the new GitHub repo
- ⬜ First commit + push (awaiting owner go-ahead)

## P2: Design system

- ✅ Tokens `src/styles/_tokens.scss` (brand colours, type, radius, elevation, motion, layout; reduced-motion zeroes durations)
- ✅ M3 theme via `mat.theme()` from generated brand palettes (olive / sand / gold) + high-contrast overrides; button/card/dialog overrides; cream surfaces
- ✅ Tailwind v4 with `@theme inline` bridged to the same tokens (`text-olive-dark`, `bg-cream`, `font-display`, …)
- ✅ Self-hosted fonts: Cormorant Garamond (display), Lato (body), Noto Sans Gujarati + Devanagari (load only when that script appears); Google Fonts removed
- ✅ `shared/ui`: section heading, skeleton, empty state, status chip (all appointment states), date strip (IST), time-slot picker, confirm dialog + `Confirm` service, responsive image, Material area shell (sidenav → drawer on mobile, user menu, skip link)
- ✅ Motion: `appReveal` directive (SSR-safe, reduced-motion aware), `enter-fade-up` / `enter-scale` / `leave-fade` for `animate.enter/leave`, view-transition route fades
- ✅ Print base: `app-print-page` (A4/A5 `@page`, paper preview, Print/Save as PDF)
- ✅ Image pipeline: `npm run images` (sharp → AVIF + WebP, responsive widths, manifest). Legacy assets **17.1 MB → ~1.4 MB WebP across all widths**
- ✅ Contrast audit: all text pairs ≥ 4.5:1; added `--app-gold-text` (#7d6020, 5.3:1) since brand gold is 2.2:1 (decorative only); olive kept for large text
- ✅ Hero shell + interim home themed (prerendered with live data)
- ✅ Owner review of `/kitchen-sink` (approved 2026-12-07)

## P3: Hero redesign

- ✅ Hero shell: sticky header with active-page nav (multi-page site, so scroll-spy dropped), accessible mobile menu, footer, mobile Call/WhatsApp/Book bar, desktop WhatsApp FAB, settings announcement bar
- ✅ Home split into 8 sections (hero, about doctor, philosophy, treatments, how it works, clinics, testimonials, contact)
- ✅ Treatments: `/treatments`, `/treatments/:category`, `/treatments/:category/:treatment` (slugs) + legacy `/treatment?categoryId=` and `/home`, `/feedback` redirects
- ✅ Doctors directory + profile (legacy doctor doc mapped through a PII-dropping adapter; unit-tested)
- ✅ Clinics page (timings, directions, doctors per clinic)
- ✅ FAQ page (Material accordion; hidden from nav until FAQs exist)
- ✅ Blog list + post (plain-text body; rich text with P6 editor; hidden from nav until posts exist)
- ✅ Contact + Ask-the-doctor forms: Signal Forms, rule-matched validation, honeypot, Turnstile widget + Worker submission with idempotency key (active once `workerApiUrl`/`turnstileSiteKey` are set; until then the direct Firestore write is used)
- ✅ Settings-driven contacts/announcement/featured doctor, with defaults from the current site
- ✅ SEO: per-page title/description/canonical/OG/Twitter, JSON-LD (WebSite, Physician, MedicalClinic, MedicalTherapy, FAQPage, BlogPosting, BreadcrumbList), sitemap.xml (30 URLs), robots.txt, 33 prerendered routes, TransferState hydration with background refresh
- ✅ `queries.doctorId` rule deployed with rules v3 (2026-12-07)
- ⬜ Lighthouse targets (run on a preview channel once CI secret exists)
- ✅ Owner review of the public site (button icon spacing fixed after review)

## P4: Platform services

- ✅ Owner: Cloudflare account, Turnstile keys, KV namespace; Worker deployed at `https://doctors-portfolio-api.doctors-portfolio.workers.dev` (preview URLs off)
- ✅ Owner: service account, clinic Google OAuth (Gmail + Drive), Cloudinary keys stored as Worker secrets. End-to-end verified from `localhost:4200`: Turnstile → Worker → `queries` write → email from the clinic Gmail. (`GITHUB_TOKEN` for the nightly rebuild not set yet: optional until cutover)
- ✅ Worker scaffold `workers/api`: router, CORS (site + preview channels), ID-token verify (jose, Google JWKS), Firestore REST client (commit/transforms/query), service-account + Gmail token cache (memory → KV), JSON errors, idempotency via `Idempotency-Key` = document id
- ✅ Forms endpoints: `/forms/contact`, `/forms/ask-doctor`, `/forms/app-feedback` (honeypot, Turnstile, validation mirrors rules, legacy-compatible `queries` fields); site contact form switched behind `WorkerApi`
- ✅ Email: `EmailProvider` → Gmail API (`gmail.send`), RFC 2047 headers, header-injection guard, daily cap (150) with console fallback in dev
- 🟡 Notifications: Worker fan-out (in-app `notifications/{uid}/items`, FCM HTTP v1 with dead-token pruning, email) ✅ · client token registration + bell UI ⬜ (with P7 portal screens)
- ✅ Private file endpoints: `POST /files` (certificate/report, ≤10 MB, magic-byte sniffing), `GET /files/:id` (owner, care-linked doctor, admin for certificates only; 404 otherwise; `no-store`). Stored in the clinic's Google Drive behind a `FileStore` interface (ADR-007; R2 dropped because it requires a card)
- 🟡 Cloudinary signed uploads: `/uploads/cloudinary-signature` with per-role folders ✅ · delete unsigned presets ⬜ (moved to P10: the legacy admin portal still uses them)
- 🟡 Cron triggers: `*/15` Gmail health check, nightly `repository_dispatch` rebuild ✅ · booking housekeeping ✅ (P7)
- ✅ Google sign-in; AuthStore; role guards (built in P1)
- ✅ Rules v3: new platform collections added (users, notifications, doctorApplications, slotLocks, appointments, careLinks, patients, prescriptions, reports, clinicalNotes, templates, medicines/protocols, appFeedback, auditLog), doctor self-edit on `doctors`, doctor FAQ/blog authoring and query inbox; legacy blocks unchanged. 30 emulator tests pass. Deployed by owner 2026-12-07 (rules only; indexes unchanged)
- ✅ Migration script v3, additive stage (`npm run migrate`, dry-run default): stored slugs, doctor `uid` link, `queries.doctorUid`, FAQ/blog `authorUid`, PII-free testimonials from published feedback; idempotent (verified on emulator). Applied to production by owner 2026-12-07: 33 writes (22 catalogue slugs, doctor slug + uid link, 9 testimonials); validated: all slugs present/unique and equal to existing URLs, testimonials PII-free and rendering on the new home page
- ✅ Worker tests (31: auth, forms, files, Drive store, codec, email, signing, token cache) + CI jobs (typecheck/test; deploy on `main` when Cloudflare secrets exist; rebuild on `repository_dispatch`)
- ➖ Delete Supabase project + `supabase/`: moved to P10 (the legacy site still calls it; the new repo never had `supabase/`)

## P5: Admin

Built and passing lint, build and unit tests. Not yet clicked through in a browser with an admin account.

- ✅ Admin shell + dashboard (counts: pending applications, open enquiries, new feedback, doctors, clinics)
- 🟡 Doctor approvals: review application + certificate (opens via `/files/:id`), approve (creates a hidden `doctors/{uid}` profile, sets the `doctor` claim, emails the doctor), reject with reason, suspend/reinstate (revokes sessions). Worker routes + 12 tests ✅ · owner gave the Worker service account (`cloud-and-firebase-user`) the Firebase Authentication Admin role and redeployed the Worker on 2026-12-07 (`/admin/users` answers 401 without sign-in) · to be tried with an admin account
- ✅ Clinics CRUD (address, map coordinates, timings, photo via signed Cloudinary upload; hide instead of delete)
- ✅ Treatments + categories CRUD (one grouped view; slugs; legacy `categoryName` kept in sync)
- ✅ General queries triage (status pending / in progress / resolved; email, call, WhatsApp shortcuts)
- ✅ App feedback (new / reviewed / done)
- ✅ Testimonial / blog / FAQ moderation (publish/hide toggles)
- ✅ Site settings (`settings/site`; empty fields fall back to the site defaults, shown as placeholders)
- 🟡 Users & admin grants: list sign-in accounts, make/remove admin (cannot remove yourself), audited · Worker deployed; to be tried with an admin account
- ✅ Audit log viewer (newest first, load more)

## P6: Doctor onboarding & setup

Built; lint, unit (33), Worker (51) and rules (32) tests pass; pages checked in a local render. Owner steps done 2026-12-07: rules deployed, Worker redeployed, Dr. Shreya given workspace access.

- ✅ Registration form + certificate upload: `/doctor/apply` (Google sign-in) → `/doctor/register`; certificate goes to the clinic Drive via `POST /files`; application sent through new Worker route `POST /doctor/application` (validates, checks the certificate is the caller's, emails the clinic; 8 tests)
- ✅ Pending / rejected (reason shown, edit and resubmit) / approved (_Open workspace_ refreshes the sign-in token) states
- ✅ Profile editor + publish: photo, names, designation, qualifications, specialisations, languages, experience, bio, web address (old address kept in `previousSlugs`, uniqueness checked); publish switch with a readiness checklist
- ✅ Assign clinics, with a fee per clinic and an online fee
- ✅ Assign treatments, with an optional note per treatment
- ✅ Weekly hours per clinic and online: several sessions a day, slot length, gap, "taking bookings" switch, copy Monday to Tue–Sat; checks reversed/overlapping times and clashes across locations (unit tests)
- 🟡 Time off (date range, part day, one location or all) ✅; clinic-wide holidays set by admin (Clinics → Holidays, optionally all clinics) and shown to doctors ✅ · moving bookings that fall in time off ✅ (P7)
- ✅ Payment settings (UPI ID, payee name, optional QR, payment window) + booking rules (horizon, lead time, change/cancel cut-off, pay-at-clinic per clinic, online prepayment); stored in `doctors/{id}/private/settings`
- ✅ Questions inbox (New / Replied / Closed; email with the question quoted, call, WhatsApp)
- ✅ FAQs (add, edit, show/hide, reorder) + blog posts (write, edit, publish, delete). Plain text with blank-line paragraphs instead of CKEditor: it is how the site renders posts, keeps HTML out, and adds no dependency
- ✅ Dashboard: setup checklist with progress, open questions, active locations
- Linked legacy profile: the legacy doctor document (id predates sign-in) is edited by the doctor whose uid is in its `uid` field (rules `ownsDoctor`); new doctors use `doctors/{uid}`

## P7: Booking

Built; lint, dev build, unit (44) and Worker (72) tests pass. Not yet clicked through in a browser. **Owner:** redeploy the Worker (new booking routes + housekeeping cron). Firestore rules unchanged (the Worker writes all bookings; rules already let patients/doctors read their own). `/privacy` and `/terms` are drafts: **the clinic must review them before go-live.**

- ✅ Slot calculator (IST, fixed +05:30): sessions, slot length + gap, lead time, horizon, leave (part day / one place), clinic holidays (online stays open), locks; shared by app and Worker (`src/app/data/booking/`); unit tests
- ✅ Worker booking state machine (ADR-005): every transition in the Worker; slot lock `slotLocks/{doctorId}_{loc}_{date}_{time}` created with a must-not-exist precondition, appointment changes guarded by `updateTime`; event history per appointment; 20 tests incl. a 20-way race (exactly one wins) and taking over an expired hold
- ✅ Patient onboarding: `/patient/profile` (name, phone, consent); sign-in returns to the page that asked for it (`?next=`)
- ✅ Patient: doctor → place → date → time → details → hold (window from the doctor's settings) → UPI checkout (QR, UPI app link on phones, copy amount/ID/note) → UTR (12 digits) + optional screenshot (private file, the doctor can view it)
- ✅ Pay-at-clinic and free paths (REQUESTED → doctor accepts)
- ✅ Patient dashboard, appointments list, appointment detail with status, next step, history timeline, directions
- ✅ Reschedule once (doctor approves; original stays booked until then) / cancel before the cut-off; paid cancellations marked for refund
- ✅ Doctor requests inbox: payments to check (UTR reuse warning, confirm anyway), booking requests, reschedule requests, refunds to send
- ✅ Doctor calendar day/week/month with place filter; reschedule from the appointment dialog with free-time suggestions. Drag-and-drop dropped in favour of the dialog (works on phones and keyboard)
- ✅ Doctor cancel (reason sent to the patient) + refund tracking (mark refunded with reference)
- ✅ Walk-in / phone booking (confirmed at once; new patient record or "Book follow-up" for an existing patient). Searching existing patients → P8 (patient list)
- ✅ Time off: after adding leave, bookings inside it are listed to move one by one or cancel all with a message
- ✅ Housekeeping cron (`*/15`): expires unpaid holds and unanswered requests at start time (refund marked if paid), lapses unanswered reschedule requests, reminders 24 h and 2 h before (email + in-app); add-to-calendar (Google link + .ics)
- ⬜ E2E booking test (Playwright)

## P8: Clinical records

Built and clicked through in a browser against the emulators (doctor and patient). Lint, dev build, unit tests (55), Worker tests (80) and rules tests (32) pass. **Owner:** (1) deploy Firestore rules (careLinks may now be listed by `doctorUid`; needed for the patient list); (2) redeploy the Worker (P7 booking + P8 `/rx/*`, reports in `/files`, `letterhead` upload folder). **Clinic to review:** Gujarati and Hindi prescription labels (`src/app/data/clinical/rx.ts`, `SECTION_LABELS`/`WORDS`/`EXAM_LABELS`/`TIME_LABELS`).

- ✅ Care links + patient list: links carry name, phone and last booked date, so the list is one query; search; "New patient" (walk-in)
- ✅ Patient chart: health facts, call/WhatsApp, tabs for visits, prescriptions, reports, private notes (tabs load on first open)
- ✅ Prescription writer: complaints, examination (nadi, jihva, agni, prakriti, vitals), diagnosis, medicines, therapies, pathya/apathya/vihara, tests, follow-up; live preview beside the form on wide screens; drafts saved by the doctor
- ✅ Medicine list + protocols + "Fill from" last prescription or a protocol; issuing adds new medicines to the list
- ✅ Letterhead designer per place: paper, language (EN/GU/HI or bilingual), margins, font, colour, layout, logo/signature/stamp, section order and visibility, columns, footer; live preview; each save is a new version and issued prescriptions keep the letterhead they were printed with
- ✅ Issue (Worker `POST /rx/:id/finalize`): content frozen, patient details and letterhead copied in, verify code `XXXX-XXXX`; amending issues a new version and marks the old one replaced; patient notified
- ✅ Print routes: prescription (doctor and patient), payment receipt, report cover
- ✅ Public check `/rx/:code` (Worker `GET /rx/verify/:code`): shows doctor, date, version and whether replaced, never clinical content; not indexed
- ✅ Reports: doctor uploads from the chart (patient notified), patient uploads their own; stored privately in Drive. Not tested end to end locally (needs the Drive credential): try once after the Worker redeploy
- ✅ Private clinical notes (doctor only; add and edit)
- ✅ Patient records page: prescriptions, reports, receipts; appointment page shows "Your prescription" and the receipt link; health details on the profile page

Notes: signature/stamp images are public Cloudinary URLs (like other site images); "Save as protocol" asks for the name with the browser prompt (fine for now, nicer dialog in P9). Walk-in patient records use their own id, so linking them to a patient's sign-in comes with "claim walk-in records" (P9).

## P9: Engagement & polish

- ⬜ Appointment feedback + doctor reply + testimonial approval
- ⬜ Family members
- ⬜ Health profile + intake forms
- ⬜ Patient uploads of previous reports
- ⬜ Prakriti quiz (hero) + save to profile
- ⬜ Notification centre
- ⬜ PWA (install, offline last Rx)
- ⬜ Today's queue (check-in, running-late notice)
- ⬜ Payments ledger + CSV
- ⬜ Analytics dashboard
- ⬜ DPDP: data export, deletion request, claim walk-in records

## P10: Cutover

- ⬜ Redirect `admin-portal-76` → `/admin`
- ⬜ CSP + security headers
- ⬜ Playwright suite in CI
- ⬜ Remove `firebase-debug.log`; `.gitignore`
- ⬜ README + runbooks (free-tier limits, key rotation, backups)
- ⬜ Privacy policy & terms pages
- ⬜ Archive `admin-portal` repo
- ⬜ Delete Cloudinary unsigned upload presets (after the legacy admin portal is retired)
- ⬜ Delete the Supabase project (after the legacy site is retired)

## Change log

| Date       | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-08 | Firestore free quota ran out (reads 4–10 pm IST on 12-07 from production builds and previews before `7bbc9dc`; the new app is not live). Worker: a quota error now answers 503 `busy` ("The clinic system is busy right now…", `Retry-After`) and logs Firestore's own message (query errors were lost); the app shows the same text for its own quota errors. Use `npm start` (emulators) for local work, not `start:live`. **Needs Worker redeploy**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-12-07 | **P8 clinical records built** (see section). Worker: `/rx/:id/finalize`, `/rx/verify/:code`, report records in `/files`, `letterhead` Cloudinary folder, care links store patient name/phone/last date. App: doctor patients, chart, prescription writer, prescribing settings (letterheads, medicines, protocols), print routes; patient records, prescription view, receipts; public `/rx` check. **Rules changed (careLinks list): needs owner deploy. Worker redeploy needed**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 2026-12-07 | Owner: P6 rules deployed, Worker redeployed, Dr. Shreya given workspace access. P6 complete                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-12-07 | **P7 booking built** (see section). Worker: `/booking/*` routes (hold, payment, confirm/reject, reschedule request/decision, doctor reschedule, cancel, visit status, refund, walk-in, public slots, checkout, policy), payment-proof uploads in `/files`, booking housekeeping in the 15-min cron; Firestore client gains `updateTime` preconditions. App: patient booking flow, dashboard, appointment pages; doctor requests, calendar, walk-in, leave conflicts; draft `/privacy` and `/terms`. Role guard passes `?next=` to sign-in. No rules or index changes. **Needs Worker redeploy**                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-07 | P6 built (see section). Rules: doctor may edit the profile linked by `uid`, plus `previousSlugs`/`treatmentNotes`; author may delete own blog post; `clinics/{id}/holidays/{yyyy-MM-dd}` (public read, admin write). **Not deployed: needs owner approval.** Shared UI moved to `shared/ui` (toast, pill, image field, page frame, format); `FirestoreData` serves admin and doctor areas. **Incident:** repeated production builds/previews today used up the Firestore free read quota ("Quota exceeded" during prerender; the live site may be refused reads until the daily reset). Fix: prerender now reads each collection once per build instead of once per page (~2,000 → ~10 reads a build; verify on the next build)                                                                                                                                                                                                                                                   |
| 2026-12-07 | Fixes: Payments & booking and admin Site settings section headings sit inside their cards; payment-window hint no longer overlaps the QR field on phones. `npm start`/dev builds fixed (circular import in `environments/`; prod values now in `environment.base.ts`). Hero data no longer creates resources inside a `computed` (NG0602 in dev prerender; prod silently skipped the check). Verified against emulators, no live reads                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-12-07 | Admin form/empty-state alignment: dialog fields stacked with a new global `.app-form-grid` (Material's dialog container style beat Tailwind's `grid` utility, so fields flowed side by side); treatment/category "Web address" shows a live `/treatments/…` preview in its hint instead of a prefix that collided with the label; admin empty and error states sit in a centred white card                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-12-07 | Admin fixes from owner testing: Inbox crashed on legacy enquiries whose mobile number is stored as a number (`telUrl`/WhatsApp now accept numbers); clinic and treatment dialogs failed with NG0201 (dialogs now get the route injector so they see `AdminData`); signed-in layout (shared by patient/doctor/admin) filled only 1536px because its class `container` matched Tailwind's `.container` (renamed); new header (account chip with avatar, name and menu) and sidebar (logo, icons, white active item with gold marker, "View website" link); admin page titles no longer show a browser tooltip                                                                                                                                                                                                                                                                                                                                                                       |
| 2026-12-07 | P5 admin built: 9 admin pages (dashboard, doctors, inbox, clinics, treatments, content, users, audit log, site settings). Worker: `/admin/doctors/:uid/approve` and `/reject`, `/admin/doctors/:id/suspend`, `/admin/users`, `/admin/users/:uid/admin`, each writing an `auditLog` entry in the same commit; custom claims via Identity Toolkit REST (43 Worker tests). Firestore access for admin pages goes through `src/app/data/admin-data.ts` (lint boundary); `site-content.ts` moved to `src/app/data`. CI no longer deploys to Firebase Hosting (owner: do not host on Firebase)                                                                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-07 | Doctor name → "Dr. Shreya Patel" (owner): `npm run rename-doctor` (dry-run default; sets `lastName`, moves `slug` to `shreya-patel`, keeps the old one in `previousSlugs`; verified on the emulator). `/doctors/<old-slug>` redirects in the browser. **Owner to run `--apply` on production** (the local key now gets "insufficient permissions"). Empty FAQ/blog pages are `noindex` and left out of the sitemap (28 URLs); "About <category>" and profile category links are 44px targets                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-12-07 | UI review (ui-ux-pro checklist + axe-core 4.14 on 11 pages × 375/1280px). Fixed: footer headings contrast 3.1→4.7:1 (new `--app-gold-on-dark`); header/footer exposed as banner/contentinfo landmarks, floating WhatsApp inside the "Quick contact" nav; all Material buttons 44px, icon buttons 48px, nav links/footer links/treatment chips ≥44px, breadcrumbs ≥24px; heading order (cards on /clinics and /doctors are h2, empty state h2); header tagline 11.2→12px; patient/doctor/admin sign-in page restyled (brand card, 48px Google button with official G mark, privacy hint). Result: 0 axe violations, no horizontal scroll, one h1 per page                                                                                                                                                                                                                                                                                                                          |
| 2026-12-07 | Removed the separate `/contact` page and its header link (owner: the home page already has the contact form, and Call/WhatsApp are always on screen); `/contact` now redirects to `/#contact` in the browser. 33 prerendered routes, sitemap 30 URLs. Fixed invisible headings on dark bands: global `h1–h3` styles moved into `@layer base` so Tailwind colour utilities win; closing CTA band spacing evened out (32/48px padding, buttons stacked full-width on phones)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-12-07 | Home hero redesign: gold hairline eyebrow, gold-divided stats (one row on phones), Panchakarma mandala in a gold-ringed medallion shown on all screens (above the text on phones; outer ring drifts only without reduced motion). Lotus logo appears once, in the header, using a new trimmed `logo-mark` asset (generated by `npm run images`). Home clinics band: photo frames both edges (mirrored) instead of only the left                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-07 | Designed backgrounds restored: home sections and every inner-page header use the original art (shared `app-backdrop`, cream wash tuned per image for AA text contrast; clinics header gets a stronger wash on phones)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| 2026-12-07 | Testimonials: fixed empty stars (Lucide owns the SVG `class`); home shows 3 featured + overall rating (phones: swipe row); long reviews clamped to 5 lines with accessible "Read more"; new `/testimonials` page (masonry, prerendered, footer link); 34 routes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2026-12-07 | Migration v3 (additive) applied to production and validated; Dr. Shreya linked to auth uid                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| 2026-12-07 | **Incident (~minutes):** a `firebase deploy` run from the legacy `shreya-portfolio` folder published its expired starter rules (deny-all since 2026-02-15), so the live site/admin couldn't read data. Fixed by deploying rules v3 from `doctors-portfolio`; public reads verified 200, private collections 403. `firestore.indexes.json` now mirrors the 8 live indexes exactly. Rule: deploy only from `doctors-portfolio`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| 2026-12-07 | Worker deployed and configured by owner; site `workerApiUrl` + Turnstile site key set; contact form verified end to end (spam check, Firestore write, Gmail notification)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-12-07 | Owner found R2 needs a card → private files moved to the clinic Google Drive (ADR-007, PRD v1.2); Gmail + Drive share one clinic OAuth token; 31 Worker tests                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| 2026-12-07 | P3 approved (button icons fixed). P4 code: `workers/api` (forms, Gmail, notifications, R2 files, Cloudinary signing, crons; 28 tests), `WorkerApi` + Turnstile on the site, rules v3 additive (30 rules tests), additive migration script, CI worker jobs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 2026-12-06 | Tracker created; PRD v0.1 → v0.2 (zero-cost) → v0.3 (four-area platform)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| 2026-12-07 | P2 approved. P3 hero redesign built: 11 pages, 33 prerendered routes, SEO/JSON-LD/sitemap, contact + ask-the-doctor forms, legacy redirects; headless-Chrome check: no console/hydration errors, no mobile overflow                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| 2026-12-07 | P0 rules deployed by owner. P2 design system built (theme, tokens, Tailwind, fonts, primitives, motion, print, images, contrast audit)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| 2026-12-07 | **Firestore read optimisation.** Public site: browsers reuse the build's data, or their own copy, for 30 min (`PUBLIC_FRESH_MS`) before reading again; previously every page view re-read every collection it showed (verified with emulator: 0 reads after a fresh build, 7 then 0 on a client-only page). Admin/doctor: `FirestoreData.cachedList/cachedGet`, 5-min session cache cleared by own writes, for clinics, catalogue, doctors (names), schedules, leaves, settings, questions, FAQs, blogs. Inbox: open enquiries by status query, history and feedback paged 25 at a time (`Pager`), feedback badge via `count()`, status changes patched in place. Holidays: upcoming only (`ID >= today`). Doctor workspace: profile in one read. **Bug fixed:** the Worker now stores `doctorUid` on "Ask the doctor" questions (the doctor's Questions page could not see any) and links to `/doctor/questions`; older questions need a one-off backfill. Needs Worker redeploy |
| 2026-12-06 | PRD v1.0/v1.1; new repo bootstrapped; P0 rules + tests + admin script; P1 foundation (Angular 22 skeleton, data layer, auth, lint boundaries, CI)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
