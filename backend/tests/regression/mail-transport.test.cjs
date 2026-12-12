const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createTypeScriptLoader } = require('../../../scripts/test-typescript.cjs');

const repoRoot = path.resolve(__dirname, '../../..');
const backendSrc = path.join(repoRoot, 'backend/src');

function loadMailModule(envOverrides, { nodemailerStub, fetchStub } = {}) {
  let createdTransportOptions = null;
  let sentMailArgs = null;
  const defaultNodemailer = {
    createTransport(options) {
      createdTransportOptions = options;
      return {
        async sendMail(args) {
          sentMailArgs = args;
          return { accepted: [args.to.address], rejected: [] };
        },
      };
    },
  };

  const envDefaults = {
    port: 4000,
    host: '0.0.0.0',
    nodeEnv: 'production',
    corsOrigin: 'https://campus-social-students.vercel.app',
    trustedProxyCidrs: [],
    supabaseUrl: 'https://example-project-ref.supabase.co',
    supabasePublishableKey: '',
    supabaseAnonKey: '',
    supabaseServiceRoleKey: 'synthetic-service-role-placeholder',
    jwtAccessSecret: 'a'.repeat(64),
    identityPepper: 'b'.repeat(64),
    smtpHost: '',
    smtpPort: 2525,
    smtpSecure: false,
    smtpUser: '',
    smtpPass: '',
    mailFrom: '',
    brevoApiKey: '',
  };

  const load = createTypeScriptLoader(
    {
      nodemailer: nodemailerStub || defaultNodemailer,
      [path.join(backendSrc, 'config/env.config.ts')]: {
        envConfig: { ...envDefaults, ...envOverrides },
      },
    },
    fetchStub ? { fetch: fetchStub, AbortSignal } : { AbortSignal }
  );

  const mod = load(path.join(backendSrc, 'config/mail.config.ts'));
  return {
    ...mod,
    getCreatedTransportOptions: () => createdTransportOptions,
    getSentMailArgs: () => sentMailArgs,
  };
}

test('Brevo SMTP port 2525 enforces STARTTLS in production and delivers OTP via sendMail', async () => {
  let fetchCalled = false;
  const mail = loadMailModule(
    {
      smtpHost: 'smtp-relay.brevo.com',
      smtpPort: 2525,
      smtpSecure: false,
      smtpUser: 'smtp-login@example.com',
      smtpPass: 'smtp-key-placeholder',
      mailFrom: 'Campus Social <noreply@example.com>',
    },
    {
      fetchStub: async () => {
        fetchCalled = true;
        throw new Error('fetch should not be called');
      },
    }
  );

  assert.deepEqual(
    {
      host: mail.getCreatedTransportOptions().host,
      port: mail.getCreatedTransportOptions().port,
      secure: mail.getCreatedTransportOptions().secure,
      requireTLS: mail.getCreatedTransportOptions().requireTLS,
    },
    {
      host: 'smtp-relay.brevo.com',
      port: 2525,
      secure: false,
      requireTLS: true,
    }
  );

  await mail.sendIdentityOtp('student@sis.hust.edu.vn', 'VERIFY', '123456');
  assert.equal(fetchCalled, false);
  assert.equal(mail.getSentMailArgs().from, 'Campus Social <noreply@example.com>');
  assert.equal(mail.getSentMailArgs().to.name, '');
  assert.equal(mail.getSentMailArgs().to.address, 'student@sis.hust.edu.vn');
  assert.match(mail.getSentMailArgs().text, /123456/);
});

test('Brevo HTTPS API fallback posts expected JSON payload for display-name and bare MAIL_FROM', async () => {
  const calls = [];
  const fetchStub = async (url, init) => {
    calls.push({ url, init });
    return { ok: true, status: 201 };
  };

  const withName = loadMailModule(
    {
      smtpHost: '',
      brevoApiKey: 'xkeysib-test',
      mailFrom: 'Campus Social <noreply@example.com>',
    },
    { fetchStub }
  );

  assert.equal(withName.getCreatedTransportOptions(), null);
  await withName.sendIdentityOtp('student@sis.hust.edu.vn', 'VERIFY', '654321');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.redirect, 'error');
  assert.equal(calls[0].init.headers['api-key'], 'xkeysib-test');
  const payload1 = JSON.parse(calls[0].init.body);
  assert.deepEqual(payload1.sender, { name: 'Campus Social', email: 'noreply@example.com' });
  assert.deepEqual(payload1.to, [{ email: 'student@sis.hust.edu.vn' }]);
  assert.match(payload1.textContent, /654321/);

  const bare = loadMailModule(
    {
      smtpHost: '',
      brevoApiKey: 'xkeysib-test',
      mailFrom: 'noreply@example.com',
    },
    { fetchStub }
  );
  await bare.sendIdentityOtp('student@hust.edu.vn', 'RESET', '112233');
  assert.equal(calls.length, 2);
  const payload2 = JSON.parse(calls[1].init.body);
  assert.deepEqual(payload2.sender, { email: 'noreply@example.com' });
  assert.deepEqual(payload2.to, [{ email: 'student@hust.edu.vn' }]);
  assert.match(payload2.textContent, /112233/);
});

test('Brevo HTTPS API non-2xx fails without leaking secrets and malformed MAIL_FROM throws 503 MAIL_UNAVAILABLE', async () => {
  const failingApi = loadMailModule(
    {
      smtpHost: '',
      brevoApiKey: 'xkeysib-secret-key',
      mailFrom: 'Campus Social <noreply@example.com>',
    },
    {
      fetchStub: async () => ({ ok: false, status: 401 }),
    }
  );

  await assert.rejects(
    failingApi.sendIdentityOtp('student@sis.hust.edu.vn', 'VERIFY', '999999'),
    err => {
      assert.equal(err.message, 'Brevo API delivery failed');
      assert.doesNotMatch(err.message, /xkeysib|student@|999999/);
      return true;
    }
  );

  for (const badFrom of ['', 'not-an-email', 'Campus Social <bad>\r\n']) {
    const mail = loadMailModule({
      smtpHost: '',
      brevoApiKey: 'xkeysib-test',
      mailFrom: badFrom,
    });
    assert.throws(
      () => mail.assertMailConfigured(),
      err => err.statusCode === 503 && err.code === 'MAIL_UNAVAILABLE'
    );
  }
});

test('Empty SMTP_HOST and empty BREVO_API_KEY throws 503 MAIL_UNAVAILABLE', () => {
  const mail = loadMailModule({
    smtpHost: '',
    brevoApiKey: '',
    mailFrom: 'Campus Social <noreply@example.com>',
  });

  assert.throws(
    () => mail.assertMailConfigured(),
    err => err.statusCode === 503 && err.code === 'MAIL_UNAVAILABLE'
  );
});

test('SMTP_HOST takes precedence over BREVO_API_KEY when both are set', async () => {
  let fetchCalled = false;
  const mail = loadMailModule(
    {
      smtpHost: 'smtp-relay.brevo.com',
      smtpPort: 2525,
      smtpSecure: false,
      smtpUser: 'smtp-login@example.com',
      smtpPass: 'smtp-key-placeholder',
      brevoApiKey: 'xkeysib-test',
      mailFrom: 'Campus Social <noreply@example.com>',
    },
    {
      fetchStub: async () => {
        fetchCalled = true;
        return { ok: true, status: 201 };
      },
    }
  );

  await mail.sendIdentityOtp('student@sis.hust.edu.vn', 'VERIFY', '246810');
  assert.equal(fetchCalled, false);
  assert.equal(mail.getSentMailArgs().to.address, 'student@sis.hust.edu.vn');
});
