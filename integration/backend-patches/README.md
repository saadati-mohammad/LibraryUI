# Proposed backend changes

These files are **patch proposals**, not commits in `libraryBk`, and have not been deployed to Render. They are kept on the frontend working branch so the exact cross-repository change and its tests can be reviewed together. The dedicated CI job checks out backend commit `985c52e69ec6c90827fe230e6defa5ced5d22c91`, applies the patch and runs backend Maven verification. The separate full-stack browser job continues to run against the **unpatched** pinned backend so compatibility is not accidentally asserted for a server that has not been updated.

`001-password-reset-enumeration.patch` makes missing mail configuration return the same 503 regardless of address and returns the generic response if delivery fails, without creating a usable reset token. This closes a status-code account-existence oracle but does not address timing side channels or add a transactional outbox; delivery monitoring remains essential because the user receives a generic response even on SMTP failures. As before, mail and database commit are not atomic, so delivery may precede a failed commit. Review and apply the patch in a backend-owned branch before deploying; run the new and existing tests there against H2 and a production-like MySQL instance.

Example from the root of a clean `libraryBk` checkout at the pinned commit (adjust path to the patch):

```sh
git apply --check /path/to/LibraryUI/integration/backend-patches/001-password-reset-enumeration.patch
git apply /path/to/LibraryUI/integration/backend-patches/001-password-reset-enumeration.patch
./mvnw -B verify
```

`002-readme-operations.patch` proposes a backend README update: it removes a duplicate setting and documents the current password-reset, scanner, CI and production-testing limitations. It does not claim that the security patch has been applied. Apply it separately in the backend repository after review.

`003-scanner-idempotency.patch` proposes an optional UUIDv4 `submissionId` on scanner submissions. Within a live pairing session the same ID and normalized ISBN return the original acknowledgement without enqueuing another scan; reusing an ID for a different ISBN returns 409. IDs are retained until the session ends, capped at 1,024 per session, and guarded under the session lock; a full ID ledger rejects new IDs rather than silently evicting old ones. The patch also rechecks session liveness under the same lock as submit/poll/close. Legacy clients without an ID retain the existing 1,200 ms duplicate behavior. This is **not persistent or cross-session exactly-once**: the relay, queue and ledger remain in-memory and disappear after restart, session expiry or closure, and multi-replica deployments need shared state. Device authentication and pairing checks remain required for retries.

The frontend has an opt-in `scannerIdempotency` build setting in both environment files, **false by default** while the deployed backend has not been patched. When enabled, per-scan IDs and barcodes are persisted together for registered phones, and old string-only queues are migrated; ephemeral-phone queues remain memory-only. Do not enable this merely because the frontend was deployed: older backends can ignore an unknown field and still duplicate a retried scan. Deploy the backend patch first, confirm its behavior with a real integration test, then enable the flag and rebuild the frontend. Test response loss, duplicate and conflicting IDs, queue persistence and storage failure, close/expiry races, restart/new-session behavior, disabled-flag compatibility and production-like multi-instance behavior before rollout. Do not execute mutating tests on production. A rollback to the old client/server loses the idempotency guarantee and may cause duplicates; drain/reconcile in-flight queues first.

Patch 003 targets backend commit `7b04b49e1fc816ce11c9a3595eabed2fc286861c` (the prior two patches also apply there). It has only been checked for clean patch application; it has not been compiled, tested, merged or deployed. No schema, authentication, distributed idempotency, transactional outbox or durable broker was added by this patch.
