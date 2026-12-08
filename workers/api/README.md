# workers/api: the platform's command API

A Cloudflare Worker (free plan) that does the server-side work Firebase Spark can't (ADR-004, PRD §8.6).

| Endpoint | Who | What |
|---|---|---|
| `POST /forms/contact`, `/forms/ask-doctor` | public + Turnstile | validate → `queries/{id}` → email admin (and in-app for the doctor) |
| `POST /forms/app-feedback` | public + Turnstile | → `appFeedback/{id}` |
| `POST /uploads/cloudinary-signature` | doctor / admin | signed Cloudinary upload (no unsigned presets) |
| `POST /files?purpose=certificate\|report` | signed in | private upload to the clinic's Google Drive (≤ 10 MB, PDF/JPEG/PNG/WebP, content sniffed) |
| `GET /files/:id` | owner / care-linked doctor / admin (certificates only) | streams from Drive, `no-store` |
| cron `*/15 * * * *` | — | clinic Google token health check (booking housekeeping arrives in P7) |
| cron `30 21 * * *` | — | nightly site rebuild (GitHub `repository_dispatch`) |

Security: Firebase ID tokens are verified against Google's keys (`aud`/`iss`/expiry); the Worker writes Firestore through REST as a least-privilege service account; CORS allows only the site and its preview channels; retries are safe through the `Idempotency-Key` header.

## Develop

```bash
cd workers/api
npm ci
npm test            # unit tests (Node; KV, Drive and Google faked)
npm run typecheck
cp .dev.vars.example .dev.vars
npm run dev         # wrangler dev on :8787, against the Firestore emulator
```

## One-time setup (owner)

All free; none of these steps asks for a card.

1. **Cloudflare account**: https://dash.cloudflare.com/sign-up. Then `npx wrangler login`.
2. **KV** (a small cache, included in the free Workers plan):
   ```bash
   npx wrangler kv namespace create CACHE      # paste the id into wrangler.jsonc
   ```
3. **Turnstile**: Cloudflare dashboard → Turnstile → Add widget, hostnames `dr-shreya-patel.web.app`, `localhost`. Put the **site key** in `src/environments/environment.ts` (`turnstileSiteKey`) and the **secret** in the Worker:
   `npx wrangler secret put TURNSTILE_SECRET`
4. **Service account** (Google Cloud console → IAM → Service accounts → Create) with only the roles
   *Cloud Datastore User*, *Firebase Cloud Messaging API Admin* and *Firebase Authentication Admin*
   (the last one lets admins approve doctors and grant admin: it sets sign-in roles). Create a JSON key, then:
   ```bash
   npx wrangler secret put GCP_SA_EMAIL         # client_email from the JSON
   npx wrangler secret put GCP_SA_PRIVATE_KEY   # private_key from the JSON (the whole -----BEGIN… block)
   ```
   Delete the downloaded JSON afterwards; never commit it.
5. **Clinic Google account: Gmail + Drive** (ADR-007). Emails are sent as the clinic Gmail and private files (reports, certificates) are stored in a folder of the clinic's Drive, using one authorisation. Google shows an "unverified app" warning once when you authorise your own app; that's fine for this single account.
   Google Cloud console → APIs → enable **Gmail API** and **Google Drive API** → OAuth consent screen (External, **publish to Production** so the refresh token doesn't expire after 7 days) → Credentials → OAuth client (Web), redirect `https://developers.google.com/oauthplayground`. In the OAuth Playground (gear → use your own credentials), **signed in as the clinic Gmail**, authorise both scopes
   `https://www.googleapis.com/auth/gmail.send` and `https://www.googleapis.com/auth/drive.file`, exchange for a refresh token, then:
   ```bash
   npx wrangler secret put GOOGLE_CLIENT_ID
   npx wrangler secret put GOOGLE_CLIENT_SECRET
   npx wrangler secret put GOOGLE_REFRESH_TOKEN
   npx wrangler secret put GMAIL_SENDER          # the clinic Gmail address
   npx wrangler secret put ADMIN_NOTIFY_EMAIL    # where new enquiries go
   ```
   **Optional, Google Meet links for online consultations:** also enable the **Google Calendar API**, add the scope `https://www.googleapis.com/auth/calendar.events` when authorising (a third scope next to the two above), put the new refresh token with `npx wrangler secret put GOOGLE_REFRESH_TOKEN`, and set `"MEETING_PROVIDER": "meet"` in `wrangler.jsonc`. Each confirmed online visit then gets a private event in the clinic's calendar ("Online consultation", no patient details) with a Meet link; it is deleted if the visit is cancelled. Without this, visits get a free Jitsi room (meet.jit.si asks the doctor to sign in once, e.g. with Google). If Meet ever fails, the Worker uses Jitsi instead.
   `drive.file` lets the app see **only the files it created**, never the rest of the Drive. On the first upload it creates the folder *Clinic private files (managed by the app, do not share)*. Don't share, move or rename that folder, and don't delete files in it (medical records are kept). It uses the account's free 15 GB, shared with Gmail.
6. **Cloudinary**: in https://console.cloudinary.com go to **Settings (gear) → API Keys**. The **cloud name** is shown at the top of that page; copy the **API Key** and **API Secret** of a key (click the eye icon to reveal the secret). Then, from this folder:
   ```bash
   npx wrangler secret put CLOUDINARY_CLOUD_NAME
   npx wrangler secret put CLOUDINARY_API_KEY
   npx wrangler secret put CLOUDINARY_API_SECRET
   ```
   Each command prompts for the value; paste it there. **Don't delete the unsigned upload presets yet**: the legacy admin portal still uploads with them. They go at cutover (P10).
7. **Nightly rebuild** (optional): a fine-grained GitHub token with *Contents: read & write* on this repo → `npx wrangler secret put GITHUB_TOKEN`.
8. **Deploy**: `npx wrangler deploy`, copy the `*.workers.dev` URL into `workerApiUrl` in `src/environments/environment.ts`. For CI deploys add the repo secrets `CLOUDFLARE_API_TOKEN` (template "Edit Cloudflare Workers") and `CLOUDFLARE_ACCOUNT_ID`.

Free-tier fit: 100k requests/day, 10 ms CPU per request (token signing is cached), KV 1k writes/day (≈ 1 per email + 1 per hour per token), Drive 15 GB (shared with the clinic's Gmail).
