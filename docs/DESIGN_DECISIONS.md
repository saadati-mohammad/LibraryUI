# Scoped design decisions

- API-derived table content is always displayed as text. Status badges use code-defined classes and text labels, not API-provided HTML. This preserves meaning without granting markup trust.
- The Jalali field reports invalid input and date bounds through Angular form validation; invalid nonempty text is distinct from an intentional clear. Error text is shown after blur.
- The member file picker is disabled while preview/import is in progress; the preview is tied to the actual selected File object. This does not replace a server-side preview token.
- Material Icons are bundled locally to avoid runtime CDN dependence; the `@fontsource/material-icons` package is OFL-1.1. This is not a completed icon-system redesign.

All broader design-system, browser audit and product-transformation decisions remain open. See `UI_CHECKLIST.md` and `engineering/current-status.md`.
