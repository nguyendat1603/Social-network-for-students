import { supabase } from '../../../database';
import { AppError } from '../../../common/errors/app.error';
import { toPublicGroupUser } from '../study-group.privacy';
import { CreateKanbanTaskDTO, UpdateKanbanTaskDTO } from '../study-group.types';
import { groupWorkspaceService } from './group-workspace.service';

export class KanbanTaskService {
  async createTask(groupId: string, userId: string, dto: CreateKanbanTaskDTO) {
    await groupWorkspaceService.assertGroupMember(groupId, userId);

    if (dto.assigneeId) {
      await groupWorkspaceService.assertGroupMember(groupId, dto.assigneeId);
    }

    const targetStatus = dto.status || 'TODO';
    const { count } = await supabase
      .from('kanban_tasks')
      .select('*', { count: 'exact', head: true })
      .eq('group_id', groupId)
      .eq('status', targetStatus);

    const { data, error } = await supabase
      .from('kanban_tasks')
      .insert({
        group_id: groupId,
        title: dto.title,
        description: dto.description || null,
        status: targetStatus,
        assignee_id: dto.assigneeId || null,
        due_date: dto.dueDate || null,
        position_order: (count || 0) + 1,
        completed_at: targetStatus === 'DONE' ? new Date().toISOString() : null,
      })
      .select(
        `
        *,
        assignee:users!kanban_tasks_assignee_id_fkey(
          id,
          academic_profile:academic_profiles(full_name, avatar_url)
        )
      `
      )
      .single();

    if (error || !data) {
      throw new AppError('Không thể tạo công việc Kanban', 500, 'TASK_CREATE_FAILED');
    }

    return {
      ...data,
      assignee: toPublicGroupUser(data.assignee),
    };
  }

  async updateTask(groupId: string, taskId: string, userId: string, dto: UpdateKanbanTaskDTO) {
    await groupWorkspaceService.assertGroupMember(groupId, userId);

    const { data: existingTask } = await supabase
      .from('kanban_tasks')
      .select('*')
      .eq('id', taskId)
      .eq('group_id', groupId)
      .maybeSingle();

    if (!existingTask) {
      throw new AppError('Không tìm thấy công việc trong bảng Kanban', 404, 'TASK_NOT_FOUND');
    }

    if (dto.assigneeId) {
      await groupWorkspaceService.assertGroupMember(groupId, dto.assigneeId);
    }

    const updatePayload: Record<string, unknown> = {};
    if (dto.title !== undefined) updatePayload.title = dto.title;
    if (dto.description !== undefined) updatePayload.description = dto.description || null;
    if (dto.status !== undefined) {
      updatePayload.status = dto.status;
      if (dto.status === 'DONE' && existingTask.status !== 'DONE') {
        updatePayload.completed_at = new Date().toISOString();
      } else if (dto.status !== 'DONE' && existingTask.status === 'DONE') {
        updatePayload.completed_at = null;
      }
    }
    if (dto.assigneeId !== undefined) updatePayload.assignee_id = dto.assigneeId;
    if (dto.dueDate !== undefined) updatePayload.due_date = dto.dueDate;
    if (dto.positionOrder !== undefined) updatePayload.position_order = dto.positionOrder;

    // Per SHARED_CONTRACTS §8 & M4.5: no system-wide Karma reward on Kanban task completion
    const { data: updatedTask, error } = await supabase
      .from('kanban_tasks')
      .update(updatePayload)
      .eq('id', taskId)
      .eq('group_id', groupId)
      .select(
        `
        *,
        assignee:users!kanban_tasks_assignee_id_fkey(
          id,
          academic_profile:academic_profiles(full_name, avatar_url)
        )
      `
      )
      .single();

    if (error || !updatedTask) {
      throw new AppError('Không thể cập nhật công việc', 500, 'TASK_UPDATE_FAILED');
    }

    return {
      ...updatedTask,
      assignee: toPublicGroupUser(updatedTask.assignee),
    };
  }

  async deleteTask(groupId: string, taskId: string, userId: string) {
    await groupWorkspaceService.assertGroupMember(groupId, userId);

    const { data, error } = await supabase
      .from('kanban_tasks')
      .delete()
      .eq('id', taskId)
      .eq('group_id', groupId)
      .select('id')
      .maybeSingle();

    if (error) {
      throw new AppError('Không thể xóa công việc', 500, 'TASK_DELETE_FAILED');
    }
    if (!data) {
      throw new AppError('Không tìm thấy công việc trong bảng Kanban', 404, 'TASK_NOT_FOUND');
    }

    return { deleted: true };
  }
}

export const kanbanTaskService = new KanbanTaskService();
