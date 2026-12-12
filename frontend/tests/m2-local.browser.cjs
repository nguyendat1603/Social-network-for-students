// Real browser → Express fixture entrypoint → local PostgreSQL. No intercepted responses or synthetic JWT.
const { randomBytes } = require('node:crypto');
const { accounts, password } = require('../../backend/tests/integration/m2-local.cjs');

module.exports = async function testM2({ send, evaluate, until, baseUrl, assert, as }) {
  assert.equal(baseUrl, 'http://localhost:5173');
  const backend = 'http://localhost:4000/api/v1';
  const health = await fetch(`${backend}/health`);
  assert.ok(health.headers.get('X-Campus-Environment') === 'm2-local-loopback' ||
    health.headers.get('X-Campus-Fixture') === 'full-system-loopback', 'Refusing unknown backend');
  const str = JSON.stringify;
  const suffix = randomBytes(4).toString('hex');
  const title = `M2 Browser ${suffix}`;
  const question = `/course-reviews/forum?courseCode=IT2990`;
  const discussion = `/feed/course?code=IT2990`;
  const expression = (css, text) => `[...document.querySelectorAll(${str(css)})].find(e=>e.textContent.trim().includes(${str(text)}) && !e.disabled && e.getClientRects().length)`;
  const click = async (css, text) => {
    const target = text ? expression(css,text) : `document.querySelector(${str(css)})`;
    await until(`!!(${target}) && !(${target}).disabled`);
    await evaluate(`(${target}).click()`);
  };
  const fill = (css,value) => evaluate(`(() => {
    const element=document.querySelector(${str(css)});
    if (!element) throw new Error('Missing field: '+${str(css)});
    const prototype=Object.getPrototypeOf(element);
    Object.getOwnPropertyDescriptor(prototype,'value').set.call(element,${str(value)});
    element.dispatchEvent(new Event(element.tagName==='SELECT'?'change':'input',{bubbles:true}));
  })()`);
  const go = async (route,selector='main h1') => {
    await send('Page.navigate',{url:baseUrl+route});
    await until(`!!document.querySelector(${str(selector)})`);
  };
  const seen = text => until(`document.querySelector('main')?.textContent.includes(${str(text)})`);
  async function login(actor) {
    as(actor);
    await go('/login','#login-email');
    assert.equal(await evaluate(`(async()=> (await import('/src/config/api.config.ts')).API_CONFIG.baseUrl === '${backend}')()`),true);
    await fill('#login-email',accounts[actor]);
    await fill('#login-password',password);
    await click('main form button[type=submit]');
    await until(`location.pathname === '/feed' && !!document.querySelector('main h1')`);
  }

  await login('a');
  await go('/feed?compose=1','[role=dialog] input[minlength="4"]');
  await fill('[role=dialog] input[minlength="4"]',title);
  await fill('[role=dialog] textarea',`Dữ liệu trình duyệt ${suffix} #IT2990`);
  if (!(await evaluate(`document.querySelector('[role=dialog] input[type=checkbox]').checked`))) {
    await click('[role=dialog] input[type=checkbox]');
  }
  await click('[role=dialog] button[type=submit]');
  await until(`!document.querySelector('[role=dialog]') && !!(${expression('main article a',title)})`);
  const detail = await evaluate(`(${expression('main article a',title)}).getAttribute('href')`);
  assert.match(detail,/\/feed\/posts\/[0-9a-f-]+/);
  await go(question,'main h1');
  await fill('input[aria-label="Từ khóa"]',suffix);
  await seen(title);
  await go(discussion,'main h1');
  await seen('M2 Local — Thảo luận chung');
  assert.equal(await evaluate(`document.querySelector('main').textContent.includes(${str(title)})`),false,'Question must not appear in Discussion');
  await until(`!!(${expression('main button','Theo dõi học phần')}) || !!(${expression('main button','Bỏ theo dõi')})`);
  if (await evaluate(`!!(${expression('main button','Bỏ theo dõi')})`)) await click('main button','Bỏ theo dõi');
  await click('main button','Theo dõi học phần');
  await until(`!!(${expression('main button','Bỏ theo dõi')})`);
  await go('/courses');
  await until(`document.querySelector('[aria-label="Học phần đang theo dõi"] a')?.textContent.includes('IT2990')`);

  await login('b');
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await go(`${detail}?code=IT2990`,'main .substack-post-item');
  assert.equal(await evaluate(`!!(${expression('main button','Sửa bài')})`),false);
  assert.equal(await evaluate(`document.querySelector('main .substack-post-item').textContent.includes('M2 Local A')`),false);
  await click('main button[aria-label="Upvote bài viết"]');
  await until(`document.querySelector('main button[aria-label="Upvote bài viết"]').getAttribute('aria-pressed')==='true'`);
  await go(detail,'main button[aria-label="Upvote bài viết"]');
  await until(`document.querySelector('main button[aria-label="Upvote bài viết"]').getAttribute('aria-pressed')==='true'`);
  await click('main button[aria-label="Đề cử hữu ích"]');
  await until(`document.querySelector('main button[aria-label="Đề cử hữu ích"]').getAttribute('aria-pressed')==='true'`);
  await click('main button[aria-label="Đề cử hữu ích"]');
  await until(`document.querySelector('main button[aria-label="Đề cử hữu ích"]').getAttribute('aria-pressed')==='false'`);
  await fill('main form textarea',`B trả lời câu hỏi ${suffix}`);
  await click('main form button[type=submit]','Gửi Bình luận');
  await seen(`B trả lời câu hỏi ${suffix}`);
  await click('main button','↩ Trả lời');
  await fill('textarea[aria-label="Nội dung phản hồi"]',`Phản hồi lồng ${suffix}`);
  await click('main form button[type=submit]','Gửi phản hồi');
  await seen(`Phản hồi lồng ${suffix}`);
  assert.equal(await evaluate('document.documentElement.scrollWidth > innerWidth+1'),false);
  await go('/courses');
  await seen('Bạn chưa theo dõi học phần nào.');

  as('a');
  await go(detail,'main .substack-post-item');
  await click('main button','✓ Chọn làm Câu trả lời đúng');
  await until(`!!(${expression('main button','Bỏ câu trả lời đúng')})`);
  await click('main button','Bỏ câu trả lời đúng');
  await until(`!!(${expression('main button','✓ Chọn làm Câu trả lời đúng')})`);
  await click('main button','Sửa bài');
  await until(`!!document.querySelector('[role=dialog][aria-label="Sửa bài viết"]')`);
  await fill('[role=dialog] input[minlength="4"]',`${title} edited`);
  await click('[role=dialog] button','Thêm liên kết tệp');
  await fill('[role=dialog] input[maxlength="255"]:not([minlength])','Academic URL');
  await fill('[role=dialog] input[type=url]','https://docs.invalid/m2-browser');
  await click('[role=dialog] button[type=submit]');
  await seen(`${title} edited`);
  await seen('Academic URL');
  await click('main button','Gỡ bài');
  await click('[role=dialog] button','Xác nhận gỡ bài');
  await until(`!location.pathname.startsWith('/feed/posts/')`);
  as('b');
  await go(detail,'main [role=alert]');
  await seen('Không tìm thấy bài viết.');

  await go('/course-reviews/IT2990');
  await click('main button','Viết đánh giá');
  assert.equal(await evaluate(`document.querySelector('[role=dialog] input[type=checkbox]').checked`),true);
  await click('[role=dialog] input[type=checkbox]');
  await fill('#WriteAnonymousReviewModal-field-5',`M2 browser review ${suffix} nhiều tiêu chí.`);
  const semester = await evaluate(`(async()=>{
    const { courseReviewService } = await import('/src/services/course-review.service.ts');
    const { reviews } = await courseReviewService.getCourseReviewDetail('IT2990');
    const taken = new Set(reviews.map(r=>r.semester));
    return Array.from({length:100},(_,i)=>(2100+i)+'.2').find(s=>!taken.has(s));
  })()`);
  assert.ok(semester);
  await fill('input[placeholder="2025.1"]',semester);
  await click('[role=dialog] button[type=submit]');
  await until(`!document.querySelector('[role=dialog]')`);
  await seen(`M2 browser review ${suffix}`);
  assert.equal(await evaluate(`!!(${expression('main article a, main div a','M2 Local B')})`),true);
  await seen('Tài liệu đọc');
  assert.equal(await evaluate('document.documentElement.scrollWidth > innerWidth+1'),false);

  // Duplicate review conflict (409) shows error in modal and preserves draft.
  await click('main button','Viết đánh giá');
  await until(`!!document.querySelector('[role=dialog] #WriteAnonymousReviewModal-field-5')`);
  await fill('input[placeholder="2025.1"]',semester);
  await fill('#WriteAnonymousReviewModal-field-5',`Duplicate review draft ${suffix} kept.`);
  await click('[role=dialog] button[type=submit]');
  await until(`!!document.querySelector('[role=dialog] [role=alert]')`);
  assert.equal(await evaluate(`document.querySelector('#WriteAnonymousReviewModal-field-5').value`),`Duplicate review draft ${suffix} kept.`);
  await click('[role=dialog] button','Hủy');
  await until(`!document.querySelector('[role=dialog]')`);

  // Invalid / blank courseCode error + retry states (never broaden to all courses or show empty state).
  await go('/feed/course?code=ZZ9999','main [role=alert]');
  await seen('Không tìm thấy học phần.');
  assert.equal(await evaluate(`document.querySelector('main').textContent.includes('Chưa có bài thảo luận')`),false);
  await click('main [role=alert] button','Thử lại');
  await until(`!!document.querySelector('main [role=alert]')`);
  await go('/feed/course?code=','main [role=alert]');
  assert.equal(await evaluate(`document.querySelector('main').textContent.includes('Chưa có bài thảo luận')`),false);

  // Pagination beyond 20 results + empty search state on Q&A forum (with cleanup of synthetic batch).
  as('a');
  await go(question,'main h1');
  const pageTag = `pg${suffix}`;
  const createdIds = await evaluate(`(async()=>{
    const { identityService } = await import('/src/services/identity.service.ts');
    const { feedService } = await import('/src/services/feed.service.ts');
    const catalog = await identityService.getCatalog();
    const course = catalog.courses.find(c=>c.code==='IT2990');
    const ids = [];
    for (let i=1;i<=21;i++) {
      const p = await feedService.createPost({
        feedScope:'COURSE', courseId:course.id, postType:'QUESTION', isAnonymous:false,
        title:'M2 '+${str(pageTag)}+' item '+String(i).padStart(2,'0'),
        contentBody:'Nội dung kiểm thử phân trang '+${str(pageTag)}+' mục '+i,
      });
      ids.push(p.id);
    }
    return ids;
  })()`);
  try {
    assert.equal(createdIds.length,21);
    await fill('input[aria-label="Từ khóa"]',pageTag);
    await until(`document.querySelectorAll('main article').length === 20 && !!(${expression('main button','Tải thêm bài viết')})`);
    const page1Hrefs = await evaluate(`[...document.querySelectorAll('main article')].map(a=>a.querySelector('a[href^="/feed/posts/"]')?.getAttribute('href'))`);
    assert.equal(page1Hrefs.length,20);
    assert.equal(new Set(page1Hrefs).size,20);
    await click('main button','Tải thêm bài viết');
    await until(`document.querySelectorAll('main article').length === 21 && document.querySelector('main')?.textContent.includes('Trang 2')`);
    assert.equal(await evaluate(`!!(${expression('main button','Tải thêm bài viết')})`),false);
    const page2Hrefs = await evaluate(`[...document.querySelectorAll('main article')].map(a=>a.querySelector('a[href^="/feed/posts/"]')?.getAttribute('href'))`);
    assert.equal(page2Hrefs.length,21);
    assert.equal(new Set(page2Hrefs).size,21,'Loaded page 2 must not duplicate any post ID');
    await fill('input[aria-label="Từ khóa"]',`nomatch-${pageTag}`);
    await seen('Không tìm thấy câu hỏi nào khớp bộ lọc.');
    assert.equal(await evaluate(`!!document.querySelector('main [role=alert]')`),false);
  } finally {
    await evaluate(`(async()=>{
      const { feedService } = await import('/src/services/feed.service.ts');
      for (const id of ${str(createdIds)}) await feedService.deletePost(id).catch(()=>{});
    })()`);
  }

  // Unverified student can read public content but write UI controls remain guarded.
  as('b');
  await evaluate(`(async()=>{ const s = await import('/src/services/session.client.ts'); await s.logoutSession(); })()`);
  await go('/login','#login-email');
  await fill('#login-email',accounts.unverified);
  await fill('#login-password',password);
  await click('main form button[type=submit]');
  await until(`location.pathname === '/feed' && !!document.querySelector('main h1')`);
  assert.equal(await evaluate(`!!document.querySelector('button[data-campus-ask]')`),false);
  await go('/course-reviews/IT2990','main h1');
  assert.equal(await evaluate(`!!(${expression('main button','Viết đánh giá')})`),false);
  await go(discussion,'main h1');
  await seen('M2 Local — Thảo luận chung');
  assert.equal(await evaluate(`!!(${expression('main button','Đăng bài thảo luận')})`),false);
  assert.equal(await evaluate(`!!(${expression('main button','Theo dõi học phần')})`),false);

  console.log('PASS M2 real browser, two sessions + unverified: tagged feed/Q&A/search, >20 pagination, empty/error/retry, post create/edit/remove, threaded reply, persisted vote/switch/cancel, accept/clear, private follow, named five-criteria review & 409 conflict, mobile.');
};
