// Explicitly opt in. Uses real PostgreSQL SQL + HTTP + loopback SMTP; Supabase/PostgREST wire is adapted.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const net = require('node:net');
const path = require('node:path');
const { createTypeScriptLoader } = require('../../../scripts/test-typescript.cjs');
const { localSql, makeLocalAdapter } = require('./m1-loopback-db.cjs');

const exec = promisify(execFile);
const port = Number(process.env.M1_TEST_PGPORT);
const optedIn = process.env.M1_ALLOW_ISOLATED_TEST === '1';
const quote = value => value == null ? 'NULL' : `'${String(typeof value === 'object' ? JSON.stringify(value) : value).replaceAll("'", "''")}'`;
const newEmail = (prefix = 'm1') => `${prefix}-${randomUUID()}@sis.hust.edu.vn`;
const password = 'M1 old synthetic password';
const newPassword = 'M1 new synthetic password';
const source = path.resolve(__dirname, '../../src');

async function sql(command) {
  const args = ['-X', '-h', '127.0.0.1', '-p', String(port), '-U', 'm1_test', '-d', 'campus_m1_test', '-Aqt',
    '-v', 'ON_ERROR_STOP=1', '-c', command];
  const { stdout } = await exec(process.env.M1_TEST_PSQL || 'psql', args, {
    env: { ...process.env, PGHOSTADDR: '127.0.0.1', PGSSLMODE: 'disable', PGOPTIONS: '', PGCLIENTENCODING: 'UTF8' },
  });
  return stdout.trim();
}

function smtpFixture() {
  const deliveries = [];
  const connections = new Set();
  const server = net.createServer(socket => {
    connections.add(socket);
    socket.on('close', () => connections.delete(socket));
    socket.on('error', () => {});
    let recipient, data = null, buffer = '';
    socket.write('220 localhost fixture ESMTP\r\n');
    socket.on('data', chunk => {
      buffer += chunk.toString();
      while (buffer.includes('\r\n')) {
        const end = buffer.indexOf('\r\n');
        const line = buffer.slice(0, end); buffer = buffer.slice(end + 2);
        if (data !== null) {
          if (line === '.') {
            deliveries.push({ recipient, data }); data = null;
            socket.write('250 stored by test\r\n');
          } else data += line + '\r\n';
        } else if (/^EHLO/.test(line)) socket.write('250 localhost\r\n');
        else if (/^MAIL FROM:/.test(line)) socket.write('250 OK\r\n');
        else if (/^RCPT TO:/.test(line)) {
          recipient = line.split(/[<>]/)[1];
          socket.write(recipient.startsWith('bounce-') ? '550 synthetic failure\r\n' : '250 OK\r\n');
        } else if (line === 'DATA') { data = ''; socket.write('354 End with dot\r\n'); }
        else if (line === 'QUIT') socket.end('221 Bye\r\n');
        else socket.write('250 OK\r\n');
      }
    });
  });
  return { server, deliveries, close: () => { connections.forEach(s => s.destroy()); return new Promise(r => server.close(r)); } };
}

async function eventually(fn) {
  for (let i = 0; i < 30; i++) {
    const value = await fn();
    if (value) return value;
    await new Promise(resolve => setTimeout(resolve, 60));
  }
  throw new Error('Fixture event did not arrive');
}

test('M1 PostgreSQL / HTTP / SMTP fixture suite', { skip: !optedIn }, async t => {
  assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535, 'set M1_TEST_PGPORT for isolated cluster');
  assert.equal(await sql("SELECT current_database() || ':' || current_user || ':' || host(inet_server_addr()) || ':' || obj_description('public.identity_test_marker'::regclass)"),
    'campus_m1_test:m1_test:127.0.0.1:M1 isolated synthetic fixtures only');
  const smtp = smtpFixture();
  await new Promise(resolve => smtp.server.listen(0, '127.0.0.1', resolve));
  t.after(smtp.close);
  const env = {
    nodeEnv: 'test', corsOrigin: 'http://localhost:5173', jwtAccessSecret: randomBytes(32).toString('hex'),
    identityPepper: randomBytes(32).toString('hex'), supabaseServiceRoleKey: 'local-fixture-not-a-key',
    smtpHost: '127.0.0.1', smtpPort: smtp.server.address().port, mailFrom: 'identity@example.invalid',
  };
  const db = makeLocalAdapter(localSql({ port, psql:process.env.M1_TEST_PSQL, password:process.env.PGPASSWORD }));
  const load = createTypeScriptLoader({
    [path.join(source, 'database/index.ts')]: { supabase: db },
    [path.join(source, 'config/env.config.ts')]: { envConfig: env },
  }, { Buffer });
  const server = load(path.join(source, 'app.ts')).default.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;
  const req = async (route, { body, accessToken, cookie, method = body ? 'POST' : 'GET', origin = env.corsOrigin } = {}) => {
    const response = await fetch(`${base}${route}`, {
      method, headers: { 'Content-Type': 'application/json', 'X-Campus-Session': '1', Origin: origin,
        ...(cookie ? { Cookie: cookie } : {}), ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const setCookie = response.headers.get('set-cookie');
    const payload = response.headers.get('content-type')?.includes('application/json') ? await response.json() : null;
    return { status: response.status, payload, setCookie, cookie: setCookie?.split(';')[0] };
  };
  const auth = (name, opts) => req(`/identity/${name}`, opts);
  const register = (email, pw = password) => auth('register-edu', { body: { email, fullName: 'Synthetic Student', password: pw, passwordConfirmation: pw } });
  const login = (email, pw = password) => auth('login', { body: { email, password: pw } });
  const verify = (email, otpCode, pw = password) => auth('verify-otp', { body: { email, otpCode, password: pw } });
  const recover = email => auth('forgot-password', { body: { email } });
  const reset = (email, otpCode) => auth('reset-password', { body: { email, otpCode, password: newPassword, passwordConfirmation: newPassword } });
  const refresh = cookie => auth('refresh', { method: 'POST', cookie });
  const profile = accessToken => auth('profile/me', { accessToken });
  const otp = (email, index = 0) => eventually(() => smtp.deliveries.filter(m => m.recipient === email)[index]?.data.match(/\b(\d{6})\./)?.[1]);
  const digest = load(path.join(source, 'common/utils/otp.util.ts')).identityDigest;
  const coolDownElapsed = email => sql(`UPDATE public.identity_rate_limits SET window_at=now()-interval '61 seconds' WHERE key=${quote(digest('rate','VERIFY-cooldown',email))}`);
  const pending = email => `public.student_verifications WHERE edu_email=${quote(email)} AND otp_version=1`;

  await t.test('DB denies direct data/RPC to anon/authenticated, service_role is allowed; rate limit atomic', async () => {
    assert.equal(await sql(`SELECT has_table_privilege('anon','public.identity_sessions','SELECT'),
      has_table_privilege('authenticated','public.academic_profiles','SELECT'),
      has_table_privilege('authenticated','public.posts','SELECT'),
      has_function_privilege('anon','public.m1_read_profile(uuid,boolean)','EXECUTE')`), 'f|f|f|f');
    const key = randomUUID();
    const results = await Promise.all(Array.from({ length: 4 }, () => db.rpc('m1_take_limit', { p_key: key, p_seconds: 60, p_max: 1 })));
    assert.equal(results.filter(result => result.data).length, 1);
  });

  await t.test('register, resumption, duplicate, wrong/superseded/reused OTP and current-role app permissions', async () => {
    const email = newEmail();
    const studentCode = `TEST${randomUUID().slice(0, 8)}`;
    assert.equal((await register('m1@sub.hust.edu.vn')).status, 400);
    const created = await register(email.toUpperCase());
    assert.equal(created.status, 202);
    assert.equal('devOtpPreview' in created.payload.data, false);
    const oldOtp = await otp(email);
    assert.equal((await register(email, newPassword)).status, 429);
    assert.equal((await login(email, newPassword)).status, 401);
    const unverified = await login(email);
    assert.equal(unverified.status, 200);
    assert.match(unverified.setCookie, /HttpOnly/);
    assert.match(unverified.setCookie, /SameSite=Lax/);
    assert.equal('refreshToken' in unverified.payload.data, false);
    const accessToken = unverified.payload.data.accessToken;
    assert.equal((await req('/moderation/reports', { accessToken, body: {} })).status, 403);
    assert.equal((await req('/communication/conversations/direct', { accessToken, body: {} })).status, 403);
    assert.equal((await req('/study-groups/synthetic/workspace', { accessToken })).status, 403);
    assert.equal((await auth('profile', { accessToken, method: 'PUT', body: { role: 'ADMIN' } })).status, 400);
    assert.equal((await auth('profile', { accessToken, method: 'PUT', body: { bio: 'Unverified edit', className: 'private', studentCode } })).status, 200);
    const wrong = oldOtp === '000000' ? '000001' : '000000';
    assert.equal((await verify(email, wrong)).status, 400);
    await coolDownElapsed(email);
    assert.equal((await auth('resend-otp', { body: { email } })).status, 202);
    const newOtp = await otp(email, 1);
    assert.notEqual(newOtp, oldOtp);
    assert.equal((await verify(email, oldOtp)).status, 400);
    assert.equal((await verify(email, newOtp, newPassword)).status, 400);
    const completed = await verify(email, newOtp);
    assert.equal(completed.status, 200);
    assert.equal((await verify(email, newOtp)).status, 400);
    assert.equal((await profile(accessToken)).status, 401);
    const verifiedAccess = completed.payload.data.accessToken;
    const userId = completed.payload.data.user.userId;
    assert.equal((await auth(`profile/${userId}`)).status, 401);
    const pub = await auth(`profile/${userId}`, { accessToken: verifiedAccess });
    assert.equal(pub.status, 200);
    for (const key of ['email','anonymousHandle','studentCode','className','updatedAt','password_hash']) assert.equal(key in pub.payload.data, false);
    assert.equal(pub.payload.data.bio, 'Unverified edit');
    assert.equal((await auth(`profile/${userId}`, { method: 'PUT', accessToken: verifiedAccess, body: { fullName: 'Forbidden route' } })).status, 404);
    const privateView = await profile(verifiedAccess);
    assert.equal(privateView.payload.data.studentCode, studentCode);
    assert.equal(privateView.payload.data.className, 'private');
    await coolDownElapsed(email);
    assert.equal((await register(email, newPassword)).status, 202);
    assert.equal((await login(email, newPassword)).status, 401);
    assert.equal(await sql(`SELECT count(*) FROM public.users WHERE email=${quote(email)}`), '1');
    assert.equal((await req('/moderation/reports', { accessToken: verifiedAccess, body: {} })).status, 400);
    await sql(`UPDATE public.users SET role='MODERATOR', is_verified_student=false WHERE id=${quote(userId)}`);
    assert.equal((await req('/moderation/admin/settings/SPAM', { accessToken: verifiedAccess, method: 'PATCH', body: {} })).status, 403);
    assert.equal((await req('/moderation/reports', { accessToken: verifiedAccess, body: {} })).status, 403);
    await sql(`UPDATE public.users SET role='ADMIN' WHERE id=${quote(userId)}`);
    assert.equal((await req('/moderation/admin/settings/SPAM', { accessToken: verifiedAccess, method: 'PATCH', body: {} })).status, 400);
    await sql(`UPDATE public.users SET role='VERIFIED_STUDENT' WHERE id=${quote(userId)}`);
    assert.equal((await req('/moderation/admin/settings/SPAM', { accessToken: verifiedAccess, method: 'PATCH', body: {} })).status, 403);
  });

  await t.test('TTL, failed-attempt lockout, missing mail setup, and controlled SMTP rejection', async () => {
    const email = newEmail();
    assert.equal((await register(email)).status, 202);
    const code = await otp(email);
    await sql(`UPDATE ${pending(email).replace(' WHERE ', " SET expires_at=now()-interval '1 second' WHERE ")}`);
    assert.equal((await verify(email, code)).status, 400);
    await coolDownElapsed(email);
    assert.equal((await auth('resend-otp', { body: { email } })).status, 202);
    const current = await otp(email, 1);
    const wrong = current === '000000' ? '000001' : '000000';
    const attempts = await Promise.all(Array.from({ length: 6 }, () => verify(email, wrong)));
    assert.equal(attempts.every(r => r.status === 400), true);
    assert.equal((await verify(email, current)).status, 400);
    assert.equal(await sql(`SELECT max(attempts) FROM ${pending(email)}`), '5');
    const bounce = newEmail('bounce');
    assert.equal((await register(bounce)).status, 202);
    assert.equal(await eventually(async () => await sql(`SELECT invalidated_at IS NOT NULL FROM ${pending(bounce)}`) === 't'), true);
    assert.equal(smtp.deliveries.some(delivery => delivery.recipient === bounce), false);
    const from = env.mailFrom;
    env.mailFrom = '';
    try { assert.equal((await register(newEmail())).status, 503); } finally { env.mailFrom = from; }
  });

  await t.test('refresh rotation + parallel replay, logout fallback bearer, and suspend/ban revoke old sessions', async () => {
    const email = newEmail();
    assert.equal((await register(email)).status, 202);
    const initial = await login(email);
    const access = initial.payload.data.accessToken;
    assert.equal((await profile(access)).status, 200);
    const jwt = require('jsonwebtoken');
    const { sub, sid } = jwt.decode(access);
    const expired = jwt.sign({ sub, sid }, Buffer.from(env.jwtAccessSecret, 'hex'),
      { expiresIn: -1, issuer: 'campus-social', audience: 'campus-api' });
    assert.equal((await profile(expired)).payload.error.code, 'INVALID_ACCESS_TOKEN');
    const crossSite = await auth('refresh', { method: 'POST', cookie: initial.cookie, origin: 'https://other.invalid' });
    assert.equal(crossSite.status, 403);
    const updated = await refresh(initial.cookie);
    assert.equal(updated.status, 200);
    assert.notEqual(updated.cookie, initial.cookie);
    assert.equal((await refresh(initial.cookie)).status, 401);
    assert.equal((await profile(updated.payload.data.accessToken)).status, 401);
    const parallel = await login(email);
    const rotations = await Promise.all([refresh(parallel.cookie), refresh(parallel.cookie)]);
    assert.deepEqual(rotations.map(r => r.status).sort(), [200, 401]);
    assert.equal((await refresh(rotations.find(r => r.status === 200).cookie)).status, 401);
    const ended = await login(email);
    assert.equal((await auth('logout', { method: 'POST', accessToken: ended.payload.data.accessToken })).status, 200);
    assert.equal((await refresh(ended.cookie)).status, 401);
    const beforeSanction = await login(email);
    for (const state of ['SUSPENDED', 'BANNED']) {
      await sql(`UPDATE public.users SET status=${quote(state)} WHERE email=${quote(email)}`);
      assert.equal((await login(email)).status, 403);
      assert.equal((await profile(beforeSanction.payload.data.accessToken)).status, 403);
      assert.equal((await refresh(beforeSanction.cookie)).status, 401);
    }
    await sql(`UPDATE public.users SET status='ACTIVE' WHERE email=${quote(email)}`);
    assert.equal((await profile(beforeSanction.payload.data.accessToken)).status, 401);
  });

  await t.test('recovery generic result, separate purpose, expiration, parallel single-use, all sessions revoked', async () => {
    const email = newEmail();
    await register(email);
    const verificationCode = await otp(email);
    const before = await login(email);
    const otherSession = await login(email);
    const unknown = await recover(newEmail());
    const known = await recover(email);
    assert.equal(known.status, 202);
    assert.deepEqual(known.payload, unknown.payload);
    const recoveryCode = await otp(email, 1);
    assert.notEqual(verificationCode, recoveryCode);
    assert.equal((await reset(email, verificationCode)).status, 400);
    await sql(`UPDATE public.student_verifications SET expires_at=now()-interval '1 second' WHERE edu_email=${quote(email)} AND purpose='RESET'`);
    assert.equal((await reset(email, recoveryCode)).status, 400);
    await sql(`UPDATE public.identity_rate_limits SET window_at=now()-interval '61 seconds' WHERE key=${quote(digest('rate','RESET-cooldown',email))}`);
    assert.equal((await recover(email)).status, 202);
    const latest = await otp(email, 2);
    assert.notEqual(latest, recoveryCode);
    const results = await Promise.all([reset(email, latest), reset(email, latest)]);
    assert.deepEqual(results.map(r => r.status).sort(), [200, 400]);
    assert.equal((await reset(email, latest)).status, 400);
    assert.equal((await reset(newEmail(), latest)).status, 400);
    assert.equal((await login(email)).status, 401);
    const loggedIn = await login(email, newPassword);
    assert.equal(loggedIn.status, 200);
    assert.equal(loggedIn.payload.data.user.isVerifiedStudent, false);
    assert.equal((await refresh(before.cookie)).status, 401);
    assert.equal((await profile(otherSession.payload.data.accessToken)).status, 401);
  });

  await t.test('profile and skills rollback and anonymous change cooldown under concurrency', async () => {
    const email = newEmail();
    await register(email);
    const code = await otp(email);
    const verified = await verify(email, code);
    const accessToken = verified.payload.data.accessToken;
    const put = body => auth('profile', { method: 'PUT', accessToken, body });
    const skill = { skillName: 'SQL', category: 'TECHNICAL', proficiencyLevel: 'ADVANCED' };
    assert.equal((await put({ bio: 'Original', skills: [skill] })).status, 200);
    assert.equal((await put({ bio: 'Must rollback', skills: [skill, skill] })).status, 400);
    assert.equal((await put({ facultyId: randomUUID() })).status, 400);
    const current = await profile(accessToken);
    assert.equal(current.payload.data.bio, 'Original');
    assert.equal(current.payload.data.skills.length, 1);
    const change = anonymousHandle => auth('anonymous-handle', { method: 'PATCH', accessToken,
      body: { anonymousHandle, anonymousAvatar: 'https://profile.invalid/private' } });
    const changes = await Promise.all([change(`Anon_${randomUUID().slice(0, 12).replace('-', '')}`), change(`Anon_${randomUUID().slice(0, 12).replace('-', '')}`)]);
    assert.deepEqual(changes.map(r => r.status).sort(), [200, 429]);
    assert.equal(changes.find(r => r.status === 200).payload.data.anonymousAvatar, null);
  });
});
