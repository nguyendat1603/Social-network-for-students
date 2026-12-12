const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createTypeScriptLoader } = require('../../scripts/test-typescript.cjs');

function client(respond) {
  const src = path.join(__dirname, '../src');
  const storage = new Map();
  const calls = [];
  const load = createTypeScriptLoader({
    [path.join(src, 'config/api.config.ts')]: { API_CONFIG: { baseUrl: 'https://api.invalid' } },
    [path.join(src, 'demo/demo.store.ts')]: { isDemoMode: () => false },
  }, {
    localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) },
    atob,
    fetch: async (url, options) => {
      const route = new URL(url).pathname;
      calls.push({ route, options });
      const [status, data, code] = await respond(route, options);
      return { ok: status < 400, status, json: async () => ({
        success: status < 400, data, meta: { page: 1 }, error: code ? { code, message: code } : null,
      }) };
    },
  });
  const session = load(path.join(src, 'services/session.client.ts'));
  const api = load(path.join(src, 'services/api.client.ts'));
  const user = { userId: 'user1', isVerifiedStudent: false };
  session.persistSession({ accessToken: 'old-bearer', user });
  return { ...session, ...api, user, calls, storage };
}

test('expired concurrent reads share one refresh and preserve Dev 2 data/meta and fresh live profile', async () => {
  const h = client((route, options) => route === '/identity/refresh'
    ? [200, { accessToken: 'new-bearer', user: { ...h.user, isVerifiedStudent: true } }]
    : options.headers.Authorization === 'Bearer old-bearer' ? [401, null, 'INVALID_ACCESS_TOKEN'] : [200, ['ok']]);
  const results = await Promise.all([h.apiRequest('/feed'), h.apiRequestWithMeta('/resources')]);
  assert.equal(results[0][0], 'ok');
  assert.equal(results[1].meta.page, 1);
  assert.equal(h.readSession().user.isVerifiedStudent, true);
  const refresh = h.calls.filter(c => c.route === '/identity/refresh');
  assert.equal(refresh.length, 1);
  assert.equal(refresh[0].options.credentials, 'include');
  assert.equal(h.storage.has('mxh_hssv_refresh_token'), false);
});

test('near-expired access refreshes before writes, unexpected request 401 never replays a write', async () => {
  const h = client((route, options) => route === '/identity/refresh'
    ? [200, { accessToken: 'new-bearer', user: h.user }]
    : options.headers.Authorization === 'Bearer new-bearer' ? [200, { saved: true }] : [401, null, 'INVALID_ACCESS_TOKEN']);
  const write = { method: 'POST', body: '{"text":"draft"}' };
  await assert.rejects(h.apiRequest('/send', write), error => error.code === 'RETRY_MANUALLY');
  assert.equal(h.calls.filter(c => c.route === '/send').length, 1);
  h.persistSession({ user: h.user, accessToken: `hdr.${Buffer.from(JSON.stringify({ exp: 1 })).toString('base64url')}.sig` });
  const saved = await h.apiRequest('/send', write);
  assert.equal(saved.saved, true);
  assert.deepEqual(h.calls.slice(-2).map(call => call.route), ['/identity/refresh', '/send']);
});

test('invalid refresh clears the session, with no automatic retry loop', async () => {
  const h = client((route) => route === '/identity/refresh'
    ? [401, null, 'SESSION_REVOKED'] : [401, null, 'INVALID_ACCESS_TOKEN']);
  await assert.rejects(h.apiRequest('/profile'), error => error.code === 'SESSION_REVOKED');
  assert.equal(h.readSession(), null);
  assert.deepEqual(h.calls.map(call => call.route), ['/profile', '/identity/refresh']);
});

test('logout uses cookie and bearer; failure cannot appear as success', async () => {
  let fail = true;
  const h = client(() => fail ? [503, null, 'IDENTITY_UNAVAILABLE'] : [200, { loggedOut: true }]);
  await assert.rejects(h.logoutSession(), error => error.status === 503);
  assert.ok(h.readSession());
  fail = false;
  await h.logoutSession();
  assert.equal(h.readSession(), null);
  assert.equal(h.calls.every(call => call.route === '/identity/logout' && call.options.credentials === 'include'), true);
});

test('email-policy keeps HUST-only check strict while isValidEmail accepts general emails', () => {
  const src = path.join(__dirname, '../src');
  const load = createTypeScriptLoader();
  const { isHustEmail, isValidEmail } = load(path.join(src, 'features/identity/email-policy.ts'));
  assert.equal(isHustEmail('student@hust.edu.vn'), true);
  assert.equal(isHustEmail('student@gmail.com'), false);
  assert.equal(isValidEmail('student@gmail.com'), true);
  assert.equal(isValidEmail('student@sis.hust.edu.vn'), true);
  assert.equal(isValidEmail('not-an-email'), false);
  assert.equal(isValidEmail('bad @gmail.com'), false);
});
