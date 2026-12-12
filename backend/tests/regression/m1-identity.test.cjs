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
