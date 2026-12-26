import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FieldWrapperComponent } from './field-wrapper.component';

@Component({
  imports: [FieldWrapperComponent],
  template: `
    <app-field-wrapper label="نام" id="name" [required]="true" hint="نام کامل" error="نام را وارد کنید" [maxLength]="10" [length]="3" [showCounter]="true">
      <input id="name" />
    </app-field-wrapper>
  `,
})
class HostComponent {}

describe('FieldWrapperComponent (row 105)', () => {
  it('renders label, required mark, hint, error and counter with linked ids', () => {
    TestBed.configureTestingModule({ imports: [HostComponent] });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('label')?.getAttribute('for')).toBe('name');
    expect(host.querySelector('.required')?.getAttribute('aria-hidden')).toBe('true');
    expect(host.querySelector('#name-hint')?.textContent).toContain('نام کامل');
    expect(host.querySelector('#name-error')?.getAttribute('role')).toBe('alert');
    expect(host.querySelector('.counter')?.textContent).toContain('3 / 10');
  });
});
