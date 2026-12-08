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
