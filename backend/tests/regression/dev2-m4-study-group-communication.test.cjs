const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { createTypeScriptLoader } = require('../../../scripts/test-typescript.cjs');
const root = path.resolve(__dirname, '../../src');

// Former mock cases for rollback, last-slot contention, membership/chat ACL,
// task consistency, message cursor ACL and notification privacy are SQL/RPC
// integration concerns; no JS mock is treated as proof of transaction or ACL.
function harness(rpc = async () => ({ data: { items: [], meta: { limit: 50, hasMore: false, nextCursor: null } }, error: null })) {
  const calls = [];
  const load = createTypeScriptLoader({
    [path.join(root, 'config/env.config.ts')]: { envConfig: { jwtAccessSecret: '11'.repeat(32), identityPepper: '22'.repeat(32) } },
    [path.join(root, 'database/index.ts')]: { supabase: {
      rpc: async (name, args) => { calls.push({ name, args: structuredClone(args) }); return rpc(name, args); },
      from: () => ({ insert: () => ({ select: () => ({ single: async () => ({ data: null, error: { code: 'XX000' } }) }) }) }),
    } },
  }, { Buffer });
  return { load, calls };
}

test('M4 validation rejects unsafe URLs, invalid dates/capacity, and forged SYSTEM message types', () => {
  const { load } = harness();
  const v = load(path.join(root, 'modules/study-group/study-group.validation.ts'));
  assert.throws(() => v.validateCreateStudyGroup({ courseId: randomUUID(), groupName: 'Group', maxMembers: 4, slots: [{ roleName: 'A', quantityNeeded: 2 }, { roleName: 'B', quantityNeeded: 2 }] }), e => e.code === 'VALIDATION_ERROR');
  assert.throws(() => v.validateCreateGroupDocument({ title: 'Doc', fileUrl: 'data:text/html,x', fileName: 'x' }), e => e.code === 'VALIDATION_ERROR');
  assert.throws(() => v.validateCreateKanbanTask({ title: 'Task', dueDate: 'not-date' }), e => e.code === 'VALIDATION_ERROR');
  const cv = load(path.join(root, 'modules/communication/communication.validation.ts'));
  assert.throws(() => cv.validateSendMessage({ messageType: 'SYSTEM', content: 'fake' }), e => e.code === 'VALIDATION_ERROR');
  assert.equal(cv.sanitizeInternalReferenceUrl('https://outside.invalid/x'), null);
});

test('M4 group commands and communication RPCs use authenticated actor arguments', async () => {
  const { load, calls } = harness();
  const actor = randomUUID(), group = randomUUID(), conversation = randomUUID();
  const matching = load(path.join(root, 'modules/study-group/services/teammate-matching.service.ts')).teammateMatchingService;
  await matching.updateStudyGroup(group, actor, { groupName: 'Updated' });
  assert.equal(calls[0].name, 'campus_group_command');
  assert.equal(calls[0].args.p_actor, actor);
  assert.equal(calls[0].args.p_group, group);
  assert.equal(calls[0].args.p_action, 'update');

  const comm = load(path.join(root, 'modules/communication/communication.repository.ts')).communicationRepository;
  await comm.listMessages(conversation, actor, undefined, 25);
  assert.deepEqual(calls[1], { name: 'campus_messages', args: { p_actor: actor, p_conversation: conversation, p_before: null, p_before_id: null, p_limit: 25 } });
  assert.throws(() => comm.listMessages(conversation, actor, 'bad-cursor', 25), e => e.code === 'VALIDATION_ERROR');
});

test('M4 notification provider does not claim delivery on persistence failure; unknown RPC errors are sanitized', async () => {
  const { load } = harness();
  const provider = load(path.join(root, 'modules/communication/services/realtime-notification.service.ts')).realtimeNotificationService;
  const result = await provider.dispatchNotification({ recipientId: randomUUID(), title: 'Title', body: 'Body', type: 'POST_REPLY', referenceUrl: 'https://outside.invalid' });
  assert.equal(result, null);

  const { load: brokenLoad } = harness(async () => ({ data: null, error: { code: 'XX000', message: 'private database detail' } }));
  const repo = brokenLoad(path.join(root, 'modules/communication/communication.repository.ts')).communicationRepository;
  await assert.rejects(repo.listMyConversations(randomUUID()), e => e.statusCode === 500 && e.code === 'DB_ERROR' && !e.message.includes('private'));
});
