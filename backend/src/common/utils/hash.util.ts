import crypto from 'crypto';
import { promisify } from 'node:util';

const SCRYPT_KEYLEN = 64;
const scrypt = promisify(crypto.scrypt);

export async function hashPasswordAsync(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = await scrypt(password, salt, SCRYPT_KEYLEN) as Buffer;
  return `${salt}:${key.toString('hex')}`;
}

export async function verifyPasswordAsync(password: string, stored: string | null): Promise<boolean> {
  // Perform the same expensive operation for missing accounts and malformed legacy hashes.
  const [salt, hex] = (stored || '').split(':');
  const valid = /^[a-f\d]{32}$/i.test(salt) && /^[a-f\d]{128}$/i.test(hex || '');
  const key = await scrypt(password, valid ? salt : '0'.repeat(32), SCRYPT_KEYLEN) as Buffer;
  return valid && crypto.timingSafeEqual(key, Buffer.from(hex, 'hex'));
}

export function hashPassword(plainText: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto
    .scryptSync(plainText, salt, SCRYPT_KEYLEN)
    .toString('hex');
  return `${salt}:${derivedKey}`;
}

export function verifyPassword(plainText: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const keyBuffer = Buffer.from(keyHex, 'hex');
  const derivedBuffer = crypto.scryptSync(plainText, salt, SCRYPT_KEYLEN);
  if (keyBuffer.length !== derivedBuffer.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derivedBuffer);
}

export function sha256Hash(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}
