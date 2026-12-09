import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { envConfig } from '../../config/env.config';
import { UserRole } from '../constants/roles.constant';
import { AppError } from './response.util';

export interface JwtUserPayload {
  userId: string;
  email: string;
  role: UserRole;
  isVerifiedStudent: boolean;
  anonymousHandle?: string;
}

const tokenOptions = { issuer: 'campus-social', audience: 'campus-api' };
export const uuidPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function key() {
  if (!/^[a-f\d]{64}$/i.test(envConfig.jwtAccessSecret)) {
    throw new AppError('Dịch vụ đăng nhập chưa được cấu hình.', 503, 'AUTH_UNAVAILABLE');
  }
  return Buffer.from(envConfig.jwtAccessSecret, 'hex');
}

export function signAccessToken(userId: string, sessionId: string): string {
  return jwt.sign({ sub: userId, sid: sessionId }, key(), {
    ...tokenOptions, algorithm: 'HS256', expiresIn: '10m', jwtid: randomUUID(),
  });
}

export function verifyAccessToken(token: string): { userId: string; sessionId: string } {
  const secret = key();
  try {
    const claims = jwt.verify(token, secret, { ...tokenOptions, algorithms: ['HS256'] });
    if (typeof claims === 'string' || !claims.sub || !uuidPattern.test(claims.sub) ||
        typeof claims.sid !== 'string' || !uuidPattern.test(claims.sid) || typeof claims.exp !== 'number') {
      throw new Error('Invalid claims');
    }
    return { userId: claims.sub, sessionId: claims.sid };
  } catch {
    throw new AppError('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.', 401, 'INVALID_ACCESS_TOKEN');
  }
}

export function assertAccessTokenConfigured() { key(); }
