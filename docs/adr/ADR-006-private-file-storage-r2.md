# ADR-006: Private medical files on Cloudflare R2

**Status:** Superseded by [ADR-007](ADR-007-private-files-on-clinic-google-drive.md) (2026-12-07): R2 can't be enabled without a payment card
**Date:** 2026-12-06
**Deciders:** Darshan Bangoria

## Context
Doctors attach reports (lab PDFs, images) and upload registration certificates. Patients upload previous reports and payment screenshots. These files are **sensitive health data** and must be visible only to the patient, their care-linked doctors and (for certificates) admin. Constraints: $0 cost. **Cloud Storage for Firebase needs Blaze** on this project.

## Decision
Store private files in a **private Cloudflare R2 bucket** (free tier: 10 GB-month storage; Cloudflare advertises the free tier as needing no credit card, to be confirmed at signup). The bucket is bound to the Worker and has **no public access**.
- **Upload:** client `POST`s the file to `/files?purpose=…` with its ID token → Worker authorizes (role, ownership, care link), checks size (≤ 10 MB) and content type by magic bytes, writes R2 then `files/{id}` metadata (Worker-only). *(Implemented in P4 as one request instead of the planned upload-URL + PUT pair: the file passes through the Worker either way, so the extra round trip bought nothing.)* Feature records such as `reports/{id}` reference the file id.
- **Download:** `GET /files/:id` with ID token → Worker re-checks access → streams from R2 with `Cache-Control: private, no-store`.
- Images are compressed client-side before upload; PDFs are stored as-is.
- Public marketing images stay on **Cloudinary** (transformations, CDN) with signed uploads.

## Options considered

### A. R2 behind the Worker (**chosen**)
| Complexity | Low–Med | Cost | $0 within 10 GB | Security | Strong: every access authorized server-side |

**Pros:** no egress fees; same vendor as the Worker; access logic next to the booking logic. **Cons:** file traffic counts toward Worker requests (fine at this scale); new vendor for storage.

### B. Cloudinary private/authenticated assets
**Pros:** already used. **Cons:** free accounts block PDF delivery until a setting is changed; signed URL generation is limited by Admin API quotas (reported 500/h on free); medical files would share an account with marketing images. Kept as the fallback.

### C. Firestore (base64 in documents)
**Cons:** 1 MiB document limit, eats the 1 GiB free storage and reads. Rejected.

### D. Firebase Storage
Needs Blaze. Rejected by the cost constraint.

## Consequences
- Easier: strict per-file authorization; easy to add audit logging of file access.
- Harder: Worker must stream files (subject to Worker limits; 10 MB cap keeps it safe).
- Revisit: storage growth. At ~3 GB/year the free 10 GB lasts about 3 years; archive or purge per retention policy (PRD Q13).

## Action items
1. [ ] Create R2 bucket `clinic-private` (no public access) and bind it to the Worker.
2. [x] `/files/*` endpoints with access checks + tests (P4).
3. [ ] Client-side image compression and size validation.
4. [ ] Privacy notice mentions storage provider.
