import { supabase } from '../../database';
import { AppError } from '../../common/errors/app.error';
import { toPublicGroupUser } from './study-group.privacy';
import { StudyGroupFilterQuery } from './study-group.types';

function escapeIlikeFilter(raw: string): string {
  return raw
    .trim()
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_')
    .replace(/[(),]/g, ' ');
}

export class StudyGroupRepository {
  async listStudyGroups(filters: StudyGroupFilterQuery, currentUserId?: string) {
    const page = Math.max(1, Math.floor(Number(filters.page || 1)) || 1);
    const limit = Math.min(50, Math.max(1, Math.floor(Number(filters.limit || 20)) || 20));
    const offset = (page - 1) * limit;

    let resolvedCourseId = filters.courseId;
    if (!resolvedCourseId && filters.courseCode) {
      const normalizedCode = filters.courseCode.toUpperCase().trim();
      const { data: course, error: courseError } = await supabase
        .from('courses')
        .select('id')
        .eq('code', normalizedCode)
        .maybeSingle();

      if (courseError) {
        throw new AppError('Không thể tra cứu mã học phần.', 500, 'DB_ERROR');
      }
      if (!course) {
        throw new AppError(
          `Không tìm thấy học phần với mã "${normalizedCode}".`,
          404,
          'COURSE_NOT_FOUND'
        );
      }
      resolvedCourseId = course.id;
    }

    let query = supabase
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
        ),
        slots:recruitment_slots(*),
        members:group_members(user_id, member_role, assigned_position)
      `,
        { count: 'exact' }
      )
      .order('created_at', { ascending: false });

    if (resolvedCourseId) {
      query = query.eq('course_id', resolvedCourseId);
    }
    if (filters.targetGrade) {
      query = query.eq('target_grade', filters.targetGrade);
    }
    if (filters.onlyRecruiting !== undefined) {
      query = query.eq('is_recruiting', filters.onlyRecruiting);
    }
    if (filters.search && filters.search.trim()) {
      const kw = escapeIlikeFilter(filters.search);
      if (kw) {
        query = query.or(`name.ilike.%${kw}%,description.ilike.%${kw}%`);
      }
    }

    // If roleName is provided we filter in-memory across slots, then paginate cleanly
    const needsRoleFilter = Boolean(filters.roleName && filters.roleName.trim());
    const { data, error, count } = needsRoleFilter
      ? await query.limit(200)
      : await query.range(offset, offset + limit - 1);

    if (error) {
      throw new AppError('Không thể tải danh sách nhóm học.', 500, 'DB_ERROR');
    }

    let groups = data || [];
    let total = typeof count === 'number' ? count : groups.length;

    if (needsRoleFilter) {
      const roleFilter = filters.roleName!.trim().toLowerCase();
      groups = groups.filter((group) =>
        (group.slots || []).some((slot: { role_name: string }) =>
          slot.role_name.toLowerCase().includes(roleFilter)
        )
      );
      total = groups.length;
      groups = groups.slice(offset, offset + limit);
    }

    // Attach current user's membership or application state
    const myApplicationsMap: Record<string, string> = {};
    if (currentUserId && groups.length > 0) {
      const { data: myApps } = await supabase
        .from('group_applications')
        .select('group_id, status')
        .eq('applicant_id', currentUserId)
        .in(
          'group_id',
          groups.map((g) => g.id)
        );

      for (const app of myApps || []) {
        myApplicationsMap[app.group_id] = app.status;
      }
    }

    const items = groups.map((group) => {
      const rawMembers = group.members || [];
      const members = rawMembers.map(
        (m: {
          user_id: string;
          member_role: string;
          assigned_position?: string;
          assigned_role?: string;
        }) => ({
          ...m,
          assigned_role: m.assigned_position ?? m.assigned_role ?? 'Member',
        })
      );
      const myMember = currentUserId
        ? members.find((m: { user_id: string }) => m.user_id === currentUserId)
        : null;

      return {
        ...group,
        group_name: group.name ?? group.group_name,
        project_topic: group.description ?? group.project_topic ?? null,
        leader: toPublicGroupUser(group.leader),
        members,
        member_count: members.length,
        is_member: Boolean(myMember),
        my_member_role: myMember?.member_role || null,
        my_application_status: myApplicationsMap[group.id] || null,
      };
    });

    return {
      items,
      meta: { page, limit, total },
    };
  }
}

export const studyGroupRepository = new StudyGroupRepository();
