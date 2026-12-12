import { supabase } from '../../database';
import { AppError } from '../../common/utils/response.util';
import { OtpPurpose } from '../../common/utils/otp.util';
import { envConfig } from '../../config/env.config';

export const DEMO_AUTH_OTP_CODE = '123456';
export const DEMO_AUTH_MARKER = 'LOCAL_AUTH_DEMO_V1';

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
  async isDemoAccount(userId: string): Promise<boolean> {
    requireServerKey();
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id, role')
      .eq('id', userId)
      .maybeSingle();
    if (userError) throw new AppError('Dịch vụ định danh tạm thời không khả dụng.', 503, 'IDENTITY_UNAVAILABLE');
    if (!user || user.role === 'ADMIN' || user.role === 'MODERATOR') return false;

    const { data: rows, error: verificationError } = await supabase
      .from('student_verifications')
      .select('id, sso_subject_id')
      .eq('user_id', userId)
      .eq('purpose', 'VERIFY')
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .limit(1);
    if (verificationError) throw new AppError('Dịch vụ định danh tạm thời không khả dụng.', 503, 'IDENTITY_UNAVAILABLE');
    return Boolean(rows?.[0] && rows[0].sso_subject_id === DEMO_AUTH_MARKER);
  },
  async markDemoVerification(id: string): Promise<void> {
    requireServerKey();
    const { error } = await supabase
      .from('student_verifications')
      .update({ sso_subject_id: DEMO_AUTH_MARKER })
      .eq('id', id)
      .is('sso_subject_id', null);
    if (error) throw new AppError('Dịch vụ định danh tạm thời không khả dụng.', 503, 'IDENTITY_UNAVAILABLE');
  },
  async clearDemoOtpHashCollision(userId: string, purpose: OtpPurpose, digest: string): Promise<void> {
    requireServerKey();
    const now = new Date().toISOString();
    const { error: unverifiedError } = await supabase
      .from('student_verifications')
      .update({ otp_hash: null, invalidated_at: now })
      .eq('user_id', userId)
      .eq('purpose', purpose)
      .eq('sso_subject_id', DEMO_AUTH_MARKER)
      .eq('otp_version', 1)
      .eq('otp_hash', digest)
      .is('verified_at', null);
    if (unverifiedError) throw new AppError('Dịch vụ định danh tạm thời không khả dụng.', 503, 'IDENTITY_UNAVAILABLE');

    const { error: verifiedError } = await supabase
      .from('student_verifications')
      .update({ otp_hash: null })
      .eq('user_id', userId)
      .eq('purpose', purpose)
      .eq('sso_subject_id', DEMO_AUTH_MARKER)
      .eq('otp_version', 1)
      .eq('otp_hash', digest)
      .not('verified_at', 'is', null);
    if (verifiedError) throw new AppError('Dịch vụ định danh tạm thời không khả dụng.', 503, 'IDENTITY_UNAVAILABLE');
  },
};
