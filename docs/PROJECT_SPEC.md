# Đặc tả sản phẩm chính thức — Campus Social

**Hiệu lực: baseline chuẩn bị 09/12/2026.** Tài liệu này thay thế yêu cầu tám module cũ. Phân công tại [TEAM_ASSIGNMENT](TEAM_ASSIGNMENT.md), interface tại [SHARED_CONTRACTS](SHARED_CONTRACTS.md), **triển khai thực tế** tại [IMPLEMENTATION_STATUS](IMPLEMENTATION_STATUS.md).

## Mục tiêu

Mạng xã hội học thuật lấy học phần làm trung tâm cho sinh viên **HUST**: trao đổi kiến thức, hỏi đáp, chia sẻ tài nguyên, nhóm học, review và cộng đồng đáng tin cậy. Đồ án quy mô năm sinh viên, hai developer thực hiện; không phải LMS, marketplace hay nền tảng enterprise.

Các mục sau là **yêu cầu phải hoàn thiện**, không phải tuyên bố đã triển khai.

## M1 — Identity & Student Profile (Dev 1)

| ID | Nhóm tính năng |
| --- | --- |
| M1.1 | Đăng ký email sinh viên HUST và xác minh OTP |
| M1.2 | Đăng nhập, đăng xuất và vòng đời phiên JWT |
| M1.3 | Phục hồi mật khẩu |
| M1.4 | Hồ sơ sinh viên/học thuật và kỹ năng |
| M1.5 | Danh tính ẩn danh có kiểm soát, không lộ liên kết với danh tính thật |
| M1.6 | Vai trò tài khoản và authorization phía server |

Ban đầu dùng `hust.edu.vn`/`sis.hust.edu.vn` theo whitelist chính xác, không bắt SSO. OTP xác minh quyền kiểm soát hộp thư, không xác nhận enrollment. Hồ sơ học thuật là tự khai. Unverified chỉ đọc public academic content và thao tác own account/verification được contract cho phép. Email đăng nhập, MSSV, lớp và liên kết biệt danh chỉ dành cho chủ sở hữu.

## M2 — Academic Community (Dev 1)

| ID | Nhóm tính năng |
| --- | --- |
| M2.1 | Feed campus/khoa/học phần |
| M2.2 | Tạo, sửa, gỡ bài cá nhân |
| M2.3 | Bình luận và trả lời lồng |
| M2.4 | Bình chọn nội dung |
| M2.5 | Câu hỏi học thuật và accepted answer |
| M2.6 | Tìm kiếm và bộ lọc |
| M2.7 | Theo dõi học phần |
| M2.8 | Review môn và chia sẻ kinh nghiệm học tập |

Toàn bộ Q&A thuộc M2, kể cả forum kỹ thuật nằm trong `course-review`. Giữ implementation review và năm tiêu chí hiện có; không cần enrollment/SSO để mở rộng thành LMS.

## M3 — Academic Resource Hub (Dev 2)

| ID | Nhóm tính năng |
| --- | --- |
| M3.1 | Phân loại theo khoa, môn, học kỳ, loại tài liệu |
| M3.2 | Chia sẻ URL tài liệu; upload PDF chỉ tùy chọn được duyệt sau |
| M3.3 | Tìm kiếm/lọc tài nguyên |
| M3.4 | Preview và download theo URL |
| M3.5 | Bình chọn tài nguyên |
| M3.6 | Quản lý tài nguyên do mình đăng |

**URL-first đủ cho bản đầu**, không quota theo Karma, không giả metadata/hash URL là kiểm tra bytes/chống trùng nội dung. Nêu rõ quyền của file ngoài thuộc host bên ngoài.

## M4 — Study Groups & Collaboration (Dev 2)

| ID | Nhóm tính năng |
| --- | --- |
| M4.1 | Tìm và khám phá nhóm học |
| M4.2 | Tạo/quản lý nhóm và tin tuyển |
| M4.3 | Ứng tuyển và duyệt/từ chối |
| M4.4 | Membership/roles, rời nhóm, loại thành viên và chuyển LEAD có kiểm soát |
| M4.5 | Giao task, deadline, Kanban cơ bản |
| M4.6 | Chia sẻ tài liệu nhóm; metadata chỉ member được đọc |
| M4.7 | Direct messaging và group chat cơ bản qua REST |

Capacity tính cả trưởng nhóm; chỉ member vào workspace, assignee phải member, LEAD quản lý thành viên. Khi rời/loại phải đồng bộ quyền chat và metadata. **File URL ngoài không được hứa kín hoặc thu hồi access**. Poll/refresh đủ; không bắt deadline scheduler.

## M5 — Administration & Moderation (Dev 1)

| ID | Nhóm tính năng |
| --- | --- |
| M5.1 | Báo cáo nội dung học thuật |
| M5.2 | Kiểm duyệt, ẩn, khôi phục và gỡ nội dung |
| M5.3 | Quản trị user, cảnh báo, đình chỉ và khôi phục |
| M5.4 | Quản trị catalog khoa/môn/giảng viên đang được review dùng |
| M5.5 | Audit log quản trị |
| M5.6 | Academic Karma đơn giản ghi nhận đóng góp |

Ưu tiên soft removal, giữ lịch sử. Suspension phải có hiệu lực tại login/refresh/authenticated requests. Phân quyền ADMIN/MODERATOR theo contract; Karma không cấp quyền học tập hay đặc quyền nhóm.

### M5-D10 — UX and shared integration

- Preserve Campus Social UX v2.
- Complete the existing administration area with reports/moderation, user administration, academic catalog, audit history, and automatic moderation settings.
- Reuse the current shell, design system, components, and shared API client.
- Provide appropriate loading, empty, error, validation, confirmation, pagination, and responsive states.
- Keep student-facing reporting and Karma workflows consistent with the application.
- Send appropriate sanction or moderation notifications through the existing notification provider if supported by its contract.
- Notifications must not leak anonymous identities.
- Notification delivery failures must not result in false delivery claims.
- Do not build another notification provider or redesign the entire administration platform.

## Shared capabilities

- Notifications (Dev 2); auth/privacy/status/API client (Dev 1).
- Application shell, responsive UX v2 và course-centered navigation (Dev 1); cả hai dùng cùng component/tokens, năm tab: Thảo luận / Hỏi đáp / Tài liệu / Nhóm học / Đánh giá.
- API envelope/error/validation, schema/migrations và integration/security testing.
- Demo sample cô lập/read-only, production preview được phép nhưng không là phiên thật.

## Ngoài phạm vi

Marketplace/Housing đã gỡ khỏi ứng dụng; giữ schema/lịch sử theo [retirement](MARKETPLACE_RETIREMENT.md). Không SSO bắt buộc, OCR/AI, payments, video, typing/presence/WebSocket/Redis, advanced PM, complex Karma privileges, Saved posts hay mô hình marketplace/LMS/enterprise mới. Không đổi thư mục chỉ để đánh số M1–M5.

Nghiệm thu theo [ACCEPTANCE_CHECKLIST](ACCEPTANCE_CHECKLIST.md), không chỉ số endpoint hay build thành công.
