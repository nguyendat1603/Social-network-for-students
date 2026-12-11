# M2 — Thiết lập và nghiệm thu local

Dev 1; phạm vi tại [PROJECT_SPEC](PROJECT_SPEC.md), contract tại [SHARED_CONTRACTS](SHARED_CONTRACTS.md). **M2: Development implemented — Pending final acceptance.** Owner đã chấp thuận báo cáo phát triển cùng kiến trúc M2 và quyết định hoãn nghiệm thu thủ công M1/M2 đến giai đoạn tích hợp cuối; giữ sẵn hướng dẫn này để tái dựng nhanh khi nghiệm thu. Đây là môi trường **phát triển cô lập**, không dùng cấu hình Supabase, không thay nghiệm thu của owner.

## Chạy trên Windows

Yêu cầu: Node 22, PostgreSQL 18 (mặc định `C:\Program Files\PostgreSQL\18\bin`, có thể đặt `M2_TEST_PG_BIN`), npm dependencies hai package. Chrome dùng cho E2E, không cần để chạy ứng dụng. Các port local cần trống: `55482`, `4000`, `5173`. Từ root repo:

```powershell
# Terminal 1. Chỉ dùng flag bỏ extension cho fixture Windows khi DLL native bị chặn.
$env:M2_TEST_SKIP_NATIVE_EXTENSIONS='1'
node backend/tests/integration/m2-fixture.cjs db
node backend/tests/integration/m2-local.cjs seed
node backend/tests/integration/m2-local.cjs

# Terminal 2.
$env:VITE_API_BASE_URL='http://localhost:4000/api/v1'
npm.cmd --prefix frontend run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Mở **http://localhost:5173/login**. Kiểm `http://localhost:4000/api/v1/health` trên trình duyệt (hoặc `http://127.0.0.1:4000/api/v1/health` nếu kiểm bằng PowerShell để tránh IPv6 `::1`) có header `X-Campus-Environment: m2-local-loopback`. Không dùng `npm run dev` hoặc `dev:backend` cho lane này. Chỉ dùng `localhost` cho cả FE/API để trình duyệt giữ được cookie đúng origin/same-site. Server chỉ lắng nghe loopback, đăng nhập tài khoản tổng hợp đã tạo; không đăng ký email thật, không gửi OTP ra ngoài. Setup không đọc `.env` backend; mật khẩu DB ngẫu nhiên và khóa test nằm riêng trong thư mục fixture, không cần đọc/copy.

| Người dùng tổng hợp | Email đăng nhập |
| --- | --- |
| A — sinh viên verified | `m2-local-a@sis.hust.edu.vn` |
| B — sinh viên verified | `m2-local-b@sis.hust.edu.vn` |
| Chưa xác minh | `m2-local-unverified@sis.hust.edu.vn` |
| Kiểm duyệt viên verified | `m2-local-staff@sis.hust.edu.vn` |

Mật khẩu **chỉ của bốn tài khoản synthetic local**: `Campus-M2-Local-Only!42`. Dùng hai profile Chrome độc lập hoặc một cửa sổ thường + một cửa sổ ẩn danh để giữ hai phiên; hoặc đăng xuất rồi đăng nhập tài khoản khác, không cần OTP. Không dùng tài khoản/mật khẩu này trên shared. `IT2990` (Thiết kế phần mềm), `MI2990` (Toán rời rạc); bài “M2 Local — Thảo luận chung” gắn hai môn; câu hỏi “M2 Local — Câu hỏi về kiểm thử” là bài ẩn danh của A.

Tắt bằng **Ctrl+C** ở cả hai terminal rồi chạy `node backend/tests/integration/m2-fixture.cjs stop`. Không xóa dữ liệu sau khi tắt; lệnh `db` khởi động lại cluster đã có, lệnh `seed` không nhân bản sample. Nếu sample đã gỡ, tạo bài mới để tiếp tục; seed không hồi sinh bài. Nếu setup dừng ở trạng thái một phần, không trỏ sang một DB khác hoặc chạy lại migration trên dữ liệu chưa xác minh.

## Tám ca nghiệm thu thủ công

| Nhóm | Thao tác và kết quả mong đợi |
| --- | --- |
| M2.1 | A ở Bản tin đăng Thảo luận với thẻ `IT2990`, `MI2990`. Cùng một URL/ID xuất hiện trong Toàn trường và tại tab Thảo luận hai môn. Đăng một bài Khoa/Viện; B vẫn đọc/tham gia được. Q&A chỉ hiện Câu hỏi; 5 tab giữ đúng mã. |
| M2.2 | A mở chi tiết bài ẩn danh của mình: Sửa tiêu đề/nội dung/thẻ/URL, không sửa scope/loại/ẩn danh. B không thấy nút Sửa/Gỡ. Sau khi chạy hết M2.3–5, A gỡ bài có bình luận; B tải lại không còn thấy bài. |
| M2.3 | B bình luận, A trả lời, B trả lời lồng. Tăng đếm cho mọi node hiển thị. Xem ca ẩn cả nhánh/khôi phục và cấm tương tác trong suite SQL/HTTP; lane local không phải môi trường quản trị M5 hoàn chỉnh. |
| M2.4 | B Upvote → Hữu ích → bấm Hữu ích lần nữa để hủy; tải lại giữa các bước, đối chiếu nút đang chọn và đếm. A không tự vote bài của mình. |
| M2.5 | B viết hai câu trả lời gốc, A chọn câu 1, đổi sang câu 2, rồi bỏ chọn; tối đa một badge. Thử trả lời của A hoặc reply lồng: không hiện nút chọn. Nếu câu đã chọn bị ẩn, load lại thấy chưa giải quyết; khôi phục chỉ hiện lại nội dung. |
| M2.6 | Tìm từ trong tiêu đề/nội dung, bộ lọc câu hỏi đã/chưa giải quyết và thứ tự. Thử `.../feed/course?code=ZZ9999` và `?code=`: lỗi, không mở rộng toàn hệ thống. Khi có >20 kết quả, Tải thêm không lặp bản ghi cùng ID. |
| M2.7 | A theo dõi môn ngay tại Thảo luận; mục riêng trên `/courses` có link. Tải lại/đăng nhập lại vẫn còn. B không thấy danh sách của A. Bỏ theo dõi và tải lại để xác minh. |
| M2.8 | Review `IT2990` với đủ 5 điểm, học kỳ chưa dùng, có thể chọn giảng viên và lời khuyên. A để ẩn danh; B bỏ chọn để hiện tên. Xem số lượng và năm điểm trung bình riêng. Gửi lại cùng bộ khóa nhận 409; ca aggregate ẩn/khôi phục/gỡ có trong suite SQL/HTTP. |

Tài khoản chưa xác minh vẫn đọc công khai; không gửi bài/comment/review/vote/follow. Demo chỉ đọc, không có phiên backend.

## Chạy kiểm thử

```powershell
# Sau khi dựng fixture, không yêu cầu chạy Express/Vite cho suite Node:
$env:M1_ALLOW_ISOLATED_TEST='1'
$env:M1_USE_M2_FIXTURE='1'
$env:M2_ALLOW_ISOLATED_TEST='1'
node --test backend/tests/integration/m1-postgres.test.cjs backend/tests/integration/m2-postgres.test.cjs

# Cần Express và Vite theo hướng dẫn trên. Hai Chrome context, không intercept HTTP.
node frontend/tests/campus-shell.browser.cjs http://localhost:5173 m2-local-e2e

# Opt-in cài sạch trên cluster/port độc lập 55483, sau đó tắt riêng cluster đó.
node backend/tests/integration/m2-fixture.cjs db --fresh-check
node backend/tests/integration/m2-fixture.cjs stop --fresh-check
```

`db --upgrade` trên **fixture chưa có** thêm dữ liệu legacy tổng hợp trước M2 rồi kiểm backfill; không đổi fixture đã nạp. Các lệnh ghi luôn kiểm database, role, loopback và marker trước khi thực thi dữ liệu test. `psql` làm adapter test cho Supabase SDK; xác nhận PostgreSQL thật nhưng **không kiểm chứng giao thức/schema cache của PostgREST**.

## Rollout đề xuất (chưa thực hiện trên shared)

1. Xác minh đúng môi trường, bản backup khôi phục được và schema drift/grants. Kiểm constraints `uq_user_target_vote`, `uq_course_review_per_semester`/`uq_course_lecturer_aggregate` (`NULLS NOT DISTINCT`), `uq_karma_ledger_event`, baseline status enums và FKs như repo. Đo thời gian/quy mô backfill, dừng writer cũ trong rollout.
2. Fresh: SQL 01–08, rồi `202612090900_dev1_m1_identity.sql`, rồi `202612111000_dev1_m2_community.sql`. Upgrade: **chỉ** migrations thiếu theo thứ tự; không chạy lại baseline hay seed. Kiểm quyền service_role (BYPASSRLS) trên các phụ thuộc catalog/profiles/users/reports/ledger và RPC.
3. M2 thêm `course_follows`, `m2_answer_notice_claims`, dấu owner removal trên `posts`, unique partial index accepted, indexes đọc và RPC quyền backend. Backfill counters từ `votes`/cây visible, xóa **con trỏ/cờ sai** (không xóa comment), tính lại aggregate từ PUBLISHED, đánh dấu answer events lịch sử để không phát lại. Trigger timestamps có thể đổi khi cập nhật derived rows. Không tính lại tổng Karma lịch sử, không ghi notifications, không chạm Marketplace/Housing. Raw tables/RPC không được mở lại cho `anon`/`authenticated`.
4. Sau migration kiểm số bản ghi/chỉ số, PostgREST schema cache, đối chiếu SQLSTATE/envelope và role matrix; deploy BE/FE tương thích. Dev 2 cần xác nhận `notifications.reference_url` và redaction legacy trong lần tích hợp. Không tự chạy background job Karma/legacy auto-mod để “sửa nhanh”.
5. Nếu migration lỗi trước COMMIT: transaction rollback. Nếu đã commit: khóa luồng ghi và ưu tiên forward fix hoặc phục hồi theo kế hoạch backup đã duyệt, không xóa lịch sử hay cấp lại raw grants để quay về bản cũ.
