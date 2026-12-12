// Focused PostgreSQL security, migration safety, staff self-moderation, and admin-provisioning suite.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { fixtureSql } = require('./m5-fixture.cjs');
const { literal, localSql } = require('./m1-loopback-db.cjs');
const { isolatedM5Application, seedM5Users, seedM5Catalog, password, origin } = require('./m5-local.cjs');

const root = path.resolve(__dirname, '../../..');
const pgBin = process.env.M5_TEST_PG_BIN || process.env.M2_TEST_PG_BIN || 'C:\\Program Files\\PostgreSQL\\18\\bin';
const readSql = rel => fs.readFileSync(path.join(root, rel), 'utf8');

function exe(name) { return path.join(pgBin, `${name}.exe`); }

function runPgBin(name, args, { input, password: pw, stdio } = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^PG/i.test(k)));
  Object.assign(env, { PGHOSTADDR: '127.0.0.1', PGSSLMODE: 'disable', PGCLIENTENCODING: 'UTF8', PGPASSWORD: pw || '' });
  const r = spawnSync(exe(name), args, { encoding: 'utf8', input, env, windowsHide: true, timeout: 120_000, ...(stdio ? { stdio } : {}) });
  return r;
}

function createDisposableCluster(port) {
  assert.ok(process.platform === 'win32' && process.env.LOCALAPPDATA);
  const dir = path.join(process.env.LOCALAPPDATA, 'Temp', 'opencode', `campus-hardening-${port}-${randomBytes(3).toString('hex')}`);
  const dataDir = path.join(dir, 'data');
  const pwFile = path.join(dir, 'fixture-password');
  fs.mkdirSync(dir, { recursive: true });
  const pw = randomBytes(32).toString('hex');
  fs.writeFileSync(pwFile, pw, { flag: 'wx', mode: 0o600 });
  let r = runPgBin('initdb', ['-D', dataDir, '-U', 'm1_test', '--auth=scram-sha-256', `--pwfile=${pwFile}`, '--encoding=UTF8', '--no-locale']);
  assert.equal(r.status, 0, r.stderr);
  r = runPgBin('pg_ctl', ['start', '-D', dataDir, '-l', path.join(dir, 'postgres.log'), '-o', `-h 127.0.0.1 -p ${port}`, '-w'], { stdio: 'ignore' });
  assert.equal(r.status, 0, r.stderr);

  const psqlDb = (dbName, input, extraArgs = []) => runPgBin('psql', [
    '-X', '-w', '-qAt', '-h', '127.0.0.1', '-p', String(port), '-U', 'm1_test',
    '-d', dbName, '-v', 'ON_ERROR_STOP=1', ...extraArgs,
  ], { input, password: pw });

  const db = 'campus_m5_test';
  const marker = 'M5 isolated synthetic fixtures only';
  assert.equal(psqlDb('postgres', `CREATE DATABASE ${db};`).status, 0);
  assert.equal(psqlDb(db, `CREATE TABLE public.identity_test_marker(id int); COMMENT ON TABLE public.identity_test_marker IS '${marker}';`).status, 0);
  const sql = localSql({ port, psql: exe('psql'), password: pw, database: db, fixtureMarker: marker, safeErrors: true });

  const bootstrapBaseline = async () => {
    await sql(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
      CREATE ROLE service_role NOLOGIN BYPASSRLS; CREATE SCHEMA auth; CREATE SCHEMA extensions;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT NULL::uuid$$;
      GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO anon, authenticated;`);
    for (const name of fs.readdirSync(path.join(root, 'database/schema')).filter(f => /^0[1-8]_.*\.sql$/.test(f)).sort()) {
      let text = fs.readFileSync(path.join(root, 'database/schema', name), 'utf8');
      if ((process.env.M5_TEST_SKIP_NATIVE_EXTENSIONS === '1' || process.env.M2_TEST_SKIP_NATIVE_EXTENSIONS === '1') && name.startsWith('01_')) {
        text = text.split(/\r?\n/).filter(line => !/^CREATE EXTENSION IF NOT EXISTS (pgcrypto|pg_trgm)|^CREATE INDEX IF NOT EXISTS idx_courses_(code|name)_trgm/.test(line)).join('\n');
      }
      await sql(text, { diagnostics: true });
    }
  };

  const cleanup = () => {
    try { runPgBin('pg_ctl', ['stop', '-D', dataDir, '-m', 'fast', '-w']); } catch { /* ignore */ }
    fs.rmSync(dir, { recursive: true, force: true });
  };

  return { sql, psqlDb, bootstrapBaseline, cleanup };
}

test('Release hardening: migration safety, identity column grants, preflight/postflight, and admin provisioning', {
  skip: process.env.CAMPUS_FULL_SYSTEM_FIXTURE !== '1',
}, async t => {
  await t.test('1. Baseline 01..08 preflight + prerequisite enforcement when Dev 2, integration, or baseline constraints are missing', async () => {
    const cluster = createDisposableCluster(55496);
    t.after(cluster.cleanup);
    await cluster.bootstrapBaseline();
    // Simulate shared mxh-hssv drift (baseline 01..08 with notifications.reference_url missing) and verify preflight runs cleanly!
    await cluster.sql('ALTER TABLE public.notifications DROP COLUMN reference_url;');
    const baselinePreflight = cluster.psqlDb('campus_m5_test', readSql('database/checks/full_system_preflight.sql'));
    assert.equal(baselinePreflight.status, 0, baselinePreflight.stderr);
    assert.match(baselinePreflight.stdout, /f\|f\|f\|f\|f\|f\|f\|f/);
    await cluster.sql(readSql('database/migrations/202612090900_dev1_m1_identity.sql'), { diagnostics: true });
    await cluster.sql(readSql('database/migrations/202612111000_dev1_m2_community.sql'), { diagnostics: true });
    await cluster.sql(readSql('database/migrations/202612112300_dev1_m5_administration.sql'), { diagnostics: true });

    // Missing Dev 2 migration MUST fail loudly rather than appearing successful.
    await assert.rejects(
      cluster.sql(readSql('database/migrations/202612120900_integration_full_system.sql'), { diagnostics: true }),
      /Dev 2 \(202612101100_dev2_m3_m4_resources_collaboration\.sql\)/
    );
    // Missing integration migration MUST fail loudly in release hardening too.
    await assert.rejects(
      cluster.sql(readSql('database/migrations/202612121200_release_hardening.sql'), { diagnostics: true }),
      /Integration \(202612120900_integration_full_system\.sql\)/
    );

    // Apply Dev 2, then verify missing baseline constraint uq_group_applicant is also caught.
    await cluster.sql(readSql('database/migrations/202612101100_dev2_m3_m4_resources_collaboration.sql'), { diagnostics: true });
    await cluster.sql('ALTER TABLE public.group_applications DROP CONSTRAINT uq_group_applicant;');
    await assert.rejects(
      cluster.sql(readSql('database/migrations/202612120900_integration_full_system.sql'), { diagnostics: true }),
      /uq_group_applicant/
    );
  });

  await t.test('2. Orphaned PROJECT_GROUP conversation fails safely, preserves historical participants/messages, and identity column grants close completely', async () => {
    const cluster = createDisposableCluster(55497);
    t.after(cluster.cleanup);
    await cluster.bootstrapBaseline();
    await cluster.sql(readSql('database/migrations/202612090900_dev1_m1_identity.sql'), { diagnostics: true });
    await cluster.sql(readSql('database/migrations/202612101100_dev2_m3_m4_resources_collaboration.sql'), { diagnostics: true });
    await cluster.sql(readSql('database/migrations/202612111000_dev1_m2_community.sql'), { diagnostics: true });
    await cluster.sql(readSql('database/migrations/202612112300_dev1_m5_administration.sql'), { diagnostics: true });

    // Seed legacy identity per-column grants on ALL 7 identity tables + an inherited role grant + orphaned PROJECT_GROUP conversation.
    await cluster.sql(`
      CREATE ROLE legacy_reader NOLOGIN;
      GRANT legacy_reader TO authenticated;
      GRANT SELECT (email, password_hash) ON public.users TO PUBLIC, anon, authenticated;
      GRANT SELECT (student_code, anonymous_handle) ON public.academic_profiles TO anon, authenticated;
      GRANT SELECT (otp_hash, edu_email) ON public.student_verifications TO anon, authenticated;
      GRANT SELECT (skill_name) ON public.user_skills TO anon, authenticated;
      GRANT SELECT (refresh_hash) ON public.identity_sessions TO anon, authenticated;
      GRANT SELECT (refresh_hash) ON public.identity_spent_refresh TO anon, authenticated;
      GRANT SELECT (key, hits) ON public.identity_rate_limits TO anon, authenticated;

      DO $$ DECLARE u1 uuid; u2 uuid; f uuid; c uuid; g uuid; orphan_conv uuid; valid_conv uuid;
      BEGIN
        INSERT INTO public.users(email, password_hash, role, is_verified_student, verified_at, status)
          VALUES ('orphan-u1@sis.hust.edu.vn', 'hash1', 'VERIFIED_STUDENT', true, now(), 'ACTIVE') RETURNING id INTO u1;
        INSERT INTO public.users(email, password_hash, role, is_verified_student, verified_at, status)
          VALUES ('orphan-u2@sis.hust.edu.vn', 'hash2', 'VERIFIED_STUDENT', true, now(), 'ACTIVE') RETURNING id INTO u2;
        INSERT INTO public.academic_profiles(user_id, full_name, anonymous_handle) VALUES
          (u1, 'User One', 'anon_u1'), (u2, 'User Two', 'anon_u2');
        INSERT INTO public.faculties(code, name) VALUES ('ORPH', 'Orphan Test Faculty') RETURNING id INTO f;
        INSERT INTO public.courses(code, name, faculty_id) VALUES ('OR1001', 'Orphan Test Course', f) RETURNING id INTO c;
        INSERT INTO public.study_groups(name, course_id, semester, leader_id)
          VALUES ('Valid Group', c, '2026.1', u1) RETURNING id INTO g;
        INSERT INTO public.conversations(type, study_group_id, title)
          VALUES ('PROJECT_GROUP', g, 'Valid group chat') RETURNING id INTO valid_conv;
        INSERT INTO public.conversation_participants(conversation_id, user_id) VALUES (valid_conv, u1);

        -- Orphaned PROJECT_GROUP conversation (study_group_id IS NULL) with historical participants & messages
        INSERT INTO public.conversations(type, study_group_id, title)
          VALUES ('PROJECT_GROUP', NULL, 'Legacy Orphaned Group Chat') RETURNING id INTO orphan_conv;
        INSERT INTO public.conversation_participants(conversation_id, user_id)
          VALUES (orphan_conv, u1), (orphan_conv, u2);
        INSERT INTO public.messages(conversation_id, sender_id, content)
          VALUES (orphan_conv, u1, 'Historical orphan message must never be lost');

        -- Invalid legacy DIRECT conversation with NULL direct_pair_key
        INSERT INTO public.conversations(type, direct_pair_key, title)
          VALUES ('DIRECT', NULL, 'Legacy Invalid DM');
      END $$;
    `, { diagnostics: true });

    // Preflight MUST run cleanly and detect BOTH the orphaned group conversation AND the invalid DIRECT conversation!
    const preflightOut = cluster.psqlDb('campus_m5_test', readSql('database/checks/full_system_preflight.sql'));
    assert.equal(preflightOut.status, 0, preflightOut.stderr);
    assert.match(preflightOut.stdout, /orphaned_project_group_conversations\|1/);
    assert.match(preflightOut.stdout, /orphaned_project_group_participants\|2/);
    assert.match(preflightOut.stdout, /invalid_direct_null_pair_key\|1/);

    // Integration migration MUST FAIL SAFELY and preserve both historical participants and message!
    await assert.rejects(
      cluster.sql(readSql('database/migrations/202612120900_integration_full_system.sql'), { diagnostics: true }),
      /Orphaned PROJECT_GROUP conversations detected/
    );
    assert.equal(await cluster.sql(`SELECT count(*) FROM public.conversation_participants p
      JOIN public.conversations c ON c.id = p.conversation_id WHERE c.study_group_id IS NULL;`), '2');
    assert.equal(await cluster.sql(`SELECT count(*) FROM public.messages WHERE content='Historical orphan message must never be lost';`), '1');

    // Reconcile ONLY the orphaned PROJECT_GROUP conversation first -> invalid DIRECT conversation MUST still fail safely!
    await cluster.sql(`
      DO $$ DECLARE u1 uuid; c uuid; g2 uuid;
      BEGIN
        SELECT id INTO u1 FROM public.users WHERE email='orphan-u1@sis.hust.edu.vn';
        SELECT id INTO c FROM public.courses WHERE code='OR1001';
        INSERT INTO public.study_groups(name, course_id, semester, leader_id, is_recruiting)
          VALUES ('Reconciled Legacy Group', c, '2026.1', u1, false) RETURNING id INTO g2;
        INSERT INTO public.group_members(group_id, user_id, member_role)
          SELECT g2, user_id, CASE WHEN user_id = u1 THEN 'LEAD'::public.group_member_role ELSE 'MEMBER'::public.group_member_role END
          FROM public.conversation_participants p
          JOIN public.conversations cv ON cv.id = p.conversation_id
          WHERE cv.type = 'PROJECT_GROUP' AND cv.study_group_id IS NULL;
        UPDATE public.conversations SET study_group_id = g2 WHERE type = 'PROJECT_GROUP' AND study_group_id IS NULL;
      END $$;
    `);
    await assert.rejects(
      cluster.sql(readSql('database/migrations/202612120900_integration_full_system.sql'), { diagnostics: true }),
      /Legacy group or conversation data needs operator reconciliation/
    );

    // Reconcile the legacy DIRECT conversation with canonical direct_pair_key and both participants.
    await cluster.sql(`
      DO $$ DECLARE u1 uuid; u2 uuid; dm_id uuid;
      BEGIN
        SELECT id INTO u1 FROM public.users WHERE email='orphan-u1@sis.hust.edu.vn';
        SELECT id INTO u2 FROM public.users WHERE email='orphan-u2@sis.hust.edu.vn';
        SELECT id INTO dm_id FROM public.conversations WHERE type='DIRECT' AND direct_pair_key IS NULL;
        UPDATE public.conversations SET direct_pair_key = least(u1, u2)::text || ':' || greatest(u1, u2)::text WHERE id = dm_id;
        INSERT INTO public.conversation_participants(conversation_id, user_id) VALUES (dm_id, u1), (dm_id, u2) ON CONFLICT DO NOTHING;
      END $$;
    `);

    // Now 202612120900 succeeds; verify legacy identity column grants STILL exist before 202612121200,
    // and are COMPLETELY closed by 202612121200_release_hardening.sql!
    await cluster.sql(readSql('database/migrations/202612120900_integration_full_system.sql'), { diagnostics: true });
    assert.equal(await cluster.sql(`SELECT has_column_privilege('anon','public.users','email','SELECT');`), 't',
      'Pre-hardening fixture should reproduce legacy identity column grant');

    // Also test fail-closed detection of an inherited grant via custom role!
    await cluster.sql('GRANT SELECT (email) ON public.users TO legacy_reader;');
    await assert.rejects(
      cluster.sql(readSql('database/migrations/202612121200_release_hardening.sql'), { diagnostics: true }),
      /Privilege hardening failed.*users/
    );
    await cluster.sql('REVOKE ALL (email) ON public.users FROM legacy_reader;');

    // Now release hardening succeeds and closes ALL 7 identity tables + all other tables!
    await cluster.sql(readSql('database/migrations/202612121200_release_hardening.sql'), { diagnostics: true });

    // Confirm BOTH historical group participants, message, and reconciled DIRECT participants were preserved!
    assert.equal(await cluster.sql(`SELECT count(*) FROM public.messages WHERE content='Historical orphan message must never be lost';`), '1');
    assert.equal(await cluster.sql(`SELECT count(*) FROM public.conversation_participants;`), '5');
    // Rerunning 202612120900 on an already-integrated DB must report already applied cleanly.
    await assert.rejects(
      cluster.sql(readSql('database/migrations/202612120900_integration_full_system.sql'), { diagnostics: true }),
      /already applied/
    );

    // Confirm raw table/column/RPC access FAILS CLOSED with 42501 for anon and authenticated across all 7 identity tables!
    const identityChecks = [
      'SELECT email FROM public.users LIMIT 0',
      'SELECT password_hash FROM public.users LIMIT 0',
      'SELECT student_code, anonymous_handle FROM public.academic_profiles LIMIT 0',
      'SELECT otp_hash, edu_email FROM public.student_verifications LIMIT 0',
      'SELECT skill_name FROM public.user_skills LIMIT 0',
      'SELECT refresh_hash FROM public.identity_sessions LIMIT 0',
      'SELECT refresh_hash FROM public.identity_spent_refresh LIMIT 0',
      'SELECT key, hits FROM public.identity_rate_limits LIMIT 0',
      "SELECT public.m1_credentials('orphan-u1@sis.hust.edu.vn')",
      'SELECT public.m1_live_session(NULL, NULL)',
      'SELECT public.m5_trace_anonymous_author(NULL, NULL, NULL, NULL)',
    ];
    for (const role of ['anon', 'authenticated']) {
      for (const stmt of identityChecks) {
        await assert.rejects(
          cluster.sql(`SET ROLE ${role}; ${stmt};`),
          err => err.pgCode === '42501',
          `${role} must be denied: ${stmt}`
        );
      }
    }

    // Confirm service_role retains required read/write access on identity tables and append-only audit log!
    assert.equal(await cluster.sql(`SELECT count(*) FROM public.users;`, { service: true }), '2');
    assert.equal(await cluster.sql(`SELECT count(*) FROM public.academic_profiles;`, { service: true }), '2');

    // Confirm post_migration_verify.sql AND m1_supabase_preflight.sql run with ZERO failures!
    const postVerify = cluster.psqlDb('campus_m5_test', readSql('database/checks/post_migration_verify.sql'));
    assert.equal(postVerify.status, 0, postVerify.stderr);
    for (const line of postVerify.stdout.split(/\r?\n/)) {
      const parts = line.split('|');
      if (parts.length === 3 && /missing_|exposed_|service_role_missing|audit_log_immutability|orphaned_|invalid_direct_|retired_tables_|overfilled_/.test(parts[0])) {
        assert.equal(parts[1], '0', `Post-migration verify check failed: ${line}`);
      }
    }
    const m1Pre = cluster.psqlDb('campus_m5_test', readSql('database/checks/m1_supabase_preflight.sql'));
    assert.equal(m1Pre.status, 0, m1Pre.stderr);

    // Verify new structural constraints prevent inserting future orphaned PROJECT_GROUP or NULL-key DIRECT conversations.
    await assert.rejects(
      cluster.sql(`INSERT INTO public.conversations(type, study_group_id, title) VALUES ('PROJECT_GROUP', NULL, 'Blocked');`),
      err => err.pgCode === '23514'
    );
    await assert.rejects(
      cluster.sql(`INSERT INTO public.conversations(type, direct_pair_key, title) VALUES ('DIRECT', NULL, 'Blocked DM');`),
      err => err.pgCode === '23514'
    );

    // Verify safe initial ADMIN provisioning template (`database/admin/promote_initial_admin.sql`)!
    const promoTemplate = readSql('database/admin/promote_initial_admin.sql');
    // 1. Unedited placeholder MUST fail!
    assert.notEqual(cluster.psqlDb('campus_m5_test', promoTemplate).status, 0);
    // 2. Non-existent email MUST fail!
    assert.notEqual(cluster.psqlDb('campus_m5_test', promoTemplate.replace('REPLACE_WITH_VERIFIED_HUST_EMAIL@hust.edu.vn', 'missing@hust.edu.vn')).status, 0);
    // 3. Unverified account MUST fail!
    await cluster.sql(`INSERT INTO public.users(email, password_hash, role, is_verified_student, status)
      VALUES ('unverified-admin@sis.hust.edu.vn', 'hash3', 'UNVERIFIED_USER', false, 'ACTIVE');`);
    assert.notEqual(cluster.psqlDb('campus_m5_test', promoTemplate.replace('REPLACE_WITH_VERIFIED_HUST_EMAIL@hust.edu.vn', 'unverified-admin@sis.hust.edu.vn')).status, 0);
    // 4. Suspended verified account MUST fail!
    await cluster.sql(`INSERT INTO public.users(email, password_hash, role, is_verified_student, verified_at, status)
      VALUES ('suspended-admin@sis.hust.edu.vn', 'hash4', 'VERIFIED_STUDENT', true, now(), 'SUSPENDED');`);
    assert.notEqual(cluster.psqlDb('campus_m5_test', promoTemplate.replace('REPLACE_WITH_VERIFIED_HUST_EMAIL@hust.edu.vn', 'suspended-admin@sis.hust.edu.vn')).status, 0);
    // 5. Verified ACTIVE account with password hash MUST succeed and write immutable audit log!
    const promoOk = cluster.psqlDb('campus_m5_test', promoTemplate.replace('REPLACE_WITH_VERIFIED_HUST_EMAIL@hust.edu.vn', 'orphan-u1@sis.hust.edu.vn'));
    assert.equal(promoOk.status, 0, promoOk.stderr);
    assert.equal(await cluster.sql(`SELECT role FROM public.users WHERE email='orphan-u1@sis.hust.edu.vn';`), 'ADMIN');
    assert.equal(await cluster.sql(`SELECT count(*) FROM public.m5_admin_audit_logs WHERE action='PROMOTE_INITIAL_ADMIN';`), '1');
    // 6. Re-running on already-ADMIN account MUST abort as no-op!
    assert.notEqual(cluster.psqlDb('campus_m5_test', promoTemplate.replace('REPLACE_WITH_VERIFIED_HUST_EMAIL@hust.edu.vn', 'orphan-u1@sis.hust.edu.vn')).status, 0);
  });

  await t.test('3. Staff self-moderation governance: blocks self-dismiss & self-restore (named + anonymous), allows peer moderation and audited self-removal', async () => {
    const sql = fixtureSql();
    const { app, hashPassword } = isolatedM5Application(sql);
    await seedM5Catalog(sql);
    const run = randomUUID().slice(0, 8);
    const emails = Object.fromEntries(
      ['student1', 'student2', 'student3', 'mod', 'admin', 'admin2']
        .map(k => [k, `m5-auto-${run}-${k}@sis.hust.edu.vn`])
    );
    await seedM5Users(sql, hashPassword, emails);

    const server = app.listen(0, '127.0.0.1');
    t.after(() => server.close());
    await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}/api/v1`;

    async function req(route, { actor, method = 'GET', data, status = 200 } = {}) {
      const r = await fetch(base + route, {
        method,
        headers: {
          Origin: origin,
          'X-Campus-Session': '1',
          ...(actor?.accessToken ? { Authorization: `Bearer ${actor.accessToken}` } : {}),
          ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: data !== undefined ? JSON.stringify(data) : undefined,
      });
      const body = await r.json();
      assert.ok([status].flat().includes(r.status), `${method} ${route}: got ${r.status} (${body.error?.code ?? 'OK'}), expected ${status}`);
      return { ...body, status: r.status };
    }

    const [s1, s2, s3, mod, admin, admin2] = await Promise.all(
      Object.values(emails).map(async email => (await req('/identity/login', { method: 'POST', data: { email, password } })).data)
    );
    const { data: catalog } = await req('/identity/catalog');
    const itCourse = catalog.courses.find(c => c.code === 'IT5990');
    const id = v => literal(v, 'uuid');

    // Set LEAKED_EXAM threshold to 3 cleanly via admin
    await req('/moderation/admin/settings/LEAKED_EXAM', {
      actor: admin, method: 'PATCH', data: { thresholdCount: 3, isEnabled: true, reason: 'Standard threshold for self-mod test' },
    });

    // A. MODERATOR creates an ANONYMOUS post; 3 students report it -> auto-hidden!
    const modAnonPost = (await req('/feed/posts', {
      actor: mod, method: 'POST', status: 201,
      data: {
        feedScope: 'COURSE', courseId: itCourse.id, postType: 'QUESTION', isAnonymous: true,
        title: `SelfMod Anon ${run}`, contentBody: 'Anonymous post authored by moderator for governance testing.',
      },
    })).data;
    for (const reporter of [s1, s2, s3]) {
      await req('/moderation/reports', {
        actor: reporter, method: 'POST', status: 201,
        data: { targetType: 'POST', targetId: modAnonPost.id, reasonCode: 'LEAKED_EXAM' },
      });
    }
    assert.equal(await sql(`SELECT status FROM public.posts WHERE id=${id(modAnonPost.id)};`), 'HIDDEN_PENDING_REVIEW');

    // Queue MUST still hide anonymous author even when viewer is mod!
    const queueRes = await req('/moderation/admin/queue?status=PENDING&targetType=POST&limit=50', { actor: mod });
    const queuedAnon = queueRes.data.find(x => x.target_id === modAnonPost.id);
    assert.ok(queuedAnon);
    assert.equal(queuedAnon.target_content.author_id, null);
    assert.equal(queuedAnon.target_content.author_name, null);

    // Moderator CANNOT dismiss reports against own anonymous post -> 403 SELF_MODERATION_FORBIDDEN
    const selfDismiss = await req(`/moderation/admin/queue/POST/${modAnonPost.id}/resolve`, {
      actor: mod, method: 'PATCH', status: 403,
      data: { status: 'RESOLVED_DISMISSED', reason: 'Attempt to self-dismiss own anonymous post' },
    });
    assert.equal(selfDismiss.error.code, 'SELF_MODERATION_FORBIDDEN');
    assert.equal(await sql(`SELECT status FROM public.posts WHERE id=${id(modAnonPost.id)};`), 'HIDDEN_PENDING_REVIEW');
    assert.equal(await sql(`SELECT count(*) FROM public.content_reports WHERE target_id=${literal(modAnonPost.id)} AND status='PENDING';`), '3');

    // Moderator CANNOT directly restore own anonymous post (via /moderate OR /actions) -> 403 SELF_MODERATION_FORBIDDEN
    const selfRestore = await req(`/moderation/admin/content/POST/${modAnonPost.id}/moderate`, {
      actor: mod, method: 'POST', status: 403,
      data: { action: 'RESTORE_CONTENT', reason: 'Attempt to self-restore own anonymous post' },
    });
    assert.equal(selfRestore.error.code, 'SELF_MODERATION_FORBIDDEN');
    const selfRestoreLegacy = await req('/moderation/admin/actions', {
      actor: mod, method: 'POST', status: 403,
      data: { targetType: 'POST', targetId: modAnonPost.id, actionTaken: 'RESTORE_CONTENT', reason: 'Legacy route self-restore attempt' },
    });
    assert.equal(selfRestoreLegacy.error.code, 'SELF_MODERATION_FORBIDDEN');
    assert.equal(await sql(`SELECT status FROM public.posts WHERE id=${id(modAnonPost.id)};`), 'HIDDEN_PENDING_REVIEW');

    // A DIFFERENT staff member (admin) CAN dismiss & restore it!
    await req(`/moderation/admin/queue/POST/${modAnonPost.id}/resolve`, {
      actor: admin, method: 'PATCH', status: 200,
      data: { status: 'RESOLVED_DISMISSED', reason: 'Independent staff review cleared this post' },
    });
    assert.equal(await sql(`SELECT status FROM public.posts WHERE id=${id(modAnonPost.id)};`), 'PUBLISHED');

    // B. ADMIN uploads a NAMED DOCUMENT; reported -> admin CANNOT dismiss or restore own document,
    //    CAN still perform audited violation removal (-20 Karma once + immutable audit)!
    const adminDoc = (await req('/resources/upload', {
      actor: admin, method: 'POST', status: 201,
      data: {
        facultyId: itCourse.faculty_id, courseId: itCourse.id, semester: '2026.1',
        docType: 'SUMMARY_NOTE', title: `Admin SelfMod Doc ${run}`,
        fileUrl: `https://academic.invalid/selfmod-${run}.pdf`, fileName: 'selfmod.pdf',
      },
    })).data;
    await req('/moderation/reports', {
      actor: s1, method: 'POST', status: 201,
      data: { targetType: 'DOCUMENT', targetId: adminDoc.id, reasonCode: 'COPYRIGHT_WRONG_DOC' },
    });
    await req(`/moderation/admin/queue/DOCUMENT/${adminDoc.id}/resolve`, {
      actor: admin, method: 'PATCH', status: 403,
      data: { status: 'RESOLVED_DISMISSED', reason: 'Admin cannot self-dismiss own document report' },
    });
    // Admin hides own document (allowed) then attempts self-restore -> 403 SELF_MODERATION_FORBIDDEN!
    await req(`/moderation/admin/content/DOCUMENT/${adminDoc.id}/moderate`, {
      actor: admin, method: 'POST', status: 200,
      data: { action: 'HIDE_CONTENT', reason: 'Admin voluntarily hides own document pending peer review' },
    });
    await req(`/moderation/admin/content/DOCUMENT/${adminDoc.id}/moderate`, {
      actor: admin, method: 'POST', status: 403,
      data: { action: 'RESTORE_CONTENT', reason: 'Admin cannot self-restore own document' },
    });
    // Another admin (admin2) CAN restore it, then admin CAN perform audited violation removal with -20 Karma!
    await req(`/moderation/admin/content/DOCUMENT/${adminDoc.id}/moderate`, {
      actor: admin2, method: 'POST', status: 200,
      data: { action: 'RESTORE_CONTENT', reason: 'Second admin verified document rights' },
    });
    assert.equal(await sql(`SELECT status FROM public.documents WHERE id=${id(adminDoc.id)};`), 'PUBLISHED');

    const adminKarmaBefore = Number(await sql(`SELECT karma_points FROM public.users WHERE id=${id(admin.user.userId)};`));
    const removed = await req(`/moderation/admin/content/DOCUMENT/${adminDoc.id}/moderate`, {
      actor: admin, method: 'POST', status: 200,
      data: { action: 'DELETE_CONTENT', reason: 'Audited self-removal for confirmed violation' },
    });
    assert.equal(removed.data.actionTaken, 'DELETED');
    assert.equal(removed.data.karmaDelta, -20);
    assert.equal(await sql(`SELECT status FROM public.documents WHERE id=${id(adminDoc.id)};`), 'DELETED');
    assert.equal(Number(await sql(`SELECT karma_points FROM public.users WHERE id=${id(admin.user.userId)};`)), adminKarmaBefore - 20);
    assert.equal(await sql(`SELECT count(*) FROM public.m5_admin_audit_logs
      WHERE actor_id=${id(admin.user.userId)} AND target_type='DOCUMENT' AND target_id=${literal(adminDoc.id)} AND action='DELETE_CONTENT';`), '1');
  });
});
