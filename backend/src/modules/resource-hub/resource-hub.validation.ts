import { z } from 'zod';

const DOCUMENT_TYPES = [
  'MIDTERM_EXAM',
  'FINAL_EXAM',
  'ASSIGNMENT_PROJECT',
  'LECTURE_SLIDE',
  'SUMMARY_NOTE',
] as const;

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const safeHttpUrlSchema = (message: string) =>
  z
    .string()
    .trim()
    .max(2048, 'Đường dẫn URL quá dài.')
    .refine(isSafeHttpUrl, message);

const semesterSchema = z
  .string()
  .trim()
  .regex(
    /^\d{4}\.[123]$/,
    'Kỳ học phải theo định dạng YYYY.1, YYYY.2 hoặc YYYY.3 (VD: 2025.1).'
  );

export const uploadDocumentSchema = z.object({
  facultyId: z.string().uuid('Mã Khoa/Viện không hợp lệ.'),
  courseId: z.string().uuid('Mã học phần không hợp lệ.'),
  semester: semesterSchema,
  docType: z.enum(DOCUMENT_TYPES),
  title: z.string().trim().min(4, 'Tiêu đề tài liệu tối thiểu 4 ký tự.').max(255),
  description: z.string().trim().max(3000).nullable().optional(),
  fileUrl: safeHttpUrlSchema('URL tài liệu phải bắt đầu bằng http:// hoặc https://.'),
  previewUrl: z
    .union([
      safeHttpUrlSchema('URL xem trước phải bắt đầu bằng http:// hoặc https://.'),
      z.literal(''),
      z.null(),
    ])
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  fileName: z.string().trim().min(1, 'Tên tệp không được để trống.').max(255),
  fileSize: z.number().int().min(0).max(50 * 1024 * 1024).optional().default(0),
  fileSha256: z.string().trim().min(8).max(64).optional(),
});

export const updateDocumentSchema = z
  .object({
    facultyId: z.string().uuid('Mã Khoa/Viện không hợp lệ.').optional(),
    courseId: z.string().uuid('Mã học phần không hợp lệ.').optional(),
    semester: semesterSchema.optional(),
    docType: z.enum(DOCUMENT_TYPES).optional(),
    title: z.string().trim().min(4, 'Tiêu đề tài liệu tối thiểu 4 ký tự.').max(255).optional(),
    description: z.string().trim().max(3000).nullable().optional(),
    fileUrl: safeHttpUrlSchema('URL tài liệu phải bắt đầu bằng http:// hoặc https://.').optional(),
    previewUrl: z
      .union([
        safeHttpUrlSchema('URL xem trước phải bắt đầu bằng http:// hoặc https://.'),
        z.literal(''),
        z.null(),
      ])
      .optional()
      .transform((v) => (v === undefined ? undefined : v && v.length > 0 ? v : null)),
    fileName: z.string().trim().min(1, 'Tên tệp không được để trống.').max(255).optional(),
    fileSize: z.number().int().min(0).max(50 * 1024 * 1024).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Cần cung cấp ít nhất một trường để cập nhật tài liệu.',
  });

export const documentVoteSchema = z.object({
  voteType: z.enum(['UPVOTE', 'DOWNVOTE']),
});
