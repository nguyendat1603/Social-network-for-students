// Optional browser smoke test using installed Chrome and Node 22; no extra packages.
// API fixtures and the isolated auth session exist ONLY in this test browser.
// Usage: node tests/campus-shell.browser.cjs http://127.0.0.1:5175
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const baseUrl = process.argv[2] || 'http://127.0.0.1:5175';
const regressions = process.argv[3] === 'regressions';
const m1Ui = process.argv[3] === 'm1-identity';
const m1Inbox = process.argv[3] === 'm1-local-inbox';
const m1Local = m1Inbox || process.argv[3] === 'm1-local-e2e';
const m1Running = m1Local || process.argv[3] === 'm1-running-readonly';
const m2Local = process.argv[3] === 'm2-local-e2e';
const m5Local = process.argv[3] === 'm5-local-e2e';
const integrationLocal = process.argv[3] === 'integration-local-e2e';
const allRoutes = process.argv[3] === 'all-routes' || regressions;
const demoTest = allRoutes || m1Ui || m1Running || m2Local || m5Local || integrationLocal ? undefined : process.argv[3];
const artifacts = path.join(process.env.LOCALAPPDATA, 'Temp', 'opencode', `campus-shell-${Date.now()}-${process.pid}`);
mkdirSync(artifacts, { recursive: true });
const browser = spawn(process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', [
  '--headless=new', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0',
  `--user-data-dir=${path.join(artifacts, 'profile')}`, 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });

async function main() {
  const endpoint = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Chrome startup timed out')), 20000);
    browser.on('error', reject);
    browser.stderr.on('data', data => {
      const match = data.toString().match(/DevTools listening on (ws:\/\/\S+)/);
      if (match) { clearTimeout(timeout); resolve(match[1]); }
    });
  });
  const socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let nextId = 0;
  const pending = new Map();
  let sessionId;
  const load = require('../../scripts/test-typescript.cjs').createTypeScriptLoader();
  const fixtureExports = load(path.join(__dirname, '../src/demo/demo.fixtures.ts'));
  const { sampleCourses } = load(path.join(__dirname, '../src/demo/sample-data.ts'));
  const course = sampleCourses[1];
  const sample = {
    courseCode: course.code, courseId: course.id,
    documentId: fixtureExports.demoRead(`/resources?courseCode=${course.code}`)[0].id,
  };
  const profile = { userId: 'browser-test', fullName: 'Browser QA Student', email: 'qa@sis.hust.edu.vn', role: 'ADMIN', isVerifiedStudent: true, karmaPoints: 10, skills: [], faculty: null, facultyId: null, anonymousHandle: 'qa-student', studentCode: '20260001' };
  const publicId = '0550181a-0000-4000-8000-000000000001';
  let rejectWrites = false;
  let catalogMode = 'normal';
  const exceptions = [];
  const requestUrls = [];
  const networkRequests = [];
  const send = (method, params = {}, session = sessionId) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params, ...(session ? { sessionId: session } : {}) }));
  });
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const task = pending.get(message.id);
      if (task) { pending.delete(message.id); message.error ? task.reject(message.error) : task.resolve(message.result); }
    } else if (message.method === 'Runtime.exceptionThrown') {
      exceptions.push(message.params.exceptionDetails);
    } else if (message.method === 'Network.requestWillBeSent') {
      networkRequests.push(message.params.request);
    } else if (message.method === 'Fetch.requestPaused') {
      const { request, requestId } = message.params;
      const pathname = new URL(request.url).pathname;
      requestUrls.push(request.url);
      let data = [];
      if (pathname.endsWith('/identity/catalog')) data = { faculties: [], courses: [] };
      if (pathname.endsWith('/communication/notifications')) data = { items: [], unreadCount: 2 };
      if (allRoutes) {
        try { data = fixtureExports.demoRead(pathname.replace('/api/v1', '') + new URL(request.url).search); } catch { data = []; }
        if (pathname.endsWith('/identity/profile/me')) data = profile;
      }
      if (m1Ui) {
        if (pathname.endsWith('/identity/register-edu')) data = { email: 'fixture@sis.hust.edu.vn', message: 'Đã nhận yêu cầu OTP fixture.' };
        if (pathname.endsWith('/identity/verify-otp')) data = { user: profile, accessToken: 'browser-m1-only' };
        if (pathname.endsWith('/identity/profile/me')) data = profile;
        if (pathname.endsWith(`/identity/profile/${publicId}`)) {
          data = { userId: publicId, fullName: 'Hồ sơ công khai fixture', bio: 'Giới thiệu fixture', skills: [], isVerifiedStudent: true, karmaPoints: 3 };
        }
        if (pathname.endsWith('/identity/forgot-password')) data = { message: 'Nếu hợp lệ, mã sẽ được gửi.' };
        if (pathname.endsWith('/identity/reset-password')) data = { message: 'Đã đổi mật khẩu fixture.' };
      }
      if (regressions) {
        if (pathname.endsWith('/identity/catalog') && catalogMode === 'empty') data = { faculties: [], courses: [] };
        if (pathname.endsWith('/resources/hierarchy') && catalogMode === 'empty') data = [];
        if (pathname.endsWith('/communication/conversations')) data = ['A','B'].map(id => ({id, type:'DIRECT', created_at:'2026-11-12T08:00:00Z', last_message_at:'2026-11-12T08:00:00Z', participants:[{user_id:'peer-'+id,user:{id:'peer-'+id,full_name:'Peer '+id}}]}));
        if (pathname.endsWith('/A/messages') || pathname.endsWith('/B/messages')) { const id = pathname.split('/').at(-2); data = [{id:'msg-'+id, conversation_id:id, sender_id:'peer-'+id, message_type:'TEXT', content:'Private message '+id, created_at:'2026-11-12T08:00:00Z', sender:{full_name:'Peer '+id}}]; }
      }
      if (pathname.endsWith('/communication/conversations/direct')) data = { id: 'demo-conversation', type: 'DIRECT' };
      const rejected = (regressions && (
        (catalogMode === 'error' && pathname.endsWith('/identity/catalog')) ||
        (catalogMode === 'hierarchy-error' && pathname.endsWith('/resources/hierarchy')) ||
        (catalogMode === 'resource-error' && pathname.endsWith('/resources')) ||
        (catalogMode === 'group-error' && pathname.endsWith('/study-groups'))
      )) || rejectWrites && !['GET', 'OPTIONS'].includes(request.method);
      void send('Fetch.fulfillRequest', {
        requestId, responseCode: rejected ? 500 : 200,
        responseHeaders: [
          { name: 'Content-Type', value: 'application/json' },
          { name: 'Access-Control-Allow-Origin', value: new URL(baseUrl).origin },
          { name: 'Access-Control-Allow-Credentials', value: 'true' },
          { name: 'Access-Control-Allow-Headers', value: 'Content-Type, Authorization, X-Campus-Session' },
          { name: 'Access-Control-Allow-Methods', value: 'GET, POST, PATCH, PUT, DELETE, OPTIONS' },
        ],
        body: Buffer.from(JSON.stringify(rejected ? { success: false, data: null, error: { message: 'QA write rejected' } } : { success: true, data, meta: null, error: null })).toString('base64'),
      }).catch(console.error);
    }
  };
  try {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    sessionId = (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId;
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Network.enable');
    // Fixture modes intercept every API request. Explicit real-local modes do not.
    if (!m1Running && !m2Local && !m5Local && !integrationLocal) await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/v1/*' }] });
    let authScript;
    if (!demoTest && !m1Ui && !m1Running && !m2Local && !m5Local && !integrationLocal) authScript = await send('Page.addScriptToEvaluateOnNewDocument', { source: `
      if (location.origin === new URL(${JSON.stringify(baseUrl)}).origin && !localStorage.getItem('mxh_hssv_access_token')) {
        localStorage.setItem('mxh_hssv_access_token', 'browser-test-only');
        localStorage.setItem('mxh_hssv_user', JSON.stringify({ userId: 'browser-test', fullName: 'Kiểm thử giao diện', role: ${allRoutes ? "'ADMIN'" : "'VERIFIED_STUDENT'"}, isVerifiedStudent: true, karmaPoints: 0, skills: [] }));
      }
    ` });
    const evaluate = async expression => {
      const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
      return result.result.value;
    };
    const until = async expression => {
      for (let i = 0; i < 100; i++) {
        if (await evaluate(expression)) return;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      throw new Error(`Timed out: ${expression}`);
    };
    if (m5Local) {
      const firstSession = sessionId;
      const ctx2 = await send('Target.createBrowserContext', {}, null);
      const ctx3 = await send('Target.createBrowserContext', {}, null);
      try {
        const t2 = await send('Target.createTarget', { url: 'about:blank', browserContextId: ctx2.browserContextId }, null);
        const s2 = (await send('Target.attachToTarget', { targetId: t2.targetId, flatten: true }, null)).sessionId;
        const t3 = await send('Target.createTarget', { url: 'about:blank', browserContextId: ctx3.browserContextId }, null);
        const s3 = (await send('Target.attachToTarget', { targetId: t3.targetId, flatten: true }, null)).sessionId;
        for (const sess of [s2, s3]) {
          for (const domain of ['Page', 'Runtime', 'Network']) await send(`${domain}.enable`, {}, sess);
        }
        await require('./m5-local.browser.cjs')({
          send, evaluate, until, baseUrl, assert,
          as: actor => { sessionId = actor === 'student1' ? firstSession : actor === 'student2' ? s2 : s3; },
        });
        assert.equal(exceptions.length, 0, 'Unexpected browser runtime exceptions in M5 local');
        return;
      } finally {
        await send('Target.disposeBrowserContext', { browserContextId: ctx2.browserContextId }, null);
        await send('Target.disposeBrowserContext', { browserContextId: ctx3.browserContextId }, null);
      }
    }
    if (integrationLocal) {
      const firstSession = sessionId;
      const { browserContextId } = await send('Target.createBrowserContext', {}, null);
      try {
        const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId }, null);
        const other = (await send('Target.attachToTarget', { targetId, flatten: true }, null)).sessionId;
        for (const domain of ['Page', 'Runtime', 'Network']) await send(`${domain}.enable`, {}, other);
        await require('./integration-local.browser.cjs')({
          send, evaluate, until, baseUrl, assert,
          as: actor => { sessionId = actor === 'owner' ? firstSession : other; },
        });
        assert.equal(exceptions.length, 0, 'Unexpected browser runtime exceptions in integrated local E2E');
        return;
      } finally { await send('Target.disposeBrowserContext', { browserContextId }, null); }
    }
    if (m2Local) {
      const firstSession = sessionId;
      const { browserContextId } = await send('Target.createBrowserContext', {}, null);
      try {
        const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId }, null);
        const other = (await send('Target.attachToTarget', { targetId, flatten: true }, null)).sessionId;
        for (const domain of ['Page', 'Runtime', 'Network']) await send(`${domain}.enable`, {}, other);
        await require('./m2-local.browser.cjs')({
          send, evaluate, until, baseUrl, assert,
          as: actor => { sessionId = actor === 'a' ? firstSession : other; },
        });
        assert.equal(exceptions.length, 0, 'Unexpected browser runtime exceptions in M2 local');
        return;
      } finally { await send('Target.disposeBrowserContext', { browserContextId }, null); }
    }
    if (m1Local) {
      await require('./m1-local.browser.cjs')({ send,evaluate,until,baseUrl,assert,inboxOnly:m1Inbox });
      assert.equal(exceptions.length, 0, 'Unexpected browser runtime exceptions in M1 local');
      return;
    }
    if (m1Running) {
      const origin = new URL(baseUrl);
      assert.equal(origin.hostname, 'localhost', 'Real-backend browser smoke is local only');
      await send('Page.navigate', { url: `${baseUrl}/profile/${publicId}` });
      await until(`location.pathname === '/login' && !!document.getElementById('login-email')`);
      const result = await evaluate(`(async () => {
        const { API_CONFIG } = await import('/src/config/api.config.ts');
        if (API_CONFIG.baseUrl !== 'http://localhost:4000/api/v1') throw new Error('Unexpected API host');
        const [health, member, csrf] = await Promise.all([
          fetch(API_CONFIG.baseUrl + '/health'),
          fetch(API_CONFIG.baseUrl + '/identity/profile/${publicId}'),
          fetch(API_CONFIG.baseUrl + '/identity/refresh', { method: 'POST', credentials: 'include' }),
        ]);
        return [health.status, member.status, member.headers.get('cache-control'), csrf.status];
      })()`);
      assert.deepEqual(result, [200, 401, 'private, no-store', 403]);
      assert.equal(exceptions.length, 0, JSON.stringify(exceptions));
      console.log('PASS real browser → local Express (no fixtures): health, member-profile auth, no-store, CSRF; no Supabase write');
      return;
    }
    if (m1Ui) {
      const fill = (id, value) => evaluate(`(() => {
        const el = document.getElementById(${JSON.stringify(id)});
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${JSON.stringify(value)});
        el.dispatchEvent(new Event('input', {bubbles:true}));
      })()`);
      const go = async (route, selector) => {
        await send('Page.navigate', { url: baseUrl + route });
        await until(`!!document.querySelector(${JSON.stringify(selector)})`);
      };
      await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
      await go('/register-edu', '#register-email');
      assert.equal(await evaluate(`document.querySelectorAll('main form input').length`), 4);
      await fill('register-name', 'Fixture Student');
      await fill('register-email', 'fixture@sub.hust.edu.vn');
      await fill('register-password', 'fixture-password');
      await fill('register-confirm', 'fixture-password');
      await evaluate(`document.querySelector('main form button').click()`);
      await until(`document.querySelector('[role=alert]')?.textContent.includes('hust.edu.vn')`);
      assert.equal(requestUrls.some(url => url.endsWith('/identity/register-edu')), false);
      await fill('register-email', 'fixture@sis.hust.edu.vn');
      await evaluate(`document.querySelector('main form button').click()`);
      await until(`location.pathname === '/verify-otp' && !!document.querySelector('#verify-password')`);
      assert.equal(await evaluate(`document.querySelector('#verify-email').value`), 'fixture@sis.hust.edu.vn');
      await fill('verify-otp', '123456');
      await fill('verify-password', 'fixture-password');
      await evaluate(`document.querySelector('main form button[type=submit]').click()`);
      await until(`location.pathname === '/profile' && document.querySelector('main')?.textContent.includes('Browser QA Student')`);
      assert.equal(await evaluate(`document.querySelector('main').textContent.includes('20260001')`), true);
      await go(`/profile/${publicId}`, 'main h1');
      await until(`document.querySelector('main h1')?.textContent.includes('Hồ sơ công khai fixture')`);
      assert.equal(await evaluate(`document.querySelector('main').textContent.includes('20260001')`), false);
      assert.equal(await evaluate(`!!document.querySelector('main [data-start-direct-message]')`), true);
      await go('/forgot-password', '#recovery-email');
      await fill('recovery-email', 'fixture@sis.hust.edu.vn');
      await evaluate(`document.querySelector('main form button').click()`);
      await until(`!!document.querySelector('#recovery-code')`);
      await fill('recovery-code', '123456');
      await fill('recovery-password', 'fixture-new-password');
      await fill('recovery-confirm', 'fixture-new-password');
      await evaluate(`document.querySelectorAll('main form button')[1].click()`);
      await until(`location.pathname === '/login' && document.querySelector('[role=status]')?.textContent.includes('Đã đổi mật khẩu')`);
      assert.equal(await evaluate(`document.documentElement.scrollWidth > innerWidth + 1`), false);
      assert.equal(exceptions.length, 0, JSON.stringify(exceptions));
      console.log('PASS M1 fixture screens: invalid domain, register → verify → own/public profile → recovery');
      return;
    }
    if (regressions) {
      await require('./campus-ux-regressions.browser.cjs')({ send, evaluate, until, baseUrl, assert, artifacts, sample, setCatalogMode: value => { catalogMode = value; } });
      assert.equal(exceptions.length, 0, JSON.stringify(exceptions));
      return;
    }
    if (allRoutes) {
      const routes = ['/feed', '/courses', '/feed/department', `/feed/course?code=${sample.courseCode}`, '/feed/posts/demo-post', '/course-reviews', `/course-reviews/${sample.courseCode}`, `/course-reviews/forum?courseCode=${sample.courseCode}`, `/resources?code=${sample.courseCode}`, '/resources/demo-document', `/study-groups?code=${sample.courseCode}`, '/study-groups/demo-group/workspace', '/marketplace', '/marketplace/housing/old-link', '/messenger?convId=demo-conversation', '/notifications', '/karma', '/profile', '/admin/moderation', '/login', '/register-edu', '/verify-otp'];
      for (const width of [1440, 390]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 950, deviceScaleFactor: 1, mobile: width < 810 });
        for (let index = 0; index < routes.length; index++) {
          const route = routes[index];
          await send('Page.navigate', { url: baseUrl + route });
          await until(`!!document.querySelector('h1,h2')`);
          await new Promise(resolve => setTimeout(resolve, 300));
          assert.equal(await evaluate(`location.pathname`), route.split('?')[0]);
          assert.equal(await evaluate(`document.documentElement.scrollWidth > innerWidth + 1`), false, `Overflow ${route} ${width}`);
          const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
          writeFileSync(path.join(artifacts, `route-${index}-${width}.png`), Buffer.from(data, 'base64'));
          assert.ok(await evaluate(`document.querySelector('main,.campus-auth')?.getBoundingClientRect().width > 0`), route);
          if (route.startsWith('/marketplace')) {
            assert.equal(await evaluate(`document.querySelector('main').textContent.includes('Tính năng đã ngừng hỗ trợ')`), true);
          }
          assert.equal(await evaluate(`!!document.querySelector('aside a[href^="/marketplace"]')`), false);
          console.log(`PASS route ${width}px ${route}`);
        }
      }
      assert.equal(requestUrls.some(url => new URL(url).pathname.startsWith('/api/v1/marketplace')), false, 'Retired pages must not fetch listings');
      // Cross-page course scope and keyboard dialog regression.
      await send('Page.navigate', { url: baseUrl + `/feed/course?code=${sample.courseCode}` });
      await until(`!!document.querySelector('nav[data-campus-course-tabs]')`);
      assert.equal(await evaluate(`document.querySelector('nav[data-campus-course-tabs] a[aria-current="page"]').textContent`), 'Thảo luận');
      assert.equal(await evaluate(`(() => { const tabs = Array.from(document.querySelectorAll('nav[data-campus-course-tabs] a')); return tabs.length === 5 && tabs.every(tab => tab.getAttribute('href').includes(${JSON.stringify(sample.courseCode)})); })()`), true);
      await evaluate(`Array.from(document.querySelectorAll('nav[data-campus-course-tabs] a')).find(a => a.getAttribute('href').includes('/resources')).click()`);
      await until(`location.pathname === '/resources' && location.search.includes(${JSON.stringify(sample.courseCode)})`);
      await send('Page.navigate', { url: baseUrl + '/study-groups/demo-group/workspace' });
      await until(`Array.from(document.querySelectorAll('main button')).some(b => b.textContent.includes('Thành viên'))`);
      await evaluate(`Array.from(document.querySelectorAll('main button')).find(b => b.textContent.includes('Thành viên')).click()`);
      await until(`!!document.querySelector('[data-start-direct-message]')`);
      rejectWrites = true;
      await evaluate(`document.querySelector('[data-start-direct-message]').click()`);
      await until(`document.querySelector('[role="alert"]')?.textContent.includes('QA write rejected')`);
      assert.equal(await evaluate(`location.pathname`), '/study-groups/demo-group/workspace');
      await until(`!document.querySelector('[data-start-direct-message]').disabled`);
      rejectWrites = false;
      await evaluate(`document.querySelector('[data-start-direct-message]').click()`);
      await until(`location.pathname === '/messenger' && location.search === '?convId=demo-conversation'`);
      assert.ok(requestUrls.some(url => url.endsWith('/communication/conversations/direct')));
      console.log('PASS academic member DM handles failure/retry through existing REST service');
      await send('Page.navigate', { url: baseUrl + '/feed' });
      await until(`!!document.querySelector('button[data-campus-ask]')`);
      await evaluate(`document.querySelector('button[data-campus-ask]').focus(); document.querySelector('button[data-campus-ask]').click()`);
      await until(`!!document.querySelector('[role="dialog"]')`);
      assert.equal(await evaluate(`document.querySelector('[role="dialog"]').contains(document.activeElement)`), true);
      await evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
      await until(`!document.querySelector('[role="dialog"]')`);
      assert.equal(await evaluate(`document.activeElement.hasAttribute('data-campus-ask')`), true);
      // Existing API integration: a failed send must retain the draft and show no fake success.
      await send('Page.navigate', { url: baseUrl + '/messenger?convId=demo-conversation' });
      await until(`!!document.querySelector('main form input')`);
      rejectWrites = true;
      await evaluate(`(() => { const input = document.querySelector('main form input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'QA retained draft'); input.dispatchEvent(new Event('input', { bubbles: true })); })()`);
      await evaluate(`document.querySelector('main form').requestSubmit()`);
      await until(`document.querySelector('[role="alert"]')?.textContent.includes('QA write rejected')`);
      assert.equal(await evaluate(`document.querySelector('main form input').value`), 'QA retained draft');
      rejectWrites = false;
      await send('Page.navigate', { url: baseUrl + '/oauth/callback' });
      await until(`location.pathname === '/profile'`);
      await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: authScript.identifier });
      await evaluate(`localStorage.clear()`);
      await send('Page.navigate', { url: baseUrl + '/login' });
      await until(`!!document.querySelector('#login-email')`);
      await evaluate(`localStorage.clear()`);
      await send('Page.navigate', { url: baseUrl + '/oauth/callback' });
      await until(`!!document.querySelector('.campus-auth')`);
      assert.equal(await evaluate(`localStorage.getItem('mxh_hssv_access_token')`), null);
      for (const width of [1440, 390]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 950, deviceScaleFactor: 1, mobile: width < 810 });
        assert.equal(await evaluate(`document.documentElement.scrollWidth > innerWidth + 1`), false);
        const { data } = await send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(path.join(artifacts, `sso-${width}.png`), Buffer.from(data, 'base64'));
      }
      console.log('PASS course scope, modal focus/Escape, failed message draft, SSO callback');
      assert.equal(exceptions.length, 0, JSON.stringify(exceptions));
      console.log(`Screenshots: ${artifacts}`);
      return;
    }
    if (demoTest) {
      await send('Page.navigate', { url: `${baseUrl}/login` });
      await until(`!!document.querySelector('#login-email')`);
      const setLogin = async password => evaluate(`(() => {
        for (const [id, value] of [['login-email', 'gakusei'], ['login-password', ${JSON.stringify(password)}]]) {
          const input = document.getElementById(id);
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
          input.dispatchEvent(new Event('input', { bubbles: true }));
        }
      })()`);
      await setLogin('1111');
      await evaluate(`document.querySelector('#login-email').closest('form').requestSubmit()`);
      await until(`!!document.querySelector('[role=alert]')`);
      assert.equal(await evaluate(`sessionStorage.getItem('campus_dev_demo')`), null);
      // The landing page loads the registration catalog before demo is active.
      const demoRequestStart = networkRequests.length;
      await setLogin('4444');
      await evaluate(`document.querySelector('#login-email').closest('form').requestSubmit()`);
      await until(`location.pathname === '/feed' && !!document.querySelector('#campus-main article')`);
      assert.equal(await evaluate(`localStorage.getItem('mxh_hssv_access_token')`), null);
      assert.equal(await evaluate(`localStorage.getItem('mxh_hssv_user')`), null);
      await until(`!!document.querySelector('button[aria-label="Upvote bài viết"]:disabled')`);
      console.log('PASS incorrect code rejected; 4444 enters demo with no real auth session');
      const screens = ['/feed/posts/demo-post', '/courses', '/feed/department', `/feed/course?code=${sample.courseCode}`, '/course-reviews', `/course-reviews/${sample.courseCode}`, `/course-reviews/forum?courseCode=${sample.courseCode}`, '/resources', '/resources/demo-document', '/study-groups', '/study-groups/demo-group/workspace', '/marketplace', '/marketplace/housing', '/messenger?convId=demo-conversation', '/notifications', '/karma'];
      for (const route of screens) {
        await send('Page.navigate', { url: `${baseUrl}${route}` });
        await until(route.includes('/posts/') ? `!!document.querySelector('main article')` : route.startsWith('/messenger') ? `document.querySelector('main')?.textContent.includes('Đây là tin nhắn minh họa')` : `!!document.querySelector('main h1')`);
        console.log(`PASS demo screen ${route}`);
      }
      for (const route of ['/profile', '/admin/moderation']) {
        await send('Page.navigate', { url: `${baseUrl}${route}` });
        await until(`document.querySelector('main')?.textContent.includes('Trang này cần đăng nhập thật')`);
        console.log(`PASS demo restricts ${route}`);
      }
      if (demoTest !== 'demo-prod') {
        const writeResult = await evaluate(`(async () => {
        const { apiRequest } = await import('/src/services/api.client.ts');
        try { await apiRequest('/feed/posts', { method: 'POST', body: '{}' }); return 'unexpected-success'; }
        catch (error) { return error.message; }
      })()`);
        assert.match(writeResult, /đăng nhập thật/);
      }
      assert.equal(networkRequests.slice(demoRequestStart).filter(request => /\/api\/v1\//.test(request.url)).length, 0, 'Demo must never contact backend');
      await send('Page.navigate', { url: `${baseUrl}/feed` });
      await until(`!!document.querySelector('summary[aria-label="Tài khoản và chế độ ẩn danh"]')`);
      await evaluate(`document.querySelector('summary[aria-label="Tài khoản và chế độ ẩn danh"]').click()`);
      await evaluate(`Array.from(document.querySelectorAll('details button')).find(b => b.textContent === 'Đăng xuất').click()`);
      await until(`location.pathname === '/login' && !!document.querySelector('#login-email')`);
      assert.equal(await evaluate(`sessionStorage.getItem('campus_dev_demo')`), null);
      console.log('PASS demo persists across navigation; writes blocked; zero backend requests; exit returns to login');
      assert.equal(exceptions.length, 0, JSON.stringify(exceptions));
      return;
    }
    await send('Page.navigate', { url: `${baseUrl}/feed` });
    await until(`!!document.querySelector('#campus-main section[aria-label="Điều hướng và lọc bản tin"]')`);
    await until(`document.querySelector('header').textContent.includes('2')`);
    const expected = ['/feed', '/courses', '/resources', '/study-groups', '/feed/department', '/messenger', '/notifications', '/karma', '/profile'];
    const hrefs = await evaluate(`Array.from(document.querySelectorAll('aside[aria-label="Điều hướng chính"] a'), a => a.getAttribute('href'))`);
    expected.forEach(href => assert.ok(hrefs.includes(href), href));
    assert.ok(!hrefs.includes('/admin/moderation'), 'Student must not see admin entry');
    for (const width of [1440, 1330, 1120, 811, 810, 540, 390, 320]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
      const state = await evaluate(`(() => {
        const visible = selector => getComputedStyle(document.querySelector(selector)).display !== 'none';
        return { overflow: document.documentElement.scrollWidth > innerWidth, sidebar: visible('aside[aria-label="Điều hướng chính"]'), mobile: visible('nav[aria-label="Điều hướng điện thoại"]'), rail: !!document.querySelector('aside[aria-label="Thông tin liên quan"]') };
      })()`);
      assert.equal(state.overflow, false, `Horizontal overflow at ${width}px`);
      assert.equal(state.sidebar, width > 810, `Sidebar at ${width}px`);
      assert.equal(state.mobile, width <= 810, `Mobile nav at ${width}px`);
      // UX v2 uses grouped navigation and a single content column, not the old context rail.
      assert.equal(state.rail, false, `Obsolete context rail at ${width}px`);
      if (width === 1440 || width === 390) {
        const { data } = await send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(path.join(artifacts, `feed-${width}.png`), Buffer.from(data, 'base64'));
      }
      console.log(`PASS responsive ${width}px`);
    }
    await evaluate(`document.querySelector('[aria-controls="campus-mobile-explore"]').click()`);
    await until(`!!document.querySelector('#campus-mobile-explore')`);
    const mobileHrefs = await evaluate(`Array.from(document.querySelectorAll('#campus-mobile-explore a'), a => a.getAttribute('href'))`);
    expected.slice(4).forEach(href => assert.ok(mobileHrefs.includes(href), href));
    await evaluate(`document.querySelector('#campus-mobile-explore').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    await until(`!document.querySelector('#campus-mobile-explore')`);
    assert.equal(await evaluate(`document.activeElement.getAttribute('aria-controls')`), 'campus-mobile-explore');
    await evaluate(`document.querySelector('summary[aria-label="Tài khoản và chế độ ẩn danh"]').click()`);
    await evaluate(`Array.from(document.querySelectorAll('details button')).find(b => b.textContent.includes('eal identity')).click()`);
    await until(`document.querySelector('details[open]').textContent.includes('nonymous:')`);
    await evaluate(`document.querySelector('details').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    await evaluate(`document.querySelector('button[aria-label="Đặt câu hỏi"]').click()`);
    await until(`Array.from(document.querySelectorAll('h3')).some(h => h.textContent.includes('Đăng bài viết'))`);
    await evaluate(`Array.from(document.querySelectorAll('form button')).find(b => b.textContent.trim() === '✕').click()`);
    console.log('PASS mobile secondary navigation, Escape/focus restoration, anonymous mode, notification badge');
    console.log('PASS header action opens the existing feed composer');
    await evaluate(`document.querySelector('a[href="/resources"]').click()`);
    await until(`location.pathname === '/resources' && !!document.querySelector('#campus-main')`);
    assert.ok(await evaluate(`!!document.querySelector('main')`));
    console.log('PASS navigation to existing /resources with campus layout');
    await evaluate(`localStorage.setItem('mxh_hssv_user', JSON.stringify({ ...JSON.parse(localStorage.getItem('mxh_hssv_user')), role: 'ADMIN' }))`);
    await send('Page.navigate', { url: `${baseUrl}/feed` });
    await until(`!!document.querySelector('aside a[href="/admin/moderation"]')`);
    await evaluate(`document.querySelector('summary[aria-label="Tài khoản và chế độ ẩn danh"]').click()`);
    await evaluate(`Array.from(document.querySelectorAll('details button')).find(b => b.textContent === 'Đăng xuất').click()`);
    await until(`location.pathname === '/login'`);
    assert.equal(await evaluate(`localStorage.getItem('mxh_hssv_access_token')`), null);
    console.log('PASS admin navigation visibility and existing logout flow');
    assert.ok(requestUrls.some(url => url.includes('/feed')));
    assert.equal(exceptions.length, 0, JSON.stringify(exceptions));
    console.log(`Screenshots: ${artifacts}`);
  } finally {
    await send('Browser.close', {}, undefined).catch(() => {});
    socket.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => browser.kill());
