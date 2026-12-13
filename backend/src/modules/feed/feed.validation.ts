import { z } from 'zod';

export const uuidSchema = z.string().uuid().transform(value => value.toLowerCase());
export const courseCodeSchema = z.string().trim().regex(/^[a-z0-9][a-z0-9_-]{0,19}$/i)
  .transform(code => code.toUpperCase());
const scopeSchema = z.enum(['CAMPUS', 'DEPARTMENT', 'COURSE']);
const postTypeSchema = z.enum(['DISCUSSION', 'QUESTION', 'ANNOUNCEMENT']);

const postFields = {
  title: z.string().trim().min(4).max(255),
  contentBody: z.string().trim().min(5).max(20000),
  attachments: z.array(z.object({
    fileUrl: z.string().trim().max(2048).url().refine(url => /^https?:\/\//i.test(url), 'Chỉ hỗ trợ URL HTTP/HTTPS.'),
    fileName: z.string().trim().min(1).max(255),
    fileType: z.string().trim().min(1).max(80).default('application/pdf'),
    fileSize: z.number().int().min(0).max(2147483647).default(0),
  }).strict()).max(10).optional(),
  courseTagIds: z.array(uuidSchema).max(30).optional(),
};

export const createPostSchema = z.object({
  ...postFields,
  feedScope: scopeSchema.default('CAMPUS'),
  facultyId: uuidSchema.nullable().optional(),
  courseId: uuidSchema.nullable().optional(),
  postType: postTypeSchema.default('DISCUSSION'),
  isAnonymous: z.boolean().default(false),
}).strict();

export const updatePostSchema = z.object(postFields).partial().strict()
  .refine(input => Object.keys(input).length !== 0, 'Không có thay đổi.');

export const createCommentSchema = z.object({
  parentCommentId: uuidSchema.nullable().optional(),
  contentBody: z.string().trim().min(1).max(10000),
  isAnonymous: z.boolean().default(false),
}).strict();

export const voteSchema = z.object({
  voteType: z.enum(['UPVOTE', 'DOWNVOTE', 'HELPFUL']).nullable(),
  set: z.boolean().default(false),
}).strict();

export const postReactionSchema = z.object({
  emoji: z.enum(['👍', '❤️', '😂', '😮', '🔥', '👏']),
}).strict();

const positiveInteger = (max: number) => z.string().regex(/^[1-9]\d*$/)
  .transform(Number).pipe(z.number().int().max(max));
const searchBoolean = z.enum(['true', 'false']).transform(value => value === 'true');
export const feedFilterSchema = z.object({
  scope: scopeSchema.optional(),
  facultyId: uuidSchema.optional(),
  courseId: uuidSchema.optional(),
  courseCode: courseCodeSchema.optional(),
  postType: postTypeSchema.optional(),
  sort: z.enum(['new', 'hot', 'unanswered']).optional(),
  answered: searchBoolean.optional(),
  q: z.string().trim().max(200).optional(),
  page: positiveInteger(1_000_000).default(1),
  limit: positiveInteger(50).default(20),
});
export const forumFilterSchema = feedFilterSchema
  .extend({ onlyAccepted: searchBoolean.optional() })
  .refine(query => !(query.onlyAccepted && query.answered === false), 'Bộ lọc câu trả lời mâu thuẫn.');
