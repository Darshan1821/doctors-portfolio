# Doctors Portfolio: Ayurveda clinic platform

One Angular 22 app with four areas:

| Area | Path | Who |
|---|---|---|
| Hero site | `/` | Public (prerendered) |
| Patient portal | `/patient` | Patients (Google sign-in) |
| Doctor portal | `/doctor` | Approved doctors |
| Admin | `/admin` | Site admins |

Everything runs on free tiers (Firebase Spark + Cloudflare). See **[docs/PRD.md](docs/PRD.md)** for the product spec, **[docs/adr/](docs/adr)** for the architecture decisions, and **[docs/PROGRESS.md](docs/PROGRESS.md)** for what's done and what's pending.

## Prerequisites
- Node 24 (`nvm use`)
- JDK 21+ for the Firebase emulators (`brew install openjdk@21`)

## Commands
| Command | What it does |
|---|---|
| `npm start` | Dev server at http://localhost:4200, using the **emulators** |
| `npm run emulators` | Firestore + Auth emulators (UI at http://localhost:4000) |
| `npx ng test --watch=false` | Unit tests (Vitest) |
| `npm run test:rules` | Firestore security-rules tests against the emulator |
| `npm run lint` | ESLint, including architecture boundary rules |
| `npm run e2e` | Browser tests (Playwright) against the emulators and a local Worker |
| `npm run build` | Production build; prerenders public pages from **live** Firestore, then adds the sitemap and the per-page script CSP |
| `npm run backup -- --key <service-account.json> [--yes]` | Firestore backup to local JSON files (see the runbook) |
| `npm run set-admin -- --email <addr> --key <service-account.json>` | Grant the `admin` claim (key kept outside the repo) |

## Structure
```
src/app/
  core/       firebase providers, auth store + role guards, config
  data/       models + repositories (the only code that touches Firestore)
  shared/     UI building blocks
  features/   hero | patient | doctor | admin   (must not import each other)
firestore.rules, firestore.indexes.json, tests/rules/
e2e/          Playwright tests (run against the emulators)
scripts/      build steps and admin scripts (run locally)
workers/api/  Cloudflare Worker (the API)
hosting/      the legacy admin site's redirect
```

## Deployment
The site is on **Firebase Hosting** (Spark): `https://dr-shreya-patel.web.app` (target `main`).
CI deploys PR previews and the `next` channel when the repo variable `FIREBASE_HOSTING_ENABLED`
is `true`, and the live site when `FIREBASE_HOSTING_LIVE` is `true`. Security headers and the
Content-Security-Policy are in `firebase.json`; `scripts/csp.mts` adds each page's script hashes.

Firestore rules and indexes, and the legacy admin redirect (`hosting:legacy-admin`), are
deployed by hand with sign-off. Steps, limits, key rotation and backups:
**[docs/RUNBOOK.md](docs/RUNBOOK.md)**.

Required GitHub secrets: `FIREBASE_SERVICE_ACCOUNT_DR_SHREYA_PATEL`, `CLOUDFLARE_API_TOKEN`,
`CLOUDFLARE_ACCOUNT_ID`.
