import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FaIconComponent, resolveFaIcon } from './icon.component';

@Component({
  imports: [FaIconComponent],
  template: `<app-fa-icon [name]="iconName"></app-fa-icon>`,
})
class HostComponent {
  iconName = 'menu_book';
}

describe('FaIconComponent (FontAwesome, offline SVG)', () => {
  let fixture: ComponentFixture<HostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] });
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('renders an inline SVG path for a known Material name', () => {
    const svg = fixture.nativeElement.querySelector('app-fa-icon svg') as SVGElement | null;
    expect(svg).not.toBeNull();
    const path = svg!.querySelector('path');
    expect(path).not.toBeNull();
    expect(path!.getAttribute('d')!.length).toBeGreaterThan(50);
    // No webfont ligature text is rendered.
    expect(fixture.nativeElement.querySelector('app-fa-icon').textContent.trim()).toBe('');
  });

  it('resolves header navigation names to FontAwesome icons', () => {
    expect(resolveFaIcon('dashboard').iconName).toBe('gauge');
    expect(resolveFaIcon('assignment_return').iconName).toBe('reply');
    expect(resolveFaIcon('inventory_2').iconName).toBe('boxes-stacked');
    expect(resolveFaIcon('payments').iconName).toBe('money-bill-wave');
  });

  it('marks semantic direction arrows for RTL mirroring but not chevrons', () => {
    const render = (name: string): SVGElement => {
      const f = TestBed.createComponent(HostComponent);
      f.componentInstance.iconName = name;
      f.detectChanges();
      const svg = f.nativeElement.querySelector('app-fa-icon svg') as SVGElement;
      f.destroy();
      return svg;
    };
    expect(render('login').classList.contains('directional')).toBe(true);
    expect(render('assignment_return').classList.contains('directional')).toBe(true);
    expect(render('chevron_left').classList.contains('directional')).toBe(false);
  });

  it('resolves the ex-heroicon toolbar glyphs (edit/filter) to FontAwesome', () => {
    expect(resolveFaIcon('edit').iconName).toBe('pen-to-square');
    expect(resolveFaIcon('filter').iconName).toBe('filter');
  });

  it('falls back to an info glyph for unknown names', () => {
    fixture.componentInstance.iconName = 'totally_unknown_icon';
    fixture.detectChanges();
    expect(resolveFaIcon('totally_unknown_icon').iconName).toBe('info');
    const svg = fixture.nativeElement.querySelector('app-fa-icon svg') as SVGElement | null;
    expect(svg).not.toBeNull();
  });
});
