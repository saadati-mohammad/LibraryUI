import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { RouteMetaService } from './route-meta.service';

@Component({ standalone: true, template: '' })
class DummyBookComponent {}

describe('RouteMetaService (row 29)', () => {
  let router: Router;
  let meta: Meta;
  let title: Title;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'books/:id', component: DummyBookComponent, title: 'جزئیات کتاب — کتابخانه' },
          { path: 'catalog', component: DummyBookComponent, title: 'فهرست کتاب‌ها — کتابخانه' },
        ]),
      ],
    });
    TestBed.inject(RouteMetaService); // instantiate + subscribe to NavigationEnd
    router = TestBed.inject(Router);
    meta = TestBed.inject(Meta);
    title = TestBed.inject(Title);
  });
  afterEach(() => {
    document.querySelector('link[rel="canonical"]')?.remove();
    meta.removeTag('property="og:title"');
    meta.removeTag('property="og:url"');
  });

  it('sets og:title, og:url and canonical for the navigated route', async () => {
    await router.navigateByUrl('/books/7');
    await new Promise((resolve) => setTimeout(resolve, 0)); // flush the queued microtask sync
    expect(title.getTitle()).toContain('جزئیات کتاب');
    expect(meta.getTag('property="og:title"')?.content).toContain('جزئیات کتاب');
    expect(meta.getTag('property="og:url"')?.content).toContain('/books/7');
    const canonical = document.querySelector('link[rel="canonical"]');
    expect(canonical?.getAttribute('href')).toContain('/books/7');
  });

  it('keeps og:url and canonical in step with later navigations', async () => {
    await router.navigateByUrl('/books/7');
    await new Promise((resolve) => setTimeout(resolve, 0));
    await router.navigateByUrl('/catalog');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(meta.getTag('property="og:title"')?.content).toContain('فهرست کتاب‌ها');
    expect(meta.getTag('property="og:url"')?.content).toContain('/catalog');
    const canonical = document.querySelector('link[rel="canonical"]');
    expect(canonical?.getAttribute('href')).toContain('/catalog');
  });
});
