import { supabase } from '../../database';
import { AppError } from '../../common/utils/response.util';

const domainErrors: Record<string, string> = {
  CONTRIBUTION_FORBIDDEN: 'Tài khoản hiện không có quyền thực hiện thao tác này.',
  ADMIN_ROLE_REQUIRED: 'Chỉ Quản trị viên (ADMIN) mới có quyền thực hiện thao tác này.',
  FORBIDDEN_ROLE: 'Vai trò tài khoản của bạn không được phép thực hiện thao tác này.',
  PROTECTED_STAFF_ACCOUNT: 'Kiểm duyệt viên không được thay đổi trạng thái tài khoản quản trị hoặc nhân sự khác.',
  SELF_SANCTION_FORBIDDEN: 'Không thể tự áp dụng chế tài hoặc khôi phục lên chính tài khoản của bạn.',
  SELF_MODERATION_FORBIDDEN: 'Nhân sự quản trị không thể tự bác bỏ báo cáo hoặc tự khôi phục nội dung của chính mình.',
  LAST_ACTIVE_ADMIN_PROTECTED: 'Không thể đình chỉ hoặc khóa Quản trị viên hoạt động cuối cùng của hệ thống.',
  USER_NOT_FOUND: 'Không tìm thấy người dùng.',
  USER_ALREADY_ACTIVE: 'Tài khoản này hiện đang ở trạng thái hoạt động bình thường.',
  ALREADY_BANNED: 'Tài khoản này đã bị khóa vĩnh viễn trước đó.',
  INVALID_STATUS_TRANSITION: 'Trạng thái tài khoản hiện tại không cho phép chuyển sang chế tài này.',
  INVALID_SANCTION_DURATION: 'Thời hạn đình chỉ tạm thời phải là 1, 7 hoặc 30 ngày.',
  INVALID_REASON: 'Vui lòng cung cấp lý do rõ ràng cho thao tác quản trị này.',
  INVALID_THRESHOLD: 'Ngưỡng tự động tạm ẩn phải là số nguyên từ 1 đến 50.',
  INVALID_REPORT_TARGET: 'Loại nội dung báo cáo không hợp lệ.',
  INVALID_REPORT_REASON_CODE: 'Lý do báo cáo vi phạm không hợp lệ.',
  INVALID_REPORT_STATUS: 'Trạng thái giải quyết báo cáo không hợp lệ.',
  INVALID_MODERATION_ACTION: 'Hành động kiểm duyệt không hợp lệ.',
  REPORT_TARGET_NOT_FOUND: 'Không tìm thấy nội dung mục tiêu.',
  DUPLICATE_REPORT: 'Bạn đã gửi báo cáo cho nội dung này trước đó.',
  REPORT_RATE_LIMIT: 'Bạn đang gửi báo cáo quá nhanh. Vui lòng thử lại sau.',
  TARGET_NOT_ANONYMOUS: 'Chỉ hỗ trợ truy vết danh tính cho nội dung học thuật đăng ở chế độ ẩn danh.',
  TRACE_REQUIRES_REPORT: 'Chỉ được phép truy vết danh tính đối với nội dung ẩn danh đã có báo cáo vi phạm.',
  CONTENT_ALREADY_REMOVED: 'Nội dung này đã bị gỡ bỏ trước đó.',
  CONTENT_ALREADY_HIDDEN: 'Nội dung này đang ở trạng thái tạm ẩn.',
  CONTENT_NOT_HIDDEN: 'Chỉ có thể khôi phục nội dung đang ở trạng thái tạm ẩn chờ kiểm duyệt.',
  CONTENT_CANNOT_BE_RESTORED: 'Không thể khôi phục nội dung đã bị gỡ vĩnh viễn hoặc tác giả đã tự gỡ.',
  INVALID_CONTENT_STATE: 'Trạng thái nội dung hiện tại không cho phép thao tác này.',
  FACULTY_NOT_FOUND: 'Không tìm thấy khoa hoặc viện.',
  COURSE_NOT_FOUND: 'Không tìm thấy học phần.',
  LECTURER_NOT_FOUND: 'Không tìm thấy giảng viên.',
  INVALID_POST_CONTEXT: 'Học phần hoặc giảng viên không thuộc khoa/viện đã chọn.',
  FACULTY_ARCHIVED: 'Khoa hoặc viện đã được lưu trữ.',
  COURSE_ARCHIVED: 'Học phần đã được lưu trữ.',
  LECTURER_ARCHIVED: 'Giảng viên đã được lưu trữ.',
  PARENT_FACULTY_ARCHIVED: 'Khoa/viện chủ quản đang bị lưu trữ. Hãy khôi phục khoa/viện trước.',
  FACULTY_HAS_ACTIVE_CHILDREN: 'Không thể lưu trữ khoa/viện khi vẫn còn học phần hoặc giảng viên đang hoạt động.',
  CATALOG_ARCHIVED: 'Bản ghi danh mục đang bị lưu trữ. Hãy khôi phục trước khi chỉnh sửa.',
  CATALOG_ALREADY_ARCHIVED: 'Bản ghi danh mục này đã được lưu trữ trước đó.',
  CATALOG_NOT_ARCHIVED: 'Bản ghi danh mục này chưa bị lưu trữ.',
  DUPLICATE_CATALOG_CODE: 'Mã học thuật đã tồn tại (kể cả trong các bản ghi đã lưu trữ).',
  DUPLICATE_LECTURER_EMAIL: 'Email giảng viên đã tồn tại trong danh mục.',
  FEATURE_RETIRED: 'Tính năng lịch sử này đã ngừng hỗ trợ và chỉ giữ chế độ chỉ đọc.',
  AUDIT_LOG_IMMUTABLE: 'Nhật ký quản trị là bất biến và không thể sửa hoặc xóa.',
};

/** Internal server-to-PostgREST boundary for M5 administration RPCs. */
export async function moderationRpc<T>(name: `m5_${string}`, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    if (/^PT(400|403|404|409|410|429)$/.test(error.code) && Object.hasOwn(domainErrors, error.message)) {
      throw new AppError(domainErrors[error.message], Number(error.code.slice(2)), error.message);
    }
    console.error('[administration] database operation failed:', name, /^[A-Z0-9]{5,8}$/.test(error.code) ? error.code : 'UNKNOWN');
    throw new AppError('Không thể xử lý yêu cầu quản trị.', 500, 'ADMIN_OPERATION_FAILED');
  }
  return data as T;
}
