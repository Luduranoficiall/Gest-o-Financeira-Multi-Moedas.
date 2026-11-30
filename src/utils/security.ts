import { CURRENCIES } from '../services/currencyService';
import {
  Account,
  Budget,
  CurrencyCode,
  ExchangeRates,
  FinancialGoal,
  Transaction,
} from '../types/finance';

const VALID_CURRENCIES = new Set<string>(Object.keys(CURRENCIES));

export function isValidCurrency(code: unknown): code is CurrencyCode {
  return typeof code === 'string' && VALID_CURRENCIES.has(code);
}

export function isValidCoordinates(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Escapes a value for safe inclusion in a CSV file, neutralizing leading
 * formula-trigger characters (=, +, -, @, tab, CR) to prevent spreadsheet
 * formula injection when opened in Excel or Google Sheets.
 */
export function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const trimmedLeading = raw.replace(/^[\u0000-\u001F]+/, (match) =>
    match.replace(/[\t\r\n]/g, ' ')
  );
  const needsFormulaNeutralization = /^[=+\-@\t\r]/.test(trimmedLeading);
  const safe = needsFormulaNeutralization ? `'${trimmedLeading}` : trimmedLeading;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Safely reads and validates JSON data from localStorage.
 * Falls back to defaultValue if storage is unavailable, corrupted, or invalid.
 */
export function safeReadStorage<T>(
  key: string,
  fallback: T,
  validator: (value: unknown) => value is T
): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (validator(parsed)) {
      return parsed;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function safeWriteStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private-mode errors silently
  }
}

export function isValidRates(value: unknown): value is ExchangeRates {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<ExchangeRates>;
  if (!isValidCurrency(candidate.base) || !candidate.rates || typeof candidate.rates !== 'object') {
    return false;
  }
  const ratesObj = candidate.rates as Record<string, unknown>;
  return Array.from(VALID_CURRENCIES).every((code) => {
    const rate = ratesObj[code];
    return typeof rate === 'number' && Number.isFinite(rate) && rate > 0;
  });
}

export function isTransactionArray(value: unknown): value is Transaction[] {
  if (!Array.isArray(value)) return false;
  return value.every(
    (item) =>
      item &&
      typeof item === 'object' &&
      typeof item.id === 'string' &&
      typeof item.title === 'string' &&
      typeof item.amount === 'number' &&
      Number.isFinite(item.amount) &&
      isValidCurrency(item.currency) &&
      (item.type === 'expense' || item.type === 'income' || item.type === 'transfer') &&
      typeof item.date === 'string'
  );
}

export function isAccountArray(value: unknown): value is Account[] {
  if (!Array.isArray(value)) return false;
  return value.every(
    (item) =>
      item &&
      typeof item === 'object' &&
      typeof item.id === 'string' &&
      typeof item.name === 'string' &&
      typeof item.balance === 'number' &&
      Number.isFinite(item.balance) &&
      isValidCurrency(item.currency)
  );
}

export function isBudgetArray(value: unknown): value is Budget[] {
  if (!Array.isArray(value)) return false;
  return value.every(
    (item) =>
      item &&
      typeof item === 'object' &&
      typeof item.id === 'string' &&
      typeof item.categoryId === 'string' &&
      typeof item.amount === 'number' &&
      Number.isFinite(item.amount) &&
      item.amount > 0 &&
      isValidCurrency(item.currency) &&
      typeof item.month === 'string' &&
      typeof item.alertThreshold === 'number' &&
      Number.isFinite(item.alertThreshold)
  );
}

export function isGoalArray(value: unknown): value is FinancialGoal[] {
  if (!Array.isArray(value)) return false;
  return value.every(
    (item) =>
      item &&
      typeof item === 'object' &&
      typeof item.id === 'string' &&
      typeof item.title === 'string' &&
      typeof item.targetAmount === 'number' &&
      Number.isFinite(item.targetAmount) &&
      typeof item.currentAmount === 'number' &&
      Number.isFinite(item.currentAmount) &&
      isValidCurrency(item.currency)
  );
}

export function clearFinGlobalStorage(): void {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('finglobal_')) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // Ignore storage access errors
  }
}
