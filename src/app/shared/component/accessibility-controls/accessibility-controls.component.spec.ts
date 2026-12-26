import { TestBed } from '@angular/core/testing';
import { AccessibilityControlsComponent } from './accessibility-controls.component';

describe('AccessibilityControlsComponent (row 38)', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-dyslexia');
    document.documentElement.removeAttribute('data-text-size');
    TestBed.configureTestingModule({ imports: [AccessibilityControlsComponent] });
  });

  it('toggles the dyslexia reading mode on the root element and persists it', () => {
    const fixture = TestBed.createComponent(AccessibilityControlsComponent);
    const component = fixture.componentInstance;
    component.setDyslexia(true);
    expect(document.documentElement.hasAttribute('data-dyslexia')).toBe(true);
    expect(localStorage.getItem('library.dyslexia')).toBe('true');

    component.setDyslexia(false);
    expect(document.documentElement.hasAttribute('data-dyslexia')).toBe(false);
    expect(localStorage.getItem('library.dyslexia')).toBe('false');
  });

  it('restores the dyslexia choice from localStorage on construction', () => {
    localStorage.setItem('library.dyslexia', 'true');
    const fixture = TestBed.createComponent(AccessibilityControlsComponent);
    expect(fixture.componentInstance.dyslexia()).toBe(true);
    expect(document.documentElement.hasAttribute('data-dyslexia')).toBe(true);
  });

  it('applies text-size levels to the root element', () => {
    const fixture = TestBed.createComponent(AccessibilityControlsComponent);
    fixture.componentInstance.setSize('large');
    expect(document.documentElement.getAttribute('data-text-size')).toBe('large');
    expect(localStorage.getItem('library.text-size')).toBe('large');
  });
});
