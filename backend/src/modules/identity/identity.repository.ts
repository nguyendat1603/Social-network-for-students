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
  async listFacultiesAndCourses() {
    const [faculties, courses] = await Promise.all([
      supabase.from('faculties').select('id,code,name,description').order('code'),
      supabase.from('courses').select('id,code,name,faculty_id,credits').order('code'),
    ]);
    if (faculties.error || courses.error) {
      throw new AppError('Không tải được danh mục học thuật.', 503, 'CATALOG_UNAVAILABLE');
    }
    return { faculties: faculties.data || [], courses: courses.data || [] };
  },
  async invalidateFailedDelivery(id: string) {
    requireServerKey();
    const { error } = await supabase.from('student_verifications')
      .update({ invalidated_at: new Date().toISOString() }).eq('id', id).is('verified_at', null).is('invalidated_at', null);
    if (error) throw new Error('Unable to invalidate failed delivery');
  },
};
