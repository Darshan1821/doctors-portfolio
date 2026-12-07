# ADR-004: Zero-cost backend, replacing Supabase

**Status:** Proposed
**Date:** 2026-12-06
**Deciders:** Darshan Bangoria

## Update (2026-12-06, PRD v0.3)
The Worker (renamed `workers/api`) becomes the platform's **command API**. It handles booking transitions (ADR-005), private files on R2 (ADR-006), role claims for doctor approval and admin grants, notifications (in-app + FCM web push + email), and two cron triggers (15-min housekeeping/reminders, nightly rebuild). **Resend is dropped:** with only the Firebase domain (no custom domain), Resend can only deliver to the account owner, and patients now need email. **Email decision (Q11): Gmail API from the clinic's own Gmail.** The Worker holds an OAuth refresh token (client in *Production* status) and sends with `gmail.send`. Since Feb 2024 Gmail's DMARC policy is `quarantine`, so a `@gmail.com` From sent through Brevo or another provider gets rewritten or spam-filtered; sending through Gmail itself stays aligned. This sits behind an `EmailProvider` interface so a domain-based provider (Brevo/Resend) can replace it if a custom domain is ever added. Web push via **FCM** (free on Spark) is the primary channel.

## Update (2026-12-07, P4 built)
`workers/api` exists with forms (Turnstile + idempotency key as document id), Gmail `EmailProvider` with a daily cap (default 150) and console fallback, in-app + FCM notifications, Cloudinary signing, private files and the two crons. Private files moved from R2 to the clinic's Google Drive because R2 requires a card (ADR-007); Gmail and Drive share one clinic OAuth token (`gmail.send` + `drive.file`). The Worker needs no card anywhere: Workers, KV and Turnstile are free without one. Plain `fetch` handler + `jose`; 23 KB gzipped. Unit tests run in Node with faked KV/R2 (Miniflare kept for later integration tests). The legacy `queries` field names are kept so the legacy admin portal keeps working until cutover.

## Context

The owner requires the whole system to run **free of cost**. Today:

- Firebase project `dr-shreya-patel` provides Hosting, Firestore and Auth, which are all available on the free **Spark** plan.
- The contact email is sent by a **Supabase Edge Function** that calls **Resend**. This is the only reason Supabase is in the stack.
- Admin images go to **Cloudinary** through **unsigned** upload presets that are embedded in the admin bundle, so anyone who reads the bundle can upload.

The free plans limit what we can use:

| Service | Free-tier facts that matter here |
|---|---|
| Firebase Spark | Hosting, Firestore and Auth are free. **Cloud Functions require Blaze.** **Cloud Storage for Firebase requires Blaze**, including the default bucket, and this project's bucket (`*.firebasestorage.app`) is the new format. App Hosting (SSR) runs on Cloud Run, which Spark excludes. |
| Supabase Free | 500k Edge Function invocations/month, but projects with too little **database** activity in a week get **paused**. An Edge-Function-only project has no database activity, so it's a pause candidate. |
| Cloudflare Workers Free | 100,000 requests/day, 10 ms CPU per request (time spent waiting on network calls doesn't count). Never pauses. No card required. |
| Resend Free | 3,000 emails/month, **100/day**; free accounts can't pay for overage, so sends fail instead of billing. Without a verified domain it only delivers to the account owner. |

Blaze has a no-cost allowance, but it needs a billing account with a card and pays out automatically if usage spikes. That breaks the "free of cost" requirement in spirit, so it's excluded.

## Decision

Stay on **Firebase Spark**. Do server-side work in **one Cloudflare Worker** (`workers/forms`):

1. `POST /contact` and `POST /feedback`: verify **Cloudflare Turnstile**, validate and escape input, write to Firestore through its **REST API** using a service account (OAuth token minted with WebCrypto RS256 and cached about 55 min), then email the admin through **Resend**.
2. `POST /upload-signature`: verify the caller's **Firebase ID token** (Google JWKS, `aud`=project, `admin` claim) and return a **signed** Cloudinary upload signature. Delete the unsigned presets.

Public pages are **prerendered at build time** and refresh their data in the browser. GitHub Actions rebuilds nightly and on demand. Admin claims are set with a **local Admin SDK script**. Supabase is deleted.

```
Browser ──static HTML/JS──▶ Firebase Hosting (Spark)
   │  reads published content ─────────────▶ Firestore (Spark)  ◀── REST (service acct)
   │  admin CRUD (ID token, admin claim) ──▶ Firestore                 ▲
   │                                                                   │
   └─ forms / upload-signature ──▶ Cloudflare Worker (free) ───────────┘
                                        ├─▶ Resend (free)    → admin inbox
                                        └─▶ Cloudinary sign  → browser uploads directly
```

## Options considered

### A. Cloudflare Worker + Resend (**chosen**)
| Dimension | Assessment |
|---|---|
| Complexity | Medium: one small TS Worker, Wrangler deploy, 4 secrets |
| Cost | $0; 100k req/day is far above clinic traffic |
| Reliability | No cold-start pausing; email is best-effort after a guaranteed DB write |
| Security | Best of the options: public can't write to Firestore at all; secrets never in bundle |
| Familiarity | New vendor (Cloudflare), but plain `fetch` handler TypeScript |

**Pros:** removes the browser's double write (DB, then email); one place for validation, spam control and upload signing; doesn't pause.
**Cons:** one more account; the service-account key lives in Cloudflare secrets; Resend's 100/day cap.

### B. Keep Supabase Edge Function
| Complexity | Low (exists) | Cost | $0 | Reliability | **Project may pause after a week without DB activity** | Security | Same as today unless rewritten |

**Pros:** no migration work. **Cons:** a second BaaS kept alive just for one function; the pause risk needs a keep-alive hack; doesn't solve upload signing.

### C. Firebase Blaze + Cloud Functions + Storage
| Complexity | Lowest (one vendor) | Cost | Usually $0 within no-cost quota, **but needs a card, and spikes bill automatically** | Reliability | High |

Rejected because of the hard constraint. It's the natural upgrade path if the budget changes later. The Worker's logic would port to a Firestore `onCreate` trigger.

### D. No-backend form services (EmailJS / Web3Forms / Formspree) or Google Apps Script
| Complexity | Lowest | Cost | $0 within small monthly quotas | Security | Weak: keys in the browser, spam goes straight to the inbox, the browser still double-writes to Firestore |

**Pros:** no code to host. **Cons:** low quotas, no upload signing, PII passes through yet another third party. Kept as a fallback if Cloudflare is ever unavailable.

## Trade-off analysis

A wins over B on reliability (no pausing) and over D on security, and it also covers image uploads. C is operationally the simplest but violates the cost constraint. The extra work in A (minting a Google OAuth token and verifying Firebase JWTs in the Worker) is about 100 lines with `jose`. RS256 signing fits inside the 10 ms CPU budget, especially with the token cached.

## Consequences

- **Easier:** final Firestore rules have **no public writes**; all patient data enters through one validated path; one CI deploy for the Worker; Supabase is gone.
- **Harder:** there's no SSR, so content edits show up in prerendered HTML only after a rebuild (the browser still shows live data). There are three free vendors to watch (Firebase, Cloudflare, Resend, plus Cloudinary for images).
- **Revisit:** if traffic or emails grow past 100/day, or the clinic accepts a small bill, move to option C.

## Action items
1. [ ] Create a Cloudflare account (free, no card) and a Turnstile site key for the production domain + `localhost`.
2. [ ] Create a dedicated GCP service account with **Cloud Datastore User** role only; store its key as a Worker secret.
3. [ ] Confirm the Resend account email = admin inbox (or verify a domain).
4. [ ] Build `workers/forms` with Vitest/Miniflare tests; deploy via GitHub Actions (`wrangler deploy`).
5. [ ] Switch public forms to the Worker; tighten `firestore.rules` to deny public create.
6. [ ] Rotate Cloudinary to signed uploads; delete unsigned presets.
7. [ ] Delete the Supabase project and the `supabase/` folder.
