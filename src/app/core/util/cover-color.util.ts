/**
 * ردیف ۴۹ — کاور جایگزین: حروف اول عنوان و رنگ قطعی از روی همان عنوان، تا
 * هر کتاب بدون جلد همیشه یک نشانِ باثبات و متفاوت داشته باشد.
 */

/** برند-پالت کاورها: سبزها و خاکی‌های آرام خانوادهٔ طراحی کتابخانه. */
export const COVER_PALETTE = [
  '#155e4b',
  '#2f6f4f',
  '#34745f',
  '#5b6e5a',
  '#7d5a3c',
  '#42506b',
] as const;

/** حروف اول (حداکثر دو واژه، حداکثر دو حرف هر واژه) برای نشان کاور. */
export function coverInitials(title: string): string {
  const words = title.trim().split(/\s+/u).filter(Boolean);
  if (!words.length) return 'ک';
  return words
    .slice(0, 2)
    .map((word) => Array.from(word).slice(0, 2).join(''))
    .join(' ');
}

/** رنگ قطعی کاور از روی عنوان — همان ورودی همیشه همان رنگ را می‌دهد. */
export function coverColor(seed: string): string {
  const text = seed.trim() || 'کتابخانه';
  let hash = 0;
  for (const char of text) {
    hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  }
  return COVER_PALETTE[hash % COVER_PALETTE.length];
}
