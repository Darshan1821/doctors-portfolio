# ADR-002: Angular 22 with the Firebase JS SDK directly (no AngularFire)

**Status:** Proposed
**Date:** 2026-12-06
**Deciders:** Darshan Bangoria

## Context
Both apps are on Angular 19.2 + `@angular/fire` 19. The user wants the latest Angular tooling. As of 2026-12-06 on npm:
- `@angular/core` / `@angular/material` latest = **22.3.2**. It requires Node `^22.22.3 || ^24.15.0 || >=26`.
- `@angular/fire` latest stable = **21.0.0**, peer `@angular/core ^21.2.0`. v22 exists only as canary builds.
- The local machine runs **Node 18.10**; CI pins Node 22.17.1. Both are too old for Angular 22.

## Decision
Upgrade to **Angular 22**, zoneless, and **drop AngularFire**. Use the modular **Firebase JS SDK** through our own small `core/firebase` providers (injection tokens for `Firestore`, `Auth`) and expose data only through `data/repositories`. Upgrade Node to 22.22+ (or 24 LTS) locally and in CI.

## Options considered

### A. Angular 22 + Firebase SDK directly (**chosen**)
| Complexity | Low–Med: ~50 lines of providers + an rxjs/signal helper per query |
| Cost | $0 |
| Scalability | Not affected |
| Familiarity | Same SDK functions (`collection`, `getDocs`, …), different import path |

**Pros:** truly latest Angular; no dependency on AngularFire's release lag; zoneless works without zone-wrapping; smaller bundle. **Cons:** we write our own `authState`/`docData` helpers (trivial with `onSnapshot`/`onAuthStateChanged`).

### B. Angular 21 + AngularFire 21
**Pros:** supported combination today. **Cons:** one major behind on day one; the same problem returns at every Angular release.

### C. Angular 22 + AngularFire canary / `--force`
**Cons:** unsupported, risky for production. Rejected.

## Trade-off analysis
AngularFire's main value was zone integration and DI sugar. With zoneless Angular and signals, its value is small and its release lag is a recurring cost. A thin wrapper behind repositories also makes the data layer easy to unit-test.

## Consequences
- Easier: upgrade Angular on its own schedule; mock repositories in tests.
- Harder: maintain ~3 helper functions.
- Upgrade path: `ng update` one major at a time (19→20→21→22) and run the Material/core migrations at each step. Replace AngularFire **before** the 21→22 step.

## Action items
1. [ ] Install Node 22.22+ locally (`nvm install 22`); bump CI `node-version`.
2. [ ] `ng update @angular/core@20 @angular/cli@20 @angular/material@20`, then 21, then 22.
3. [ ] Add `core/firebase/firebase.providers.ts`; migrate services into `data/repositories`.
4. [ ] `provideZonelessChangeDetection()`; remove `zone.js` polyfill.
