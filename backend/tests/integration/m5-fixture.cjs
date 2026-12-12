// Windows-only disposable PostgreSQL fixture for M5. Never loads backend or frontend .env files.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { literal, localSql } = require('./m1-loopback-db.cjs');

const isFreshCheck = process.argv.includes('--fresh-check');
const isUpgradeCheck = process.argv.includes('--upgrade-check');
const fullSystem = process.env.CAMPUS_FULL_SYSTEM_FIXTURE === '1';
const partialCheck = fullSystem && process.argv.includes('--partial-check');
const port = fullSystem
  ? partialCheck ? 55493 : isFreshCheck ? 55491 : isUpgradeCheck ? 55492 : 55495
  : isFreshCheck ? 55487 : isUpgradeCheck ? 55488 : 55486;
const DB = 'campus_m5_test';
const marker = 'M5 isolated synthetic fixtures only';
const pg = process.env.M5_TEST_PG_BIN || process.env.M2_TEST_PG_BIN || 'C:\\Program Files\\PostgreSQL\\18\\bin';
const dir = path.join(process.env.LOCALAPPDATA || '.', 'Temp', 'opencode', `campus-m5-test-${port}`);
const dataDir = path.join(dir, 'data');
const pwFile = path.join(dir, 'fixture-password');
const root = path.resolve(__dirname, '../../..');

function exe(name) { return path.join(pg, `${name}.exe`); }
function run(name, args, { input, password, stdio } = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^PG/i.test(key)));
  Object.assign(env, { PGHOSTADDR: '127.0.0.1', PGSSLMODE: 'disable', PGCLIENTENCODING: 'UTF8', PGPASSWORD: password || '' });
  const r = spawnSync(exe(name), args, { encoding: 'utf8', input, env, windowsHide: true, timeout: 120_000, ...(stdio ? { stdio } : {}) });
  if (r.status !== 0) throw new Error(`${name} failed: ${r.error?.code ?? r.status}\n${r.stderr ?? ''}`);
  return (r.stdout || '').trim();
}
function database(name, input, password) {
  return run('psql', ['-X', '-w', '-qAt', '-h', '127.0.0.1', '-p', String(port), '-U', 'm1_test', '-d', name,
    '-v', 'ON_ERROR_STOP=1'], { input, password });
}
function fixtureSql(overridePort = port) {
  const targetDir = path.join(process.env.LOCALAPPDATA || '.', 'Temp', 'opencode', `campus-m5-test-${overridePort}`);
  const targetPw = path.join(targetDir, 'fixture-password');
  assert.ok(process.platform === 'win32' && process.env.LOCALAPPDATA);
  return localSql({
    port: overridePort,
    psql: exe('psql'),
    password: fs.readFileSync(targetPw, 'utf8').trim(),
    database: DB,
    fixtureMarker: marker,
    safeErrors: true,
  });
}

const m1Migration = fs.readFileSync(path.join(root, 'database/migrations/202612090900_dev1_m1_identity.sql'), 'utf8');
const m2Migration = fs.readFileSync(path.join(root, 'database/migrations/202612111000_dev1_m2_community.sql'), 'utf8');
const m5Migration = fs.readFileSync(path.join(root, 'database/migrations/202612112300_dev1_m5_administration.sql'), 'utf8');
const integrationMigration = name => fs.readFileSync(path.join(root, 'database/migrations', name), 'utf8');
const dev2Migration = () => integrationMigration('202612101100_dev2_m3_m4_resources_collaboration.sql');

async function setup({ upgrade = isUpgradeCheck } = {}) {
  assert.ok(process.platform === 'win32' && process.env.LOCALAPPDATA);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(pwFile, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 });
    run('initdb', ['-D', dataDir, '-U', 'm1_test', '--auth=scram-sha-256', `--pwfile=${pwFile}`, '--encoding=UTF8', '--no-locale']);
  }
  const password = fs.readFileSync(pwFile, 'utf8').trim();
  try { run('pg_ctl', ['status', '-D', dataDir]); }
  catch {
    run('pg_ctl', ['start', '-D', dataDir, '-l', path.join(dir, 'postgres.log'), '-o', `-h 127.0.0.1 -p ${port}`, '-w'], { stdio: 'ignore' });
  }
  const expectedDir = dataDir.replace(/\\/g, '/');
  assert.equal(database('postgres', `SELECT current_database()='postgres' AND current_user='m1_test'
    AND host(inet_server_addr())='127.0.0.1' AND inet_server_port()=${port}
    AND lower(replace(current_setting('data_directory'),chr(92),'/'))=lower(${literal(expectedDir)});`, password), 't',
  'Refusing a server outside the dedicated fixture data directory');

  const exists = database('postgres', `SELECT EXISTS(SELECT FROM pg_database WHERE datname='${DB}');`, password) === 't';
  if (!exists) {
    database('postgres', `CREATE DATABASE ${DB};`, password);
    database(DB, `CREATE TABLE public.identity_test_marker(id int);
      COMMENT ON TABLE public.identity_test_marker IS '${marker}';`, password);
  }
  const sql = fixtureSql(port);
  assert.equal(await sql('SELECT 1;'), '1');
  const initialized = await sql(fullSystem
    ? "SELECT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='chk_conversations_project_group_has_group' AND conrelid=to_regclass('public.conversations'));"
    : "SELECT to_regprocedure('public.m5_moderation_queue(uuid,jsonb)') IS NOT NULL;");
  if (initialized === 't') return;
  if (fullSystem && await sql("SELECT to_regprocedure('public.campus_document_vote(uuid,uuid,public.vote_type)') IS NOT NULL;") === 't') {
    await sql(integrationMigration('202612121200_release_hardening.sql'), { diagnostics: true });
    return;
  }
  assert.equal(await sql("SELECT to_regclass('public.users') IS NULL;"), 't',
    'Partially configured fixture; do not rerun setup on existing data');

  await sql(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS; CREATE SCHEMA auth; CREATE SCHEMA extensions;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT NULL::uuid$$;
    GRANT USAGE ON SCHEMA auth, public TO anon,authenticated,service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO anon,authenticated;`);

  for (const name of fs.readdirSync(path.join(root, 'database/schema')).filter(file => /^0[1-8]_.*\.sql$/.test(file)).sort()) {
    let text = fs.readFileSync(path.join(root, 'database/schema', name), 'utf8');
    if ((process.env.M5_TEST_SKIP_NATIVE_EXTENSIONS === '1' || process.env.M2_TEST_SKIP_NATIVE_EXTENSIONS === '1') && name.startsWith('01_')) {
      text = text.split(/\r?\n/).filter(line => !/^CREATE EXTENSION IF NOT EXISTS (pgcrypto|pg_trgm)|^CREATE INDEX IF NOT EXISTS idx_courses_(code|name)_trgm/.test(line)).join('\n');
    }
    await sql(text, { diagnostics: true });
  }
  await sql(m1Migration, { diagnostics: true });
  if (fullSystem && !partialCheck) await sql(dev2Migration(), { diagnostics: true });
  await sql(m2Migration, { diagnostics: true });

  if (upgrade || partialCheck) {
    // Representative pre-M5 legacy + M1/M2 dataset including legacy SUSPENDED user, historical reports,
    // moderation_actions, karma_ledger, course_follows, and direct grants to verify revocation.
    await sql(`GRANT SELECT ON public.auto_mod_settings, public.karma_ledger TO anon, authenticated;
      DO $$ DECLARE u1 uuid; u2 uuid; mod_u uuid; f uuid; c uuid; p uuid; d uuid;
      BEGIN
        INSERT INTO public.users(email, role, is_verified_student, status, karma_points)
          VALUES ('m5-up-1@local.invalid', 'VERIFIED_STUDENT', true, 'ACTIVE', 17) RETURNING id INTO u1;
        INSERT INTO public.users(email, role, is_verified_student, status)
          VALUES ('m5-up-2@local.invalid', 'VERIFIED_STUDENT', true, 'SUSPENDED') RETURNING id INTO u2;
        INSERT INTO public.users(email, role, is_verified_student, status)
          VALUES ('m5-up-mod@local.invalid', 'MODERATOR', true, 'ACTIVE') RETURNING id INTO mod_u;
        INSERT INTO public.academic_profiles(user_id, full_name, anonymous_handle) VALUES
          (u1, 'Upgrade Student 1', 'up_s1'),
          (u2, 'Upgrade Suspended', 'up_s2'),
          (mod_u, 'Upgrade Mod', 'up_mod');
        INSERT INTO public.faculties(code, name) VALUES ('UPM5', 'Khoa Nâng Cấp M5') RETURNING id INTO f;
        INSERT INTO public.courses(code, name, faculty_id) VALUES ('UP5000', 'Môn Nâng Cấp', f) RETURNING id INTO c;
        INSERT INTO public.course_follows(user_id, course_id) VALUES (u1, c);
        INSERT INTO public.posts(author_id, feed_scope, faculty_id, course_id, post_type, title, content_body, is_anonymous)
          VALUES (u1, 'COURSE', f, c, 'DISCUSSION', 'Legacy M2 Post', 'Historical content', true) RETURNING id INTO p;
        INSERT INTO public.documents(uploader_id, faculty_id, course_id, semester, doc_type, title, file_url, file_name, file_sha256)
          VALUES (u1, f, c, '2026.1', 'SUMMARY_NOTE', 'Legacy Doc', 'https://docs.invalid/legacy.pdf', 'legacy.pdf', repeat('a', 64)) RETURNING id INTO d;
        INSERT INTO public.content_reports(reporter_id, target_type, target_id, reason_code, description)
          VALUES (u1, 'MARKETPLACE_ITEM', 'legacy-item-1', 'SCAM_HOUSING', 'Historical report');
        INSERT INTO public.moderation_actions(moderator_id, target_user_id, target_type, target_id, action_taken, reason)
          VALUES (mod_u, u1, 'POST', p::text, 'AUTO_HIDE', 'Legacy pre-M5 moderation log');
        INSERT INTO public.karma_ledger(user_id, action_type, points_delta, reference_type, reference_id)
          VALUES (u1, 'ANSWER_ACCEPTED', 15, 'COMMENT', gen_random_uuid()::text),
                 (u1, 'POST_OR_COMMENT_UPVOTED', 2, 'POST', p::text);
      END $$;`, { diagnostics: true });
  }

  await sql(m5Migration, { diagnostics: true });

  if (fullSystem) {
    if (partialCheck) await sql(dev2Migration(), { diagnostics: true });
    if (upgrade || partialCheck) await sql(`
      ALTER TABLE public.notifications DROP COLUMN reference_url;
      GRANT SELECT (email, password_hash) ON public.users TO anon, authenticated;
      GRANT SELECT (student_code, anonymous_handle) ON public.academic_profiles TO anon, authenticated;
      GRANT SELECT (otp_hash, edu_email) ON public.student_verifications TO anon, authenticated;
      GRANT SELECT (skill_name) ON public.user_skills TO anon, authenticated;
      GRANT SELECT (refresh_hash) ON public.identity_sessions TO anon, authenticated;
      GRANT SELECT (refresh_hash) ON public.identity_spent_refresh TO anon, authenticated;
      GRANT SELECT (key, hits) ON public.identity_rate_limits TO anon, authenticated;
      GRANT SELECT (file_url) ON public.documents TO anon;
      GRANT SELECT (archive_reason) ON public.courses TO authenticated;
      INSERT INTO public.study_groups(name,course_id,semester,leader_id)
        SELECT 'Legacy group',c.id,'2026.1',u.id FROM public.courses c,public.users u
        WHERE c.code='UP5000' AND u.email='m5-up-1@local.invalid';
      INSERT INTO public.conversations(type,study_group_id) SELECT 'PROJECT_GROUP',id FROM public.study_groups;
      INSERT INTO public.messages(conversation_id,sender_id,content)
        SELECT c.id,g.leader_id,'Preserve historical group message' FROM public.conversations c
        JOIN public.study_groups g ON g.id=c.study_group_id;
      INSERT INTO public.conversation_participants(conversation_id,user_id)
        SELECT c.id,u.id FROM public.conversations c,public.users u WHERE u.email='m5-up-2@local.invalid';
      INSERT INTO public.notifications(recipient_id,actor_id,type,title,body,reference_type,reference_id)
        SELECT u.id,p.author_id,'ANSWER_ACCEPTED','Legacy notice','Generic body','POST',p.id
        FROM public.users u,public.posts p WHERE u.email='m5-up-2@local.invalid';
    `, { diagnostics: true });
    await sql(integrationMigration('202612120900_integration_full_system.sql'), { diagnostics: true });
    await sql(integrationMigration('202612121200_release_hardening.sql'), { diagnostics: true });
    assert.equal(await sql(`SELECT NOT has_any_column_privilege('anon','public.users','SELECT')
      AND NOT has_any_column_privilege('authenticated','public.academic_profiles','SELECT')
      AND NOT has_any_column_privilege('anon','public.student_verifications','SELECT')
      AND NOT has_any_column_privilege('authenticated','public.user_skills','SELECT')
      AND NOT has_any_column_privilege('anon','public.identity_sessions','SELECT')
      AND NOT has_any_column_privilege('authenticated','public.identity_spent_refresh','SELECT')
      AND NOT has_any_column_privilege('anon','public.identity_rate_limits','SELECT')
      AND NOT has_column_privilege('anon','public.documents','file_url','SELECT')
      AND NOT has_column_privilege('authenticated','public.courses','archive_reason','SELECT')
      AND NOT has_function_privilege('anon','public.campus_workspace(uuid,uuid,boolean)','EXECUTE')
      AND has_function_privilege('service_role','public.campus_workspace(uuid,uuid,boolean)','EXECUTE');`), 't');
    if (upgrade || partialCheck) assert.equal(await sql(`SELECT
      (SELECT count(*) FROM public.messages WHERE content='Preserve historical group message')=1
      AND (SELECT count(*) FROM public.conversation_participants)=1
      AND (SELECT count(*) FROM public.group_members WHERE member_role='LEAD')=1
      AND (SELECT count(*) FROM public.notifications WHERE actor_id IS NOT NULL AND reference_url IS NULL)=1
      AND EXISTS(SELECT FROM public.documents WHERE title='Legacy Doc');`), 't');
  }
  // Verify grants, constraints, immutability, and upgrade backfill on every initialization.
  assert.equal(await sql(`SELECT (
    NOT has_table_privilege('anon', 'public.m5_admin_audit_logs', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.m5_admin_audit_logs', 'SELECT')
    AND NOT has_table_privilege('anon', 'public.auto_mod_settings', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.karma_ledger', 'SELECT')
    AND NOT has_function_privilege('anon', 'public.m5_trace_anonymous_author(uuid,text,uuid,text)', 'EXECUTE')
    AND NOT has_function_privilege('authenticated', 'public.m5_sanction_user(uuid,uuid,text,text,integer)', 'EXECUTE')
    AND has_table_privilege('service_role', 'public.m5_admin_audit_logs', 'INSERT')
    AND NOT has_table_privilege('service_role', 'public.m5_admin_audit_logs', 'DELETE')
    AND has_function_privilege('service_role', 'public.m5_moderation_queue(uuid,jsonb)', 'EXECUTE')
  );`), 't', 'M5 privilege verification failed');

  if (upgrade || partialCheck) {
    assert.equal(await sql(`SELECT (
      EXISTS(SELECT 1 FROM public.users WHERE email='m5-up-2@local.invalid' AND status='SUSPENDED' AND suspended_until IS NULL)
      AND EXISTS(SELECT 1 FROM public.users WHERE email='m5-up-1@local.invalid' AND karma_points=17)
      AND EXISTS(SELECT 1 FROM public.course_follows)
      AND EXISTS(SELECT 1 FROM public.content_reports WHERE target_type='MARKETPLACE_ITEM' AND target_id='legacy-item-1')
      AND (SELECT count(*) FROM public.m5_admin_audit_logs WHERE reason='Legacy pre-M5 moderation log') = 1
      AND (SELECT count(*) FROM public.karma_ledger) = 2
    );`), 't', 'M5 upgrade preservation/backfill check failed');
  }
}

function stop() {
  if (fs.existsSync(dataDir)) {
    try { run('pg_ctl', ['stop', '-D', dataDir, '-m', 'fast', '-w']); } catch { /* already stopped */ }
  }
}

function cleanupTemp() {
  assert.ok(isFreshCheck || isUpgradeCheck || partialCheck, 'Refusing cleanup on main dev cluster');
  stop();
  fs.rmSync(dir, { recursive: true, force: true });
}

if (require.main === module) (async () => {
  if (process.argv[2] === 'stop') stop();
  else if (process.argv[2] === 'cleanup') cleanupTemp();
  else if (process.argv[2] === 'db') await setup({ upgrade: isUpgradeCheck });
  else throw new Error('Use db [--fresh-check|--upgrade-check], stop, or cleanup.');
  console.log(`M5 isolated PostgreSQL fixture (${port}) command completed.`);
})().catch(error => { console.error(error.message); process.exitCode = 1; });

module.exports = { fixtureSql, setup, stop, dir, root, port };
