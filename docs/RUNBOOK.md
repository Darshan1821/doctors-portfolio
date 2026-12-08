# Runbook

How to run, deploy and look after the clinic platform. Everything stays on free plans
(ADR-004): Firebase **Spark**, Cloudflare **Free**, the clinic's own Google account.
Nothing here needs a card.

## 1. Cutover (P10, once)

Do these in order. Steps marked **owner** change live systems.

1. **Owner: deploy Firestore rules** from this repo only (never from the legacy repos):
   `npx firebase deploy --only firestore:rules`. Includes the P8 care-link and P9
   feedback / `privacyRequests` changes.
2. **Owner: redeploy the Worker** (`cd workers/api && npx wrangler deploy`, or push to
   `main` with the Cloudflare secrets set). P7–P9 added `/booking/*`, `/feedback/*`,
   `/privacy/*` and the "busy" message.
3. **Check sign-in domains:** Firebase console → Authentication → Settings → Authorized
   domains lists `dr-shreya-patel.web.app` and `dr-shreya-patel.firebaseapp.com`.
4. **Try a preview first:** set the repo variable `FIREBASE_HOSTING_ENABLED=true`
   (GitHub → Settings → Secrets and variables → Actions → Variables). Every PR then gets
   a preview URL and `main` updates the `next` channel. Walk through §5 there.
5. **Owner: go live:** set `FIREBASE_HOSTING_LIVE=true`. The next push to `main` (or the
   nightly rebuild) deploys to `https://dr-shreya-patel.web.app`, replacing the legacy
   site. Or deploy by hand: `npm run build && npx firebase deploy --only hosting:main`.
6. **Owner: redirect the old admin site:**
   `npx firebase deploy --only hosting:legacy-admin`. Every URL on
   `admin-portal-76.web.app` then moves permanently (301) to `/admin`.
7. **Smoke test production** (§5), including opening a PDF report.
8. **Owner: retire the legacy apps:** archive the `admin-portal` and `shreya-portfolio`
   repos on GitHub (Settings → Archive); delete the Cloudinary _unsigned_ upload
   presets; delete the Supabase project. Do these only after a week of the new site
   running without problems.

**Rollback:** Firebase console → Hosting → `dr-shreya-patel` → Release history → the
previous release → _Rollback_. Takes effect in about a minute. Firestore rules have the
same history under Firestore → Rules.

### Switch on (optional, free)

- **Visitor stats (Cloudflare Web Analytics):** Cloudflare dashboard → Analytics & Logs →
  Web Analytics → _Add a site_ → `dr-shreya-patel.web.app` → choose the JavaScript snippet
  and copy the `token` value. Put it in `webAnalyticsToken` in
  `src/environments/environment.base.ts` and push. It counts visits that start on a public
  page (never the patient, doctor or admin areas), sets no cookies, and needs no consent
  banner. The CSP already allows it.
- **Google review links:** Google Business Profile → _Ask for reviews_ → copy the link.
  Admin → Clinics → edit the clinic → _Google review link_; for online consultations,
  Admin → Site settings → _Google review link_. Patients see it after they rate a visit
  (every rating: Google does not allow asking only happy patients).
- **Video links:** online consultations get a free Jitsi room when confirmed; the doctor
  can paste their own link instead (appointment → _Change video link_). For Google Meet
  links instead, see `workers/api/README.md` step 5 (one extra Google permission, then
  `"MEETING_PROVIDER": "meet"`).

## 2. Free-tier limits

| Service                                | Free limit                                                        | What uses it                                                  | When it runs out                                                                                   |
| -------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Firestore (Spark)                      | 50,000 reads, 20,000 writes, 20,000 deletes per day; 1 GiB stored | every page that shows data; each production build (prerender) | Reads fail until midnight Pacific (13:30 IST). The Worker answers "busy, try again in a few hours" |
| Firebase Hosting (Spark)               | 10 GB stored, 360 MB transfer per day                             | the website                                                   | Site stops serving for the rest of the day                                                         |
| Cloudflare Workers                     | 100,000 requests per day, 10 ms CPU each                          | bookings, feedback, files, email, crons                       | API calls fail until 00:00 UTC                                                                     |
| Cloudflare KV                          | 100,000 reads, 1,000 writes per day                               | rate limits, caches                                           | Worker falls back or rejects                                                                       |
| Gmail (clinic account)                 | about 500 recipients per day                                      | booking emails                                                | The Worker caps itself at `EMAIL_DAILY_CAP` (150) and skips the rest; in-app notices still arrive  |
| Google Drive                           | 15 GB shared with Gmail and Photos                                | reports and payment screenshots                               | Uploads fail                                                                                       |
| Cloudinary                             | free plan credits per month                                       | public images                                                 | Uploads fail; existing images keep working                                                         |
| Cloudflare Web Analytics               | free, no set limit                                                | visitor stats                                                 | Nothing breaks; stats stop                                                                         |
| Jitsi Meet (meet.jit.si) / Google Meet | free                                                              | online consultation video                                     | Doctor pastes another link (appointment → _Change video link_)                                     |

Things that use Firestore reads you might not expect:

- **Each production build** prerenders public pages from live data (CI on every push to
  `main`, plus the nightly 03:00 IST rebuild). Batch changes into fewer pushes.
- `npm run start:live` serves the production configuration against live data. Prefer
  `npm start` (emulators).
- Doctor **Insights** and **Ledger** read one document per appointment in the period.
- **Backups** read every document (§4).

Watch usage: Firebase console → Firestore → Usage; Cloudflare dashboard → Workers → Metrics.

## 3. Secrets and key rotation

Never paste a secret into chat, an issue or a commit. Worker secrets are set with
`npx wrangler secret put <NAME>` (in `workers/api`), which prompts for the value.

| Secret                                                                             | Where                                      | Rotate                                                                                                                                                                                       |
| ---------------------------------------------------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GCP_SA_EMAIL`, `GCP_SA_PRIVATE_KEY`                                               | Worker                                     | Google Cloud console → IAM → Service accounts → the Worker's account → Keys → _Add key_ (JSON). Put both values, check the site works, then delete the old key. Yearly, or at once if leaked |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `GMAIL_SENDER` | Worker                                     | Re-run the Gmail OAuth consent with the clinic account for a new refresh token. Needed if the clinic changes its Google password or revokes access                                           |
| `DRIVE_FOLDER_ID`                                                                  | Worker                                     | Only if the folder changes                                                                                                                                                                   |
| `TURNSTILE_SECRET`                                                                 | Worker                                     | Cloudflare dashboard → Turnstile → the widget → _Rotate secret_                                                                                                                              |
| `CLOUDINARY_*`                                                                     | Worker                                     | Cloudinary console → API keys → new key; then remove the old one                                                                                                                             |
| `GITHUB_TOKEN`                                                                     | Worker (nightly rebuild)                   | Fine-grained token with _Contents: read and write_ on this repo only (needed to send the rebuild event); renew before it expires                                                             |
| `ADMIN_NOTIFY_EMAIL`                                                               | Worker                                     | When the admin inbox changes                                                                                                                                                                 |
| `FIREBASE_SERVICE_ACCOUNT_DR_SHREYA_PATEL`                                         | GitHub secret                              | Firebase console → Project settings → Service accounts → new key → paste into the GitHub secret → delete the old key                                                                         |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`                                    | GitHub secrets                             | Cloudflare → My Profile → API Tokens (template _Edit Cloudflare Workers_)                                                                                                                    |
| Admin script key                                                                   | `~/.config/firebase-keys/` on your machine | Same as the service-account row; never inside the repo                                                                                                                                       |

After rotating a Worker secret there is nothing to redeploy: secrets apply to the next request.

## 4. Backups

Spark has no scheduled Firestore export, so back up by hand, **weekly** and before any
big change (rules, migrations):

```sh
npm run backup -- --key ~/.config/firebase-keys/dr-shreya-patel.json            # shows the count
npm run backup -- --key ~/.config/firebase-keys/dr-shreya-patel.json --yes      # writes ~/clinic-backups/<time>/
```

- It reads every document, so run it after 13:30 IST (when the quota resets) and not on
  a day the quota is tight.
- The files hold medical data. Keep them off shared machines; copy the folder to the
  clinic's Google Drive and delete old local copies.
- Private files (reports, screenshots) already live in the clinic's Drive and are not
  part of this backup.
- Restoring is a manual job (write the documents back with the Admin SDK); test it on the
  emulator first.

## 5. Smoke test (after a deploy)

On a phone and a laptop:

1. Home, a treatment, a doctor profile, clinics, `/prakriti` load; send the contact form.
2. Patient: sign in with Google, book a slot, see it under Appointments, open a
   prescription and a **PDF report**.
3. Doctor: sign in, Today, Calendar, Requests, write and finalise a prescription,
   Insights.
4. Admin: sign in at `/admin`; `admin-portal-76.web.app` redirects there.
   4a. Confirm a test online booking: it gets a video link, and the patient sees _Join video
   consultation_. Open the link once as the doctor (meet.jit.si asks you to sign in).
5. Browser console shows no `Content-Security-Policy` errors. If a feature breaks
   because of one, add the blocked host to the right directive in `firebase.json`
   (`connect-src` too: the service worker fetches on the page's behalf).

## 6. Tests

| Command                      | What                                                                                                                                                                                                     |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npx ng test --watch=false`  | Unit tests                                                                                                                                                                                               |
| `npm run test:rules`         | Firestore rules against the emulator                                                                                                                                                                     |
| `cd workers/api && npm test` | Worker tests                                                                                                                                                                                             |
| `npm run e2e`                | Browser tests (Playwright): starts the emulators, seeds, builds against them with the production headers and CSP, and runs `e2e/` with the local Worker. Needs Java 21 and Chrome (CI installs Chromium) |

With the emulators already running (`npm run emulators`), `npm run e2e:run` skips starting them.
