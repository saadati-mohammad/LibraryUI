import { HttpErrorResponse } from '@angular/common/http';

/** Present plain/enveloped API failures without exposing browser/network internals. */
export function apiErrorMessage(error: unknown, fallback = 'عملیات انجام نشد؛ اتصال و دسترسی را بررسی کنید.'): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;
  if (error.status === 0) return 'اتصال به سرور برقرار نشد؛ پیش از تکرار عملیات وضعیت را بازخوانی کنید.';
  if (error.status === 401) return 'نشست شما معتبر نیست؛ دوباره وارد شوید.';
  if (error.status === 403) return 'شما اجازهٔ انجام این عملیات را ندارید.';
  if (error.status >= 500) return fallback;
  const body: unknown = error.error;
  if (body && typeof body === 'object') {
    const record = body as Record<string, unknown>;
    if (typeof record['message'] === 'string' && record['message'].trim()) return record['message'];
    if (typeof record['detail'] === 'string' && record['detail'].trim()) return record['detail'];
    const errors = record['errors'];
    if (Array.isArray(errors)) {
      const messages = errors.map(value => typeof value === 'string' ? value : (value && typeof value === 'object' ? (value as Record<string, unknown>)['message'] : null)).filter((value): value is string => typeof value === 'string' && !!value.trim());
      if (messages.length) return messages.join('؛ ');
    }
  }
  return fallback;
}
