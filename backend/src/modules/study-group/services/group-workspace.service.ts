import { supabase } from '../../../database';
import { AppError } from '../../../common/errors/app.error';
import { groupChatService } from '../../communication/services/group-chat.service';
import { toPublicGroupUser } from '../study-group.privacy';

export class GroupWorkspaceService {
  async assertGroupMember(groupId: string, userId: string) {
    const { data: member } = await supabase
      .from('group_members')
      .select('group_id, user_id, member_role, assigned_position, joined_at')
      .eq('group_id', groupId)
      .eq('user_id', userId)
      .maybeSingle();

    if (!member) {
      throw new AppError(
        'Chỉ thành viên chính thức của nhóm đồ án mới được truy cập không gian làm việc này',
        403,
        'FORBIDDEN_WORKSPACE'
      );
    }

    return {
      ...member,
      assigned_role: member.assigned_position || 'Member',
    };
  }

  async assertGroupLead(groupId: string, userId: string) {
    const member = await this.assertGroupMember(groupId, userId);
    if (member.member_role !== 'LEAD') {
      throw new AppError(
        'Chỉ Nhóm trưởng (LEAD) mới có quyền thực hiện thao tác này',
        403,
        'FORBIDDEN_NOT_LEAD'
      );
    }
    return member;
  }

  async getWorkspaceData(groupId: string, userId: string) {
    const myMembership = await this.assertGroupMember(groupId, userId);

    const [groupRes, membersRes, slotsRes, tasksRes, docsRes, convRes] = await Promise.all([
      supabase
        .from('study_groups')
        .select(
          `
          *,
          course:courses(id, code, name),
          leader:users!study_groups_leader_id_fkey(
            id,
            karma_points,
            is_verified_student,
            academic_profile:academic_profiles(full_name, avatar_url)
          )
        `
        )
        .eq('id', groupId)
        .single(),
      supabase
        .from('group_members')
        .select(
          `
          *,
          user:users(
            id,
            karma_points,
            is_verified_student,
            academic_profile:academic_profiles(full_name, avatar_url, cohort, major, bio),
            skills:user_skills(id, skill_name, proficiency_level)
          )
        `
        )
        .eq('group_id', groupId)
        .order('joined_at', { ascending: true }),
      supabase
        .from('recruitment_slots')
        .select('*')
        .eq('group_id', groupId)
        .order('role_name', { ascending: true }),
      supabase
        .from('kanban_tasks')
        .select(
          `
          *,
          assignee:users!kanban_tasks_assignee_id_fkey(
            id,
            academic_profile:academic_profiles(full_name, avatar_url)
          )
        `
        )
        .eq('group_id', groupId)
        .order('position_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('group_documents')
        .select(
          `
          *,
          uploader:users!group_documents_uploader_id_fkey(
            id,
            academic_profile:academic_profiles(full_name, avatar_url)
          )
        `
        )
        .eq('group_id', groupId)
        .order('created_at', { ascending: false }),
      supabase
        .from('conversations')
        .select('id, title')
        .eq('type', 'PROJECT_GROUP')
        .eq('study_group_id', groupId)
        .maybeSingle(),
    ]);

    if (groupRes.error || !groupRes.data) {
      throw new AppError('Không tìm thấy nhóm đồ án', 404, 'STUDY_GROUP_NOT_FOUND');
    }

    let applications: unknown[] = [];
    if (myMembership.member_role === 'LEAD') {
      const { data: apps } = await supabase
        .from('group_applications')
        .select(
          `
          *,
          slot:recruitment_slots(id, role_name, required_skills, quantity_needed, quantity_filled),
          applicant:users!group_applications_applicant_id_fkey(
            id,
            karma_points,
            is_verified_student,
            academic_profile:academic_profiles(full_name, avatar_url, cohort, major, career_goal),
            skills:user_skills(id, skill_name, proficiency_level)
          )
        `
        )
        .eq('group_id', groupId)
        .order('created_at', { ascending: false });

      applications = (apps || []).map((app) => ({
        ...app,
        cover_letter: app.cover_note ?? app.cover_letter ?? '',
        applicant: toPublicGroupUser(app.applicant),
      }));
    }

    const rawGroup = groupRes.data;
    const normalizedGroup = {
      ...rawGroup,
      group_name: rawGroup.name ?? rawGroup.group_name,
      project_topic: rawGroup.description ?? rawGroup.project_topic ?? null,
      leader: toPublicGroupUser(rawGroup.leader),
    };

    const normalizedMembers = (membersRes.data || []).map((m) => ({
      ...m,
      assigned_role: m.assigned_position ?? m.assigned_role ?? 'Member',
      user: toPublicGroupUser(m.user),
    }));

    const normalizedTasks = (tasksRes.data || []).map((t) => ({
      ...t,
      assignee: toPublicGroupUser(t.assignee),
    }));

    const normalizedDocs = (docsRes.data || []).map((d) => ({
      ...d,
      uploaded_by: d.uploader_id ?? d.uploaded_by,
      file_size_bytes: d.file_size ?? d.file_size_bytes ?? null,
      uploader: toPublicGroupUser(d.uploader),
    }));

    return {
      group: normalizedGroup,
      myMembership,
      members: normalizedMembers,
      slots: slotsRes.data || [],
      tasks: normalizedTasks,
      documents: normalizedDocs,
      applications,
      conversationId: convRes.data?.id || null,
    };
  }

  /**
   * M4.4: Controlled member leave.
   * Blocks leaving if caller is LEAD without transferring leadership first,
   * revokes group chat participant access, and unassigns incomplete tasks.
   */
  async leaveGroup(groupId: string, userId: string) {
    const myMembership = await this.assertGroupMember(groupId, userId);

    if (myMembership.member_role === 'LEAD') {
      const { count: totalMembers } = await supabase
        .from('group_members')
        .select('user_id', { count: 'exact', head: true })
        .eq('group_id', groupId);

      if ((totalMembers ?? 1) > 1) {
        throw new AppError(
          'Nhóm trưởng phải chuyển quyền LEAD cho thành viên khác trước khi rời nhóm.',
          400,
          'LEAD_TRANSFER_REQUIRED'
        );
      }

      throw new AppError(
        'Nhóm không thể để trống Nhóm trưởng. Hãy chuyển quyền LEAD cho thành viên mới hoặc đóng tuyển.',
        400,
        'CANNOT_LEAVE_SOLE_LEAD'
      );
    }

    const { data: profile } = await supabase
      .from('academic_profiles')
      .select('full_name')
      .eq('user_id', userId)
      .maybeSingle();

    const { error: deleteErr } = await supabase
      .from('group_members')
      .delete()
      .eq('group_id', groupId)
      .eq('user_id', userId);

    if (deleteErr) {
      throw new AppError('Không thể rời nhóm đồ án.', 500, 'LEAVE_GROUP_FAILED');
    }

    // Unassign incomplete Kanban tasks so tasks aren't orphaned on an ex-member
    await supabase
      .from('kanban_tasks')
      .update({ assignee_id: null })
      .eq('group_id', groupId)
      .eq('assignee_id', userId)
      .neq('status', 'DONE');

    // Sync group chat access revocation
    const { data: groupRow } = await supabase
      .from('study_groups')
      .select('leader_id')
      .eq('id', groupId)
      .maybeSingle();

    await groupChatService.removeMemberFromProjectGroupChat({
      studyGroupId: groupId,
      userId,
      actorId: groupRow?.leader_id || userId,
      systemMessage: `${profile?.full_name || 'Một thành viên'} đã rời khỏi nhóm đồ án.`,
    });

    return { left: true, groupId };
  }

  /**
   * M4.4: LEAD removes another member, revoking workspace/doc metadata & group chat access.
   */
  async removeMember(groupId: string, leaderId: string, targetUserId: string) {
    await this.assertGroupLead(groupId, leaderId);

    if (leaderId === targetUserId) {
      throw new AppError(
        'Nhóm trưởng không thể tự loại chính mình. Hãy chuyển quyền LEAD trước.',
        400,
        'CANNOT_REMOVE_SELF'
      );
    }

    const { data: targetMember } = await supabase
      .from('group_members')
      .select('group_id, user_id, member_role')
      .eq('group_id', groupId)
      .eq('user_id', targetUserId)
      .maybeSingle();

    if (!targetMember) {
      throw new AppError('Không tìm thấy thành viên trong nhóm.', 404, 'MEMBER_NOT_FOUND');
    }

    if (targetMember.member_role === 'LEAD') {
      throw new AppError('Không thể loại Nhóm trưởng.', 400, 'CANNOT_REMOVE_LEAD');
    }

    const { data: profile } = await supabase
      .from('academic_profiles')
      .select('full_name')
      .eq('user_id', targetUserId)
      .maybeSingle();

    const { error: deleteErr } = await supabase
      .from('group_members')
      .delete()
      .eq('group_id', groupId)
      .eq('user_id', targetUserId);

    if (deleteErr) {
      throw new AppError('Không thể loại thành viên khỏi nhóm.', 500, 'REMOVE_MEMBER_FAILED');
    }

    // Unassign incomplete Kanban tasks
    await supabase
      .from('kanban_tasks')
      .update({ assignee_id: null })
      .eq('group_id', groupId)
      .eq('assignee_id', targetUserId)
      .neq('status', 'DONE');

    // Revoke private group chat access immediately
    await groupChatService.removeMemberFromProjectGroupChat({
      studyGroupId: groupId,
      userId: targetUserId,
      actorId: leaderId,
      systemMessage: `${profile?.full_name || 'Một thành viên'} đã được Nhóm trưởng đưa ra khỏi nhóm.`,
    });

    return { removed: true, groupId, removedUserId: targetUserId };
  }

  /**
   * M4.4: Controlled transfer of LEAD role to another current member.
   */
  async transferLead(groupId: string, currentLeaderId: string, targetUserId: string) {
    await this.assertGroupLead(groupId, currentLeaderId);

    if (currentLeaderId === targetUserId) {
      throw new AppError('Bạn hiện đã là Nhóm trưởng.', 400, 'INVALID_TRANSFER_TARGET');
    }

    const { data: targetMember } = await supabase
      .from('group_members')
      .select('group_id, user_id, member_role')
      .eq('group_id', groupId)
      .eq('user_id', targetUserId)
      .maybeSingle();

    if (!targetMember) {
      throw new AppError(
        'Chỉ có thể chuyển quyền Nhóm trưởng cho thành viên hiện tại của nhóm.',
        404,
        'TARGET_NOT_MEMBER'
      );
    }

    const { error: promoteErr } = await supabase
      .from('group_members')
      .update({ member_role: 'LEAD' })
      .eq('group_id', groupId)
      .eq('user_id', targetUserId);

    if (promoteErr) {
      throw new AppError('Không thể chuyển quyền Nhóm trưởng.', 500, 'TRANSFER_LEAD_FAILED');
    }

    const { error: demoteErr } = await supabase
      .from('group_members')
      .update({ member_role: 'MEMBER' })
      .eq('group_id', groupId)
      .eq('user_id', currentLeaderId);

    if (demoteErr) {
      // Rollback promotion on failure
      await supabase
        .from('group_members')
        .update({ member_role: 'MEMBER' })
        .eq('group_id', groupId)
        .eq('user_id', targetUserId);
      throw new AppError('Không thể cập nhật vai trò Nhóm trưởng cũ.', 500, 'TRANSFER_LEAD_FAILED');
    }

    const { error: groupErr } = await supabase
      .from('study_groups')
      .update({ leader_id: targetUserId })
      .eq('id', groupId);

    if (groupErr) {
      // Rollback role swap
      await supabase
        .from('group_members')
        .update({ member_role: 'LEAD' })
        .eq('group_id', groupId)
        .eq('user_id', currentLeaderId);
      await supabase
        .from('group_members')
        .update({ member_role: 'MEMBER' })
        .eq('group_id', groupId)
        .eq('user_id', targetUserId);
      throw new AppError('Không thể đồng bộ Nhóm trưởng mới.', 500, 'TRANSFER_LEAD_FAILED');
    }

    const { data: targetProfile } = await supabase
      .from('academic_profiles')
      .select('full_name')
      .eq('user_id', targetUserId)
      .maybeSingle();

    await groupChatService.postSystemMessageToProjectGroupChat({
      studyGroupId: groupId,
      actorId: currentLeaderId,
      content: `Quyền Nhóm trưởng (LEAD) đã được chuyển sang ${targetProfile?.full_name || 'thành viên mới'}.`,
    });

    return {
      transferred: true,
      groupId,
      previousLeaderId: currentLeaderId,
      newLeaderId: targetUserId,
    };
  }
}

export const groupWorkspaceService = new GroupWorkspaceService();
