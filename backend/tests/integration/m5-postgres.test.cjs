// M5 real authentication → Express → isolated PostgreSQL integration, security & concurrency suite.
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const test = require('node:test');
const { fixtureSql } = require('./m5-fixture.cjs');
const { literal } = require('./m1-loopback-db.cjs');
const { isolatedM5Application, seedM5Users, seedM5Catalog, password, origin } = require('./m5-local.cjs');

test('M5 real authentication → Express → isolated PostgreSQL', { skip: process.env.M5_ALLOW_ISOLATED_TEST !== '1' }, async t => {
  const sql = fixtureSql();
  assert.equal(await sql("SELECT to_regprocedure('public.m5_moderation_queue(uuid,jsonb)') IS NOT NULL;"), 't');
  const { app, hashPassword } = isolatedM5Application(sql);
  await seedM5Catalog(sql);

  const run = randomUUID().split('-')[0];
  const emails = Object.fromEntries(
    ['student1', 'student2', 'student3', 'student4', 'unverified', 'mod', 'admin', 'admin2']
      .map(kind => [kind, `m5-auto-${run}-${kind}@sis.hust.edu.vn`])
  );
  await seedM5Users(sql, hashPassword, emails);

  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;

  async function req(route, { actor, method = 'GET', data, status = 200, cookie } = {}) {
    const response = await fetch(base + route, {
      method,
      headers: {
        Origin: origin,
        'X-Campus-Session': '1',
        ...(actor?.accessToken ? { Authorization: `Bearer ${actor.accessToken}` } : {}),
        ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      body: data !== undefined ? JSON.stringify(data) : undefined,
    });
    const payload = await response.json();
    const expected = Array.isArray(status) ? status : [status];
    assert.ok(
      expected.includes(response.status),
      `${method} ${route}: got ${response.status} (${payload.error?.code ?? 'OK'}: ${payload.error?.message ?? ''}), expected ${expected.join('/')}`
    );
    return {
      ...payload,
      status: response.status,
      cookie: response.headers.get('set-cookie')?.split(';')[0],
      cache: response.headers.get('cache-control'),
    };
  }

  async function login(email) {
    const { data, cookie } = await req('/identity/login', { method: 'POST', data: { email, password } });
    assert.ok(data.accessToken && cookie);
    return { ...data, cookie };
  }

  const [s1, s2, s3, s4, unverified, mod, admin, admin2] = await Promise.all(Object.values(emails).map(login));
  const { data: catalog } = await req('/identity/catalog');
  const itCourse = catalog.courses.find(c => c.code === 'IT5990');
  const mathCourse = catalog.courses.find(c => c.code === 'MI5990');
  const techFaculty = catalog.faculties.find(f => f.code === 'M5TECH');
  assert.ok(itCourse && mathCourse && techFaculty);

  const id = val => literal(val, 'uuid');
  const createPost = (actor, extra = {}) => req('/feed/posts', {
    actor,
    method: 'POST',
    status: 201,
    data: {
      feedScope: 'COURSE',
      courseId: itCourse.id,
      postType: 'QUESTION',
      isAnonymous: true,
      title: `M5 ${run} ${randomUUID().slice(0, 6)}`,
      contentBody: 'Nội dung học thuật tổng hợp cho kiểm thử M5.',
      ...extra,
    },
  });

  const insertDoc = async (uploaderId, title) => {
    const sha = (randomUUID() + randomUUID()).replaceAll('-', '').slice(0, 64);
    const docId = await sql(`INSERT INTO public.documents(uploader_id, faculty_id, course_id, semester, doc_type, title, description, file_url, file_name, file_sha256)
      VALUES (${id(uploaderId)}, ${id(techFaculty.id)}, ${id(itCourse.id)}, '2026.1', 'SUMMARY_NOTE',
        ${literal(title)}, 'Tài liệu kiểm thử M5', 'https://docs.invalid/m5.pdf', 'm5.pdf', ${literal(sha)})
      RETURNING id;`);
    return docId;
  };

  // -------------------------------------------------------------------------
  // T1: Direct DB / RPC privilege hardening & audit immutability
  // -------------------------------------------------------------------------
  await t.test('T1: DB grants deny anon/authenticated and enforce immutable audit log', async () => {
    assert.equal(await sql(`SELECT count(*) FROM (VALUES ('anon'),('authenticated')) AS r(role_name)
      WHERE NOT has_table_privilege(role_name, 'public.m5_admin_audit_logs', 'SELECT')
        AND NOT has_table_privilege(role_name, 'public.auto_mod_settings', 'SELECT')
        AND NOT has_table_privilege(role_name, 'public.karma_ledger', 'SELECT')
        AND NOT has_table_privilege(role_name, 'public.content_reports', 'SELECT')
        AND NOT has_table_privilege(role_name, 'public.moderation_actions', 'SELECT')
        AND NOT has_function_privilege(role_name, 'public.m5_trace_anonymous_author(uuid,text,uuid,text)', 'EXECUTE')
        AND NOT has_function_privilege(role_name, 'public.m5_sanction_user(uuid,uuid,text,text,integer)', 'EXECUTE')
        AND NOT has_function_privilege(role_name, 'public.m5_catalog_save_course(uuid,uuid,jsonb,text)', 'EXECUTE');`), '2');
    assert.equal(await sql(`SELECT has_table_privilege('service_role', 'public.m5_admin_audit_logs', 'INSERT')
      AND NOT has_table_privilege('service_role', 'public.m5_admin_audit_logs', 'UPDATE')
      AND NOT has_table_privilege('service_role', 'public.m5_admin_audit_logs', 'DELETE');`), 't');

    const auditId = await sql(`SELECT public.m5_write_audit(${id(admin.user.userId)}, 'ADMIN', 'MODERATION',
      'TEST_IMMUTABLE', 'POST', ${literal(randomUUID())}, NULL, 'Immutability test entry');`, { service: true });
    await assert.rejects(
      sql(`UPDATE public.m5_admin_audit_logs SET reason='tampered' WHERE id=${id(auditId)};`),
      err => err.pgCode === 'PT403'
    );
    await assert.rejects(
      sql(`DELETE FROM public.m5_admin_audit_logs WHERE id=${id(auditId)};`),
      err => err.pgCode === 'PT403'
    );
  });

  // -------------------------------------------------------------------------
  // T2: Reporting scope, concurrency duplicates & rate limiting (M5-D01)
  // -------------------------------------------------------------------------
  await t.test('T2: reporting auth, concurrent duplicates and server-side rate limiting', async () => {
    const { data: post } = await createPost(s1);
    await req('/moderation/reports', { method: 'POST', data: { targetType: 'POST', targetId: post.id, reasonCode: 'SPAM' }, status: 401 });
    await req('/moderation/reports', { actor: unverified, method: 'POST', data: { targetType: 'POST', targetId: post.id, reasonCode: 'SPAM' }, status: 403 });
    await req('/moderation/reports', { actor: s2, method: 'POST', data: { targetType: 'MARKETPLACE_ITEM', targetId: post.id, reasonCode: 'SPAM' }, status: 410 });
    await req('/moderation/reports', { actor: s2, method: 'POST', data: { targetType: 'POST', targetId: post.id, reasonCode: 'SCAM_HOUSING' }, status: 410 });
    await req('/moderation/reports', { actor: s2, method: 'POST', data: { targetType: 'MESSAGE', targetId: post.id, reasonCode: 'SPAM' }, status: 400 });
    await req('/moderation/reports', { actor: s2, method: 'POST', data: { targetType: 'POST', targetId: randomUUID(), reasonCode: 'SPAM' }, status: 404 });

    // 4 concurrent duplicate reports by s2 on the same post -> strictly 1 created, 3 rejected with 409.
    const dupResults = await Promise.all(
      Array.from({ length: 4 }, () =>
        req('/moderation/reports', {
          actor: s2,
          method: 'POST',
          data: { targetType: 'POST', targetId: post.id, reasonCode: 'SPAM', description: 'Duplicate concurrency check' },
          status: [201, 409],
        })
      )
    );
    assert.equal(dupResults.filter(r => r.status === 201).length, 1);
    assert.equal(dupResults.filter(r => r.status === 409 && r.error?.code === 'DUPLICATE_REPORT').length, 3);

    // Burst rate limit (>10 reports in 60s by s4) -> 429 REPORT_RATE_LIMIT.
    const burstPosts = await Promise.all(Array.from({ length: 11 }, () => createPost(s1)));
    let rateLimited = false;
    for (let idx = 0; idx < burstPosts.length; idx++) {
      const r = await req('/moderation/reports', {
        actor: s4,
        method: 'POST',
        data: { targetType: 'POST', targetId: burstPosts[idx].data.id, reasonCode: 'SPAM' },
        status: [201, 429],
      });
      if (r.status === 429) {
        assert.equal(r.error?.code, 'REPORT_RATE_LIMIT');
        rateLimited = true;
        break;
      }
    }
    assert.equal(rateLimited, true, 'Expected 429 REPORT_RATE_LIMIT after >10 reports in 60s');
  });

  // -------------------------------------------------------------------------
  // T3: Auto-moderation distinct reporters, race safety, no Karma/sanction & ADMIN settings (M5-D02)
  // -------------------------------------------------------------------------
  await t.test('T3: distinct-reporter auto-hide without Karma/sanction and ADMIN-only settings', async () => {
    // Settings permissions & validation
    await req('/moderation/admin/settings/LEAKED_EXAM', { actor: mod, method: 'PATCH', data: { thresholdCount: 3, isEnabled: true }, status: 403 });
    await req('/moderation/admin/settings/SCAM_HOUSING', { actor: admin, method: 'PATCH', data: { thresholdCount: 3, isEnabled: true }, status: 410 });
    await req('/moderation/admin/settings/LEAKED_EXAM', { actor: admin, method: 'PATCH', data: { thresholdCount: 3, isEnabled: true, actionToTake: 'DELETE_CONTENT' }, status: 400 });
    await req('/moderation/admin/settings/LEAKED_EXAM', { actor: admin, method: 'PATCH', data: { thresholdCount: 3, isEnabled: true, reason: 'Giữ ngưỡng chuẩn đề thi' }, status: 200 });

    const { data: post } = await createPost(s1, { title: `M5 AutoHide ${run}` });
    const karmaBefore = Number(await sql(`SELECT karma_points FROM public.users WHERE id=${id(s1.user.userId)};`));

    // First 2 distinct reporters do not hide yet.
    const r1 = await req('/moderation/reports', { actor: s1, method: 'POST', data: { targetType: 'POST', targetId: post.id, reasonCode: 'LEAKED_EXAM' }, status: 201 });
    assert.equal(r1.data.autoHidden, false);
    const r2 = await req('/moderation/reports', { actor: s2, method: 'POST', data: { targetType: 'POST', targetId: post.id, reasonCode: 'LEAKED_EXAM' }, status: 201 });
    assert.equal(r2.data.autoHidden, false);

    // 3rd and 4th reporters race across the threshold -> strictly ONE AUTO_HIDE event!
    const race = await Promise.all([
      req('/moderation/reports', { actor: s3, method: 'POST', data: { targetType: 'POST', targetId: post.id, reasonCode: 'LEAKED_EXAM' }, status: [201, 404] }),
      req('/moderation/reports', { actor: mod, method: 'POST', data: { targetType: 'POST', targetId: post.id, reasonCode: 'LEAKED_EXAM' }, status: [201, 404] }),
    ]);
    assert.equal(race.filter(x => x.status === 201 && x.data.autoHidden === true).length, 1);
    assert.equal(await sql(`SELECT status FROM public.posts WHERE id=${id(post.id)};`), 'HIDDEN_PENDING_REVIEW');
    assert.equal(await sql(`SELECT count(*) FROM public.m5_admin_audit_logs WHERE target_id=${literal(post.id)} AND action='AUTO_HIDE' AND actor_type='SYSTEM';`), '1');
    // No Karma deduction and author remains ACTIVE!
    assert.equal(Number(await sql(`SELECT karma_points FROM public.users WHERE id=${id(s1.user.userId)};`)), karmaBefore);
    assert.equal(await sql(`SELECT status FROM public.users WHERE id=${id(s1.user.userId)};`), 'ACTIVE');
  });

  // -------------------------------------------------------------------------
  // T4: Full moderation lifecycle, DOCUMENT transitions, M2 invariants & concurrent removal (M5-D03)
  // -------------------------------------------------------------------------
  await t.test('T4: hide/restore/soft-remove lifecycle, DOCUMENT statuses, M2 invariants & exactly-once penalty', async () => {
    // 1. DOCUMENT full lifecycle: report -> auto-hide -> restore -> soft-remove (-20 once) -> restore rejected!
    const docId = await insertDoc(s1.user.userId, `M5 Doc ${run}`);
    const karmaStart = Number(await sql(`SELECT karma_points FROM public.users WHERE id=${id(s1.user.userId)};`));
    await req('/moderation/reports', { actor: s2, method: 'POST', data: { targetType: 'DOCUMENT', targetId: docId, reasonCode: 'LEAKED_EXAM' }, status: 201 });
    await req('/moderation/reports', { actor: s3, method: 'POST', data: { targetType: 'DOCUMENT', targetId: docId, reasonCode: 'LEAKED_EXAM' }, status: 201 });
    const docHide = await req('/moderation/reports', { actor: mod, method: 'POST', data: { targetType: 'DOCUMENT', targetId: docId, reasonCode: 'LEAKED_EXAM' }, status: 201 });
    assert.equal(docHide.data.autoHidden, true);
    assert.equal(await sql(`SELECT status FROM public.documents WHERE id=${id(docId)};`), 'HIDDEN_PENDING_REVIEW');

    // Dismiss & restore DOCUMENT -> PUBLISHED
    await req(`/moderation/admin/queue/DOCUMENT/${docId}/resolve`, {
      actor: mod, method: 'PATCH', data: { status: 'RESOLVED_DISMISSED', reason: 'Tài liệu hợp lệ sau xác minh' },
    });
    assert.equal(await sql(`SELECT status FROM public.documents WHERE id=${id(docId)};`), 'PUBLISHED');

    // Manual HIDE_CONTENT -> HIDDEN_PENDING_REVIEW (no Karma deduction) -> RESTORE_CONTENT -> PUBLISHED
    await req(`/moderation/admin/content/DOCUMENT/${docId}/moderate`, {
      actor: mod, method: 'POST', data: { action: 'HIDE_CONTENT', reason: 'Tạm ẩn kiểm tra bản quyền' },
    });
    assert.equal(await sql(`SELECT status FROM public.documents WHERE id=${id(docId)};`), 'HIDDEN_PENDING_REVIEW');
    assert.equal(Number(await sql(`SELECT karma_points FROM public.users WHERE id=${id(s1.user.userId)};`)), karmaStart);
    await req(`/moderation/admin/content/DOCUMENT/${docId}/moderate`, {
      actor: mod, method: 'POST', data: { action: 'RESTORE_CONTENT', reason: 'Xác nhận đủ nguồn trích dẫn' },
    });
    assert.equal(await sql(`SELECT status FROM public.documents WHERE id=${id(docId)};`), 'PUBLISHED');

    // Concurrent soft-remove on DOCUMENT -> -20 Karma deducted EXACTLY ONCE!
    const concurrentDeletes = await Promise.all(
      Array.from({ length: 4 }, () =>
        req(`/moderation/admin/content/DOCUMENT/${docId}/moderate`, {
          actor: mod, method: 'POST', data: { action: 'DELETE_CONTENT', reason: 'Xác nhận vi phạm bản quyền' }, status: [200, 409],
        })
      )
    );
    assert.equal(concurrentDeletes.filter(r => r.status === 200).length, 1);
    assert.equal(await sql(`SELECT status FROM public.documents WHERE id=${id(docId)};`), 'DELETED');
    assert.equal(Number(await sql(`SELECT karma_points FROM public.users WHERE id=${id(s1.user.userId)};`)), karmaStart - 20);
    // Confirmed DELETED document CANNOT be restored!
    await req(`/moderation/admin/content/DOCUMENT/${docId}/moderate`, {
      actor: admin, method: 'POST', data: { action: 'RESTORE_CONTENT', reason: 'Không được phép khôi phục bài đã gỡ' }, status: 409,
    });

    // 2. Owner-removed post CANNOT be restored by staff!
    const { data: ownPost } = await createPost(s1, { title: `M5 OwnerDel ${run}` });
    await req(`/feed/posts/${ownPost.id}`, { actor: s1, method: 'DELETE' });
    await req(`/moderation/admin/content/POST/${ownPost.id}/moderate`, {
      actor: admin, method: 'POST', data: { action: 'RESTORE_CONTENT', reason: 'Thử khôi phục bài tác giả đã xóa' }, status: 409,
    });

    // 3. M2 accepted-answer & comment_count invariants on manual HIDE -> RESTORE
    const { data: q } = await createPost(s1, { title: `M5 QNA ${run}` });
    const { data: ans } = await req(`/feed/posts/${q.id}/comments`, { actor: s2, method: 'POST', status: 201, data: { contentBody: 'Câu trả lời gốc', isAnonymous: true } });
    await req(`/feed/posts/${q.id}/comments/${ans.id}/accept`, { actor: s1, method: 'PATCH' });
    await req(`/moderation/admin/content/COMMENT/${ans.id}/moderate`, {
      actor: mod, method: 'POST', data: { action: 'HIDE_CONTENT', reason: 'Tạm ẩn câu trả lời kiểm tra' },
    });
    const hiddenDetail = (await req(`/feed/posts/${q.id}`, { actor: s1 })).data;
    assert.equal(hiddenDetail.comment_count, 0);
    assert.equal(hiddenDetail.accepted_comment_id, null);
    await req(`/moderation/admin/content/COMMENT/${ans.id}/moderate`, {
      actor: mod, method: 'POST', data: { action: 'RESTORE_CONTENT', reason: 'Khôi phục câu trả lời hợp lệ' },
    });
    const restoredDetail = (await req(`/feed/posts/${q.id}`, { actor: s1 })).data;
    assert.equal(restoredDetail.comment_count, 1);
    assert.equal(restoredDetail.accepted_comment_id, null, 'Restored answer must not auto-reselect');

    // 4. Legacy retired Marketplace report: 410 on removal, 200 atomic ARCHIVED_LEGACY on dismiss
    const legacyTarget = `legacy-m5-${run}`;
    await sql(`INSERT INTO public.content_reports(reporter_id, target_type, target_id, reason_code, description)
      VALUES (${id(s2.user.userId)}, 'MARKETPLACE_ITEM', ${literal(legacyTarget)}, 'SCAM_HOUSING', 'Historical item');`);
    await req(`/moderation/admin/queue/MARKETPLACE_ITEM/${legacyTarget}/resolve`, {
      actor: mod, method: 'PATCH', data: { status: 'RESOLVED_REMOVED', reason: 'Must reject' }, status: 410,
    });
    const archivedLegacy = await req(`/moderation/admin/queue/MARKETPLACE_ITEM/${legacyTarget}/resolve`, {
      actor: mod, method: 'PATCH', data: { status: 'RESOLVED_DISMISSED', reason: 'Lưu lịch sử báo cáo cũ' },
    });
    assert.equal(archivedLegacy.data.actionTaken, 'ARCHIVED_LEGACY');
    assert.equal(await sql(`SELECT count(*) FROM public.m5_admin_audit_logs WHERE target_id=${literal(legacyTarget)} AND action='ARCHIVE_LEGACY_REPORT';`), '1');
  });

  // -------------------------------------------------------------------------
  // T5 & T6: Target-grouped queue pagination, zero anonymous leak, audited trace & audit-failure rollback (M5.1 & M5-D04)
  // -------------------------------------------------------------------------
  await t.test('T5 & T6: grouped queue pagination, anonymous privacy, audited trace and audit-failure rollback', async () => {
    const p1 = (await createPost(s1, { title: `M5 Queue Anon 1 ${run}`, isAnonymous: true })).data;
    const p2 = (await createPost(s1, { title: `M5 Queue Anon 2 ${run}`, isAnonymous: true })).data;
    const p3 = (await createPost(s2, { title: `M5 Queue Named 3 ${run}`, isAnonymous: false })).data;
    const unreportedAnon = (await createPost(s1, { title: `M5 Unreported Anon ${run}`, isAnonymous: true })).data;

    const queue = '/moderation/admin/queue?status=PENDING&targetType=POST&reasonCode=HARASSMENT_TOXIC&limit=2';
    const before = (await req(`${queue}&page=1`, { actor: mod })).meta.total;
    // Five reports across three new targets must increase the grouped total by exactly three.
    await req('/moderation/reports', { actor: s2, method: 'POST', data: { targetType: 'POST', targetId: p1.id, reasonCode: 'HARASSMENT_TOXIC' }, status: 201 });
    await req('/moderation/reports', { actor: s3, method: 'POST', data: { targetType: 'POST', targetId: p1.id, reasonCode: 'HARASSMENT_TOXIC' }, status: 201 });
    await req('/moderation/reports', { actor: s2, method: 'POST', data: { targetType: 'POST', targetId: p2.id, reasonCode: 'HARASSMENT_TOXIC' }, status: 201 });
    await req('/moderation/reports', { actor: s3, method: 'POST', data: { targetType: 'POST', targetId: p2.id, reasonCode: 'HARASSMENT_TOXIC' }, status: 201 });
    await req('/moderation/reports', { actor: s3, method: 'POST', data: { targetType: 'POST', targetId: p3.id, reasonCode: 'HARASSMENT_TOXIC' }, status: 201 });

    // Queue unauthorized check
    await req('/moderation/admin/queue', { actor: s1, status: 403 });

    // This disposable database can retain synthetic rows from earlier runs.
    const page1 = await req(`${queue}&page=1`, { actor: mod });
    const page2 = await req(`${queue}&page=2`, { actor: mod });
    assert.equal(page1.data.length, 2);
    assert.equal(page1.meta.total, before + 3, 'meta.total must count grouped targets, not raw report rows');
    assert.equal(page2.data.length, Math.min(2, before + 1));
    assert.equal(page2.meta.total, before + 3);
    const allQueuedIds = [...page1.data, ...page2.data].map(x => x.target_id);
    assert.equal(new Set(allQueuedIds).size, allQueuedIds.length);
    for (const post of [p1, p2, p3]) assert.ok(allQueuedIds.includes(post.id));

    // Anonymous queue item must NOT leak real author ID, email, MSSV, or full name!
    const anonQueueItem = [...page1.data, ...page2.data].find(x => x.target_id === p1.id);
    assert.equal(anonQueueItem.target_content.is_anonymous, true);
    assert.equal(anonQueueItem.target_content.author_id, null);
    assert.equal(anonQueueItem.target_content.author_name, null);
    const queueJson = JSON.stringify(anonQueueItem);
    assert.equal(queueJson.includes(s1.user.userId), false);
    assert.equal(queueJson.includes(s1.user.email), false);
    assert.equal(queueJson.includes('M5 Local STUDENT1'), false);

    // Trace negative checks: student denied (403), unreported denied (403), named denied (400), short reason denied (400)
    await req('/moderation/admin/trace-anonymous', { actor: s1, method: 'POST', data: { targetType: 'POST', targetId: p1.id, reason: 'Student attempt must fail' }, status: 403 });
    await req('/moderation/admin/trace-anonymous', { actor: mod, method: 'POST', data: { targetType: 'POST', targetId: unreportedAnon.id, reason: 'Truy vết bài chưa từng bị báo cáo' }, status: 403 });
    await req('/moderation/admin/trace-anonymous', { actor: mod, method: 'POST', data: { targetType: 'POST', targetId: p3.id, reason: 'Bài viết công khai không ẩn danh' }, status: 400 });
    await req('/moderation/admin/trace-anonymous', { actor: mod, method: 'POST', data: { targetType: 'POST', targetId: p1.id, reason: 'ngắn' }, status: 400 });

    // Valid audited trace by MODERATOR
    const traced = await req('/moderation/admin/trace-anonymous', {
      actor: mod,
      method: 'POST',
      data: { targetType: 'POST', targetId: p1.id, reason: 'Xác minh danh tính bài báo cáo công kích cá nhân' },
    });
    assert.match(traced.cache || '', /private, no-store/);
    assert.equal(traced.data.author.userId, s1.user.userId);
    assert.equal(traced.data.author.email, s1.user.email);
    assert.equal('password_hash' in traced.data.author, false);
    assert.equal('anonymousHandle' in traced.data.author, false);
    assert.ok(traced.data.auditLogId);

    // Audit list MUST NOT leak real author of anonymous content or traced author!
    const auditLogs = await req(`/moderation/admin/audit-logs?targetId=${p1.id}`, { actor: admin });
    const traceAuditRow = auditLogs.data.find(a => a.action === 'TRACE_ANONYMOUS_AUTHOR');
    assert.ok(traceAuditRow);
    assert.equal(traceAuditRow.is_anonymous_target, true);
    assert.equal(traceAuditRow.target_user_id, null);
    assert.equal(traceAuditRow.target_user, null);
    assert.equal(JSON.stringify(traceAuditRow).includes(s1.user.email), false);
    assert.equal(JSON.stringify(traceAuditRow).includes(s1.user.userId), false);

    // Audit-failure rollback: when audit insert fails, trace MUST NOT disclose identity!
    await sql(`CREATE FUNCTION public.m5_test_fail_audit() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Simulated audit storage failure'; END $$;
      CREATE TRIGGER trg_m5_test_fail_audit BEFORE INSERT ON public.m5_admin_audit_logs
      FOR EACH ROW EXECUTE FUNCTION public.m5_test_fail_audit();`);
    try {
      const failedTrace = await req('/moderation/admin/trace-anonymous', {
        actor: admin,
        method: 'POST',
        data: { targetType: 'POST', targetId: p2.id, reason: 'Thử nghiệm lỗi ghi nhật ký bắt buộc' },
        status: 500,
      });
      assert.equal(failedTrace.data, null);
      assert.equal(JSON.stringify(failedTrace).includes(s1.user.email), false);
      assert.equal(JSON.stringify(failedTrace).includes(s1.user.userId), false);
    } finally {
      await sql(`DROP TRIGGER IF EXISTS trg_m5_test_fail_audit ON public.m5_admin_audit_logs;
        DROP FUNCTION IF EXISTS public.m5_test_fail_audit();`);
    }
  });

  // -------------------------------------------------------------------------
  // T7: Staff matrix, sanctions, expiry, session revocation & concurrent last-admin guard (M5.3 / M5-D05 & D06)
  // -------------------------------------------------------------------------
  await t.test('T7: staff role matrix, sanctions, suspension expiry, session non-resurrection & concurrent last-admin guard', async () => {
    // Self-targeting forbidden
    await req(`/moderation/admin/users/${mod.user.userId}/sanction`, {
      actor: mod, method: 'POST', data: { action: 'WARN', reason: 'Self warn forbidden' }, status: 403,
    });
    await req(`/moderation/admin/users/${admin.user.userId}/sanction`, {
      actor: admin, method: 'POST', data: { action: 'WARN', reason: 'Admin self warn forbidden' }, status: 403,
    });

    // MODERATOR cannot permanently ban student or touch ADMIN/MODERATOR accounts
    await req(`/moderation/admin/users/${s3.user.userId}/sanction`, {
      actor: mod, method: 'POST', data: { action: 'PERMANENT_BAN', reason: 'Mod permanent ban forbidden' }, status: 403,
    });
    await req(`/moderation/admin/users/${admin.user.userId}/sanction`, {
      actor: mod, method: 'POST', data: { action: 'WARN', reason: 'Mod touching admin forbidden' }, status: 403,
    });

    // MODERATOR warns then temporarily suspends s3 (7 days) -> revokes s3 session immediately!
    const privateReason = `Internal review mentions anonymous account ${s1.user.userId}`;
    const warned = await req(`/moderation/admin/users/${s3.user.userId}/sanction`, {
      actor: mod, method: 'POST', data: { action: 'WARN', reason: privateReason },
    });
    assert.equal(await sql(`SELECT count(*) FROM public.m5_admin_audit_logs
      WHERE id=${id(warned.data.auditLogId)} AND reason=${literal(privateReason)};`), '1');
    assert.equal(await sql(`SELECT count(*) FROM public.notifications
      WHERE recipient_id=${id(s3.user.userId)} AND actor_id IS NULL AND reference_url='/profile'
        AND strpos(title || body, ${literal(s1.user.userId)}) = 0;`), '1');
    assert.doesNotMatch(JSON.stringify(warned.data), /notification(?:Sent|Delivered|Status)/i);
    // WARNED user still retains authenticated access
    await req('/identity/profile/me', { actor: s3, status: 200 });

    const preSuspendToken = s3.accessToken;
    const preSuspendCookie = s3.cookie;
    await sql(`CREATE FUNCTION public.m5_test_fail_notice() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Simulated notification storage failure'; END $$;
      CREATE TRIGGER trg_m5_test_fail_notice BEFORE INSERT ON public.notifications
      FOR EACH ROW WHEN (NEW.recipient_id = ${id(s3.user.userId)})
      EXECUTE FUNCTION public.m5_test_fail_notice();`);
    try {
      const suspended = await req(`/moderation/admin/users/${s3.user.userId}/sanction`, {
        actor: mod, method: 'POST', data: { action: 'TEMPORARY_BAN', durationDays: 7, reason: 'Đình chỉ tạm thời 7 ngày' },
      });
      assert.ok(suspended.data.auditLogId);
      assert.doesNotMatch(JSON.stringify(suspended), /notification(?:Sent|Delivered|Status)/i);
      assert.equal(await sql(`SELECT count(*) FROM public.notifications WHERE recipient_id=${id(s3.user.userId)};`), '1');
    } finally {
      await sql(`DROP TRIGGER trg_m5_test_fail_notice ON public.notifications;
        DROP FUNCTION public.m5_test_fail_notice();`);
    }
    // Active token & refresh cookie & login immediately rejected!
    await req('/identity/profile/me', { actor: { accessToken: preSuspendToken }, status: 403 });
    await req('/identity/refresh', { method: 'POST', cookie: preSuspendCookie, status: 401 });
    await req('/identity/login', { method: 'POST', data: { email: emails.student3, password }, status: 403 });

    // Backdate suspended_until into past -> fire 3 concurrent logins -> expiry runs ONCE & old session stays revoked!
    await sql(`UPDATE public.users SET suspended_until = now() - interval '2 minutes' WHERE id=${id(s3.user.userId)};`);
    const concurrentLogins = await Promise.all([
      req('/identity/login', { method: 'POST', data: { email: emails.student3, password }, status: 200 }),
      req('/identity/login', { method: 'POST', data: { email: emails.student3, password }, status: 200 }),
      req('/identity/login', { method: 'POST', data: { email: emails.student3, password }, status: 200 }),
    ]);
    assert.equal(concurrentLogins.length, 3);
    assert.equal(await sql(`SELECT status FROM public.users WHERE id=${id(s3.user.userId)};`), 'ACTIVE');
    assert.equal(await sql(`SELECT count(*) FROM public.m5_admin_audit_logs WHERE target_user_id=${id(s3.user.userId)} AND action='SUSPENSION_EXPIRED' AND actor_type='SYSTEM';`), '1');
    // Old revoked session MUST NOT resurrect!
    await req('/identity/profile/me', { actor: { accessToken: preSuspendToken }, status: 401 });
    await req('/identity/refresh', { method: 'POST', cookie: preSuspendCookie, status: 401 });

    // ADMIN permanently bans s3 -> MODERATOR cannot restore BANNED -> ADMIN restores s3 -> old session dead, new login works
    const freshS3 = concurrentLogins[0].data;
    await req(`/moderation/admin/users/${s3.user.userId}/sanction`, {
      actor: admin, method: 'POST', data: { action: 'PERMANENT_BAN', reason: 'Khóa vĩnh viễn do tái phạm' },
    });
    await req(`/moderation/admin/users/${s3.user.userId}/restore`, {
      actor: mod, method: 'POST', data: { reason: 'Mod cannot unban' }, status: 403,
    });
    await req(`/moderation/admin/users/${s3.user.userId}/restore`, {
      actor: admin, method: 'POST', data: { reason: 'Admin chấp thuận kháng cáo' }, status: 200,
    });
    await req('/identity/profile/me', { actor: { accessToken: freshS3.accessToken }, status: 401 });
    await login(emails.student3);

    // Concurrent last-active-admin protection:
    // Ensure only admin & admin2 are active ADMINs (suspend any extra leftover local test admins temporarily if present).
    const extraAdminIds = JSON.parse(await sql(`SELECT coalesce(jsonb_agg(id), '[]'::jsonb) FROM public.users
      WHERE role='ADMIN' AND status IN ('ACTIVE','WARNED') AND id NOT IN (${id(admin.user.userId)}, ${id(admin2.user.userId)});`));
    if (extraAdminIds.length) {
      await sql(`UPDATE public.users SET status='SUSPENDED' WHERE id = ANY(ARRAY[${extraAdminIds.map(id).join(',')}]::uuid[]);`);
    }
    try {
      const mutualBan = await Promise.all([
        req(`/moderation/admin/users/${admin2.user.userId}/sanction`, {
          actor: admin, method: 'POST', data: { action: 'PERMANENT_BAN', reason: 'Concurrent admin mutual ban 1' }, status: [200, 403, 409],
        }),
        req(`/moderation/admin/users/${admin.user.userId}/sanction`, {
          actor: admin2, method: 'POST', data: { action: 'PERMANENT_BAN', reason: 'Concurrent admin mutual ban 2' }, status: [200, 403, 409],
        }),
      ]);
      assert.equal(mutualBan.filter(r => r.status === 200).length, 1, 'Exactly one mutual admin ban may succeed');
      const remainingActiveAdmins = Number(await sql(`SELECT count(*) FROM public.users WHERE role='ADMIN' AND status IN ('ACTIVE','WARNED');`));
      assert.equal(remainingActiveAdmins, 1, 'Last active administrator must survive concurrent mutual bans');
      // Restore the banned admin so subsequent tests have admin active
      const survivor = mutualBan[0].status === 200 ? admin : admin2;
      const bannedAdminId = mutualBan[0].status === 200 ? admin2.user.userId : admin.user.userId;
      await req(`/moderation/admin/users/${bannedAdminId}/restore`, {
        actor: survivor, method: 'POST', data: { reason: 'Khôi phục admin sau bài kiểm tra đồng thời' },
      });
    } finally {
      if (extraAdminIds.length) {
        await sql(`UPDATE public.users SET status='ACTIVE' WHERE id = ANY(ARRAY[${extraAdminIds.map(id).join(',')}]::uuid[]);`);
      }
    }
  });

  // -------------------------------------------------------------------------
  // T8: Academic Catalog Administration & Archive Semantics (M5.4 / M5-D07)
  // -------------------------------------------------------------------------
  await t.test('T8: ADMIN-only catalog management, uniqueness, archive parent/child rules & historical preservation', async () => {
    // Refresh admin token in case admin was banned/restored in T7
    const freshAdmin = await login(emails.admin);

    // Non-admin denied
    await req('/moderation/admin/catalog', { actor: mod, status: 403 });
    await req('/moderation/admin/catalog/faculties', { actor: mod, method: 'POST', data: { code: 'MODNO', name: 'Denied' }, status: 403 });
    await req('/moderation/admin/catalog', { actor: s1, status: 403 });

    const facCode = `F${run.slice(0, 6).toUpperCase()}`;
    const courseCode = `CS${String(parseInt(run.slice(0, 4), 16) % 9000 + 1000)}`;
    const fac = (await req('/moderation/admin/catalog/faculties', {
      actor: freshAdmin, method: 'POST', status: 201,
      data: { code: facCode.toLowerCase(), name: `Khoa M5 ${run}`, description: 'Khoa kiểm thử' },
    })).data;
    assert.equal(fac.code, facCode);

    // Duplicate case-insensitive code rejected
    await req('/moderation/admin/catalog/faculties', {
      actor: freshAdmin, method: 'POST', status: 409,
      data: { code: facCode, name: 'Duplicate code' },
    });

    const course = (await req('/moderation/admin/catalog/courses', {
      actor: freshAdmin, method: 'POST', status: 201,
      data: { code: courseCode, name: `Học phần M5 ${run}`, facultyId: fac.id, credits: 3 },
    })).data;
    const lec = (await req('/moderation/admin/catalog/lecturers', {
      actor: freshAdmin, method: 'POST', status: 201,
      data: { fullName: `TS. M5 ${run}`, facultyId: fac.id, academicTitle: 'Tiến sĩ', email: `lec-${run}@hust.edu.vn` },
    })).data;

    // Student creates follow, post, and review under this active course
    await req(`/feed/follows/${courseCode}`, { actor: s1, method: 'PUT' });
    const histPost = (await createPost(s1, { courseId: course.id, title: `Historical Post ${run}` })).data;
    await req('/course-reviews', {
      actor: s1, method: 'POST', status: 201,
      data: {
        courseId: course.id, lecturerId: lec.id, semester: '2026.1',
        difficultyScore: 3, workloadScore: 3, gradingFairnessScore: 4, teachingQualityScore: 5, readingLoadScore: 3,
        reviewContent: 'Đánh giá lịch sử trước khi lưu trữ học phần.',
      },
    });

    // Cannot archive faculty while active course/lecturer exist!
    await req(`/moderation/admin/catalog/faculties/${fac.id}/archive`, {
      actor: freshAdmin, method: 'POST', status: 409,
      data: { reason: 'Thử lưu trữ khi còn con hoạt động' },
    });

    // Archive course & lecturer
    await req(`/moderation/admin/catalog/courses/${course.id}/archive`, {
      actor: freshAdmin, method: 'POST', data: { reason: 'Ngừng mở lớp học phần này' },
    });
    await req(`/moderation/admin/catalog/lecturers/${lec.id}/archive`, {
      actor: freshAdmin, method: 'POST', data: { reason: 'Giảng viên nghỉ hưu' },
    });

    // Archived course excluded from default public catalog, included when includeArchived=true
    const activeCat = (await req('/identity/catalog')).data;
    assert.equal(activeCat.courses.some(c => c.id === course.id), false);
    const fullCat = (await req('/identity/catalog?includeArchived=true')).data;
    assert.equal(fullCat.courses.find(c => c.id === course.id)?.is_archived, true);

    // Cannot reuse archived course code!
    await req('/moderation/admin/catalog/courses', {
      actor: freshAdmin, method: 'POST', status: 409,
      data: { code: courseCode, name: 'Reuse archived code', facultyId: fac.id, credits: 3 },
    });

    // Archived course blocked for NEW follow, NEW post, NEW review
    await req(`/feed/follows/${courseCode}`, { actor: s2, method: 'PUT', status: 409 });
    await req('/feed/posts', {
      actor: s2, method: 'POST', status: 409,
      data: { feedScope: 'COURSE', courseId: course.id, postType: 'DISCUSSION', isAnonymous: false, title: 'New post archived', contentBody: 'Should fail on archived course.' },
    });
    await req('/course-reviews', {
      actor: s2, method: 'POST', status: 409,
      data: {
        courseId: course.id, semester: '2026.2',
        difficultyScore: 3, workloadScore: 3, gradingFairnessScore: 3, teachingQualityScore: 3, readingLoadScore: 3,
        reviewContent: 'Review mới trên môn đã lưu trữ phải bị chặn.',
      },
    });

    // Historical reads & existing course_follows PRESERVED!
    const s1Follows = (await req('/feed/follows', { actor: s1 })).data;
    const followedArchived = s1Follows.find(c => c.id === course.id);
    assert.ok(followedArchived && followedArchived.available === false);
    const histFeed = (await req(`/feed?courseCode=${courseCode}`)).data;
    assert.ok(histFeed.some(p => p.id === histPost.id));
    const histReview = (await req(`/course-reviews/courses/${courseCode}`)).data;
    assert.equal(histReview.course.is_archived, true);
    assert.equal(histReview.reviews.length, 1);

    // Now archive faculty (all children archived) -> succeeds; cannot restore course while parent faculty archived!
    await req(`/moderation/admin/catalog/faculties/${fac.id}/archive`, {
      actor: freshAdmin, method: 'POST', data: { reason: 'Sáp nhập khoa cũ' },
    });
    await req(`/moderation/admin/catalog/courses/${course.id}/restore`, {
      actor: freshAdmin, method: 'POST', status: 409,
      data: { reason: 'Thử khôi phục môn khi khoa vẫn lưu trữ' },
    });

    // Restore faculty -> then restore course -> becomes active again
    await req(`/moderation/admin/catalog/faculties/${fac.id}/restore`, {
      actor: freshAdmin, method: 'POST', data: { reason: 'Mở lại khoa' },
    });
    await req(`/moderation/admin/catalog/courses/${course.id}/restore`, {
      actor: freshAdmin, method: 'POST', data: { reason: 'Mở lại học phần' },
    });
    const restoredCat = (await req('/identity/catalog')).data;
    assert.equal(restoredCat.courses.some(c => c.id === course.id), true);

    // Unfollow archived/restored works cleanly
    await req(`/feed/follows/${courseCode}`, { actor: s1, method: 'DELETE' });
  });

  // -------------------------------------------------------------------------
  // T9: Role-scoped audit visibility & filtering (M5.5 / M5-D08)
  // -------------------------------------------------------------------------
  await t.test('T9: role-scoped audit visibility, filters and fixed moderation_actions join', async () => {
    const freshAdmin = await login(emails.admin);
    const adminCatalogAudit = await req('/moderation/admin/audit-logs?scope=CATALOG&limit=5', { actor: freshAdmin });
    assert.ok(adminCatalogAudit.data.length >= 1);
    assert.ok(adminCatalogAudit.meta.total >= 1);

    // MODERATOR cannot access CATALOG or SETTINGS audit scopes
    await req('/moderation/admin/audit-logs?scope=CATALOG', { actor: mod, status: 403 });
    await req('/moderation/admin/audit-logs?scope=SETTINGS', { actor: mod, status: 403 });
    const modAudit = await req('/moderation/admin/audit-logs?limit=20', { actor: mod });
    assert.ok(modAudit.data.every(row => !['CATALOG', 'SETTINGS'].includes(row.scope)));

    // Fixed legacy GET /moderation/admin/actions (previously failed due to users.full_name)
    const actionsRes = await req('/moderation/admin/actions?page=1&limit=10', { actor: mod });
    assert.ok(Array.isArray(actionsRes.data) && actionsRes.data.length > 0);
    assert.ok(typeof actionsRes.meta.total === 'number');
  });

  // -------------------------------------------------------------------------
  // T10: Simplified Academic Karma summary, paginated history, leaderboard & retired gates (M5.6 / M5-D09)
  // -------------------------------------------------------------------------
  await t.test('T10: simplified Karma summary/history/leaderboard and retired Karma access restrictions', async () => {
    // Award s2 two separate Karma events (+2 upvote and +15 accepted answer)
    const q = (await createPost(s1, { title: `M5 Karma Q ${run}` })).data;
    const ans = (await req(`/feed/posts/${q.id}/comments`, {
      actor: s2, method: 'POST', status: 201, data: { contentBody: 'Câu trả lời chất lượng để tính Karma', isAnonymous: false },
    })).data;
    await req(`/feed/comments/${ans.id}/vote`, { actor: s1, method: 'POST', data: { voteType: 'UPVOTE', set: true } });
    await req(`/feed/posts/${q.id}/comments/${ans.id}/accept`, { actor: s1, method: 'PATCH' });

    // Exercise the unchanged shared atomic RPC behind the Dev 2 document-rating caller.
    const docId = await insertDoc(s2.user.userId, `M5 Karma document ${run}`);
    const awardDocument = async voter => sql(`SELECT public.m2_record_karma(
      ${id(s2.user.userId)}, ${id(voter)}, 'DOCUMENT_UPVOTED', 5, 'DOCUMENT', ${literal(docId)});`);
    assert.equal(await awardDocument(s2.user.userId), '0');
    assert.equal(await awardDocument(s1.user.userId), '5');
    assert.equal(await awardDocument(s3.user.userId), '0');
    assert.equal(await sql(`SELECT count(*) FROM public.karma_ledger WHERE user_id=${id(s2.user.userId)}
      AND action_type='DOCUMENT_UPVOTED' AND reference_type='DOCUMENT' AND reference_id=${literal(docId)};`), '1');

    const summary = (await req('/moderation/karma/me?page=1&limit=1', { actor: s2 })).data;
    assert.ok(summary.currentKarma >= 22);
    assert.equal(summary.tier.dailyDownloadLimit, null);
    assert.equal(summary.tier.canCreateCustomGroup, true);
    assert.ok(summary.stats.totalEarned >= 17);
    assert.ok(summary.stats.breakdown.acceptedAnswers.count >= 1);
    assert.ok(summary.stats.breakdown.positiveVotes.count >= 1);
    assert.equal(summary.history.items.length, 1);
    assert.ok(summary.history.meta.total >= 2);

    const histPage2 = await req('/moderation/karma/history?page=2&limit=1', { actor: s2 });
    assert.equal(histPage2.data.length, 1);
    assert.notEqual(histPage2.data[0].id, summary.history.items[0].id);

    // Leaderboard privacy check: zero studentCode / email / anonymousHandle
    const lb = await req('/moderation/karma/leaderboard?limit=10', { actor: s2 });
    assert.ok(lb.data.length >= 1);
    const lbJson = JSON.stringify(lb.data);
    assert.equal(lbJson.includes('studentCode'), false);
    assert.equal(lbJson.includes('student_code'), false);
    assert.equal(lbJson.includes('@sis.hust.edu.vn'), false);
    assert.equal(lbJson.includes('anonymousHandle'), false);

    // Negative Karma student STILL has no download quota / posting / custom-group gate!
    // (s1 received -20 Karma in T4 from DOCUMENT soft removal)
    const s1Priv = (await req('/moderation/karma/privileges', { actor: s1 })).data;
    assert.equal(s1Priv.dailyDownloadLimit, null);
    assert.equal(s1Priv.remainingDownloadsToday, null);
    assert.equal(s1Priv.canPost, true);
    assert.equal(s1Priv.canCreateCustomGroup, true);
    assert.equal(s1Priv.karmaRestrictionsRetired, true);
  });
});
