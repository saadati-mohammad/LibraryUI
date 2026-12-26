/**
 * Barcode value normalization/evaluation shared by the camera scanner (row 158).
 * Pure functions so the rules are unit-testable without a camera or ZXing.
 */

export type ScanRejection = 'empty' | 'isbn-checksum' | 'ean13-checksum';

export interface EvaluatedScan {
  accepted: boolean;
  /** Normalized value to submit (EAN-5 addon stripped, UPC-A kept as scanned). */
  value: string;
  rejection?: ScanRejection;
}

/** Standard EAN-13 check-digit validation for a 13-digit string. */
export function isValidEan13(value: string): boolean {
  if (!/^\d{13}$/.test(value)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(value[i]) * (i % 2 === 0 ? 1 : 3);
  const check = (10 - (sum % 10)) % 10;
  return check === Number(value[12]);
}

/** True for bookland EAN-13 values (978/979 prefix) with a valid check digit. */
export function isValidIsbn13(value: string): boolean {
  return /^(978|979)\d{10}$/.test(value) && isValidEan13(value);
}

/**
 * Evaluate one decoded scan:
 * - EAN-13 scanners often append the EAN-5 price addon (18 digits total); the
 *   addon is display noise for library barcodes and is stripped (13 digits kept).
 * - A 978/979 EAN-13 that fails its checksum is a misread ISBN and is rejected,
 *   as is any other 13-digit EAN-13 with a bad check digit.
 * - Other symbologies (EAN-8, Code128, Code39, ITF, QR, DataMatrix) pass through
 *   trimmed, matching the formats the camera service asks decoders for.
 */
export function evaluateScan(raw: string, format?: string | null): EvaluatedScan {
  let trimmed = raw.trim();
  if (!trimmed) return { accepted: false, value: '', rejection: 'empty' };

  const isEan13 = !format || format.toUpperCase().includes('EAN_13') || format.toUpperCase().includes('ISBN');
  if (isEan13 && /^\d{17,18}$/.test(trimmed)) {
    trimmed = trimmed.slice(0, 13);
  }
  if (isEan13 && /^\d{13}$/.test(trimmed)) {
    if (/^(978|979)/.test(trimmed)) {
      return isValidIsbn13(trimmed)
        ? { accepted: true, value: trimmed }
        : { accepted: false, value: trimmed, rejection: 'isbn-checksum' };
    }
    return isValidEan13(trimmed)
      ? { accepted: true, value: trimmed }
      : { accepted: false, value: trimmed, rejection: 'ean13-checksum' };
  }
  return { accepted: true, value: trimmed };
}
