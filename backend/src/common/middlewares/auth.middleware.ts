import { RequestHandler } from 'express';
import { JwtUserPayload, verifyAccessToken } from '../utils/jwt.util';
import { AppError } from '../utils/response.util';
import { identityRpc } from '../../modules/identity/identity.repository';
import { restrictedAccount } from '../../modules/identity/services/academic-profile.service';
import { UserStatus } from '../constants/roles.constant';

declare global {
  namespace Express {
    interface Request { user?: JwtUserPayload }
  }
}

export const authMiddleware: RequestHandler = (req, res, next) => {
  // The app integration guard and the domain router may both use this middleware.
  if (req.user) return next();
  res.set('Cache-Control', 'private, no-store');
  void (async () => {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) throw new AppError('Vui lòng đăng nhập để tiếp tục.', 401, 'UNAUTHORIZED');
    const { userId, sessionId } = verifyAccessToken(authHeader.slice(7).trim());
    const live = await identityRpc<(Omit<JwtUserPayload, 'userId'> & { status: UserStatus; sessionActive: boolean }) | null>(
      'm1_live_session', { p_sid: sessionId, p_user: userId });
    if (live && live.status !== UserStatus.ACTIVE && live.status !== UserStatus.WARNED) throw restrictedAccount();
    if (!live?.sessionActive) throw new AppError('Phiên đăng nhập đã hết hạn hoặc bị thu hồi.', 401, 'SESSION_REVOKED');
    const { email, role, isVerifiedStudent, anonymousHandle } = live;
    req.user = { userId, email, role, isVerifiedStudent, anonymousHandle };
  })().then(() => next(), next);
};

export const optionalAuth: RequestHandler = (req, res, next) =>
  req.headers.authorization ? authMiddleware(req, res, next) : next();
