# UI review checklist — scoped progress, not acceptance

The requested cross-product design audit and all-route/theme/viewport/state matrix remain open. `[x]` means implemented and unit-tested only; it does not imply browser, visual, or WCAG acceptance.

- [x] Shared table: display untrusted cell strings as text; test hostile markup.
- [x] Shared table: preserve cached blob URLs; unit-test returned URL.
- [x] Member import: bind confirmation to previewed file; test stale response and file change.
- [x] Jalali date input: report malformed and out-of-range typed dates; test control validity.
- [x] Input devices: invalidate configuration schema on type change; unit test multiple types.
- [x] Public book detail: distinguish a network failure from a missing book and offer retry; unit-test recovery.
- [ ] Inspect every route in a browser, all loading/empty/error/populated states, light/dark, RTL/LTR and target viewports; capture and review evidence.
- [ ] Build design tokens, consistent reusable components and staff/public shells required by the attached UI prompt.
- [ ] Verify every SPEC §1 finding, including registration, camera crop/viewfinder, accessible workflows, dark-mode contrast, structured pickers and responsive layout.
- [ ] Implement complete automated axe, keyboard, contrast, overflow and visual regression coverage without weakening existing checks.
- [ ] Validate full-stack journeys and document production configuration and accessibility results.
