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
| `npm run build` | Production build; prerenders public pages from live Firestore |
| `npm run set-admin -- --email <addr> --key <service-account.json>` | Grant the `admin` claim (key kept outside the repo) |

## Structure
```
src/app/
  core/       firebase providers, auth store + role guards, config
  data/       models + repositories (the only code that touches Firestore)
  shared/     UI building blocks
  features/   hero | patient | doctor | admin   (must not import each other)
firestore.rules, firestore.indexes.json, tests/rules/
scripts/      one-off admin scripts (run locally)
```

## Deployment
CI deploys **only to Firebase Hosting preview channels** (`next` for `main`, one per PR) until cutover.
Firestore rules and indexes are deployed manually and only with sign-off, because the legacy apps share the same Firebase project.

Required GitHub secret: `FIREBASE_SERVICE_ACCOUNT_DR_SHREYA_PATEL`.
