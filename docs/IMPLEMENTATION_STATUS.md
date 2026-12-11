# Trạng thái triển khai và baseline bàn giao

**Ngày: 09/12/2026.** Đây là nguồn trạng thái chính thức; yêu cầu đích ở [PROJECT_SPEC](PROJECT_SPEC.md) và [SHARED_CONTRACTS](SHARED_CONTRACTS.md) không tự có nghĩa đã triển khai.

**M1: Development implemented — Pending final acceptance.** Owner đã chấp thuận hướng kiến trúc và triển khai; sáu nhóm M1 đã được triển khai ở phạm vi phát triển. Kiểm thử tự động local đạt, nhưng không thay nghiệm thu thủ công hay kiểm tích hợp shared. Không đánh dấu production-ready.

**M2: Development implemented — Pending final acceptance.** Owner đã rà soát và chấp thuận báo cáo phát triển cùng kiến trúc cốt lõi của M2; tám nhóm M2 đã hoàn tất triển khai và kiểm thử tự động local. Owner quyết định hoãn toàn bộ nghiệm thu thủ công M1 và M2 đến giai đoạn tích hợp và nghiệm thu toàn hệ thống sau khi hoàn thành tất cả các module được giao. Không đánh dấu nghiệm thu thủ công, tích hợp cloud hay production-ready là hoàn tất.

## Baseline Git

- Audited tree tại feature `93e5a4e0d17b676a3678f1335192e69a8bbb3510`.
- Fetched main **`531647b0143486dc135ac4becc3149a597ee0362`**, merge PR #5, parent chứa feature; **tree giống audit** `3ae8249a6645e932222abeb50449be0fc8874e36`.
- Local main fast-forward từ `fcf62c2`, guarded ancestry/CAS update rồi switch (không stash/force/rebase); preparation trên **`chore/shared-development-baseline`**.
- Personal `.gitignore` thêm `/locals/` không stage/commit; tài liệu local chỉ tham khảo, không dependency cho đồng đội.
- Commit preparation tra từ Git/PR của branch (không tự nhúng SHA của chính file). Owner merge branch trước khi hai developer dùng cùng main merge SHA.

## 33 nhóm tính năng: hiện có và việc còn lại

**KEEP** tái dùng, **FIX** có lỗi, **COMPLETE** thiếu đoạn, **ADD** chưa có, **SIMPLIFY** giảm cơ chế. Mọi DB-backed E2E vẫn **chưa xác minh** trong preparation.

| ID | Owner | Trạng thái / source hiện có | Backlog còn lại |
| --- | --- | --- | --- |
| M1.1 | Dev 1 | Đã triển khai — whitelist HUST, OTP/mail/resume; SQL/HTTP, SMTP loopback và Chrome local đạt | Manual OTP, mailbox HUST, TLS/provider và Supabase thực |
| M1.2 | Dev 1 | Đã triển khai — JWT + rotation/revoke/live check, FE refresh/logout; unit/mock, SQL/HTTP và Chrome local đạt | HTTPS cookie, reload/restart/multi-tab và nghiệm thu thủ công |
| M1.3 | Dev 1 | Đã triển khai — recovery OTP tách purpose, single-use, revoke all; SQL/HTTP + SMTP loopback và Chrome local đạt | Manual với provider/HUST thật; PostgREST |
| M1.4 | Dev 1 | Đã triển khai — owner/unverified, profile DTO, atomic skills, member UI/DM entry; SQL/HTTP và Chrome local đạt | Manual hai người, privacy projections Dev 2 và Supabase |
| M1.5 | Dev 1 | Đã triển khai — serializer named/anonymous, flags, cooldown, actor cho event mới; unit/mock + SQL/HTTP và Chrome local đạt | Manual và cross-module; legacy notification redaction Dev 2, audit trace M5 |
| M1.6 | Dev 1 | Đã triển khai — live role/verification/status; gates Dev 1/namespace Dev 2; SQL/HTTP đạt | Manual matrix; member/participant/target Dev 2; sanction expiry/restore/audit & admin workflows M5 |
| M2.1 | Dev 1 | Đã triển khai — feed gốc/khoa/môn theo tag, tách Discussion/Q&A, PUBLISHED, phân trang thật | Manual tab/context và PostgREST |
| M2.2 | Dev 1 | Đã triển khai — tạo/sửa/gỡ mềm chính chủ; metadata/thẻ atomic; staff announcement có tên | Manual report/history và Supabase |
| M2.3 | Dev 1 | Đã triển khai — reply lồng, kiểm toàn bộ nhánh, đếm visible; SQL/HTTP và Chrome local | Manual moderation/UX và Supabase |
| M2.4 | Dev 1 | Đã triển khai — 3 vote types, viewer vote, duplicate/đổi/hủy, counters/Karma atomic | Manual refresh và PostgREST |
| M2.5 | Dev 1 | Đã triển khai — chọn/đổi/bỏ đáp án gốc, ẩn/restore không chọn lại, dedup điểm/thông báo | Notification drift/legacy, manual |
| M2.6 | Dev 1 | Đã triển khai — search literal SQL, context/type/answered/sort và meta tổng, validate code/UUID | Test tải thực và manual |
| M2.7 | Dev 1 | Đã triển khai — follow riêng theo tài khoản, giữ qua phiên, danh mục và trang môn | Kết hợp policy archive catalog M5 khi có |
| M2.8 | Dev 1 | Đã triển khai — review 5 tiêu chí, named/anonymous, duplicate 409, aggregate PUBLISHED theo course/lecturer | Manual, queue PostgREST và staging |
| M3.1 | Dev 2 | FIX — hierarchy khoa/môn, semesters API | UI semesters hardcode, faculty-course validation, SDK errors |
| M3.2 | Dev 2 | FIX — JSON URL metadata upload | URL-first validation, bỏ size giả, mô tả hash metadata đúng |
| M3.3 | Dev 2 | COMPLETE — list/filter/resource hub | Paging/meta/invalid code/error |
| M3.4 | Dev 2 | SIMPLIFY — iframe/link + download event | Bỏ Karma quota đang có, preview fallback/visibility, error detail |
| M3.5 | Dev 2 | FIX — DocumentRatingService | Status/atomic counters/idempotent call Karma |
| M3.6 | Dev 2 | ADD — chưa own resource management | Own list/edit/soft-remove API/UI/security tests |
| M4.1 | Dev 2 | KEEP — search/discover groups | Catalog dependency/error/paging bounded |
| M4.2 | Dev 2 | COMPLETE — create group/slots/LEAD/chat | Manage group/recruitment API/UI, transaction/capacity |
| M4.3 | Dev 2 | FIX — apply/reviewApplication | Atomic approval last-slot, retry/idempotency/error handling |
| M4.4 | Dev 2 | COMPLETE — member/LEAD asserts, display | Leave/remove/transfer LEAD, chat/docs access synchronization |
| M4.5 | Dev 2 | COMPLETE — create/status/delete Kanban | Edit assignment/deadline, completed_at/validation, bỏ task Karma đích |
| M4.6 | Dev 2 | COMPLETE — member metadata URL sharing | Membership revocation checks, external file limitations UI; không bắt upload |
| M4.7 | Dev 2 | FIX — REST DM/group chat; **member DM entry đã thêm** | ASC+limit50/cursor/history/refresh, participant/status/verified, concurrency |
| M5.1 | Dev 1 | COMPLETE — report API/modal, legacy submit đã chặn | Modal chưa mount academic cards, target validity/V/rate-limit/threshold reason |
| M5.2 | Dev 1 | FIX — dashboard/queue/auto-mod, legacy archive guard đã thêm | users.full_name/avatar sai projection, document restore APPROVED sai enum, review metadata, soft-remove thay delete |
| M5.3 | Dev 1 | COMPLETE — sanctions ghi status/log | User list/admin/restore/expiry; token/login/refresh enforcement với M1 |
| M5.4 | Dev 1 | ADD — catalog GET, chưa admin UI/API | Faculty/course/lecturer admin, code/archive/constraint/migration policy |
| M5.5 | Dev 1 | FIX — moderation_actions/history | Sai join profile, log restore/settings/catalog/user, paging/retention/integrity |
| M5.6 | Dev 1 | SIMPLIFY — ledger/score/tier cũ; giveaway mới đã dừng | Atomic delta/dedup phân biệt DB error, bỏ privilege gates, history/stats/top filter |

Đường source: FE `frontend/src/features/<domain>` và `services/types`; BE `backend/src/modules/<domain>`; SQL `database/schema/01..08`. Q&A kỹ thuật ở feed/course-review nhưng business owner cùng Dev 1. Có **35 bảng**, ledger ở SQL08, `notifications.reference_url` ở SQL07; nhận định cũ “thiếu DDL” không đúng.

## Blocker bảo mật/dữ liệu chưa sửa (không nhầm với preparation)

**Dev 1:** M1 sửa privacy, auth live, OTP/recovery, typed client. M2 xử lý các race của counters/accepted/ledger trong phạm vi học thuật và nối report UI. Luồng quản trị M5, audit/trace, một số query legacy và nghiệp vụ tài liệu vẫn cần rà; RLS/grants của Supabase thực chưa nghiệm thu. JWT backend không là Supabase Auth.

**Dev 2:** document/group URL/size validation, URL file ngoài không private/revocable, resource quota cũ, approval/membership/chat không atomic, Kanban thiếu edit/deadline/complete timestamp, task points cũ, DM history >50/cursor/receive refresh chưa đủ, participant sync khi rời nhóm, notification failure/paging/retry. Dùng auth/status contracts Dev 1, không triển khai auth thứ hai.

Hai người test cross-module thay vì giao toàn bộ QA cho một người. Chưa biết actual DB schema/RLS/grants/backend production/mail/cloud/storage/backup; **không production-ready**.

### Kiểm chứng và bàn giao phát triển M1 trên `feat/dev1-community`

- **Baseline:** `c894a70faeb13f74fe51e1fc67b197bc9735eecd`. Windows, Node 22.21.1, Chrome headless. `npm.cmd --prefix frontend run typecheck`, `npm.cmd --prefix backend run typecheck`, `npm.cmd run build:frontend`, `npm.cmd run build:backend`, `git diff --check`: PASS. `npm.cmd run test:baseline`: FE **26/26**, BE **12/12**, demo/navigation đạt.
- **Bằng chứng local trước chốt:** `node --test backend/tests/integration/m1-postgres.test.cjs` với env fixture: **7/7** (6 subtest + suite); `m1-local-http.test.cjs` với API local: **1/1** (role/status/suspend/restore). PostgreSQL 18 loopback có migration M1 nguyên file, vai trò Supabase mô phỏng; fixture schema bỏ hai lệnh extension và hai index trigram do Windows Application Control. Adapter `psql` chỉ trong test, không chứng minh PostgREST. SQL role grants, transaction và concurrency đã chạy thật trong sandbox.
- **Browser và SMTP:** `m1-local-e2e` PASS với React → Express → PostgreSQL loopback, OTP thật vào SMTP catcher, profile/skills reload, refresh cookie, cooldown/named/anonymous, recovery/login/logout. `m1-local-inbox` PASS với thông báo địa chỉ tổng hợp và OTP hiển thị trên cả hai URL loopback; không thay ca xác minh thủ công. Browser fixture `m1-identity`/`demo-dev` đạt riêng. Không có delivery đến hộp thư HUST thật.
- **Nghiệm thu thủ công hoãn:** owner gặp khó khăn truy cập inbox SMTP tạm và một lần xác minh OTP thủ công không thành công; chưa xác định nguyên nhân gốc. Không đánh dấu PASS cho ca này hoặc cho các ca thủ công chưa thực hiện. Owner quyết định dừng debug môi trường tạm và nghiệm thu đủ sáu nhóm ở giai đoạn tích hợp cuối.
- **Cloud hoãn:** chưa chạy migration/backup/kiểm PostgREST hoặc RLS live trên Supabase shared; tiếp tục sau phát triển M1/M2/M5. Không đổi runtime Supabase hoặc các nghiệp vụ Dev 2. [Hướng dẫn](M1_IDENTITY_SETUP.md) và [gate còn mở](ACCEPTANCE_CHECKLIST.md) là căn cứ tiếp tục, không yêu cầu credential ở đợt chốt này.
- **An toàn còn mở:** audit backend từ 10 xuống 3 mục sau cập nhật Express 4.22.3/Supabase JS 2.50.0; 1 high runtime Zod và 2 moderate dev `tsx`/`esbuild`, chưa loại bỏ. Cookie HTTPS thật, privacy/ACL Dev 2, moderator trace có audit M5 vẫn là gate, không phải lỗi đã xác nhận của lane local.

### Supabase shared — preflight chỉ đọc 11/12/2026

- **Code kiểm:** `4c6d0c2`. MCP giới hạn một dự án, nhóm `database`, SQL xác nhận `transaction_read_only=on`; backend JS SDK 2.50.0 đọc metadata catalog qua PostgREST bằng hai loại key mới. Không chạy backend ghi, không áp dụng migration hoặc seed. SQL native chưa xác thực: direct cần IPv6 khả dụng; session pooler `5432` tới được bước yêu cầu mật khẩu. Supabase CLI 3.6.0 bị Windows Application Control chặn.
- **Schema thật:** PostgreSQL 17.11, 35 bảng `public` trùng tên baseline (gồm bảng Marketplace/Housing), có `pgcrypto`/`pg_trgm`; 6 version đã ghi, không có `202612090900`. Chưa có ba bảng M1, ba cột OTP, index/trigger M1 hoặc RPC `m1_*`. Không có nhóm email chuẩn hóa trùng; một tài khoản thiếu profile thuộc diện backfill. API backup báo không có bản backup, PITR tắt; chưa có bằng chứng restore.
- **Gate bảo mật:** 35/35 bảng bật RLS nhưng grants trực tiếp rộng. Policy legacy cho `anon`/`authenticated` trên raw identity/content dùng điều kiện tồn tại dữ liệu, không kiểm tra owner; không mở ứng dụng cho người dùng dựa trên cấu hình này. `service_role` có `BYPASSRLS`. M1 thu hồi grants trên các bảng trong phạm vi migration, không khắc phục mọi policy ngoài phạm vi. Cần rà role matrix, consumer trực tiếp và ACL Dev 2 trước rollout; cloud PostgREST cho RPC M1, SMTP/HUST, cookie HTTPS và nghiệm thu M1.1–M1.6 chưa chạy.
- **Drift liên quan:** `notifications.reference_url` có trong schema repo, chưa có ở shared DB; Dev 2 phối hợp migration additive. `origin/main` tại `c27ea6b` đã chứa M1, có thêm sửa M2/M5 nhưng không thay migration/contract M1. Nhánh main mới truy vấn `course_reviews.content_body` trong moderation, trong khi repo/DB dùng `review_content`; Karma phân biệt lỗi trùng nhưng ledger và cập nhật tổng điểm vẫn chưa atomic. Chưa tích hợp nhánh.
- **Kiểm tra local:** typecheck và build FE/BE đều PASS; `npm.cmd run test:baseline` PASS (FE 26/26, BE 12/12, demo/navigation). Đây không phải test ghi hoặc nghiệm thu trên cloud.

### Bàn giao phát triển M2 — 11/12/2026

**M2: Development implemented — Pending final acceptance.** Nhánh `feat/dev1-community`, baseline đầu đợt `c27ea6b0a2a9b6dc1b4e08320c56f0943e3667c9` (commit bàn giao M2 tra từ Git). Không ghi cloud; không đánh dấu nghiệm thu thủ công hay production-ready.

- **Chấp thuận phát triển và hoãn nghiệm thu thủ công:** Owner đã rà soát và chấp thuận báo cáo hoàn tất phát triển cùng kiến trúc cốt lõi của M2, đồng thời quyết định hoãn toàn bộ nghiệm thu thủ công M1 và M2 đến giai đoạn tích hợp toàn hệ thống (hoàn thành các module được giao trước, sau đó kiểm thử tích hợp chi tiết, xử lý lỗi và nghiên cứu toàn diện để bảo vệ đồ án).
- Baseline sau sửa fixture `PUBLISHED`: FE 26/26, BE 12/12. Trên snapshot cuối sau rà soát và sửa lỗi (tiếp nhận hoàn tất qua Antigravity): `typecheck` và `build` hai package, `git diff --check`, và `npm.cmd run test:baseline` đạt (FE **26/26**, BE **14/14**, demo/navigation PASS). Toàn bộ 6 bộ browser fixture và production preview (`smoke`, `all-routes` 22 routes × 2 widths, `regressions` 320/390/1440, `demo-dev`, `m1-identity`, `demo-prod` trên bản build preview `4177`) đều đạt.
- PostgreSQL 18 loopback: cài sạch (`55484`) và nâng cấp dữ liệu legacy tổng hợp (`55485`) sau cập nhật SQL đạt; chạy nguyên migrations M1/M2. Bỏ hai extension/hai index trigram chỉ ở bản input fixture do Windows Application Control. M2 SQL/HTTP **13/13** (12 ca + suite) và M1 SQL/HTTP/SMTP **7/7** (6 ca + suite) đều đạt trên fixture M2 `55482` (20/20). Rollback attachment/Karma, race vote/reply/accept với moderation, chặn tự xóa bài đang bị ẩn kiểm duyệt, trừ `-20` Karma khi staff tự gỡ nội dung vi phạm, duplicate follows/reviews, bộ lọc mâu thuẫn 400, grants (`service_role` tường minh kể cả `content_reports`/`moderation_actions`) và privacy đã kiểm.
- Chrome E2E thật qua React → Express → PostgreSQL local (không intercept API): `m2-local-e2e` đạt với hai phiên người dùng thật + tài khoản chưa xác minh (gồm phân trang >20 mục không trùng ID, trạng thái rỗng/lỗi/thử lại, `code` rỗng/sai không mở rộng, review 409 giữ draft, mobile); các bộ hồi quy M1 local (`m1-local-e2e`, `m1-local-inbox`, `m1-local-http` 1/1 với `M1_USE_M2_FIXTURE=1`) đều đạt. Giới hạn: adapter `psql` không kiểm PostgREST; chưa rehearsal backup shared, shared M1/M2 chưa apply, notification schema drift/legacy redaction chưa xác minh, chưa manual acceptance. [Hướng dẫn chạy](M2_COMMUNITY_SETUP.md).

## Preparation này đã làm (không phải backlog implementation)

1. Đồng bộ Git an toàn, official scope 5/33 và assignment **Dev 1 M1/M2/M5, Dev 2 M3/M4**, contracts/checklist/AGENTS.
2. Application-level retirement Marketplace: gỡ isolated FE/BE code, nav/routes active, API 410; giữ URL tombstone, shared CSS/components và legacy schema/history.
3. Academic member DM button reuse service; không redesign messenger hoặc hoàn thiện M4.
4. Chặn legacy reports/actions/reward mới; auto-mod legacy no-op, dismiss legacy append archive audit mà không restore/delete listing/points.
5. Sửa kỳ vọng nav/demo và fixture loader/case IDs để test đúng supported preview; không xóa test có ý nghĩa hoặc thay backend security bằng mock success.
6. Không chạy seed/migration/SQL hay sửa `database/`; không fix auth/privacy/academic moderation/concurrency ngoài retirement.

## Verification

Audit trước: 22 FE tests **16 pass/6 fail** (nav/demo expectation lỗi thời), browser bootstrap `require is not defined`.

Preparation đã chạy ngày **09/12/2026**, Windows / **Node 22.21.1**, Chrome headless; người thực hiện: coding agent trong preparation branch. Các lệnh npm thực chạy qua `npm.cmd` trên PowerShell:

| Command | Kết quả cuối |
| --- | --- |
| `npm.cmd --prefix frontend run typecheck` | PASS |
| `npm.cmd --prefix backend run typecheck` | PASS |
| `npm.cmd run build:frontend` | PASS — Vite 6.1.0, 135 modules |
| `npm.cmd run build:backend` | PASS — TypeScript |
| `npm.cmd run test:baseline` | PASS — FE **22/22**, backend retirement HTTP/mock regression **5/5**, demo/navigation scripts đạt |
| `git diff --check` | PASS |
| `git diff HEAD --name-only -- database` | Rỗng — schema/SQL không đổi |

Backend regression không load env; DB access bất ngờ bị throw. HTTP test kiểm 410 các method/đường dẫn cũ và demo header không vượt 401 của protected routes; mock test kiểm legacy archive chỉ chạm reports/audit, không listing/chat/ledger. Đây không phải chứng minh authorization toàn hệ thống hoặc transaction DB.

Browser command prefix: `node frontend/tests/campus-shell.browser.cjs`. Dev URL `http://127.0.0.1:5177`; production build preview URL `http://127.0.0.1:4177`. Chỉ frontend servers, không khởi động backend:

| Arguments sau prefix | Kết quả cuối |
| --- | --- |
| `http://127.0.0.1:5177` | PASS — 8 widths 320–1440px, nav/mobile Menu, Escape/focus, anonymous toggle, badge, composer, admin visibility/logout |
| `http://127.0.0.1:5177 all-routes` | PASS — **22 routes × 2 widths** (1440/390), năm course tabs giữ code, retired pages không listing fetch; member DM lỗi/retry/thành công; modal focus, send lỗi giữ draft, OAuth callback |
| `http://127.0.0.1:5177 regressions` | PASS — catalog/resource/group lỗi/retry/invalid code, filters/composer 320/390/1440, 5 rating labels, messenger stale/delayed send/read/error |
| `http://127.0.0.1:5177 demo-dev` | PASS — sample login sai/đúng, screens, profile/admin blocked, zero backend requests, write guard, logout |
| `http://127.0.0.1:4177 demo-prod` | PASS — fresh production build preview: sample login/screens, read-only controls, profile/admin blocked, zero backend requests, logout |

Trong vòng chạy có lỗi harness cũ: selector feed/exit, kỳ vọng context rail và tab label chứa mã môn. Đã đối chiếu source UX v2, đổi sang semantic selector, kiểm đủ năm tab/href mang mã môn; chạy lại đạt, không sửa UI để chiều test. Browser mọi mode đều assert không có uncaught runtime exception. Production browser không import source để gọi write trực tiếp; write guard production được kiểm bằng Node test với production-mode harness, browser kiểm controls và zero requests.

Screenshot fixture cục bộ (không commit) dưới `%LOCALAPPDATA%/Temp/opencode/`: smoke `campus-shell-1796814228252-22888`, all-routes `campus-shell-1796814328356-30348`, regressions `campus-shell-1796814228252-26328`. Official docs links và **33 status rows/owners duy nhất** đã kiểm đạt; `.gitignore` cá nhân giữ hash `3606dcde8fddb4ada54ff6b6cdbf4fdf17f78d62`, không stage `locals/`, env hoặc artifacts.

Browser dùng fixture intercept + test auth cô lập, không backend thật. Tests không thay thế checklist release: auth matrix/privacy, OTP mailbox, migrations/RLS, file ACL, two-user chat, concurrent last-slot/vote/ledger và moderation E2E phải do module owners bổ sung trên staging được duyệt. Legacy archive update-report/append-audit vẫn là hai thao tác, chưa bảo đảm atomic khi audit persist lỗi; không thêm migration/transaction trong preparation. Không chạy seed/migration/DB write hoặc deploy cloud; không merge main.
