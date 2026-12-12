import { AppError } from '../errors/app.error';

export const UUID_INPUT = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

export function inputRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalidInput();
  return value as Record<string, unknown>;
}

export function invalidInput(): never {
  throw new AppError('Thông tin yêu cầu không hợp lệ.', 400, 'VALIDATION_ERROR');
}

export function queryInt(value: unknown, fallback: number, max: number): number {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d{1,9}$/.test(value)) invalidInput();
  const n = Number(value);
  if (n < 1 || n > max) invalidInput();
  return n;
}

export function queryText(value: unknown, max: number, format?: RegExp): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') invalidInput();
  const result = value.trim();
  if (result.length > max || (format && !format.test(result))) invalidInput();
  return result;
}
