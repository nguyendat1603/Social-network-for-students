import { createHmac, randomInt } from 'node:crypto';
import { envConfig } from '../../config/env.config';
import { AppError } from './response.util';

export type OtpPurpose = 'VERIFY' | 'RESET';

export function identityDigest(...parts: string[]) {
  const secret = envConfig.identityPepper;
  if (!/^[a-f\d]{64}$/i.test(secret)) {
    throw new AppError('Dịch vụ định danh chưa được cấu hình.', 503, 'AUTH_UNAVAILABLE');
  }
  return createHmac('sha256', Buffer.from(secret, 'hex')).update(JSON.stringify(parts)).digest('hex');
}

export function generateOtp() {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

export function otpDigest(purpose: OtpPurpose, email: string, code: string) {
  return identityDigest('m1-otp-v1', purpose, email, code);
}
