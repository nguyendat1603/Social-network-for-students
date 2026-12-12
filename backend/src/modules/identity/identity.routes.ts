import { Request, Response, RequestHandler, Router } from 'express';
import { z } from 'zod';
import { authMiddleware } from '../../common/middlewares/auth.middleware';
import { verifiedStudentMiddleware } from '../../common/middlewares/verified-student.middleware';
import { verifyAccessToken } from '../../common/utils/jwt.util';
import { AppError, sendSuccess } from '../../common/utils/response.util';
import { envConfig, isLoopbackAddress } from '../../config/env.config';
import { DEMO_AUTH_OTP_CODE, identityRepository } from './identity.repository';
import { identityService } from './identity.service';
import { loginSchema, registerEduSchema, resendOtpSchema, resetPasswordSchema,
  updateAcademicProfileSchema, updateAnonymousHandleSchema, verifyOtpSchema } from './identity.validation';
import { academicProfileService } from './services/academic-profile.service';
import { changeAnonymousHandle } from './services/anonymous-handle.service';

const router = Router();
const cookieName = envConfig.nodeEnv === 'production' ? '__Secure-campus_refresh' : 'campus_refresh';
const cookieOptions = { httpOnly: true, secure: envConfig.nodeEnv === 'production',
  sameSite: 'lax' as const, path: '/api/v1/identity' };
const ip = (req: Request) => req.ip || 'unknown';
const endpoint = (handler: (req: Request, res: Response) => unknown | Promise<unknown>): RequestHandler =>
  (req, res, next) => { Promise.resolve().then(() => handler(req, res)).catch(next); };

const demoLoopbackGuard: RequestHandler = (req, _res, next) => {
  if (envConfig.authDemoMode && !isLoopbackAddress(req.socket?.remoteAddress || req.ip)) {
    next(new AppError('Chế độ demo xác thực chỉ cho phép truy cập từ máy cục bộ (loopback).', 403, 'DEMO_MODE_LOOPBACK_ONLY'));
    return;
  }
  next();
};
const sessionRequest: RequestHandler = (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  const origin = req.get('Origin');
  if (req.get('X-Campus-Session') !== '1' || (origin && origin !== envConfig.corsOrigin)) {
    next(new AppError('Nguồn yêu cầu phiên không hợp lệ.', 403, 'INVALID_SESSION_ORIGIN'));
    return;
  }
  next();
};

function readCookie(req: Request) {
  return req.headers.cookie?.split(';').map(item => item.trim())
    .find(item => item.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
}
function sessionResponse(res: Response, session: { cookie: string; expiresAt: string | number; data: unknown }) {
  res.cookie(cookieName, session.cookie, { ...cookieOptions, expires: new Date(session.expiresAt) });
  return sendSuccess(res, session.data);
}

router.get('/catalog', endpoint(async (req, res) => sendSuccess(res, await identityRepository.listFacultiesAndCourses({
  includeArchived: req.query.includeArchived === 'true',
}))));
router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
router.get('/auth-mode', endpoint((req, res) => {
  const demoActive = Boolean(envConfig.authDemoMode) && isLoopbackAddress(req.socket?.remoteAddress || req.ip);
  return sendSuccess(res, demoActive
    ? { demoMode: true, demoOtpCode: DEMO_AUTH_OTP_CODE }
    : { demoMode: false, demoOtpCode: null });
}));
router.post('/register-edu', demoLoopbackGuard, endpoint(async (req, res) =>
  sendSuccess(res, await identityService.registerWithEduEmail(registerEduSchema.parse(req.body), ip(req)), null, 202)));
router.post('/resend-otp', demoLoopbackGuard, endpoint(async (req, res) =>
  sendSuccess(res, await identityService.resendEduOtp(resendOtpSchema.parse(req.body).email, ip(req)), null, 202)));
router.post('/verify-otp', demoLoopbackGuard, sessionRequest, endpoint(async (req, res) =>
  sessionResponse(res, await identityService.verifyEduOtp(verifyOtpSchema.parse(req.body), ip(req)))));
router.post('/forgot-password', demoLoopbackGuard, endpoint(async (req, res) =>
  sendSuccess(res, await identityService.forgotPassword(resendOtpSchema.parse(req.body).email, ip(req)), null, 202)));
router.post('/reset-password', demoLoopbackGuard, endpoint(async (req, res) =>
  sendSuccess(res, await identityService.resetPassword(resetPasswordSchema.parse(req.body), ip(req)))));
router.post('/login', sessionRequest, endpoint(async (req, res) =>
  sessionResponse(res, await identityService.login(loginSchema.parse(req.body), ip(req)))));
router.post('/refresh', sessionRequest, endpoint(async (req, res) => {
  try { return sessionResponse(res, await identityService.refresh(readCookie(req))); }
  catch (error) {
    if (error instanceof AppError && [401, 403].includes(error.statusCode)) res.clearCookie(cookieName, cookieOptions);
    throw error;
  }
}));
router.post('/logout', sessionRequest, endpoint(async (req, res) => {
  const header = req.get('Authorization');
  let actor;
  if (header?.startsWith('Bearer ')) {
    try { actor = verifyAccessToken(header.slice(7)); } catch { /* refresh cookie may still authorize logout */ }
  }
  await identityService.logout(readCookie(req), actor);
  res.clearCookie(cookieName, cookieOptions);
  return sendSuccess(res, { loggedOut: true });
}));
router.post('/oauth/school/callback', endpoint(() => {
  throw new AppError('SSO chưa được cấu hình. Vui lòng đăng nhập bằng email trường.', 501, 'SSO_NOT_CONFIGURED');
}));
router.get('/profile/me', authMiddleware, endpoint(async (req, res) =>
  sendSuccess(res, await academicProfileService.getAcademicProfile(req.user!.userId, req.user!.userId))));
router.get('/profile/:userId', authMiddleware, endpoint(async (req, res) =>
  sendSuccess(res, await academicProfileService.getAcademicProfile(z.string().uuid().parse(req.params.userId)))));
router.put('/profile', authMiddleware, endpoint(async (req, res) =>
  sendSuccess(res, await academicProfileService.updateAcademicProfile(req.user!.userId, updateAcademicProfileSchema.parse(req.body)))));
router.patch('/anonymous-handle', authMiddleware, verifiedStudentMiddleware, endpoint(async (req, res) =>
  sendSuccess(res, await changeAnonymousHandle(req.user!.userId, updateAnonymousHandleSchema.parse(req.body).anonymousHandle))));

export const identityRoutes = router;
