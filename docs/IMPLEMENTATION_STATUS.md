# Trạng thái triển khai và baseline bàn giao

**Ngày: 09/12/2026.** Đây là nguồn trạng thái chính thức; yêu cầu đích ở [PROJECT_SPEC](PROJECT_SPEC.md) và [SHARED_CONTRACTS](SHARED_CONTRACTS.md) không tự có nghĩa đã triển khai.

**M1: Development implemented — Pending final acceptance.** Owner đã chấp thuận hướng kiến trúc và triển khai; sáu nhóm M1 đã được triển khai ở phạm vi phát triển. Kiểm thử tự động local đạt, nhưng không thay nghiệm thu thủ công hay kiểm tích hợp shared. Không đánh dấu production-ready.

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
| M2.1 | Dev 1 | KEEP — campus/department/course feeds | Consistent error/paging/scope và visibility |
| M2.2 | Dev 1 | COMPLETE — create post/composer | Own edit/soft-remove API/UI; tags/attachments/error/ownership |
| M2.3 | Dev 1 | FIX — NestedCommentService/tree | Hidden parent/post checks, atomic counters và error UI |
| M2.4 | Dev 1 | FIX — VoteEngagementService/UP-DOWN-HELPFUL | Atomic counters/idempotency/visibility/points |
| M2.5 | Dev 1 | FIX — forum đọc QUESTION, accepted answer | Anonymous owner UI, concurrent accept/status/reward rules |
| M2.6 | Dev 1 | FIX — ilike filters/catalog/course search | Invalid code không fallback all, meta/escape/paging |
| M2.7 | Dev 1 | ADD — chưa follow persistence | User-course relation/migration, API/UI idempotent follow |
| M2.8 | Dev 1 | FIX — review 5 scores/aggregates | Privacy named/anonymous, moderation aggregate sync, error/unique tests |
| M3.1 | Dev 2 | Đã triển khai (local/mock) — hierarchy khoa/môn, dynamic semesters UI, kiểm faculty-course & SDK errors | Kiểm tích hợp Supabase/PostgREST thực và nghiệm thu thủ công |
| M3.2 | Dev 2 | Đã triển khai (local/mock) — URL-first `http/https`, bỏ `fileSize` giả, hash metadata đúng mô tả | Kiểm tích hợp DB + migration `202612101100_dev2_m3_m4_resources_collaboration.sql` trên staging |
| M3.3 | Dev 2 | Đã triển khai (local/mock) — lọc/tìm kiếm escape `ilike`, phân trang `meta`, 404 `COURSE_NOT_FOUND` (không fallback), ẩn MSSV | Kiểm hiệu năng truy vấn & nghiệm thu thủ công trên DB thật |
| M3.4 | Dev 2 | Đã triển khai (local/mock) — bỏ Karma quota tải, preview fallback/link ngoài an toàn, lỗi chi tiết + retry | Nghiệm thu thủ công nhiều host PDF (Drive/iframe chặn X-Frame-Options) |
| M3.5 | Dev 2 | Đã triển khai (local/mock) — chỉ vote tài liệu `PUBLISHED`, đếm lại từ `document_votes`, ghi nhận `DOCUMENT_UPVOTED` 1 lần (không self-reward) | Kiểm concurrency thực trên PostgreSQL/staging với Dev 1 ledger |
| M3.6 | Dev 2 | Đã triển khai (local/mock) — `GET /mine`, `PATCH /:docId`, `DELETE /:docId` soft-delete (`DELETED`), khóa sửa khi `HIDDEN_PENDING_REVIEW`, UI "Tài liệu của tôi" | Kiểm tích hợp moderation/staging và nghiệm thu thủ công |
| M4.1 | Dev 2 | Đã triển khai (local/mock) — tìm kiếm/lọc nhóm, 404 `COURSE_NOT_FOUND`, phân trang `meta`, ẩn MSSV | Nghiệm thu thủ công + kiểm truy vấn DB thật |
| M4.2 | Dev 2 | Đã triển khai (local/mock) — tạo nhóm có rollback chống orphan, ràng buộc tổng slot `<= maxMembers - 1`, `PATCH /:groupId` quản lý nhóm & đóng/mở tuyển | Kiểm transaction/staging trên Supabase thực |
| M4.3 | Dev 2 | Đã triển khai (local/mock) — duyệt đơn điều kiện atomic `PENDING`, tăng slot lạc quan + kiểm capacity sau insert & bù rollback khi tranh chấp slot cuối (`409 SLOT_FULL`) | Kiểm đua song song 2 request thật trên PostgreSQL/staging |
| M4.4 | Dev 2 | Đã triển khai (local/mock) — rời nhóm có kiểm soát (chặn LEAD rời khi chưa chuyển quyền), loại thành viên, chuyển quyền LEAD, tự gỡ quyền chat & bỏ gán task mở | Nghiệm thu thủ công hai tài khoản trên staging |
| M4.5 | Dev 2 | Đã triển khai (local/mock) — CRUD Kanban, chỉnh sửa assignee/hạn chót inline, đồng bộ `completed_at`, bỏ hoàn toàn `+5 Karma` khi DONE | Nghiệm thu thủ công cùng thành viên nhóm |
| M4.6 | Dev 2 | Đã triển khai (local/mock) — chia sẻ/xóa metadata tài liệu URL nhóm, kiểm thành viên, cảnh báo URL ngoài không tự thu hồi | Nghiệm thu thủ công quyền truy cập sau khi rời nhóm |
| M4.7 | Dev 2 | Đã triển khai (local/mock) — DM 1-1 kiểm target tồn tại/verified/ACTIVE, chặn giả mạo `SYSTEM`, phân trang ngược DESC+`limit+1` đảo ASC + tải tin cũ hơn + làm mới/polling nhẹ; redact fail-closed thông báo `ANSWER_ACCEPTED` ẩn danh cũ | Nghiệm thu thủ công hai tài khoản, kiểm RLS/PostgREST & >50 tin nhắn trên DB thực |
| M5.1 | Dev 1 | COMPLETE — report API/modal, legacy submit đã chặn | Modal chưa mount academic cards, target validity/V/rate-limit/threshold reason |
| M5.2 | Dev 1 | FIX — dashboard/queue/auto-mod, legacy archive guard đã thêm | users.full_name/avatar sai projection, document restore APPROVED sai enum, review metadata, soft-remove thay delete |
| M5.3 | Dev 1 | COMPLETE — sanctions ghi status/log | User list/admin/restore/expiry; token/login/refresh enforcement với M1 |
| M5.4 | Dev 1 | ADD — catalog GET, chưa admin UI/API | Faculty/course/lecturer admin, code/archive/constraint/migration policy |
| M5.5 | Dev 1 | FIX — moderation_actions/history | Sai join profile, log restore/settings/catalog/user, paging/retention/integrity |
| M5.6 | Dev 1 | SIMPLIFY — ledger/score/tier cũ; giveaway mới đã dừng | Atomic delta/dedup phân biệt DB error, bỏ privilege gates, history/stats/top filter |

Đường source: FE `frontend/src/features/<domain>` và `services/types`; BE `backend/src/modules/<domain>`; SQL `database/schema/01..08`. Q&A kỹ thuật ở feed/course-review nhưng business owner cùng Dev 1. Có **35 bảng**, ledger ở SQL08, `notifications.reference_url` ở SQL07; nhận định cũ “thiếu DDL” không đúng.

## Blocker bảo mật/dữ liệu chưa sửa (không nhầm với preparation)

**Dev 1:** M1 sửa privacy ở feed/review, auth live, OTP/recovery, typed client. Các vấn đề ngoài M1 vẫn còn: moderation query/restore/audit và `.delete()` destructive, report UI chưa nối, counters/accepted/ledger race; chưa xác minh RLS/grants của DB Supabase thực. JWT backend không là Supabase Auth.

**Dev 2:** Đã triển khai phạm vi phát triển M3.1–M3.6, M4.1–M4.7 và Shared Notifications trên nhánh `dev2/resources-collaboration` kèm migration `database/migrations/202612101100_dev2_m3_m4_resources_collaboration.sql` và 12 unit/mock regression tests. Chưa áp dụng migration hay kiểm tích hợp/concurrency hai tài khoản trên Supabase/PostgreSQL staging thực; lưu ý URL tài liệu ngoài không tự thu hồi được trên host bên thứ ba. Dùng auth/status contracts Dev 1, không triển khai auth thứ hai.

Hai người test cross-module thay vì giao toàn bộ QA cho một người. Chưa biết actual DB schema/RLS/grants/backend production/mail/cloud/storage/backup; **không production-ready**.

### Kiểm chứng và bàn giao phát triển M1 trên `feat/dev1-community`

- **Baseline:** `c894a70faeb13f74fe51e1fc67b197bc9735eecd`. Windows, Node 22.21.1, Chrome headless. `npm.cmd --prefix frontend run typecheck`, `npm.cmd --prefix backend run typecheck`, `npm.cmd run build:frontend`, `npm.cmd run build:backend`, `git diff --check`: PASS. `npm.cmd run test:baseline`: FE **26/26**, BE **12/12**, demo/navigation đạt.
- **Bằng chứng local trước chốt:** `node --test backend/tests/integration/m1-postgres.test.cjs` với env fixture: **7/7** (6 subtest + suite); `m1-local-http.test.cjs` với API local: **1/1** (role/status/suspend/restore). PostgreSQL 18 loopback có migration M1 nguyên file, vai trò Supabase mô phỏng; fixture schema bỏ hai lệnh extension và hai index trigram do Windows Application Control. Adapter `psql` chỉ trong test, không chứng minh PostgREST. SQL role grants, transaction và concurrency đã chạy thật trong sandbox.
- **Browser và SMTP:** `m1-local-e2e` PASS với React → Express → PostgreSQL loopback, OTP thật vào SMTP catcher, profile/skills reload, refresh cookie, cooldown/named/anonymous, recovery/login/logout. `m1-local-inbox` PASS với thông báo địa chỉ tổng hợp và OTP hiển thị trên cả hai URL loopback; không thay ca xác minh thủ công. Browser fixture `m1-identity`/`demo-dev` đạt riêng. Không có delivery đến hộp thư HUST thật.
- **Nghiệm thu thủ công hoãn:** owner gặp khó khăn truy cập inbox SMTP tạm và một lần xác minh OTP thủ công không thành công; chưa xác định nguyên nhân gốc. Không đánh dấu PASS cho ca này hoặc cho các ca thủ công chưa thực hiện. Owner quyết định dừng debug môi trường tạm và nghiệm thu đủ sáu nhóm ở giai đoạn tích hợp cuối.
- **Cloud hoãn:** chưa chạy migration/backup/kiểm PostgREST hoặc RLS live trên Supabase shared; tiếp tục sau phát triển M1/M2/M5. Không đổi runtime Supabase hoặc các nghiệp vụ Dev 2. [Hướng dẫn](M1_IDENTITY_SETUP.md) và [gate còn mở](ACCEPTANCE_CHECKLIST.md) là căn cứ tiếp tục, không yêu cầu credential ở đợt chốt này.
- **An toàn còn mở:** audit backend từ 10 xuống 3 mục sau cập nhật Express 4.22.3/Supabase JS 2.50.0; 1 high runtime Zod và 2 moderate dev `tsx`/`esbuild`, chưa loại bỏ. Cookie HTTPS thật, privacy/ACL Dev 2, moderator trace có audit M5 vẫn là gate, không phải lỗi đã xác nhận của lane local.

### Kiểm chứng và bàn giao phát triển M3, M4 & Shared Notifications trên `dev2/resources-collaboration`

- **Baseline nhánh:** tạo từ `origin/main` (`d87e456`). Chỉ sửa file thuộc phạm vi Dev 2 (`resource-hub`, `study-group`, `communication`), migration riêng `database/migrations/202612101100_dev2_m3_m4_resources_collaboration.sql`, hai bộ regression test Dev 2 và bảng trạng thái Dev 2. Không chạm file Dev 1 / shared infrastructure / `package.json`.
- **Lệnh kiểm chứng đã chạy (10/12/2026, Windows / Node 22):**
  - `npm --prefix frontend run typecheck`: PASS
  - `npm --prefix backend run typecheck`: PASS
  - `npm run build:frontend`: PASS (Vite 6.1.0, 138 modules)
  - `npm run build:backend`: PASS (TypeScript)
  - `npm run test:baseline`: PASS — FE **26/26**, BE **24/24** (gồm 12 test M1/retirement + 12 test mới cho M3.1–M3.6, M4.1–M4.7, privacy/MSSV redaction, slot race rollback, Kanban không thưởng Karma, DESC→ASC cursor chat và fail-closed notification redaction), `test:demo` PASS, `test:navigation` PASS
  - `git diff --check`: PASS
- **Giới hạn nghiệm thu còn mở (chưa đánh dấu production-ready):** Chưa chạy migration `202612101100_dev2_m3_m4_resources_collaboration.sql` trên Supabase thực/staging; chưa kiểm PostgREST/RLS live, chưa chạy kiểm thử tích hợp hai người thật (DM 1-1, >50 tin nhắn thật, đua duyệt slot cuối trực tiếp trên PostgreSQL, tải PDF trên nhiều domain ngoài). Các mục này giữ mở trong `docs/ACCEPTANCE_CHECKLIST.md` cho bước tích hợp staging.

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
