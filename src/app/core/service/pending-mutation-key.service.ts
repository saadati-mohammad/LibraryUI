import { Injectable } from '@angular/core';
import { Observable, tap } from 'rxjs';

/**
 * Persists one unresolved mutation key per action scope in the current tab.
 * A request with an ambiguous outcome must be retried with the same payload/key;
 * a different payload is blocked until the operator reconciles the previous action.
 */
@Injectable({ providedIn: 'root' })
export class PendingMutationKeyService {
  withKey<T>(scope: string, payload: unknown, send: (key: string) => Observable<T>): Observable<T> {
    const key = this.keyFor(scope, payload);
    return send(key).pipe(tap({ next: () => this.complete(scope, payload) }));
  }

  keyFor(scope: string, payload: unknown): string {
    return this.getOrCreate(scope, payload).key;
  }

  complete(scope: string, payload: unknown): void {
    this.clear(`library:idempotency:${scope}`, JSON.stringify(payload));
  }

  readPending<T = unknown>(scope: string): { key: string; payload: T } | null {
    if (typeof window === 'undefined' || typeof window.sessionStorage === 'undefined') return null;
    try {
      const current = window.sessionStorage.getItem(`library:idempotency:${scope}`);
      if (!current) return null;
      const parsed = JSON.parse(current) as { key?: unknown; payload?: T; fingerprint?: unknown };
      if (typeof parsed.key !== 'string' || typeof parsed.fingerprint !== 'string'
          || parsed.payload === undefined || JSON.stringify(parsed.payload) !== parsed.fingerprint) return null;
      return { key: this.validateKey(parsed.key), payload: parsed.payload };
    } catch { return null; }
  }

  clearPending(scope: string): void {
    try { window.sessionStorage.removeItem(`library:idempotency:${scope}`); } catch { /* fail closed */ }
  }

  private getOrCreate(scope: string, payload: unknown): { key: string; storageKey: string; fingerprint: string } {
    if (typeof window === 'undefined' || typeof window.sessionStorage === 'undefined') {
      throw new Error('This browser cannot persist an idempotency key; the operation was not sent.');
    }
    const storageKey = `library:idempotency:${scope}`;
    const fingerprint = JSON.stringify(payload);
    try {
      const current = window.sessionStorage.getItem(storageKey);
      if (current) {
        const parsed = JSON.parse(current) as { key?: unknown; fingerprint?: unknown };
        if (typeof parsed.key !== 'string' || typeof parsed.fingerprint !== 'string') {
          throw new Error('The previous request record is invalid. Reconcile it before continuing.');
        }
        if (parsed.fingerprint !== fingerprint) {
          throw new Error('A previous request has an unknown outcome. Reconcile it before sending a different request.');
        }
        return { key: this.validateKey(parsed.key), storageKey, fingerprint };
      }
      const key = this.validateKey(
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : '',
      );
      window.sessionStorage.setItem(storageKey, JSON.stringify({ key, fingerprint, payload }));
      return { key, storageKey, fingerprint };
    } catch (error) {
      if (error instanceof Error && error.message.includes('previous request')) throw error;
      throw new Error('The browser could not persist a safe retry key; the operation was not sent.');
    }
  }

  private clear(storageKey: string, fingerprint: string): void {
    try {
      const current = window.sessionStorage.getItem(storageKey);
      if (!current) return;
      const parsed = JSON.parse(current) as { fingerprint?: unknown };
      if (parsed.fingerprint === fingerprint) window.sessionStorage.removeItem(storageKey);
    } catch {
      // Retaining the key is safer than accidentally sending a duplicate mutation.
    }
  }

  private validateKey(value: string): string {
    const key = value.trim();
    if (!key || key.length > 120) throw new Error('A secure idempotency key is required.');
    return key;
  }
}
