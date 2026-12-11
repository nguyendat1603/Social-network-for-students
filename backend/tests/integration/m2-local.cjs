const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { randomBytes } = require('node:crypto');
const { createTypeScriptLoader } = require('../../../scripts/test-typescript.cjs');
const { literal, makeLocalAdapter } = require('./m1-loopback-db.cjs');
const { fixtureSql, dir, root } = require('./m2-fixture.cjs');

const origin = 'http://localhost:5173';
const password = 'Campus-M2-Local-Only!42';
const accounts = {
  a: 'm2-local-a@sis.hust.edu.vn', b: 'm2-local-b@sis.hust.edu.vn',
  unverified: 'm2-local-unverified@sis.hust.edu.vn', staff: 'm2-local-staff@sis.hust.edu.vn',
};
const u = 'uuid', b = 'boolean', txt = 'text', json = 'jsonb';
const extraRpc = {
  m2_feed: { p_viewer: u, p_filter: json },
  m2_post_detail: { p_post: u, p_viewer: u },
  m2_save_post: { p_actor: u, p_post: u, p_input: json },
  m2_remove_own_post: { p_actor: u, p_post: u },
  m2_create_comment: { p_actor: u, p_post: u, p_input: json },
  m2_vote: { p_actor: u, p_type: 'public.vote_target_type', p_target: u, p_vote: 'public.vote_type', p_set: b },
  m2_accept_answer: { p_actor: u, p_post: u, p_comment: u },
  m2_follows: { p_actor: u, p_code: txt, p_follow: b },
  m2_review_directory: { p_faculty: u },
  m2_review_detail: { p_code: txt },
  m2_create_review: { p_actor: u, p_input: json },
  m2_record_karma: { p_user: u, p_actor: u, p_action: txt, p_delta: 'int', p_type: txt, p_ref: txt },
  m2_submit_report: { p_actor: u, p_type: txt, p_target: u, p_reason: txt, p_description: txt, p_default_threshold: 'int' },
  m2_moderate: { p_actor: u, p_type: txt, p_target: u, p_resolution: txt, p_action: txt, p_reason: txt },
};

function notifications(table, sql) {
  if (table !== 'notifications') return undefined;
  const read = opts => {
    let recipient, unread = false;
    const query = {
      eq(key, value) {
        if (key === 'recipient_id') recipient = value;
        else if (key === 'is_read' && value === false) unread = true;
        else throw new Error('Unsupported local notification filter');
        return query;
      },
      order: () => query,
      limit: () => query,
      then(resolve, reject) {
        assert.ok(recipient);
        const where = `WHERE recipient_id=${literal(recipient,u)}${unread ? ' AND NOT is_read' : ''}`;
        const select = opts?.head ? `SELECT count(*) FROM public.notifications ${where};`
          : `SELECT coalesce(jsonb_agg(to_jsonb(n)),'[]') FROM
             (SELECT q.*, NULL::jsonb AS actor FROM public.notifications q ${where} ORDER BY created_at DESC,id DESC LIMIT 30)n;`;
        return sql(select).then(value => resolve(opts?.head ? { count: Number(value), error: null } :
          { data: JSON.parse(value), error: null }), reject);
      },
    };
    return query;
  };
  return {
    insert: payload => ({ select: () => ({ async single() {
      const fields = { recipient_id: u, actor_id: u, type: 'public.notification_type', title: txt,
        body: txt, reference_url: txt, is_read: b };
      const result = await sql(`WITH n AS (INSERT INTO public.notifications(${Object.keys(fields).join(',')})
        VALUES (${Object.entries(fields).map(([k,type]) => literal(payload[k],type)).join(',')})
        RETURNING *) SELECT to_jsonb(n) FROM n;`);
      return { data: { ...JSON.parse(result), actor: null }, error: null };
    } }) }),
    select: (_fields, options) => read(options),
  };
}

function keys() {
  const file = path.join(dir,'session-test-keys.json');
  if (!fs.existsSync(file)) {
    try { fs.writeFileSync(file, JSON.stringify({
      jwtAccessSecret: randomBytes(32).toString('hex'), identityPepper: randomBytes(32).toString('hex'),
    }), { flag:'wx', mode:0o600 }); }
    catch (err) { if (err.code !== 'EEXIST') throw err; }
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function isolatedApplication(sql, { smtpPort = 1025, corsOrigin = origin } = {}) {
  const source = path.join(root, 'backend/src');
  const db = { supabase: makeLocalAdapter(sql, { extraRpc, fromFixture: notifications }) };
  const envConfig = { ...keys(), nodeEnv: 'test', corsOrigin, smtpHost: '127.0.0.1', smtpPort,
    mailFrom: 'campus-social@local.invalid', supabaseServiceRoleKey: 'fixture-only-not-a-key' };
  const load = createTypeScriptLoader({ [path.join(source, 'database/index.ts')]: db,
    [path.join(source, 'config/database.config.ts')]: db, [path.join(source, 'config/env.config.ts')]: { envConfig } }, { Buffer });
  return { app: load(path.join(source, 'app.ts')).default, hashPassword: load(path.join(source, 'common/utils/hash.util.ts')).hashPassword };
}

async function seedUsers(sql, hashPassword, emails = accounts) {
  const hash = hashPassword(password);
  for (const [kind, email] of Object.entries(emails)) {
    assert.match(email, /^m2-(?:local|auto)-[a-z\d-]+@sis\.hust\.edu\.vn$/);
    const verified = kind !== 'unverified';
    const role = kind === 'staff' ? 'MODERATOR' : verified ? 'VERIFIED_STUDENT' : 'UNVERIFIED_USER';
    await sql(`WITH account AS (INSERT INTO public.users(email, password_hash, role, is_verified_student, verified_at)
      VALUES (${literal(email)}, ${literal(hash)}, ${literal(role, 'public.user_role')}, ${verified},
        ${verified ? 'now()' : 'NULL'}) ON CONFLICT(email) DO NOTHING RETURNING id)
      INSERT INTO public.academic_profiles(user_id,full_name,anonymous_handle,student_code,class_name)
      SELECT id, ${literal(`M2 Local ${kind.toUpperCase()}`)}, ${literal(email.split('@')[0])},
        ${literal(email.split('@')[0])}, 'M2 Class Private' FROM account;`);
  }
}
async function seedCatalog(sql) {
  await sql(`INSERT INTO public.faculties(code,name) VALUES ('M2TECH','Khoa Kỹ thuật (local)'),('M2MATH','Khoa Toán (local)')
    ON CONFLICT(code) DO NOTHING;
    INSERT INTO public.courses(code,name,faculty_id) SELECT 'IT2990','Thiết kế phần mềm',id FROM public.faculties WHERE code='M2TECH'
    ON CONFLICT(code) DO NOTHING;
    INSERT INTO public.courses(code,name,faculty_id) SELECT 'MI2990','Toán rời rạc',id FROM public.faculties WHERE code='M2MATH'
    ON CONFLICT(code) DO NOTHING;
    INSERT INTO public.lecturers(id, full_name, faculty_id, academic_title)
    SELECT '8c43a4ce-7db1-4009-84d5-1cd6f4284f77', 'Giảng viên M2 Local', id, 'Giảng viên'
    FROM public.faculties WHERE code='M2TECH' ON CONFLICT(id) DO NOTHING;`);
}
async function seedExamples(sql) {
  await sql(`WITH a AS (SELECT id FROM public.users WHERE email='${accounts.a}'),
    it AS (SELECT id, faculty_id FROM public.courses WHERE code='IT2990')
    INSERT INTO public.posts(id,author_id,feed_scope,faculty_id,course_id,post_type,title,content_body,is_anonymous)
    SELECT '58c0cd06-5bb1-42e0-8242-423c2c2daaf0',a.id,'COURSE',it.faculty_id,it.id,'QUESTION',
      'M2 Local — Câu hỏi về kiểm thử', 'Có nên viết kiểm thử trước khi sửa lỗi không? #IT2990',true
    FROM a,it ON CONFLICT(id) DO NOTHING;
    WITH b AS (SELECT id FROM public.users WHERE email='${accounts.b}')
    INSERT INTO public.posts(id,author_id,feed_scope,post_type,title,content_body)
    SELECT '58c0cd06-5bb1-42e0-8242-423c2c2daaf1',b.id,'CAMPUS','DISCUSSION',
      'M2 Local — Thảo luận chung', 'Một bài thảo luận toàn trường, được gắn thẻ #IT2990 và #MI2990.'
    FROM b ON CONFLICT(id) DO NOTHING;
    INSERT INTO public.post_course_tags(post_id, course_id)
      SELECT p.id, c.id FROM public.posts p JOIN public.courses c ON c.code='IT2990'
        OR (c.code='MI2990' AND p.id='58c0cd06-5bb1-42e0-8242-423c2c2daaf1')
      WHERE p.id IN ('58c0cd06-5bb1-42e0-8242-423c2c2daaf0','58c0cd06-5bb1-42e0-8242-423c2c2daaf1')
      AND p.status='PUBLISHED' ON CONFLICT DO NOTHING;`);
}

async function launch() {
  const sql = fixtureSql();
  assert.equal(await sql("SELECT to_regprocedure('public.m2_feed(uuid,jsonb)') IS NOT NULL;"), 't', 'Run m2-fixture.cjs db first.');
  const { app, hashPassword } = isolatedApplication(sql);
  if (process.argv[2] === 'seed') {
    await seedCatalog(sql); await seedUsers(sql, hashPassword); await seedExamples(sql);
    console.log('Seeded synthetic M2 accounts and sample courses. No external services used.');
    return;
  }
  const local = express();
  local.use((req,res,next) => {
    if (!/^((localhost|127\.0\.0\.1):4000)$/.test(req.get('Host') || '')) return res.sendStatus(403);
    res.set('X-Campus-Environment','m2-local-loopback');
    if (!/^\/api\/v1\/(?:health|feed|identity|course-reviews|moderation|communication\/notifications)(?:$|\/)/.test(req.path)) {
      return res.status(501).json({ success:false, error:{ code:'LOCAL_M2_ONLY', message:'Ngoài phạm vi M2 local.' } });
    }
    next();
  });
  // Manual M2 login only uses pre-created synthetic accounts. No real identity registrations/mail.
  local.use('/api/v1/identity', express.json({ limit: '32kb', inflate: false }), (req,res,next) => {
    if (['GET','HEAD','OPTIONS'].includes(req.method) || ['/refresh','/logout'].includes(req.path)) return next();
    if (req.path === '/login' && /^m2-local-[a-z\d-]+@sis\.hust\.edu\.vn$/i.test(req.body?.email ?? '')) return next();
    return res.sendStatus(403);
  });
  local.use(app);
  local.listen(4000,'127.0.0.1', () => console.log('M2 local API: http://localhost:4000/api/v1'));
}
if (require.main === module) launch().catch(err => { console.error(err.message); process.exitCode = 1; });
module.exports = { isolatedApplication, seedUsers, seedCatalog, password, origin, accounts, extraRpc };
