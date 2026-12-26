/**
 * Deployment defaults for the library's public identity (rows 28, 81).
 * These are the values the footer and static pages render; a real deployment
 * replaces them here in one place (later: the settings center, row 14).
 */
export const LIBRARY_INFO = {
  name: 'کتابخانهٔ عمومی',
  address: 'تهران، خیابان انقلاب، پلاک ۱۲',
  phoneDisplay: '۰۲۱-۰۰۰۰۰۰۰۰',
  phoneHref: '+982100000000',
  email: 'info@library.example',
  hours: [
    { days: 'شنبه تا چهارشنبه', value: '۸:۰۰ تا ۲۰:۰۰' },
    { days: 'پنجشنبه', value: '۸:۰۰ تا ۱۳:۰۰' },
    { days: 'جمعه و تعطیلات رسمی', value: 'تعطیل' },
  ],
} as const;

export type LibraryInfo = typeof LIBRARY_INFO;
