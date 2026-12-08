# PRD: Ayurveda Clinic Platform (Hero site · Patient portal · Doctor portal · Admin)

**Status:** v1.0, ready for implementation (open questions answered 2026-12-06)
**Date:** 2026-12-06
**Owner:** Darshan Bangoria
**Repo:** [`doctors-portfolio`](https://github.com/Darshan1821/doctors-portfolio) (new, greenfield; all new code lives here)
**Legacy (read-only, untouched):** `doctor-portfolio` (current public site) and `admin-portal`. They keep running until cutover (P10), then they're retired
**Decisions:** [ADR-001](adr/ADR-001-merge-admin-into-public-app.md) one app, four areas · [ADR-002](adr/ADR-002-angular-22-without-angularfire.md) Angular 22, no AngularFire · [ADR-003](adr/ADR-003-design-system-material-m3-tailwind.md) design system · [ADR-004](adr/ADR-004-zero-cost-backend.md) zero-cost backend · [ADR-005](adr/ADR-005-booking-and-upi-payments.md) booking + UPI · ~~[ADR-006](adr/ADR-006-private-file-storage-r2.md) R2~~ → [ADR-007](adr/ADR-007-private-files-on-clinic-google-drive.md) private files in the clinic Google Drive
**Tracker:** [PROGRESS.md](PROGRESS.md)

---

## 1. Summary

Today the clinic has two Angular 19 apps on Firebase project `dr-shreya-patel`. One is a public portfolio site; the other is a small admin CMS for doctors, clinics, treatments, FAQs, blogs, queries and feedback. This PRD replaces them with **one new platform in a new repo, with four areas**, served from **one Angular app** on the Firebase default domain (`dr-shreya-patel.web.app`):

| Area | Route | Audience | Purpose |
|---|---|---|---|
| **Hero site** | `/` | Public | Showcase Dr. Shreya's Ayurvedic practice: treatments, clinics, doctors, blogs, testimonials. Funnel visitors into booking |
| **Patient portal** | `/patient` | Patients (Google sign-in) | Book appointments with UPI payment, reschedule once, cancel, view history, prescriptions and reports, print them, give feedback |
| **Doctor portal** | `/doctor` | Doctors (Google sign-in + admin approval) | Manage availability, appointments, patients, prescriptions (per-clinic templates), reports, queries, FAQs and blogs |
| **Admin** | `/admin` | Site owner | Catalogue (clinics, treatments), doctor approvals, app-level queries/feedback, site settings |

**Hard constraint: $0 running cost.** Firebase stays on **Spark** (no billing). The server-side work runs on free tiers: a **Cloudflare Worker** for commands, cron and file access; the **clinic's Google Drive** for private files (no card needed; ADR-007); **Cloudinary** for public images; an email provider (Q11); and **FCM** web push. Payments are **direct UPI to the doctor**, with no gateway fees, verified by the doctor (ADR-005).

## 2. Goals and non-goals

### Goals
1. **G1: One codebase, four areas.** They share models, data access, design system and CI. Each area is lazy-loaded.
2. **G2: Real booking workflow.** Patients see live availability, request a slot, pay by UPI and get confirmation. Doctors approve and manage everything on a calendar.
3. **G3: Clinical records done right.** Structured Ayurvedic prescriptions with printable, clinic-branded layouts per doctor × clinic, and reports attached by the doctor.
4. **G4: Secure and private by design.** Least privilege by role. Patient health data is readable only by that patient and their treating doctor, **not by admin**. All sensitive state changes go through the server.
5. **G5: Keep the brand, refresh the design.** The existing Ayurveda palette as an M3 design system, with smooth, accessible motion.
6. **G6: Fast and findable.** The hero site is prerendered and its images optimized.
7. **G7: Zero running cost**, with documented free-tier ceilings and graceful behaviour at the limits.
8. **G8: Visible progress.** Phased delivery tracked in PROGRESS.md.

### Non-goals (this version)
- Automatic payment verification and automatic refunds (these need a paid gateway). The doctor verifies UPI payments and handles refunds manually.
- SMS (paid). Paid WhatsApp template messages are optional and off by default (§6.5).
- Native mobile apps (the web app becomes an installable PWA instead).
- Built-in video calling. Online consults use a meeting link the doctor adds (Google Meet / Jitsi).
- Pharmacy and inventory, insurance claims, lab integrations, ABDM/ABHA integration (future).
- Custom domain (Q8: Firebase domain only).
- Full UI translation at launch. The UI ships in English; Gujarati and Hindi UI are P2 (Angular i18n-ready from day one). Prescriptions are trilingual from launch.

## 3. Personas

| Persona | Needs |
|---|---|
| **Visitor** | Trust (doctor credentials, testimonials), treatments, clinic timings and location, one-tap booking or contact |
| **Patient** (mobile-first, India) | Fast Google sign-in, see open slots, pay by UPI, reminders, reschedule or cancel without calling, access prescriptions and reports anytime, book for family members |
| **Doctor** (Dr. Shreya + associate doctors) | One calendar across clinics, quick approvals, fast prescription writing with templates, patient history at a glance, works on phone and desktop |
| **Admin** (owner/manager) | Keep the catalogue current, vet doctors, handle site enquiries and app feedback, no access to medical records |

## 4. Roles and access model

| Role | How obtained | Stored as |
|---|---|---|
| Anonymous | — | — |
| **Patient** | Google sign-in | Any authenticated user; `users/{uid}` profile created on first login |
| **Doctor (pending)** | Google sign-in → doctor registration form | `doctorApplications/{uid}` (`status: pending`) |
| **Doctor (approved)** | Admin approves application → Worker sets custom claim | Claim `doctor: true`; `doctors/{uid}` profile (doc id = uid) |
| **Admin** | Set by script (bootstrap) or by another admin via Worker | Claim `admin: true` |

- One person can hold several roles. For example, a doctor can also book as a patient, and the role switcher appears in the header.
- **Admin cannot read clinical data** (appointments' clinical fields, prescriptions, reports, notes). Admin sees aggregate counts only.
- A doctor can read a patient's records only if a **care link** exists: `careLinks/{doctorUid}_{patientId}`, created when the doctor confirms an appointment or registers a walk-in.

## 5. Functional requirements

Priority: **P0** = MVP launch · **P1** = soon after · **P2** = later / nice to have.

### 5.1 Hero site (`/`)

| ID | Requirement | Pri |
|---|---|---|
| HERO-1 | Home: hero with Book / WhatsApp / Call CTAs, about Dr. Shreya, clinics, treatment categories, testimonials, contact | P0 |
| HERO-2 | Treatment category and treatment detail pages (`/treatments/:slug`), each listing the doctors who provide it | P0 |
| HERO-3 | Doctors directory `/doctors` and doctor profile `/doctors/:slug` (bio, qualifications, clinics, timings, fee, treatments, "Book with this doctor") | P0 |
| HERO-4 | Clinics page with map link, timings, doctors at the clinic | P1 |
| HERO-5 | Blog list and post (`/blog/:slug`), authored by doctors | P1 |
| HERO-6 | FAQ page (general + per-doctor) | P1 |
| HERO-7 | Contact form (general enquiry → admin) and "Ask the doctor" form on doctor profile (→ that doctor) | P0 |
| HERO-8 | Testimonials from verified appointments (patient consented, doctor/admin approved) | P0 |
| HERO-9 | **Prakriti (dosha) self-assessment quiz.** Result shown instantly; option to save to patient profile on sign-in | P1 |
| HERO-10 | SEO: per-page meta, OG, JSON-LD (`MedicalClinic`, `Physician`, `MedicalProcedure`, `FAQPage`, `BlogPosting`), sitemap, robots | P1 |
| HERO-11 | Prescription verification page `/rx/:code` (shows doctor, clinic, date, valid/void, **no clinical content**), linked from the QR on printed prescriptions | P1 |
| HERO-12 | Turnstile + honeypot on all public forms | P0 |

### 5.2 Patient portal (`/patient`)

**Account and profile**

| ID | Requirement | Pri |
|---|---|---|
| PAT-1 | Sign up / sign in with **Google**; first-login onboarding: name, phone, DOB, gender, city; consent to terms and privacy (DPDP Act 2023) | P0 |
| PAT-2 | **Family members**: add dependents (parent/child) and book on their behalf; each has its own record | P1 |
| PAT-3 | Health profile: allergies, chronic conditions, current medicines, lifestyle; editable; shared with treating doctors only | P1 |
| PAT-4 | Pre-consultation intake form attached to a booking (chief complaint, duration, prior treatment) | P1 |
| PAT-5 | Prakriti result saved to profile (from HERO-9) | P2 |
| PAT-6 | Upload own previous reports (PDF/image, ≤ 10 MB each, cap per patient) for doctors to see | P1 |
| PAT-7 | Privacy controls: download my data (JSON/PDF), request account deactivation (medical records retained, Q13) | P1 |

**Booking**

| ID | Requirement | Pri |
|---|---|---|
| PAT-10 | Dashboard: upcoming appointments, pending actions (pay, add UTR), and quick "Book again" with recent doctors | P0 |
| PAT-11 | **Find a slot**: pick doctor → clinic (or online) → date. See available slots computed from the doctor's schedule minus booked slots, leaves and the cutoff window | P0 |
| PAT-12 | **Request appointment**: choose slot + consultation type (new / follow-up / online / therapy) + patient (self or family) + intake. The slot is **held** for the payment window (default 15 min) | P0 |
| PAT-13 | **UPI payment**: show the doctor's UPI QR and a "Pay with UPI app" deep link (mobile), amount, and a unique reference note (e.g. `AYR-7K3Q`). Patient submits **UTR / transaction ID** and optionally a screenshot. The appointment then moves to *Awaiting confirmation* | P0 |
| PAT-14 | Pay-at-clinic option when the doctor enables it for that clinic or type (skips PAT-13) | P1 |
| PAT-15 | Status tracking: Requested → Payment submitted → Confirmed / Rejected (with reason) → Completed / No-show / Cancelled | P0 |
| PAT-16 | **Reschedule once** per appointment, before the cutoff (default 4 h). The patient picks a new slot, which is **held pending doctor re-approval**, and the original booking stays valid until the doctor decides. Approved: old slot freed, payment carries over. Rejected: new slot freed, original stands, and the patient may try again (the one allowed reschedule counts only once approved) | P0 |
| PAT-17 | **Cancel** (before cutoff); shows refund status as set by the doctor (*Refund pending* → *Refunded*, with note); refund itself handled off-platform by doctor | P0 |
| PAT-18 | Add to calendar (Google Calendar link + `.ics` download), directions to clinic, online meeting link (when online) | P0 |
| PAT-19 | Waitlist for a fully-booked day; notified if a slot opens | P2 |
| PAT-20 | Follow-up booking shortcut from the prescription's follow-up date | P1 |

**Records**

| ID | Requirement | Pri |
|---|---|---|
| PAT-30 | Past appointments with doctor, clinic, date, status, payment, feedback given | P0 |
| PAT-31 | View **prescription** per appointment in the clinic-specific layout | P0 |
| PAT-32 | **Print / Save as PDF** for prescriptions, reports, and payment **receipts** (browser print with print CSS, no server PDF) | P0 |
| PAT-33 | View/download **reports** attached by the doctor (short-lived signed links) | P0 |
| PAT-34 | Medicine schedule view (what to take when, before/after food, anupana), with optional daily push reminders | P2 |
| PAT-35 | Diet and lifestyle plan (pathya–apathya, dinacharya) from the prescription | P1 |
| PAT-36 | **Feedback** on completed appointments: rating, comments, consent to publish as testimonial; also see the doctor's reply | P0 |

**Notifications**

| ID | Requirement | Pri |
|---|---|---|
| PAT-40 | In-app notification centre (request status, reschedule, cancellations, new prescription/report) | P0 |
| PAT-41 | Web push via FCM (PWA; iOS needs Add-to-Home-Screen) | P1 |
| PAT-42 | Email for key events: confirmed, rescheduled, cancelled, 24 h reminder | P1 |
| PAT-43 | Installable PWA; last prescriptions available offline | P2 |

### 5.3 Doctor portal (`/doctor`)

**Onboarding and profile**

| ID | Requirement | Pri |
|---|---|---|
| DOC-1 | **Self-registration** with Google → application form: full name, qualifications (BAMS / MD-Ayu / …), registration number + council (NCISM / State Board), experience, specializations, photo, registration certificate upload | P0 |
| DOC-2 | *Pending approval* screen until admin approves; email/push on approval or rejection (with reason); can resubmit | P0 |
| DOC-3 | Public profile editor: bio, languages, photo, slug, consultation fees, publish toggle (preview as hero page) | P0 |
| DOC-4 | **Assign clinics to self** (from admin's clinic catalogue) with per-clinic room/timings | P0 |
| DOC-5 | **Assign treatments provided** (from admin's catalogue) with optional per-doctor note/price | P0 |
| DOC-6 | Payment settings: UPI ID (business VPA recommended), QR image, payee name, payment window, accept pay-at-clinic per clinic | P0 |
| DOC-7 | Booking policy: slot length, buffer, booking horizon (e.g. 30 days), min lead time, reschedule/cancel cutoff (default 4 h), prepayment required or pay-at-clinic allowed (per clinic) | P0 |

**Availability and appointments**

| ID | Requirement | Pri |
|---|---|---|
| DOC-10 | **Weekly schedule per clinic** (multiple sessions/day, e.g. 10:00–13:00, 17:00–20:00), plus online-consult hours | P0 |
| DOC-11 | **Leaves / holidays / blocked slots**; when leave overlaps bookings, a bulk action reschedules or cancels them with notice | P0 |
| DOC-12 | **Requests inbox**: new requests with UTR and screenshot; *Verify payment & confirm* / *Reject (reason)*; **reschedule requests** (old vs new slot) *Approve / Reject*; overdue indicator | P0 |
| DOC-13 | **Calendar**: day / week / month views (FullCalendar standard plugins, MIT), colour by clinic and status, filter by clinic; click → appointment drawer | P0 |
| DOC-14 | **Reschedule** patient appointments (drag-and-drop or dialog); patient notified; no limit for doctor | P0 |
| DOC-15 | **Cancel** appointments with reason; mark refund *pending/refunded* + note (UPI ref of refund) | P0 |
| DOC-16 | **Today's queue**: check-in, in consultation, completed, no-show; running late notice to remaining patients | P1 |
| DOC-17 | **Walk-in / phone booking**: create appointment for an existing or new patient (no account needed; patient can claim records later by signing up with the same phone/email) | P0 |
| DOC-18 | Online consult: a video link (free Jitsi room, or Google Meet, or the doctor's own) is made on confirmation and shown to the patient (Join button, calendar files) | P1 |
| DOC-19 | Treatment courses: multi-session therapy packages (e.g. 7-day Virechana) booked as a series | P2 |

**Patients and clinical**

| ID | Requirement | Pri |
|---|---|---|
| DOC-20 | **Patients list** (care-linked only): search by name/phone, tags, last visit, upcoming | P0 |
| DOC-21 | **Patient chart**: demographics, health profile, Prakriti, timeline of visits, prescriptions, reports, intake forms, private notes | P0 |
| DOC-22 | **Prescription writer** (Ayurvedic structure, §8.3): complaints, examination (Nadi, Prakriti/Vikriti, vitals), diagnosis, aushadhi (medicine, dose, time, anupana, duration), procedures/Panchakarma, pathya–apathya, dinacharya advice, follow-up date | P0 |
| DOC-23 | **Medicine master** (personal formulary with autocomplete) + **favourite protocols** (one-click Rx sets, e.g. "Amlapitta") + *copy last prescription* | P1 |
| DOC-24 | **Prescription template designer per clinic** (§8.4) with live A4/A5 preview | P0 |
| DOC-25 | Finalize prescription → becomes read-only and visible to the patient; amendments create a new version (audit) | P0 |
| DOC-26 | **Attach reports** (PDF/image) to appointment or patient | P0 |
| DOC-27 | Private clinical notes (never visible to patient) | P1 |
| DOC-28 | WhatsApp click-to-chat to a patient with prefilled message (free, manual send) | P1 |

**Communication and content**

| ID | Requirement | Pri |
|---|---|---|
| DOC-30 | **Queries inbox**: "Ask the doctor" questions addressed to them; status (new / replied / closed); reply via email or WhatsApp link | P0 |
| DOC-31 | Feedback on own appointments: view, reply, approve as testimonial (patient consent required) | P0 |
| DOC-32 | **FAQs** (own, shown on profile + global FAQ page), ordering | P0 |
| DOC-33 | **Blogs** (CKEditor, cover image, slug, tags, draft/published) | P0 |
| DOC-34 | Notifications: new request, payment submitted, cancellation, new query (in-app + push) | P0 |

**Insights**

| ID | Requirement | Pri |
|---|---|---|
| DOC-40 | Dashboard: today's count, pending approvals, week calendar strip, collections this month, open queries | P0 |
| DOC-41 | Payments ledger: received / pending verification / refunds; CSV export | P1 |
| DOC-42 | Analytics: appointments by week, new vs returning, no-show rate, top treatments, rating average | P2 |

### 5.4 Admin (`/admin`)

| ID | Requirement | Pri |
|---|---|---|
| ADM-1 | Admin sign-in (Google or email/password) gated by `admin` claim | P0 |
| ADM-2 | Dashboard: pending doctor applications, open queries, app feedback, content counts | P0 |
| ADM-3 | **Doctor approvals**: review application + certificate, approve / reject (reason), suspend / reinstate | P0 |
| ADM-4 | **Clinics** CRUD (address, map coordinates, timings, photos, contact, status) | P0 |
| ADM-5 | **Treatment categories and treatments** CRUD (images, descriptions, slugs, status) | P0 |
| ADM-6 | **General queries** (site contact form) triage | P0 |
| ADM-7 | **App feedback** (platform feedback, not clinical) | P0 |
| ADM-8 | Testimonials moderation (global unpublish) and blog/FAQ moderation (unpublish) | P1 |
| ADM-9 | **Site settings**: hero copy, featured doctor, contact numbers, socials, WhatsApp, announcement banner | P0 |
| ADM-10 | User roles: grant/revoke admin; view users (non-clinical fields only) | P1 |
| ADM-11 | Audit log viewer (role changes, approvals, deletions) | P1 |
| ADM-12 | Free-tier usage panel (email/day, Worker requests, storage used) | P2 |

## 6. Key workflows

### 6.1 Appointment state machine

```
                 ┌──────────── hold expires (15 min, no UTR) ───────────┐
                 │                                                       ▼
[patient] ──request──▶ HELD ──submit UTR──▶ PAYMENT_SUBMITTED ──doctor rejects──▶ REJECTED (refund if paid)
                 │                              │
   (pay-at-clinic)└────────▶ REQUESTED ─────────┤ doctor verifies & confirms
                                                ▼
                                            CONFIRMED ──doctor reschedule──▶ CONFIRMED (new slot)
                                                │  ├──patient reschedule request (once, before cutoff)──▶ RESCHEDULE_REQUESTED
                                                │  │        approve ──▶ CONFIRMED (new slot, old lock freed)
                                                │  │        reject / not decided before cutoff ──▶ CONFIRMED (original slot, new lock freed)
                                                │  ├──cancel (patient before cutoff / doctor anytime)──▶ CANCELLED (refund: pending → refunded)
                                                │  └──no confirm before slot start──▶ EXPIRED (auto, cron)
                                                ▼
                                            CHECKED_IN ──▶ COMPLETED ──▶ (prescription finalized, feedback requested)
                                                └────────▶ NO_SHOW
```

Rules:
- **Slot lock.** Every booked slot has a lock doc `slotLocks/{doctorUid}_{clinicId|online}_{yyyyMMdd}_{HHmm}`, created in the same Firestore transaction as the appointment. Creation fails if the lock already exists, so double booking is impossible.
- **Hold.** A `HELD` lock is released by cron (or on the next read) once `holdExpiresAt` passes without a UTR.
- **Reschedule (patient).** Allowed only if `now < start − cutoff` and `rescheduleCount == 0`, with one open request at a time. The request creates a `HELD` lock on the new slot (status `RESCHEDULE_REQUESTED`, original lock kept). **Approval** swaps the locks in one transaction and sets `rescheduleCount = 1`. **Rejection**, or no decision before the earlier of the two slots' cutoff, frees the new lock and keeps the original booking. Doctor-initiated reschedules have no limit and need no approval.
- **Cancel.** The patient can cancel before the cutoff and the doctor anytime. If paid, `refund.status = pending`. The doctor marks it `refunded` with a reference.
- **Expiry.** `PAYMENT_SUBMITTED` appointments that aren't confirmed by slot start become `EXPIRED`, and the doctor is told to refund.
- **History.** Every transition appends to `appointments/{id}/events` (actor, from, to, at, reason).

### 6.2 UPI payment (ADR-005)
1. The doctor configures a **business UPI ID** and QR. Personal UPI IDs are reportedly refused by some UPI apps when opened from a payment link (`upi://pay`).
2. Checkout shows the amount, the reference note `AYR-XXXX`, the QR (generated client-side from a `upi://pay?pa=…&pn=…&am=…&tn=AYR-XXXX&cu=INR` URI, or the doctor's uploaded static QR), and a "Pay with UPI app" button on mobile.
3. The patient pays in their UPI app, then enters the **12-digit UTR** and can attach a screenshot.
4. The doctor checks their bank/UPI app for the amount and reference, then clicks **Verify & confirm**. A UTR already used for another appointment is flagged.
5. A printable receipt is generated after confirmation.

### 6.3 Doctor onboarding
Google sign-in → `/doctor/register` → application saved (`pending`) and certificate uploaded to the clinic Drive (ADR-007) → admin notified → admin approves (Worker sets `doctor:true` claim, creates `doctors/{uid}`, emails doctor) → doctor signs in again (token refresh) → completes profile, clinics, treatments, schedule, payment settings → publishes profile.

### 6.4 Walk-in → patient claims account
The doctor creates a patient with phone/email (`patients/{id}`, `accountUid: null`). Later the patient signs up with Google and verifies the same email (Google email) or phone. The Worker links the records (`accountUid = uid`) after the patient confirms on a "We found records from Dr. X" screen.

### 6.5 WhatsApp updates (owner has a WhatsApp Business account)

**Pricing facts** (third-party summaries of Meta's India rate card, Dec 2026; check them against Meta's page before going live):
- Sending a **template** message (anything the business starts, e.g. a reminder) costs about **₹0.115 + 18% GST** for utility messages and about ₹0.86 for marketing. Since 1 Oct 2026 utility templates are charged **even inside** the 24-hour window.
- **Service messages** (free-form replies within 24 h of the patient's last message) are free for the **first 1,000 per number per month**.
- The **WhatsApp Business app** itself is free, but it has no API, so messages are sent by hand.

**Design: free by default, paid as an option**

| Tier | How | Cost |
|---|---|---|
| **W1: Click-to-chat (P0)** | Every appointment event in the doctor portal (confirmed, rescheduled, cancelled, refund, prescription ready, reminder list for tomorrow) has a **"Send on WhatsApp"** button. It opens the clinic's WhatsApp Business app with a prefilled message in the patient's language (EN/GU/HI) and a link to the portal. Staff tap Send. | Free |
| **W2: Patient opt-in + free service window (P1)** | After booking, the patient taps **"Get updates on WhatsApp"**. This opens a chat with the clinic number, prefilled with `Updates for AYR-7K3Q`. Meta's webhook hits the Worker (`POST /whatsapp/webhook`), which links the number to the appointment and records the time. For the next 24 h the Worker sends status changes **automatically as free service messages**: confirmation, rejection, reschedule decision. Outside the window, the event falls back to push, email, and the W1 button for staff. | Free (≤ 1,000/month) |
| **W3: Automated templates (P2, off)** | Reminders 24 h / 2 h before, and confirmations outside the window, as approved **utility templates** via the Cloud API. Enabled per event type by the owner. | ~₹0.14 per message incl. GST (≈ ₹300–350/month at 40 appointments/day with 2 messages each) |

**Prerequisites for W2/W3:** a Meta Business account and the WhatsApp **Cloud API** (hosted by Meta, free to set up), plus a phone number on the API. Moving the existing Business-app number to the API, or using both together ("coexistence"), depends on Meta's current eligibility rules; verify before choosing the number (Q20). The Worker stores the access token as a secret and verifies webhook signatures.

## 7. Non-functional requirements

| Area | Target |
|---|---|
| Performance | Hero `/` mobile: LCP < 2.5 s, CLS < 0.1, INP < 200 ms, initial JS < 250 kB gz. Portals: route change < 1 s on 4G |
| Accessibility | WCAG 2.2 AA in all areas; keyboard-operable calendar & forms; reduced-motion respected |
| Security | §9 rules; all cross-entity transitions via Worker; ID-token verification on every Worker call; no secrets in bundle; CSP + security headers |
| Privacy | DPDP Act 2023: explicit consent at signup, purpose limitation, data export. **Clinical records are never deleted (Q13).** An account deletion request deactivates the login, removes contact and marketing data and stops notifications, but appointments, prescriptions and reports are kept as medical records (the consent text says so). Admin has no clinical access; reports only via short-lived signed URLs |
| Medical/legal | Prescriptions carry doctor name, qualifications, registration no. & council, clinic address, date, signature; finalized Rx immutable (versioned). Online consults follow applicable AYUSH telemedicine guidance (doctor to confirm) |
| Reliability | Booking correctness via transactional slot locks; idempotent Worker commands (client-generated `requestId`) |
| Time zone | All times stored UTC, displayed and scheduled in **Asia/Kolkata** |
| Cost | $0. Free-tier ceilings and capacity plan in §11 |
| Maintainability | Strict TS, ESLint boundaries, Vitest unit tests, rules tests, Worker tests, Playwright smoke for the booking flow |

## 8. Technical design

### 8.1 Stack

| Concern | Choice |
|---|---|
| Framework | **Angular 22** standalone, zoneless, OnPush by default, signals, **Signal Forms** (stable in v22), `@defer`, View Transitions, static output (`outputMode: 'static'`) |
| UI | **Angular Material 22 (M3)** + CDK, **Tailwind v4** on shared tokens (ADR-003) |
| Calendar | **FullCalendar 6** (`daygrid`, `timegrid`, `interaction`, `list`: MIT, free). Premium plugins not used |
| Rich text | CKEditor 5 (GPL) for blogs (doctor area only, lazy) |
| QR | `qrcode` (client-side) for UPI QR and Rx verification QR |
| Printing | Dedicated print routes + `@page` CSS (A4/A5), `window.print()` → "Save as PDF" |
| Firebase (Spark) | Auth (Google + email), Firestore, Hosting, **FCM** (web push) via JS SDK v13 (ADR-002) |
| Server | **Cloudflare Worker** `workers/api` (TypeScript): commands, cron, files, notifications (ADR-004) |
| Private files | **Clinic's Google Drive** (15 GB free, no card), one app-only folder via `drive.file`, accessed via Worker only (ADR-007; R2 dropped because it needs a card) |
| Public images | **Cloudinary** free plan, signed uploads (clinic/treatment/doctor photos, blog images) |
| Email | **Gmail API from the clinic's own Gmail account** (Q11). With no custom domain, this is the only free option that passes Gmail's DMARC checks, so mail is sent as the clinic itself. Brevo would replace a `@gmail.com` sender and risks spam. Behind an `EmailProvider` interface so a domain-based provider can be swapped in later |
| Spam | Cloudflare **Turnstile** |
| Tests | Vitest, `@firebase/rules-unit-testing`, Miniflare, Playwright |

### 8.2 Application structure

```
src/app/
  app.routes.ts              # '' hero · 'patient' · 'doctor' · 'admin' (all lazy)
  app.routes.server.ts       # hero = Prerender; portals = Client
  core/        firebase/ auth/ (AuthStore, role guards) api/ (Worker client) notifications/ seo/ error/
  data/        models/ repositories/ converters/       # only place that touches Firestore
  shared/      ui/ motion/ print/ (print layout, Rx renderer) pipes/ directives/
  features/
    hero/      shell/ home/ treatments/ doctors/ clinics/ blog/ faq/ prakriti-quiz/ rx-verify/
    patient/   shell/ onboarding/ dashboard/ booking/ appointments/ records/ family/ profile/ notifications/
    doctor/    shell/ register/ dashboard/ calendar/ requests/ queue/ patients/ prescriptions/
               templates/ availability/ settings/ queries/ feedback/ content/ (faq, blogs) ledger/
    admin/     shell/ dashboard/ doctor-approvals/ clinics/ treatments/ queries/ app-feedback/
               moderation/ settings/ users/ audit/
workers/api/   src/{index.ts, routes/, firestore-rest.ts, auth.ts, r2.ts, notify/, cron.ts}
scripts/       set-admin.ts, migrate-v3.ts, seed-emulator.ts
firestore.rules  firestore.indexes.json  tests/rules/
```

Boundaries (lint-enforced): features never import other features. Only `data/` touches Firestore and only `core/api` calls the Worker. Clinical feature code is never imported into `admin/`.

### 8.3 Data model (Firestore)

| Collection | Key fields | Written by |
|---|---|---|
| `users/{uid}` | name, email, phone, photo, roles view, notification prefs, FCM tokens (sub-col) | user (own), Worker |
| `patients/{patientId}` | accountUid (nullable), ownerUid (for family), name, dob, gender, phone, email, healthProfile, prakriti | owner; doctor (walk-in) via Worker |
| `careLinks/{doctorUid_patientId}` | createdAt, source (booking/walk-in) | Worker |
| `doctorApplications/{uid}` | profile fields, regNo, council, certificateFileId, status, reviewNote | applicant (create/update while pending); admin via Worker |
| `doctors/{uid}` | public profile, slug, clinicIds, treatmentIds, fees, published, status | doctor (profile fields); Worker (status) |
| `doctors/{uid}/private/settings` | UPI ID, QR, booking policy | doctor |
| `doctors/{uid}/schedules/{clinicId\|online}` | weekly sessions, slotMinutes, buffer, capacity | doctor |
| `doctors/{uid}/leaves/{id}` | from, to, reason | doctor |
| `slotLocks/{doctorUid_loc_yyyyMMdd_HHmm}` | appointmentId, status, holdExpiresAt | Worker |
| `appointments/{id}` | doctorUid, patientId, patientAccountUid, clinicId, start/end, type, status, rescheduleCount, payment {mode, amount, ref, utr, screenshotFileId, verifiedAt}, refund {status, ref}, meetingLink, intake | Worker (all transitions) |
| `appointments/{id}/events/{id}` | audit trail | Worker |
| `prescriptions/{id}` | appointmentId, doctorUid, patientId, patientAccountUid, clinicId, templateId+version, content (§8.4), status draft/final, version, verifyCode | doctor (draft); finalize via Worker |
| `prescriptionTemplates/{doctorUid_clinicId}` | layout config (§8.5), version | doctor |
| `reports/{id}` | patientId, appointmentId?, uploadedBy, fileId (`files/{id}` → Drive file), name, type, size | Worker |
| `clinicalNotes/{id}` | doctorUid, patientId, text | doctor (own only) |
| `medicines/{doctorUid}/items/{id}`, `protocols/{doctorUid}/items/{id}` | formulary, Rx sets | doctor |
| `feedback/{id}` | appointmentId, doctorUid, patientAccountUid, rating, text, publishConsent, doctorReply, testimonialStatus | patient (create once, after COMPLETED) via Worker; doctor (reply) |
| `testimonials/{id}` | display name (first name + initial), rating, text, doctorUid, published | Worker on approval |
| `queries/{id}` | type general/doctor, doctorUid?, name, email, phone, message, status | Worker (from forms) |
| `appFeedback/{id}` | userUid?, message, page, status | Worker |
| `notifications/{uid}/items/{id}` | type, title, link, read | Worker |
| `clinics`, `treatment-categories`, `treatments`, `settings/site` | catalogue (existing + slugs) | admin |
| `faqs/{id}`, `blogs/{id}` | + authorUid, order/slug, status | doctor (own); admin (unpublish) |
| `auditLog/{id}` | actor, action, target, at | Worker |

### 8.4 Ayurvedic prescription content

```
header: patient (name, age/sex, ID), date, appointment ref
subjective: chief complaints [{complaint, duration}], history notes
examination: nadi, jihva, mala, mutra, agni, koshtha, prakriti, vikriti, vitals {bp, pulse, weight}
diagnosis: roga (Ayurvedic), modern correlation (optional)
aushadhi: [{name, form (vati/churna/kashaya/taila…), dose, frequency, time (before/after food, empty stomach, bedtime), anupana, duration, notes}]
procedures: [{panchakarma/therapy, sessions, notes}]
pathya / apathya: [diet do], [diet avoid]
vihara / dinacharya: lifestyle advice, yoga/pranayama
investigations advised: []
follow-up: date + instructions
```
**Languages (Q12): English, Gujarati, Hindi.** Each template picks a label language: English, ગુજરાતી, हिन्दी, or bilingual English + one regional language. The doctor writes the content in any language, and the Gujarati/Devanagari input renders with self-hosted **Noto Sans/Serif Gujarati** and **Noto Sans/Serif Devanagari**. Patient-facing instruction text (dose times, before/after food) comes from translated dictionaries, so it prints in the chosen language automatically.

### 8.5 Prescription template (per doctor × clinic)
- **Paper:** A4 or A5; margins. The full letterhead is always printed (Q17: no pre-printed paper). A "pre-printed paper" mode (body only, top offset) is P2.
- **Header:** clinic logo, clinic name, address, phone, timings; doctor name, qualifications, reg. no. & council; accent colour; layout (left/centred/split).
- **Body:** section order and visibility (toggle each §8.4 block), medicine table columns, font size.
- **Footer:** signature image, stamp image, disclaimer, "Verify at …/rx/CODE" + QR, page numbers.
- **Preview:** live preview with sample data. Templates are **versioned**, and finalized prescriptions record the version they were printed with.

### 8.6 Worker API (Cloudflare, `workers/api`)

Every request (except public forms) carries a Firebase ID token. The Worker verifies it against Google's JWKS and checks the `aud`/`iss` and role claims. It writes to Firestore through REST with a least-privilege service account; the OAuth token is cached in KV (~24 writes/day).

| Endpoint | Caller | Action |
|---|---|---|
| `POST /forms/contact`, `/forms/ask-doctor`, `/forms/app-feedback` | public (Turnstile) | validate → write → notify |
| `POST /booking/hold` | patient | transaction: create slot lock (HELD) + appointment |
| `POST /booking/:id/payment` | patient | attach UTR (+ screenshot file) → PAYMENT_SUBMITTED; notify doctor |
| `POST /booking/:id/reschedule` | doctor | swap locks immediately; notify patient |
| `POST /booking/:id/reschedule-request` | patient | checks (cutoff, count, none open) → hold new slot → RESCHEDULE_REQUESTED; notify doctor |
| `POST /booking/:id/reschedule-decision` | doctor | approve (swap locks, count = 1) / reject (free new lock) |
| `POST /booking/:id/cancel` | patient / doctor | release lock; refund pending if paid |
| `POST /booking/:id/confirm` / `reject` | doctor | verify UTR uniqueness → CONFIRMED / REJECTED; care link |
| `POST /booking/:id/status` | doctor | CHECKED_IN / COMPLETED / NO_SHOW |
| `POST /booking/walk-in` | doctor | create patient (if new) + appointment + care link |
| `POST /booking/:id/refund` | doctor | mark refunded + ref |
| `POST /rx/:id/finalize` | doctor | freeze, version, verify code, notify patient |
| `POST /feedback` | patient | once per completed appointment |
| `POST /files?purpose=`, `GET /files/:id` | patient/doctor/admin | authorize by ownership/care link → Drive upload/stream, metadata in `files/{id}` (ADR-007) |
| `POST /uploads/cloudinary-signature` | doctor/admin | signed public-image upload |
| `POST /admin/doctors/:uid/approve` / `reject` / `suspend` | admin | set claims, create doctor doc, notify |
| `POST /admin/users/:uid/admin` | admin | grant/revoke admin |
| `POST /account/link-records`, `/account/export`, `/account/delete-request` | patient | DPDP flows |
| `GET /rx/verify/:code` | public | minimal verification info |
| **Cron** `*/15 * * * *` | — | expire holds, expire unconfirmed, auto-reject undecided reschedule requests at cutoff, send reminders (24 h / 2 h), retry failed notifications, Gmail token health check |
| **Cron** `0 3 * * *` (IST night) | — | trigger GitHub rebuild of hero site (prerender freshness), cleanup |

Notifications fan out to in-app (Firestore), FCM web push (free) and email (Q11, rate-capped with fallback to in-app only).

### 8.7 Slot computation (client, read-efficient)
Available slots = schedule (1 doc) ∖ leaves (small query) ∖ `slotLocks` for the date range (1 query) ∖ past/lead-time/horizon. Slots are **never materialized**. Each patient slot search costs about 3 reads plus one per booked slot that day.

## 9. Security rules (outline; full rules + tests in P0/P4)

```js
function signedIn() { return request.auth != null; }
function isAdmin()  { return signedIn() && request.auth.token.admin == true; }
function isDoctor() { return signedIn() && request.auth.token.doctor == true; }
function me()       { return request.auth.uid; }
function careLinked(patientId) { return exists(/databases/$(database)/documents/careLinks/$(me() + '_' + patientId)); }

// Catalogue: public read published; admin write
match /clinics/{id}, /treatments/{id}, /treatment-categories/{id}   → read: published || isAdmin; write: isAdmin
match /settings/{id}                                                → read: true; write: isAdmin
match /testimonials/{id}                                            → read: published; write: none (Worker)
match /faqs/{id}, /blogs/{id}      → read: published || author || isAdmin; create/update: isDoctor && authorUid == me(); admin may set status only
match /doctors/{uid}               → read: published || uid == me() || isAdmin; update: uid == me() && isDoctor && only profile fields
  match /private/{d}, /schedules/{d}, /leaves/{d} → read/write: uid == me() && isDoctor   (schedules/leaves also public-read for slot calc)
match /doctorApplications/{uid}    → read: uid == me() || isAdmin; create/update: uid == me() && status == 'pending'
match /slotLocks/{id}              → read: true (no PII: only status/time); write: none (Worker)
match /appointments/{id}           → read: resource.data.patientAccountUid == me() || resource.data.doctorUid == me(); write: none (Worker)
match /prescriptions/{id}          → read: (patientAccountUid == me() && status == 'final') || doctorUid == me();
                                     create/update: isDoctor && doctorUid == me() && status == 'draft' && careLinked(patientId)
match /patients/{id}               → read: accountUid == me() || ownerUid == me() || (isDoctor && careLinked(id)); update: owner (non-clinical fields)
match /reports/{id}                → read: patientAccountUid == me() || (isDoctor && careLinked(patientId)); write: none (Worker)
match /clinicalNotes/{id}          → read/write: isDoctor && resource/request doctorUid == me() && careLinked(patientId)
match /prescriptionTemplates/{id}, /medicines/{uid}/**, /protocols/{uid}/** → doctor own
match /notifications/{uid}/items/{id} → read, update(read flag): uid == me()
match /queries/{id}                → read/update: isAdmin (type general) || (isDoctor && doctorUid == me()); create: none (Worker)
match /feedback/{id}               → read: patientAccountUid == me() || doctorUid == me(); update: doctor reply only
match /appFeedback/{id}, /auditLog/{id} → read: isAdmin; write: none
// default deny
```

The emulator test matrix covers every role × collection × operation, including the negative cases: a patient can't read another patient's appointment, a doctor without a care link can't read the chart, and admin can't read prescriptions.

## 10. Design direction
- Keep the brand: olive `#6b7c5e`, sand `#b8a896`, warm background `#f5f3f0`, gold `#d4af37`, earthy text `#4A4C3F`. One token file drives Material M3 and Tailwind (ADR-003).
- **Hero:** editorial and calm, with large imagery, serif display headings, botanical dividers, scroll-reveal motion and a sticky booking CTA.
- **Patient portal:** mobile-first, bottom navigation (Home · Book · Appointments · Records · Profile), a large slot picker (date strip + time chips), a clear status timeline, and a checkout card with the QR.
- **Doctor portal:** desktop-first with a responsive sidenav. The calendar is the home screen; the requests inbox shows a count badge; the prescription writer is a split view (form | live print preview); keyboard shortcuts.
- **Admin:** Material data tables and dialogs, denser layout.
- **Motion:** shared tokens (150/250/400 ms), `animate.enter/leave` for lists and toasts, View Transitions between routes, slot chips animating on selection; all reduced under `prefers-reduced-motion`.
- **Print:** dedicated print stylesheet; no app chrome; tested in Chrome and Safari for A4/A5.

## 11. Free-tier capacity plan

Assumptions: 5 doctors, 40 appointments/day, 300 hero visitors/day, 100 active patients/day.

| Service | Free limit | Estimated use | Headroom / mitigation |
|---|---|---|---|
| Firestore reads | 50,000/day | ~12–18k (hero ~6k, portals ~8k, calendars w/ listeners ~3k) | Prerender hero; `getDocs` over listeners where realtime isn't needed; per-session cache |
| Firestore writes | 20,000/day | ~1.5k | Ample |
| Firestore storage | 1 GiB | < 100 MB/yr (text only) | Files live in the clinic Drive |
| Firebase Auth | Spark limits for Google sign-in | < 1k MAU | Ample |
| Hosting | 10 GB stored, 360 MB/day transfer | ~150–250 MB/day after image optimization | **Main risk**: optimize images (target < 500 kB first load), long cache headers, images from Cloudinary |
| FCM | No cost | — | — |
| Workers | 100k req/day, 10 ms CPU, 5 cron triggers | ~3–5k req/day; 2 crons | Ample |
| Workers KV | 100k reads / 1k writes per day | ~100 writes/day | Ample |
| Google Drive (clinic) | 15 GB, shared with Gmail | ~2–4 GB/yr of reports, **never deleted** (Q13) | 10 MB/file cap; compress images client-side (target < 1 MB); usage alert at 7 GB. At ~8 GB, decide on cold archive: export older files to the clinic's Google Drive (15 GB free) with an index kept in Firestore, or accept a small paid tier |
| Cloudinary | Free plan credits | Public images only | Fine |
| Email (Gmail API, personal account) | Gmail's sending limits for personal accounts (≈ 500 recipients/day, to be verified) | ~3 per appointment → ~120/day | Push + in-app primary; email only for confirm/reschedule/cancel/reminder; daily cap guard at 400 |
| GitHub Actions | Free minutes (plan-dependent) | ~5 min/day | Fine |

When a limit is hit, the system degrades gracefully. Email falls back to in-app only. If Firestore reads run out, a friendly "high traffic" message appears and the prerendered hero still works.

## 12. Delivery plan

| Phase | Scope | Exit criteria |
|---|---|---|
| **P0: Security hotfix** (new repo only; legacy code untouched) | New repo bootstrap; `firestore.rules` **interim** version that keeps the legacy apps working (public catalogue read, validated create on `queries`/`feedback`, everything else admin-claim only); `scripts/set-admin.ts`; rules tests against the legacy query patterns. **Deploying rules affects the live legacy sites, so it needs explicit go-ahead** | Rules tests pass; deploy approved; live sites work |
| **P1: Foundation** (new repo) | Angular 22 workspace (Node 24), zoneless, static prerender output, Firebase SDK providers (no AngularFire), folder structure for 4 areas, `data/` layer, auth store + role guards, ESLint boundaries, Vitest, Firebase config, CI | Skeleton of all 4 areas builds, tests and lints green in CI; legacy site untouched |
| **P2: Design system** | Tokens, M3 + Tailwind v4, fonts, `shared/ui`, motion, print base, image pipeline | Kitchen-sink route approved |
| **P3: Hero redesign** | Sections, doctors directory/profiles, treatments, clinics, FAQ, blog, prerender, SEO | Lighthouse targets met |
| **P4: Platform services** | Worker `api` scaffold (auth verify, Firestore REST, KV token cache), forms endpoints, notifications (in-app, FCM, email), private files (clinic Drive), Cloudinary signing, crons, Google sign-in, role guards, full rules v3 + tests, migration script, retire Supabase | Rules matrix green; forms via Worker; $0 bill |
| **P5: Admin** | Port admin features; doctor approvals; catalogue; queries/app feedback; settings; users/audit | Admin parity + approvals working |
| **P6: Doctor portal: onboarding and setup** | Registration → approval, profile, clinics/treatments assignment, schedules/leaves, payment & booking settings, FAQ/blogs, queries | Approved doctor appears on hero with bookable schedule |
| **P7: Booking** | Slot computation, hold → UPI → confirm, reschedule-once, cancel/refund, patient dashboard, doctor requests inbox + calendar (day/week/month), walk-ins, reminders | E2E booking flow test green; no double-booking under concurrency test |
| **P8: Clinical records** | Patient chart, prescription writer, medicine master/protocols, template designer, print routes, reports upload/view, Rx verify page, receipts | Doctor issues & patient prints Rx in clinic layout |
| **P9: Engagement & polish** | Feedback → testimonials, family members, health profile/intake, Prakriti quiz, PWA + push, notification centre, ledger, analytics, DPDP export/delete | Feature checklist complete |
| **P10: Cutover** | Deploy the new app to the default Hosting site (it was on preview channels until now); redirect old admin site; final rules v3; CSP/headers; Playwright in CI; archive both legacy repos; runbooks | New app live at `dr-shreya-patel.web.app`; legacy repos archived |

## 13. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Manual UPI verification errors / fake UTRs | Lost revenue, disputes | Doctor verifies in bank app before confirming; unique reference note; duplicate-UTR detection; screenshot optional evidence |
| UPI apps refuse payment links to personal IDs | Patients can't pay | Require business UPI ID; always show QR (scan works universally) |
| Email deliverability without a custom domain | Patients miss emails | Sent from the clinic's real Gmail (DMARC-aligned); push + in-app primary; reminders also visible in dashboard |
| Gmail OAuth refresh token revoked or expired | Emails stop | Use an OAuth client in *Production* status (tokens in *Testing* expire after 7 days); health check in cron; admin alert in-app |
| Firestore 50k reads/day exceeded on a busy day | Portal errors | Capacity plan §11; avoid listeners on large lists; pagination; caching |
| Worker holds a powerful service account | Breach = data exposure | Least-privilege SA, secrets encrypted in Cloudflare, ID-token verification, audit log, key rotation |
| Medical data on third-party storage (clinic Google Drive) | Privacy/compliance | App-only `drive.file` folder, never shared, Worker-only access, no public links; documented in privacy notice |
| Scope size | Slow delivery | Strict P0/P1/P2 priorities; each phase shippable |
| iOS web push requires installed PWA | Fewer push recipients | In-app + email fallback; install prompt |
| Free-tier terms change | Cost / outage | No card on vendor accounts where possible; yearly review; abstractions per provider (email, files) |

## 14. Success metrics
- ≥ 60% of appointments booked online within 3 months of launch.
- Median request → confirmation time < 4 h.
- 0 double bookings; 0 unauthorized-access findings in rules tests.
- 100% of finalized prescriptions printable in clinic layout.
- Hero mobile Lighthouse: Perf ≥ 90, A11y 100, SEO ≥ 95.
- Monthly infrastructure bill: **$0**.

## 15. Decisions log (former open questions)

| # | Question | Decision |
|---|---|---|
| Q2 | Admin path | `/admin` (default) |
| Q3 | Multiple admins / roles | Single `admin` claim; admins can grant more (default) |
| Q5 | Heading font | Serif display + Lato; Noto Gujarati/Devanagari for regional text (default) |
| Q6 | Icons | Lucide (default) |
| Q7 | Doctor DOB | Dropped; professional data only (default) |
| Q8 | Domain | **Firebase Hosting domain only** (`dr-shreya-patel.web.app`) |
| Q9 | Feedback source | Testimonials only from completed appointments; open site form → app feedback (default) |
| Q11 | Email provider | **Gmail API from the clinic's Gmail** (owner: "whichever is better"; chosen for DMARC alignment without a domain) |
| Q12 | Prescription languages | **English, Gujarati, Hindi** |
| Q13 | Record retention | **Never delete medical records** |
| Q14 | Prepayment | Per doctor, per clinic setting; default **prepay via UPI** (default) |
| Q15 | Patient reschedule re-approval | **Yes, the doctor must approve patient reschedules** |
| Q16 | Cutoff | **4 hours** (default; configurable per doctor) |
| Q17 | Pre-printed letterhead | **No.** Always print the full header |
| Q18 | Doctors at launch | **Dr. Shreya only**; platform stays multi-doctor ready (registration + approval still built) |
| Q20 | WhatsApp: which number for the Cloud API (existing Business-app number via coexistence, or a new number)? Enable paid W3 templates? | W1 now; W2 with the existing number if coexistence is allowed, else a second number; W3 off |
| Q19 | Firebase project | Same project `dr-shreya-patel` (shared with legacy apps until cutover). New app deploys to **preview channels** until P10 (default) |

## 16. Changelog
- **v1.2 (2026-12-07):** Private files move from Cloudflare R2 to the clinic's Google Drive (ADR-007), because R2 can't be enabled without a payment card. Gmail and Drive share one clinic OAuth token (`gmail.send` + `drive.file`). File upload is one Worker request (`POST /files`).
- **v1.1 (2026-12-06):** WhatsApp updates added (§6.5): free click-to-chat (W1), free automated updates inside the 24 h service window after patient opt-in (W2), paid utility templates optional (W3).
- **v1.0 (2026-12-06):** Open questions answered (Q11–Q18). Patient reschedules need doctor re-approval (new `RESCHEDULE_REQUESTED` state). Trilingual prescriptions (EN/GU/HI). Medical records are never deleted (deactivation flow + R2 archive plan). Full header always printed. Email via Gmail API. Launch with Dr. Shreya only. All new code lives in a new repo `doctors-portfolio`; legacy repos stay untouched; P0 re-scoped so legacy code isn't changed.
- **v0.3 (2026-12-06):** Expanded to a platform with four areas: patient portal (Google sign-in, booking with UPI and approval, reschedule once, cancel/refund, records, printing) and doctor portal (self-registration with admin approval, availability, calendar, patients, prescriptions with per-clinic templates, reports, queries, FAQs/blogs). Admin scope reduced to catalogue, approvals, app-level queries/feedback and settings. Worker becomes the command API; R2 for private files; FCM push; email provider reopened (Q11) since there's no custom domain. Added ADR-005, ADR-006, a capacity plan and a new phase plan.
- **v0.2:** Zero-cost constraint; Supabase replaced by Cloudflare Worker.
- **v0.1:** First draft from code review of both repos.
