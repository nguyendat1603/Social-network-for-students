import { z } from 'zod';
import { SkillCategory, SkillProficiency } from '../../common/constants/roles.constant';
import { AppError } from '../../common/utils/response.util';

const domains = new Set(['hust.edu.vn', 'sis.hust.edu.vn']);
const email = z.string().trim().max(255).email('Định dạng email không hợp lệ.').toLowerCase();
export function isAllowedEduEmail(address: string) {
  const parsed = email.safeParse(address);
  return parsed.success && domains.has(parsed.data.split('@')[1]);
}
export function assertValidEduEmail(address: string) {
  if (!isAllowedEduEmail(address)) throw new AppError(
    'Vui lòng dùng email @hust.edu.vn hoặc @sis.hust.edu.vn.', 400, 'INVALID_EDU_EMAIL_DOMAIN');
}

const password = z.string().min(10, 'Mật khẩu mới cần ít nhất 10 ký tự.').max(100);
const existingPassword = z.string().min(1).max(100);
const otpCode = z.string().trim().regex(/^\d{6}$/, 'Mã OTP phải gồm đúng 6 chữ số.');
const fullName = z.string().trim().min(2).max(120);
const matchPasswords = (values: { password: string; passwordConfirmation: string }) =>
  values.password === values.passwordConfirmation;
const mismatch = { path: ['passwordConfirmation'], message: 'Mật khẩu xác nhận không khớp.' };

export const registerEduSchema = z.object({ email, password, passwordConfirmation: existingPassword, fullName })
  .refine(matchPasswords, mismatch);
export const verifyOtpSchema = z.object({ email, otpCode, password: existingPassword });
export const resendOtpSchema = z.object({ email });
export const loginSchema = z.object({ email, password: existingPassword });
export const resetPasswordSchema = z.object({ email, otpCode, password, passwordConfirmation: existingPassword })
  .refine(matchPasswords, mismatch);

const MAX_SKILLS = 30;
const skillsSchema = z.preprocess((value, ctx) => {
  // Reject before Zod walks and allocates validation issues for every element.
  if (Array.isArray(value) && value.length > MAX_SKILLS) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Tối đa ${MAX_SKILLS} kỹ năng.`, fatal: true });
    return z.NEVER;
  }
  return value;
}, z.array(z.object({
  skillName: z.string().trim().min(1).max(100),
  category: z.nativeEnum(SkillCategory).default(SkillCategory.TECHNICAL),
  proficiencyLevel: z.nativeEnum(SkillProficiency).default(SkillProficiency.INTERMEDIATE),
})).max(MAX_SKILLS));

export const updateAcademicProfileSchema = z.object({
  studentCode: z.string().trim().min(4).max(30).nullable().optional(),
  fullName: fullName.optional(),
  avatarUrl: z.string().max(2048).url()
    .refine(url => /^https?:\/\//i.test(url), 'Chỉ chấp nhận URL HTTP(S).').nullable().optional(),
  facultyId: z.string().uuid().nullable().optional(),
  major: z.string().trim().max(150).nullable().optional(),
  cohort: z.string().trim().max(30).nullable().optional(),
  className: z.string().trim().max(80).nullable().optional(),
  careerGoal: z.string().trim().max(1000).nullable().optional(),
  bio: z.string().trim().max(1000).nullable().optional(),
  skills: skillsSchema.optional(),
}).strict();

export const updateAnonymousHandleSchema = z.object({
  anonymousHandle: z.string().trim().transform(value => value.normalize('NFC'))
    .pipe(z.string().min(4).max(40).regex(/^[\p{L}\p{M}0-9_]+$/u)),
  // Accepted for compatibility, never persisted or propagated to public authors.
  anonymousAvatar: z.string().max(2048).nullable().optional(),
}).strict();
