import { focusFirstInvalid } from './form-focus.util';

describe('focusFirstInvalid (row 120)', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('focuses the first aria-invalid control', () => {
    document.body.innerHTML = `
      <input id="ok" value="x">
      <input id="bad" aria-invalid="true">
      <input id="also-bad" aria-invalid="true">`;
    const focused = focusFirstInvalid(document.body);
    expect(focused?.id).toBe('bad');
    expect(document.activeElement?.id).toBe('bad');
  });

  it('falls back to ng-invalid form controls', () => {
    document.body.innerHTML = `
      <input id="plain" class="ng-valid">
      <select id="sel" class="ng-invalid" formControlName="city"><option>الف</option></select>`;
    const focused = focusFirstInvalid(document.body);
    expect(focused?.id).toBe('sel');
    expect(document.activeElement?.id).toBe('sel');
  });

  it('skips disabled candidates and returns null when nothing is invalid', () => {
    document.body.innerHTML = `<input id="off" aria-invalid="true" disabled>`;
    expect(focusFirstInvalid(document.body)).toBeNull();
    document.body.innerHTML = `<input id="fine">`;
    expect(focusFirstInvalid(document.body)).toBeNull();
  });
});
