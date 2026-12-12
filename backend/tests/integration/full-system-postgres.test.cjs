const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const test = require('node:test');
const { fixtureSql } = require('./m5-fixture.cjs');
const { literal } = require('./m1-loopback-db.cjs');
const { isolatedM5Application, seedM5Users, seedM5Catalog, password, origin } = require('./m5-local.cjs');

test('Full-system HTTP and real PostgreSQL', { skip: process.env.CAMPUS_FULL_SYSTEM_FIXTURE !== '1' }, async t => {
  const sql = fixtureSql();
  assert.equal(await sql("SELECT to_regprocedure('campus_conversations(uuid)') IS NOT NULL"), 't');
  const { app, hashPassword } = isolatedM5Application(sql);
  const tag = randomUUID().slice(0, 8);
  const emails = Object.fromEntries(['student1','student2','student3','unverified','mod'].map(k =>
    [k, `m5-auto-${tag}-${k}@sis.hust.edu.vn`]));
  await seedM5Users(sql, hashPassword, emails);
  await seedM5Catalog(sql);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;
  async function request(route, actor, method = 'GET', data, status = 200) {
    const r = await fetch(base + route, {
      method, headers: { Origin: origin, 'X-Campus-Session': '1',
        ...(actor ? { Authorization: `Bearer ${actor.accessToken}` } : {}),
        ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    const body = await r.json();
    assert.ok([status].flat().includes(r.status), `${method} ${route}: ${r.status} ${body.error?.code ?? ''} expected ${status}`);
    return { ...body, status: r.status };
  }
  const [a,b,c,unverified,mod] = await Promise.all(Object.values(emails).map(async email =>
    (await request('/identity/login', null, 'POST', { email, password })).data));
  const { data: catalog } = await request('/identity/catalog');
  const course = catalog.courses.find(row => row.code === 'IT5990');
  const other = catalog.faculties.find(row => row.id !== course.faculty_id);
  const uuid = x => literal(x, 'uuid');
  const privacy = value => assert.doesNotMatch(JSON.stringify(value),
    /@sis\.hust\.edu\.vn|M5 Class Private|anonymous_handle|class_name|m5-auto-/);
  const upload = {
    courseId: course.id, facultyId: course.faculty_id, semester: '2026.1', docType: 'SUMMARY_NOTE',
    title: `Synthetic M3 ${tag}`, fileUrl: `https://academic.invalid/${tag}.pdf`, fileName: 'notes.pdf',
  };
  const groupInput = { courseId: course.id, semester: '2026.1', groupName: `Synthetic M4 ${tag}`, maxMembers: 2,
    slots: [{ roleName: 'Backend', requiredSkills: ['SQL'], quantityNeeded: 1 }] };

  await t.test('resource search, URL handling, ownership, archive and reporting visibility', async () => {
    for (const role of ['anon','authenticated']) {
      for (const statement of [
        'SELECT file_url FROM public.documents LIMIT 0',
        'SELECT file_url FROM public.group_documents LIMIT 0',
        'SELECT archive_reason FROM public.courses LIMIT 0',
        'SELECT content FROM public.messages LIMIT 0',
        'SELECT actor_id FROM public.notifications LIMIT 0',
        'SELECT id FROM public.housing_listings LIMIT 0',
        'SELECT public.campus_conversations(NULL)',
      ]) await assert.rejects(sql(`SET ROLE ${role}; ${statement};`), err => err.pgCode === '42501');
    }
    assert.equal(await sql(`SELECT bool_and(relrowsecurity) FROM pg_class WHERE oid IN
      ('public.documents'::regclass,'public.group_documents'::regclass,'public.messages'::regclass,
       'public.notifications'::regclass);`), 't');
    await request('/resources/upload', null, 'POST', upload, 401);
    await request('/resources/upload', unverified, 'POST', upload, 403);
    await request('/resources/upload', a, 'POST', { ...upload, fileUrl: 'data:text/plain,unsafe' }, 400);
    await request('/resources/upload', a, 'POST', { ...upload, facultyId: other.id }, 400);
    const { data: d } = await request('/resources/upload', a, 'POST', upload, 201);
    privacy(d); assert.equal(d.uploader.student_code, null);
    const path = `/resources/${d.id}`;
    const list = await request(`/resources?courseCode=IT5990&semester=2026.1&q=${tag}&limit=1`);
    assert.equal(list.meta.total, 1); assert.equal(list.data[0].id, d.id);
    assert.equal((await request('/resources?courseCode=ZZ9999', null, 'GET', undefined, 404)).error.code, 'COURSE_NOT_FOUND');
    assert.equal((await request('/resources/mine', a)).data[0].id, d.id);
    await request(path, b, 'PATCH', { title: 'Denied edit' }, 403);
    assert.equal((await request(path, a, 'PATCH', { title: `Updated ${tag}` })).data.title, `Updated ${tag}`);
    const [first, second] = await Promise.all([1,2].map(() => request(path+'/download', b, 'POST', {})));
    assert.equal(first.data.downloadUrl, upload.fileUrl);
    assert.equal(first.data.downloadCount, 1);
    assert.equal(second.data.downloadCount, 1);
    await request('/moderation/reports', b, 'POST', { targetType: 'DOCUMENT', targetId: d.id, reasonCode: 'COPYRIGHT_WRONG_DOC' }, 201);
    const moderate = action => request(`/moderation/admin/content/DOCUMENT/${d.id}/moderate`, mod, 'POST',
      { action, reason: 'Integration test reason' });
    await moderate('HIDE_CONTENT');
    await request(path, null, 'GET', undefined, 404);
    await request(path, b, 'PATCH', { title: 'Denied hidden' }, 404);
    await request(path, a, 'DELETE', undefined, 409);
    await request(path+'/download', b, 'POST', {}, 404);
    await request(path+'/vote', b, 'POST', { voteType: 'UPVOTE' }, 404);
    const dup = await request('/resources/upload', b, 'POST', upload, 409);
    assert.doesNotMatch(JSON.stringify(dup), new RegExp(d.id));
    await moderate('RESTORE_CONTENT');
    await request(path, a, 'DELETE');
    await request(path, null, 'GET', undefined, 404);
    assert.equal(await sql(`SELECT count(*) FROM public.content_reports WHERE target_id=${literal(d.id)}`), '1');

    const archCode = `T${tag.toUpperCase()}`;
    const archId = await sql(`INSERT INTO public.courses(code,name,faculty_id) VALUES
      (${literal(archCode)},'Archive fixture',${uuid(course.faculty_id)}) RETURNING id`);
    const historical = (await request('/resources/upload', a, 'POST', { ...upload, courseId: archId }, 201)).data;
    await sql(`UPDATE public.courses SET archived_at=now() WHERE id=${uuid(archId)}`);
    await request('/resources/upload', a, 'POST', { ...upload, courseId: archId }, 409);
    await request('/study-groups', a, 'POST', { ...groupInput, courseId: archId }, 409);
    assert.equal((await request(`/resources?courseCode=${archCode}`)).data[0].id, historical.id);
    await request(`/resources/${historical.id}`, a, 'PATCH', { title: 'Historical metadata correction' });
  });

  await t.test('resource vote, counters and Karma commit or roll back together', async () => {
    const { data: d } = await request('/resources/upload', a, 'POST', { ...upload, fileName: 'vote.pdf' }, 201);
    const route = `/resources/${d.id}/vote`;
    const vote = actor => request(route, actor, 'POST', { voteType: 'UPVOTE' });
    await request(route, a, 'POST', { voteType: 'UPVOTE' }, 403);
    await sql(`CREATE FUNCTION public.campus_test_fail_vote() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'Synthetic ledger failure'; END $$;
      CREATE TRIGGER campus_test_fail_vote BEFORE INSERT ON public.karma_ledger
        FOR EACH ROW WHEN (new.reference_id=${literal(d.id)}) EXECUTE FUNCTION public.campus_test_fail_vote();`);
    try {
      await request(route, b, 'POST', { voteType: 'UPVOTE' }, 500);
      assert.equal(await sql(`SELECT upvote_count=0 AND NOT EXISTS (SELECT FROM public.document_votes
        WHERE document_id=d.id) FROM public.documents d WHERE id=${uuid(d.id)}`), 't');
    } finally {
      await sql('DROP TRIGGER campus_test_fail_vote ON public.karma_ledger; DROP FUNCTION public.campus_test_fail_vote();');
    }
    await Promise.all([vote(b), vote(c)]);
    await vote(b); await vote(b);
    assert.equal(await sql(`SELECT (SELECT upvote_count FROM public.documents WHERE id=${uuid(d.id)})=2
      AND (SELECT count(*) FROM public.document_votes WHERE document_id=${uuid(d.id)})=2
      AND (SELECT sum(points_delta) FROM public.karma_ledger WHERE reference_id=${literal(d.id)})=5
      AND (SELECT karma_points FROM public.users WHERE id=${uuid(a.user.userId)})=5`), 't');
  });

  await t.test('last-slot approval, task/document ACL, leadership and revocation', async () => {
    await request('/study-groups', unverified, 'POST', groupInput, 403);
    const { data: group } = await request('/study-groups', a, 'POST', groupInput, 201);
    const root = `/study-groups/${group.id}`;
    const { data: workspace } = await request(root+'/workspace', a);
    const { data: found, meta } = await request(`/study-groups?courseCode=IT5990&search=${tag}&roleName=Back&limit=1`, b);
    assert.equal(meta.total, 1); assert.equal(found[0].id, group.id);
    assert.deepEqual(found[0].members, []);
    privacy(workspace);
    const apply = actor => request(root+'/apply', actor, 'POST',
      { slotId: workspace.slots[0].id, coverLetter: 'I want to help this study group.' }, 201);
    const apps = await Promise.all([apply(b), apply(c)]);
    const review = (app, status = [200,409]) =>
      request(root+`/applications/${app.data.id}`, a, 'PATCH', { status: 'APPROVED' }, status);
    await sql(`CREATE FUNCTION public.campus_test_fail_participant() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN RAISE EXCEPTION 'Synthetic participant insertion failure'; END $$;
      CREATE TRIGGER campus_test_fail_participant BEFORE INSERT ON public.conversation_participants FOR EACH ROW
        WHEN (new.conversation_id=${uuid(workspace.conversationId)}) EXECUTE FUNCTION public.campus_test_fail_participant();`);
    try {
      await review(apps[0], 500);
      assert.equal(await sql(`SELECT (SELECT count(*) FROM public.group_members WHERE group_id=${uuid(group.id)})=1
        AND (SELECT quantity_filled FROM public.recruitment_slots WHERE group_id=${uuid(group.id)})=0
        AND (SELECT status FROM public.group_applications WHERE id=${uuid(apps[0].data.id)})='PENDING'`), 't');
    } finally {
      await sql(`DROP TRIGGER campus_test_fail_participant ON public.conversation_participants;
        DROP FUNCTION public.campus_test_fail_participant();`);
    }
    const results = await Promise.all(apps.map(x => review(x)));
    assert.equal(results.filter(r => r.status === 200).length, 1);
    const member = results[0].status === 200 ? b : c;
    const outsider = member === b ? c : b;
    await review(apps[member === b ? 0 : 1], 409);
    assert.equal(await sql(`SELECT (SELECT count(*) FROM public.group_members WHERE group_id=${uuid(group.id)})=2
      AND (SELECT quantity_filled FROM public.recruitment_slots WHERE group_id=${uuid(group.id)})=1
      AND (SELECT count(*) FROM public.conversation_participants WHERE conversation_id=${uuid(workspace.conversationId)})=2`), 't');
    await request(root+'/workspace', outsider, 'GET', undefined, 403);
    await request(root+'/workspace', mod, 'GET', undefined, 403);
    await request(root+'/documents', outsider, 'GET', undefined, 403);
    await request(root+'/leave', a, 'POST', {}, 400);
    await request(root+'/tasks', outsider, 'POST', { title: 'Denied task' }, 403);
    await request(root+'/tasks', a, 'POST', { title: 'Wrong assignee', assigneeId: outsider.user.userId }, 403);
    await request(root+'/tasks', a, 'POST', { title: 'Invalid deadline', dueDate: '2027-02-30T00:00:00Z' }, 400);
    const task = (await request(root+'/tasks', a, 'POST', { title: 'Study together', assigneeId: member.user.userId,
      dueDate: '2027-01-01T00:00:00Z' }, 201)).data;
    const done = (await request(root+`/tasks/${task.id}`, member, 'PATCH', { status: 'DONE' })).data;
    assert.ok(done.completed_at);
    const reopened = (await request(root+`/tasks/${task.id}`, a, 'PATCH', { status: 'TODO' })).data;
    assert.equal(reopened.completed_at, null);
    const link = { title: 'Group notes', fileUrl: 'https://academic.invalid/group-notes' };
    const doc = (await request(root+'/documents', a, 'POST', link, 201)).data;
    assert.equal(doc.file_size_bytes, null);
    privacy((await request(root+'/documents', member)).data);
    await request(root+`/documents/${doc.id}`, member, 'DELETE', undefined, 403);
    const chat = `/communication/conversations/${workspace.conversationId}/messages`;
    await request(chat, outsider, 'GET', undefined, 403);
    privacy((await request(chat, member, 'POST', { content: 'Group chat message' }, 201)).data);
    await request(root+'/transfer-lead', a, 'POST', { targetUserId: member.user.userId });
    await request(root, a, 'PATCH', { groupName: 'Not allowed' }, 403);
    await request(root+`/members/${a.user.userId}`, member, 'DELETE');
    await request(root+'/workspace', a, 'GET', undefined, 403);
    await request(root+'/documents', a, 'GET', undefined, 403);
    await request(root+'/tasks', a, 'POST', { title: 'Denied after removal' }, 403);
    await request(chat, a, 'GET', undefined, 403);
    await request(chat, a, 'POST', { content: 'Denied after removal' }, 403);
    assert.ok(!(await request('/communication/conversations', a)).data.some(x => x.id === workspace.conversationId));
    assert.equal(await sql(`SELECT count(*) FROM public.messages WHERE conversation_id=${uuid(workspace.conversationId)}`), '2');
    assert.equal(await sql(`SELECT count(*) FROM public.kanban_tasks WHERE id=${uuid(task.id)} AND assignee_id IS NULL`), '0',
      'Removing the former lead must not unassign the remaining lead');
    assert.equal(await sql(`SELECT count(*) FROM public.karma_ledger WHERE action_type LIKE '%TASK%'
      AND user_id IN (${uuid(a.user.userId)},${uuid(member.user.userId)})`), '0');
  });

  await t.test('DM eligibility, tied history pagination beyond 50, suspension and notification redaction', async () => {
    const direct = '/communication/conversations/direct';
    await request(direct, a, 'POST', { targetUserId: a.user.userId }, 400);
    await request(direct, a, 'POST', { targetUserId: unverified.user.userId }, 403);
    await request(direct, a, 'POST', { targetUserId: randomUUID() }, 404);
    const pair = await Promise.all([
      request(direct, a, 'POST', { targetUserId: b.user.userId }, 201),
      request(direct, b, 'POST', { targetUserId: a.user.userId, initialMessage: 'First direct message' }, 201),
    ]);
    assert.equal(pair[0].data.id, pair[1].data.id);
    const id = pair[0].data.id;
    const chat = `/communication/conversations/${id}/messages`;
    await request(chat, c, 'GET', undefined, 403);
    await request(chat, a, 'POST', { messageType: 'SYSTEM', content: 'Denied' }, 400);
    await sql(`INSERT INTO public.messages(conversation_id,sender_id,content,created_at)
      SELECT ${uuid(id)},${uuid(a.user.userId)},'Synthetic history '||n,'2026-01-01T12:00:00.123456Z'
      FROM generate_series(1,60) n`);
    const first = await request(chat, b);
    assert.equal(first.data.length, 50); assert.ok(first.meta.hasMore); privacy(first.data);
    const older = await request(`${chat}?cursor=${encodeURIComponent(first.meta.nextCursor)}`, b);
    assert.equal(older.data.length, 11); assert.equal(new Set([...first.data,...older.data].map(x => x.id)).size, 61);
    const notices = '/communication/notifications';
    const question = (await request('/feed/posts', a, 'POST', { postType: 'QUESTION', isAnonymous: true,
      title: `Anonymous synthetic ${tag}`, contentBody: 'Explain this integration test question.' }, 201)).data;
    const legacy = await sql(`INSERT INTO public.notifications(recipient_id,actor_id,type,title,body,reference_type,reference_id)
      VALUES(${uuid(b.user.userId)},${uuid(a.user.userId)},'ANSWER_ACCEPTED','Legacy synthetic','No identifying copy','POST',${uuid(question.id)})
      RETURNING id`);
    const legacyReply = await sql(`INSERT INTO public.notifications(recipient_id,actor_id,type,title,body)
      VALUES(${uuid(b.user.userId)},${uuid(a.user.userId)},'POST_REPLY','Legacy reply','No identifying copy') RETURNING id`);
    const inbox = (await request(notices, b)).data;
    for (const noticeId of [legacy,legacyReply]) {
      const redacted = inbox.items.find(x => x.id === noticeId);
      assert.equal(redacted.actor, null); assert.equal(redacted.actor_id, null);
      assert.equal((await request(notices+'/read', c, 'PATCH', { notificationId: noticeId })).data.updated, false);
    }
    assert.equal(await sql(`SELECT count(*) FROM public.notifications WHERE id IN (${uuid(legacy)},${uuid(legacyReply)})
      AND actor_id IS NOT NULL AND NOT is_read`), '2');
    const page1 = await request(notices+'?limit=1', b);
    const page2 = await request(notices+'?limit=1&page=2', b);
    assert.notEqual(page1.data.items[0].id, page2.data.items[0].id);
    assert.equal(page1.data.unreadCount, page2.data.unreadCount);
    await request(notices+'/read', b, 'PATCH', { notificationId: legacy });
    assert.equal((await request(notices+'?unread=true', b)).data.unreadCount, inbox.unreadCount-1);
    await request(notices+'/read', b, 'PATCH', {});
    assert.equal((await request(notices, b)).data.unreadCount, 0);
    await request(`/moderation/admin/users/${b.user.userId}/sanction`, mod, 'POST',
      { action: 'TEMPORARY_BAN', reason: 'Integration fixture suspension', durationDays: 1 });
    await request(chat, b, 'GET', undefined, [401,403]);
    await request(chat, a, 'POST', { content: 'Unavailable recipient' }, 403);
    await request(notices, b, 'GET', undefined, [401,403]);
    await request(`/moderation/admin/users/${b.user.userId}/restore`, mod, 'POST',
      { reason: 'Integration fixture restoration' });
    await request(chat, b, 'GET', undefined, [401,403]);
  });
});
