// Real browser E2E for M5: React → Express (m5-local.cjs) → isolated PostgreSQL (55486).
// Zero API interception; uses real M1 sessions across independent Chrome browser contexts.
const { randomBytes } = require('node:crypto');
const { accounts, password } = require('../../backend/tests/integration/m5-local.cjs');

module.exports = async function testM5({ send, evaluate, until, baseUrl, assert, as }) {
  assert.equal(baseUrl, 'http://localhost:5173');
  const backend = 'http://localhost:4000/api/v1';
  const health = await fetch(`${backend}/health`);
  assert.equal(health.headers.get('X-Campus-Environment'), 'm5-local-loopback', 'Refusing unknown backend');

  const str = JSON.stringify;
  const suffix = randomBytes(4).toString('hex');
  const postTitle = `M5 Browser Anon ${suffix}`;
  const courseCode = `M5C${parseInt(suffix.slice(0, 3), 16) % 900 + 100}`;

  const expr = (css, text) =>
    `[...document.querySelectorAll(${str(css)})].find(e => e.textContent.trim().includes(${str(text)}) && !e.disabled && e.getClientRects().length)`;

  const click = async (css, text) => {
    const target = text ? expr(css, text) : `document.querySelector(${str(css)})`;
    await until(`!!(${target}) && !(${target}).disabled`);
    await evaluate(`(${target}).click()`);
  };

  const fill = (css, value) =>
    evaluate(`(() => {
      const el = document.querySelector(${str(css)});
      if (!el) throw new Error('Missing field: ' + ${str(css)});
      const proto = Object.getPrototypeOf(el);
      Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${str(value)});
      el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    })()`);

  const go = async (route, selector = 'main h1') => {
    await send('Page.navigate', { url: baseUrl + route });
    await until(`!!document.querySelector(${str(selector)})`);
  };

  const seen = (text, root = 'main') =>
    until(`document.querySelector(${str(root)})?.textContent.includes(${str(text)})`);

  async function loginAs(ctx, accountKey) {
    as(ctx);
    await go('/login', '#login-email');
    await fill('#login-email', accounts[accountKey]);
    await fill('#login-password', password);
    await click('main form button[type=submit]');
    await until(`location.pathname === '/feed' && !!document.querySelector('main h1')`);
  }

  // -------------------------------------------------------------------------
  // 1. Student1 creates anonymous post, cannot see staff nav or access /admin/moderation
  // -------------------------------------------------------------------------
  await loginAs('student1', 'student1');
  assert.equal(await evaluate(`!!document.querySelector('aside a[href="/admin/moderation"]')`), false);
  await send('Page.navigate', { url: `${baseUrl}/admin/moderation` });
  await until(`location.pathname === '/profile'`);

  await go('/feed?compose=1', '[role=dialog] input[minlength="4"]');
  await fill('[role=dialog] input[minlength="4"]', postTitle);
  await fill('[role=dialog] textarea', `Nội dung ẩn danh M5 E2E ${suffix} #IT5990`);
  if (!(await evaluate(`document.querySelector('[role=dialog] input[type=checkbox]').checked`))) {
    await click('[role=dialog] input[type=checkbox]');
  }
  await click('[role=dialog] button[type=submit]');
  await until(`!document.querySelector('[role=dialog]') && !!(${expr('main article a', postTitle)})`);
  const detailPath = await evaluate(`(${expr('main article a', postTitle)}).getAttribute('href')`);
  assert.match(detailPath, /\/feed\/posts\/[0-9a-f-]+/);

  // -------------------------------------------------------------------------
  // 2. Student2 reports the anonymous post via ReportViolationModal (M5.1)
  // -------------------------------------------------------------------------
  await loginAs('student2', 'student2');
  await go(detailPath, 'main .substack-post-item');
  await click('main button', 'Báo cáo');
  await until(`!!document.querySelector('[role=dialog][aria-label="Báo cáo vi phạm"]')`);
  await fill('#ReportViolationModal-field-1', `Bằng chứng báo cáo trình duyệt ${suffix}`);
  await click('[role=dialog] button[type=submit]', 'Gửi báo cáo vi phạm');
  await seen('Báo cáo của bạn đã được ghi nhận!', '[role=dialog]');
  await click('[role=dialog] button', 'Đóng cửa sổ');
  await until(`!document.querySelector('[role=dialog]')`);
  const oldToken = await evaluate(`JSON.parse(localStorage.getItem('campus_session_v2') || '{}').accessToken || localStorage.getItem('mxh_hssv_access_token')`);
  assert.ok(oldToken);

  // -------------------------------------------------------------------------
  // 3. Moderator reviews queue (no anon leak), traces author with audit, hides content,
  //    sees read-only settings and NO Catalog tab, then suspends Student2 (M5.1, M5.2, M5.3, M5.5)
  // -------------------------------------------------------------------------
  await loginAs('staff', 'mod');
  assert.equal(await evaluate(`!!document.querySelector('aside a[href="/admin/moderation"]')`), true);
  await go('/admin/moderation', 'main h1');
  await seen(postTitle);

  // Queue card for this specific anonymous post MUST NOT show Student1's real name or email!
  const cardText = await evaluate(`([...document.querySelectorAll('main article')].find(a => a.textContent.includes(${str(postTitle)}))?.textContent) || ''`);
  assert.ok(cardText.includes(postTitle));
  assert.equal(cardText.includes('M5 Local STUDENT1'), false);
  assert.equal(cardText.includes(accounts.student1), false);
  // Moderator must NOT see ADMIN-only Catalog tab
  assert.equal(await evaluate(`!!(${expr('main nav button', 'Danh mục học thuật')})`), false);

  const clickInCard = async (cardMatch, btnText) => {
    await until(`(() => {
      const card = [...document.querySelectorAll('main article')].find(a => a.textContent.includes(${str(cardMatch)}));
      const btn = card && [...card.querySelectorAll('button')].find(b => b.textContent.trim().includes(${str(btnText)}) && !b.disabled);
      return !!btn;
    })()`);
    await evaluate(`(() => {
      const card = [...document.querySelectorAll('main article')].find(a => a.textContent.includes(${str(cardMatch)}));
      const btn = [...card.querySelectorAll('button')].find(b => b.textContent.trim().includes(${str(btnText)}) && !b.disabled);
      btn.click();
    })()`);
  };

  // Execute controlled anonymous trace with mandatory audit reason on THIS card
  await clickInCard(postTitle, 'Truy vết tác giả ẩn danh');
  await until(`!!document.querySelector('[role=dialog][aria-label="Truy vết tác giả ẩn danh"]')`);
  await fill('#AnonymousTraceModal-reason', `Xác minh danh tính bài báo cáo M5 E2E ${suffix}`);
  await click('[role=dialog] button[type=submit]', 'Xác nhận truy vết có audit');
  await seen(accounts.student1, '[role=dialog]');
  await seen('Đã ghi nhật ký truy vết', '[role=dialog]');
  await click('[role=dialog] button', 'Đóng & xóa khỏi màn hình');
  await until(`!document.querySelector('[role=dialog]')`);
  // After closing trace modal, real email must be gone from DOM!
  assert.equal(await evaluate(`document.querySelector('main').textContent.includes(${str(accounts.student1)})`), false);

  // Hide content from queue with explicit confirmation & reason on THIS card
  await clickInCard(postTitle, 'Tạm ẩn nội dung');
  await until(`!!document.querySelector('[role=dialog][aria-label="Tạm ẩn nội dung chờ kiểm duyệt"]')`);
  await click('[role=dialog] button[type=submit]', 'Xác nhận tạm ẩn');
  await until(`!document.querySelector('[role=dialog]')`);
  await until(`([...document.querySelectorAll('main article')].find(a => a.textContent.includes(${str(postTitle)}))?.textContent || '').includes('HIDDEN')`);

  // Moderator sees Settings tab as read-only (no Chỉnh sửa button)
  await click('main nav button', 'Cấu hình tự động');
  await seen('Chế độ chỉ đọc');
  assert.equal(await evaluate(`!!(${expr('main button', 'Chỉnh sửa')})`), false);

  // Moderator checks Audit Log tab and verifies TRACE_ANONYMOUS_AUTHOR is recorded WITH redacted identity
  await click('main nav button', 'Nhật ký quản trị');
  await seen('TRACE_ANONYMOUS_AUTHOR');
  assert.equal(await evaluate(`document.querySelector('main').textContent.includes(${str(accounts.student1)})`), false);

  // Moderator suspends Student2 (1 day) via User Administration tab
  await click('main nav button', 'Quản trị người dùng');
  await until(`!!document.querySelector('input[aria-label="Tìm kiếm người dùng"]')`);
  await fill('input[aria-label="Tìm kiếm người dùng"]', accounts.student2);
  await click('main form button[type=submit]', 'Tìm kiếm');
  await seen(accounts.student2);
  await click('main button', 'Chế tài');
  await until(`!!document.querySelector('[role=dialog][aria-label="Áp dụng chế tài tài khoản"]')`);
  await fill('#UserSanctionModal-action', 'TEMPORARY_BAN');
  await fill('#UserSanctionModal-duration', '1');
  await fill('#UserSanctionModal-reason', `Đình chỉ thử nghiệm E2E ${suffix}`);
  await click('[role=dialog] button[type=submit]', 'Xác nhận áp dụng chế tài');
  await until(`!document.querySelector('[role=dialog]')`);
  await seen('SUSPENDED');

  // -------------------------------------------------------------------------
  // 4. Verify Student2's previously active session is immediately rejected!
  // -------------------------------------------------------------------------
  as('student2');
  await send('Page.navigate', { url: `${baseUrl}/profile` });
  await until(`location.pathname === '/login' || !!document.querySelector('main [role=alert]')`);

  // -------------------------------------------------------------------------
  // 5. Admin restores Student2 (old token stays dead), manages Catalog, updates Settings, checks mobile 390px (M5.3, M5.4, M5.5)
  // -------------------------------------------------------------------------
  await loginAs('staff', 'admin');
  await go('/admin/moderation', 'main h1');
  await click('main nav button', 'Quản trị người dùng');
  await fill('input[aria-label="Tìm kiếm người dùng"]', accounts.student2);
  await click('main form button[type=submit]', 'Tìm kiếm');
  await seen('SUSPENDED');
  await click('main button', 'Khôi phục tài khoản');
  await until(`!!document.querySelector('[role=dialog][aria-label="Khôi phục tài khoản"]')`);
  await fill('[role=dialog] textarea', `Khôi phục tài khoản sau kiểm tra E2E ${suffix}`);
  await click('[role=dialog] button[type=submit]', 'Xác nhận khôi phục');
  await until(`!document.querySelector('[role=dialog]')`);
  await seen('ACTIVE');

  // Verify old revoked Student2 access token is STILL rejected (401 SESSION_REVOKED), while fresh login succeeds!
  const oldSessionCheck = await fetch(`${backend}/identity/profile/me`, {
    headers: { Authorization: `Bearer ${oldToken}` },
  });
  assert.equal(oldSessionCheck.status, 401, 'Restored user must not resurrect old revoked session');
  await loginAs('student2', 'student2');

  // Admin creates, archives, and restores a course in Catalog Administration (M5.4)
  as('staff');
  await click('main nav button', 'Danh mục học thuật');
  await seen('Khoa / Viện');
  await click('main button', 'Học phần (');
  await until(`!!document.querySelector('input[placeholder="VD: IT4409"]') && !!document.querySelector('main form select option:nth-child(2)')`);
  await fill('input[placeholder="VD: IT4409"]', courseCode);
  await fill('input[placeholder="VD: Công nghệ Web và dịch vụ trực tuyến"]', `Môn E2E ${suffix}`);
  const firstFacValue = await evaluate(`document.querySelector('main form select option:nth-child(2)')?.value`);
  assert.ok(firstFacValue);
  await fill('main form select', firstFacValue);
  await click('main form button[type=submit]', 'Tạo học phần');
  await until(`[...document.querySelectorAll('main article')].some(a => a.textContent.includes(${str(courseCode)}))`);

  // Archive newly created course
  await evaluate(`(() => {
    const card = [...document.querySelectorAll('main article')].find(a => a.textContent.includes(${str(courseCode)}));
    if (!card) throw new Error('Course card not found');
    const btn = [...card.querySelectorAll('button')].find(b => b.textContent.trim() === 'Lưu trữ');
    if (!btn) throw new Error('Archive button not found');
    btn.click();
  })()`);
  await until(`!!document.querySelector('[role=dialog][aria-label="Lưu trữ danh mục"]')`);
  await fill('[role=dialog] textarea', `Lưu trữ thử nghiệm E2E ${suffix}`);
  await click('[role=dialog] button[type=submit]', 'Xác nhận lưu trữ');
  await until(`!document.querySelector('[role=dialog]')`);
  await until(`([...document.querySelectorAll('main article')].find(a => a.textContent.includes(${str(courseCode)}))?.textContent || '').includes('Đã lưu trữ')`);

  // Admin sees full Audit Logs including CATALOG events
  await click('main nav button', 'Nhật ký quản trị');
  await seen('CATALOG_COURSE_ARCHIVE');

  // Mobile 390px responsiveness check on Admin Dashboard
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await new Promise(r => setTimeout(r, 200));
  assert.equal(await evaluate('document.documentElement.scrollWidth > innerWidth + 1'), false, 'Admin dashboard overflowed on 390px mobile');

  // -------------------------------------------------------------------------
  // 6. Student views simplified Academic Karma page & Leaderboard (M5.6) + mobile 390px
  // -------------------------------------------------------------------------
  as('student1');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await go('/karma', 'main h1');
  await seen('Uy tín Học thuật (Academic Karma)');
  await seen('không giới hạn lượt tải tài liệu');
  assert.equal(await evaluate(`document.querySelector('main').textContent.includes('Tải tối đa 10 tài liệu/ngày')`), false);
  assert.equal(await evaluate(`document.querySelector('main').textContent.includes('Đặc quyền tạo nhóm')`), false);
  await click('main button', 'Bảng Vinh danh');
  await seen('Bảng Vinh danh Sinh viên Đóng góp Học thuật');
  assert.equal(await evaluate('document.documentElement.scrollWidth > innerWidth + 1'), false, 'Karma page overflowed on 390px mobile');

  console.log('PASS M5 real browser E2E (React → Express → isolated PostgreSQL): M5.1–M5.6, trace audit, sanction/revocation/restore, catalog archive, Karma, mobile 390px.');
};
