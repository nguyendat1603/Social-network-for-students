import { supabase } from '../../database';
import { AppError } from '../../common/utils/response.util';
import { envConfig } from '../../config/env.config';

function requireServerKey() {
  if (!envConfig.supabaseServiceRoleKey) {
    throw new AppError('Dịch vụ định danh chưa được cấu hình.', 503, 'IDENTITY_UNAVAILABLE');
  }
}

export async function identityRpc<T>(name: string, params: Record<string, unknown>): Promise<T> {
  requireServerKey();
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw new AppError('Dịch vụ định danh tạm thời không khả dụng.', 503, 'IDENTITY_UNAVAILABLE');
  return data as T;
}

export const identityRepository = {
  async listFacultiesAndCourses(options?: { includeArchived?: boolean }) {
    const includeArchived = Boolean(options?.includeArchived);
    const facultyColumns = includeArchived
      ? 'id,code,name,description,archived_at'
      : 'id,code,name,description';
    const courseColumns = includeArchived
      ? 'id,code,name,faculty_id,credits,archived_at'
      : 'id,code,name,faculty_id,credits';

    let facultiesQuery = supabase.from('faculties').select(facultyColumns);
    let coursesQuery = supabase.from('courses').select(courseColumns);
    if (!includeArchived) {
      facultiesQuery = facultiesQuery.is('archived_at', null);
      coursesQuery = coursesQuery.is('archived_at', null);
    }

    const [faculties, courses] = await Promise.all([
      facultiesQuery.order('code'),
      coursesQuery.order('code'),
    ]);
    if (faculties.error || courses.error) {
      throw new AppError('Không tải được danh mục học thuật.', 503, 'CATALOG_UNAVAILABLE');
    }
    if (!includeArchived) {
      return { faculties: faculties.data || [], courses: courses.data || [] };
    }
    return {
      faculties: (faculties.data || []).map((row: any) => ({
        ...row,
        is_archived: Boolean(row.archived_at),
      })),
      courses: (courses.data || []).map((row: any) => ({
        ...row,
        is_archived: Boolean(row.archived_at),
      })),
    };
  },
  async invalidateFailedDelivery(id: string) {
    requireServerKey();
    const { error } = await supabase.from('student_verifications')
      .update({ invalidated_at: new Date().toISOString() }).eq('id', id).is('verified_at', null).is('invalidated_at', null);
    if (error) throw new Error('Unable to invalidate failed delivery');
  },
};
