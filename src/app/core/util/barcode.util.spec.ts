import { evaluateScan, isValidEan13, isValidIsbn13 } from './barcode.util';

describe('barcode evaluation (row 158)', () => {
  it('accepts a valid ISBN-13 and rejects a bad check digit', () => {
    expect(isValidIsbn13('9780306406157')).toBe(true);
    expect(isValidIsbn13('9780306406158')).toBe(false);
    expect(evaluateScan('9780306406157', 'EAN_13')).toEqual({ accepted: true, value: '9780306406157' });
    expect(evaluateScan('9780306406158', 'EAN_13')).toMatchObject({ accepted: false, rejection: 'isbn-checksum' });
  });

  it('strips the EAN-5 addon from an 18-digit read', () => {
    expect(evaluateScan('978030640615751234', 'EAN_13')).toEqual({ accepted: true, value: '9780306406157' });
  });

  it('validates non-bookland EAN-13 check digits', () => {
    expect(isValidEan13('5901234123457')).toBe(true);
    expect(evaluateScan('5901234123458', 'EAN_13')).toMatchObject({ accepted: false, rejection: 'ean13-checksum' });
  });

  it('passes other symbologies through trimmed and rejects empties', () => {
    expect(evaluateScan('  LIB-0042 ', 'CODE_128')).toEqual({ accepted: true, value: 'LIB-0042' });
    expect(evaluateScan('9791090636071', null).accepted).toBe(true);
    expect(evaluateScan('   ', 'QR_CODE')).toMatchObject({ accepted: false, rejection: 'empty' });
  });
});
