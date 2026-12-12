import { randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { envConfig } from '../../config/env.config';
import { assertMailConfigured, sendIdentityOtp } from '../../config/mail.config';
import { hashPasswordAsync, sha256Hash, verifyPasswordAsync } from '../../common/utils/hash.util';
import { assertAccessTokenConfigured, signAccessToken, uuidPattern } from '../../common/utils/jwt.util';
import { generateOtp, identityDigest, otpDigest, OtpPurpose } from '../../common/utils/otp.util';
import { AppError } from '../../common/utils/response.util';
import { DEMO_AUTH_OTP_CODE, identityRepository, identityRpc } from './identity.repository';
import { assertValidEduEmail, loginSchema, registerEduSchema, resetPasswordSchema, verifyOtpSchema } from './identity.validation';
import { academicProfileService, restrictedAccount } from './services/academic-profile.service';
import { generateAnonymousHandle } from './services/anonymous-handle.service';

const otpTtlSeconds = 300;
const sessionSeconds = 30 * 24 * 60 * 60;
const otpRequestMessage = 'Nếu yêu cầu hợp lệ và gửi được, mã sẽ đến email của bạn. Hãy kiểm tra thư rác và thử gửi lại sau một phút nếu chưa nhận được.';
const demoVerifyMessage = 'Chế độ demo cục bộ đang bật. Tài khoản demo mới đăng ký sử dụng mã OTP cố định 123456 để xác minh (không gửi email ra ngoài).';
const demoResetMessage = 'Chế độ demo cục bộ đang bật. Nếu đây là tài khoản tạo trong chế độ demo, hãy dùng mã OTP cố định 123456 để đặt lại mật khẩu (tài khoản thật sẵn có không thể khôi phục bằng OTP demo).';
const invalidOtp = () => new AppError('Mã hoặc mật khẩu xác minh không hợp lệ, mã đã hết hạn hoặc quá số lần thử. Hãy yêu cầu mã mới.', 400, 'INVALID_OTP');
const invalidCredentials = () => new AppError('Email hoặc mật khẩu không chính xác.', 401, 'INVALID_CREDENTIALS');
const invalidSession = () => new AppError('Phiên đã hết hạn hoặc bị thu hồi. Vui lòng đăng nhập lại.', 401, 'SESSION_REVOKED');
let mailInFlight = 0;

async function takeLimit(bucket: string, value: string, seconds: number, max: number) {
  const accepted = await identityRpc<boolean>('m1_take_limit', {
    p_key: identityDigest('rate', bucket, value), p_seconds: seconds, p_max: max,
  });
  if (!accepted) throw new AppError('Bạn thao tác quá nhanh. Vui lòng thử lại sau.', 429, 'IDENTITY_RATE_LIMIT');
}

async function getCredentials(email: string) {
  return identityRpc<{ id: string; passwordHash: string | null } | null>('m1_credentials', { p_email: email });
}

function refreshCredential(sid = randomUUID() as string) {
  const token = `${sid}.${randomBytes(32).toString('base64url')}`;
  return { sid, token, hash: sha256Hash(token) };
}

function parseRefresh(token?: string) {
  if (!token || token.length !== 80) return null;
  const [sid, raw] = token.split('.');
  return uuidPattern.test(sid) && /^[\w-]{43}$/.test(raw || '') ? { sid, hash: sha256Hash(token) } : null;
}

async function issueDemoOtp(email: string, purpose: OtpPurpose, registration?: z.infer<typeof registerEduSchema>) {
  const existing = await getCredentials(email);
  const digest = otpDigest(purpose, email, DEMO_AUTH_OTP_CODE);
  const otherDigest = identityDigest('m1-demo-other-noop', randomUUID());

  if (purpose === 'VERIFY') {
    if (!existing) {
      if (registration) {
        const id = await identityRpc<string | null>('m1_issue_otp', {
          p_email: email,
          p_purpose: 'VERIFY',
          p_digest: digest,
          p_other_digest: otherDigest,
          p_name: registration.fullName,
          p_password_hash: await hashPasswordAsync(registration.password),
          p_handle: generateAnonymousHandle(),
        });
        if (id) {
          try {
            await identityRepository.markDemoVerification(id);
          } catch (error) {
            await identityRepository.invalidateFailedDelivery(id).catch(() => {});
            throw error;
          }
        }
      }
    } else if (await identityRepository.isDemoAccount(existing.id)) {
      await identityRepository.clearDemoOtpHashCollision(existing.id, 'VERIFY', digest);
      const id = await identityRpc<string | null>('m1_issue_otp', {
        p_email: email,
        p_purpose: 'VERIFY',
        p_digest: digest,
        p_other_digest: otherDigest,
        p_name: null,
        p_password_hash: null,
        p_handle: null,
      });
      if (id) {
        try {
          await identityRepository.markDemoVerification(id);
        } catch (error) {
          await identityRepository.invalidateFailedDelivery(id).catch(() => {});
          throw error;
        }
      }
    }
  } else if (existing && await identityRepository.isDemoAccount(existing.id)) {
    await identityRepository.clearDemoOtpHashCollision(existing.id, 'RESET', digest);
    const id = await identityRpc<string | null>('m1_issue_otp', {
      p_email: email,
      p_purpose: 'RESET',
      p_digest: digest,
      p_other_digest: otherDigest,
      p_name: null,
      p_password_hash: null,
      p_handle: null,
    });
    if (id) {
      try {
        await identityRepository.markDemoVerification(id);
      } catch (error) {
        await identityRepository.invalidateFailedDelivery(id).catch(() => {});
        throw error;
      }
    }
  }

  return {
    email,
    otpTtlSeconds,
    otpExpiresAt: new Date(Date.now() + otpTtlSeconds * 1000).toISOString(),
    message: purpose === 'VERIFY' ? demoVerifyMessage : demoResetMessage,
  };
}

async function issueOtp(email: string, ip: string, purpose: OtpPurpose, registration?: z.infer<typeof registerEduSchema>) {
  const demoMode = Boolean(envConfig.authDemoMode);
  if (!demoMode) {
    if (purpose === 'VERIFY') assertValidEduEmail(email);
    assertMailConfigured();
  }
  await takeLimit('send-ip', ip, 3600, 30);
  // Charge absent, ineligible and existing accounts identically before consulting the user table.
  await takeLimit(`${purpose}-cooldown`, email, 60, 1);
  await takeLimit(`${purpose}-send`, email, 3600, 5);
  if (demoMode) {
    return issueDemoOtp(email, purpose, registration);
  }
  if (mailInFlight >= 24) throw new AppError('Dịch vụ gửi email đang bận. Vui lòng thử lại sau.', 503, 'MAIL_UNAVAILABLE');
  mailInFlight++;
  let queued = false;
  try {
    const code = generateOtp();
    const id = await identityRpc<string | null>('m1_issue_otp', {
      p_email: email, p_purpose: purpose, p_digest: otpDigest(purpose, email, code),
      p_other_digest: otpDigest(purpose === 'VERIFY' ? 'RESET' : 'VERIFY', email, code),
      p_name: registration?.fullName ?? null,
      p_password_hash: registration ? await hashPasswordAsync(registration.password) : null,
      p_handle: registration ? generateAnonymousHandle() : null,
    });
    if (id) {
      queued = true;
      // A recipient rejection must not reveal whether an account exists. No code/address/provider error is logged.
      void sendIdentityOtp(email, purpose, code).catch(async () => {
        console.warn('[identity] OTP email delivery failed');
        await identityRepository.invalidateFailedDelivery(id).catch(() => {
          console.warn('[identity] Failed to invalidate undelivered OTP');
        });
      }).finally(() => { mailInFlight--; });
    }
  } finally {
    if (!queued) mailInFlight--;
  }
  return { email, otpTtlSeconds, otpExpiresAt: new Date(Date.now() + otpTtlSeconds * 1000).toISOString(), message: otpRequestMessage };
}

async function authenticatedResponse(userId: string, refresh: ReturnType<typeof refreshCredential>, expiresAt: string | number) {
  const user = await academicProfileService.getAcademicProfile(userId, userId);
  return { data: { user, accessToken: signAccessToken(userId, refresh.sid) }, cookie: refresh.token, expiresAt };
}

export const identityService = {
  registerWithEduEmail(input: z.infer<typeof registerEduSchema>, ip: string) {
    return issueOtp(input.email, ip, 'VERIFY', input);
  },
  resendEduOtp(email: string, ip: string) { return issueOtp(email, ip, 'VERIFY'); },
  async forgotPassword(email: string, ip: string) {
    const { message } = await issueOtp(email, ip, 'RESET');
    return { message };
  },

  async verifyEduOtp(input: z.infer<typeof verifyOtpSchema>, ip: string) {
    const demoMode = Boolean(envConfig.authDemoMode);
    if (!demoMode) assertValidEduEmail(input.email);
    assertAccessTokenConfigured();
    await takeLimit('verify-ip', ip, 300, 50);
    const current = await getCredentials(input.email);
    const valid = await verifyPasswordAsync(input.password, current?.passwordHash ?? null);
    if (demoMode && (!current || !(await identityRepository.isDemoAccount(current.id)))) {
      throw invalidOtp();
    }
    const refresh = refreshCredential();
    const userId = await identityRpc<string | null>('m1_consume_otp', {
      p_email: input.email, p_purpose: 'VERIFY', p_digest: otpDigest('VERIFY', input.email, input.otpCode),
      p_expected_hash: valid ? current!.passwordHash : null,
      p_new_hash: null, p_sid: refresh.sid, p_refresh_hash: refresh.hash,
    });
    if (!userId) throw invalidOtp();
    return authenticatedResponse(userId, refresh, Date.now() + sessionSeconds * 1000);
  },

  async resetPassword(input: z.infer<typeof resetPasswordSchema>, ip: string) {
    await takeLimit('reset-ip', ip, 300, 50);
    if (envConfig.authDemoMode) {
      const current = await getCredentials(input.email);
      if (!current || !(await identityRepository.isDemoAccount(current.id))) {
        throw new AppError('Mã đặt lại không hợp lệ, đã hết hạn hoặc quá số lần thử.', 400, 'INVALID_OTP');
      }
    }
    const userId = await identityRpc<string | null>('m1_consume_otp', {
      p_email: input.email, p_purpose: 'RESET', p_digest: otpDigest('RESET', input.email, input.otpCode),
      p_new_hash: await hashPasswordAsync(input.password), p_expected_hash: null, p_sid: null, p_refresh_hash: null,
    });
    if (!userId) throw new AppError('Mã đặt lại không hợp lệ, đã hết hạn hoặc quá số lần thử.', 400, 'INVALID_OTP');
    return { message: 'Đã đổi mật khẩu và đăng xuất các phiên cũ. Hãy đăng nhập lại.' };
  },

  async login(input: z.infer<typeof loginSchema>, ip: string) {
    assertAccessTokenConfigured();
    await takeLimit('login-ip', ip, 300, 60);
    await takeLimit('login-account', input.email, 300, 12);
    const current = await getCredentials(input.email);
    if (!await verifyPasswordAsync(input.password, current?.passwordHash ?? null) || !current) throw invalidCredentials();
    const refresh = refreshCredential();
    const result = await identityRpc<string>('m1_start_session', {
      p_user: current.id, p_expected_hash: current.passwordHash, p_sid: refresh.sid, p_refresh_hash: refresh.hash,
    });
    if (result === 'restricted') throw restrictedAccount();
    if (result !== 'ok') throw invalidCredentials();
    return authenticatedResponse(current.id, refresh, Date.now() + sessionSeconds * 1000);
  },

  async refresh(token?: string) {
    assertAccessTokenConfigured();
    const old = parseRefresh(token);
    if (!old) throw invalidSession();
    const replacement = refreshCredential(old.sid);
    const result = await identityRpc<{ result: string; userId: string; expiresAt: string; profile: Record<string, unknown> }>('m1_rotate_session', {
      p_sid: old.sid, p_old: old.hash, p_new: replacement.hash,
    });
    if (result.result === 'restricted') throw restrictedAccount();
    if (result.result !== 'ok') throw invalidSession();
    return { data: { user: result.profile, accessToken: signAccessToken(result.userId, replacement.sid) },
      cookie: replacement.token, expiresAt: result.expiresAt };
  },

  async logout(token?: string, actor?: { sessionId: string; userId: string }) {
    const cookie = parseRefresh(token);
    if (cookie && cookie.sid !== actor?.sessionId) {
      await identityRpc<void>('m1_end_session', { p_sid: cookie.sid, p_hash: cookie.hash, p_actor: null });
    }
    if (actor) await identityRpc<void>('m1_end_session', { p_sid: actor.sessionId, p_hash: null, p_actor: actor.userId });
  },
};
