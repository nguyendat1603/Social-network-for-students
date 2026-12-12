# M5 — Thiết lập và nghiệm thu local

Dev 1; phạm vi tại [PROJECT_SPEC](PROJECT_SPEC.md), contract tại [SHARED_CONTRACTS](SHARED_CONTRACTS.md). **M5: Development implemented — Pending final acceptance.** Toàn bộ 6 nhóm tính năng M5.1–M5.6 đã triển khai và kiểm thử tự động trên môi trường PostgreSQL/Chrome cô lập local; tài liệu này phục vụ tái dựng nhanh và nghiệm thu ở giai đoạn tích hợp cuối. Đây là môi trường **phát triển cô lập**, không dùng cấu hình Supabase, không thay nghiệm thu của owner.

## Chạy trên Windows

Yêu cầu: Node 22, PostgreSQL 18 (mặc định `C:\Program Files\PostgreSQL\18\bin`, có thể đặt `M5_TEST_PG_BIN`), npm dependencies hai package. Chrome dùng cho E2E, không cần để chạy ứng dụng. Các port local cần trống: `55486`, `4000`, `5173` (và `55487`/`55488` khi chạy kiểm tra migration fresh/upgrade). Từ root repo:

```powershell
# Terminal 1. Chỉ dùng flag bỏ extension cho fixture Windows khi DLL native bị chặn.
$env:M5_TEST_SKIP_NATIVE_EXTENSIONS='1'
node backend/tests/integration/m5-fixture.cjs db
node backend/tests/integration/m5-local.cjs seed
node backend/tests/integration/m5-local.cjs

# Terminal 2.
$env:VITE_API_BASE_URL='http://localhost:4000/api/v1'
npm.cmd --prefix frontend run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Mở **http://localhost:5173/login**. Kiểm `http://127.0.0.1:4000/api/v1/health` có header `X-Campus-Environment: m5-local-loopback`. Không dùng `npm run dev` hoặc `dev:backend` cho lane này. Dùng `localhost` cho cả FE và API trên trình duyệt để giữ cookie same-site. Setup không đọc `.env` backend; mật khẩu DB ngẫu nhiên và khóa phiên nằm riêng trong thư mục fixture tạm.

| Tài khoản tổng hợp | Vai trò | Email đăng nhập |
| --- | --- | --- |
| Sinh viên 1 | `VERIFIED_STUDENT` | `m5-local-student1@sis.hust.edu.vn` |
| Sinh viên 2 | `VERIFIED_STUDENT` | `m5-local-student2@sis.hust.edu.vn` |
| Sinh viên 3 | `VERIFIED_STUDENT` | `m5-local-student3@sis.hust.edu.vn` |
| Chưa xác minh | `UNVERIFIED_USER` | `m5-local-unverified@sis.hust.edu.vn` |
| Kiểm duyệt viên | `MODERATOR` | `m5-local-mod@sis.hust.edu.vn` |
| Quản trị viên 1 | `ADMIN` | `m5-local-admin@sis.hust.edu.vn` |
| Quản trị viên 2 | `ADMIN` | `m5-local-admin2@sis.hust.edu.vn` |

Mật khẩu **chỉ dùng cho các tài khoản tổng hợp local**: `Campus-M5-Local-Only!42`. Không sử dụng tài khoản/mật khẩu này trên môi trường shared.

Tắt bằng **Ctrl+C** ở hai terminal rồi chạy `node backend/tests/integration/m5-fixture.cjs stop`.

## Sáu ca nghiệm thu thủ công

| Nhóm | Thao tác và kết quả mong đợi |
| --- | --- |
| M5.1 | Sinh viên 2 báo cáo nội dung học thuật đang `PUBLISHED` qua modal; tài khoản chưa xác minh bị chặn; gửi trùng nhận `409`; gửi liên tiếp vượt ngưỡng nhận `429`; mọi báo cáo Marketplace/`SCAM_HOUSING` bị từ chối `410`. |
| M5.2 | `MODERATOR`/`ADMIN` xem hàng đợi gom nhóm phân trang (`meta.total` theo nhóm), không lộ danh tính thật của bài/bình luận/review ẩn danh; truy vết ẩn danh yêu cầu lý do `>= 10` ký tự, ghi nhật ký bất biến và tự xóa khỏi màn hình khi đóng; tạm ẩn/khôi phục/gỡ mềm giữ đúng invariant M2, chuyển trạng thái `DOCUMENT` đúng enum `PUBLISHED`/`HIDDEN_PENDING_REVIEW`/`DELETED`, trừ `-20` Karma tối đa một lần. `MODERATOR` xem cấu hình auto-hide chỉ đọc; `ADMIN` sửa ngưỡng `1..50` có audit. |
| M5.3 | `MODERATOR` cảnh cáo/đình chỉ tạm (`1`/`7`/`30` ngày)/khôi phục sinh viên thường, bị chặn khóa vĩnh viễn và bị chặn thao tác lên nhân sự; tài khoản bị `SUSPENDED`/`BANNED` bị thu hồi phiên tức thì; khôi phục (hoặc tự hết hạn tạm đình chỉ) không hồi sinh phiên cũ; `ADMIN` không thể tự chế tài hoặc đình chỉ `ADMIN` hoạt động cuối cùng. |
| M5.4 | Chỉ `ADMIN` thấy và truy cập tab Danh mục học thuật; tạo/sửa/lưu trữ/khôi phục khoa, học phần, giảng viên; kiểm tra trùng mã không phân biệt hoa thường, ràng buộc cha/con khi lưu trữ khoa đang có môn/giảng viên hoạt động hoặc khôi phục môn thuộc khoa đang lưu trữ; bài viết/review/follow lịch sử vẫn đọc được nhưng tạo mới bị chặn. |
| M5.5 | Nhật ký quản trị hiển thị đầy đủ các hành động kiểm duyệt, chế tài, truy vết, cấu hình và danh mục; `MODERATOR` chỉ thấy phạm vi kiểm duyệt/chế tài/truy vết; `ADMIN` thấy toàn bộ; lọc phạm vi/mục tiêu/hành động/ngày hoạt động đúng; không lộ danh tính tác giả ẩn danh; không thể sửa/xóa bản ghi ở DB. |
| M5.6 | Trang `/karma` hiển thị tổng điểm, lịch sử phân trang và bảng vinh danh theo khoa; không giới hạn lượt tải tài liệu hay đặc quyền tạo nhóm theo điểm; không tự động tính lại Karma lịch sử (`410 FEATURE_RETIRED`); hiển thị tốt trên mobile `390px` không tràn ngang. |

## Chạy kiểm thử tự động

```powershell
# 1. Kiểm tra migration sạch và nâng cấp dữ liệu legacy trên cluster tạm độc lập
$env:M5_TEST_SKIP_NATIVE_EXTENSIONS='1'
node backend/tests/integration/m5-fixture.cjs db --fresh-check
node backend/tests/integration/m5-fixture.cjs cleanup --fresh-check
node backend/tests/integration/m5-fixture.cjs db --upgrade-check
node backend/tests/integration/m5-fixture.cjs cleanup --upgrade-check

# 2. Tích hợp PostgreSQL kết hợp M1 + M2 + M5 trên fixture 55486 (30/30)
node backend/tests/integration/m5-fixture.cjs db
$env:M1_ALLOW_ISOLATED_TEST='1'; $env:M1_USE_M5_FIXTURE='1'
$env:M2_ALLOW_ISOLATED_TEST='1'; $env:M2_USE_M5_FIXTURE='1'
$env:M5_ALLOW_ISOLATED_TEST='1'
node --test backend/tests/integration/m1-postgres.test.cjs backend/tests/integration/m2-postgres.test.cjs backend/tests/integration/m5-postgres.test.cjs

# 3. Chrome E2E thật (cần Express m5-local.cjs trên 4000 và Vite trên 5173)
node frontend/tests/campus-shell.browser.cjs http://localhost:5173 m5-local-e2e

# 4. Tắt cluster fixture
node backend/tests/integration/m5-fixture.cjs stop
```

Adapter `psql` chỉ dùng trong kiểm thử local và **không chứng minh PostgREST schema cache hay RLS/grants trên Supabase shared**.

## Rollout đề xuất (chưa thực hiện trên shared)

1. Xác minh dự án đích, bản backup khôi phục được và chạy preflight chỉ đọc kiểm tra trùng lặp không phân biệt hoa thường/khoảng trắng trên `faculties.code`, `courses.code` và `lecturers.email` trước khi tạo unique indexes `m5_*_uq`.
2. Thứ tự áp dụng trên môi trường mới: SQL `01..08` → `202612090900_dev1_m1_identity.sql` → `202612111000_dev1_m2_community.sql` → `202612112300_dev1_m5_administration.sql`. Trên môi trường nâng cấp: chỉ chạy các migration còn thiếu theo đúng thứ tự; không seed hoặc reset.
3. M5 chỉ thay đổi theo hướng additive: thêm cột chế tài trên `users`, cột lưu trữ mềm trên bảng catalog, ràng buộc ngưỡng `auto_mod_settings`, bảng nhật ký bất biến `m5_admin_audit_logs` (kèm backfill không phá hủy từ `moderation_actions`), trigger chống sửa/xóa audit và các RPC `m5_*`. Không sửa/xóa dữ liệu lịch sử hay bảng SQL06.
4. Sau migration: kiểm PostgREST schema cache, xác minh grants/RLS live (cân nhắc giới hạn quyền đọc cột `archived_by`/`archive_reason` nếu bảng catalog còn mở `SELECT` trực tiếp cho `anon`/`authenticated`), chạy smoke kiểm quyền và phối hợp Dev 2 cho nút báo cáo tài liệu M3, `m5_assert_active_catalog`, `notifications.reference_url` và bỏ thưởng task cũ.
5. Nếu lỗi trước `COMMIT`: toàn bộ transaction tự rollback. Nếu cần xử lý sau `COMMIT`: dùng forward fix hoặc khôi phục từ bản backup đã duyệt, không xóa `m5_admin_audit_logs` hoặc mở lại raw grants.
