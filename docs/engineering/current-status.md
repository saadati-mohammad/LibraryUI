# Verification and release gates

> **Current audit baseline:** Frontend merge `ad28d114f93142b32a92c5904bfbfb97f2c6fbbd`, backend source `30c516e10bf6d2bcfdfc3360330bf11a1a5bb8e7`; frontend CI pins backend `acf4ca5574178cbe87d3adfaacad7fb2b662b199`. Deployed Render version is unverified. [Cross-repository contract audit](cross-repo-contract-audit.md) records scope and limitations; [the checklist](../CHECKLIST.md) is the authoritative open-work list.

> **Historical (superseded):** the release blocker from [merge CI run 49480475349](https://github.com/saadati-mohammad/LibraryUI/actions/runs/49480475349) (PR #8 era, unit + focused regressions failed, unit log EOF) is **not** the current state; it is kept only as history. Current status is the block below.

## Current status (2026-12-24)

- **CI is green on the current line:** lint, typecheck, checklist verification, logical-CSS, UI-text and static-asset checks, unit tests, production build and the full desktop+mobile browser suite all passed in [run 51607969616](https://github.com/saadati-mohammad/LibraryUI/actions/runs/51607969616) for `01986ba` (merged as PR #31/#32 into `0ea129e`).
- **Bundle:** `initial ≈ 466 kB` (budget 600 kB). CommonJS dependencies `qrcode`, `dijkstrajs` and `sockjs-client` are explicitly allowlisted in `angular.json`; the current build emits **zero** CommonJS warnings (row 165).
- **Karma advisory:** Karma survives only as an optional transitive peer inside the lockfile; it is not a direct dependency and `npm audit --omit=peer --audit-level=high` (run in CI) ignores it by design. Tracked here as the follow-up for row 165.
- **Checklist:** `docs/CHECKLIST.md` is the single source of truth; its summary line is machine-verified in CI (`verify-checklist-counts.mjs`).
- **Backend pin:** CI still pins backend `acf4ca5…`, not the audited `30c516e`; deployed Render version remains unverified (rows 3–5 stay open).

## Historical notes (not current status)

This is a scoped engineering update against frontend base `ba0ff0d621287f515e1eff269077244ad0fad00c` and backend `985c52e69ec6c90827fe230e6defa5ced5d22c91`, not a production certification. Historical assessments in this directory describe earlier snapshots and should not be treated as the current inventory.

## Verified in the original audit change (historical)

- Frontend lint, typecheck, 207 unit tests, and production build passed; `npm audit --omit=peer --audit-level=high` reported zero vulnerabilities after the lockfile update. At that time the build reported CommonJS optimization warnings for `qrcode` and `dijkstrajs` (since allowlisted — see Current status).
- Table cell strings are text, not trusted HTML; badge classes are specified separately. Blob image URLs are not converted into base64 data URLs. Regression tests exercise hostile text and a cached blob URL (not actual image decoding).
- Member import confirmation is tied to the exact previewed `File`, stale preview callbacks are ignored, and the picker is disabled in flight. A reversed-file regression test covers the race.
- Public detail, public catalog, and staff book-list loads cancel superseded subscriptions; a detail navigation test sends responses in reverse order. Loan/reservation autocompletes recover after errors; the loan case has a regression test.
- Registered-phone scanner queue is persisted before submission and drained serially, removing the head only on acknowledgment. Tests cover persistence before response and repeated retries. This is **at-least-once**, not exactly-once: a server commit followed by a lost response can still duplicate a retry; server-side idempotency is needed. Temporary/unregistered scans and storage failures cannot promise persistence.
- Date input validates typed malformed/out-of-bounds values, and calendar validators compare today at day granularity. Session expiry invalidates authentication state on a timer; unrelated, anonymous and stale-session 401s cannot terminate a different session. Scanner submission explicitly opts out of staff-session authentication.
- Input device configuration follows the selected type. Material Icons are self-hosted. Integration CI pins the backend commit above; the editor test launch now targets the Angular Vitest runner.

## Not verified and release blockers

- This environment has no Java runtime. The proposed backend patch passed `mvn verify` on H2 in GitHub Actions, not locally. Production MySQL, migrations and real SMTP were not tested. No changes have been committed to the backend repository, and Render and production data were not modified.
- Chromium could not be started locally because the required downloads or system NSS libraries were unavailable. GitHub Actions ran Playwright and axe; the full suite failed on contrast (see below). No complete human-style browser review, screenshots or visual regression was completed. Unit tests and build are not substitutes.
- The public-discovery test no longer strips `sort=relevance`. A real-backend contract suite was added for catalog relevance, staff authorization, device provisioning and phone scanner error paths; its focused CI run passed on the pinned H2 backend. The remainder of the integration matrix is still outstanding. Pinning a SHA alone does not prove compatibility.
- Preview/import is still a two-request protocol: backend data can change between preview and commit, and response loss after commit leaves uncertainty. Durable preview tokens / idempotency and reconciliation require backend work. Apply the same identity/race review to other imports.
- Product spec phases remain substantially incomplete: item-level circulation and migration, hold queues, fine ledger, tenant isolation/licensing, settings and permissions, i18n, notification infrastructure, full design system and WCAG 2.2 verification are not delivered by this change. Do not assert these exist or mark the requested audit complete.
- Verify registration identity proof/anti-abuse and actual production configuration before opening public registration. Rehearse migrations, backups/restores and rollback on the real database. Check authentication, authorization, WebSocket, session storage and deployment secrets with a dedicated security review.
- Vercel project metadata and deployment state were inspected, but Render configuration and end-to-end API behavior remain unverified. No production deployment was performed.

## Follow-up cross-repository review (2026-12-08)

- GitHub Actions run [48085747064](https://github.com/saadati-mohammad/LibraryUI/actions/runs/48085747064) applied the proposed backend password-recovery patch to the pinned server commit and **passed `mvn verify` on H2**. This is not a commit or deployment to `libraryBk`; the patch remains at `integration/backend-patches/001-password-reset-enumeration.patch` for backend review. MySQL and production mail delivery were not tested.
- The preceding frontend run [48084705417](https://github.com/saadati-mohammad/LibraryUI/actions/runs/48084705417) passed frontend build/test but its full-stack browser job failed. The failed job's detailed logs and artifacts redirected to hosts inaccessible from this environment, so the individual failure is not established. A later CI run adds check annotations for failed browser tests; consult its latest result.
- Real-backend tests require `ALLOW_MUTATING_API_CONTRACT_TESTS=1` and a disposable database. Do not enable them against production.
- Vercel project metadata reported production on frontend commit `ba0ff0d621287f515e1eff269077244ad0fad00c`, while the branch preview for `0cf8829` was READY. This verifies build/deployment state only, not actual API availability or user journeys. Render configuration and deployment remain unverified.
- `feature/product-transformation` documents from both repositories are preserved as historical snapshots under `docs/transformation/`; the frontend mobile-grid test was adapted. Importing snapshots is not a merge or proof of their historical claims.

- Run [48086505942](https://github.com/saadati-mohammad/LibraryUI/actions/runs/48086505942) passed the focused cross-repository Playwright step on desktop and mobile (26 tests in five files, listed with `playwright --list`), including the real-backend API contract, public discovery, independent mobile table fixture, import file change, and registered-phone reload/retry. Its full browser suite result must be checked separately; the focused pass is not an all-route audit.
- `vercel.json` directs `/api` from every deployment, including previews, to the same fixed Render host. Treat preview mutations as potentially affecting real data until a separate staging backend and environment-aware routing are configured and verified; do not run destructive smoke tests against the preview or production server.
- The public detail page now distinguishes a missing title from a server/network failure, offers a retry and has a unit test for recovery. It is not yet covered by a complete visual/dark-mode audit.

- Run [48086505942](https://github.com/saadati-mohammad/LibraryUI/actions/runs/48086505942) subsequently **failed** the full browser suite: the check annotations identify the accessibility tests for book, people, reservations, dashboard and loan modal in both desktop and mobile. The rule IDs and root cause were not available from those annotations. An additional diagnostic change reports axe rule IDs without dumping test data; these failures remain open and block release.

- Run [48088369445](https://github.com/saadati-mohammad/LibraryUI/actions/runs/48088369445) identifies **color-contrast** as the axe rule failing in all five staff-page/modal tests on both desktop and mobile. Element-level root cause and an actual correction remain open. Run [48089665701](https://github.com/saadati-mohammad/LibraryUI/actions/runs/48089665701) adds class-only diagnostics; as of 15:26 UTC it remains stuck installing Chromium, so its results are not yet available.

## Follow-up implementation (2026-12-08)

- The frontend product-transformation branch was merged into the active Arena branch, including its original history. Its historical documents are marked as unverified. The frontend system-overhaul branch is already an ancestor of the active branch. Neither branch has been deleted or merged into the default branch in this work.
- Run [48096218354](https://github.com/saadati-mohammad/LibraryUI/actions/runs/48096218354) reported the same contrast failure on a Material icon, `#44474e` on the dark toolbar `#0a192f` (1.89:1). Header icon buttons now explicitly use the light toolbar color. This is a targeted correction, not a claim that the full axe suite now passes; rerun the desktop/mobile checks.
- Loan and reservation autocomplete errors are distinguished from empty results, with a same-term retry. Regression tests were updated/added but were not run in this follow-up. Full browser verification and backend changes remain outstanding.

## Backend-focused follow-up (2026-12-09)

Both deleted backend feature heads are confirmed ancestors of backend `master`; see `docs/engineering/backend-review-2026-12-09.md`. An optional scanner idempotency server patch and matching disabled-by-default frontend adapter were prepared on the frontend branch only. They are not deployed or tested; enabling the client before server support can cause duplicate relay submissions. The existing password-reset and backend README proposals remain unapplied. This does not constitute a full backend audit or the requested product transformation.

## Integration baseline update

Frontend integration CI now pins backend master merge commit `a4809d2e3e2bf842f12841f0d1f66eaece98b2cb` instead of the pre-hardening commit. The old isolated patch-verification job was removed because the patch is historical; backend master is verified by backend CI. This changes the test target, not the deployed Render version. Scanner idempotency remains disabled until a compatible deployment and isolated end-to-end validation are confirmed.

## Latest browser CI follow-up

[PR run 48248195835](https://github.com/saadati-mohammad/LibraryUI/actions/runs/48248195835) passed frontend build/test and focused full-stack regressions on backend `a4809d2`, but failed the full browser suite on desktop and mobile: the dark-theme loan return icon used green `#008236` on `#1b2437` (3.13:1). A dark-theme green token mapping was added for staff screens; the complete browser suite must be rerun before its result can be claimed.

## Backend master advanced and latest browser checks

[Backend PR #4](https://github.com/saadati-mohammad/libraryBk/pull/4) merged additive foundations for item records, renewal, fines and other administrative APIs at `2e5b70245d151fca45a7afc79bdb5b9036b2f8c5`; its [backend CI](https://github.com/saadati-mohammad/libraryBk/actions/runs/48249928032) succeeded. These additions are not the full transformation; see the backend status note for remaining work. Frontend integration CI now pins this newer commit. On the previous backend pin `a4809d2`, frontend [run 48249760947](https://github.com/saadati-mohammad/LibraryUI/actions/runs/48249760947) passed the focused and full desktop/mobile browser suites after the dark-theme contrast fix. Integration against `2e5b702` must be judged from the new CI run, not inferred from that earlier result.

## Member loan pagination and latest backend integration baseline

The member account now requests loan history by page, shows the server total, avoids concurrent page requests and offers a retry for the failed page instead of presenting an error as an empty history. This does not add member self-renewal or implement full circulation policy. The frontend integration workflow pins backend `f993cd1975831ae748f3464d4266274ef0b3188b`; its result must be checked on the actual CI run. Earlier notes about backend scope refer to earlier snapshots.
