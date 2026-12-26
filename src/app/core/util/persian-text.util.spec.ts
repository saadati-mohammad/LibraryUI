import {
  compareFa, formatFaMoney, formatFaNumber, isValidIranianMobile, isValidNationalCode,
  normalizeFaInput, normalizePhone, toEnglishDigits, toPersianDigits,
} from './persian-text.util';

describe('persian text utilities (rows 35/84/125)', () => {
  it('converts between Persian and Latin digits', () => {
    expect(toEnglishDigits('۰۹۱۲٣٤')).toBe('091234');
    expect(toPersianDigits(1405)).toBe('۱۴۰۵');
    expect(toPersianDigits('a12')).toBe('a۱۲');
  });

  it('normalizes Arabic letters typed on Arabic keyboard layouts', () => {
    expect(normalizeFaInput('كتاب يوسف ة')).toBe('کتاب یوسف ه');
  });

  it('sorts with the Persian collator', () => {
    expect(['سیب', 'احمد', 'بابک'].sort(compareFa)).toEqual(['احمد', 'بابک', 'سیب']);
  });

  it('formats numbers and money in one place', () => {
    expect(formatFaNumber(12345)).toBe('۱۲٬۳۴۵');
    expect(formatFaNumber(12345, { latinDigits: true })).toBe('12,345');
    expect(formatFaMoney(5000)).toBe('۵٬۰۰۰ ریال');
    expect(formatFaMoney(5000, 'IRT')).toBe('۵٬۰۰۰ تومان');
  });

  it('normalizes Iranian phone numbers to the domestic shape', () => {
    expect(normalizePhone('+98 912 345 6789')).toBe('09123456789');
    expect(normalizePhone('0098-912-345-6789')).toBe('09123456789');
    expect(normalizePhone('+98 0912 345 6789')).toBe('09123456789');
    expect(normalizePhone('۰۹۱۲ ۳۴۵ ۶۷۸۹')).toBe('09123456789');
    expect(isValidIranianMobile('09123456789')).toBe(true);
    expect(isValidIranianMobile('8123456789')).toBe(false);
  });

  it('validates national codes with the mod-11 checksum', () => {
    // 0499370899 is the textbook valid example; each wrong check digit must fail.
    expect(isValidNationalCode('0499370899')).toBe(true);
    expect(isValidNationalCode('0499370898')).toBe(false);
    expect(isValidNationalCode('1111111111')).toBe(false);
    expect(isValidNationalCode('۴۹۹۳۷۰۸۹۹')).toBe(false);
    expect(isValidNationalCode('۰۴۹۹۳۷۰۸۹۹')).toBe(true);
  });
});
