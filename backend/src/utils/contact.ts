import { AppError } from './AppError';

/**
 * Normalizes a phone number by stripping formatting whitespace, dashes, and parentheses.
 * Converts leading `00` international prefix to `+`. Validates 7..20 digits.
 */
export function normalizePhoneNumber(raw: string): string {
  const compact = raw.trim().replace(/[\s\-()]/g, '');
  const normalized = compact.startsWith('00') ? `+${compact.slice(2)}` : compact;
  if (!/^\+?[0-9]{7,20}$/.test(normalized)) {
    throw AppError.badRequest(
      'Enter a valid phone number (7–20 digits, e.g. +251911223344).',
      'INVALID_PHONE_NUMBER'
    );
  }
  return normalized;
}

/**
 * Strips any leading `@` symbols, trims whitespace, validates Telegram username rules
 * (4–32 characters, starts with a letter, letters/digits/underscores only),
 * and stores normalized lowercase without `@`.
 */
export function normalizeTelegramUsername(raw: string): string {
  const cleaned = raw.trim().replace(/^@+/, '').toLowerCase();
  if (!/^[a-z][a-z0-9_]{3,31}$/.test(cleaned)) {
    throw AppError.badRequest(
      'Enter a valid Telegram username (4–32 letters, numbers, or underscores, starting with a letter).',
      'INVALID_TELEGRAM_USERNAME'
    );
  }
  return cleaned;
}

export function buildTelegramLink(username?: string | null): string | null {
  if (!username) return null;
  const cleaned = username.trim().replace(/^@+/, '').toLowerCase();
  return cleaned ? `https://t.me/${cleaned}` : null;
}
