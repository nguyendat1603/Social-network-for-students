# M1 — Thiết lập, migration và kiểm chứng

Dev 1 sở hữu M1. Quy tắc sản phẩm ở [PROJECT_SPEC](PROJECT_SPEC.md), API và tiêu chí tích hợp ở [SHARED_CONTRACTS](SHARED_CONTRACTS.md). Không dùng dự án chưa định danh để thử ghi, không dùng Prisma để dựng schema, không seed khi chạy ứng dụng.

**Development implemented — Pending final acceptance.** SQL/HTTP/SMTP loopback và browser E2E tự động đã đạt. Owner đã hoãn nghiệm thu thủ công sau vướng mắc SMTP inbox tạm và một lần xác minh OTP không thành công; chưa xác định nguyên nhân gốc. Chưa xác nhận nhận thư HUST thật hoặc Supabase/PostgREST shared. Các bước cloud dưới đây chỉ dành cho tích hợp cuối sau khi phát triển M1/M2/M5; không áp dụng trong đợt bàn giao phát triển.

## Cơ sở dữ liệu

- **Fresh install:** dùng local Supabase hoặc dự án dev/test được owner định danh riêng. Nạp `database/schema/01_*.sql` đến `08_*.sql` theo thứ tự, sau đó nạp các file versioned trong `database/migrations/`. Migration M1 là phần bắt buộc của fresh install; không copy lại DDL của migration vào `schema/01`.
- **Nâng cấp:** đối chiếu DDL thật, giữ backup/khả năng phục hồi, kiểm role và grants thật. Kiểm tra xung đột email trước: `SELECT count(*) FROM (SELECT lower(btrim(email)) FROM public.users GROUP BY 1 HAVING count(*) > 1) AS collisions;`. Nếu khác 0, dừng để owner xử lý xung đột thủ công; migration không chọn/xóa tài khoản. Không chạy lại schema 01–08 trên môi trường nâng cấp.
- `202612090900_dev1_m1_identity.sql`: một transaction; thêm index email, version/purpose cho OTP, tables phiên/replay/rate limit, RPC, trigger thu hồi khi hạn chế tài khoản, giới hạn quyền trực tiếp, và bù hồ sơ thiếu cho user cũ. Không sửa ID, password hash cũ hay dữ liệu Marketplace. OTP legacy không dùng được; cần gửi lại. JWT cũ không có `sid` không còn dùng được; cần đăng nhập lại.
- Chạy migration **một lần** bằng công cụ quản lý migration hoặc `psql -X -v ON_ERROR_STOP=1 -f database/migrations/202612090900_dev1_m1_identity.sql` với kết nối đã xác nhận. Kiểm PostgREST schema cache, role `service_role` có `BYPASSRLS` và quyền đọc catalog; key server-only. Test từ role `anon`, `authenticated` (bao gồm column grants, membership, view/RPC khác nếu DB drift). Fresh install của Supabase cung cấp auth schema, roles và extension support.
- Nếu transaction thất bại trước commit, DB rollback. Sau commit không có `down` phá hủy; nếu triển khai lỗi, giữ chặn anonymous/raw APIs, dừng traffic ghi, dùng forward fix hoặc kế hoạch restore backup đã được duyệt. Không bật lại access JWT/OTP stateless để “khôi phục nhanh”. Có thể lập lịch dọn phiên đã hết hạn/replay và bucket cũ theo chính sách retention được duyệt; M1 không tự chạy dọn lịch sử/dữ liệu.

### Shared Supabase dev — preflight bắt buộc

1. Đối chiếu ref và trạng thái project trong Dashboard với `SUPABASE_URL`; `SUPABASE_SERVICE_ROLE_KEY` chỉ dành cho backend và **không** phải thông tin đăng nhập SQL. Dùng kết nối trực tiếp hoặc session-mode pooler đúng project, role quản trị đủ quyền SQL và TLS cấu hình theo Supabase.
2. Với kết nối đã định danh, chạy `psql -X -v ON_ERROR_STOP=1 -f database/checks/m1_supabase_preflight.sql`. Script read-only trả metadata, grants, số đếm (không trả email/ID/secret). Đối chiếu schema/enum/constraints/roles với migration; nếu thiếu prerequisite, có xung đột email, hoặc trạng thái migration một phần, dừng trước khi ghi. Nếu đối tượng đã tồn tại đầy đủ, kiểm lịch sử/definition, không chạy lặp.
3. Xác minh bản backup khôi phục được của đúng project (Dashboard, hoặc `pg_dump -Fc --schema=public --file=<file-riêng>` với kết nối TLS đã xác minh và `pg_restore --list <file-riêng>`). Giữ backup chứa dữ liệu thật ngoài repo, giới hạn truy cập; xác định người/quy trình restore trước khi apply. `pg_restore --list` chỉ kiểm archive đọc được, không thay rehearsal restore. Khi chưa có quyền backup/kế hoạch recovery, dừng.
4. Apply nguyên migration đã review trong transaction một lần, ghi version theo công cụ quản lý của môi trường. Chạy lại preflight, đối chiếu số đếm trước/sau (chỉ có backfill profile dự kiến), check grants/RPC schema cache qua PostgREST dưới đúng hai loại key, rồi mới tạo test records tổng hợp tối thiểu. Không ghi vào Marketplace/Housing hoặc user hiện có.

Mốc kiểm tra mới nhất xem [IMPLEMENTATION_STATUS](IMPLEMENTATION_STATUS.md). Database connectivity không được suy ra từ HTTP `/health`.

## Cấu hình và SMTP

1. Chạy `npm.cmd --prefix backend ci` và `npm.cmd --prefix frontend ci`. Nếu chưa có file env, copy mỗi `.env.example` sang `.env` tương ứng; không chép/reveal file này.
2. Backend: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_ACCESS_SECRET`, `IDENTITY_OTP_PEPPER`, `CORS_ORIGIN`. Sinh **hai giá trị riêng** bằng `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` và đặt vào file local, không commit. Production yêu cầu HTTPS origin chính xác; frontend/API phải **same-site** để dùng cookie `SameSite=Lax`. Cấu hình `VITE_API_BASE_URL` theo local API, thông thường `http://localhost:4000/api/v1`. Dùng `localhost` cho **cả hai**, không pha với `127.0.0.1`. Nếu có reverse proxy, chỉ khai báo `TRUSTED_PROXY_CIDRS` khi ingress đáng tin và loại bỏ forwarded headers giả; nếu không, rate limit thấy IP đầu kết nối.
3. Đặt `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` (`465/true` hoặc `587/false` + STARTTLS), `SMTP_USER`, `SMTP_PASS` nếu provider yêu cầu, và `MAIL_FROM` là sender đã xác minh. Có thể dùng tài khoản SMTP đã được phép hoặc SMTP relay của tổ chức; không yêu cầu mua dịch vụ. Bản dev dùng Mailpit trên `127.0.0.1:1025`, không user/pass, và mở inbox local `http://127.0.0.1:8025`. Không chuyển địa chỉ test đến provider thật.
4. `npm.cmd run dev -- --no-open`; mở `http://localhost:5173/login`. Health chỉ kiểm HTTP. Tắt tiến trình dev sau khi xong.

Nếu Mailpit không được phép chạy trên máy, chọn catcher Node có sẵn trong repo: `node scripts/m1-mail-inbox.mjs`. SMTP `127.0.0.1:1025`; inbox `http://127.0.0.1:8025/`. Chỉ nhận địa chỉ tổng hợp `m1-auto-…@sis.hust.edu.vn` hoặc `m1-manual-…@sis.hust.edu.vn`; không relay, không ghi đĩa, không chạy trên interface public. Dùng `MAIL_FROM=campus-social@local.invalid`. Cần dừng catcher khác trước nếu trùng cổng. Mailbox real dùng một tài khoản SMTP được owner cấp phép, sender đã xác minh, cấu hình các biến trên; chỉ thử recipient được owner cho phép.

Nodemailer dùng SMTP thật, chỉ chấp nhận cleartext loopback trong môi trường không phải production. Hai mẫu tiếng Việt `VERIFY`/`RESET` chứa mã, TTL và cảnh báo bảo mật; không trả OTP trong bất kỳ response nào. Thiếu config: `503 MAIL_UNAVAILABLE`. Gửi mã trả `202` trung tính **trước** kết quả SMTP. Nếu SMTP từ chối hoặc timeout, server ghi sự kiện cố định không kèm email/OTP và thử vô hiệu challenge đó; người dùng có thể gửi lại sau cooldown. Hàng đang gửi ở bộ nhớ mỗi process, không tuyên bố có durable queue. SMTP loopback đã test; chưa test TLS/credentials, delivery/bounce/provider reputation, SPF/DKIM hoặc inbox HUST thật.

## Kiểm thử riêng SQL/HTTP

```powershell
# Chạy duy nhất với cluster disposable loopback đã định danh, database campus_m1_test,
# role fixture m1_test, và Postgres service_role như Supabase (mô phỏng trong test).
# Sau khi nạp schema/migration vào DB test:
# CREATE TABLE public.identity_test_marker (id int);
# COMMENT ON TABLE public.identity_test_marker IS 'M1 isolated synthetic fixtures only';
$env:M1_ALLOW_ISOLATED_TEST='1'
$env:M1_TEST_PGPORT='<cổng-cluster-test>'
$env:M1_TEST_PSQL='<đường-dẫn-psql.exe>'
# Cấp PGPASSWORD test riêng qua môi trường, không lưu vào Git.
node --test backend/tests/integration/m1-postgres.test.cjs
```

Harness tự từ chối kết nối ngoài loopback/sai tên DB hoặc thiếu marker. SQL/RLS/quyền/RPC thực chạy bằng PostgreSQL, request HTTP qua Express thật và SMTP loopback; adapter đi thẳng `psql`, **không** chứng minh PostgREST/Supabase network. Có thể kiểm UI mà không cần DB bằng browser fixture trong [ACCEPTANCE_CHECKLIST](ACCEPTANCE_CHECKLIST.md). Để nghiệm thu thật, test thêm hai tài khoản trên Supabase được duyệt, inbox, cookies khi reload/restart/multi-tab, HTTPS, và namespace Dev 2 theo contract.

## Nghiệm thu thủ công chỉ ở local (không cần Supabase cloud)

Có thể tái sử dụng lane này để **kiểm thử phát triển** M1/M2/M5; owner không yêu cầu debug/nghiệm thu thủ công tiếp ở lane này. Adapter chỉ nằm trong `backend/tests/integration/`, không import từ `src/`, không đọc `.env` backend và không bật bằng tùy chọn của server production. Launcher từ chối ngoài PostgreSQL loopback, database `campus_m1_test`, role `m1_test`, marker sandbox đúng. Chỉ dùng địa chỉ tổng hợp. Giữ các bản ghi test khi khởi động lại; không reset/seed đồ án.

Mở các terminal sau **chỉ khi dịch vụ tương ứng chưa chạy**. Không dùng `npm run dev:backend` hoặc `npm run dev` chung để thử lane này (sẽ nạp env Supabase).

**Trên nhánh có M2:** để giữ ca M1 đọc feed thật trong browser, dựng PostgreSQL theo [M2 setup](M2_COMMUNITY_SETUP.md#chạy-trên-windows) trước, rồi đặt `$env:M1_USE_M2_FIXTURE='1'` cho terminal chạy `m1-local.cjs` **và** terminal chạy browser M1. Chạy SMTP catcher M1 như bên dưới. Không chạy `m2-local.cjs` cùng lúc vì hai launcher dùng chung port 4000. Cluster M1 cũ chỉ phục vụ luồng Identity/OTP trên code mới, không có M2 read RPC.

```powershell
# 1. Restart PostgreSQL fixture 59348 đã có trên máy nghiệm thu Windows.
$fixture = Join-Path $env:LOCALAPPDATA 'Temp\opencode\campus-m1-pg-59348'
& 'C:\Program Files\PostgreSQL\18\bin\pg_ctl.exe' start -D "$fixture\data" -l "$fixture\local.log" -o '-h 127.0.0.1 -p 59348' -w
# 2. Hộp thư, trong terminal khác
node scripts/m1-mail-inbox.mjs
# 3. Express M1, trong terminal khác, từ root
node backend/tests/integration/m1-local.cjs
# 4. React, trong terminal khác, từ root
$env:VITE_API_BASE_URL='http://localhost:4000/api/v1'
npm.cmd --prefix frontend run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Nếu thư mục fixture/marker không có, **không trỏ launcher sang DB khác**; dựng lại fixture PostgreSQL riêng theo mục SQL/HTTP và chỉ nạp schema/migration đã duyệt. Nếu OS không cho nạp extension native, lane SQL trước đây dùng input fixture không gồm các lệnh extension/hai index trigram (để nguyên SQL versioned), không thử gỡ chính sách Windows.

- Login: `http://localhost:5173/login`; inbox: `http://127.0.0.1:8025/` hoặc `http://localhost:8025/` trên cùng máy. Backend: `http://localhost:4000/api/v1`, `/health` có header `X-Campus-Environment: m1-local-loopback`. Cùng dùng `localhost` cho FE/API để trình duyệt giữ cookie. Login/OTP/reset local chỉ nhận `m1-manual-<nhãn-riêng>@sis.hust.edu.vn` (ví dụ `m1-manual-minh01@sis.hust.edu.vn`) và `m1-auto-…` cho test tự động; thư không rời máy. Nếu khởi động lại catcher, thư đang giữ trong bộ nhớ mất; yêu cầu gửi lại OTP nếu cần. Database không bị reset.
- Có thể xem danh tính named/anonymous ở feed mẫu và post detail chỉ đọc. Sau khi tự đăng ký/xác minh, lệnh `node backend/tests/integration/m1-local.cjs sample-posts <email-test>` tạo đúng hai post tổng hợp cho account đang hoạt động; chạy lại không nhân bản. Lệnh `node backend/tests/integration/m1-local.cjs role <email-test> MODERATOR` (hoặc `ADMIN`, `VERIFIED_STUDENT`, `UNVERIFIED_USER`) và `... status <email-test> SUSPENDED` (hoặc `ACTIVE`, `WARNED`, `BANNED`) chỉ đổi bản ghi synthetic trong fixture; **không** có API tự cấp quyền. Đổi role không tự bật cờ verified; đăng nhập lại để làm mới UI. Restore không hồi sinh phiên đã thu hồi.
- Lane chỉ hỗ trợ M1, catalog tối thiểu, feed mẫu đọc, ca kiểm quyền không tạo side effect. Nghiệp vụ M2/M5, chat/nhóm/tài nguyên/thông báo thật nằm ngoài phạm vi; route không hỗ trợ trả 501 thay vì success giả. Fixture browser vẫn chạy độc lập để xem thêm UI.

```powershell
node frontend/tests/campus-shell.browser.cjs http://localhost:5173 m1-local-e2e
$env:M1_TEST_RUNNING_LOCAL='1'
node --test backend/tests/integration/m1-local-http.test.cjs
```

Hai lệnh tạo các tài khoản tổng hợp mới. Browser E2E thao tác user thật với SMTP/Express/SQL local; không dùng fixture response. Gate tích hợp cloud vẫn giữ ở [ACCEPTANCE_CHECKLIST](ACCEPTANCE_CHECKLIST.md#m1--gate-tích-hợp-supabase-shared-hoãn-đến-giai-đoạn-cuối).
