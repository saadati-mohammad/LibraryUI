/** Normalize Arabic variants and digits without changing the displayed form value. */
export function normalizePersianSearch(value: string): string {
  return value.normalize('NFC').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
    .replace(/[۰-۹٠-٩]/g, digit => {
      const code = digit.charCodeAt(0);
      return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
    }).trim();
}

/** Convert Persian/Arabic-Indic digits to Latin digits (also used for phone/ISBN entry). */
export function toEnglishDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, digit => {
    const code = digit.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

/** Convert Latin digits to Persian digits for consistently RTL display. */
export function toPersianDigits(value: number | string): string {
  return String(value).replace(/\d/g, digit => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)]);
}

/**
 * Normalize user-entered Persian text (row 125): Arabic ي/ك/ة variants become
 * Persian ی/ک/ه and Persian/Arabic digits become Latin digits, so stored values
 * compare equal regardless of the keyboard layout the operator used.
 */
export function normalizeFaInput(value: string): string {
  return value.normalize('NFC').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ه');
}

/** Shared Persian collator (row 125) — created once instead of per comparison. */
const faCollator = new Intl.Collator('fa');
export function compareFa(a: string, b: string): number {
  return faCollator.compare(a, b);
}

/** Format a number with Persian grouping/digits (or Latin digits on request). */
export function formatFaNumber(value: number, options: { latinDigits?: boolean } = {}): string {
  return new Intl.NumberFormat(options.latinDigits ? 'fa-IR-u-nu-latn' : 'fa-IR').format(value);
}

/** Single money formatter (row 125): amounts are stored as integer rials unless coded otherwise. */
export function formatFaMoney(amount: number, currency = 'IRR'): string {
  const label = currency === 'IRR' ? 'ریال' : currency === 'IRT' ? 'تومان' : currency;
  return `${formatFaNumber(amount)} ${label}`;
}

/**
 * Normalize an Iranian phone entry (rows 84/105): Persian digits, spacing and
 * international prefixes (+98 / 0098) collapse to the domestic `09…` shape.
 */
export function normalizePhone(raw: string): string {
  let value = toEnglishDigits(raw).replace(/[\s\-()]/g, '');
  if (value.startsWith('+98')) value = `0${value.slice(3)}`;
  else if (value.startsWith('0098')) value = `0${value.slice(4)}`;
  if (value.startsWith('00') && value.length > 11) value = value.slice(1);
  return value;
}

export function isValidIranianMobile(value: string): boolean {
  return /^09\d{9}$/.test(normalizePhone(value));
}

/**
 * Iranian national-code checksum (row 138): 10 digits, not all identical, with the
 * standard weighted mod-11 check digit. Non-national document types must not use this.
 */
export function isValidNationalCode(value: string): boolean {
  const code = toEnglishDigits(value).replace(/\s/g, '');
  if (!/^\d{10}$/.test(code) || /^(\d)\1{9}$/.test(code)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(code[i]) * (10 - i);
  const remainder = sum % 11;
  const check = Number(code[9]);
  return remainder < 2 ? check === remainder : check === 11 - remainder;
}
