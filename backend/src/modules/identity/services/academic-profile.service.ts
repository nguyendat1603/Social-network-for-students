import { z } from 'zod';
import { AppError } from '../../../common/utils/response.util';
import { identityRpc } from '../identity.repository';
import { updateAcademicProfileSchema } from '../identity.validation';

export const profileNotFound = () => new AppError('Không tìm thấy hồ sơ học thuật.', 404, 'ACADEMIC_PROFILE_NOT_FOUND');
export const restrictedAccount = () => new AppError('Tài khoản đang bị đình chỉ hoặc đã bị khóa.', 403, 'ACCOUNT_RESTRICTED');

export const academicProfileService = {
  async getAcademicProfile(targetUserId: string, viewerUserId?: string) {
    const profile = await identityRpc<Record<string, unknown> | null>('m1_read_profile', {
      p_user: targetUserId,
      p_owner: viewerUserId === targetUserId,
    });
    if (!profile) throw profileNotFound();
    return profile;
  },

  async updateAcademicProfile(userId: string, input: z.infer<typeof updateAcademicProfileSchema>) {
    const { fullName, avatarUrl, facultyId, major, cohort, className, studentCode, careerGoal, bio, skills } = input;
    const result = await identityRpc<string>('m1_update_profile', {
      p_user: userId,
      p_patch: { full_name: fullName, avatar_url: avatarUrl, faculty_id: facultyId, major, cohort,
        class_name: className, student_code: studentCode, career_goal: careerGoal, bio },
      p_skills: skills?.map(s => ({ skill_name: s.skillName, category: s.category, proficiency_level: s.proficiencyLevel })) ?? null,
    });
    switch (result) {
      case 'ok': return this.getAcademicProfile(userId, userId);
      case 'student_code': throw new AppError('Mã số sinh viên đã được sử dụng.', 409, 'DUPLICATE_STUDENT_CODE');
      case 'faculty': throw new AppError('Khoa/viện không có trong danh mục.', 400, 'INVALID_FACULTY');
      case 'faculty_archived': throw new AppError('Khoa/viện này đã được lưu trữ, không thể chọn mới.', 409, 'FACULTY_ARCHIVED');
      case 'skills': throw new AppError('Không nhập trùng kỹ năng trong cùng nhóm.', 400, 'DUPLICATE_SKILL');
      case 'restricted': throw restrictedAccount();
      default: throw profileNotFound();
    }
  },
};
