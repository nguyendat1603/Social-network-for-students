const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const { randomBytes } = require('node:crypto');
const { createTypeScriptLoader } = require('../../../scripts/test-typescript.cjs');
const { literal, makeLocalAdapter } = require('./m1-loopback-db.cjs');
const { fixtureSql, dir, root } = require('./m5-fixture.cjs');

const origin = 'http://localhost:5173';
const password = 'Campus-M5-Local-Only!42';
const accounts = {
  student1: 'm5-local-student1@sis.hust.edu.vn',
  student2: 'm5-local-student2@sis.hust.edu.vn',
  student3: 'm5-local-student3@sis.hust.edu.vn',
  unverified: 'm5-local-unverified@sis.hust.edu.vn',
  mod: 'm5-local-mod@sis.hust.edu.vn',
  admin: 'm5-local-admin@sis.hust.edu.vn',
  admin2: 'm5-local-admin2@sis.hust.edu.vn',
};

const u = 'uuid', b = 'boolean', txt = 'text', json = 'jsonb', i = 'int';
const m5ExtraRpc = {
  // M2 RPCs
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
  m2_record_karma: { p_user: u, p_actor: u, p_action: txt, p_delta: i, p_type: txt, p_ref: txt },
  m2_submit_report: { p_actor: u, p_type: txt, p_target: u, p_reason: txt, p_description: txt, p_default_threshold: i },
  m2_moderate: { p_actor: u, p_type: txt, p_target: u, p_resolution: txt, p_action: txt, p_reason: txt },
  // M5 RPCs
  m5_archive_legacy_reports: { p_actor: u, p_type: txt, p_target: txt, p_reason: txt },
  m5_moderation_queue: { p_actor: u, p_filter: json },
  m5_trace_anonymous_author: { p_actor: u, p_type: txt, p_target: u, p_reason: txt },
  m5_list_users: { p_actor: u, p_filter: json },
  m5_sanction_user: { p_actor: u, p_target: u, p_action: txt, p_reason: txt, p_duration_days: i },
  m5_restore_user: { p_actor: u, p_target: u, p_reason: txt },
  m5_expire_due_suspensions: { p_user: u },
  m5_get_auto_mod_settings: { p_actor: u },
  m5_update_auto_mod_setting: { p_actor: u, p_reason_code: txt, p_threshold: i, p_enabled: b, p_reason: txt },
  m5_list_audit_logs: { p_actor: u, p_filter: json },
  m5_list_moderation_actions: { p_actor: u, p_page: i, p_limit: i },
  m5_assert_active_catalog: { p_faculty: u, p_course: u, p_lecturer: u },
  m5_catalog_list: { p_actor: u, p_filter: json },
  m5_catalog_save_faculty: { p_actor: u, p_id: u, p_input: json, p_reason: txt },
  m5_catalog_archive_faculty: { p_actor: u, p_id: u, p_archive: b, p_reason: txt },
  m5_catalog_save_course: { p_actor: u, p_id: u, p_input: json, p_reason: txt },
  m5_catalog_archive_course: { p_actor: u, p_id: u, p_archive: b, p_reason: txt },
  m5_catalog_save_lecturer: { p_actor: u, p_id: u, p_input: json, p_reason: txt },
  m5_catalog_archive_lecturer: { p_actor: u, p_id: u, p_archive: b, p_reason: txt },
  m5_karma_summary: { p_user: u, p_page: i, p_limit: i },
  m5_karma_leaderboard: { p_faculty: u, p_page: i, p_limit: i },
  m5_user_privileges: { p_user: u },
  campus_document_vote: { p_actor: u, p_document: u, p_vote: 'public.vote_type' },
  campus_document_download: { p_actor: u, p_document: u },
  campus_group_command: { p_actor: u, p_group: u, p_action: txt, p_input: json },
  campus_workspace: { p_actor: u, p_group: u, p_docs_only: b },
  campus_direct: { p_actor: u, p_target: u, p_message: txt },
  campus_send_message: { p_actor: u, p_conversation: u, p_input: json },
  campus_messages: { p_actor: u, p_conversation: u, p_before: 'timestamptz', p_before_id: u, p_limit: i },
  campus_conversations: { p_actor: u },
  campus_discover_groups: { p_actor: u, p_filter: json },
  campus_resource_query: { p_actor: u, p_document: u, p_filter: json },
  campus_resource_save: { p_actor: u, p_document: u, p_input: json, p_remove: b },
  campus_resource_hierarchy: {},
  campus_notifications: { p_actor: u, p_page: i, p_limit: i, p_unread: b },
  campus_notifications_read: { p_actor: u, p_id: u },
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
        const where = `WHERE recipient_id=${literal(recipient, u)}${unread ? ' AND NOT is_read' : ''}`;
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
        body: txt, reference_url: txt, is_read: b,
        ...(process.env.CAMPUS_FULL_SYSTEM_FIXTURE === '1' ? { actor_is_public: b } : {}) };
      const result = await sql(`WITH n AS (INSERT INTO public.notifications(${Object.keys(fields).join(',')})
        VALUES (${Object.entries(fields).map(([k, type]) => literal(payload[k], type)).join(',')})
        RETURNING *) SELECT to_jsonb(n) FROM n;`);
      return { data: { ...JSON.parse(result), actor: null }, error: null };
    } }) }),
    select: (_fields, options) => read(options),
  };
}

function keys() {
  const file = path.join(dir, 'session-test-keys.json');
  if (!fs.existsSync(file)) {
    try {
      fs.writeFileSync(file, JSON.stringify({
        jwtAccessSecret: randomBytes(32).toString('hex'),
        identityPepper: randomBytes(32).toString('hex'),
      }), { flag: 'wx', mode: 0o600 });
    } catch (err) { if (err.code !== 'EEXIST') throw err; }
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function isolatedM5Application(sql, { smtpPort = 1025, corsOrigin = origin } = {}) {
  const source = path.join(root, 'backend/src');
  const db = { supabase: makeLocalAdapter(sql, { extraRpc: m5ExtraRpc, fromFixture: notifications }) };
  const envConfig = {
    ...keys(),
    nodeEnv: 'test',
    corsOrigin,
    smtpHost: '127.0.0.1',
    smtpPort,
    mailFrom: 'campus-social@local.invalid',
    supabaseServiceRoleKey: 'fixture-only-not-a-key',
  };
  const load = createTypeScriptLoader({
    [path.join(source, 'database/index.ts')]: db,
    [path.join(source, 'config/database.config.ts')]: db,
    [path.join(source, 'config/env.config.ts')]: { envConfig },
  }, { Buffer });
  return {
    app: load(path.join(source, 'app.ts')).default,
    hashPassword: load(path.join(source, 'common/utils/hash.util.ts')).hashPassword,
  };
}

async function seedM5Users(sql, hashPassword, emails = accounts) {
  const hash = hashPassword(password);
  const roleMap = {
    admin: 'ADMIN',
    admin2: 'ADMIN',
    mod: 'MODERATOR',
    unverified: 'UNVERIFIED_USER',
  };
  for (const [kind, email] of Object.entries(emails)) {
    assert.match(email, /^m5-(?:local|auto)-[a-z\d-]+@sis\.hust\.edu\.vn$/);
    const verified = kind !== 'unverified';
    const role = roleMap[kind] || 'VERIFIED_STUDENT';
    await sql(`WITH account AS (
        INSERT INTO public.users(email, password_hash, role, is_verified_student, verified_at)
        VALUES (${literal(email)}, ${literal(hash)}, ${literal(role, 'public.user_role')}, ${verified},
          ${verified ? 'now()' : 'NULL'})
        ON CONFLICT(email) DO NOTHING RETURNING id
      )
      INSERT INTO public.academic_profiles(user_id, full_name, anonymous_handle, student_code, class_name)
      SELECT id, ${literal(`M5 Local ${kind.toUpperCase()}`)}, ${literal(email.split('@')[0])},
        ${literal(email.split('@')[0].slice(0, 30))},
        'M5 Class Private'
      FROM account;`);
  }
}

async function seedM5Catalog(sql) {
  await sql(`INSERT INTO public.faculties(code, name) VALUES
      ('M5TECH', 'Khoa Kỹ thuật M5 (local)'),
      ('M5MATH', 'Khoa Toán M5 (local)')
    ON CONFLICT(code) DO NOTHING;
    INSERT INTO public.courses(code, name, faculty_id, credits)
    SELECT 'IT5990', 'Kiểm duyệt & Quản trị hệ thống', id, 3 FROM public.faculties WHERE code='M5TECH'
    ON CONFLICT(code) DO NOTHING;
    INSERT INTO public.courses(code, name, faculty_id, credits)
    SELECT 'MI5990', 'Xác suất thống kê M5', id, 3 FROM public.faculties WHERE code='M5MATH'
    ON CONFLICT(code) DO NOTHING;
    INSERT INTO public.lecturers(id, full_name, faculty_id, academic_title)
    SELECT '9d54b5df-8ec2-4110-95e6-2de7f5395f88', 'TS. Giảng viên M5 Local', id, 'Tiến sĩ'
    FROM public.faculties WHERE code='M5TECH' ON CONFLICT(id) DO NOTHING;`);
}

async function launch() {
  const full = process.env.CAMPUS_FULL_SYSTEM_FIXTURE === '1';
  const sql = fixtureSql();
  assert.equal(await sql("SELECT to_regprocedure('public.m5_moderation_queue(uuid,jsonb)') IS NOT NULL;"), 't',
    'Run m5-fixture.cjs db first.');
  const { app, hashPassword } = isolatedM5Application(sql);
  if (process.argv[2] === 'seed') {
    await seedM5Catalog(sql);
    await seedM5Users(sql, hashPassword);
    await sql(`UPDATE public.users SET status='ACTIVE', suspended_until=NULL, sanction_reason=NULL
      WHERE email LIKE 'm5-local-%@sis.hust.edu.vn';`);
    console.log('Seeded synthetic M5 accounts and catalog. No external services used.');
    return;
  }
  const local = express();
  local.use((req, res, next) => {
    if (!/^((localhost|127\.0\.0\.1):4000)$/.test(req.get('Host') || '')) return res.sendStatus(403);
    res.set('X-Campus-Environment', 'm5-local-loopback');
    if (full) res.set('X-Campus-Fixture', 'full-system-loopback');
    if (!full && !/^\/api\/v1\/(?:health|feed|identity|course-reviews|moderation|communication\/notifications)(?:$|\/)/.test(req.path)) {
      return res.status(501).json({ success: false, error: { code: 'LOCAL_M5_ONLY', message: 'Ngoài phạm vi M5 local.' } });
    }
    next();
  });
  local.use('/api/v1/identity', express.json({ limit: '32kb', inflate: false }), (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method) || ['/refresh', '/logout'].includes(req.path)) return next();
    if (req.path === '/login' && /^(?:m5|m2)-local-[a-z\d-]+@sis\.hust\.edu\.vn$/i.test(req.body?.email ?? '')) return next();
    if (full && /^m1-(?:auto|manual)-[a-z\d-]+@sis\.hust\.edu\.vn$/i.test(req.body?.email ?? '')) return next();
    if (full && (req.method === 'PUT' && req.path === '/profile' ||
      req.method === 'PATCH' && req.path === '/anonymous-handle')) return next();
    if (full && req.get('Origin') === origin) {
      res.set('Access-Control-Allow-Origin', origin).set('Access-Control-Allow-Credentials', 'true');
      return res.status(400).json({ success: false, error: { code: 'LOCAL_FIXTURES_ONLY',
        message: 'Chỉ nhận địa chỉ thử nghiệm, ví dụ m1-manual-minh01@sis.hust.edu.vn. Không gửi thư đến HUST.' } });
    }
    return res.sendStatus(403);
  });
  local.use(app);
  local.listen(4000, '127.0.0.1', () => console.log('M5 local API: http://localhost:4000/api/v1'));
}

if (require.main === module) launch().catch(err => { console.error(err.message); process.exitCode = 1; });
module.exports = { isolatedM5Application, seedM5Users, seedM5Catalog, password, origin, accounts, m5ExtraRpc };
