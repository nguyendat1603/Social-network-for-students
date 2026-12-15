# Tra cứu lỗi HTTP theo mã ứng dụng

Tra cứu theo mã nguồn `1e677ae`. Xem [hợp đồng chung](../SHARED_CONTRACTS.md) và [trạng thái triển khai](../IMPLEMENTATION_STATUS.md) khi xác định phạm vi nghiệm thu.

Tìm theo mã lỗi trong payload, sau đó mở vị trí phát sinh để kiểm tra điều kiện cụ thể. Danh sách chỉ lấy các lệnh `new AppError` có thông báo, trạng thái và mã viết trực tiếp. Lỗi phát sinh từ ánh xạ RPC, biến hoặc bộ xử lý chung có thể nằm ngoài danh sách. Thông báo là chuỗi trong mã nguồn và có thể được thay đổi trước khi gửi cho client.

## HTTP 400

### `DUPLICATE_SKILL`

- Không nhập trùng kỹ năng trong cùng nhóm. ([academic-profile.service.ts L32](../../backend/src/modules/identity/services/academic-profile.service.ts#L32))

### `IDENTIFYING_HANDLE`

- Không dùng tên thật, mã sinh viên hoặc email làm biệt danh. ([anonymous-handle.service.ts L13](../../backend/src/modules/identity/services/anonymous-handle.service.ts#L13))

### `INVALID_ACTION_TAKEN`

- Hành động chế tài không hợp lệ. ([moderation.validation.ts L251](../../backend/src/modules/moderation/moderation.validation.ts#L251))
- Hành động kiểm duyệt không hợp lệ. ([report-engine.service.ts L339](../../backend/src/modules/moderation/services/report-engine.service.ts#L339))

### `INVALID_AUTO_MOD_ACTION`

- Kiểm duyệt tự động chỉ được phép tạm ẩn nội dung chờ duyệt (AUTO_HIDE). ([moderation.validation.ts L400](../../backend/src/modules/moderation/moderation.validation.ts#L400))

### `INVALID_CONTENT`

- Nội dung quá ngắn. ([feed.service.ts L76](../../backend/src/modules/feed/feed.service.ts#L76))
- Nội dung trống. ([nested-comment.service.ts L53](../../backend/src/modules/feed/services/nested-comment.service.ts#L53))

### `INVALID_EDU_EMAIL_DOMAIN`

- Vui lòng dùng email @hust.edu.vn hoặc @sis.hust.edu.vn. ([identity.validation.ts L12](../../backend/src/modules/identity/identity.validation.ts#L12))

### `INVALID_FACULTY`

- Khoa/viện không có trong danh mục. ([academic-profile.service.ts L30](../../backend/src/modules/identity/services/academic-profile.service.ts#L30))

### `INVALID_MODERATION_ACTION`

- Hành động chế tài không hợp lệ. ([moderation.validation.ts L159](../../backend/src/modules/moderation/moderation.validation.ts#L159))

### `INVALID_OTP`

- Mã hoặc mật khẩu xác minh không hợp lệ, mã đã hết hạn hoặc quá số lần thử. Hãy yêu cầu mã mới. ([identity.service.ts L19](../../backend/src/modules/identity/identity.service.ts#L19))
- Mã đặt lại không hợp lệ, đã hết hạn hoặc quá số lần thử. ([identity.service.ts L202](../../backend/src/modules/identity/identity.service.ts#L202), [identity.service.ts L209](../../backend/src/modules/identity/identity.service.ts#L209))

### `INVALID_REASON`

- Lý do xử lý kỷ luật phải từ 5 đến 1000 ký tự. ([moderation.validation.ts L255](../../backend/src/modules/moderation/moderation.validation.ts#L255))

### `INVALID_REPORT_REASON_CODE`

- Lý do báo cáo vi phạm không hợp lệ. ([moderation.validation.ts L124](../../backend/src/modules/moderation/moderation.validation.ts#L124))
- Lý do lọc hàng đợi không hợp lệ. ([moderation.validation.ts L288](../../backend/src/modules/moderation/moderation.validation.ts#L288))
- Mã lý do cấu hình tự động không hợp lệ. ([moderation.validation.ts L396](../../backend/src/modules/moderation/moderation.validation.ts#L396))

### `INVALID_REPORT_STATUS`

- Trạng thái giải quyết phải là RESOLVED_REMOVED hoặc RESOLVED_DISMISSED. ([moderation.validation.ts L151](../../backend/src/modules/moderation/moderation.validation.ts#L151))
- Trạng thái hàng đợi không hợp lệ. ([moderation.validation.ts L282](../../backend/src/modules/moderation/moderation.validation.ts#L282))

### `INVALID_REPORT_TARGET_TYPE`

- Loại nội dung kiểm duyệt không hợp lệ. ([report-engine.service.ts L213](../../backend/src/modules/moderation/services/report-engine.service.ts#L213))
- Loại nội dung lọc hàng đợi không hợp lệ. ([moderation.validation.ts L285](../../backend/src/modules/moderation/moderation.validation.ts#L285))
- Loại đối tượng bị báo cáo không hợp lệ (chỉ hỗ trợ POST, COMMENT, COURSE_REVIEW, DOCUMENT). ([moderation.validation.ts L108](../../backend/src/modules/moderation/moderation.validation.ts#L108))
- Loại đối tượng bị báo cáo không hợp lệ. ([report-engine.service.ts L90](../../backend/src/modules/moderation/services/report-engine.service.ts#L90))
- Loại đối tượng kiểm duyệt không hợp lệ. ([report-engine.service.ts L185](../../backend/src/modules/moderation/services/report-engine.service.ts#L185))

### `INVALID_RESOURCE_URL`

- Liên kết không hợp lệ. ([pdf-preview.service.ts L11](../../backend/src/modules/resource-hub/services/pdf-preview.service.ts#L11))

### `INVALID_SANCTION_DURATION`

- Chỉ đình chỉ tạm thời mới nhận thời hạn theo ngày. ([moderation.validation.ts L372](../../backend/src/modules/moderation/moderation.validation.ts#L372))
- Thời hạn đình chỉ tạm thời phải là 1, 7 hoặc 30 ngày. ([moderation.validation.ts L224](../../backend/src/modules/moderation/moderation.validation.ts#L224))
- Đình chỉ tạm thời yêu cầu chọn thời hạn 1, 7 hoặc 30 ngày. ([moderation.validation.ts L369](../../backend/src/modules/moderation/moderation.validation.ts#L369), [report-engine.service.ts L73](../../backend/src/modules/moderation/services/report-engine.service.ts#L73))

### `INVALID_SANCTION_TARGET`

- Hãy thực hiện chế tài tài khoản riêng. ([report-engine.service.ts L305](../../backend/src/modules/moderation/services/report-engine.service.ts#L305))
- Thiếu mã tài khoản người dùng cần áp dụng chế tài. ([report-engine.service.ts L327](../../backend/src/modules/moderation/services/report-engine.service.ts#L327))

### `INVALID_TARGET_TYPE`

- Loại đối tượng không hợp lệ. ([moderation.validation.ts L235](../../backend/src/modules/moderation/moderation.validation.ts#L235), [report-engine.service.ts L308](../../backend/src/modules/moderation/services/report-engine.service.ts#L308))

### `MISSING_TARGET_ID`

- Mã đối tượng (targetId) không được để trống. ([moderation.validation.ts L116](../../backend/src/modules/moderation/moderation.validation.ts#L116))
- Mã đối tượng không được để trống. ([moderation.validation.ts L239](../../backend/src/modules/moderation/moderation.validation.ts#L239))

### `VALIDATION_ERROR`

- Cần cung cấp ít nhất một thông tin để cập nhật nhóm ([study-group.validation.ts L175](../../backend/src/modules/study-group/study-group.validation.ts#L175))
- Cần cung cấp ít nhất một trường để cập nhật giảng viên. ([moderation.validation.ts L526](../../backend/src/modules/moderation/moderation.validation.ts#L526))
- Cần cung cấp ít nhất một trường để cập nhật học phần. ([moderation.validation.ts L494](../../backend/src/modules/moderation/moderation.validation.ts#L494))
- Cần cung cấp ít nhất một trường để cập nhật khoa/viện. ([moderation.validation.ts L462](../../backend/src/modules/moderation/moderation.validation.ts#L462))
- Cột trạng thái Kanban không hợp lệ ([study-group.validation.ts L246](../../backend/src/modules/study-group/study-group.validation.ts#L246), [study-group.validation.ts L272](../../backend/src/modules/study-group/study-group.validation.ts#L272))
- Dữ liệu đầu vào không hợp lệ. ([moderation.validation.ts L90](../../backend/src/modules/moderation/moderation.validation.ts#L90))
- Giới hạn trang phải là số nguyên dương. ([moderation.validation.ts L70](../../backend/src/modules/moderation/moderation.validation.ts#L70))
- Hạn hoàn thành (dueDate) phải là ngày giờ ISO-8601 hợp lệ ([study-group.validation.ts L36](../../backend/src/modules/study-group/study-group.validation.ts#L36))
- Học kỳ phải có định dạng YYYY.1, YYYY.2 hoặc YYYY.3 ([study-group.validation.ts L104](../../backend/src/modules/study-group/study-group.validation.ts#L104))
- Loại tin nhắn không hợp lệ (chỉ hỗ trợ TEXT hoặc FILE) ([communication.validation.ts L47](../../backend/src/modules/communication/communication.validation.ts#L47))
- Lý do cập nhật cấu hình không vượt quá 500 ký tự. ([moderation.validation.ts L419](../../backend/src/modules/moderation/moderation.validation.ts#L419))
- Lý do không được vượt quá 1000 ký tự. ([moderation.validation.ts L167](../../backend/src/modules/moderation/moderation.validation.ts#L167))
- Lời giới thiệu / kỹ năng ứng tuyển phải từ 10 ký tự trở lên ([study-group.validation.ts L199](../../backend/src/modules/study-group/study-group.validation.ts#L199))
- Mã người dùng mục tiêu không hợp lệ. ([moderation.validation.ts L259](../../backend/src/modules/moderation/moderation.validation.ts#L259))
- Mô tả báo cáo không được vượt quá 1000 ký tự. ([moderation.validation.ts L132](../../backend/src/modules/moderation/moderation.validation.ts#L132))
- Mục tiêu điểm số không hợp lệ ([study-group.validation.ts L110](../../backend/src/modules/study-group/study-group.validation.ts#L110), [study-group.validation.ts L150](../../backend/src/modules/study-group/study-group.validation.ts#L150))
- Người dùng không được gửi tin nhắn loại SYSTEM ([communication.validation.ts L40](../../backend/src/modules/communication/communication.validation.ts#L40))
- Ngưỡng báo cáo tự động phải là số nguyên từ 1 đến 50. ([moderation.validation.ts L408](../../backend/src/modules/moderation/moderation.validation.ts#L408))
- Nội dung tin nhắn tối đa 5000 ký tự ([communication.validation.ts L65](../../backend/src/modules/communication/communication.validation.ts#L65))
- Phân trang không hợp lệ. ([communication.repository.ts L20](../../backend/src/modules/communication/communication.repository.ts#L20))
- Phạm vi nhật ký không hợp lệ. ([moderation.validation.ts L310](../../backend/src/modules/moderation/moderation.validation.ts#L310))
- Số lượng cần tuyển ở mỗi vị trí phải là số nguyên >= 1 ([study-group.validation.ts L64](../../backend/src/modules/study-group/study-group.validation.ts#L64))
- Số lượng thành viên tối đa phải từ 2 đến 15 ([study-group.validation.ts L113](../../backend/src/modules/study-group/study-group.validation.ts#L113), [study-group.validation.ts L158](../../backend/src/modules/study-group/study-group.validation.ts#L158))
- Số trang không hợp lệ. ([moderation.validation.ts L63](../../backend/src/modules/moderation/moderation.validation.ts#L63))
- Số trang phải là số nguyên dương. ([moderation.validation.ts L61](../../backend/src/modules/moderation/moderation.validation.ts#L61))
- Tham số truy vấn không hợp lệ. ([moderation.validation.ts L52](../../backend/src/modules/moderation/moderation.validation.ts#L52))
- Tham số verified phải là true hoặc false. ([moderation.validation.ts L340](../../backend/src/modules/moderation/moderation.validation.ts#L340))
- Thông tin không hợp lệ. ([campus-rpc.util.ts L17](../../backend/src/common/utils/campus-rpc.util.ts#L17))
- Thông tin yêu cầu không hợp lệ. ([request-input.util.ts L11](../../backend/src/common/utils/request-input.util.ts#L11))
- Thời gian bắt đầu không được lớn hơn thời gian kết thúc. ([moderation.validation.ts L316](../../backend/src/modules/moderation/moderation.validation.ts#L316))
- Tin nhắn loại FILE cần có đường dẫn tệp đính kèm hợp lệ ([communication.validation.ts L77](../../backend/src/modules/communication/communication.validation.ts#L77))
- Tin nhắn mở đầu tối đa 5000 ký tự ([communication.validation.ts L28](../../backend/src/modules/communication/communication.validation.ts#L28))
- Tin nhắn phải có nội dung văn bản hoặc tệp đính kèm ([communication.validation.ts L61](../../backend/src/modules/communication/communication.validation.ts#L61))
- Tiêu đề công việc phải từ 2 đến 200 ký tự ([study-group.validation.ts L243](../../backend/src/modules/study-group/study-group.validation.ts#L243), [study-group.validation.ts L263](../../backend/src/modules/study-group/study-group.validation.ts#L263))
- Trạng thái bật/tắt cấu hình phải là boolean. ([moderation.validation.ts L415](../../backend/src/modules/moderation/moderation.validation.ts#L415))
- Trạng thái duyệt đơn phải là APPROVED hoặc REJECTED ([study-group.validation.ts L225](../../backend/src/modules/study-group/study-group.validation.ts#L225))
- Trạng thái tuyển thành viên không hợp lệ ([study-group.validation.ts L165](../../backend/src/modules/study-group/study-group.validation.ts#L165))
- Trạng thái tài khoản lọc không hợp lệ. ([moderation.validation.ts L345](../../backend/src/modules/moderation/moderation.validation.ts#L345))
- Tên nhóm đồ án phải từ 3 đến 150 ký tự ([study-group.validation.ts L107](../../backend/src/modules/study-group/study-group.validation.ts#L107), [study-group.validation.ts L135](../../backend/src/modules/study-group/study-group.validation.ts#L135))
- Tên tài liệu phải từ 2 đến 200 ký tự ([study-group.validation.ts L314](../../backend/src/modules/study-group/study-group.validation.ts#L314))
- Vai trò tài khoản lọc không hợp lệ. ([moderation.validation.ts L348](../../backend/src/modules/moderation/moderation.validation.ts#L348))
- Vui lòng chọn học phần hợp lệ cho nhóm đồ án ([study-group.validation.ts L90](../../backend/src/modules/study-group/study-group.validation.ts#L90))
- Vui lòng chọn người nhận tin nhắn hợp lệ ([communication.validation.ts L24](../../backend/src/modules/communication/communication.validation.ts#L24))
- Vui lòng chọn thành viên hợp lệ để chuyển quyền Nhóm trưởng ([study-group.validation.ts L184](../../backend/src/modules/study-group/study-group.validation.ts#L184))
- Vui lòng chọn vị trí ứng tuyển trong nhóm ([study-group.validation.ts L196](../../backend/src/modules/study-group/study-group.validation.ts#L196))
- Vui lòng thêm ít nhất 1 vị trí cần tuyển (ví dụ: Backend, Frontend, Embedded) ([study-group.validation.ts L55](../../backend/src/modules/study-group/study-group.validation.ts#L55))
- actorId phải là UUID hợp lệ. ([moderation.validation.ts L313](../../backend/src/modules/moderation/moderation.validation.ts#L313))
- facultyId phải là UUID hợp lệ. ([moderation.validation.ts L433](../../backend/src/modules/moderation/moderation.validation.ts#L433), [moderation.validation.ts L547](../../backend/src/modules/moderation/moderation.validation.ts#L547))
- includeArchived phải là true hoặc false. ([moderation.validation.ts L438](../../backend/src/modules/moderation/moderation.validation.ts#L438))
- Đường dẫn Portfolio / GitHub phải bắt đầu bằng http:// hoặc https:// ([study-group.validation.ts L206](../../backend/src/modules/study-group/study-group.validation.ts#L206))
- Đường dẫn tài liệu phải là URL hợp lệ bắt đầu bằng http:// hoặc https:// ([study-group.validation.ts L318](../../backend/src/modules/study-group/study-group.validation.ts#L318))
- Đường dẫn tệp đính kèm phải bắt đầu bằng http:// hoặc https:// ([communication.validation.ts L69](../../backend/src/modules/communication/communication.validation.ts#L69))
- Định dạng hạn hoàn thành (dueDate) không hợp lệ ([study-group.validation.ts L27](../../backend/src/modules/study-group/study-group.validation.ts#L27))

## HTTP 401

### `INVALID_ACCESS_TOKEN`

- Phiên đăng nhập không hợp lệ hoặc đã hết hạn. ([jwt.util.ts L41](../../backend/src/common/utils/jwt.util.ts#L41))

### `INVALID_CREDENTIALS`

- Email hoặc mật khẩu không chính xác. ([identity.service.ts L20](../../backend/src/modules/identity/identity.service.ts#L20))

### `SESSION_REVOKED`

- Phiên đã hết hạn hoặc bị thu hồi. Vui lòng đăng nhập lại. ([identity.service.ts L21](../../backend/src/modules/identity/identity.service.ts#L21))
- Phiên đăng nhập đã hết hạn hoặc bị thu hồi. ([auth.middleware.ts L25](../../backend/src/common/middlewares/auth.middleware.ts#L25))

### `UNAUTHORIZED`

- Vui lòng đăng nhập để tiếp tục. ([auth.middleware.ts L20](../../backend/src/common/middlewares/auth.middleware.ts#L20))
- Vui lòng đăng nhập. ([karma-privilege.middleware.ts L13](../../backend/src/common/middlewares/karma-privilege.middleware.ts#L13), [role.middleware.ts L8](../../backend/src/common/middlewares/role.middleware.ts#L8), [verified-student.middleware.ts L10](../../backend/src/common/middlewares/verified-student.middleware.ts#L10))

## HTTP 403

### `ACCOUNT_RESTRICTED`

- Tài khoản đang bị đình chỉ hoặc đã bị khóa. ([academic-profile.service.ts L7](../../backend/src/modules/identity/services/academic-profile.service.ts#L7), [privilege-unlock.service.ts L33](../../backend/src/modules/moderation/services/privilege-unlock.service.ts#L33))

### `DEMO_MODE_LOOPBACK_ONLY`

- Chế độ demo xác thực chỉ cho phép truy cập từ máy cục bộ (loopback). ([identity.routes.ts L25](../../backend/src/modules/identity/identity.routes.ts#L25))

### `FORBIDDEN_ROLE`

- Bạn không có quyền truy cập chức năng này. ([role.middleware.ts L14](../../backend/src/common/middlewares/role.middleware.ts#L14))
- Chỉ quản trị viên có quyền khóa tài khoản vĩnh viễn. ([moderation.controller.ts L139](../../backend/src/modules/moderation/moderation.controller.ts#L139))

### `INVALID_SESSION_ORIGIN`

- Nguồn yêu cầu phiên không hợp lệ. ([identity.routes.ts L34](../../backend/src/modules/identity/identity.routes.ts#L34))

### `SELF_SANCTION_FORBIDDEN`

- Không thể tự áp dụng chế tài lên chính tài khoản của bạn. ([moderation.controller.ts L142](../../backend/src/modules/moderation/moderation.controller.ts#L142))

### `VERIFIED_STUDENT_REQUIRED`

- Chỉ sinh viên đã xác minh email HUST mới có thể thực hiện thao tác này. ([privilege-unlock.service.ts L36](../../backend/src/modules/moderation/services/privilege-unlock.service.ts#L36))
- Vui lòng xác minh email sinh viên HUST để sử dụng tính năng này. ([verified-student.middleware.ts L16](../../backend/src/common/middlewares/verified-student.middleware.ts#L16))

## HTTP 404

### `ACADEMIC_PROFILE_NOT_FOUND`

- Không tìm thấy hồ sơ học thuật. ([academic-profile.service.ts L6](../../backend/src/modules/identity/services/academic-profile.service.ts#L6))

### `COURSE_NOT_FOUND`

- Không tìm thấy học phần. ([course-review.service.ts L16](../../backend/src/modules/course-review/course-review.service.ts#L16))

### `POST_NOT_FOUND`

- Không tìm thấy bài viết. ([feed.repository.ts L110](../../backend/src/modules/feed/feed.repository.ts#L110), [feed.service.ts L55](../../backend/src/modules/feed/feed.service.ts#L55))

## HTTP 409

### `CONTENT_ALREADY_REMOVED`

- Nội dung đã bị gỡ trước đó. ([report-engine.service.ts L226](../../backend/src/modules/moderation/services/report-engine.service.ts#L226))
- Nội dung đã bị gỡ. ([report-engine.service.ts L319](../../backend/src/modules/moderation/services/report-engine.service.ts#L319))

### `DUPLICATE_STUDENT_CODE`

- Mã số sinh viên đã được sử dụng. ([academic-profile.service.ts L29](../../backend/src/modules/identity/services/academic-profile.service.ts#L29))

### `FACULTY_ARCHIVED`

- Khoa/viện này đã được lưu trữ, không thể chọn mới. ([academic-profile.service.ts L31](../../backend/src/modules/identity/services/academic-profile.service.ts#L31))

### `HANDLE_UNAVAILABLE`

- Biệt danh không khả dụng. ([anonymous-handle.service.ts L14](../../backend/src/modules/identity/services/anonymous-handle.service.ts#L14))

## HTTP 410

### `FEATURE_RETIRED`

- Chỉ có thể bác bỏ/lưu lịch sử báo cáo của tính năng đã ngừng. ([report-engine.service.ts L167](../../backend/src/modules/moderation/services/report-engine.service.ts#L167))
- Cấu hình lịch sử của tính năng đã ngừng là chỉ đọc. ([moderation.validation.ts L393](../../backend/src/modules/moderation/moderation.validation.ts#L393))
- Không nhận báo cáo mới cho Marketplace hoặc Housing. ([moderation.validation.ts L104](../../backend/src/modules/moderation/moderation.validation.ts#L104), [report-engine.service.ts L87](../../backend/src/modules/moderation/services/report-engine.service.ts#L87))
- Nội dung cũ chỉ được lưu lịch sử hoặc bác bỏ báo cáo. ([moderation.validation.ts L231](../../backend/src/modules/moderation/moderation.validation.ts#L231))
- Tính năng tính lại điểm Karma hàng loạt đã được vô hiệu hóa để bảo toàn số dư sổ cái. ([academic-karma.service.ts L103](../../backend/src/modules/moderation/services/academic-karma.service.ts#L103))
- Tính năng tính lại điểm Karma lịch sử đã được vô hiệu hóa để bảo toàn số dư sổ cái. ([academic-karma.service.ts L95](../../backend/src/modules/moderation/services/academic-karma.service.ts#L95))
- Tính năng đã ngừng hỗ trợ. ([report-engine.service.ts L210](../../backend/src/modules/moderation/services/report-engine.service.ts#L210), [report-engine.service.ts L300](../../backend/src/modules/moderation/services/report-engine.service.ts#L300))

## HTTP 429

### `HANDLE_COOLDOWN`

- Chỉ đổi biệt danh ẩn danh mỗi 30 ngày. ([anonymous-handle.service.ts L12](../../backend/src/modules/identity/services/anonymous-handle.service.ts#L12))

### `IDENTITY_RATE_LIMIT`

- Bạn thao tác quá nhanh. Vui lòng thử lại sau. ([identity.service.ts L28](../../backend/src/modules/identity/identity.service.ts#L28))

## HTTP 500

### `ADMIN_OPERATION_FAILED`

- Không thể xử lý yêu cầu quản trị. ([moderation.rpc.ts L59](../../backend/src/modules/moderation/moderation.rpc.ts#L59))

### `DB_ERROR`

- Không thể xử lý yêu cầu. ([campus-rpc.util.ts L18](../../backend/src/common/utils/campus-rpc.util.ts#L18))

### `REACTION_DELETE_ERROR`

- Không thể gỡ cảm xúc bài viết. ([feed.repository.ts L138](../../backend/src/modules/feed/feed.repository.ts#L138))

### `REACTION_FETCH_ERROR`

- Không thể cập nhật cảm xúc bài viết. ([feed.repository.ts L128](../../backend/src/modules/feed/feed.repository.ts#L128))

### `REACTION_INSERT_ERROR`

- Không thể thả cảm xúc bài viết. ([feed.repository.ts L151](../../backend/src/modules/feed/feed.repository.ts#L151))

### `REACTION_POST_CHECK_ERROR`

- Không thể kiểm tra bài viết. ([feed.repository.ts L107](../../backend/src/modules/feed/feed.repository.ts#L107))

### `REACTION_UPDATE_ERROR`

- Không thể đổi cảm xúc bài viết. ([feed.repository.ts L145](../../backend/src/modules/feed/feed.repository.ts#L145))

## HTTP 501

### `SSO_NOT_CONFIGURED`

- SSO chưa được cấu hình. Vui lòng đăng nhập bằng email trường. ([identity.routes.ts L89](../../backend/src/modules/identity/identity.routes.ts#L89))

## HTTP 503

### `AUTH_UNAVAILABLE`

- Dịch vụ đăng nhập chưa được cấu hình. ([jwt.util.ts L20](../../backend/src/common/utils/jwt.util.ts#L20))
- Dịch vụ định danh chưa được cấu hình. ([otp.util.ts L10](../../backend/src/common/utils/otp.util.ts#L10))

### `CATALOG_UNAVAILABLE`

- Không tải được danh mục học thuật. ([identity.repository.ts L44](../../backend/src/modules/identity/identity.repository.ts#L44))

### `IDENTITY_UNAVAILABLE`

- Dịch vụ định danh chưa được cấu hình. ([identity.repository.ts L11](../../backend/src/modules/identity/identity.repository.ts#L11))
- Dịch vụ định danh tạm thời không khả dụng. ([identity.repository.ts L18](../../backend/src/modules/identity/identity.repository.ts#L18), [identity.repository.ts L73](../../backend/src/modules/identity/identity.repository.ts#L73), [identity.repository.ts L84](../../backend/src/modules/identity/identity.repository.ts#L84), [identity.repository.ts L94](../../backend/src/modules/identity/identity.repository.ts#L94), [identity.repository.ts L108](../../backend/src/modules/identity/identity.repository.ts#L108), [identity.repository.ts L119](../../backend/src/modules/identity/identity.repository.ts#L119))

### `MAIL_UNAVAILABLE`

- Dịch vụ gửi email chưa được cấu hình. Vui lòng thử lại sau. ([mail.config.ts L43](../../backend/src/config/mail.config.ts#L43), [mail.config.ts L50](../../backend/src/config/mail.config.ts#L50))
- Dịch vụ gửi email đang bận. Vui lòng thử lại sau. ([identity.service.ts L134](../../backend/src/modules/identity/identity.service.ts#L134))

### `REACTIONS_NOT_MIGRATED`

- Bảng post_reactions chưa được khởi tạo trên database. Vui lòng chạy migration 202612131900_add_post_reactions.sql. ([feed.repository.ts L122](../../backend/src/modules/feed/feed.repository.ts#L122))
