# Backend review and branch provenance — 2026-12-09

> **Historical review:** Backend [PR #3](https://github.com/saadati-mohammad/libraryBk/pull/3) subsequently incorporated/adapted these proposals on `master` at `a4809d2e3e2bf842f12841f0d1f66eaece98b2cb`. [Backend CI](https://github.com/saadati-mohammad/libraryBk/actions/runs/48247287254) passed on that commit. The original findings and proposal statuses below refer to the earlier snapshot; deployment, MySQL/SMTP, cross-replica guarantees and product-transformation gaps remain unverified or open.

Scope is a targeted cross-repository review, not a complete source-code audit or a claim that the product transformation is implemented. Frontend snapshot: merge commit `7d96ab23dfcab8244077b8135a6d4f8ff9b9545b`; backend snapshot: `7b04b49e1fc816ce11c9a3595eabed2fc286861c`.

## Deleted branch provenance

- Backend `feature/system-overhaul` pointed to `985c52e69ec6c90827fe230e6defa5ced5d22c91`, an ancestor of `master` (GitHub compare: 0 commits ahead).
- Backend `feature/product-transformation` pointed to `3a4f963e363bff72b7bf04b8abb45b6afe0711c8`, also an ancestor of `master` (0 ahead). [PR #2](https://github.com/saadati-mohammad/libraryBk/pull/2) merged it as `7b04b49e1fc816ce11c9a3595eabed2fc286861c`. Its unique commit added four transformation tracking documents, not application implementation.
- The frontend-hosted `integration/backend-patches/` are **proposals**, not backend commits, and were not in either deleted backend branch. Their presence on frontend `master` does not mean the server or Render deployment includes them.

## Findings and proposed changes

| Area | Finding | Status |
| --- | --- | --- |
| Password reset | Existing and unknown email addresses can produce different HTTP statuses when mail is unconfigured/fails; mail delivery and DB commit are not atomic. | Patch 001 is a proposed status-code mitigation; SMTP timing, durable delivery and transaction consistency remain open. |
| Phone scanner | API session, pending relay queue and 1.2-second suppression live in one server process. A lost HTTP response can produce another delivery on a later retry. | Patch 003 proposes a per-pairing, bounded idempotency ledger and closes a submit/close race. It is not applied or deployed. |
| Frontend queue | Registered-device scans are persisted before submission; legacy server cannot acknowledge a stable idempotency key. | An opt-in client adapter sends UUIDs and persists them with scans. The flag remains **off** pending a compatible server deployment and integration checks. |
| Deployment | Preview and production use the fixed Render API host; isolated staging configuration is not proven. | Do not run mutating browser/API tests against live data. |
| Transformation | Work/edition/item migration, transactional circulation, holds, fines, tenant isolation, licensing and many other spec phases are not implemented merely by merging historical tracking documents. | Open; no production-readiness claim. |

The backend snapshot was inspected read-only; this session's writable Git branch belongs to `LibraryUI`. No commit, PR, deployment, migration or data operation was performed in `libraryBk`. The existing proposed security patch had passed H2 verification in an earlier CI run, not on production MySQL/SMTP. Patch 003 and the opt-in client have not been executed in this follow-up; even typecheck could not start because dependencies were absent. Compilation, tests and human review are deliberately deferred to the next phase. Applying patches cleanly is not proof of functional correctness.

### Public authentication follow-up

The existing per-process authentication filter covers login, forgot-password, device heartbeat and scanner submissions, but did not include public registration or reset-password redemption. `integration/backend-patches/004-bound-public-auth-requests.patch` proposes separate registration throttling and reset-redemption throttling. It is a proposed change only: no backend commit, compilation, test, deployment, verification flow or anti-bot system was delivered. Proxy/NAT fairness and distributed enforcement remain open.
