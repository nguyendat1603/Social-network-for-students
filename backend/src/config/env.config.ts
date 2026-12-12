import dotenv from 'dotenv';

dotenv.config();

const nodeEnv = (process.env.NODE_ENV || 'development').trim();
const corsOrigin = (process.env.CORS_ORIGIN || 'http://localhost:5173').trim();
const jwtAccessSecret = (process.env.JWT_ACCESS_SECRET || '').trim();
const identityPepper = (process.env.IDENTITY_OTP_PEPPER || '').trim();
const supabaseUrl = (process.env.SUPABASE_URL || '').trim();
const supabaseServiceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

if (nodeEnv === 'production') {
  if (![jwtAccessSecret, identityPepper].every(s => /^[a-f\d]{64}$/i.test(s)) ||
      jwtAccessSecret.toLowerCase() === identityPepper.toLowerCase()) {
    throw new Error('Configure independent JWT_ACCESS_SECRET and IDENTITY_OTP_PEPPER (32 random bytes each, hex).');
  }
  let parsedCorsOrigin: URL | null = null;
  try {
    parsedCorsOrigin = new URL(corsOrigin);
  } catch {
    parsedCorsOrigin = null;
  }
  if (!parsedCorsOrigin || parsedCorsOrigin.protocol !== 'https:' || parsedCorsOrigin.origin !== corsOrigin) {
    throw new Error('CORS_ORIGIN must be the exact HTTPS frontend origin.');
  }
  let parsedSupabaseUrl: URL | null = null;
  try {
    parsedSupabaseUrl = new URL(supabaseUrl);
  } catch {
    parsedSupabaseUrl = null;
  }
  if (
    !parsedSupabaseUrl ||
    parsedSupabaseUrl.protocol !== 'https:' ||
    parsedSupabaseUrl.hostname === 'your-project-ref.supabase.co'
  ) {
    throw new Error('SUPABASE_URL must be configured with the exact HTTPS Supabase project URL.');
  }
  if (!supabaseServiceRoleKey) throw new Error('SUPABASE_SERVICE_ROLE_KEY is required.');
}

export const envConfig = {
  port: Number(process.env.PORT || 4000),
  host: (process.env.HOST || (nodeEnv === 'production' ? '0.0.0.0' : '127.0.0.1')).trim(),
  nodeEnv,
  corsOrigin,
  trustedProxyCidrs: (process.env.TRUSTED_PROXY_CIDRS || '').split(',').map(s => s.trim()).filter(Boolean),
  supabaseUrl,
  supabasePublishableKey: (process.env.SUPABASE_PUBLISHABLE_KEY || '').trim(),
  supabaseAnonKey: (process.env.SUPABASE_ANON_KEY || '').trim(),
  supabaseServiceRoleKey,
  jwtAccessSecret,
  identityPepper,
  smtpHost: (process.env.SMTP_HOST || '').trim(),
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpSecure: (process.env.SMTP_SECURE || '').trim() === 'true',
  smtpUser: (process.env.SMTP_USER || '').trim(),
  smtpPass: process.env.SMTP_PASS || '',
  mailFrom: (process.env.MAIL_FROM || '').trim(),
  brevoApiKey: (process.env.BREVO_API_KEY || '').trim(),
};
