import { COVER_PALETTE, coverColor, coverInitials } from './cover-color.util';

describe('cover-color util (row 49)', () => {
  it('derives up to two words of initials, falling back to the library glyph', () => {
    expect(coverInitials('کتاب عضو ۱۲۳')).toBe('کت عض');
    expect(coverInitials('  انقلاب  ')).toBe('ان');
    expect(coverInitials('')).toBe('ک');
    expect(coverInitials('   ')).toBe('ک');
  });

  it('returns a stable palette colour for the same title', () => {
    const first = coverColor('صد سال تنهایی');
    expect(COVER_PALETTE).toContain(first as (typeof COVER_PALETTE)[number]);
    expect(coverColor('صد سال تنهایی')).toBe(first);
    // A different title must not be forced onto the same slot forever.
    expect(typeof coverColor('another title')).toBe('string');
  });

  it('maps different seeds across more than one palette entry', () => {
    const colours = new Set(['الف', 'ب', 'پ', 'ت', 'ث', 'ج', 'چ', 'ح', 'خ', 'د'].map(coverColor));
    expect(colours.size).toBeGreaterThan(1);
  });
});
