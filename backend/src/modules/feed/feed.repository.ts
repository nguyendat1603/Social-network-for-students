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
  INVALID_REPORT_REASON_CODE: 'Lý do báo cáo vi phạm không hợp lệ.',
  INVALID_REPORT_STATUS: 'Trạng thái xử lý báo cáo không hợp lệ.',
  INVALID_MODERATION_ACTION: 'Hành động kiểm duyệt không hợp lệ.',
  REPORT_RATE_LIMIT: 'Bạn đang gửi báo cáo quá nhanh. Vui lòng thử lại sau.',
  COURSE_ARCHIVED: 'Học phần đã được lưu trữ, không thể tạo liên kết mới.',
  FACULTY_ARCHIVED: 'Khoa hoặc viện đã được lưu trữ, không thể chọn cho nội dung mới.',
  COURSE_TAG_ARCHIVED: 'Không thể gắn thẻ học phần đã được lưu trữ.',
  LECTURER_ARCHIVED: 'Giảng viên đã được lưu trữ, không thể chọn cho đánh giá mới.',
  CONTENT_ALREADY_REMOVED: 'Nội dung này đã bị gỡ bỏ trước đó.',
  CONTENT_ALREADY_HIDDEN: 'Nội dung này đang ở trạng thái tạm ẩn.',
  CONTENT_NOT_HIDDEN: 'Chỉ có thể khôi phục nội dung đang tạm ẩn chờ kiểm duyệt.',
  CONTENT_CANNOT_BE_RESTORED: 'Không thể khôi phục nội dung đã bị gỡ vĩnh viễn hoặc tác giả đã tự gỡ.',
  INVALID_CONTENT_STATE: 'Trạng thái hiện tại của nội dung không cho phép thao tác này.',
  SELF_MODERATION_FORBIDDEN: 'Nhân sự quản trị không thể tự bác bỏ báo cáo hoặc tự khôi phục nội dung của chính mình.',
};

/** Internal server-to-PostgREST boundary. Only allowlisted domain errors cross HTTP. */
export async function communityRpc<T>(name: `m2_${string}`, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    if (/^PT(400|403|404|409|410|429)$/.test(error.code) && Object.hasOwn(reasons, error.message)) {
      throw new AppError(reasons[error.message], Number(error.code.slice(2)), error.message);
    }
    // Never log database message/detail; Postgres can include raw content or identity.
    console.error('[academic-community] database operation failed:', name, /^[A-Z0-9]{5,8}$/.test(error.code) ? error.code : 'UNKNOWN');
    throw new AppError('Không thể xử lý yêu cầu.', 500);
  }
  return data as T;
}
