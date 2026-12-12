import type { CreateKanbanTaskDTO, UpdateKanbanTaskDTO } from '../study-group.types';
import { groupCommand } from './teammate-matching.service';

export class KanbanTaskService {
  createTask(groupId: string, userId: string, dto: CreateKanbanTaskDTO) {
    return groupCommand(userId, groupId, 'task_create', dto);
  }

  updateTask(groupId: string, taskId: string, userId: string, dto: UpdateKanbanTaskDTO) {
    return groupCommand(userId, groupId, 'task_update', { ...dto, taskId });
  }

  deleteTask(groupId: string, taskId: string, userId: string) {
    return groupCommand(userId, groupId, 'task_delete', { taskId });
  }
}

export const kanbanTaskService = new KanbanTaskService();
