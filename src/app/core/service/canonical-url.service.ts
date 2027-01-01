import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';

/**
 * Canonical URL helper for client-rendered public discovery pages.
 * Uses the actual document origin (including a custom deployment host) and
 * strips query/hash state so search filters do not create duplicate canonicals.
 */
@Injectable({ providedIn: 'root' })
export class CanonicalUrlService {
  private readonly document = inject(DOCUMENT);

  set(path: string): void {
    if (!path.startsWith('/') || path.startsWith('//')) return;
    let url: URL;
    try {
      url = new URL(path, this.document.baseURI);
    } catch {
      return;
    }
    url.search = '';
    url.hash = '';
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return;

    let link = this.document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.rel = 'canonical';
      this.document.head.appendChild(link);
    }
    link.href = url.href;
  }
}
