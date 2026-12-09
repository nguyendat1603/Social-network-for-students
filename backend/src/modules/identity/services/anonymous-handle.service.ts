import { randomBytes } from 'node:crypto';
import { AppError } from '../../../common/utils/response.util';
import { identityRpc } from '../identity.repository';
import { academicProfileService, profileNotFound, restrictedAccount } from './academic-profile.service';

export const generateAnonymousHandle = () => `SinhVien_${randomBytes(12).toString('hex')}`;

export async function changeAnonymousHandle(userId: string, handle: string) {
  const result = await identityRpc<string>('m1_change_handle', { p_user: userId, p_handle: handle });
  switch (result) {
    case 'ok': return academicProfileService.getAcademicProfile(userId, userId);
    case 'cooldown': throw new AppError('Chỉ đổi biệt danh ẩn danh mỗi 30 ngày.', 429, 'HANDLE_COOLDOWN');
    case 'identifying': throw new AppError('Không dùng tên thật, mã sinh viên hoặc email làm biệt danh.', 400, 'IDENTIFYING_HANDLE');
    case 'taken': throw new AppError('Biệt danh không khả dụng.', 409, 'HANDLE_UNAVAILABLE');
    case 'restricted': throw restrictedAccount();
    default: throw profileNotFound();
  }
}
