// Explicit opt-in against the running local acceptance launcher, not the Supabase runtime.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

test('M1 running local API uses live roles/status and revokes a suspended session', {
  skip: process.env.M1_TEST_RUNNING_LOCAL !== '1',
}, async () => {
  const base = 'http://localhost:4000/api/v1';
  const headers = (await fetch(`${base}/health`)).headers;
  assert.ok(headers.get('X-Campus-Environment') === 'm1-local-loopback' ||
    (process.env.CAMPUS_FULL_SYSTEM_FIXTURE === '1' && headers.get('X-Campus-Fixture') === 'full-system-loopback'));
  const email = `m1-auto-role-${randomBytes(6).toString('hex')}@sis.hust.edu.vn`;
  const password = randomBytes(20).toString('hex');
  const cli = (command,value) => execFileSync(process.execPath,
    [path.join(__dirname,'m1-local.cjs'),command,email,value], {stdio:'ignore',timeout:15000,windowsHide:true});
  const req = (route,method,body,token) => fetch(base+route,{
    method,
    headers:{Origin:'http://localhost:5173','Content-Type':'application/json','X-Campus-Session':'1',
      ...(token ? {Authorization:`Bearer ${token}`} : {})},
    ...(body === undefined ? {} : {body:JSON.stringify(body)}),
  });
  assert.equal((await req('/identity/register-edu','POST',{email,fullName:'M1 role fixture',password,passwordConfirmation:password})).status,202);
  const login = () => req('/identity/login','POST',{email,password});
  const initial = await login();
  assert.equal(initial.status,200);
  const token = (await initial.json()).data.accessToken;
  const reportProbe = () => req('/moderation/reports','POST',{},token);
  const adminProbe = () => req('/moderation/admin/settings/SPAM','PATCH',{},token);
  const myProfile = () => req('/identity/profile/me','GET',undefined,token);
  assert.equal((await reportProbe()).status,403);
  assert.equal((await req('/communication/conversations','GET',undefined,token)).status,403);
  assert.equal((await adminProbe()).status,403);
  cli('role','MODERATOR');
  assert.equal((await adminProbe()).status,403);
  cli('role','ADMIN');
  assert.equal((await adminProbe()).status,400);
  assert.equal((await reportProbe()).status,403);
  cli('status','SUSPENDED');
  assert.equal((await myProfile()).status,403);
  assert.equal((await login()).status,403);
  cli('status','ACTIVE');
  assert.equal((await myProfile()).status,401);
});
