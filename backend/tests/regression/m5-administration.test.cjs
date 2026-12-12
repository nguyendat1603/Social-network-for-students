const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { createTypeScriptLoader } = require('../../../scripts/test-typescript.cjs');

const root = path.resolve(__dirname, '../../src');
const load = (overrides = {}) =>
  createTypeScriptLoader({
    [path.join(root, 'database/index.ts')]: {
      supabase: {
        from: table => { throw new Error('Unexpected database access: ' + table); },
        rpc: name => { throw new Error('Unexpected rpc call: ' + name); },
      },
    },
    ...overrides,
  });

test('M5 validation enforces reporting scope, durations, reasons, thresholds, audit range, and catalog inputs', () => {
  const v = load()(path.join(root, 'modules/moderation/moderation.validation.ts'));
  const validUuid = '985b2480-ae53-4291-a336-eaa4e31a6603';

  // M5-D01: Only POST/COMMENT/COURSE_REVIEW/DOCUMENT accepted; non-scope rejected with 400; retired rejected with 410.
  for (const invalidType of ['MESSAGE', 'GROUP', 'GROUP_DOCUMENT', 'USER']) {
    assert.throws(() => v.validateSubmitReport({ targetType: invalidType, targetId: validUuid, reasonCode: 'SPAM' }), e => e.statusCode === 400);
  }
  assert.throws(() => v.validateSubmitReport({ targetType: 'POST', targetId: validUuid, reasonCode: 'SCAM_HOUSING' }), e => e.statusCode === 410);

  // M5-D02: Auto-mod settings only accept active reasons, integer 1..50, and actionToTake === AUTO_HIDE.
  assert.throws(() => v.validateUpdateAutoModSetting('SCAM_HOUSING', { thresholdCount: 3, isEnabled: true }), e => e.statusCode === 410);
  assert.throws(() => v.validateUpdateAutoModSetting('UNKNOWN', { thresholdCount: 3, isEnabled: true }), e => e.statusCode === 400);
  assert.throws(() => v.validateUpdateAutoModSetting('SPAM', { thresholdCount: 0, isEnabled: true }), e => e.statusCode === 400);
  assert.throws(() => v.validateUpdateAutoModSetting('SPAM', { thresholdCount: 51, isEnabled: true }), e => e.statusCode === 400);
  assert.throws(() => v.validateUpdateAutoModSetting('SPAM', { thresholdCount: 3, isEnabled: true, actionToTake: 'DELETE_CONTENT' }), e => e.statusCode === 400);
  assert.equal(v.validateUpdateAutoModSetting('LEAKED_EXAM', { thresholdCount: 4, isEnabled: true }).thresholdCount, 4);

  // M5-D04: Anonymous trace requires UUID, academic anonymizable type, and explicit reason >= 10 chars.
  assert.throws(() => v.validateTraceAnonymousAuthor({ targetType: 'DOCUMENT', targetId: validUuid, reason: 'Long enough moderation reason' }));
  assert.throws(() => v.validateTraceAnonymousAuthor({ targetType: 'POST', targetId: validUuid, reason: 'too short' }));
  assert.equal(v.validateTraceAnonymousAuthor({ targetType: 'POST', targetId: validUuid, reason: 'Xác minh phát tán đề thi mật' }).targetType, 'POST');

  // M5-D06: Sanction durations strictly 1, 7, 30 days for TEMPORARY_BAN only.
  assert.throws(() => v.validateSanctionUser({ action: 'TEMPORARY_BAN', reason: 'Vi phạm cộng đồng', durationDays: 14 }), e => e.statusCode === 400 || e.name === 'ZodError');
  assert.throws(() => v.validateSanctionUser({ action: 'TEMPORARY_BAN', reason: 'Vi phạm cộng đồng' }), e => e.statusCode === 400);
  assert.throws(() => v.validateSanctionUser({ action: 'WARN', reason: 'Vi phạm cộng đồng', durationDays: 7 }), e => e.statusCode === 400);
  assert.equal(v.validateSanctionUser({ action: 'TEMPORARY_BAN', reason: 'Vi phạm cộng đồng', durationDays: 7 }).durationDays, 7);

  // M5-D07: Catalog validation enforces code format and credits 0..15.
  assert.equal(v.validateCreateFaculty({ code: 'soict', name: 'Trường CNTT' }).code, 'SOICT');
  assert.throws(() => v.validateCreateCourse({ code: 'IT3080', name: 'Mạng máy tính', facultyId: validUuid, credits: 20 }));

  // M5-D08: Audit date range rejects from > to.
  assert.throws(() => v.validateAuditLogsQuery({ from: '2026-12-12T00:00:00Z', to: '2026-12-10T00:00:00Z' }), e => e.statusCode === 400);
  assert.equal(v.validateAuditLogsQuery({ page: '2', limit: '10' }).page, 2);

  // Non-object/missing request bodies must reject with 400 VALIDATION_ERROR instead of throwing TypeError (500).
  for (const badBody of [undefined, null, [], 'raw-text', 123]) {
    assert.throws(() => v.validateSubmitReport(badBody), e => e.statusCode === 400 && e.code === 'VALIDATION_ERROR');
    assert.throws(() => v.validateResolveReport(badBody), e => e.statusCode === 400 && e.code === 'VALIDATION_ERROR');
    assert.throws(() => v.validateExecuteModerationAction(badBody), e => e.statusCode === 400 && e.code === 'VALIDATION_ERROR');
    assert.throws(() => v.validateUpdateAutoModSetting('SPAM', badBody), e => e.statusCode === 400 && e.code === 'VALIDATION_ERROR');
  }
});

test('moderationRpc maps allowlisted domain errors including INVALID_POST_CONTEXT cleanly to HTTP 4xx', async () => {
  const { moderationRpc } = load({
    [path.join(root, 'database/index.ts')]: {
      supabase: {
        rpc: async () => ({
          data: null,
          error: { code: 'PT400', message: 'INVALID_POST_CONTEXT' },
        }),
      },
    },
  })(path.join(root, 'modules/moderation/moderation.rpc.ts'));

  await assert.rejects(
    moderationRpc('m5_assert_active_catalog', { p_faculty: 'f', p_course: 'c', p_lecturer: null }),
    e => e.statusCode === 400 && e.code === 'INVALID_POST_CONTEXT'
  );
});

test('M5-D09 retires Karma download/group privilege gates and unsafe legacy recalculation', async () => {
  const get = load();
  const { PRIVILEGE_TIERS, KARMA_RULES } = get(path.join(root, 'common/constants/karma-rules.constant.ts'));
  assert.equal(KARMA_RULES.POST_OR_COMMENT_UPVOTED, 2);
  assert.equal(KARMA_RULES.ANSWER_ACCEPTED, 15);
  assert.equal(KARMA_RULES.DOCUMENT_UPVOTED, 5);
  assert.equal(KARMA_RULES.CONTENT_REMOVED_VIOLATION, -20);
  for (const tier of Object.values(PRIVILEGE_TIERS)) {
    assert.equal(tier.dailyDownloadLimit, null);
    assert.equal(tier.canCreateCustomGroup, true);
  }

  const { academicKarmaService } = get(path.join(root, 'modules/moderation/services/academic-karma.service.ts'));
  assert.equal(academicKarmaService.getTierForKarma(-50).dailyDownloadLimit, null);
  assert.equal(academicKarmaService.getTierForKarma(0).dailyDownloadLimit, null);
  assert.equal(academicKarmaService.getTierForKarma(0).canCreateCustomGroup, true);
  await assert.rejects(academicKarmaService.recalculateKarmaForUser('user-id'), e => e.statusCode === 410 && e.code === 'FEATURE_RETIRED');
  await assert.rejects(academicKarmaService.recalculateAllKarma(), e => e.statusCode === 410 && e.code === 'FEATURE_RETIRED');

  const { runKarmaRecalculationJob } = get(path.join(root, 'jobs/karma-recalculation.job.ts'));
  const { runAutoHideReportedJob } = get(path.join(root, 'jobs/auto-hide-reported.job.ts'));
  assert.equal(await runKarmaRecalculationJob(), 0);
  assert.equal(await runAutoHideReportedJob(), 0);
});
