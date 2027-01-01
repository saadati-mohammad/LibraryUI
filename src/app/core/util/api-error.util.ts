import { HttpErrorResponse } from '@angular/common/http';
import { AbstractControl } from '@angular/forms';

type ErrorRecord = Record<string, unknown>;

/** Collapse multiline server text and keep error notices readable in compact UI surfaces. */
function readableText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.replace(/\s+/g, ' ').trim();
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
      const field = readableText(record['field'])
        ?? readableText(record['fieldName'])
        ?? readableText(record['propertyPath'])
        ?? readableText(record['property'])
        ?? readableText(record['path']);
      return message ? [field ? `${field}: ${message}` : message] : [];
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

interface ApiFieldIssue {
  field: string;
  message: string;
}

function fieldIssues(value: unknown): ApiFieldIssue[] {
  if (Array.isArray(value)) {
    return value.flatMap(item => {
      if (!item || typeof item !== 'object') return [];
      const record = item as ErrorRecord;
      const rawField = readableText(record['field'])
        ?? readableText(record['fieldName'])
        ?? readableText(record['propertyPath'])
        ?? readableText(record['property'])
        ?? readableText(record['path']);
      const message = readableText(record['message'])
        ?? readableText(record['defaultMessage'])
        ?? readableText(record['detail']);
      if (!rawField || !message) return [];
      const field = rawField.replace(/\[(\d+)\]/g, '.$1').replace(/^\./, '');
      return [{ field, message }];
    });
  }

  if (!value || typeof value !== 'object') return [];
  return Object.entries(value as ErrorRecord).flatMap(([rawField, rawMessages]) => {
    const field = rawField.replace(/\[(\d+)\]/g, '.$1').replace(/^\./, '');
    const values = Array.isArray(rawMessages) ? rawMessages : [rawMessages];
    return values.flatMap(item => {
      if (item && typeof item === 'object') {
        const record = item as ErrorRecord;
        const message = readableText(record['message'])
          ?? readableText(record['defaultMessage'])
          ?? readableText(record['detail']);
        return message ? [{ field, message }] : [];
      }
      const message = readableText(item);
      return message ? [{ field, message }] : [];
    });
  });
}

/**
 * Apply server-side validation messages only to controls that actually exist in
 * this form. Existing client validators remain intact; their next value update
 * recalculates the control and clears the transient server error.
 */
export function applyApiFieldErrors(form: AbstractControl, error: unknown): boolean {
  if (!(error instanceof HttpErrorResponse) || ![400, 422].includes(error.status)) return false;
  if (!error.error || typeof error.error !== 'object') return false;

  const body = error.error as ErrorRecord;
  const issues = [
    ...fieldIssues(body['errors']),
    ...fieldIssues(body['fieldErrors']),
    ...fieldIssues(body['violations']),
  ];
  const grouped = new Map<string, string[]>();
  for (const issue of issues) {
    const messages = grouped.get(issue.field) ?? [];
    if (!messages.includes(issue.message)) messages.push(issue.message);
    grouped.set(issue.field, messages);
  }

  let applied = false;
  for (const [field, messages] of grouped) {
    const control = form.get(field);
    if (!control) continue;
    control.setErrors({
      ...(control.errors ?? {}),
      serverValidation: messages.join('؛ '),
    });
    control.markAsTouched();
    applied = true;
  }
  return applied;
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
  const fieldDetails = validationMessages(record['fieldErrors']);
  const violations = validationMessages(record['violations']);
  const details = [...fieldMessages, ...fieldDetails, ...violations]
    .filter((message, index, all) => all.indexOf(message) === index);

  if (details.length) {
    const heading = summary ?? (title && title.toLowerCase() !== 'bad request' ? title : null);
    return [heading, ...details.slice(0, 4)].filter(Boolean).join('؛ ').slice(0, 700);
  }
  return summary ?? title ?? fallback;
}
