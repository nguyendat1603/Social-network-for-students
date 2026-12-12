// Bounded real-browser M3/M4 smoke against the integrated local fixture.
// React → local Express → isolated PostgreSQL; deliberately no API interception.
const { randomBytes } = require('node:crypto');
const { accounts, password } = require('../../backend/tests/integration/m5-local.cjs');

module.exports = async function integrationLocal({ send, evaluate, until, baseUrl, assert, as }) {
  assert.equal(baseUrl, 'http://localhost:5173');
  const health = await fetch('http://localhost:4000/api/v1/health');
  assert.equal(health.headers.get('X-Campus-Fixture'), 'full-system-loopback',
    'Refusing a backend other than the synthetic local fixture');
  const suffix = randomBytes(4).toString('hex');
  const quote = JSON.stringify;
  const expr = (selector, text) =>
    `[...document.querySelectorAll(${quote(selector)})].find(e => e.textContent.includes(${quote(text)}) && !e.disabled)`;
  const click = async (selector, text) => {
    const target = text ? expr(selector, text) : `document.querySelector(${quote(selector)})`;
    await until(`!!(${target})`);
    await evaluate(`(${target}).click()`);
  };
  const fill = async (selector, value) => evaluate(`(() => {
    const el=document.querySelector(${quote(selector)}); if(!el) throw Error('Missing '+${quote(selector)});
    const p=Object.getPrototypeOf(el);
    Object.getOwnPropertyDescriptor(p,'value').set.call(el,${quote(value)});
    el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}));
  })()`);
  const go = async (route, selector = 'main h1') => {
    await send('Page.navigate', { url: new URL(route, baseUrl).href });
    await until(`!!document.querySelector(${quote(selector)})`);
  };
  const login = async key => {
    as(key === 'student1' ? 'owner' : 'member');
    await go('/login', '#login-email');
    await fill('#login-email', accounts[key]);
    await fill('#login-password', password);
    await click('main form button[type=submit]');
    await until(`location.pathname === '/feed'`);
  };

  // Resource Hub: create URL-first metadata, open detail, vote from the second
  // actual account, and report using the shared M5 dialog.
  await login('student1');
  await go('/resources?code=IT5990');
  await click('main button', 'Chia sẻ Tài liệu mới');
  await until(`!!document.querySelector('[role=dialog][aria-label="Chia sẻ tài liệu"]')`);
  const facultySelector = '[role=dialog] select[id$="-faculty"]';
  const courseSelector = '[role=dialog] select[id$="-course"]';
  const optionValue = (selector, text) => evaluate(`Array.from(document.querySelector(${quote(selector)}).options)
    .find(x=>x.textContent.includes(${quote(text)}))?.value`);
  const facultyValue = await optionValue(facultySelector, 'M5TECH');
  assert.ok(facultyValue);
  await fill(facultySelector, facultyValue);
  await until(`Array.from(document.querySelector(${quote(courseSelector)}).options).some(x=>x.textContent.includes('IT5990'))`);
  await fill(courseSelector, await optionValue(courseSelector, 'IT5990'));
  const title = `Local resource ${suffix}`;
  await fill('[role=dialog] input[id$="-title"]', title);
  await fill('[role=dialog] input[id$="-url"]', 'https://example.invalid/resource.pdf');
  await fill('[role=dialog] input[id$="-filename"]', `resource-${suffix}.pdf`);
  await click('[role=dialog] button[type=submit]', 'Chia sẻ lên Kho Tài liệu');
  try { await until(`!document.querySelector('[role=dialog]')`); }
  catch (err) { throw new Error(`Resource upload did not close: ${await evaluate(`document.querySelector('[role=dialog] [role=alert]')?.textContent || [...document.querySelectorAll('[role=dialog] :invalid')].map(x=>x.id).join(',')`)}`, { cause: err }); }
  await click('main a', title);
  await until(`location.pathname.startsWith('/resources/') && document.querySelector('main h1')?.textContent.includes(${quote(title)})`);
  const docPath = await evaluate('location.pathname');
  assert.match(docPath, /^\/resources\/[0-9a-f-]+$/i);

  await login('student2');
  await go(docPath);
  await click('main button', 'Tin cậy');
  await until(`!!document.querySelector('main h1')`);
  await click('main button', 'Báo cáo');
  await until(`!!document.querySelector('[role=dialog][aria-label="Báo cáo vi phạm"]')`);
  await fill('#ReportViolationModal-field-1', `Synthetic report ${suffix}`);
  await click('[role=dialog] button[type=submit]', 'Gửi báo cáo vi phạm');
  try { await until(`document.querySelector('[role=dialog]')?.textContent.includes('được ghi nhận')`); }
  catch (err) { throw new Error(`Report did not confirm: ${await evaluate(`document.querySelector('[role=dialog] [role=alert]')?.textContent || 'no alert'`)}`, { cause: err }); }

  // M4: create recruiting group, apply from a separate authenticated context,
  // then return as lead and approve before entering the workspace.
  as('owner');
  await go('/study-groups');
  await click('main button', 'Đăng tin Tuyển đồng đội');
  await until(`!!document.querySelector('[role=dialog][aria-label="Tạo nhóm học"]')`);
  await fill('[role=dialog] input[placeholder^="Ví dụ: Nhóm"]', `Local study group ${suffix}`);
  await click('[role=dialog] button[type=submit]', 'Tạo nhóm & Mở tuyển');
  await until(`!document.querySelector('[role=dialog]')`);
  await until(`document.querySelector('main')?.textContent.includes(${quote(`Local study group ${suffix}`)})`);
  const groupHref = await evaluate(`(() => [...document.querySelectorAll('main a')].find(a=>a.textContent.includes('Vào Group Workspace') &&
    a.closest('article')?.textContent.includes(${quote(`Local study group ${suffix}`)}))?.href)()`);
  if (!groupHref) throw new Error('Created group has no navigable detail/workspace link');
  await send('Page.navigate', { url: groupHref });
  await until(`!!document.querySelector('main')`);

  as('member');
  await go('/study-groups');
  await fill('main input[aria-label="Tìm nhóm học"]', `Local study group ${suffix}`);
  await evaluate(`document.querySelector('main input[aria-label="Tìm nhóm học"]').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`);
  await until(`document.querySelector('main')?.textContent.includes(${quote(`Local study group ${suffix}`)})`);
  await click('main button', 'Ứng tuyển vào nhóm');
  await until(`!!document.querySelector('[role=dialog][aria-label="Ứng tuyển nhóm học"]')`);
  await fill('[role=dialog] textarea', `Synthetic application ${suffix}`);
  await click('[role=dialog] button[type=submit]');
  await until(`!document.querySelector('[role=dialog]')`);

  as('owner');
  await go(groupHref);
  await click('main button', 'Thành viên & Duyệt đơn');
  await until(`document.querySelector('main')?.textContent.includes('M5 Local STUDENT2')`);
  await click('main button', 'Duyệt vào nhóm');
  await until(`document.querySelector('main')?.textContent.includes('Thành viên Nhóm Đồ án (2)')`);
  await go(groupHref);
  await until(`location.pathname.includes('/workspace')`);
  await click('main button', 'Tài liệu Nhóm');
  await until(`!!document.querySelector('input[aria-label="Tên tài liệu nhóm"]')`);
  await fill('input[aria-label="Tên tài liệu nhóm"]', `Group note ${suffix}`);
  await fill('input[aria-label="URL tài liệu nhóm"]', 'https://example.invalid/group-note');
  await click('main button', 'Lưu liên kết');
  await until(`document.querySelector('main')?.textContent.includes(${quote(`Group note ${suffix}`)})`);
  await click('main a', 'Mở Phòng Chat Nhóm');
  await until(`!!document.querySelector('[aria-label="Nội dung tin nhắn"]')`);
  const message = `Group conversation ${suffix}`;
  await fill('[aria-label="Nội dung tin nhắn"]', message);
  await click('main button[type=submit]', 'Gửi');
  await until(`document.querySelector('main')?.textContent.includes(${quote(message)})`);
  as('member');
  await go(groupHref);
  await click('main a', 'Mở Phòng Chat Nhóm');
  await until(`document.querySelector('main')?.textContent.includes(${quote(message)})`);
  console.log('PASS integrated local browser E2E: M3 URL resource/detail/vote/report; M4 create/apply/approve/workspace/group document and two-user chat.');
};
