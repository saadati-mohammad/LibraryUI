import { HttpErrorResponse } from '@angular/common/http';

type ErrorRecord = Record<string, unknown>;

/** Collapse multiline server text and keep error notices readable in compact UI surfaces. */
function readableText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\\s+/g, ' ').trim();
  return text ? text.slice(0, 500) : null;
}

function validationMessages(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap(item => {
      if (typeof item === 'string') return [readableText(item) ?? ''];
      if (!item || typeof item !== 'object') return [];
      const record = item as ErrorRecord;
      const message = readableText(record['message'])
        ?? readableText(record['defaultMessage'])
        ?? readableText(record['detail']);
      return message ? [message] : [];
    }).filter(Boolean);
  }

  if (value && typeof value === 'object') {
    return Object.entries(value as ErrorRecord).flatMap(([field, messages]) => {
      const fieldLabel = readableText(field);
      const values = Array.isArray(messages) ? messages : [messages];
      return values
        .map(readableText)
        .filter((message): message is string => !!message)
        .map(message => fieldLabel ? `${fieldLabel}: ${message}` : message);
    });
  }

  return [];
}

/**
 * Present RFC 7807 Problem Details and common Spring validation envelopes without
 * exposing browser/network internals, stack traces, or non-user-facing error codes.
 */
export function apiErrorMessage(error: unknown, fallback = 'عملیات انجام نشد؛ اتصال و دسترسی را بررسی کنید.'): string {
  if (!(error instanceof HttpErrorResponse)) return fallback;
  if (error.status === 0) return 'اتصال به سرور برقرار نشد؛ پیش از تکرار عملیات وضعیت را بازخوانی کنید.';
  if (error.status === 401) return 'نشست شما معتبر نیست؛ دوباره وارد شوید.';
  if (error.status === 403) return 'شما اجازهٔ انجام این عملیات را ندارید.';
  if (error.status >= 500) return fallback;

  const body: unknown = error.error;
  if (!body || typeof body !== 'object') return fallback;
  const record = body as ErrorRecord;
  const summary = readableText(record['message']) ?? readableText(record['detail']);
  const title = readableText(record['title']);
  const fieldMessages = validationMessages(record['errors']);
  const violations = validationMessages(record['violations']);
  const details = [...fieldMessages, ...violations].filter((message, index, all) => all.indexOf(message) === index);

  if (details.length) {
    const heading = summary ?? (title && title.toLowerCase() !== 'bad request' ? title : null);
    return [heading, ...details.slice(0, 4)].filter(Boolean).join('؛ ').slice(0, 700);
  }
  return summary ?? title ?? fallback;
}
