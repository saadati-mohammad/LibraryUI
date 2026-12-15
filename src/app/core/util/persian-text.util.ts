/** Normalize Arabic variants and digits without changing the displayed form value. */
export function normalizePersianSearch(value: string): string {
  return value.normalize('NFC').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
    .replace(/[۰-۹٠-٩]/g, digit => {
      const code = digit.charCodeAt(0);
      return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
    }).trim();
}
