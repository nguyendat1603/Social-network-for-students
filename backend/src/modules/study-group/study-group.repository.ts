import { campusRpc } from '../../common/utils/campus-rpc.util';
import type { StudyGroupFilterQuery } from './study-group.types';

export class StudyGroupRepository {
  listStudyGroups(filters: StudyGroupFilterQuery, currentUserId?: string) {
    return campusRpc<{ items: unknown[]; meta: { page: number; limit: number; total: number } }>(
      'campus_discover_groups', { p_actor: currentUserId ?? null, p_filter: filters },
    );
  }
}

export const studyGroupRepository = new StudyGroupRepository();
