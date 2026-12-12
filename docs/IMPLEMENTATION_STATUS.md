# Trạng thái triển khai và baseline bàn giao

**Ngày: 12/12/2026.** Đây là nguồn trạng thái chính thức; yêu cầu đích ở [PROJECT_SPEC](PROJECT_SPEC.md) và [SHARED_CONTRACTS](SHARED_CONTRACTS.md) không tự có nghĩa đã triển khai.

## Final code hardening & deployment handoff (12/12/2026)

All source-level security hardening, SQL migration safety guards, staff self-moderation governance, deployment source configuration, and the self-contained deployment runbook ([DEPLOYMENT_HANDOFF.md](DEPLOYMENT_HANDOFF.md)) are complete on `integration/full-system`. Developer 1's source responsibilities are finished; Developer 2 owns all external accounts, `mxh-hssv` Supabase rollout, backend/Vercel hosting, SMTP/OTP, live verification, and `docs/DEPLOYMENT_RESULT.md`.

- **Security & SQL defects resolved:**
  1. **Identity column privileges (High):** `database/migrations/202612121200_release_hardening.sql` closes legacy per-column grants across all 7 identity tables (`users`, `academic_profiles`, `student_verifications`, `user_skills`, `identity_sessions`, `identity_spent_refresh`, `identity_rate_limits`) plus all remaining 34 public tables (41 total), revokes `EXECUTE` on all `m1_*`/`m2_*`/`m5_*`/`campus_*`/`set_updated_at` functions from `PUBLIC`/`anon`/`authenticated`, preserves `service_role` access with append-only `m5_admin_audit_logs` and read-only retired SQL06 tables, and fails closed if any direct or inherited privilege survives.
  2. **Orphaned `PROJECT_GROUP` & invalid `DIRECT` conversations (High/Medium):** `202612120900_integration_full_system.sql` carries an explicit post-`58bafca` safety amendment refusing execution before reconciliation if any orphaned `PROJECT_GROUP` conversation (`study_group_id IS NULL` or missing group) or invalid/mismatched `DIRECT` conversation exists, and scopes participant cleanup strictly to valid linked groups; `202612121200_release_hardening.sql` adds structural `CHECK` constraints on `public.conversations`.
  3. **Migration dependency enforcement (Medium):** Both `202612120900` and `202612121200` fail loudly when M1, Dev 2 (`202612101100`), M2, M5, or baseline constraints (`uq_group_applicant`, `uq_karma_ledger_event`) are missing; `202612120900` also detects if it was already applied. Finalized M1, Dev 2, M2, and M5 migrations remain untouched.
  4. **Strengthened preflight & postflight checks (Medium):** `database/checks/full_system_preflight.sql` (pure read-only SQL compatible with both `psql` and Supabase SQL Editor, `statement_timeout='15s'`) checks extensions, roles/inheritance, migration markers, missing/renamed constraints, collisions, orphaned group conversations, invalid direct mappings, reconciliation impact, effective table/column/RPC grants & RLS, and aggregate baseline counts. `database/checks/m1_supabase_preflight.sql` is explicitly marked `psql`-only. `database/checks/post_migration_verify.sql` verifies zero failures across all 41 tables/constraints/grants/RPCs after rollout.
  5. **Staff self-moderation governance & Low SQL/config hardening:** `m2_moderate` rejects staff self-dismissal (`RESOLVED_DISMISSED`) and self-restoration (`RESTORE_CONTENT`, across both `/moderate` and `/actions`) with `403 SELF_MODERATION_FORBIDDEN` for both named and anonymous content without leaking anonymous identity, while preserving audited violation removal (`-20` Karma once) and account sanction rules. `campus_discover_groups`, `campus_resource_query`, `campus_notifications` clamp paging; `campus_send_message` handles null content safely; `.vercelignore`, `env.config.ts` (strict production HTTPS `SUPABASE_URL` & `CORS_ORIGIN`), `api.config.ts`, `package.json` (`engines.node: 22.x`), `.env.example` templates, and `database/admin/promote_initial_admin.sql` are finalized.
- **Independent review (`campus-reviewer`, `pro` tier):** Reviewed all changed SQL, backend, frontend, config, and test files: **0 Critical, 0 High, 1 Medium** (parity of `DIRECT` NULL-key/participant-mismatch guards between preflight and migrations/constraints) and **3 Low** items — all resolved and re-verified.
- **Verified locally (Windows / Node 22.21.1 / PostgreSQL 18 loopback):**
  - `npm --prefix frontend run typecheck`, `npm --prefix backend run typecheck`, `npm run build:frontend` (Vite 6.4.6, 155 modules), `npm run build:backend`: **PASS**.
  - `npm run test:baseline`: **PASS** — frontend **27/27**, backend **26/26** (including `release-hardening.test.cjs` for `SELF_MODERATION_FORBIDDEN`, production `env.config.ts`, `.vercelignore`/`vercel.json`/`api.config.ts`/`.env.example`), `test:demo` PASS, `test:navigation` PASS.
  - Isolated PostgreSQL 18 migrations (`m5-fixture.cjs db --fresh-check`, `--upgrade-check`, `--partial-check`, all 6 migrations, cleaned up): **PASS**.
  - Isolated PostgreSQL 18 integration suites: `release-hardening-postgres.test.cjs` (**4/4**, including baseline `01..08` preflight, missing Dev 2/constraint rejection, orphaned `PROJECT_GROUP` & invalid `DIRECT` preservation, 7-table identity per-column + inherited grant denial `42501`, `post_migration_verify.sql` 0 failures, `promote_initial_admin.sql` positive/negative checks, and named/anonymous staff self-moderation governance), `full-system-postgres.test.cjs` (**5/5**), plus `m1-postgres`, `m2-postgres`, `m5-postgres` (**35/35** serial run): **ALL PASS**.
- **Unverified / Remaining Live Gates (Developer 2):** Shared Supabase `mxh-hssv` backup/restore rehearsal, live migration execution, real PostgREST positive/negative HTTP verification, backend hosting provisioning, Vercel `vercel.json` proxy rewrite & HTTPS cookie verification, real HUST SMTP OTP delivery/recovery, safe initial `ADMIN` promotion on `mxh-hssv`, and owner manual acceptance of all 33 groups. **No production readiness claim is made here.**

## Full-system development integration

`integration/full-system` merges Dev 2's `267af6b` into the Dev 1 foundation `a8e358b` (which contains remote `main` at `c27ea6b`). Historical Dev 1 and Dev 2 evidence below is retained; it is not a description of current scope gaps. The integration moves M3/M4 authorization-sensitive and multi-step operations into one additive migration, retains M1/M2/M5 behavior and five course tabs, and reconciles the shared provider, catalog, Karma, moderation and privacy. See [setup, exact migration order and deployment gates](FULL_SYSTEM_SETUP.md).

This is local development evidence, not a shared rollout or manual acceptance. The local `psql` adapter verifies database behavior, not PostgREST resolution or real cloud roles. Native-extension DLLs were omitted only from the fixture baseline on this machine. The local SMTP catcher does not test a real HUST inbox. Marketplace/Housing remain retired; no shared infrastructure was accessed during integration.

**Integrated verification (Windows / Node 22.21.1 / PostgreSQL 18 / Chrome):** frontend/backend typecheck and build; baseline frontend 27/27 and backend 23/23 plus demo/navigation; smoke, 22 routes at two widths, browser UX regressions, demo dev, M1 identity fixture and production demo preview; real M3/M4 browser, M1 browser/inbox/local HTTP, M2 browser and M5 browser; fresh/legacy/partial migration checks; serial HTTP/PostgreSQL suite 35/35 including M1/M2/M5 and M3/M4, with a targeted M3/M4 rerun including raw role denial, deadline validation, ledger rollback, participant-write rollback, suspension and tied history beyond 50. Both package audits reported zero vulnerabilities. The browser fixture runs intercept API requests; the local E2E runs do not.

**M1: Development implemented — Pending final acceptance.** Owner đã chấp thuận hướng kiến trúc và triển khai; sáu nhóm M1 đã được triển khai ở phạm vi phát triển. Kiểm thử tự động local đạt, nhưng không thay nghiệm thu thủ công hay kiểm tích hợp shared. Không đánh dấu production-ready.

**M2: Development implemented — Pending final acceptance.** Owner đã rà soát và chấp thuận báo cáo phát triển cùng kiến trúc cốt lõi của M2; tám nhóm M2 đã hoàn tất triển khai và kiểm thử tự động local. Owner quyết định hoãn toàn bộ nghiệm thu thủ công M1 và M2 đến giai đoạn tích hợp và nghiệm thu toàn hệ thống sau khi hoàn thành tất cả các module được giao. Không đánh dấu nghiệm thu thủ công, tích hợp cloud hay production-ready là hoàn tất.

**M5: Development implemented — Pending final acceptance.** Sáu nhóm tính năng M5.1–M5.6 đã hoàn tất triển khai full-stack (SQL migration, transactional RPCs, backend services/routes, frontend Admin Dashboard & Academic Karma), qua review độc lập (`campus-reviewer`), khắc phục các lỗi xác nhận trong phạm vi, và đạt toàn bộ kiểm thử tự động local trên snapshot cuối. Chưa nghiệm thu thủ công của owner, chưa apply/kiểm chứng trên Supabase shared/PostgREST thực tế; **không đánh dấu production-ready**.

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
| M1.5 | Dev 1 | Đã triển khai — serializer named/anonymous, flags, cooldown, actor cho event mới; audit trace M5 đã triển khai local | Manual và cross-module; legacy notification redaction Dev 2 và PostgREST thực |
| M1.6 | Dev 1 | Đã triển khai — live role/verification/status; gates Dev 1/namespace Dev 2; sanction expiry/restore/audit & admin matrix M5 đã triển khai local | Manual matrix; member/participant/target Dev 2 và Supabase thực |
| M2.1 | Dev 1 | Đã triển khai — feed gốc/khoa/môn theo tag, tách Discussion/Q&A, PUBLISHED, phân trang thật | Manual tab/context và PostgREST |
| M2.2 | Dev 1 | Đã triển khai — tạo/sửa/gỡ mềm chính chủ; metadata/thẻ atomic; staff announcement có tên | Manual report/history và Supabase |
| M2.3 | Dev 1 | Đã triển khai — reply lồng, kiểm toàn bộ nhánh, đếm visible; SQL/HTTP và Chrome local | Manual moderation/UX và Supabase |
| M2.4 | Dev 1 | Đã triển khai — 3 vote types, viewer vote, duplicate/đổi/hủy, counters/Karma atomic | Manual refresh và PostgREST |
| M2.5 | Dev 1 | Đã triển khai — chọn/đổi/bỏ đáp án gốc, ẩn/restore không chọn lại, dedup điểm/thông báo | Notification drift/legacy, manual |
| M2.6 | Dev 1 | Đã triển khai — search literal SQL, context/type/answered/sort và meta tổng, validate code/UUID | Test tải thực và manual |
| M2.7 | Dev 1 | Đã triển khai — follow riêng theo tài khoản, giữ qua phiên, danh mục và trang môn; tương thích archive catalog M5 | Manual và PostgREST thực |
| M2.8 | Dev 1 | Đã triển khai — review 5 tiêu chí, named/anonymous, duplicate 409, aggregate PUBLISHED theo course/lecturer | Manual, queue PostgREST và staging |
| M3.1 | Dev 2 | Integrated — catalog hierarchy, semester/type, active faculty-course guard and archived history | Shared catalog and manual |
| M3.2 | Dev 2 | Integrated — verified URL-first share, metadata fingerprint, external-host disclosure | Manual external hosts |
| M3.3 | Dev 2 | Integrated — literal filters, bounded stable pages, 400/404/error states | Shared performance and manual |
| M3.4 | Dev 2 | Integrated — preview/link fallback and published-only download without quota | Manual host/embed permissions |
| M3.5 | Dev 2 | Integrated — atomic vote/counters/once-only +5 via shared ledger; no self reward | Shared transaction and manual |
| M3.6 | Dev 2 | Integrated — own list/edit/soft removal; hidden-state guard, no private duplicate metadata | Manual two-user and moderation |
| M4.1 | Dev 2 | Integrated — validated course/recruitment/role/search filters, bounded pages | Shared performance and manual |
| M4.2 | Dev 2 | Integrated — atomic group/LEAD/slots/chat creation and recruitment management | Shared migration and manual |
| M4.3 | Dev 2 | Integrated — transactionally serialized last-slot approval and preserved application decisions | Shared concurrency and manual |
| M4.4 | Dev 2 | Integrated — lead/member invariants, transfer, leave/removal and workspace/chat revocation | Manual two-user coverage |
| M4.5 | Dev 2 | Integrated — member-only Kanban, assignment/deadlines, completion timestamps and no task Karma | Manual UX |
| M4.6 | Dev 2 | Integrated — member-only group metadata, URL sharing, explicit external-host control | Manual external bytes and revocation |
| M4.7 | Dev 2 | Integrated — verified DM eligibility, group ACL, tie-safe history beyond 50, REST polling, recipient inbox redaction | Shared PostgREST and manual |
| M5.1 | Dev 1 | Đã triển khai — report học thuật (POST/COMMENT/COURSE_REVIEW/DOCUMENT), dedup 409, rate-limit 429, chặn 410 legacy; SQL/HTTP và Chrome local đạt | Manual, tích hợp nút report trên trang tài liệu Dev 2 và PostgREST thực |
| M5.2 | Dev 1 | Đã triển khai — hàng đợi gom nhóm phân trang, auto-hide theo distinct reporters (ADMIN settings), hide/restore/soft-remove kể cả DOCUMENT (`PUBLISHED`/`HIDDEN_PENDING_REVIEW`/`DELETED`), không lộ ẩn danh, truy vết ẩn danh có audit bắt buộc | Manual, kiểm duyệt tài liệu tích hợp M3 Dev 2 và Supabase thực |
| M5.3 | Dev 1 | Đã triển khai — quản trị user, warn/suspend (1/7/30 ngày)/permanent ban/restore, thu hồi phiên tức thì, tự hết hạn tạm đình chỉ không hồi sinh phiên cũ, ma trận ADMIN/MODERATOR & khóa chống mất admin cuối | Manual đa phiên, kiểm PostgREST và cookie HTTPS production |
| M5.4 | Dev 1 | Đã triển khai — quản trị khoa/môn/giảng viên chỉ ADMIN, mã unique không phân biệt hoa thường, lưu trữ mềm (archive/restore) bảo toàn lịch sử & ràng buộc cha/con, tương thích `GET /identity/catalog` | Manual, preflight chống trùng mã/email trên shared DB trước migration, tiêu thụ `m5_assert_active_catalog` bên Dev 2 |
| M5.5 | Dev 1 | Đã triển khai — bảng `m5_admin_audit_logs` bất biến (grants + trigger), backfill `moderation_actions`, sửa join profile, phân quyền hiển thị ADMIN/MODERATOR, lọc & che danh tính ẩn danh | Manual và kiểm tra grants/RLS live trên Supabase shared |
| M5.6 | Dev 1 | Đã triển khai — Academic Karma đơn giản (tổng điểm, lịch sử phân trang, bảng vinh danh), atomic ledger/total, gỡ giới hạn tải/tạo nhóm và vô hiệu hóa bulk recalculation (`410 FEATURE_RETIRED`), giữ chữ ký `recordKarmaTransaction` cho Dev 2 | Manual, phối hợp Dev 2 bỏ thưởng task cũ và xác minh shared DB |

Đường source: FE `frontend/src/features/<domain>` và `services/types`; BE `backend/src/modules/<domain>`; SQL `database/schema/01..08`. Q&A kỹ thuật ở feed/course-review nhưng business owner cùng Dev 1. Có **35 bảng**, ledger ở SQL08, `notifications.reference_url` ở SQL07; nhận định cũ “thiếu DDL” không đúng.

## Historical security and data gates (before integration)

**Dev 1:** M1, M2 và M5 đã hoàn tất phát triển và kiểm thử tự động trên môi trường PostgreSQL/Chrome cô lập local (đang chờ nghiệm thu thủ công của owner ở giai đoạn tích hợp toàn hệ thống). Các gate còn mở phía Dev 1/tích hợp gồm: preflight dữ liệu trùng mã/email và backup/restore rehearsal trên Supabase shared, apply theo thứ tự M1 → M2 → M5, kiểm tra PostgREST/RLS/grants live (gồm quyền cột `archived_by`/`archive_reason` nếu bảng catalog còn mở `SELECT` trực tiếp), SMTP/HUST và cookie HTTPS production, cùng phối hợp Dev 2 cho `notifications.reference_url`, redaction thông báo ẩn danh legacy, và bỏ thưởng task cũ. JWT backend không là Supabase Auth.

**Dev 2 historical handover:** Development on `dev2/resources-collaboration` supplied M3.1–M3.6, M4.1–M4.7 and notifications, migration `202612101100_dev2_m3_m4_resources_collaboration.sql` and 12 original mock-based regressions. The later integrated evidence above replaces mock-only coverage for key contracts. Shared PostgREST, backups, SMTP and manual acceptance remain open.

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

### Bàn giao phát triển M5 — 12/12/2026

**M5: Development implemented — Pending final acceptance.** Nhánh `feat/dev1-community`, baseline commit trước đợt M5 là `2f8acc5` (HEAD không đổi trong working tree; không ghi cloud; không đánh dấu nghiệm thu thủ công hay production-ready).

- **Rà soát độc lập và sửa lỗi xác nhận:** `campus-reviewer` (`pro` tier) rà soát độc lập toàn bộ migration `202612112300_dev1_m5_administration.sql`, các module backend và frontend M5 (0 lỗi Critical/High). Đã khắc phục toàn bộ 4 lỗi Medium cùng các cải tiến Low an toàn: giữ danh sách khoa đầy đủ cho bộ lọc/form học phần & giảng viên khi đang tìm kiếm `q` hoặc lọc lưu trữ; thêm bộ đếm phiên bản chống ghi đè phản hồi async cũ trên 5 trang/panel quản trị & Karma; bổ sung ánh xạ `INVALID_POST_CONTEXT` (`400`) trong `moderation.rpc.ts`; chặn body không phải object trả `400 VALIDATION_ERROR` thay vì `500` ở 4 validator thủ công; chuẩn hóa biên ngày theo múi giờ local ở nhật ký quản trị; tự lùi trang khi xử lý mục cuối của trang hàng đợi `> 1`; đồng bộ nhãn `RESOLVE_REPORTS_REMOVED` trên `moderation_actions` và bổ sung redaction từ cờ metadata `isAnonymousTarget`; ẩn nút tắt chế tài trên modal truy vết khi mục tiêu là chính mình hoặc nhân sự ngoài thẩm quyền MODERATOR; giữ option khoa đã lưu trữ ở `AcademicInfoForm`; và đưa `await loadCatalog()` chạy trước `setNotice` để loại bỏ race trên danh mục.
- **Kiểm chứng trên snapshot cuối (Windows, Node 22, PostgreSQL 18 loopback, Chrome headless):**
  - `npm.cmd --prefix frontend run typecheck`, `npm.cmd --prefix backend run typecheck`, `npm.cmd run build:frontend` (Vite 6.1.0, 146 modules), `npm.cmd run build:backend`, `git diff --check`: **PASS**.
  - `npm.cmd run test:baseline`: **PASS** — FE **26/26**, BE **17/17** (gồm hồi quy M5), `test:demo` PASS, `test:navigation` PASS.
  - Migration SQL M5 (`202612112300_dev1_m5_administration.sql` sau M1 + M2, bỏ extension native chỉ ở bản input fixture Windows): cài sạch `--fresh-check` (`55487`) và nâng cấp dữ liệu legacy tổng hợp `--upgrade-check` (`55488`, bảo toàn user suspended, Karma 17, follows, legacy reports và backfill audit) đều **PASS** và đã dọn cluster tạm.
  - Tích hợp PostgreSQL kết hợp trên fixture cô lập `55486`: **30/30 PASS** — M1 **7/7** (`M1_USE_M5_FIXTURE=1`), M2 **13/13** (`M2_USE_M5_FIXTURE=1`), M5 **10/10** (T1–T10: grants & audit immutability, reporting scope/dedup/rate-limit, distinct-reporter auto-hide & ADMIN settings, lifecycle & DOCUMENT transitions & exactly-once `-20` Karma, target-grouped queue & audited trace + audit-failure rollback, staff matrix & sanctions/expiry/session non-resurrection/concurrent last-admin guard, catalog admin & archive semantics, role-scoped audit filters, simplified Karma & retired gates).
  - Chrome E2E thật (`m5-local-e2e`, React → Express `m5-local.cjs` → PostgreSQL `55486`, không intercept API): **PASS** toàn bộ 6 nhóm M5.1–M5.6 (chặn truy cập `/admin/moderation` của sinh viên, báo cáo ẩn danh, không lộ danh tính ở queue/audit, truy vết có audit & tự xóa khỏi DOM, tạm ẩn, chế độ chỉ đọc settings & ẩn tab Catalog cho MODERATOR, đình chỉ + thu hồi phiên tức thì, ADMIN khôi phục giữ phiên cũ vô hiệu, tạo/lưu trữ học phần + nhật ký CATALOG, trang Karma đơn giản + bảng vinh danh, kiểm tràn ngang mobile `390px`).
  - Toàn bộ 6 bộ browser fixture và production preview (`smoke`, `all-routes` 22 routes × 2 widths, `regressions`, `demo-dev`, `m1-identity` trên `5177`, và `demo-prod` trên bản build preview mới `4177`): **6/6 PASS**.
- **Outstanding gates:** Manual owner acceptance, shared Supabase migration and backup/restore rehearsal, live PostgREST and RLS/grants checks, and Dev 2 document reporting and legacy task reward retirement remain open. Staff self-moderation (including whether to restrict self-dismissal or self-restoration) remains a final integration governance decision; existing M2 policy was not changed. See the [local M5 setup](M5_ADMINISTRATION_SETUP.md).
- **Final verification:** The owner-approved [M5-D10](PROJECT_SPEC.md#m5-d10--ux-and-shared-integration) is now recorded. The existing shell, API client and notification provider were retained. Sanction notices no longer copy free-text staff reasons; reasons remain in restricted audit records. Notice dispatch is post-commit and does not claim delivery. On the isolated M5 PostgreSQL fixture, M1 real browser/inbox and local HTTP (1/1), M2 real browser, and M5 real browser passed. M5 HTTP/PostgreSQL passed (10/10), including privacy-safe notices, a simulated notice insert failure with a committed sanction, and exactly one +5 document award per recipient/document without self-reward. Backend typecheck, build and targeted M5 regression (3/3) passed.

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
