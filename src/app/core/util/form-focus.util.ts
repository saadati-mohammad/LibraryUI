/**
 * Row 120: after a failed submit, move focus to the first invalid control so
 * keyboard and screen-reader users land on the problem instead of hunting
 * for it. Preference order:
 * 1. controls explicitly marked `aria-invalid="true"` (custom controls such
 *    as `app-date-input` set this on their inner input),
 * 2. any Angular `ng-invalid` form control (input/select/textarea or a
 *    custom control host carrying the class).
 * Returns the focused element, or `null` when nothing invalid is found.
 */
export function focusFirstInvalid(root: ParentNode): HTMLElement | null {
  const candidates = [
    ...root.querySelectorAll<HTMLElement>('[aria-invalid="true"]'),
    ...root.querySelectorAll<HTMLElement>('input.ng-invalid, select.ng-invalid, textarea.ng-invalid, .ng-invalid[formControlName]'),
  ];
  const seen = new Set<HTMLElement>();
  for (const candidate of candidates) {
    if (seen.has(candidate)) continue;
    seen.add(candidate);
    if (candidate.hasAttribute('disabled')) continue;
    try {
      candidate.focus({ preventScroll: true });
    } catch {
      candidate.focus();
    }
    try {
      candidate.scrollIntoView({ block: 'center', behavior: 'smooth' });
    } catch { /* jsdom and some headless contexts lack scrollIntoView */ }
    return candidate;
  }
  return null;
}
