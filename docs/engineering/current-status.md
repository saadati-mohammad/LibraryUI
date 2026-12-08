# Current verification and release gates

This is a scoped engineering update against frontend base `ba0ff0d621287f515e1eff269077244ad0fad00c` and backend `985c52e69ec6c90827fe230e6defa5ced5d22c91`, not a production certification. Historical assessments in this directory describe earlier snapshots and should not be treated as the current inventory.

## Verified in this change

- Frontend lint, typecheck, 205 unit tests, and production build passed; `npm audit --omit=peer --audit-level=high` reported zero vulnerabilities after the lockfile update. The build still reports CommonJS optimization warnings for `qrcode` and `dijkstrajs`.
- Table cell strings are text, not trusted HTML; badge classes are specified separately. Blob image URLs are not converted into base64 data URLs. Regression tests exercise hostile text and a cached blob URL (not actual image decoding).
- Member import confirmation is tied to the exact previewed `File`, stale preview callbacks are ignored, and the picker is disabled in flight. A reversed-file regression test covers the race.
- Public detail, public catalog, and staff book-list loads cancel superseded subscriptions; a detail navigation test sends responses in reverse order. Loan/reservation autocompletes recover after errors; the loan case has a regression test.
- Registered-phone scanner queue is persisted before submission and drained serially, removing the head only on acknowledgment. Tests cover persistence before response and repeated retries. This is **at-least-once**, not exactly-once: a server commit followed by a lost response can still duplicate a retry; server-side idempotency is needed. Temporary/unregistered scans and storage failures cannot promise persistence.
- Date input validates typed malformed/out-of-bounds values, and calendar validators compare today at day granularity. Session expiry invalidates authentication state on a timer; unrelated, anonymous and stale-session 401s cannot terminate a different session. Scanner submission explicitly opts out of staff-session authentication.
- Input device configuration follows the selected type. Material Icons are self-hosted. Integration CI pins the backend commit above; the editor test launch now targets the Angular Vitest runner.

## Not verified and release blockers

- This environment has no Java runtime. Backend build, tests, migrations and production MySQL were not run. No backend changes, Render deployment or production data operations were performed.
- Chromium could not be downloaded from the Playwright CDN. A browser binary obtained from npm could not start because system NSS libraries were absent. No human-style browser review, screenshots, Playwright suite, axe audit or visual regression was completed. Unit tests and build are not substitutes.
- The public-discovery browser test still strips `sort=relevance` before forwarding. Real API-contract smoke tests and the rest of the requested integration matrix remain outstanding. Pinning a SHA does not prove compatibility.
- Preview/import is still a two-request protocol: backend data can change between preview and commit, and response loss after commit leaves uncertainty. Durable preview tokens / idempotency and reconciliation require backend work. Apply the same identity/race review to other imports.
- Product spec phases remain substantially incomplete: item-level circulation and migration, hold queues, fine ledger, tenant isolation/licensing, settings and permissions, i18n, notification infrastructure, full design system and WCAG 2.2 verification are not delivered by this change. Do not assert these exist or mark the requested audit complete.
- Verify registration identity proof/anti-abuse and actual production configuration before opening public registration. Rehearse migrations, backups/restores and rollback on the real database. Check authentication, authorization, WebSocket, session storage and deployment secrets with a dedicated security review.
- Vercel rewrites point to Render but neither service was inspected or deployed in this work. A deployment must be checked independently, including target routing and end-to-end API behavior.
