// Explicit opt-in entrypoint for manual M1 acceptance. The production server never imports it.
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, createHash } = require('node:crypto');
const assert = require('node:assert/strict');
const express = require('express');
const { createTypeScriptLoader } = require('../../../scripts/test-typescript.cjs');
const { localSql, makeLocalAdapter, literal } = require('./m1-loopback-db.cjs');

const apiPort = 4000;
const origin = 'http://localhost:5173';
const synthetic = /^m1-(?:manual|auto)-[a-z0-9][a-z0-9-]{0,47}@sis\.hust\.edu\.vn$/i;
const roles = ['UNVERIFIED_USER','VERIFIED_STUDENT','MODERATOR','ADMIN'];
const statuses = ['ACTIVE','WARNED','SUSPENDED','BANNED'];
const cohortCode = 'M1LOCAL';

function fixtureKeys(dir) {
  const file = path.join(dir,'m1-local-session-keys.json');
  if (!fs.existsSync(file)) {
    try {
      fs.writeFileSync(file, JSON.stringify({ jwtAccessSecret: randomBytes(32).toString('hex'),
        identityPepper: randomBytes(32).toString('hex') }), { flag:'wx',mode:0o600 });
    } catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  const keys = JSON.parse(fs.readFileSync(file,'utf8'));
  assert.match(keys.jwtAccessSecret,/^[a-f0-9]{64}$/);
  assert.match(keys.identityPepper,/^[a-f0-9]{64}$/);
  return { jwtAccessSecret:keys.jwtAccessSecret,identityPepper:keys.identityPepper };
}

function sampleId(email, kind) {
  const id = createHash('sha256').update(`M1 fixture ${email}:${kind}`).digest('hex').slice(0,32);
  return `${id.slice(0,8)}-${id.slice(8,12)}-4${id.slice(13,16)}-8${id.slice(17,20)}-${id.slice(20)}`;
}

async function main() {
  assert.ok(process.platform === 'win32' && process.env.LOCALAPPDATA, 'This launcher targets the existing Windows test cluster');
  const useM5 = process.env.M1_USE_M5_FIXTURE === '1';
  const useM2 = process.env.M1_USE_M2_FIXTURE === '1';
  const fixture = useM5 ? require('./m5-fixture.cjs') : useM2 ? require('./m2-fixture.cjs') : undefined;
  const dir = fixture?.dir ?? path.join(process.env.LOCALAPPDATA,'Temp','opencode','campus-m1-pg-59348');
  const psql = process.env.M1_TEST_PSQL || 'C:\\Program Files\\PostgreSQL\\18\\bin\\psql.exe';
  const sql = fixture ? fixture.fixtureSql() : localSql({ port:59348,psql,password:fs.readFileSync(path.join(dir,'pw'),'utf8').trim() });
  const mode = process.argv[2] || 'serve';
  assert.equal(await sql('SELECT 1;'),'1');

  // Optional local-only scenario setup. Never add a role/status API to the app.
  if (mode !== 'serve') {
    const email = process.argv[3]?.toLowerCase();
    const value = process.argv[4];
    assert.ok(synthetic.test(email ?? ''),'Use an existing synthetic m1-manual-/m1-auto- address only');
    if (mode === 'role' || mode === 'status') {
      const values = mode === 'role' ? roles : statuses;
      assert.ok(values.includes(value),'Unknown role/status.');
      const type = mode === 'role' ? 'public.user_role' : 'public.user_status';
      const changed = await sql(`UPDATE public.users SET ${mode}=${literal(value,type)}
        WHERE email=${literal(email)} RETURNING true;`);
      assert.equal(changed,'t','Register the synthetic address first.');
      console.log(`Updated ${mode} on one synthetic local account. Log in again for updated UI.`);
      return;
    }
    assert.equal(mode,'sample-posts');
    const result = await sql(`WITH author AS (
      SELECT id FROM public.users WHERE email=${literal(email)} AND is_verified_student AND status IN ('ACTIVE','WARNED')
    ), posts AS (
      INSERT INTO public.posts(id,author_id,post_type,title,content_body,is_anonymous)
      SELECT x.id,author.id,'QUESTION',x.title,'Dữ liệu tổng hợp để kiểm tra định danh M1.',x.hidden
      FROM author CROSS JOIN (VALUES (${literal(sampleId(email,'named'),'uuid')},'M1 local — bài có tên',false),
        (${literal(sampleId(email,'anon'),'uuid')},'M1 local — bài ẩn danh',true)) x(id,title,hidden)
      ON CONFLICT (id) DO NOTHING RETURNING 1
    ) SELECT EXISTS (SELECT 1 FROM author), (SELECT count(*) FROM posts);`);
    assert.ok(result === 't|2' || result === 't|0','Use a verified and active synthetic account.');
    console.log('Named and anonymous synthetic posts available on the local campus feed.');
    return;
  }

  await sql(`BEGIN;
    INSERT INTO public.faculties(code,name) VALUES ('${cohortCode}','Khoa thử nghiệm M1')
    ON CONFLICT (code) DO NOTHING;
    INSERT INTO public.courses(code,name,faculty_id) SELECT '${cohortCode}','Học phần thử nghiệm M1',id
    FROM public.faculties WHERE code='${cohortCode}' ON CONFLICT (code) DO NOTHING;
    COMMIT;`);
  const source = path.resolve(__dirname,'../../src');
  const mock = { supabase:makeLocalAdapter(sql, {
    extraRpc: useM5 ? require('./m5-local.cjs').m5ExtraRpc : useM2 ? require('./m2-local.cjs').extraRpc : {},
  }) };
  const env = {
    ...fixtureKeys(dir), nodeEnv:'test', corsOrigin:origin,
    // This value exists only in the injected test config; it is never sent to Supabase.
    supabaseServiceRoleKey:'local-fixture-not-a-key', smtpHost:'127.0.0.1', smtpPort:1025,
    mailFrom:'campus-social@local.invalid',
  };
  const load = createTypeScriptLoader({
    [path.join(source,'database/index.ts')]:mock,
    [path.join(source,'config/database.config.ts')]:mock,
    [path.join(source,'config/env.config.ts')]:{envConfig:env},
  }, { Buffer });
  const app = express();
  const productionApp = load(path.join(source,'app.ts')).default;
  const parse = express.json({limit:'32kb',inflate:false});
  const emailCommand = /^\/api\/v1\/identity\/(?:register-edu|resend-otp|verify-otp|forgot-password|reset-password|login)\/?$/;
  const protectedProbe = /^\/api\/v1\/(?:moderation\/admin\/settings\/spam|moderation\/reports)$/;
  const localCors = (req,res) => {
    if (req.get('Origin') === origin) {
      res.set('Access-Control-Allow-Origin',origin);
      res.set('Access-Control-Allow-Credentials','true');
      res.vary('Origin');
    }
  };
  const read = new Set(['GET','HEAD','OPTIONS']);
  app.use((req,res,next) => {
    if (req.get('Host') !== `localhost:${apiPort}` && req.get('Host') !== `127.0.0.1:${apiPort}`) {
      res.sendStatus(403); return;
    }
    const path = req.path.toLowerCase().replace(/\/+$/,'');
    const identity = /^\/api\/v1\/identity(?:\/|$)/.test(path);
    const readSupported = read.has(req.method) && (
      /^\/api\/v1\/(?:health|communication\/conversations|study-groups\/[\da-f-]+\/workspace)$/.test(path)
      || (useM2 || useM5) && /^\/api\/v1\/feed(?:\/posts\/[\da-f-]+)?$/.test(path));
    if (!identity && !readSupported && !protectedProbe.test(path)) {
      localCors(req,res);
      res.status(501).json({ success:false,error:{ code:'LOCAL_M1_ONLY',message:'Thao tác này ngoài phạm vi buổi nghiệm thu M1 local.' } });
      return;
    }
    if (read.has(req.method) || (!emailCommand.test(path) && !protectedProbe.test(path))) return next();
    parse(req,res,error => {
      if (error) { next(error); return; }
      if (protectedProbe.test(path) ? Object.keys(req.body || {}).length > 0
        : typeof req.body?.email !== 'string' || !synthetic.test(req.body.email.trim())) {
        localCors(req,res);
        const message = protectedProbe.test(path)
          ? 'Kiểm tra quyền local chỉ chấp nhận yêu cầu không có dữ liệu ghi.'
          : 'Bản thử M1 local không nhận email HUST thật. Hãy dùng m1-manual-<tên-thử>@sis.hust.edu.vn, ví dụ m1-manual-minh01@sis.hust.edu.vn. Mã OTP nằm trong hộp thư thử nghiệm http://127.0.0.1:8025/, không gửi tới HUST.';
        res.status(400).json({ success:false,error:{ code:'LOCAL_FIXTURES_ONLY',message } });
        return;
      }
      next();
    });
  });
  app.use((_req,res,next) => { res.set('X-Campus-Environment','m1-local-loopback'); next(); });
  app.use(productionApp);
  app.use(load(path.join(source,'common/middlewares/error.middleware.ts')).errorMiddleware);
  const server = app.listen(apiPort,'127.0.0.1',() => console.log('M1 local only: http://localhost:4000/api/v1 → marked PostgreSQL loopback (no Supabase).'));
  server.on('error',error => { console.error(`M1 local server unavailable (${error.code || error.name})`);process.exitCode=1; });
}
main().catch(error => { console.error(`M1 local setup failed: ${error.message}`);process.exitCode=1; });
