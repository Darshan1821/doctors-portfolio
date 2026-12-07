# ADR-007: Private medical files in the clinic's Google Drive

**Status:** Accepted
**Date:** 2026-12-07
**Deciders:** Darshan Bangoria (owner)
**Supersedes:** [ADR-006](ADR-006-private-file-storage-r2.md)

## Context
ADR-006 chose Cloudflare R2 for private files: patient reports, doctor registration certificates and payment screenshots. While setting up, the owner found that **R2 won't activate without a payment card**, even for the free 10 GB. A card on file with automatic overage billing is the reason Firebase Blaze was rejected (ADR-004), so R2 breaks the same "free of cost" rule.

The requirements haven't changed:
- private, never publicly reachable;
- every access authorised server-side (patient, care-linked doctor, admin for certificates only);
- files up to 10 MB;
- never deleted;
- no card.

## Decision
Store private files in **one folder of the clinic's own Google Drive**, written and read **only by the Worker** through the Drive API.

- **Credentials:** the same clinic Google OAuth client and refresh token as email (ADR-004/Q11), with a second scope, `drive.file`. That scope only reaches files the app itself created, so a leaked token can't read the rest of the clinic's Drive.
- **Upload:** `POST /files` → Worker authorises the caller, checks size and type (by magic bytes) → Drive multipart upload into the app folder → `files/{id}` metadata in Firestore with `storageRef` = the Drive file id.
- **Download:** `GET /files/:id` → Worker re-checks access → streams `alt=media` with `Cache-Control: private, no-store`.
- **Isolation:** files are never shared and never get a public link. The folder is created on first use (or set with `DRIVE_FOLDER_ID`) and cached in KV.
- **Swappable:** behind a `FileStore` interface (`workers/api/src/storage`), so R2/S3 can replace it if a card ever becomes acceptable.

## Options considered

| Option | Card? | Free storage | Notes |
|---|---|---|---|
| **Google Drive, clinic account (chosen)** | No | 15 GB, shared with that Gmail | Same OAuth client as email; data stays in an account the clinic owns; `drive.file` limits the blast radius |
| Cloudflare R2 (ADR-006) | **Yes** | 10 GB | Cleanest API, but violates the no-card rule |
| Cloudinary private assets | No | 25 credits | Medical files mixed with marketing images; PDF delivery off by default on free plans |
| Firestore base64 | No | 1 GiB total, 1 MiB/doc | Too small; eats read quota |
| Firebase Storage | Blaze | — | Needs Blaze |

## Consequences
- **Easier:** no new vendor or account. The clinic can see its records in its own Drive, so backups and export are simple (Google Takeout).
- **Harder:**
  - Storage is shared with the clinic's Gmail (15 GB). Images are compressed client-side (target < 1 MB), and usage is shown in the admin dashboard (P9).
  - If the refresh token is revoked, uploads and downloads stop as well as email. The 15-minute cron health check logs it.
  - Staff must not move, share or delete files in the app folder (documented in the README).
  - API calls are rate-limited per user, which is far above clinic volume.
- **Revisit:** if storage nears 12 GB, buy Google One storage (a cost decision for the owner), or move to R2 if a card becomes acceptable.
