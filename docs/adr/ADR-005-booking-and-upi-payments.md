# ADR-005: Appointment booking engine and UPI payments at zero cost

**Status:** Proposed
**Date:** 2026-12-06
**Deciders:** Darshan Bangoria

## Context
Patients must request slots, pay via UPI, and get doctor approval. They can reschedule once and cancel; refunds are handled by the doctor. Constraints:
- **$0 running cost.** Payment gateways (Razorpay, Cashfree, PhonePe PG, …) charge a fee per transaction, and Firebase Functions need the paid Blaze plan.
- Firestore free tier is 50k reads / 20k writes per day.
- **No double booking**, even under concurrent requests.
- Developer reports say some UPI apps (notably Google Pay) refuse `upi://pay` payment links that point to **personal** UPI IDs when opened from another app, but not ones pointing to business IDs. Unverified against NPCI circulars, so treat it as a likely risk.

## Decision

**Booking**
- Slots are **computed on the fly** from the doctor's weekly schedule, leaves and existing `slotLocks`. They aren't stored as documents.
- Booking, rescheduling, cancelling, confirming and rejecting are **commands on the Cloudflare Worker**. The Worker runs a Firestore REST **transaction** that creates or deletes a deterministic lock document `slotLocks/{doctor}_{location}_{yyyyMMdd}_{HHmm}` together with the appointment update. Firestore rejects creating a lock that already exists, so two patients can't book the same slot.
- Clients **can't write** `appointments` or `slotLocks` (rules: read-only). The Worker enforces the state machine (PRD §6.1), the cutoffs and the patient reschedule limit (`rescheduleCount < 1`).
- **Patient reschedules need doctor re-approval (owner decision).** The request holds the new slot while the original booking stays valid. Approval swaps the locks; rejection or timeout frees the new slot. A slot is never lost while waiting.
- A Worker cron (every 15 min) expires stale holds and unconfirmed requests and sends reminders.

**Payments**
- **Direct UPI to the doctor**: the doctor registers a **business UPI ID** and QR (free from their UPI app/bank; UPI to merchants has no MDR fee for the merchant in typical setups, so the doctor should confirm with their provider).
- Checkout shows a client-generated QR and a mobile deep link carrying amount and reference `AYR-XXXX`. The patient submits the **UTR** (plus an optional screenshot stored in R2).
- **The doctor verifies manually** in their bank app and confirms. The Worker rejects any UTR already used on another appointment.
- Refunds happen off-platform. The doctor records `refund.status` and a reference.

## Options considered

### A. Worker commands + slot locks + manual UPI verification (**chosen**)
| Dimension | Assessment |
|---|---|
| Complexity | Medium: state machine in one place, transactions via REST |
| Cost | $0 (no gateway fee) |
| Scalability | Comfortable for a clinic (≪ 100k Worker req/day) |
| Correctness | Strong: transactional locks, server-enforced rules |

**Pros:** free; money goes straight to the doctor; business logic is testable in one place. **Cons:** manual verification step; no automatic refunds; depends on the patient entering the UTR correctly.

### B. Client writes + complex Firestore rules (no Worker)
**Pros:** fewer moving parts. **Cons:** rules can't express "reschedule once, before cutoff, free the old lock, keep the payment" cleanly; harder to audit; notifications still need a server. Rejected.

### C. Payment gateway (Razorpay etc.) with webhooks
**Pros:** automatic verification and refunds. **Cons:** a fee on every transaction plus KYC, which breaks the $0 rule. This is the upgrade path if the clinic later accepts fees; the state machine already has the `PAYMENT_SUBMITTED → CONFIRMED` hook.

### D. Materialized slot documents per day
**Pros:** simple queries. **Cons:** thousands of writes for schedule changes, stale slots after edits, read-heavy. Rejected in favour of computed slots.

## Trade-off analysis
Manual verification costs the doctor a few seconds per booking, against a 2%+ fee and KYC for a gateway. Because confirmation is already a step the doctor must take (approval flow), folding payment verification into that step adds little friction. Keeping all transitions in the Worker gives one auditable, testable place for business rules.

## Consequences
- Easier: switching to a gateway later (replace the UTR step with a webhook); adding waitlists and series bookings on the same lock model.
- Harder: the Worker is on the critical path for booking. If it's down, booking stops but reading stays up. Monitor it with Cloudflare's free analytics.
- Revisit: if the volume of manual verification becomes a burden (> ~30/day per doctor).

## Action items
1. [ ] Implement state machine + transitions in `workers/api/src/booking/` with unit tests for every edge (cutoff, second reschedule, double-book race, expired hold).
2. [ ] Concurrency test: 20 parallel holds on one slot → exactly one succeeds.
3. [ ] Client slot calculator in `data/booking/slots.ts` with Asia/Kolkata handling + tests.
4. [ ] Checkout UI: QR (`qrcode`), deep link, UTR form with 12-digit validation.
5. [ ] Doctor onboarding copy explaining business UPI ID requirement.
