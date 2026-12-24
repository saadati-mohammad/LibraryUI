import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';

import { StoredImageComponent } from './stored-image.component';
import { ImageLoaderService } from '../../../core/service/image-loader.service';

@Component({
  standalone: true,
  imports: [StoredImageComponent],
  template: `<app-stored-image [imageId]="null" [hasImage]="false" [alt]="alt()" [initialsText]="initials()" />`,
})
class HostComponent {
  readonly alt = signal('کتاب نمونه');
  readonly initials = signal('');
}

describe('StoredImageComponent (row 49)', () => {
  let fixture: ComponentFixture<HostComponent>;
  let host: HostComponent;
  let loader: { getCover: ReturnType<typeof vi.fn>; getPicture: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    loader = { getCover: vi.fn().mockReturnValue(of(null)), getPicture: vi.fn().mockReturnValue(of(null)) };
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideNoopAnimations(),
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: ImageLoaderService, useValue: loader },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(HostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('keeps the plain icon placeholder when no title is provided', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.stored-image-placeholder')).toBeTruthy();
    expect(el.querySelector('.stored-image-initials')).toBeNull();
  });

  it('renders the cover initials on the palette colour when a title is given', () => {
    host.initials.set('کتاب نمونه');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const block = el.querySelector('.stored-image-initials') as HTMLElement;
    expect(block).toBeTruthy();
    expect(block.textContent?.trim()).toBe('کت نم');
    expect(block.getAttribute('role')).toBe('img');
    expect(block.getAttribute('aria-label')).toBe('کتاب نمونه');
    expect(block.style.backgroundColor).toBeTruthy();
  });
});
