// Test-only bridge. Not imported by src/, build, production runtime or Supabase.
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');

const marker = 'campus_m1_test:m1_test:127.0.0.1:M1 isolated synthetic fixtures only';
const literal = (value, type = 'text') => value == null ? `NULL::${type}`
  : `convert_from(decode('${Buffer.from(typeof value === 'object' ? JSON.stringify(value) : String(value), 'utf8').toString('hex')}','hex'),'UTF8')::${type}`;

function localSql({ port, psql = 'psql', password, database = 'campus_m1_test', fixtureMarker,
  safeErrors = false }) {
  assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65535, 'Missing isolated PostgreSQL port');
  assert.ok(
    database === 'campus_m1_test' ||
    (database === 'campus_m2_test' && fixtureMarker === 'M2 isolated synthetic fixtures only') ||
    (database === 'campus_m5_test' && fixtureMarker === 'M5 isolated synthetic fixtures only')
  );
  const expected = fixtureMarker ? `${database}:m1_test:127.0.0.1:${fixtureMarker}` : marker;
  // Do not inherit PG connection overrides, TLS modes, services or forwarded host addresses.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^PG/i.test(key)));
  Object.assign(env, { PGHOSTADDR: '127.0.0.1', PGSSLMODE: 'disable', PGCLIENTENCODING: 'UTF8', PGPASSWORD: password || '' });
  const execute = (statement, options) => new Promise((resolve, reject) => {
    const child = spawn(psql, ['-X','-w','-qAt','-h','127.0.0.1','-p',String(port),'-U','m1_test',
      '-d',database,'-v','ON_ERROR_STOP=1'], { env, windowsHide: true, stdio: ['pipe','pipe','pipe'] });
    let result = '';
    let failure = '';
    child.stderr.setEncoding('utf8').on('data', data => { failure = (failure + data).slice(0, 16384); });
    const timer = setTimeout(() => child.kill(), 12_000);
    child.on('error', () => { clearTimeout(timer); reject(new Error('Cannot start isolated psql')); });
    child.stdout.setEncoding('utf8').on('data', data => {
      result += data;
      if (result.length > 4_000_000) child.kill();
    });
    child.stdin.on('error', () => {});
    child.on('close', code => {
      clearTimeout(timer);
      if (code === 0) resolve(result.trim());
      else {
        const pg = /ERROR:\s+([A-Z0-9]{5}):\s+([^\r\n]+)/.exec(failure);
        const message = options?.diagnostics ? `\n${failure}` : pg ? ` (${pg[1]})` : '';
        const error = new Error(`Isolated PostgreSQL command failed (${code ?? 'timeout'})${message}`);
        error.pgCode = pg?.[1];
        error.pgMessage = pg?.[1]?.startsWith('PT') ? pg[2].trim() : undefined;
        reject(error);
      }
    });
    child.stdin.end(`${safeErrors ? '\\set VERBOSITY verbose\n' : ''}SET statement_timeout='${options?.diagnostics ? 60 : 8}s';\n${statement}\n`);
  });
  // Perform the marker check on each new connection, before the caller's SQL.
  const verify = `SELECT (current_database() || ':' || current_user || ':' || host(inet_server_addr()) ||
    ':' || obj_description('public.identity_test_marker'::regclass)) = '${expected}' AS m1_verified \\gset
\\if :m1_verified
`;
  return async (statement, options) => {
    const verified = await execute(`${verify}${options?.service ? 'SET ROLE service_role;' : ''}\n${statement}\n\\else\n\\echo M1_WRONG_DATABASE\n\\endif`, options);
    if (verified === 'M1_WRONG_DATABASE') throw new Error('Refusing a database without the expected isolated M1 marker');
    return verified;
  };
}

const rpcParameters = {
  m1_take_limit: { p_key:'text',p_seconds:'integer',p_max:'integer' },
  m1_credentials: { p_email:'text' },
  m1_issue_otp: { p_email:'text',p_purpose:'text',p_digest:'text',p_other_digest:'text',p_name:'text',p_password_hash:'text',p_handle:'text' },
  m1_consume_otp: { p_email:'text',p_purpose:'text',p_digest:'text',p_expected_hash:'text',p_new_hash:'text',p_sid:'uuid',p_refresh_hash:'text' },
  m1_start_session: { p_user:'uuid',p_expected_hash:'text',p_sid:'uuid',p_refresh_hash:'text' },
  m1_rotate_session: { p_sid:'uuid',p_old:'text',p_new:'text' },
  m1_end_session: { p_sid:'uuid',p_hash:'text',p_actor:'uuid' },
  m1_live_session: { p_sid:'uuid',p_user:'uuid' },
  m1_read_profile: { p_user:'uuid',p_owner:'boolean' },
  m1_update_profile: { p_user:'uuid',p_patch:'jsonb',p_skills:'jsonb' },
  m1_change_handle: { p_user:'uuid',p_handle:'text' },
};

function makeLocalAdapter(sql, { extraRpc = {}, fromFixture } = {}) {
  const serviceSql = sqlText => sql(sqlText, { service: true });
  async function rows(query) {
    return JSON.parse(await serviceSql(`SELECT coalesce(jsonb_agg(to_jsonb(t)),'[]'::jsonb) FROM (${query}) t;`));
  }
  const unsupported = () => { throw new Error('Operation not supported by the local M1 adapter'); };
  const selected = {
    faculties: 'SELECT id,code,name,description FROM public.faculties ORDER BY code',
    courses: 'SELECT id,code,name,faculty_id,credits FROM public.courses ORDER BY code',
  };
  const uuidSet = args => Array.isArray(args) && args.length && args.length <= 50
    ? args.map(value => literal(value, 'uuid')).join(',') : unsupported();

  function readPosts() {
    let id, scope, status, type, acceptedOnly = false, ordered = 'p.created_at DESC, p.id';
    const from = () => `FROM public.posts p WHERE ${[
      id !== undefined ? `p.id = ${literal(id, 'uuid')}` : 'true',
      status !== undefined ? `p.status = ${literal(status, 'public.content_status')}` : 'true',
      scope !== undefined ? `p.feed_scope::text = ${literal(scope)}` : 'true',
      type !== undefined ? `p.post_type::text = ${literal(type)}` : 'true',
      acceptedOnly ? 'p.accepted_comment_id IS NULL' : 'true',
    ].join(' AND ')}`;
    const query = {
      eq(key, value) {
        if (key === 'id') id = value;
        else if (key === 'feed_scope') scope = value;
        else if (key === 'status') status = value;
        else if (key === 'post_type') type = value;
        else return unsupported();
        return query;
      },
      is(key, value) {
        if (key !== 'accepted_comment_id' || value !== null) return unsupported();
        acceptedOnly = true; return query;
      },
      order(key, order) {
        if (order?.ascending !== false || !['upvote_count','comment_count','created_at'].includes(key)) return unsupported();
        if (key === 'upvote_count') ordered = 'p.upvote_count DESC,p.comment_count DESC,p.created_at DESC,p.id';
        return query;
      },
      async range(first, last) {
        if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || first < 0 || last < first || last-first > 49) return unsupported();
        const data = await rows(`SELECT p.* ${from()} ORDER BY ${ordered} LIMIT ${last-first+1} OFFSET ${first}`);
        return { data, count: Number(await serviceSql(`SELECT count(*) ${from()};`)), error: null };
      },
      async maybeSingle() {
        if (id === undefined) return unsupported();
        const data = await rows(`SELECT p.* ${from()}`);
        return { data: data[0] ?? null, error: null };
      },
    };
    return { select: () => query };
  }

  function readComments() {
    let post;
    const query = {
      eq(key, value) {
        if (key === 'post_id') post = value;
        else if (key !== 'status' || value !== 'PUBLISHED') return unsupported();
        return query;
      },
      order(key) {
        if (!['is_accepted','created_at'].includes(key)) return unsupported();
        return query;
      },
      then(resolve, reject) {
        if (!post) return unsupported();
        return rows(`SELECT c.* FROM public.comments c WHERE c.post_id=${literal(post,'uuid')}
          AND c.status='PUBLISHED' ORDER BY c.is_accepted DESC,c.created_at`).then(data => resolve({ data, error:null }),reject);
      },
    };
    return { select: () => query };
  }

  return {
    async rpc(name, params) {
      const enabled = { ...rpcParameters, ...extraRpc };
      if (!Object.hasOwn(enabled, name)) return unsupported();
      const types = enabled[name];
      if (Object.keys(params).length !== Object.keys(types).length ||
          !Object.keys(types).every(key => Object.hasOwn(params,key))) return unsupported();
      const args = Object.entries(types).map(([key,type]) => `${key}=>${literal(params[key],type)}`);
      try {
        const out = await serviceSql(`SELECT coalesce(to_jsonb(public.${name}(${args.join(',')}))::text,'null');`);
        return { data: JSON.parse(out), error: null };
      } catch (error) {
        if (!error.pgCode) throw error;
        return { data: null, error: { code: error.pgCode, message: error.pgMessage || 'Fixture PostgreSQL error' } };
      }
    },
    from(table) {
      const override = fromFixture?.(table, serviceSql);
      if (override) return override;
      if (Object.hasOwn(selected, table)) {
        return {
          select: (cols = '') => {
            const includeArchived = typeof cols === 'string' && cols.includes('archived_at');
            const makeQuery = (onlyActive) => {
              const baseSql = table === 'faculties'
                ? `SELECT id,code,name,description${includeArchived ? ',archived_at' : ''} FROM public.faculties${onlyActive ? ' WHERE archived_at IS NULL' : ''} ORDER BY code`
                : `SELECT id,code,name,faculty_id,credits${includeArchived ? ',archived_at' : ''} FROM public.courses${onlyActive ? ' WHERE archived_at IS NULL' : ''} ORDER BY code`;
              return {
                is(key, val) {
                  if (key !== 'archived_at' || val !== null) return unsupported();
                  return makeQuery(true);
                },
                async order() {
                  return { data: await rows(baseSql), error: null };
                },
              };
            };
            return makeQuery(false);
          },
        };
      }
      if (table === 'posts') return readPosts();
      if (table === 'comments') return readComments();
      if (table === 'academic_profiles') return { select: () => ({ in: async (key, ids) => {
        if (key !== 'user_id') return unsupported();
        return { data:await rows(`SELECT user_id,full_name,avatar_url,anonymous_handle FROM public.academic_profiles
          WHERE user_id IN (${uuidSet(ids)})`),error:null };
      } }) };
      if (table === 'post_course_tags') return { select: () => ({ in: async (key, ids) => {
        if (key !== 'post_id') return unsupported();
        return { data:await rows(`SELECT t.post_id,jsonb_build_object('id',c.id,'code',c.code,'name',c.name) AS course
          FROM public.post_course_tags t JOIN public.courses c ON c.id=t.course_id WHERE t.post_id IN (${uuidSet(ids)})`),error:null };
      } }) };
      if (table === 'student_verifications') return { update: () => ({ eq: (key,id) => ({ is: () => ({ is: async () => {
        if (key !== 'id') return unsupported();
        await serviceSql(`UPDATE public.student_verifications SET invalidated_at=clock_timestamp()
          WHERE id=${literal(id,'uuid')} AND verified_at IS NULL AND invalidated_at IS NULL;`);
        return { error:null };
      } }) }) }) };
      return unsupported();
    },
  };
}

module.exports = { localSql, makeLocalAdapter, literal };
