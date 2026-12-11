const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const { createTypeScriptLoader } = require('../../../scripts/test-typescript.cjs');
const root = path.resolve(__dirname, '../../src');
const modulePath = name => path.join(root, name);
const target = '985b2480-ae53-4291-a336-eaa4e31a6603';

test('staff review queue selects review_content without exposing anonymous identity or private profile fields', async () => {
  const columns = [];
  const db = {
    from(name) {
      const query = {
        select(fields) { columns.push([name,fields]); return query; },
        eq: () => query, order: () => query,
        async range() {
          assert.equal(name, 'content_reports');
          return { count: 1, data:[{ target_type:'COURSE_REVIEW', target_id:target, reporter_id:'reporter',
            reporter:{ id:'reporter', is_verified_student:true, academic_profile:{ full_name:'Reporter' } } }] };
        },
        async maybeSingle() {
          assert.equal(name,'course_reviews');
          return { data:{ semester:'2026.1', review_content:'Anonymous sample', is_anonymous:true,
            status:'HIDDEN_PENDING_REVIEW', author_id:'must-not-leak' } };
        },
      };
      return query;
    },
  };
  const loader = createTypeScriptLoader({ [modulePath('database/index.ts')]: { supabase:db } });
  const { reportEngineService } = loader(modulePath('modules/moderation/services/report-engine.service.ts'));
  const result = await reportEngineService.getModerationQueue({});
  assert.equal(result.items[0].target_content.content,'Anonymous sample');
  assert.equal(result.items[0].target_content.is_anonymous,true);
  assert.equal(result.items[0].reports[0].reporter.full_name,'Reporter');
  assert.doesNotMatch(JSON.stringify(result),/must-not-leak|academic_profile/);
  assert.match(columns[1][1],/review_content/);
  assert.doesNotMatch(columns[1][1],/content_body|author|student_code|email/);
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
