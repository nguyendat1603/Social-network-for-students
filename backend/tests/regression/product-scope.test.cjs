const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { readFileSync, existsSync } = require('node:fs');
const { createTypeScriptLoader } = require('../../../scripts/test-typescript.cjs');
const root = path.resolve(__dirname, '../../..');
const calls = [];
const db = { from: table => { calls.push(table); throw new Error('Unexpected database access: ' + table); } };
const load = createTypeScriptLoader({
  [path.join(root, 'backend/src/database/index.ts')]: { supabase: db },
  [path.join(root, 'backend/src/config/env.config.ts')]: {
    envConfig: { corsOrigin: 'http://localhost:5173', jwtAccessSecret: 'isolated-test-not-a-real-key' },
  },
});
const get = relative => load(path.join(root, 'backend/src', relative));

test('All retired HTTP operations return 410 without auth or database access', async () => {
  const app = get('app.ts').default;
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}/api/v1`;
    for (const [method, route] of [
      ['GET', '/marketplace/items'], ['POST', '/marketplace/items'],
      ['PATCH', '/marketplace/items/old/status'], ['GET', '/marketplace/housing'],
      ['POST', '/marketplace/housing'], ['PATCH', '/marketplace/housing/old/status'],
      ['DELETE', '/marketplace/anything'],
    ]) {
      const response = await fetch(base + route, { method });
      assert.equal(response.status, 410, `${method} ${route}`);
      const body = await response.json();
      assert.equal(body.success, false);
      assert.equal(body.error.code, 'FEATURE_RETIRED');
    }
    for (const route of ['/study-groups', '/communication/conversations', '/moderation/admin/queue']) {
      const response = await fetch(base + route, { headers: { 'X-Demo-Mode': 'active' } });
      assert.equal(response.status, 401, 'Demo flags must not authorize ' + route);
    }
    assert.equal(calls.length, 0);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});

test('New retired reports/actions are rejected, academic report DTO stays compatible', () => {
  const v = get('modules/moderation/moderation.validation.ts');
  for (const targetType of ['MARKETPLACE_ITEM', 'HOUSING_LISTING']) {
    assert.throws(() => v.validateSubmitReport({ targetType, targetId: 'old', reasonCode: 'SPAM' }), e => e.statusCode === 410);
    assert.throws(() => v.validateExecuteModerationAction({ targetType, targetId: 'old', actionTaken: 'DELETE_CONTENT', reason: 'testing' }), e => e.statusCode === 410);
  }
  assert.throws(() => v.validateSubmitReport({ targetType: 'POST', targetId: 'old', reasonCode: 'SCAM_HOUSING' }), e => e.statusCode === 410);
  for (const targetType of ['POST', 'COMMENT', 'DOCUMENT', 'COURSE_REVIEW']) {
    assert.equal(v.validateSubmitReport({ targetType, targetId: 'academic', reasonCode: 'SPAM' }).targetType, targetType);
  }
  assert.equal(calls.length, 0);
});

test('Legacy auto-moderation and removal never touch retired tables or points', async () => {
  const auto = get('modules/moderation/services/auto-moderation.service.ts').autoModerationService;
  const engine = get('modules/moderation/services/report-engine.service.ts').reportEngineService;
  for (const type of ['MARKETPLACE_ITEM', 'HOUSING_LISTING']) {
    assert.equal((await auto.checkAndTriggerAutoModeration(type, 'old', 'SPAM')).autoHidden, false);
    await assert.rejects(engine.resolveReportsForTarget('mod', type, 'old', { status: 'RESOLVED_REMOVED' }), e => e.statusCode === 410);
    await assert.rejects(engine.executeDirectAction('mod', { targetType: type, targetId: 'old', actionTaken: 'DELETE_CONTENT' }), e => e.statusCode === 410);
  }
  assert.equal(calls.length, 0);
});

test('Archiving legacy reports runs atomically via dedicated RPC without touching listing/chat/ledger', async () => {
  const rpcs = [];
  const fake = {
    async rpc(name, params) {
      rpcs.push([name, params]);
      assert.equal(name, 'm5_archive_legacy_reports');
      assert.equal(params.p_type, 'MARKETPLACE_ITEM');
      assert.equal(params.p_target, 'old');
      return { data: { resolvedCount: 1, actionTaken: 'ARCHIVED_LEGACY' }, error: null };
    },
    from: table => { throw new Error('Unexpected raw table write: ' + table); },
  };
  const isolated = createTypeScriptLoader({
    [path.join(root, 'backend/src/database/index.ts')]: { supabase: fake },
  });
  const engine = isolated(path.join(root, 'backend/src/modules/moderation/services/report-engine.service.ts')).reportEngineService;
  assert.equal((await engine.resolveReportsForTarget('mod', 'MARKETPLACE_ITEM', 'old', { status: 'RESOLVED_DISMISSED' })).actionTaken, 'ARCHIVED_LEGACY');
  assert.equal(rpcs.length, 1);
});

test('Retired implementation is removed, schema/history and academic DM entry remain', () => {
  for (const file of [
    'frontend/src/services/marketplace.service.ts', 'frontend/src/types/marketplace.types.ts',
    'backend/src/modules/marketplace/marketplace.routes.ts',
  ]) assert.equal(existsSync(path.join(root, file)), false, file);
  assert.ok(existsSync(path.join(root, 'database/schema/06_campus_marketplace_housing.sql')));
  const rules = get('common/constants/karma-rules.constant.ts').KARMA_RULES;
  assert.equal(rules.MARKETPLACE_FREE_GIVEAWAY, undefined);
  assert.match(readFileSync(path.join(root, 'frontend/src/features/moderation/components/KarmaPointsSummary.tsx'), 'utf8'), /MARKETPLACE_FREE_GIVEAWAY/);
  assert.match(readFileSync(path.join(root, 'frontend/src/features/study-group/components/MemberRoleList.tsx'), 'utf8'), /StartDirectMessageButton/);
});
