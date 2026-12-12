const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const test = require('node:test');
const { fixtureSql } = require('./m2-fixture.cjs');
const { literal } = require('./m1-loopback-db.cjs');
const { isolatedApplication, seedUsers, seedCatalog, password, origin } = require('./m2-local.cjs');

test('M2 real authentication → Express → isolated PostgreSQL', { skip: process.env.M2_ALLOW_ISOLATED_TEST !== '1' }, async t => {
  const sql = process.env.M2_USE_M5_FIXTURE === '1'
    ? require('./m5-fixture.cjs').fixtureSql()
    : fixtureSql();
  assert.equal(await sql("SELECT to_regprocedure('public.m2_feed(uuid,jsonb)') IS NOT NULL;"), 't');
  const { app, hashPassword } = isolatedApplication(sql);
  await seedCatalog(sql);
  const run = randomUUID().split('-')[0];
  const emails = Object.fromEntries(['a','b','unverified','staff'].map(kind => [kind, `m2-auto-${run}-${kind}@sis.hust.edu.vn`]));
  await seedUsers(sql, hashPassword, emails);
  const server = app.listen(0,'127.0.0.1');
  t.after(() => server.close());
  await once(server,'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/v1`;
  async function req(route, { actor, method = 'GET', data, status = 200, cookie } = {}) {
    const response = await fetch(base + route, { method, headers: {
      Origin: origin, 'X-Campus-Session':'1',
      ...(actor?.accessToken ? { Authorization: `Bearer ${actor.accessToken}` } : {}),
      ...(data !== undefined ? { 'Content-Type':'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
    }, body: data !== undefined ? JSON.stringify(data) : undefined });
    const payload = await response.json();
    assert.ok((Array.isArray(status) ? status : [status]).includes(response.status),
      `${method} ${route}: ${response.status} ${payload.error?.code ?? ''}, expected ${status}`);
    return { ...payload, status: response.status, cookie: response.headers.get('set-cookie')?.split(';')[0], cache: response.headers.get('cache-control') };
  }
  async function login(email) {
    const { data, cookie } = await req('/identity/login', { method:'POST', data:{email,password} });
    assert.ok(data.accessToken && cookie);
    return { ...data, cookie };
  }
  const [a,b,unverified,staff] = await Promise.all(Object.values(emails).map(login));
  const { data: catalog } = await req('/identity/catalog');
  const it = catalog.courses.find(c => c.code === 'IT2990');
  const mi = catalog.courses.find(c => c.code === 'MI2990');
  const title = `M2 ${run} literal %_(,) question`;
  const methods = {
    post: (actor,data,status=201) => req('/feed/posts',{actor,method:'POST',data,status}),
    patch: (actor,id,data,status=200) => req(`/feed/posts/${id}`,{actor,method:'PATCH',data,status}),
    remove: (actor,id,status=200) => req(`/feed/posts/${id}`,{actor,method:'DELETE',status}),
    detail: (id,actor,status=200) => req(`/feed/posts/${id}`,{actor,status}),
    comment: (actor,id,data,status=201) => req(`/feed/posts/${id}/comments`,{actor,method:'POST',data,status}),
    vote: (actor,type,id,voteType,status=200) => req(`/feed/${type}/${id}/vote`,{actor,method:'POST',data:{voteType,set:true},status}),
    accept: (actor,post,id,status=200) => req(id ? `/feed/posts/${post}/comments/${id}/accept` : `/feed/posts/${post}/accepted-answer`,
      {actor,method:id?'PATCH':'DELETE',status}),
    report: (actor,type,id,status=200,reasonCode='LEAKED_EXAM') => req('/moderation/reports',
      {actor,method:'POST',data:{targetType:type,targetId:id,reasonCode},status}),
    resolve: (actor,type,id,status) => req(`/moderation/admin/queue/${type}/${id}/resolve`,
      {actor,method:'PATCH',data:{status,reason:'Quyết định kiểm duyệt fixture'}}),
  };
  const original = { feedScope:'CAMPUS', postType:'QUESTION', isAnonymous:true, title,
    contentBody:'Nội dung tổng hợp để kiểm thử #IT2990', courseTagIds:[mi.id],
    attachments:[{ fileUrl:'https://docs.invalid/reference',fileName:'Nguồn tham khảo' }] };
  const json = async query => JSON.parse(await sql(query));
  const id = value => literal(value,'uuid');
  async function privateProjection(dto, actor) {
    assert.equal(dto.author_id, undefined);
    assert.equal(dto.author?.id, undefined);
    assert.equal(dto.author?.anonymous_avatar, null);
    const body = JSON.stringify(dto);
    for (const value of [actor.user.userId, actor.user.email, 'M2 Class Private', 'student_code', 'full_name']) {
      assert.equal(body.includes(value), false);
    }
  }

  await t.test('service-only grants including raw author columns and private follow data', async () => {
    assert.equal(await sql(`SELECT count(*) FROM (VALUES ('anon'),('authenticated')) AS roles(role_name)
      WHERE NOT has_column_privilege(role_name,'public.posts','author_id','SELECT')
      AND NOT has_table_privilege(role_name,'public.course_reviews','SELECT')
      AND NOT has_table_privilege(role_name,'public.course_follows','SELECT')
      AND NOT has_function_privilege(role_name,'public.m2_feed(uuid,jsonb)','EXECUTE');`), '2');
    assert.equal(await sql("SELECT has_function_privilege('service_role','public.m2_feed(uuid,jsonb)','EXECUTE');"), 't');
  });

  let question;
  await t.test('scope consistency, public cross-scope navigation, literal search and stable page totals', async () => {
    await methods.post(unverified,original,403);
    await methods.post(null,original,401);
    await methods.post(a,{...original,postType:'ANNOUNCEMENT',isAnonymous:false},403);
    await methods.post(staff,{...original,postType:'ANNOUNCEMENT'},400);
    await methods.post(staff,{...original,postType:'ANNOUNCEMENT',isAnonymous:false});
    await methods.post(a,{...original,feedScope:'COURSE',courseId:it.id,facultyId:mi.faculty_id},400);
    await methods.post(a,{...original,feedScope:'DEPARTMENT'},400);
    await methods.post(a,{...original,feedScope:'CAMPUS',courseId:it.id},400);
    await methods.post(a,{...original,attachments:[{fileUrl:'file:///tmp/no',fileName:'Blocked'}]},400);
    ({ data: question } = await methods.post(a,original));
    await privateProjection(question,a);
    assert.equal(question.permissions.canEdit,true);
    assert.equal(question.attachments[0].file_name,'Nguồn tham khảo');
    assert.deepEqual(question.courseTags.map(c=>c.code),['IT2990','MI2990']);
    const member = await methods.post(b,{...original,feedScope:'DEPARTMENT',facultyId:mi.faculty_id,postType:'DISCUSSION'});
    for (const code of ['IT2990','MI2990']) {
      const list = await req(`/course-reviews/forum/search?courseCode=${code}&q=${encodeURIComponent(run)}&answered=false`, {actor:unverified});
      assert.deepEqual(list.data.map(row=>row.id),[question.id]);
      await privateProjection(list.data[0],a);
      assert.equal(list.data[0].permissions.canAcceptAnswer,false);
    }
    const first = await req(`/feed?scope=CAMPUS&postType=QUESTION&q=${encodeURIComponent('%_(,)')}&limit=1`);
    assert.ok(first.data.some(p=>p.title.includes('%_(,)')));
    const after = await req(`/feed?q=${run}&limit=1&page=999`);
    assert.equal(after.data.length,0); assert.ok(after.meta.total >= 3);
    const dept = await req(`/feed?scope=DEPARTMENT&facultyId=${mi.faculty_id}&q=${run}`);
    assert.deepEqual(dept.data.map(row=>row.id),[member.data.id]);
    await req('/feed?courseCode=',{status:400});
    await req('/feed?courseCode=ZZ9999',{status:404});
    for (const bad of ['limit=51','page=0','courseId=nope','courseCode[]=IT2990','answered=maybe','sort=anything']) await req(`/feed?${bad}`,{status:400});
    await req('/course-reviews/forum/search?courseCode=%20',{status:400});
    await req('/course-reviews/forum/search?onlyAccepted=true&answered=false',{status:400});
    assert.match((await methods.detail(question.id,a)).cache,/private, no-store/);
  });

  await t.test('own edit privacy, immutable context and rollback of post/tag/attachment writes', async () => {
    await methods.patch(b,question.id,{title:'Cross user mutation'},403);
    await methods.remove(staff,question.id,403);
    for (const field of ['authorId','feedScope','isAnonymous','postType','courseId','facultyId']) {
      await methods.patch(a,question.id,{[field]:'ignored?'},400);
    }
    await methods.patch(a,question.id,{ title:'Should roll back', courseTagIds:[randomUUID()] },404);
    assert.equal((await methods.detail(question.id,a)).data.title,title);
    const result = await methods.patch(a,question.id,{title:`M2 ${run} revised`,
      contentBody:'M2 edited sample content', courseTagIds:[mi.id],
      attachments:[{fileName:'Edited', fileUrl:'https://docs.invalid/edited'}]});
    await privateProjection(result.data,a);
    assert.equal(result.data.courseTags.length,1);
    assert.equal(result.data.courseTags[0].code,'MI2990');
    await assert.rejects(sql(`SELECT public.m2_save_post(${id(a.user.userId)},${id(question.id)},
      ${literal({title:'Must not persist',courseTagIds:[it.id],attachments:[{fileName:'Will fail',fileUrl:'https://docs.invalid/fail',fileType:'text/plain',fileSize:-1}]},'jsonb')});`,
    {service:true}), error => error.pgCode === '23514');
    const unchanged = (await methods.detail(question.id,a)).data;
    assert.equal(unchanged.title,result.data.title);
    assert.equal(unchanged.attachments[0].file_name,'Edited');
    assert.deepEqual(unchanged.courseTags,result.data.courseTags);
  });

  let answer, second, descendant, ownAnswer;
  await t.test('concurrent comments and nested replies preserve privacy and visible counters', async () => {
    const comment = contentBody => ({contentBody,isAnonymous:true});
    const result = await Promise.all([
      methods.comment(b,question.id,comment('First root answer')),
      methods.comment(staff,question.id,comment('Second root answer')),
      methods.comment(a,question.id,comment('Own answer not eligible')),
    ]);
    [answer,second,ownAnswer] = result.map(x=>x.data);
    await privateProjection(answer,b);
    const reply = await methods.comment(a,question.id,{...comment('Nested reply'),parentCommentId:answer.id});
    descendant = (await methods.comment(b,question.id,{...comment('Nested descendant'),parentCommentId:reply.data.id})).data;
    const list = (await methods.detail(question.id,a)).data;
    assert.equal(list.comment_count,5);
    assert.equal(list.comments.find(c=>c.id===answer.id).replies[0].replies[0].id,descendant.id);
    assert.equal(list.comments.find(c=>c.id===ownAnswer.id).canBeAccepted,false);
    await privateProjection(list.comments.find(c=>c.id===answer.id),b);
    await methods.comment(unverified,question.id,comment('Denied'),403);
    const other = (await methods.post(b,{ title:`Other ${run}`,contentBody:'Synthetic another post.' })).data;
    await methods.comment(a,other.id,{...comment('Cross-thread denied'),parentCommentId:answer.id},404);
    await methods.accept(a,question.id,descendant.id,404);
    await methods.accept(a,question.id,ownAnswer.id,403);
    await methods.accept(staff,question.id,answer.id,403);
  });

  await t.test('duplicate/switch/cancel votes, persisted viewer state and one shared Karma award', async () => {
    await methods.vote(a,'posts',question.id,'UPVOTE',403);
    await methods.vote(b,'comments',answer.id,'UPVOTE',403);
    await methods.vote(unverified,'posts',question.id,'UPVOTE',403);
    await Promise.all(Array.from({length:4},()=>methods.vote(b,'posts',question.id,'UPVOTE')));
    await methods.vote(staff,'posts',question.id,'DOWNVOTE');
    const counted = (await methods.detail(question.id,b)).data;
    assert.equal(counted.upvote_count,1); assert.equal(counted.downvote_count,1); assert.equal(counted.currentVote,'UPVOTE');
    assert.equal((await methods.detail(question.id)).data.currentVote,null);
    assert.equal((await methods.vote(b,'posts',question.id,'HELPFUL')).data.helpful_count,1);
    const canceled = (await methods.vote(b,'posts',question.id,null)).data;
    assert.equal(canceled.currentVote,null); assert.equal(canceled.helpful_count,0);
    assert.equal(await sql(`SELECT count(*) FROM public.karma_ledger WHERE reference_id=${literal(question.id)}
      AND action_type='POST_OR_COMMENT_UPVOTED';`),'1');
    await methods.vote(a,'comments',answer.id,'HELPFUL');
    assert.equal((await methods.detail(question.id,a)).data.comments.find(x=>x.id===answer.id).currentVote,'HELPFUL');
  });

  await t.test('accepted answer switching/clearing, repeated and concurrent operations, anonymous notices', async () => {
    const repeated = await Promise.all(Array.from({length:3},()=>methods.accept(a,question.id,answer.id)));
    assert.deepEqual(repeated.map(r=>r.data.karmaAwarded).sort((x,y)=>x-y),[0,0,15]);
    await Promise.all([methods.accept(a,question.id,second.id),methods.accept(a,question.id,answer.id)]);
    let detail = (await methods.detail(question.id,a)).data;
    assert.deepEqual(detail.comments.filter(c=>c.is_accepted).map(c=>c.id),[detail.accepted_comment_id]);
    const notices = await json(`SELECT jsonb_agg(actor_id) FROM public.notifications
      WHERE type='ANSWER_ACCEPTED' AND reference_url=${literal(`/feed/posts/${question.id}`)};`);
    assert.deepEqual(notices,[null,null]);
    assert.equal((await methods.accept(a,question.id,null)).data.acceptedCommentId,null);
    assert.equal((await methods.accept(a,question.id,answer.id)).data.karmaAwarded,0);
    detail = (await req(`/feed?answered=true&q=${run}`)).data[0];
    assert.equal(detail.accepted_comment_id,answer.id);
  });

  await t.test('moderation removes a full branch, clears acceptance and never resurrects owner removal', async () => {
    await methods.report(a,'COMMENT',answer.id,201);
    await methods.report(a,'COMMENT',answer.id,409);
    await methods.report(b,'COMMENT',answer.id,201);
    const hidden = await methods.report(staff,'COMMENT',answer.id,201);
    assert.equal(hidden.data.autoHidden,true);
    const detail = (await methods.detail(question.id,a)).data;
    assert.equal(detail.comment_count,2);
    assert.equal(detail.accepted_comment_id,null);
    assert.ok(!JSON.stringify(detail).includes(descendant.id));
    await methods.vote(a,'comments',descendant.id,'UPVOTE',404);
    await methods.comment(a,question.id,{contentBody:'Cannot reply',parentCommentId:descendant.id},404);
    await methods.report(a,'COMMENT',descendant.id,404);
    await methods.resolve(staff,'COMMENT',answer.id,'RESOLVED_DISMISSED');
    const restored = (await methods.detail(question.id,a)).data;
    assert.equal(restored.comment_count,5);
    assert.equal(restored.accepted_comment_id,null);
    await methods.accept(a,question.id,answer.id);
    await methods.report(b,'POST',question.id,201);
    await methods.remove(a,question.id);
    await methods.remove(a,question.id);
    await methods.resolve(staff,'POST',question.id,'RESOLVED_DISMISSED');
    await methods.detail(question.id,undefined,404);
    await methods.vote(b,'posts',question.id,'UPVOTE',404);
    await methods.comment(b,question.id,{contentBody:'Cannot reply to removed'},404);
    assert.equal(await sql(`SELECT status='DELETED' AND owner_removed_at IS NOT NULL AND accepted_comment_id IS NULL
      AND (SELECT count(*) FROM public.comments WHERE post_id=p.id)=5
      AND EXISTS(SELECT FROM public.content_reports WHERE target_id=p.id::text) FROM public.posts p WHERE id=${id(question.id)};`),'t');
    const { data: hiddenPost } = await methods.post(staff, { ...original, title: `Hidden ${run}`, isAnonymous: false });
    await methods.report(a, 'POST', hiddenPost.id, 201);
    await methods.report(b, 'POST', hiddenPost.id, 201);
    assert.equal((await methods.report(staff, 'POST', hiddenPost.id, 201)).data.autoHidden, true);
    await methods.remove(staff, hiddenPost.id, 404);
    const staffKarmaBefore = Number(await sql(`SELECT karma_points FROM public.users WHERE id=${id(staff.user.userId)};`));
    await methods.resolve(staff, 'POST', hiddenPost.id, 'RESOLVED_REMOVED');
    assert.equal(Number(await sql(`SELECT karma_points FROM public.users WHERE id=${id(staff.user.userId)};`)), staffKarmaBefore - 20);
  });

  await t.test('private idempotent follows across fresh real login, no unverified follow or forged owner', async () => {
    await req('/feed/follows',{status:401}); await req('/feed/follows',{actor:unverified,status:403});
    await req('/feed/follows/ZZ9999',{actor:a,method:'PUT',status:404});
    await Promise.all(Array.from({length:4},()=>req('/feed/follows/IT2990',{actor:a,method:'PUT',data:{userId:b.user.userId}})));
    assert.deepEqual((await req('/feed/follows',{actor:b})).data,[]);
    await req('/identity/logout',{method:'POST',actor:a,cookie:a.cookie});
    const again = await login(emails.a);
    assert.deepEqual((await req('/feed/follows',{actor:again})).data.map(c=>c.code),['IT2990']);
    await Promise.all([req('/feed/follows/IT2990',{actor:again,method:'DELETE'}),req('/feed/follows/IT2990',{actor:again,method:'DELETE'})]);
    assert.deepEqual((await req('/feed/follows',{actor:again})).data,[]);
    Object.assign(a,again);
  });

  await t.test('a hide racing votes, replies and answer selection produces no visible orphan or accepted pointer', async () => {
    const {data: p} = await methods.post(a,{...original,title:`Race ${run}`});
    const {data: root} = await methods.comment(b,p.id,{contentBody:'Root answer for moderation race'});
    await methods.report(a,'COMMENT',root.id,201);
    await methods.report(b,'COMMENT',root.id,201);
    const [hidden] = await Promise.all([
      methods.report(staff,'COMMENT',root.id,201),
      methods.vote(a,'comments',root.id,'HELPFUL',[200,404]),
      methods.accept(a,p.id,root.id,[200,404]),
      methods.comment(staff,p.id,{parentCommentId:root.id,contentBody:'Parallel reply'},[201,404]),
    ]);
    assert.equal(hidden.data.autoHidden,true);
    const state = (await methods.detail(p.id,a)).data;
    assert.equal(state.accepted_comment_id,null); assert.equal(state.comment_count,0);
    assert.deepEqual(state.comments,[]);
    const stored = await json(`SELECT to_jsonb(c) FROM (SELECT is_accepted, helpful_count,
      (SELECT count(*) FROM public.votes WHERE target_type='COMMENT' AND target_id=${id(root.id)}) AS votes
      FROM public.comments WHERE id=${id(root.id)}) c;`);
    assert.equal(stored.is_accepted,false);
    assert.equal(stored.helpful_count,stored.votes);
  });

  await t.test('Karma persistence failure rolls back the vote, counters and ledger together', async () => {
    const {data: p} = await methods.post(a,{...original,title:`Rollback ${run}`});
    const initial = Number(await sql(`SELECT karma_points FROM public.users WHERE id=${id(a.user.userId)};`));
    try {
      await sql(`UPDATE public.users SET karma_points=2147483647 WHERE id=${id(a.user.userId)} AND email LIKE 'm2-auto-%';`);
      await methods.vote(b,'posts',p.id,'UPVOTE',500);
      const state = (await methods.detail(p.id,b)).data;
      assert.equal(state.upvote_count,0); assert.equal(state.currentVote,null);
      assert.equal(await sql(`SELECT count(*) FROM public.karma_ledger WHERE reference_id=${literal(p.id)};`),'0');
    } finally {
      await sql(`UPDATE public.users SET karma_points=${initial} WHERE id=${id(a.user.userId)} AND email LIKE 'm2-auto-%';`);
    }
  });

  await t.test('anonymous/named reviews, concurrent duplicate conflict and five published-only aggregates', async () => {
    const semester = `${2000+parseInt(run.slice(0,3),16)}.1`;
    const review = {courseId:it.id,semester,difficultyScore:1,workloadScore:2,gradingFairnessScore:3,
      teachingQualityScore:4,readingLoadScore:5,reviewContent:`Synthetic review ${run} valid content.`,tipsForJunior:'Test carefully.'};
    const create = (actor, data, status) => req('/course-reviews',{actor,method:'POST',data,status});
    await create(unverified,review,403);
    await create(a,{...review,readingLoadScore:6},400);
    const before = (await req('/course-reviews/courses/IT2990')).data.aggregate;
    const submitted = await Promise.all(Array.from({length:4},()=>create(a,{...review,lecturerId:null},[201,409])));
    const first = submitted.find(x=>x.status===201);
    assert.ok(first);
    assert.equal(submitted.filter(x=>x.error?.code==='DUPLICATE_REVIEW').length,3);
    await privateProjection(first.data.review,a);
    const named = await create(b,{...review,isAnonymous:false},201);
    assert.equal(named.data.review.author.id,b.user.userId);
    assert.equal(named.data.review.author.anonymous_handle,undefined);
    const after = (await req('/course-reviews/courses/IT2990')).data.aggregate;
    assert.equal(after.total_reviews,before.total_reviews+2);
    if (!before.total_reviews) assert.deepEqual(
      [after.avg_difficulty,after.avg_workload,after.avg_fairness,after.avg_teaching,after.avg_reading_load],[1,2,3,4,5]);
    for (const reporter of [a,b,staff]) await methods.report(reporter,'COURSE_REVIEW',first.data.review.id,201);
    const detail = (await req('/course-reviews/courses/IT2990')).data;
    assert.equal(detail.aggregate.total_reviews,after.total_reviews-1);
    assert.ok(!detail.reviews.some(r=>r.id===first.data.review.id));
    await methods.resolve(staff,'COURSE_REVIEW',first.data.review.id,'RESOLVED_DISMISSED');
    assert.equal((await req('/course-reviews/courses/IT2990')).data.aggregate.total_reviews,after.total_reviews);
    await req('/moderation/admin/actions',{actor:staff,method:'POST',status:201,data:{targetType:'COURSE_REVIEW',
      targetId:first.data.review.id,actionTaken:'DELETE_CONTENT',reason:'Synthetic removal for aggregate test'}});
    assert.equal((await req('/course-reviews/courses/IT2990')).data.aggregate.total_reviews,after.total_reviews-1);
    assert.equal(await sql(`SELECT status FROM public.course_reviews WHERE id=${id(first.data.review.id)};`),'DELETED');
  });

  await t.test('live suspension and ban reject old sessions and contributions without hiding public reads', async () => {
    for (const [actor,status] of [[b,'SUSPENDED'],[unverified,'BANNED']]) {
      assert.equal(await sql(`UPDATE public.users SET status=${literal(status,'public.user_status')}
        WHERE id=${id(actor.user.userId)} AND email LIKE 'm2-auto-%' RETURNING true;`),'t');
      await req('/feed',{actor,status:403});
      await methods.post(actor,original,403);
      await req('/identity/login',{method:'POST',data:{email:actor.user.email,password},status:403});
    }
    await req('/feed');
  });
});
