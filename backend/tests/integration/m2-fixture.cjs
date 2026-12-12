// Windows-only disposable PostgreSQL fixture. Never loads backend or frontend .env files.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { literal, localSql } = require('./m1-loopback-db.cjs');

const port = process.argv.includes('--fresh-check') ? 55483 : 55482;
const DB = 'campus_m2_test';
const marker = 'M2 isolated synthetic fixtures only';
const pg = process.env.M2_TEST_PG_BIN || 'C:\\Program Files\\PostgreSQL\\18\\bin';
const dir = path.join(process.env.LOCALAPPDATA || '.', 'Temp', 'opencode', `campus-m2-test-${port}`);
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
  return run('psql', ['-X','-w','-qAt','-h','127.0.0.1','-p',String(port),'-U','m1_test','-d',name,
    '-v','ON_ERROR_STOP=1'], { input, password });
}
function fixtureSql() {
  assert.ok(process.platform === 'win32' && process.env.LOCALAPPDATA);
  return localSql({ port, psql: exe('psql'), password: fs.readFileSync(pwFile, 'utf8').trim(),
    database: DB, fixtureMarker: marker, safeErrors: true });
}
const migration = fs.readFileSync(path.join(root,'database/migrations/202612111000_dev1_m2_community.sql'),'utf8');
async function setup({ upgrade = false } = {}) {
  assert.ok(process.platform === 'win32' && process.env.LOCALAPPDATA);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir);
    fs.writeFileSync(pwFile, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 });
    run('initdb', ['-D',dataDir,'-U','m1_test','--auth=scram-sha-256',`--pwfile=${pwFile}`,'--encoding=UTF8','--no-locale']);
  }
  const password = fs.readFileSync(pwFile, 'utf8').trim();
  try { run('pg_ctl', ['status','-D',dataDir]); }
  catch {
    run('pg_ctl',['start','-D',dataDir,'-l',path.join(dir,'postgres.log'),'-o',`-h 127.0.0.1 -p ${port}`,'-w'], { stdio: 'ignore' });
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
  const sql = fixtureSql();
  assert.equal(await sql('SELECT 1;'), '1');
  const initialized = await sql("SELECT to_regprocedure('public.m2_feed(uuid,jsonb)') IS NOT NULL;");
  if (initialized === 't') return;
  assert.equal(await sql("SELECT to_regclass('public.users') IS NULL;"), 't',
    'Partially configured fixture; do not rerun setup on existing data');
  await sql(`CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS; CREATE SCHEMA auth; CREATE SCHEMA extensions;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT NULL::uuid$$;
    GRANT USAGE ON SCHEMA auth, public TO anon,authenticated,service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO service_role;
    ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO anon,authenticated;`);
  for (const name of fs.readdirSync(path.join(root,'database/schema')).filter(file => /^0[1-8]_.*\.sql$/.test(file)).sort()) {
    let text = fs.readFileSync(path.join(root,'database/schema',name),'utf8');
    // Fresh Windows fixture can omit native extension DLLs blocked by Application Control.
    // M1/M2 versioned migrations are executed unmodified.
    if (process.env.M2_TEST_SKIP_NATIVE_EXTENSIONS === '1' && name.startsWith('01_')) {
      text = text.split(/\r?\n/).filter(line => !/^CREATE EXTENSION IF NOT EXISTS (pgcrypto|pg_trgm)|^CREATE INDEX IF NOT EXISTS idx_courses_(code|name)_trgm/.test(line)).join('\n');
    }
    await sql(text, { diagnostics: true });
  }
  await sql(fs.readFileSync(path.join(root,'database/migrations/202612090900_dev1_m1_identity.sql'),'utf8'), { diagnostics: true });
  if (upgrade) {
    await sql(`GRANT SELECT (author_id) ON public.posts TO anon;
      DO $$ DECLARE a uuid; b uuid; p uuid; c uuid; f uuid; m uuid;
      BEGIN
        INSERT INTO public.users(email) VALUES ('m2-upgrade-a@local.invalid') RETURNING id INTO a;
        INSERT INTO public.users(email) VALUES ('m2-upgrade-b@local.invalid') RETURNING id INTO b;
        INSERT INTO public.faculties(code,name) VALUES ('M2UP','Fixture upgrade faculty') RETURNING id INTO f;
        INSERT INTO public.courses(code,name,faculty_id) VALUES ('UP2000','Fixture upgrade course',f) RETURNING id INTO m;
        INSERT INTO public.posts(author_id,title,content_body,post_type,comment_count,upvote_count)
          VALUES (a,'Upgrade fixture','Fixture historical content','QUESTION',99,100) RETURNING id INTO p;
        INSERT INTO public.comments(post_id,author_id,content_body,status,is_accepted)
          VALUES (p,b,'Hidden legacy answer','HIDDEN_PENDING_REVIEW',true) RETURNING id INTO c;
        INSERT INTO public.comments(post_id,author_id,content_body,parent_comment_id) VALUES (p,b,'Historical child',c);
        UPDATE public.posts SET accepted_comment_id=c WHERE id=p;
        INSERT INTO public.votes(user_id,target_type,target_id) VALUES (b,'POST',p);
        INSERT INTO public.course_reviews(course_id,author_id,semester,difficulty_score,workload_score,
          grading_fairness_score,teaching_quality_score,reading_load_score,review_content)
          VALUES (m,b,'2026.1',1,2,3,4,5,'Legacy synthetic review');
      END $$;`, { diagnostics: true });
  }
  await sql(migration, { diagnostics: true });
  if (upgrade) {
    assert.equal(await sql(`SELECT (p.comment_count=0 AND p.upvote_count=1 AND p.accepted_comment_id IS NULL
      AND (SELECT count(*) FROM public.comments c WHERE c.post_id=p.id)=2
      AND EXISTS(SELECT FROM public.course_review_aggregates a JOIN public.courses c ON c.id=a.course_id
        WHERE c.code='UP2000' AND a.total_reviews=1 AND a.avg_reading_load=5)
      AND NOT has_column_privilege('anon','public.posts','author_id','SELECT'))
      FROM public.posts p WHERE p.title='Upgrade fixture';`), 't');
  }
}
if (require.main === module) (async () => {
  if (process.argv[2] === 'stop') run('pg_ctl',['stop','-D',dataDir,'-m','fast','-w']);
  else if (process.argv[2] === 'db') await setup({ upgrade: process.argv.includes('--upgrade') });
  else throw new Error('Use db [--upgrade] or stop.');
  console.log('M2 isolated PostgreSQL fixture command completed.');
})().catch(error => { console.error(error.message); process.exitCode = 1; });

module.exports = { fixtureSql, setup, dir, root };
