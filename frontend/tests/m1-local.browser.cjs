// Real browser → Express M1 test launcher → marked loopback PostgreSQL + SMTP inbox.
// No request interception, no fabricated session or OTP. Do not log credentials/cookies.
const { randomBytes } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const path = require('node:path');

module.exports = async function testLocal({ send, evaluate, until, baseUrl, assert, inboxOnly = false }) {
  assert.equal(baseUrl,'http://localhost:5173');
  const backend = 'http://localhost:4000/api/v1';
  const health = await fetch(`${backend}/health`);
  assert.ok(health.headers.get('X-Campus-Environment') === 'm1-local-loopback' ||
    health.headers.get('X-Campus-Fixture') === 'full-system-loopback', 'Do not test against another backend');
  const email = `m1-auto-ui-${randomBytes(5).toString('hex')}@sis.hust.edu.vn`;
  const password = randomBytes(16).toString('hex');
  const newPassword = randomBytes(16).toString('hex');
  const fill = (id,value) => evaluate(`(() => {
    const el=document.getElementById(${JSON.stringify(id)});
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(value)});
    el.dispatchEvent(new Event('input',{bubbles:true}));
  })()`);
  const go = async (route,selector) => {
    await send('Page.navigate',{url:baseUrl+route});
    await until(`!!document.querySelector(${JSON.stringify(selector)})`);
  };
  const submit = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  async function delivered(except) {
    for (let attempts=0;attempts<30;attempts++) {
      const html = await (await fetch('http://127.0.0.1:8025/')).text();
      for (const card of html.split('<article>').slice(1)) {
        if (!card.startsWith(`<h2>${email}</h2>`)) continue;
        const otp = card.match(/(\d{6})\.\s*[\r\n]/)?.[1];
        if (otp && otp !== except) return otp;
      }
      await new Promise(r=>setTimeout(r,200));
    }
    throw new Error('Did not receive the real backend OTP in the loopback inbox');
  }

  await go('/register-edu','#register-email');
  assert.equal(await evaluate(`(async()=> (await import('/src/config/api.config.ts')).API_CONFIG.baseUrl === '${backend}')()`),true);
  await fill('register-name','M1 Browser Local');
  await fill('register-password',password);
  await fill('register-confirm',password);
  if (inboxOnly) {
    await fill('register-email','ordinary-ui-address@sis.hust.edu.vn');
    await submit('main form button');
    await until(`document.querySelector('[role=alert]')?.textContent.includes('m1-manual-minh01@sis.hust.edu.vn')`);
    assert.equal(await evaluate(`location.pathname`),'/register-edu');
  }
  await fill('register-email',email);
  await submit('main form button');
  await until(`location.pathname === '/verify-otp' && !!document.querySelector('#verify-otp')`);
  const verification = await delivered();
  if (inboxOnly) {
    for (const host of ['127.0.0.1','localhost']) {
      await send('Page.navigate',{url:`http://${host}:8025/`});
      await until(`document.querySelector('h1')?.textContent.includes('Hộp thư thử nghiệm M1') &&
        Array.from(document.querySelectorAll('article h2')).some(el=>el.textContent===${JSON.stringify(email)})`);
    }
    console.log('PASS local registration restriction and actual OTP visible in Chrome using both loopback inbox URLs');
    return;
  }
  await fill('verify-otp',verification);
  await fill('verify-password',password);
  await submit('main form button[type=submit]');
  await until(`location.pathname === '/profile' && !!document.querySelector('#AcademicInfoForm-field-1')`);

  const savedAndRotated = await evaluate(`(async()=>{
    const identity=(await import('/src/services/identity.service.ts')).identityService;
    const session=await import('/src/services/session.client.ts');
    const profile=await identity.updateMyProfile({bio:'Persisted by Chrome on loopback',
      skills:[{skillName:'M1 local',category:'TECHNICAL',proficiencyLevel:'INTERMEDIATE'}]});
    const token=session.readSession().accessToken;
    const [a,b]=await Promise.all([session.refreshSession(token),session.refreshSession(token)]);
    return profile.bio === 'Persisted by Chrome on loopback' && profile.skills.length===1 && a===b && a!==token;
  })()`);
  assert.equal(savedAndRotated,true);
  await go('/profile','#AcademicInfoForm-field-8');
  assert.equal(await evaluate(`document.querySelector('#AcademicInfoForm-field-8').value`),'Persisted by Chrome on loopback');

  const handle = `M1Local_${randomBytes(4).toString('hex')}`;
  const alias = await evaluate(`(async()=>{
    const identity=(await import('/src/services/identity.service.ts')).identityService;
    const result=await identity.updateAnonymousHandle(${JSON.stringify(handle)});
    try { await identity.updateAnonymousHandle('M1Local_Blocked'); return false; }
    catch(error){return result.anonymousHandle===${JSON.stringify(handle)} && error.status===429;}
  })()`);
  assert.equal(alias,true);
  execFileSync(process.execPath,[path.resolve(__dirname,'../../backend/tests/integration/m1-local.cjs'),'sample-posts',email],
    { stdio:'ignore',timeout:15000,windowsHide:true });
  await go('/feed','main h1');
  await until(`document.querySelector('main')?.textContent.includes('M1 local — bài ẩn danh') &&
    document.querySelector('main')?.textContent.includes('M1 local — bài có tên')`);
  const projected = await evaluate(`(async()=>{
    const {apiRequest}=await import('/src/services/api.client.ts');
    const posts=await apiRequest('/feed?scope=CAMPUS');
    const own=posts.filter(row=>row.permissions.canEdit);
    const named=own.find(row=>!row.is_anonymous), anonymous=own.find(row=>row.is_anonymous);
    return !!named?.author?.id && !('anonymous_handle' in named.author) &&
      anonymous?.author?.anonymous_handle===${JSON.stringify(handle)} && !('author_id' in anonymous) && !('id' in anonymous.author);
  })()`);
  assert.equal(projected,true);

  await go('/forgot-password','#recovery-email');
  await fill('recovery-email',email);
  await submit('main form button');
  await until(`!!document.querySelector('#recovery-code')`);
  await fill('recovery-code',await delivered(verification));
  await fill('recovery-password',newPassword);
  await fill('recovery-confirm',newPassword);
  await submit('main form:nth-of-type(2) button');
  await until(`location.pathname==='/login' && !!document.querySelector('#login-email')`);
  await fill('login-email',email);
  await fill('login-password',newPassword);
  await submit('main form button[type=submit]');
  await until(`location.pathname==='/feed' && !!document.querySelector('main h1')`);
  const logout = await evaluate(`(async()=>{
    const session=await import('/src/services/session.client.ts');
    const token=session.readSession().accessToken;
    await session.logoutSession();
    const response=await fetch('${backend}/identity/profile/me',{headers:{Authorization:'Bearer '+token}});
    return response.status===401 && session.readSession()===null;
  })()`);
  assert.equal(logout,true);
  await until(`location.pathname==='/login'`);
  console.log('PASS M1 real local browser: register/mail/OTP, SQL profile & skills, cookie refresh, handle cooldown, named/anonymous, recovery, login/logout revocation');
};
