import { TestBed } from '@angular/core/testing';
import { FormDraftService, stripNonSerializable } from './form-draft.service';

describe('FormDraftService (row 120)', () => {
  let service: FormDraftService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [FormDraftService] });
    service = TestBed.inject(FormDraftService);
  });

  it('round-trips a draft through localStorage', () => {
    service.save('book-add', { title: 'کتاب الف', active: true });
    expect(service.has('book-add')).toBe(true);
    expect(service.load<{ title: string }>('book-add')).toEqual({ title: 'کتاب الف', active: true });
    service.clear('book-add');
    expect(service.has('book-add')).toBe(false);
    expect(service.load('book-add')).toBeNull();
  });

  it('returns null for missing or corrupted drafts', () => {
    expect(service.load('missing')).toBeNull();
    localStorage.setItem('library.draft.broken', '{not-json');
    expect(service.load('broken')).toBeNull();
  });

  it('strips File/Blob members and converts Dates so drafts stay JSON-safe', () => {
    const clean = stripNonSerializable({
      title: 'x',
      cover: new File(['data'], 'cover.png', { type: 'image/png' }),
      when: new Date('2026-01-02T03:04:05.000Z'),
      nested: [{ blob: new Blob(['a']) }, 42],
    }) as { cover: unknown; when: unknown; nested: unknown[] };
    expect(clean.cover).toBeNull();
    expect(clean.when).toBe('2026-01-02T03:04:05.000Z');
    expect(clean.nested[0]).toEqual({ blob: null });
    expect(clean.nested[1]).toBe(42);
    expect(() => JSON.stringify(clean)).not.toThrow();
  });
});
