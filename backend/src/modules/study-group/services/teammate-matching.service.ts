import { supabase } from '../../../database';
import { AppError } from '../../../common/errors/app.error';
import { toPublicGroupUser } from '../study-group.privacy';
import {
  ApplyToStudyGroupDTO,
  CreateStudyGroupDTO,
  ReviewGroupApplicationDTO,
  UpdateStudyGroupDTO,
} from '../study-group.types';
import { groupWorkspaceService } from './group-workspace.service';
import { groupChatService } from '../../communication/services/group-chat.service';
import { realtimeNotificationService } from '../../communication/services/realtime-notification.service';

export class TeammateMatchingService {
  async createStudyGroup(leaderId: string, dto: CreateStudyGroupDTO) {
    // Verify course exists before inserting
    const { data: course, error: courseError } = await supabase
      .from('courses')
      .select('id')
      .eq('id', dto.courseId)
      .maybeSingle();

    if (courseError) {
      throw new AppError('Không thể kiểm tra học phần.', 500, 'DB_ERROR');
    }
    if (!course) {
      throw new AppError('Không tìm thấy học phần đã chọn.', 404, 'COURSE_NOT_FOUND');
    }

    const { data: group, error: groupError } = await supabase
      .from('study_groups')
      .insert({
        course_id: dto.courseId,
        semester: dto.semester,
        name: dto.groupName,
        description: dto.projectTopic || null,
        target_grade: dto.targetGrade,
        max_members: dto.maxMembers,
        is_recruiting: true,
        leader_id: leaderId,
      })
      .select('*')
      .single();

    if (groupError || !group) {
      throw new AppError(
        'Không thể tạo nhóm đồ án.',
        500,
        'STUDY_GROUP_CREATE_FAILED'
      );
    }

    // Compensating cleanup if any child step fails (prevents orphan groups)
    try {
      const slotsPayload = dto.slots.map((slot) => ({
        group_id: group.id,
        role_name: slot.roleName,
        required_skills: slot.requiredSkills,
        quantity_needed: slot.quantityNeeded,
        quantity_filled: 0,
      }));

      const { error: slotsError } = await supabase
        .from('recruitment_slots')
        .insert(slotsPayload);

      if (slotsError) {
        throw new AppError(
          'Không thể tạo vị trí tuyển thành viên cho nhóm.',
          500,
          'STUDY_GROUP_SLOTS_FAILED'
        );
      }

      const { error: memberError } = await supabase.from('group_members').insert({
        group_id: group.id,
        user_id: leaderId,
        member_role: 'LEAD',
        assigned_position: 'Team Leader',
      });

      if (memberError) {
        throw new AppError(
          'Không thể gán vai trò Nhóm trưởng cho nhóm.',
          500,
          'STUDY_GROUP_LEAD_FAILED'
        );
      }

      const groupName = group.name ?? dto.groupName;
      const chat = await groupChatService.ensureProjectGroupConversation({
        studyGroupId: group.id,
        groupName,
        leaderId,
      });

      if (!chat) {
        throw new AppError(
          'Không thể khởi tạo phòng chat nhóm đồ án.',
          500,
          'STUDY_GROUP_CHAT_FAILED'
        );
      }

      return {
        ...group,
        group_name: groupName,
        project_topic: group.description ?? dto.projectTopic ?? null,
      };
    } catch (err) {
      // Rollback parent study_group (ON DELETE CASCADE cleans up slots, members, conversations)
      await supabase.from('study_groups').delete().eq('id', group.id);
      throw err;
    }
  }

  async updateStudyGroup(
    groupId: string,
    leaderId: string,
    dto: UpdateStudyGroupDTO
  ) {
    await groupWorkspaceService.assertGroupLead(groupId, leaderId);

    const [{ data: existing, error: fetchErr }, { count: memberCount }] =
      await Promise.all([
        supabase
          .from('study_groups')
          .select('*')
          .eq('id', groupId)
          .maybeSingle(),
        supabase
          .from('group_members')
          .select('user_id', { count: 'exact', head: true })
          .eq('group_id', groupId),
      ]);

    if (fetchErr || !existing) {
      throw new AppError('Không tìm thấy nhóm đồ án.', 404, 'STUDY_GROUP_NOT_FOUND');
    }

    const currentMembers = memberCount ?? 1;
    const nextMaxMembers = dto.maxMembers ?? existing.max_members;

    if (nextMaxMembers < currentMembers) {
      throw new AppError(
        `Sức chứa tối đa (${nextMaxMembers}) không thể nhỏ hơn số thành viên hiện tại (${currentMembers}).`,
        400,
        'MAX_MEMBERS_BELOW_CURRENT'
      );
    }

    if (dto.isRecruiting === true && currentMembers >= nextMaxMembers) {
      throw new AppError(
        'Nhóm đã đủ số lượng thành viên tối đa. Hãy tăng sức chứa trước khi mở lại tin tuyển.',
        400,
        'GROUP_FULL'
      );
    }

    if (dto.slots) {
      const totalSlots = dto.slots.reduce((s, x) => s + x.quantityNeeded, 0);
      if (totalSlots > nextMaxMembers - 1) {
        throw new AppError(
          `Tổng số vị trí tuyển (${totalSlots}) vượt quá sức chứa còn lại (tối đa ${nextMaxMembers - 1} ngoài Nhóm trưởng).`,
          400,
          'VALIDATION_ERROR'
        );
      }
    }

    const updatePayload: Record<string, unknown> = {};
    if (dto.groupName !== undefined) updatePayload.name = dto.groupName;
    if (dto.projectTopic !== undefined) updatePayload.description = dto.projectTopic;
    if (dto.targetGrade !== undefined) updatePayload.target_grade = dto.targetGrade;
    if (dto.maxMembers !== undefined) updatePayload.max_members = dto.maxMembers;
    if (dto.isRecruiting !== undefined) {
      updatePayload.is_recruiting = dto.isRecruiting;
    } else if (currentMembers >= nextMaxMembers) {
      updatePayload.is_recruiting = false;
    }

    const { data: updated, error: updateErr } = await supabase
      .from('study_groups')
      .update(updatePayload)
      .eq('id', groupId)
      .select('*')
      .single();

    if (updateErr || !updated) {
      throw new AppError('Không thể cập nhật thông tin nhóm đồ án.', 500, 'STUDY_GROUP_UPDATE_FAILED');
    }

    if (dto.groupName) {
      await groupChatService.syncProjectGroupTitle(groupId, dto.groupName);
    }

    if (dto.slots) {
      // Replace unfilled slots cleanly while preserving existing application links where possible
      await supabase
        .from('recruitment_slots')
        .delete()
        .eq('group_id', groupId)
        .eq('quantity_filled', 0);

      await supabase.from('recruitment_slots').insert(
        dto.slots.map((slot) => ({
          group_id: groupId,
          role_name: slot.roleName,
          required_skills: slot.requiredSkills,
          quantity_needed: slot.quantityNeeded,
          quantity_filled: 0,
        }))
      );
    }

    return {
      ...updated,
      group_name: updated.name ?? updated.group_name,
      project_topic: updated.description ?? updated.project_topic ?? null,
    };
  }

  async applyToStudyGroup(groupId: string, applicantId: string, dto: ApplyToStudyGroupDTO) {
    const [{ data: group }, { count: memberCount }] = await Promise.all([
      supabase
        .from('study_groups')
        .select('id, name, is_recruiting, leader_id, max_members')
        .eq('id', groupId)
        .maybeSingle(),
      supabase
        .from('group_members')
        .select('user_id', { count: 'exact', head: true })
        .eq('group_id', groupId),
    ]);

    if (!group) {
      throw new AppError('Không tìm thấy nhóm đồ án', 404, 'STUDY_GROUP_NOT_FOUND');
    }

    if (!group.is_recruiting || (memberCount ?? 0) >= group.max_members) {
      throw new AppError('Nhóm đồ án này đã đủ thành viên và ngừng tuyển', 400, 'GROUP_CLOSED');
    }

    // Check if already a member
    const { data: existingMember } = await supabase
      .from('group_members')
      .select('user_id')
      .eq('group_id', groupId)
      .eq('user_id', applicantId)
      .maybeSingle();

    if (existingMember) {
      throw new AppError('Bạn đã là thành viên của nhóm đồ án này', 409, 'ALREADY_MEMBER');
    }

    // Check existing application state (prevent duplicate PENDING/APPROVED)
    const { data: existingApp } = await supabase
      .from('group_applications')
      .select('id, status')
      .eq('group_id', groupId)
      .eq('applicant_id', applicantId)
      .maybeSingle();

    if (existingApp?.status === 'PENDING') {
      throw new AppError('Bạn đã gửi đơn ứng tuyển và đang chờ Nhóm trưởng duyệt.', 409, 'ALREADY_APPLIED');
    }
    if (existingApp?.status === 'APPROVED') {
      throw new AppError('Đơn ứng tuyển của bạn đã được duyệt trước đó.', 409, 'ALREADY_MEMBER');
    }

    // Check slot belongs to group and has capacity
    const { data: slot } = await supabase
      .from('recruitment_slots')
      .select('*')
      .eq('id', dto.slotId)
      .eq('group_id', groupId)
      .maybeSingle();

    if (!slot) {
      throw new AppError('Vị trí ứng tuyển không hợp lệ', 404, 'SLOT_NOT_FOUND');
    }

    if (slot.quantity_filled >= slot.quantity_needed) {
      throw new AppError('Vị trí này đã tuyển đủ số lượng', 409, 'SLOT_FULL');
    }

    const { data: application, error } = await supabase
      .from('group_applications')
      .upsert(
        {
          group_id: groupId,
          slot_id: dto.slotId,
          applicant_id: applicantId,
          cover_note: dto.coverLetter,
          portfolio_url: dto.portfolioUrl || null,
          status: 'PENDING',
          reviewed_at: null,
        },
        { onConflict: 'group_id,applicant_id' }
      )
      .select('*')
      .single();

    if (error || !application) {
      throw new AppError('Không thể gửi đơn ứng tuyển', 500, 'APPLY_FAILED');
    }

    // Notification failure must never abort application creation
    try {
      await realtimeNotificationService.dispatchNotification({
        recipientId: group.leader_id,
        actorId: applicantId,
        type: 'GROUP_INVITE',
        title: 'Đơn ứng tuyển nhóm đồ án mới',
        body: `Có ứng viên mới đăng ký vị trí ${slot.role_name} trong nhóm "${group.name}".`,
        referenceUrl: `/study-groups/${groupId}/workspace`,
      });
    } catch {
      // Safe fallback
    }

    return {
      ...application,
      cover_letter: application.cover_note ?? dto.coverLetter,
    };
  }

  async reviewApplication(
    groupId: string,
    applicationId: string,
    leaderId: string,
    dto: ReviewGroupApplicationDTO
  ) {
    await groupWorkspaceService.assertGroupLead(groupId, leaderId);

    const { data: application } = await supabase
      .from('group_applications')
      .select(
        `
        *,
        slot:recruitment_slots(*),
        applicant:users!group_applications_applicant_id_fkey(
          id,
          academic_profile:academic_profiles(full_name, avatar_url)
        ),
        group:study_groups(id, name, max_members, is_recruiting)
      `
      )
      .eq('id', applicationId)
      .eq('group_id', groupId)
      .maybeSingle();

    if (!application) {
      throw new AppError('Không tìm thấy đơn ứng tuyển', 404, 'APPLICATION_NOT_FOUND');
    }

    if (application.status !== 'PENDING') {
      throw new AppError('Đơn ứng tuyển này đã được xử lý trước đó', 409, 'ALREADY_REVIEWED');
    }

    const normalizedApplicant = toPublicGroupUser(application.applicant);
    const groupTitle = application.group?.name || 'Nhóm đồ án';
    const maxMembers = application.group?.max_members || 4;

    if (dto.status === 'APPROVED') {
      // Pre-check slot & group capacity
      if (
        application.slot &&
        application.slot.quantity_filled >= application.slot.quantity_needed
      ) {
        throw new AppError('Vị trí tuyển dụng này đã đủ người.', 409, 'SLOT_FULL');
      }

      const { count: currentMembers } = await supabase
        .from('group_members')
        .select('user_id', { count: 'exact', head: true })
        .eq('group_id', groupId);

      if ((currentMembers ?? 0) >= maxMembers) {
        throw new AppError('Nhóm đã đạt số lượng thành viên tối đa.', 409, 'GROUP_FULL');
      }
    }

    // Conditional atomic transition PENDING -> APPROVED | REJECTED (prevents duplicate concurrent reviews)
    const reviewedAt = new Date().toISOString();
    const { data: updatedApp, error: updateError } = await supabase
      .from('group_applications')
      .update({
        status: dto.status,
        reviewed_at: reviewedAt,
      })
      .eq('id', applicationId)
      .eq('group_id', groupId)
      .eq('status', 'PENDING')
      .select('*')
      .maybeSingle();

    if (updateError) {
      throw new AppError('Không thể cập nhật trạng thái đơn ứng tuyển.', 500, 'APPLICATION_UPDATE_FAILED');
    }

    if (!updatedApp) {
      throw new AppError(
        'Đơn ứng tuyển này vừa được xử lý bởi yêu cầu khác.',
        409,
        'ALREADY_REVIEWED'
      );
    }

    if (dto.status === 'APPROVED') {
      const roleName = application.slot?.role_name || 'Member';
      let slotIncremented = false;
      const previousFilled = application.slot?.quantity_filled ?? 0;

      try {
        // 1. Optimistic atomic slot increment (guards last-slot concurrent race)
        if (application.slot_id && application.slot) {
          const { data: updatedSlot, error: slotErr } = await supabase
            .from('recruitment_slots')
            .update({ quantity_filled: previousFilled + 1 })
            .eq('id', application.slot_id)
            .eq('quantity_filled', previousFilled)
            .lt('quantity_filled', application.slot.quantity_needed)
            .select('id, quantity_filled')
            .maybeSingle();

          if (slotErr || !updatedSlot) {
            throw new AppError(
              'Vị trí tuyển dụng này vừa được lấp đầy bởi đơn khác.',
              409,
              'SLOT_FULL'
            );
          }
          slotIncremented = true;
        }

        // 2. Add to group_members
        const { error: memberInsertErr } = await supabase
          .from('group_members')
          .insert({
            group_id: groupId,
            user_id: application.applicant_id,
            member_role: 'MEMBER',
            assigned_position: roleName,
          });

        if (memberInsertErr) {
          if (memberInsertErr.code === '23505') {
            throw new AppError('Ứng viên đã là thành viên của nhóm.', 409, 'ALREADY_MEMBER');
          }
          throw new AppError(
            'Không thể thêm thành viên vào nhóm.',
            500,
            'MEMBER_ADD_FAILED'
          );
        }

        // 3. Re-check total capacity after insert (guard concurrent approvals across two slots)
        const [{ count: memberCount }, { data: allSlots }] = await Promise.all([
          supabase
            .from('group_members')
            .select('user_id', { count: 'exact', head: true })
            .eq('group_id', groupId),
          supabase.from('recruitment_slots').select('*').eq('group_id', groupId),
        ]);

        if ((memberCount ?? 0) > maxMembers) {
          await supabase
            .from('group_members')
            .delete()
            .eq('group_id', groupId)
            .eq('user_id', application.applicant_id);
          throw new AppError(
            'Nhóm vừa đạt số lượng thành viên tối đa do duyệt đồng thời.',
            409,
            'GROUP_FULL'
          );
        }

        const allSlotsFull =
          (allSlots || []).length > 0 &&
          (allSlots || []).every((s) => s.quantity_filled >= s.quantity_needed);
        const maxReached = (memberCount || 0) >= maxMembers;

        if (allSlotsFull || maxReached) {
          await supabase
            .from('study_groups')
            .update({ is_recruiting: false })
            .eq('id', groupId);
        }

        // 4. Add member to PROJECT_GROUP chat ONLY after approval & capacity check succeeded
        await groupChatService.addMemberToProjectGroupChat({
          studyGroupId: groupId,
          userId: application.applicant_id,
          memberName: normalizedApplicant?.full_name || 'Thành viên mới',
          roleName,
        });
      } catch (err) {
        // Compensate slot & application back to PENDING on failure/race
        if (slotIncremented && application.slot_id) {
          await supabase
            .from('recruitment_slots')
            .update({ quantity_filled: previousFilled })
            .eq('id', application.slot_id)
            .eq('quantity_filled', previousFilled + 1);
        }
        await supabase
          .from('group_applications')
          .update({ status: 'PENDING', reviewed_at: null })
          .eq('id', applicationId);
        throw err;
      }

      try {
        await realtimeNotificationService.dispatchNotification({
          recipientId: application.applicant_id,
          actorId: leaderId,
          type: 'APPLICATION_STATUS',
          title: 'Đơn ứng tuyển nhóm đồ án đã được duyệt!',
          body: `Chúc mừng! Bạn đã trở thành ${roleName} của nhóm "${groupTitle}".`,
          referenceUrl: `/study-groups/${groupId}/workspace`,
        });
      } catch {
        // Notification failure must not revert approved membership
      }
    } else {
      try {
        await realtimeNotificationService.dispatchNotification({
          recipientId: application.applicant_id,
          actorId: leaderId,
          type: 'APPLICATION_STATUS',
          title: 'Cập nhật kết quả ứng tuyển nhóm đồ án',
          body: `Đơn ứng tuyển vào nhóm "${groupTitle}" chưa phù hợp lần này.`,
          referenceUrl: `/study-groups`,
        });
      } catch {
        // Safe fallback
      }
    }

    return {
      ...updatedApp,
      cover_letter: updatedApp.cover_note ?? updatedApp.cover_letter ?? '',
    };
  }
}

export const teammateMatchingService = new TeammateMatchingService();
