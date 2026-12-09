import nodemailer from 'nodemailer';
import { envConfig } from './env.config';
import { AppError } from '../common/utils/response.util';
import { OtpPurpose } from '../common/utils/otp.util';

const host = envConfig.smtpHost;
const insecureLocal = envConfig.nodeEnv !== 'production' && ['localhost', '127.0.0.1', '::1'].includes(host);
const transport = nodemailer.createTransport({
  host,
  port: envConfig.smtpPort,
  secure: envConfig.smtpSecure,
  requireTLS: !envConfig.smtpSecure && !insecureLocal,
  auth: envConfig.smtpUser ? { user: envConfig.smtpUser, pass: envConfig.smtpPass } : undefined,
  connectionTimeout: 8_000,
  greetingTimeout: 8_000,
  socketTimeout: 12_000,
  disableFileAccess: true,
  disableUrlAccess: true,
});

export function assertMailConfigured() {
  if (!host || !envConfig.mailFrom || !Number.isInteger(envConfig.smtpPort) ||
      envConfig.smtpPort < 1 || envConfig.smtpPort > 65535 ||
      Boolean(envConfig.smtpUser) !== Boolean(envConfig.smtpPass)) {
    throw new AppError('Dịch vụ gửi email chưa được cấu hình. Vui lòng thử lại sau.', 503, 'MAIL_UNAVAILABLE');
  }
}

export function otpMessage(purpose: OtpPurpose, code: string) {
  const action = purpose === 'VERIFY' ? 'xác minh email sinh viên' : 'đặt lại mật khẩu';
  return {
    subject: `Campus Social — Mã ${action}`,
    text: `Mã ${action} của bạn là ${code}.\n\nMã có hiệu lực trong 5 phút, chỉ dùng một lần. Không chia sẻ mã này. Nếu bạn không yêu cầu, hãy bỏ qua email.`,
  };
}

export async function sendIdentityOtp(email: string, purpose: OtpPurpose, code: string) {
  assertMailConfigured();
  const info = await transport.sendMail({ from: envConfig.mailFrom, to: { name: '', address: email }, ...otpMessage(purpose, code) });
  if (!info.accepted.length || info.rejected.length) throw new Error('SMTP recipient rejected');
}
