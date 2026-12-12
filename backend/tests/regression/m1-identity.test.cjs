const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { createTypeScriptLoader } = require('../../../scripts/test-typescript.cjs');
const root = path.resolve(__dirname, '../../src');
const load = createTypeScriptLoader({
  [path.join(root, 'config/env.config.ts')]: {
    envConfig: { jwtAccessSecret: '11'.repeat(32), identityPepper: '22'.repeat(32) },
  },
}, { Buffer });
const get = file => load(path.join(root, file));

test('exact, case-insensitive HUST allowlist and new password confirmation', () => {
  const v = get('modules/identity/identity.validation.ts');
  for (const address of ['a@HUST.edu.vn', 'a@SIS.hust.edu.vn']) assert.equal(v.isAllowedEduEmail(address), true);
  for (const address of ['a@sub.sis.hust.edu.vn', 'a@hust.edu.vn.invalid', 'a@hust.edu', 'a@real.edu.vn', 'a@b@hust.edu.vn']) {
    assert.equal(v.isAllowedEduEmail(address), false);
  }
  assert.equal(v.registerEduSchema.safeParse({
    email: 'student@sis.hust.edu.vn', fullName: 'Student', password: 'strong-pass', passwordConfirmation: 'different-pass',
  }).success, false);
  assert.equal(v.updateAcademicProfileSchema.safeParse({ role: 'ADMIN' }).success, false);
  assert.equal(v.updateAcademicProfileSchema.safeParse({ avatarUrl: 'javascript:alert(1)' }).success, false);
});

test('M1 rejects oversized skills before visiting individual entries', () => {
  const v = get('modules/identity/identity.validation.ts');
  const skills = Array(31).fill({ skillName: 123 });
  const parsed = v.updateAcademicProfileSchema.safeParse({ skills });
  assert.equal(parsed.success, false);
  assert.deepEqual(JSON.parse(JSON.stringify(parsed.error.issues.map(issue => issue.path))), [['skills']]);
});

test('identity endpoints fail closed without server key, and require auth for member profile', async () => {
  const isolated = createTypeScriptLoader({
    [path.join(root, 'database/index.ts')]: { supabase: { rpc: () => assert.fail('RPC must not run with a public key') } },
    [path.join(root, 'config/env.config.ts')]: {
      envConfig: { corsOrigin: 'http://localhost:5173', jwtAccessSecret: '11'.repeat(32), identityPepper: '22'.repeat(32) },
    },
  }, { Buffer });
  const server = isolated(path.join(root, 'app.ts')).default.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}/api/v1/identity`;
    const member = await fetch(`${base}/profile/${randomUUID()}`);
    assert.equal(member.status, 401);
    assert.match(member.headers.get('cache-control'), /no-store/);
    const login = options => fetch(`${base}/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Campus-Session': '1', ...options?.headers },
      body: options?.body ?? JSON.stringify({ email: 'synthetic@example.invalid', password: 'not-a-real-password' }),
    });
    assert.equal((await login({ headers: { Origin: 'https://wrong.invalid' } })).status, 403);
    const noKey = await login();
    assert.equal(noKey.status, 503);
    assert.equal((await noKey.json()).error.code, 'IDENTITY_UNAVAILABLE');
    assert.equal((await login({ body: JSON.stringify({ tooLarge: 'x'.repeat(33_000) }) })).status, 413);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('OTP digest separates purpose/email; password hashes remain compatible', async () => {
  const { generateOtp, otpDigest } = get('common/utils/otp.util.ts');
  const email = 'student@example.invalid';
  const code = generateOtp();
  assert.match(code, /^\d{6}$/);
  assert.notEqual(otpDigest('RESET', email, code), otpDigest('VERIFY', email, code));
  assert.notEqual(otpDigest('RESET', email, code), otpDigest('RESET', 'other@example.invalid', code));
  const { hashPassword, verifyPasswordAsync } = get('common/utils/hash.util.ts');
  const hash = hashPassword('old-pw');
  assert.ok(await verifyPasswordAsync('old-pw', hash));
  assert.equal(await verifyPasswordAsync('not-old', hash), false);
  assert.equal(await verifyPasswordAsync('old-pw', null), false);
});

test('access JWT has no account claims; verifies binding and expiry', () => {
  const jwt = require('jsonwebtoken');
  const { signAccessToken, verifyAccessToken } = get('common/utils/jwt.util.ts');
  const userId = randomUUID(), sessionId = randomUUID();
  const token = signAccessToken(userId, sessionId);
  const decoded = jwt.decode(token);
  assert.equal(decoded.exp - decoded.iat, 600);
  for (const key of ['role', 'isVerifiedStudent', 'anonymousHandle', 'email']) assert.equal(key in decoded, false);
  assert.equal(verifyAccessToken(token).sessionId, sessionId);
  const expired = jwt.sign({ sub: userId, sid: sessionId }, Buffer.from('11'.repeat(32), 'hex'), {
    expiresIn: -1, issuer: 'campus-social', audience: 'campus-api',
  });
  assert.throws(() => verifyAccessToken(expired), error => error.code === 'INVALID_ACCESS_TOKEN');
});

test('anonymous author has no real fields, named has no handle or MSSV, owner flags are viewer-specific', () => {
  const { sanitizeAnonymousAuthor } = get('common/middlewares/anonymous-context.middleware.ts');
  const profile = { user_id: 'student', full_name: 'Named Student', student_code: '20260001',
    avatar_url: 'https://img.invalid/real', anonymous_handle: 'hiddenStudent', anonymous_avatar: 'https://img.invalid/real' };
  const row = { id: 'content', author_id: 'student', post_type: 'QUESTION', is_anonymous: true, author: profile };
  const anonymous = sanitizeAnonymousAuthor(row, profile, { userId: 'student', isVerifiedStudent: true });
  assert.equal(JSON.stringify(anonymous.author), '{"anonymous_handle":"hiddenStudent","anonymous_avatar":null}');
  assert.equal('author_id' in anonymous, false);
  assert.equal(anonymous.permissions.canAcceptAnswer, true);
  assert.equal(sanitizeAnonymousAuthor(row, profile, { userId: 'admin' }).permissions.canEdit, false);
  const named = sanitizeAnonymousAuthor({ ...row, is_anonymous: false }, profile);
  assert.equal(named.author_id, 'student');
  assert.equal('anonymous_handle' in named.author, false);
  assert.equal('student_code' in named.author, false);
});

test('nested replies are sanitized and accepting an anonymous question omits the notification actor', async () => {
  const rows = [
    { id: 'root', author_id: 'named', is_anonymous: false, status: 'PUBLISHED', parent_comment_id: null },
    { id: 'reply', author_id: 'hidden', is_anonymous: true, status: 'PUBLISHED', parent_comment_id: 'root',
      profile: { full_name: 'Do not disclose', anonymous_handle: 'private-pseudonym', avatar_url: 'https://example.invalid/real' } },
  ];
  const notifications = [];
  const db = { async rpc(name, args) {
    if (name === 'm2_post_detail') return { data: { id: 'post', author_id: 'hidden',
      post_type: 'QUESTION', is_anonymous: true, status: 'PUBLISHED', comments: rows } };
    assert.equal(name, 'm2_accept_answer');
    assert.deepEqual({ ...args }, { p_actor: 'hidden', p_post: 'post', p_comment: 'root' });
    return { data: { postId: 'post', acceptedCommentId: 'root', karmaAwarded: 15, recipient: 'named', anonymousActor: true } };
  } };
  const isolated = createTypeScriptLoader({
    [path.join(root, 'database/index.ts')]: { supabase: db },
    [path.join(root, 'modules/communication/services/realtime-notification.service.ts')]: {
      realtimeNotificationService: { dispatchNotification: payload => notifications.push(payload) },
    },
  });
  const { nestedCommentService: comments } = isolated(path.join(root, 'modules/feed/services/nested-comment.service.ts'));
  const { feedService } = isolated(path.join(root, 'modules/feed/feed.service.ts'));
  const post = await feedService.getPostDetail('post', { userId: 'hidden', isVerifiedStudent: true });
  assert.equal(post.permissions.canAcceptAnswer, true);
  assert.equal('author_id' in post, false);
  const [named] = post.comments;
  const [reply] = named.replies;
  assert.equal(named.author.id, 'named');
  assert.equal(reply.author.anonymous_handle, 'private-pseudonym');
  assert.equal(reply.author.anonymous_avatar, null);
  assert.equal(reply.permissions.canEdit, false);
  assert.equal(named.canBeAccepted, true);
  assert.equal(reply.canBeAccepted, false);
  assert.equal(JSON.stringify(reply).includes('Do not disclose'), false);
  assert.equal('author_id' in reply, false);
  const result = await comments.markAcceptedAnswer('post', 'root', 'hidden');
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].actorId, null);
  assert.equal(notifications[0].recipientId, 'named');
  assert.equal(result.karmaAwarded, 15);
  assert.equal('recipient' in result, false);
});

function createInMemoryIdentitySupabase() {
  const users = [];
  const verifications = [];
  const sessions = [];
  const rateLimits = new Map();

  function queryTable(table) {
    const state = { filters: [], orderBys: [], limitCount: null, updatePatch: null };
    const builder = {
      select() { return builder; },
      update(patch) { state.updatePatch = patch; return builder; },
      eq(col, val) { state.filters.push(r => r[col] === val); return builder; },
      is(col, val) { state.filters.push(r => (val === null ? r[col] == null : r[col] === val)); return builder; },
      not(col, op, val) {
        if (op === 'is' && val === null) state.filters.push(r => r[col] != null);
        return builder;
      },
      order(col, opts = {}) { state.orderBys.push({ col, asc: opts.ascending !== false }); return builder; },
      limit(n) { state.limitCount = n; return builder; },
      async maybeSingle() {
        const res = await exec();
        return { data: res.data[0] ?? null, error: null };
      },
      then(resolve, reject) { return exec().then(resolve, reject); },
    };
    async function exec() {
      const source = table === 'users' ? users : verifications;
      let rows = source.filter(r => state.filters.every(fn => fn(r)));
      if (state.updatePatch) {
        for (const r of rows) Object.assign(r, state.updatePatch);
        return { data: rows, error: null };
      }
      for (const { col, asc } of [...state.orderBys].reverse()) {
        rows = [...rows].sort((a, b) => {
          const av = a[col] ?? '';
          const bv = b[col] ?? '';
          return av === bv ? 0 : (av < bv ? (asc ? -1 : 1) : (asc ? 1 : -1));
        });
      }
      if (state.limitCount !== null) rows = rows.slice(0, state.limitCount);
      return { data: rows.map(r => ({ ...r })), error: null };
    }
    return builder;
  }

  return {
    users,
    verifications,
    sessions,
    supabase: {
      from: queryTable,
      async rpc(name, params) {
        if (name === 'm1_take_limit') {
          const prev = rateLimits.get(params.p_key) || 0;
          if (prev >= params.p_max) return { data: false, error: null };
          rateLimits.set(params.p_key, prev + 1);
          return { data: true, error: null };
        }
        if (name === 'm1_credentials') {
          const u = users.find(x => x.email.trim().toLowerCase() === params.p_email);
          return { data: u ? { id: u.id, passwordHash: u.password_hash } : null, error: null };
        }
        if (name === 'm1_issue_otp') {
          let u = users.find(x => x.email.trim().toLowerCase() === params.p_email);
          if (params.p_purpose === 'VERIFY' && params.p_name && !u) {
            u = {
              id: randomUUID(), email: params.p_email, password_hash: params.p_password_hash,
              role: 'UNVERIFIED_USER', is_verified_student: false, status: 'ACTIVE', full_name: params.p_name,
            };
            users.push(u);
          }
          if (!u || !['ACTIVE', 'WARNED'].includes(u.status) || (params.p_purpose === 'VERIFY' && (u.is_verified_student || !u.password_hash))) {
            return { data: null, error: null };
          }
          const collision = verifications.some(v =>
            v.user_id === u.id && v.otp_version === 1 &&
            v.otp_hash === (v.purpose === params.p_purpose ? params.p_digest : params.p_other_digest) &&
            Date.now() - v.created_at_ms < 30 * 60 * 1000
          );
          if (collision) return { data: null, error: null };
          for (const v of verifications) {
            if (v.user_id === u.id && v.purpose === params.p_purpose && v.otp_version === 1 && !v.verified_at && !v.invalidated_at) {
              v.invalidated_at = new Date().toISOString();
            }
          }
          const id = randomUUID();
          verifications.push({
            id, user_id: u.id, edu_email: params.p_email, purpose: params.p_purpose,
            otp_version: 1, otp_hash: params.p_digest, sso_subject_id: null,
            verified_at: null, invalidated_at: null, attempts: 0, max_attempts: 5,
            created_at: new Date().toISOString(), created_at_ms: Date.now(),
          });
          return { data: id, error: null };
        }
        if (name === 'm1_consume_otp') {
          const u = users.find(x => x.email.trim().toLowerCase() === params.p_email);
          if (!u || !['ACTIVE', 'WARNED'].includes(u.status) || (params.p_purpose === 'VERIFY' && u.is_verified_student)) {
            return { data: null, error: null };
          }
          const c = [...verifications]
            .filter(v => v.user_id === u.id && v.purpose === params.p_purpose && v.otp_version === 1)
            .sort((a, b) => b.created_at_ms - a.created_at_ms)[0];
          if (!c || c.invalidated_at || c.verified_at || c.attempts >= c.max_attempts) return { data: null, error: null };
          c.attempts += 1;
          if (c.otp_hash !== params.p_digest || (params.p_purpose === 'VERIFY' && (!params.p_expected_hash || u.password_hash !== params.p_expected_hash))) {
            return { data: null, error: null };
          }
          c.verified_at = new Date().toISOString();
          if (params.p_purpose === 'VERIFY') {
            u.is_verified_student = true;
            if (u.role === 'UNVERIFIED_USER') u.role = 'VERIFIED_STUDENT';
            sessions.push({ id: params.p_sid, user_id: u.id, refresh_hash: params.p_refresh_hash, revoked_at: null });
          } else {
            u.password_hash = params.p_new_hash;
          }
          return { data: u.id, error: null };
        }
        if (name === 'm1_start_session') {
          const u = users.find(x => x.id === params.p_user);
          if (!u || !params.p_expected_hash || u.password_hash !== params.p_expected_hash) return { data: 'invalid', error: null };
          if (!['ACTIVE', 'WARNED'].includes(u.status)) return { data: 'restricted', error: null };
          sessions.push({ id: params.p_sid, user_id: u.id, refresh_hash: params.p_refresh_hash, revoked_at: null });
          return { data: 'ok', error: null };
        }
        if (name === 'm1_read_profile') {
          const u = users.find(x => x.id === params.p_user);
          return {
            data: u ? { userId: u.id, email: u.email, role: u.role, isVerifiedStudent: u.is_verified_student, fullName: u.full_name, karmaPoints: 0, skills: [] } : null,
            error: null,
          };
        }
        throw new Error(`Unexpected RPC ${name}`);
      },
    },
  };
}

test('demo auth mode allows any valid email with fixed OTP 123456, persists VERIFIED_STUDENT, and isolates real/admin accounts', async () => {
  const store = createInMemoryIdentitySupabase();
  const { hashPasswordAsync } = get('common/utils/hash.util.ts');
  const realUserId = randomUUID();
  store.users.push({
    id: realUserId, email: 'real.student@sis.hust.edu.vn', password_hash: await hashPasswordAsync('RealPassword123!'),
    role: 'VERIFIED_STUDENT', is_verified_student: true, status: 'ACTIVE', full_name: 'Real Student',
  });
  store.verifications.push({
    id: randomUUID(), user_id: realUserId, edu_email: 'real.student@sis.hust.edu.vn', purpose: 'VERIFY',
    otp_version: 1, otp_hash: 'real-otp-hash', sso_subject_id: null,
    verified_at: new Date().toISOString(), invalidated_at: null, attempts: 1, max_attempts: 5,
    created_at: new Date(Date.now() - 60_000).toISOString(), created_at_ms: Date.now() - 60_000,
  });
  const unverifiedRealId = randomUUID();
  store.users.push({
    id: unverifiedRealId, email: 'pending.real@hust.edu.vn', password_hash: await hashPasswordAsync('PendingReal123!'),
    role: 'UNVERIFIED_USER', is_verified_student: false, status: 'ACTIVE', full_name: 'Pending Real',
  });
  store.verifications.push({
    id: randomUUID(), user_id: unverifiedRealId, edu_email: 'pending.real@hust.edu.vn', purpose: 'VERIFY',
    otp_version: 1, otp_hash: 'real-pending-hash', sso_subject_id: null,
    verified_at: null, invalidated_at: null, attempts: 0, max_attempts: 5,
    created_at: new Date(Date.now() - 60_000).toISOString(), created_at_ms: Date.now() - 60_000,
  });

  const isolated = createTypeScriptLoader({
    [path.join(root, 'database/index.ts')]: { supabase: store.supabase },
    [path.join(root, 'config/env.config.ts')]: {
      envConfig: {
        nodeEnv: 'development',
        host: '127.0.0.1',
        corsOrigin: 'http://localhost:5173',
        supabaseServiceRoleKey: 'synthetic-key',
        jwtAccessSecret: '11'.repeat(32),
        identityPepper: '22'.repeat(32),
        authDemoMode: true,
      },
      isLoopbackAddress: addr => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(addr),
    },
    [path.join(root, 'config/mail.config.ts')]: {
      assertMailConfigured: () => assert.fail('SMTP must not be required in demo mode'),
      sendIdentityOtp: () => assert.fail('SMTP must not send mail in demo mode'),
    },
  }, { Buffer });

  const server = isolated(path.join(root, 'app.ts')).default.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}/api/v1/identity`;
    const modeRes = await fetch(`${base}/auth-mode`);
    assert.equal(modeRes.status, 200);
    assert.deepEqual((await modeRes.json()).data, { demoMode: true, demoOtpCode: '123456' });

    const regRes = await fetch(`${base}/register-edu`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'demo.student@gmail.com',
        fullName: 'Demo Student',
        password: 'DemoPassword123!',
        passwordConfirmation: 'DemoPassword123!',
      }),
    });
    assert.equal(regRes.status, 202);
    const demoUser = store.users.find(u => u.email === 'demo.student@gmail.com');
    assert.ok(demoUser);
    assert.equal(demoUser.role, 'UNVERIFIED_USER');

    const badOtpRes = await fetch(`${base}/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Campus-Session': '1' },
      body: JSON.stringify({ email: 'demo.student@gmail.com', otpCode: '000000', password: 'DemoPassword123!' }),
    });
    assert.equal(badOtpRes.status, 400);

    const verifyRes = await fetch(`${base}/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Campus-Session': '1' },
      body: JSON.stringify({ email: 'demo.student@gmail.com', otpCode: '123456', password: 'DemoPassword123!' }),
    });
    assert.equal(verifyRes.status, 200);
    const verifyBody = await verifyRes.json();
    assert.equal(verifyBody.data.user.role, 'VERIFIED_STUDENT');
    assert.equal(verifyBody.data.user.isVerifiedStudent, true);
    assert.ok(verifyBody.data.accessToken);

    const forgotRes = await fetch(`${base}/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo.student@gmail.com' }),
    });
    assert.equal(forgotRes.status, 202);

    const resetRes = await fetch(`${base}/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'demo.student@gmail.com',
        otpCode: '123456',
        password: 'NewDemoPassword123!',
        passwordConfirmation: 'NewDemoPassword123!',
      }),
    });
    assert.equal(resetRes.status, 200);

    const loginRes = await fetch(`${base}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Campus-Session': '1' },
      body: JSON.stringify({ email: 'demo.student@gmail.com', password: 'NewDemoPassword123!' }),
    });
    assert.equal(loginRes.status, 200);

    // Existing real accounts cannot be verified or reset via demo OTP.
    const realForgot = await fetch(`${base}/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'real.student@sis.hust.edu.vn' }),
    });
    assert.equal(realForgot.status, 202);
    assert.equal(store.verifications.filter(v => v.user_id === realUserId).length, 1);

    const realReset = await fetch(`${base}/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'real.student@sis.hust.edu.vn',
        otpCode: '123456',
        password: 'TakeoverPassword123!',
        passwordConfirmation: 'TakeoverPassword123!',
      }),
    });
    assert.equal(realReset.status, 400);

    const pendingVerify = await fetch(`${base}/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Campus-Session': '1' },
      body: JSON.stringify({ email: 'pending.real@hust.edu.vn', otpCode: '123456', password: 'PendingReal123!' }),
    });
    assert.equal(pendingVerify.status, 400);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('non-demo mode preserves HUST-only registration and reports demoMode=false', async () => {
  const isolated = createTypeScriptLoader({
    [path.join(root, 'database/index.ts')]: { supabase: { rpc: () => assert.fail('RPC must not run') } },
    [path.join(root, 'config/env.config.ts')]: {
      envConfig: {
        nodeEnv: 'development',
        host: '127.0.0.1',
        corsOrigin: 'http://localhost:5173',
        supabaseServiceRoleKey: 'synthetic-key',
        jwtAccessSecret: '11'.repeat(32),
        identityPepper: '22'.repeat(32),
        authDemoMode: false,
      },
      isLoopbackAddress: () => true,
    },
  }, { Buffer });
  const server = isolated(path.join(root, 'app.ts')).default.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}/api/v1/identity`;
    const modeRes = await fetch(`${base}/auth-mode`);
    assert.deepEqual((await modeRes.json()).data, { demoMode: false, demoOtpCode: null });

    const regRes = await fetch(`${base}/register-edu`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'outside@gmail.com',
        fullName: 'Outside User',
        password: 'StrongPassword123!',
        passwordConfirmation: 'StrongPassword123!',
      }),
    });
    assert.equal(regRes.status, 400);
    assert.equal((await regRes.json()).error.code, 'INVALID_EDU_EMAIL_DOMAIN');
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
