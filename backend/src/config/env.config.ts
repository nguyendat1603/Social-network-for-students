import dotenv from 'dotenv';

dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';
const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173';
const jwtAccessSecret = process.env.JWT_ACCESS_SECRET || '';
const identityPepper = process.env.IDENTITY_OTP_PEPPER || '';

if (nodeEnv === 'production') {
  if (![jwtAccessSecret, identityPepper].every(s => /^[a-f\d]{64}$/i.test(s)) ||
      jwtAccessSecret.toLowerCase() === identityPepper.toLowerCase()) {
    throw new Error('Configure independent JWT_ACCESS_SECRET and IDENTITY_OTP_PEPPER (32 random bytes each, hex).');
  }
  if (!corsOrigin.startsWith('https://') || new URL(corsOrigin).origin !== corsOrigin) {
    throw new Error('CORS_ORIGIN must be the exact HTTPS frontend origin.');
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('SUPABASE_SERVICE_ROLE_KEY is required.');
}

export const envConfig = {
  port: Number(process.env.PORT || 4000),
  host: process.env.HOST || (nodeEnv === 'production' ? '0.0.0.0' : '127.0.0.1'),
  nodeEnv,
  corsOrigin,
  trustedProxyCidrs: (process.env.TRUSTED_PROXY_CIDRS || '').split(',').map(s => s.trim()).filter(Boolean),
  supabaseUrl: process.env.SUPABASE_URL || '',
  supabasePublishableKey: process.env.SUPABASE_PUBLISHABLE_KEY || '',
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || '',
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  jwtAccessSecret,
  identityPepper,
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  mailFrom: process.env.MAIL_FROM || '',
};
