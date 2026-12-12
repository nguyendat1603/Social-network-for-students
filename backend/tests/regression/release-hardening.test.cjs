const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createTypeScriptLoader } = require('../../../scripts/test-typescript.cjs');

const repoRoot = path.resolve(__dirname, '../../..');
const backendSrc = path.join(repoRoot, 'backend/src');
const frontendSrc = path.join(repoRoot, 'frontend/src');

test('SELF_MODERATION_FORBIDDEN is mapped cleanly to HTTP 403 in both communityRpc and moderationRpc', async () => {
  const load = createTypeScriptLoader({
    [path.join(backendSrc, 'database/index.ts')]: {
      supabase: {
        rpc: async () => ({
          data: null,
          error: { code: 'PT403', message: 'SELF_MODERATION_FORBIDDEN' },
        }),
      },
    },
  });

  const { communityRpc } = load(path.join(backendSrc, 'modules/feed/feed.repository.ts'));
  const { moderationRpc } = load(path.join(backendSrc, 'modules/moderation/moderation.rpc.ts'));

  await assert.rejects(
    communityRpc('m2_moderate', {}),
    err => err.statusCode === 403 && err.code === 'SELF_MODERATION_FORBIDDEN'
  );
  await assert.rejects(
    moderationRpc('m5_moderation_queue', {}),
    err => err.statusCode === 403 && err.code === 'SELF_MODERATION_FORBIDDEN'
  );
});

test('production env.config enforces HTTPS SUPABASE_URL, CORS_ORIGIN, service key, and independent secrets', () => {
  const validProdEnv = {
    NODE_ENV: 'production',
    CORS_ORIGIN: 'https://campus-social-students.vercel.app',
    SUPABASE_URL: 'https://example-project-ref.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'synthetic-service-role-placeholder',
    JWT_ACCESS_SECRET: 'a'.repeat(64),
    IDENTITY_OTP_PEPPER: 'b'.repeat(64),
  };

  function loadWithEnv(overrides) {
    const load = createTypeScriptLoader(
      { dotenv: { config: () => ({}) } },
      { process: { env: { ...validProdEnv, ...overrides } }, URL }
    );
    return load(path.join(backendSrc, 'config/env.config.ts')).envConfig;
  }

  const ok = loadWithEnv({});
  assert.equal(ok.host, '0.0.0.0');
  assert.equal(ok.corsOrigin, 'https://campus-social-students.vercel.app');
  assert.equal(ok.supabaseUrl, 'https://example-project-ref.supabase.co');

  assert.throws(() => loadWithEnv({ SUPABASE_URL: '' }), /SUPABASE_URL/);
  assert.throws(() => loadWithEnv({ SUPABASE_URL: 'http://insecure.supabase.co' }), /SUPABASE_URL/);
  assert.throws(() => loadWithEnv({ SUPABASE_URL: 'https://your-project-ref.supabase.co' }), /SUPABASE_URL/);
  assert.throws(() => loadWithEnv({ CORS_ORIGIN: 'http://campus-social-students.vercel.app' }), /CORS_ORIGIN/);
  assert.throws(() => loadWithEnv({ CORS_ORIGIN: 'https://' }), /CORS_ORIGIN/);
  assert.throws(() => loadWithEnv({ CORS_ORIGIN: 'https://campus-social-students.vercel.app/' }), /CORS_ORIGIN/);
  assert.throws(() => loadWithEnv({ SUPABASE_SERVICE_ROLE_KEY: '' }), /SUPABASE_SERVICE_ROLE_KEY/);
  assert.throws(() => loadWithEnv({ IDENTITY_OTP_PEPPER: 'a'.repeat(64) }), /IDENTITY_OTP_PEPPER/);
});

test('deployment config preserves relative /api/v1, hardens .vercelignore, and avoids placeholder rewrites or unused VITE_SUPABASE vars', () => {
  const vercelJson = JSON.parse(fs.readFileSync(path.join(repoRoot, 'vercel.json'), 'utf8'));
  assert.equal(vercelJson.installCommand, 'npm --prefix frontend ci');
  assert.equal(vercelJson.buildCommand, 'npm run build:frontend');
  assert.equal(vercelJson.outputDirectory, 'frontend/dist');
  assert.ok(Array.isArray(vercelJson.rewrites) && vercelJson.rewrites.length >= 1);
  for (const rule of vercelJson.rewrites) {
    assert.doesNotMatch(rule.destination, /placeholder|example|your-backend|localhost/i);
  }

  const vercelIgnore = fs.readFileSync(path.join(repoRoot, '.vercelignore'), 'utf8');
  for (const requiredPattern of ['locals', '.opencode', '.agent', '.agents', '.vercel', '.env', '**/.env.*', 'backend', 'database', 'docs', '**/*.pat', '**/*.pem', '**/*.key']) {
    assert.ok(vercelIgnore.includes(requiredPattern), `.vercelignore must exclude ${requiredPattern}`);
  }

  const frontendEnvExample = fs.readFileSync(path.join(repoRoot, 'frontend/.env.example'), 'utf8');
  assert.doesNotMatch(frontendEnvExample, /VITE_SUPABASE_URL|VITE_SUPABASE_PUBLISHABLE_KEY|SERVICE_ROLE/);
  assert.match(frontendEnvExample, /VITE_API_BASE_URL=/);

  const backendEnvExample = fs.readFileSync(path.join(repoRoot, 'backend/.env.example'), 'utf8');
  assert.doesNotMatch(backendEnvExample, /^SUPABASE_PUBLISHABLE_KEY=|^SUPABASE_ANON_KEY=|^DATABASE_URL=|^DIRECT_URL=/m);
  for (const key of ['NODE_ENV', 'HOST', 'PORT', 'CORS_ORIGIN', 'TRUSTED_PROXY_CIDRS', 'AUTH_DEMO_MODE', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'JWT_ACCESS_SECRET', 'IDENTITY_OTP_PEPPER', 'SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM']) {
    assert.match(backendEnvExample, new RegExp(`^${key}=`, 'm'), `backend/.env.example must define ${key}`);
  }
  assert.match(backendEnvExample, /^AUTH_DEMO_MODE=false$/m);

  const apiConfigSource = fs.readFileSync(path.join(frontendSrc, 'config/api.config.ts'), 'utf8');
  assert.doesNotMatch(apiConfigSource, /VITE_SUPABASE_URL|VITE_SUPABASE_PUBLISHABLE_KEY/);
  assert.match(apiConfigSource, /return production \? '\/api\/v1'/);
});

test('AUTH_DEMO_MODE defaults to false and rejects production or non-loopback configuration at startup', () => {
  const validLocalEnv = {
    NODE_ENV: 'development',
    HOST: '127.0.0.1',
    CORS_ORIGIN: 'http://localhost:5173',
    SUPABASE_URL: 'https://example-project-ref.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'synthetic-service-role-placeholder',
    JWT_ACCESS_SECRET: 'a'.repeat(64),
    IDENTITY_OTP_PEPPER: 'b'.repeat(64),
  };

  function loadWithEnv(overrides) {
    const load = createTypeScriptLoader(
      { dotenv: { config: () => ({}) } },
      { process: { env: { ...validLocalEnv, ...overrides } }, URL }
    );
    return load(path.join(backendSrc, 'config/env.config.ts')).envConfig;
  }

  assert.equal(loadWithEnv({}).authDemoMode, false);
  const demoOk = loadWithEnv({ AUTH_DEMO_MODE: 'true' });
  assert.equal(demoOk.authDemoMode, true);

  assert.throws(() => loadWithEnv({
    AUTH_DEMO_MODE: 'true',
    NODE_ENV: 'production',
    CORS_ORIGIN: 'https://campus-social-students.vercel.app',
  }), /AUTH_DEMO_MODE/);
  assert.throws(() => loadWithEnv({ AUTH_DEMO_MODE: 'true', NODE_ENV: 'staging' }), /AUTH_DEMO_MODE/);
  assert.throws(() => loadWithEnv({ AUTH_DEMO_MODE: 'true', HOST: '0.0.0.0' }), /HOST/);
  assert.throws(() => loadWithEnv({ AUTH_DEMO_MODE: 'true', CORS_ORIGIN: 'https://campus-social-students.vercel.app' }), /CORS_ORIGIN/);
  assert.throws(() => loadWithEnv({ AUTH_DEMO_MODE: 'true', TRUSTED_PROXY_CIDRS: '10.0.0.0/8' }), /TRUSTED_PROXY_CIDRS/);
});
