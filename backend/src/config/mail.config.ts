import nodemailer from 'nodemailer';
import { envConfig } from './env.config';
import { AppError } from '../common/utils/response.util';
import { OtpPurpose } from '../common/utils/otp.util';

const host = envConfig.smtpHost;
const useBrevoApi = !host && Boolean(envConfig.brevoApiKey);
const insecureLocal = envConfig.nodeEnv !== 'production' && ['localhost', '127.0.0.1', '::1'].includes(host);
const transport = host
  ? nodemailer.createTransport({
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
    })
  : null;

const simpleEmailPattern = /^[^\s<>@,"']+@[^\s<>@,"']+\.[^\s<>@,"']+$/;

function parseMailFrom(raw: string): { name?: string; email: string } | null {
  const trimmed = raw.trim();
  if (!trimmed || /[\r\n]/.test(trimmed)) return null;
  const angleMatch = trimmed.match(/^(.*?)<([^<>]+)>$/);
  if (angleMatch) {
    const rawName = angleMatch[1].trim().replace(/^"(.*)"$/, '$1').trim();
    const email = angleMatch[2].trim();
    if (!simpleEmailPattern.test(email)) return null;
    return rawName ? { name: rawName, email } : { email };
  }
  if (!simpleEmailPattern.test(trimmed)) return null;
  return { email: trimmed };
}

export function assertMailConfigured() {
  if (useBrevoApi) {
    if (!parseMailFrom(envConfig.mailFrom)) {
      throw new AppError('Dịch vụ gửi email chưa được cấu hình. Vui lòng thử lại sau.', 503, 'MAIL_UNAVAILABLE');
    }
    return;
  }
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
  if (useBrevoApi) {
    const sender = parseMailFrom(envConfig.mailFrom)!;
    const { subject, text } = otpMessage(purpose, code);
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': envConfig.brevoApiKey,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender,
        to: [{ email }],
        subject,
        textContent: text,
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) throw new Error('Brevo API delivery failed');
    return;
  }
  const info = await transport!.sendMail({ from: envConfig.mailFrom, to: { name: '', address: email }, ...otpMessage(purpose, code) });
  if (!info.accepted.length || info.rejected.length) throw new Error('SMTP recipient rejected');
}
