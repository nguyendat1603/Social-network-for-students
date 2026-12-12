const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const { createTypeScriptLoader } = require('../../../scripts/test-typescript.cjs');
const root = path.resolve(__dirname, '../../src');
const modulePath = name => path.join(root, name);
const target = '985b2480-ae53-4291-a336-eaa4e31a6603';
const staffActor = '11111111-1111-4111-8111-111111111111';

test('staff review queue calls grouped RPC without exposing anonymous identity or private profile fields', async () => {
  const rpcCalls = [];
  const db = {
    async rpc(name, params) {
      rpcCalls.push([name, params]);
      assert.equal(name, 'm5_moderation_queue');
      return {
        data: {
          items: [{
            target_type: 'COURSE_REVIEW',
            target_id: target,
            report_count: 2,
            unique_reporters_count: 2,
            latest_reason: 'SPAM',
            latest_reported_at: '2026-12-11T10:00:00Z',
            reports: [{
              id: '22222222-2222-4222-8222-222222222222',
              reporter_id: '33333333-3333-4333-8333-333333333333',
              target_type: 'COURSE_REVIEW',
              target_id: target,
              reason_code: 'SPAM',
              status: 'PENDING',
              created_at: '2026-12-11T10:00:00Z',
              reporter: { id: '33333333-3333-4333-8333-333333333333', is_verified_student: true, full_name: 'Reporter' },
            }],
            target_content: {
              title: 'Đánh giá học phần (2026.1)',
              content: 'Anonymous sample',
              is_anonymous: true,
              can_trace_anonymous: true,
              status: 'HIDDEN_PENDING_REVIEW',
              author_name: null,
              author_id: null,
            },
          }],
          meta: { page: 1, limit: 20, total: 1 },
        },
        error: null,
      };
    },
  };
  const loader = createTypeScriptLoader({ [modulePath('database/index.ts')]: { supabase: db } });
  const { reportEngineService } = loader(modulePath('modules/moderation/services/report-engine.service.ts'));
  const result = await reportEngineService.getModerationQueue(staffActor, {});
  assert.equal(result.total, 1);
  assert.equal(result.items[0].target_content.content, 'Anonymous sample');
  assert.equal(result.items[0].target_content.is_anonymous, true);
  assert.equal(result.items[0].target_content.author_id, null);
  assert.equal(result.items[0].reports[0].reporter.full_name, 'Reporter');
  assert.doesNotMatch(JSON.stringify(result), /real_author|student_code|email|anonymous_handle/);
  assert.equal(rpcCalls.length, 1);
  assert.equal(rpcCalls[0][1].p_actor, staffActor);
});

test('a failed shared notification does not replay, fail or masquerade as delivery of a committed accepted answer', async () => {
  const calls = [];
  const loader = createTypeScriptLoader({
    [modulePath('database/index.ts')]: { supabase: { async rpc(name) {
      calls.push(name);
      return { data: { postId:target, acceptedCommentId:target, karmaAwarded:15, recipient:'fixture-user', anonymousActor:true } };
    } } },
    [modulePath('modules/communication/services/realtime-notification.service.ts')]: { realtimeNotificationService: {
      async dispatchNotification(event) {
        calls.push('dispatch'); assert.equal(event.actorId,null); throw new Error('Fixture offline');
      },
    } },
  });
  const { nestedCommentService } = loader(modulePath('modules/feed/services/nested-comment.service.ts'));
  const result = await nestedCommentService.markAcceptedAnswer(target,target,'fixture-owner');
  assert.deepEqual({ ...result }, { postId:target, acceptedCommentId:target, karmaAwarded:15 });
  assert.deepEqual(calls,['m2_accept_answer','dispatch']);
});
