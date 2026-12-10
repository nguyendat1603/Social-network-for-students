const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { createTypeScriptLoader } = require('../../../scripts/test-typescript.cjs');

const root = path.resolve(__dirname, '../../src');

function makeLoader(overrides = {}) {
  return createTypeScriptLoader(
    {
      [path.join(root, 'config/env.config.ts')]: {
        envConfig: { jwtAccessSecret: '11'.repeat(32), identityPepper: '22'.repeat(32) },
      },
      ...overrides,
    },
    { Buffer }
  );
}

test('M4 validation checks slot capacity vs maxMembers, safe URLs, dueDate, and keeps courseId compatibility', () => {
  const load = makeLoader();
  const v = load(path.join(root, 'modules/study-group/study-group.validation.ts'));
  const validCourseUuid = randomUUID();

  assert.equal(v.validateStudyGroupCourseId(validCourseUuid), validCourseUuid);
  assert.equal(v.validateStudyGroupCourseId('42'), 42);
  assert.throws(() => v.validateStudyGroupCourseId('not-valid'), (err) => err.code === 'VALIDATION_ERROR');

  // Slot sum (4) exceeds maxMembers - 1 (3)
  assert.throws(
    () =>
      v.validateCreateStudyGroup({
        courseId: validCourseUuid,
        groupName: 'Nhóm đồ án Web',
        maxMembers: 4,
        slots: [
          { roleName: 'Backend', quantityNeeded: 2 },
          { roleName: 'Frontend', quantityNeeded: 2 },
        ],
      }),
    (err) => err.code === 'VALIDATION_ERROR'
  );

  // Unsafe portfolio URL rejected
  assert.throws(
    () =>
      v.validateApplyToStudyGroup({
        slotId: randomUUID(),
        coverLetter: 'Mình có kinh nghiệm TypeScript và React.',
        portfolioUrl: 'javascript:alert(1)',
      }),
    (err) => err.code === 'VALIDATION_ERROR'
  );

  // Unsafe group document URL rejected
  assert.throws(
    () =>
      v.validateCreateGroupDocument({
        title: 'Báo cáo giữa kỳ',
        fileUrl: 'data:text/html,evil',
        fileName: 'report.pdf',
      }),
    (err) => err.code === 'VALIDATION_ERROR'
  );

  // Invalid Kanban dueDate rejected
  assert.throws(
    () =>
      v.validateCreateKanbanTask({
        title: 'Thiết kế schema',
        dueDate: 'not-a-date',
      }),
    (err) => err.code === 'VALIDATION_ERROR'
  );
});

test('M4.1 createStudyGroup rolls back orphan study_group when recruitment_slots insert fails', async () => {
  const groupId = randomUUID();
  const courseId = randomUUID();
  const leaderId = randomUUID();
  const deletedGroups = [];

  const db = {
    from(table) {
      const q = {
        select: () => q,
        eq: () => q,
        maybeSingle: async () => {
          if (table === 'courses') return { data: { id: courseId }, error: null };
          return { data: null, error: null };
        },
        insert: () => {
          if (table === 'study_groups') {
            return {
              select: () => ({
                single: async () => ({
                  data: { id: groupId, name: 'Nhóm BTL', course_id: courseId, leader_id: leaderId, max_members: 4 },
                  error: null,
                }),
              }),
            };
          }
          if (table === 'recruitment_slots') {
            return Promise.resolve({ error: { message: 'simulated slot insert error' } });
          }
          return Promise.resolve({ error: null });
        },
        delete: () => ({
          eq: async (_k, id) => {
            if (table === 'study_groups') deletedGroups.push(id);
            return { error: null };
          },
        }),
      };
      return q;
    },
  };

  const load = makeLoader({
    [path.join(root, 'database/index.ts')]: { supabase: db },
  });
  const { teammateMatchingService } = load(path.join(root, 'modules/study-group/services/teammate-matching.service.ts'));

  await assert.rejects(
    () =>
      teammateMatchingService.createStudyGroup(leaderId, {
        courseId,
        groupName: 'Nhóm BTL',
        semester: '2025.2',
        maxMembers: 4,
        slots: [{ roleName: 'Backend', requiredSkills: ['Node.js'], quantityNeeded: 1 }],
      }),
    (err) => err.statusCode === 500 && err.code === 'STUDY_GROUP_SLOTS_FAILED'
  );

  assert.deepEqual(deletedGroups, [groupId]);
});

test('M4.2 concurrent last-slot approval race returns 409 SLOT_FULL and reverts application to PENDING', async () => {
  const groupId = randomUUID();
  const leaderId = randomUUID();
  const applicantId = randomUUID();
  const appId = randomUUID();
  const slotId = randomUUID();
  let appStatus = 'PENDING';

  const db = {
    from(table) {
      const state = { filters: {}, updatePayload: null };
      const q = {
        select: () => q,
        eq: (k, v) => { state.filters[k] = v; return q; },
        lt: () => q,
        update: (payload) => { state.updatePayload = payload; return q; },
        maybeSingle: async () => {
          if (table === 'group_applications' && !state.updatePayload) {
            return {
              data: {
                id: appId,
                group_id: groupId,
                applicant_id: applicantId,
                slot_id: slotId,
                status: appStatus,
                cover_note: 'Xin gia nhập',
                slot: { id: slotId, role_name: 'Backend', quantity_needed: 1, quantity_filled: 0 },
              },
              error: null,
            };
          }
          if (table === 'group_applications' && state.updatePayload) {
            if (state.filters.status === appStatus) {
              appStatus = state.updatePayload.status;
              return { data: { id: appId, status: appStatus, cover_note: 'Xin gia nhập' }, error: null };
            }
            return { data: null, error: null };
          }
          if (table === 'study_groups') {
            return { data: { id: groupId, name: 'Nhóm AI', max_members: 4 }, error: null };
          }
          if (table === 'recruitment_slots' && state.updatePayload) {
            // Simulate concurrent winner already incremented quantity_filled to 1
            return { data: null, error: null };
          }
          return { data: null, error: null };
        },
        then: (resolve) => {
          if (table === 'group_members') return resolve({ count: 1, error: null });
          if (table === 'group_applications' && state.updatePayload) {
            appStatus = state.updatePayload.status;
            return resolve({ error: null });
          }
          return resolve({ data: [], error: null });
        },
      };
      return q;
    },
  };

  const load = makeLoader({
    [path.join(root, 'database/index.ts')]: { supabase: db },
    [path.join(root, 'modules/study-group/services/group-workspace.service.ts')]: {
      groupWorkspaceService: {
        assertGroupLead: async () => ({ group_id: groupId, user_id: leaderId, member_role: 'LEAD' }),
      },
    },
  });
  const { teammateMatchingService } = load(path.join(root, 'modules/study-group/services/teammate-matching.service.ts'));

  await assert.rejects(
    () => teammateMatchingService.reviewApplication(groupId, appId, leaderId, { status: 'APPROVED' }),
    (err) => err.statusCode === 409 && err.code === 'SLOT_FULL'
  );
  assert.equal(appStatus, 'PENDING', 'application must be reverted to PENDING after slot race');
});

test('M4.3/M4.4 member lifecycle blocks LEAD leave without transfer, revokes chat & unassigns tasks on removal, and transfers LEAD', async () => {
  const groupId = randomUUID();
  const leaderId = randomUUID();
  const memberId = randomUUID();
  const members = [
    { group_id: groupId, user_id: leaderId, member_role: 'LEAD', assigned_position: 'Leader', joined_at: '2026-01-01T00:00:00Z' },
    { group_id: groupId, user_id: memberId, member_role: 'MEMBER', assigned_position: 'Backend', joined_at: '2026-01-02T00:00:00Z' },
  ];
  const chatRemoved = [];
  const tasksUnassigned = [];
  let groupLeaderId = leaderId;

  const db = {
    from(table) {
      const state = { filters: {}, updatePayload: null, head: false };
      const q = {
        select: (_f, opts) => { state.head = Boolean(opts?.head); return q; },
        eq: (k, v) => { state.filters[k] = v; return q; },
        neq: () => q,
        update: (payload) => { state.updatePayload = payload; return q; },
        delete: () => ({
          eq: (_k1, gId) => ({
            eq: async (_k2, uId) => {
              const idx = members.findIndex((m) => m.group_id === gId && m.user_id === uId);
              if (idx >= 0) members.splice(idx, 1);
              return { error: null };
            },
          }),
        }),
        maybeSingle: async () => {
          if (table === 'group_members') {
            const hit = members.find((m) => m.group_id === state.filters.group_id && m.user_id === state.filters.user_id);
            return { data: hit || null, error: null };
          }
          if (table === 'study_groups') {
            return { data: { id: groupId, name: 'Nhóm BTL', leader_id: groupLeaderId }, error: null };
          }
          return { data: null, error: null };
        },
        then: (resolve) => {
          if (table === 'group_members' && state.head) {
            return resolve({ count: members.length, error: null });
          }
          if (table === 'kanban_tasks' && state.updatePayload) {
            tasksUnassigned.push({ groupId: state.filters.group_id, assigneeId: state.filters.assignee_id });
            return resolve({ error: null });
          }
          if (table === 'group_members' && state.updatePayload) {
            const target = members.find((m) => m.group_id === state.filters.group_id && m.user_id === state.filters.user_id);
            if (target) Object.assign(target, state.updatePayload);
            return resolve({ error: null });
          }
          if (table === 'study_groups' && state.updatePayload) {
            groupLeaderId = state.updatePayload.leader_id;
            return resolve({ error: null });
          }
          return resolve({ error: null });
        },
      };
      return q;
    },
  };

  const load = makeLoader({
    [path.join(root, 'database/index.ts')]: { supabase: db },
    [path.join(root, 'modules/communication/services/group-chat.service.ts')]: {
      groupChatService: {
        removeMemberFromProjectGroupChat: async (payload) => { chatRemoved.push(payload); },
        postSystemMessageToProjectGroupChat: async () => {},
      },
    },
    [path.join(root, 'modules/communication/services/realtime-notification.service.ts')]: {
      realtimeNotificationService: { dispatchNotification: async () => null },
    },
  });
  const { groupWorkspaceService } = load(path.join(root, 'modules/study-group/services/group-workspace.service.ts'));

  // LEAD cannot leave before transferring leadership
  await assert.rejects(
    () => groupWorkspaceService.leaveGroup(groupId, leaderId),
    (err) => err.statusCode === 400 && err.code === 'LEAD_TRANSFER_REQUIRED'
  );

  // Transfer LEAD swaps roles cleanly
  const transferred = await groupWorkspaceService.transferLead(groupId, leaderId, memberId);
  assert.equal(transferred.newLeaderId, memberId);
  assert.equal(groupLeaderId, memberId);
  assert.equal(members.find((m) => m.user_id === memberId).member_role, 'LEAD');
  assert.equal(members.find((m) => m.user_id === leaderId).member_role, 'MEMBER');

  // New LEAD removes former LEAD -> revokes chat and unassigns open tasks
  await groupWorkspaceService.removeMember(groupId, memberId, leaderId);
  assert.equal(members.length, 1);
  assert.equal(chatRemoved.length, 1);
  assert.equal(chatRemoved[0].userId, leaderId);
  assert.equal(tasksUnassigned.length, 1);
  assert.equal(tasksUnassigned[0].assigneeId, leaderId);
});

test('M4.5 Kanban DONE updates completed_at and NEVER awards Karma', async () => {
  const groupId = randomUUID();
  const userId = randomUUID();
  const taskId = randomUUID();
  let taskRow = {
    id: taskId,
    group_id: groupId,
    title: 'Viết unit test',
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    assignee_id: userId,
    completed_at: null,
  };
  let karmaCalled = false;

  const db = {
    from() {
      const state = { updatePayload: null };
      const q = {
        select: () => q,
        eq: () => q,
        update: (payload) => { state.updatePayload = payload; return q; },
        maybeSingle: async () => ({ data: taskRow, error: null }),
        single: async () => {
          taskRow = { ...taskRow, ...state.updatePayload };
          return { data: taskRow, error: null };
        },
      };
      return q;
    },
  };

  const load = makeLoader({
    [path.join(root, 'database/index.ts')]: { supabase: db },
    [path.join(root, 'modules/study-group/services/group-workspace.service.ts')]: {
      groupWorkspaceService: { assertGroupMember: async () => ({ group_id: groupId, user_id: userId, member_role: 'MEMBER' }) },
    },
    [path.join(root, 'modules/moderation/services/academic-karma.service.ts')]: {
      academicKarmaService: {
        recordKarmaTransaction: async () => { karmaCalled = true; },
      },
    },
  });
  const { kanbanTaskService } = load(path.join(root, 'modules/study-group/services/kanban-task.service.ts'));

  const doneTask = await kanbanTaskService.updateTask(groupId, taskId, userId, { status: 'DONE' });
  assert.equal(doneTask.status, 'DONE');
  assert.ok(doneTask.completed_at, 'completed_at must be set when moving to DONE');
  assert.equal(karmaCalled, false, 'Kanban DONE must never grant Karma per SHARED_CONTRACTS §8');

  const reopened = await kanbanTaskService.updateTask(groupId, taskId, userId, { status: 'REVIEW' });
  assert.equal(reopened.completed_at, null, 'completed_at must clear when moving out of DONE');
});

test('M4.7 communication blocks user-forged SYSTEM messages, enforces DESC->ASC cursor pagination, and blocks ex-group members', async () => {
  const convId = randomUUID();
  const groupId = randomUUID();
  const userId = randomUUID();
  const exMemberId = randomUUID();

  const loadValidation = makeLoader();
  const commVal = loadValidation(path.join(root, 'modules/communication/communication.validation.ts'));
  assert.throws(
    () => commVal.validateSendMessage({ messageType: 'SYSTEM', content: 'Fake system notice' }),
    (err) => err.code === 'VALIDATION_ERROR'
  );
  assert.throws(
    () => commVal.validateSendMessage({ fileUrl: 'javascript:alert(1)' }),
    (err) => err.code === 'VALIDATION_ERROR'
  );
  assert.equal(commVal.sanitizeInternalReferenceUrl('/study-groups/123/workspace'), '/study-groups/123/workspace');
  assert.equal(commVal.sanitizeInternalReferenceUrl('https://evil.invalid/phish'), null);
  assert.equal(commVal.sanitizeInternalReferenceUrl('//evil.invalid/phish'), null);

  // DESC + limit+1 reversed to ASC
  const rawDesc = [
    { id: 'm3', conversation_id: convId, sender_id: userId, content: 'Mới nhất', message_type: 'TEXT', created_at: '2026-01-01T00:03:00Z' },
    { id: 'm2', conversation_id: convId, sender_id: userId, content: 'Giữa', message_type: 'TEXT', created_at: '2026-01-01T00:02:00Z' },
    { id: 'm1', conversation_id: convId, sender_id: userId, content: 'Cũ hơn', message_type: 'TEXT', created_at: '2026-01-01T00:01:00Z' },
  ];

  const db = {
    from(table) {
      const state = { filters: {}, ascending: true };
      const q = {
        select: () => q,
        update: () => q,
        eq: (k, v) => { state.filters[k] = v; return q; },
        lt: () => q,
        order: (_c, opts) => { state.ascending = Boolean(opts?.ascending); return q; },
        limit: () => q,
        maybeSingle: async () => {
          if (table === 'conversation_participants') {
            return { data: { conversation_id: convId, user_id: state.filters.user_id }, error: null };
          }
          if (table === 'conversations') {
            return { data: { id: convId, type: 'PROJECT_GROUP', study_group_id: groupId }, error: null };
          }
          if (table === 'group_members') {
            if (state.filters.user_id === userId) return { data: { user_id: userId }, error: null };
            return { data: null, error: null };
          }
          return { data: null, error: null };
        },
        then: (resolve) => {
          if (table === 'messages') {
            assert.equal(state.ascending, false, 'messages must query DESC before reversing to ASC');
            return resolve({ data: rawDesc, error: null });
          }
          return resolve({ data: null, error: null });
        },
      };
      return q;
    },
  };

  const load = makeLoader({
    [path.join(root, 'database/index.ts')]: { supabase: db },
  });
  const { communicationRepository } = load(path.join(root, 'modules/communication/communication.repository.ts'));

  // Ex-member still in stale participant row is blocked by group_members check
  await assert.rejects(
    () => communicationRepository.listMessages(convId, exMemberId, undefined, 2),
    (err) => err.statusCode === 403 && err.code === 'FORBIDDEN_CONVERSATION'
  );

  // Active member gets newest 2 messages in ASC order with hasMore=true and nextCursor=m2.created_at
  const page = await communicationRepository.listMessages(convId, userId, undefined, 2);
  assert.deepEqual(page.items.map((m) => m.id), ['m2', 'm3']);
  assert.equal(page.meta.hasMore, true);
  assert.equal(page.meta.nextCursor, '2026-01-01T00:02:00Z');
});

test('Shared notifications fail-closed redact legacy anonymous ANSWER_ACCEPTED rows and enforce markAsRead ownership', async () => {
  const userId = randomUUID();
  const anonPostId = randomUUID();
  const namedPostId = randomUUID();
  const unknownPostId = randomUUID();
  const actorId = randomUUID();

  const rows = [
    {
      id: 'n-anon',
      recipient_id: userId,
      actor_id: actorId,
      type: 'ANSWER_ACCEPTED',
      title: 'Câu trả lời được chấp nhận',
      body: 'Bạn được chấp nhận',
      reference_url: `/feed/posts/${anonPostId}`,
      is_read: false,
      created_at: '2026-01-01T00:03:00Z',
      actor: { id: actorId, academic_profile: { full_name: 'Secret Owner', avatar_url: null } },
    },
    {
      id: 'n-named',
      recipient_id: userId,
      actor_id: actorId,
      type: 'ANSWER_ACCEPTED',
      title: 'Câu trả lời được chấp nhận',
      body: 'Bài công khai',
      reference_url: `/feed/posts/${namedPostId}`,
      is_read: false,
      created_at: '2026-01-01T00:02:00Z',
      actor: { id: actorId, academic_profile: { full_name: 'Public Owner', avatar_url: null } },
    },
    {
      id: 'n-unknown',
      recipient_id: userId,
      actor_id: actorId,
      type: 'ANSWER_ACCEPTED',
      title: 'Bài đã bị xóa',
      body: 'Không rõ bài',
      reference_url: `/feed/posts/${unknownPostId}`,
      is_read: false,
      created_at: '2026-01-01T00:01:00Z',
      actor: { id: actorId, academic_profile: { full_name: 'Unknown Owner', avatar_url: null } },
    },
  ];

  const db = {
    from(table) {
      const state = { filters: {}, head: false, updatePayload: null };
      const q = {
        select: (_f, opts) => { state.head = Boolean(opts?.head); return q; },
        eq: (k, v) => { state.filters[k] = v; return q; },
        in: async () => {
          if (table === 'posts') {
            return {
              data: [
                { id: anonPostId, is_anonymous: true },
                { id: namedPostId, is_anonymous: false },
              ],
              error: null,
            };
          }
          return { data: [], error: null };
        },
        order: () => q,
        range: async () => ({ data: rows, count: rows.length, error: null }),
        update: (payload) => { state.updatePayload = payload; return q; },
        maybeSingle: async () => {
          if (table === 'notifications' && state.updatePayload) {
            const owned = rows.find((r) => r.id === state.filters.id && r.recipient_id === state.filters.recipient_id);
            return { data: owned ? { id: owned.id } : null, error: null };
          }
          return { data: null, error: null };
        },
        then: (resolve) => {
          if (table === 'notifications' && state.head) {
            return resolve({ count: 3, error: null });
          }
          return resolve({ error: null });
        },
      };
      return q;
    },
  };

  const load = makeLoader({
    [path.join(root, 'database/index.ts')]: { supabase: db },
  });
  const { realtimeNotificationService } = load(
    path.join(root, 'modules/communication/services/realtime-notification.service.ts')
  );

  const list = await realtimeNotificationService.listNotifications(userId, 20, 1);
  const byId = Object.fromEntries(list.items.map((item) => [item.id, item]));

  assert.equal(byId['n-anon'].actor_id, null);
  assert.equal(byId['n-anon'].actor, null);
  assert.equal(byId['n-unknown'].actor_id, null, 'missing post must fail closed');
  assert.equal(byId['n-unknown'].actor, null);
  assert.equal(byId['n-named'].actor_id, actorId);
  assert.equal(byId['n-named'].actor.full_name, 'Public Owner');

  // Unowned notification returns updated: false
  const notOwned = await realtimeNotificationService.markAsRead(randomUUID(), 'n-anon');
  assert.equal(notOwned.updated, false);
  const owned = await realtimeNotificationService.markAsRead(userId, 'n-anon');
  assert.equal(owned.updated, true);

  // Privacy helper strips MSSV and anonymous_handle
  const { toPublicGroupUser } = load(path.join(root, 'modules/study-group/study-group.privacy.ts'));
  const sanitized = toPublicGroupUser({
    id: userId,
    is_verified_student: true,
    academic_profile: {
      full_name: 'Sinh viên Bách khoa',
      student_code: '20260001',
      anonymous_handle: 'secret_alias',
      avatar_url: null,
    },
  });
  assert.equal('student_code' in sanitized, false);
  assert.equal('anonymous_handle' in sanitized, false);
  assert.equal(sanitized.full_name, 'Sinh viên Bách khoa');
});
