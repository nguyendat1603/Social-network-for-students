import { supabase } from '../../database';
import { AppError } from '../../common/utils/response.util';

const reasons: Record<string, string> = {
  CONTRIBUTION_FORBIDDEN: 'Tài khoản hiện không được phép thực hiện thao tác này.',
  ANNOUNCEMENT_FORBIDDEN: 'Chỉ quản trị viên hoặc kiểm duyệt viên được đăng thông báo.',
  ANNOUNCEMENT_CANNOT_BE_ANONYMOUS: 'Thông báo không được đăng ẩn danh.',
  INVALID_FEED_CONTEXT: 'Bộ lọc khoa và học phần không phù hợp.',
  INVALID_POST_CONTEXT: 'Chọn khoa hoặc học phần phù hợp với phạm vi bài đăng.',
  FACULTY_NOT_FOUND: 'Không tìm thấy khoa hoặc viện.',
  COURSE_NOT_FOUND: 'Không tìm thấy học phần.',
  COURSE_TAG_NOT_FOUND: 'Không tìm thấy học phần được gắn thẻ.',
  POST_NOT_FOUND: 'Không tìm thấy bài viết.',
  POST_OWNER_REQUIRED: 'Chỉ tác giả được phép thực hiện thao tác này.',
  PARENT_COMMENT_NOT_FOUND: 'Không tìm thấy bình luận để trả lời.',
  VOTE_TARGET_NOT_FOUND: 'Không tìm thấy nội dung cần bình chọn.',
  SELF_VOTE_FORBIDDEN: 'Bạn không thể bình chọn cho nội dung của mình.',
  NOT_A_QUESTION: 'Bài viết này không phải câu hỏi.',
  ANSWER_NOT_FOUND: 'Không tìm thấy câu trả lời cấp đầu tiên.',
  SELF_ACCEPT_FORBIDDEN: 'Bạn không thể chấp nhận câu trả lời của mình.',
  LECTURER_NOT_FOUND: 'Không tìm thấy giảng viên phù hợp với học phần.',
  DUPLICATE_REVIEW: 'Bạn đã đánh giá học phần và giảng viên này trong học kỳ đã chọn.',
  REPORT_TARGET_NOT_FOUND: 'Không tìm thấy nội dung báo cáo.',
  DUPLICATE_REPORT: 'Bạn đã báo cáo nội dung này.',
  INVALID_REPORT_TARGET: 'Loại nội dung báo cáo không hợp lệ.',
};

/** Internal server-to-PostgREST boundary. Only allowlisted domain errors cross HTTP. */
export async function communityRpc<T>(name: `m2_${string}`, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    if (/^PT(400|403|404|409)$/.test(error.code) && Object.hasOwn(reasons, error.message)) {
      throw new AppError(reasons[error.message], Number(error.code.slice(2)), error.message);
    }
    // Never log database message/detail; Postgres can include raw content or identity.
    console.error('[academic-community] database operation failed:', name, /^[A-Z0-9]{5,8}$/.test(error.code) ? error.code : 'UNKNOWN');
    throw new AppError('Không thể xử lý yêu cầu.', 500);
  }
  return data as T;
}
