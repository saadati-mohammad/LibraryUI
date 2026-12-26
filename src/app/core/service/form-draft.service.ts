import { Injectable } from '@angular/core';

/**
 * Row 120: local drafts for long forms.
 * Values are JSON-serialized into `localStorage` under `library.draft.<key>`.
 * Non-serializable members (File/Blob) are stripped so a draft never breaks
 * form patching; drafts are restored when the create form reopens and cleared
 * after a successful submit. Storage failures (blocked/private mode) are
 * swallowed — a missing draft is never an error.
 */
@Injectable({ providedIn: 'root' })
export class FormDraftService {
  save(key: string, value: unknown): void {
    try {
      localStorage.setItem(this.storageKey(key), JSON.stringify(stripNonSerializable(value)));
    } catch { /* storage unavailable: the draft simply does not persist */ }
  }

  load<T>(key: string): T | null {
    try {
      const raw = localStorage.getItem(this.storageKey(key));
      if (!raw) return null;
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  has(key: string): boolean {
    try {
      return localStorage.getItem(this.storageKey(key)) !== null;
    } catch {
      return false;
    }
  }

  clear(key: string): void {
    try {
      localStorage.removeItem(this.storageKey(key));
    } catch { /* ignore */ }
  }

  private storageKey(key: string): string {
    return `library.draft.${key}`;
  }
}

/**
 * Recursively replaces File/Blob values with `null` and Dates with their ISO
 * string so the result is always JSON-safe. Plain objects/arrays/primitives
 * pass through (a shallow copy for containers).
 */
export function stripNonSerializable(value: unknown): unknown {
  if (value === null || value === undefined) return value ?? null;
  if (typeof File !== 'undefined' && value instanceof File) return null;
  if (typeof Blob !== 'undefined' && value instanceof Blob) return null;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(item => stripNonSerializable(item));
  if (typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      result[k] = stripNonSerializable(v);
    }
    return result;
  }
  return value;
}
