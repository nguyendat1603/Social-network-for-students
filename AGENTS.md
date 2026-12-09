# Quy tắc repository cho coding agents

## Đọc trước khi sửa

Đọc `README.md`, `docs/PROJECT_SPEC.md`, `docs/TEAM_ASSIGNMENT.md`, `docs/SHARED_CONTRACTS.md`, `docs/IMPLEMENTATION_STATUS.md`, rồi checklist nghiệm thu. Các tài liệu cũ tám module, `.agent/skills`, `skill.md`, `corefunction.txt` và style School chỉ là lịch sử; **không được ghi đè scope/ownership/UX v2 chính thức**.

Xác định task thuộc Dev 1 hay Dev 2 trước khi làm:
- **Dev 1: M1/M2/M5**; identity/feed/course-review/moderation, auth/privacy/catalog/Karma, API client/shell/router/nav.
- **Dev 2: M3/M4**; resource-hub/study-group/communication, file metadata/access, DM/group chat/notifications.
- Mỗi người làm full-stack, migrations có version và tests cho phần mình; không cùng xây hai bản shared service.

## Cách thực thi

1. Kiểm tra branch/HEAD/status; bảo toàn mọi thay đổi có sẵn. Tách yêu cầu khỏi hiện trạng trong status.
2. Giữ thư mục kỹ thuật hiện tại, UX v2 và năm tab học phần; không redesign/refactor ngoài task, không khôi phục Marketplace.
3. Theo contract hiện hành; interface target được ghi rõ trong SHARED_CONTRACTS. Không tự đổi API/shared schema. Với dependency chưa xong, dùng mock/adapter **trong test**, không cấp quyền giả hoặc giả thành công ở runtime.
4. Tự triển khai → test → debug → chạy lại cho phạm vi được giao. Không tuyên bố hoàn tất chỉ từ build/page/endpoint/demo. Báo đúng giới hạn DB/browser/negative/security/concurrency chưa kiểm.
5. Chỉ owner sửa shared file/service; đề xuất patch cho owner khi cần đổi ngoài phạm vi. Tích hợp phải giữ DTO tương thích, aliases và historical records.
6. Cập nhật trạng thái/checklist khi hành vi thay đổi, ghi command/result thực tế và lỗi còn lại.

## An toàn

- Không lộ env, key, token hoặc dữ liệu thật; service-role chỉ server. Không dùng DB chưa định danh hoặc production cho test ghi. Không tự chạy seed/migration/destructive SQL.
- Không xóa historical messages/notifications/reports/actions/ledger hoặc schema Marketplace. Soft removal là yêu cầu đích, không tự coi code cũ `.delete()` đã phù hợp.
- Demo chỉ fixtures/read-only, không authentication/authorization thật. Backend phải kiểm user/status/verified/owner/member/participant/admin.
- **Không commit, push, merge, rebase, reset, force, tạo/xóa branch hoặc thao tác phá hủy tự chủ** nếu task không cho phép cụ thể. Không tự stash/discard thay đổi người khác; không stage `locals/`, `.env`, build artifacts hay `.gitignore` cá nhân.

## Validation

`npm --prefix frontend run typecheck`, `npm --prefix backend run typecheck`, hai build, `npm run test:baseline`, `git diff --check`; thêm test module/authorization/integration theo task. Browser fixture chỉ kiểm UI; test DB thật cần staging được duyệt riêng. Xem `docs/ACCEPTANCE_CHECKLIST.md`.
