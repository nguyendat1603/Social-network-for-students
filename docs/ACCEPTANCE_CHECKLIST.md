# Checklist nghiệm thu

Checklist là **yêu cầu đích**, không dấu “đã hoàn thành”. [Status](IMPLEMENTATION_STATUS.md) ghi evidence từng baseline. Ghi rõ SHA, người test, environment, command/result và case chưa chạy khi bàn giao.

Use the [authoritative deployment handoff](DEPLOYMENT_HANDOFF.md) (and [local verification setup](FULL_SYSTEM_SETUP.md)) for `integration/full-system`. All manual acceptance checkboxes remain open. For deployment, use the **six-version** migration order (`202612090900` through `202612121200_release_hardening.sql`) and verify with `database/checks/post_migration_verify.sql`.

## 1. Gate tự động cho mọi PR

```powershell
npm --prefix frontend run typecheck
npm --prefix backend run typecheck
npm run build:frontend
npm run build:backend
npm run test:baseline
git diff --check
```

Node baseline: FE nav/demo/notifications; backend regression scope/HTTP retired/mocks. Không kết nối DB. Bổ sung tests thực cho module, không đổi kỳ vọng chỉ để xanh.

Browser fixture (Node 22 + Chrome Windows; `CHROME_PATH` override nếu cần):

```powershell
# Terminal 1: chỉ frontend, không backend
npm --prefix frontend run dev -- --host 127.0.0.1 --port 5177 --strictPort
# Terminal 2:
node frontend/tests/campus-shell.browser.cjs http://127.0.0.1:5177
node frontend/tests/campus-shell.browser.cjs http://127.0.0.1:5177 all-routes
node frontend/tests/campus-shell.browser.cjs http://127.0.0.1:5177 regressions
node frontend/tests/campus-shell.browser.cjs http://127.0.0.1:5177 demo-dev
node frontend/tests/campus-shell.browser.cjs http://127.0.0.1:5177 m1-identity
```

Sau build, chạy preview riêng `npm --prefix frontend run preview -- --host 127.0.0.1 --port 4177 --strictPort`, rồi `node frontend/tests/campus-shell.browser.cjs http://127.0.0.1:4177 demo-prod`.

Fixture browser intercept API, auth giả chỉ trong profile tạm; screenshot/profile nằm dưới `%LOCALAPPDATA%/Temp/opencode`. Đây **không là E2E backend/DB**. Không chạy browser logged-in trên unidentified DB.

## 2. M1 — Dev 1

**Development implemented — Pending final acceptance.** Owner hoãn nghiệm thu thủ công của cả sáu nhóm đến giai đoạn tích hợp cuối. Đã ghi nhận vướng mắc với SMTP inbox tạm và xác minh OTP thủ công không thành công; nguyên nhân gốc chưa xác nhận. Các ô bên dưới không được tick chỉ từ bằng chứng tự động.

- [ ] **M1.1** HUST email hợp lệ đăng ký/nhận OTP thật; sai domain, expired/wrong/replayed OTP, max attempts, cooldown/resend/rate-limit, mail lỗi có xử lý.
- [ ] **M1.2** Login/logout/expiry/refresh rotation/revocation; logout và password reset làm vô hiệu phiên theo contract, không infinite retry.
- [ ] **M1.3** Recovery một lần có TTL, không enumeration, reset sai/expired token bị chặn, không lộ credential.
- [ ] **M1.4** Own profile/skills read/write/reload; unique MSSV; unverified chỉ sửa field được phép, không tự verified/role/status/Karma.
- [ ] **M1.5** Public named response không handle, anonymous không real ID/name/avatar/MSSV; nested/comment/review/notification/profile/errors không correlation; owner dùng permission flags; moderator trace có audit.
- [ ] **M1.6** Auth matrix backend: guest/unverified/verified/outsider/MODERATOR/ADMIN; staff không mặc định đọc private chat; forged body/role/demo flag không bypass.

M1 đã có evidence SQL/HTTP/SMTP loopback và browser fixtures ([status](IMPLEMENTATION_STATUS.md), [setup](M1_IDENTITY_SETUP.md)). Giữ ô chưa tick cho đến khi owner xác nhận Supabase/PostgREST thật, inbox, TLS/cookie, reload/restart/multi-tab, account sanction + hai tài khoản, privacy Dev 2 (MSSV và legacy notification) và quy trình trace có audit (M5). Không chạy test write trên DB chưa định danh.

Kiểm thử tự động `m1-local-e2e` đạt: Chrome → Express thật → adapter test → PostgreSQL loopback thật + SMTP local. `m1-local-inbox` đạt việc hiển thị thư trên hai URL loopback. Xem [setup](M1_IDENTITY_SETUP.md#nghiệm-thu-thủ-công-chỉ-ở-local-không-cần-supabase-cloud). Đây không phải PostgREST hay nghiệm thu thủ công và không thay gate dưới.

### M1 — Gate tích hợp Supabase shared hoãn đến giai đoạn cuối

Owner đã cho phép preflight cloud **chỉ đọc** ngày 11/12/2026 ([kết quả](IMPLEMENTATION_STATUS.md#supabase-shared--preflight-chỉ-đọc-11122026)). Chưa tick gate nào: các bước ghi, rehearsal restore và nghiệm thu shared vẫn cần xác nhận môi trường và phê duyệt riêng ở đợt tích hợp cuối.

- [ ] **Preflight/backup:** xác nhận đúng dự án được duyệt và quyền tới DB; kiểm backup có thể khôi phục; chạy read-only preflight, kiểm schema drift, extension, normalized-email collisions và snapshot dữ liệu trước khi apply.
- [ ] **Migration:** kiểm thứ tự schema/version và compatibility với migration M2/M5/Dev 2; apply M1 một lần nếu chưa có, transaction, postflight bảo toàn ID/account/academic/history và ghi version. Không seed hay reset DB shared.
- [ ] **RLS/grants:** thử trực tiếp từ `anon`, `authenticated`, `service_role`, gồm raw tables, column grants, view/RPC drift, sensitive fields và app owner/guest boundary; không ghi key vào evidence.
- [ ] **PostgREST thực:** SDK → schema cache → RPC names/arguments/result/error trong môi trường shared; chạy luồng M1 và role/status/cạnh tranh với tài khoản tổng hợp qua browser → API → DB.
- [ ] **SMTP thật:** sender/provider đã xác minh, TLS, inbox HUST được phép, delivery/bounce và phát OTP VERIFY/RESET không lộ thông tin. Inbox loopback không thay gate này.
- [ ] **Cookie/HTTPS production:** HTTPS same-site, CORS/CSRF, Secure/HttpOnly, no-store, reload/restart, multi-tab, hết hạn/replay/thu hồi/logout.
- [ ] **Cross-module:** kiểm member/participant/owner và quyền người nhận DM, bỏ MSSV/email/lớp/handle khỏi DTO không phải owner, redaction legacy anonymous notification, trace/audit M5; không đổi owner Dev 2.
- [ ] **Advisories:** rà lại Zod high runtime và tsx/esbuild dev; cập nhật có kiểm tương thích hoặc ghi quyết định chấp nhận rủi ro trước phát hành. Không coi giới hạn body local là fix dependency.
- [ ] **Nghiệm thu thủ công:** ghi bằng chứng riêng cho từng ô M1.1–M1.6 ở trên, chạy lại truy cập inbox và xác minh OTP end-to-end, ghi nhận nguyên nhân nếu lỗi tái diễn. Chỉ owner xác nhận hoàn tất sau kết quả thực tế.

## 3. M2 — Dev 1

**Development implemented — Pending final acceptance.** Owner đã chấp thuận báo cáo phát triển cùng kiến trúc cốt lõi của M2 và quyết định hoãn toàn bộ nghiệm thu thủ công M1 và M2 đến giai đoạn tích hợp và nghiệm thu toàn hệ thống (sau khi hoàn tất các module được giao). Có bằng chứng PostgreSQL/HTTP loopback và Chrome local hai phiên thật; xem [kết quả](IMPLEMENTATION_STATUS.md#bàn-giao-phát-triển-m2--11122026) và [lệnh chạy/ca thử](M2_COMMUNITY_SETUP.md). Toàn bộ ô bên dưới giữ mở đến khi owner nghiệm thu trực tiếp. Shared Supabase cần backup/restore đã kiểm, thứ tự M1 → M2, grants/PostgREST và phối hợp notifications; chưa thực hiện ghi hay seed shared.

- [ ] **M2.1** Feed campus/khoa/môn đúng scope/PUBLISHED; năm tab giữ code, detail giữ breadcrumb.
- [ ] **M2.2** Owner tạo/sửa/gỡ bài, người khác không sửa; tags/attachments/status giữ nhất quán, không xóa audit.
- [ ] **M2.3** Comment/reply cùng post; invalid parent, hidden/deleted post/parent bị chặn; counters không lost update.
- [ ] **M2.4** Vote/toggle/switch đúng counters/unique/idempotency, không tự farm Karma hoặc vote hidden target.
- [ ] **M2.5** Chỉ tác giả QUESTION accept comment cùng post (kể cả own anonymous question); concurrent request không nhiều accepted; reward đúng contract.
- [ ] **M2.6** Search/filter/paging/error; code không tồn tại không trả toàn hệ thống.
- [ ] **M2.7** Follow/unfollow idempotent, reload giữ theo user, không chỉ state local.
- [ ] **M2.8** Review/kinh nghiệm hợp lệ, unique theo kỳ, 5 score hiện hành; aggregate cập nhật hide/restore/remove; anonymous đúng.

## 4. M3 — Dev 2

- [ ] **M3.1** Faculty-course nhất quán, semesters/types đúng dữ liệu, catalog lỗi khác rỗng.
- [ ] **M3.2** URL-first tạo đúng metadata; reject unsafe URL/invalid input, không hardcode size hay hứa hash bytes.
- [ ] **M3.3** Lọc khoa/môn/kỳ/loại/từ khóa và paging; invalid course/error không empty-success.
- [ ] **M3.4** Preview embed/link fallback, download URL rõ host ngoài; không quota theo Karma; hidden/removed metadata không public.
- [ ] **M3.5** Vote/toggle/concurrent counters và một lần contribution recognition; self/retry không farm.
- [ ] **M3.6** Own list/edit/gỡ metadata; outsider không quản lý; reports/history giữ, không tự xóa file ngoài.

## 5. M4 — Dev 2

- [ ] **M4.1** Search/discover/recruiting/course filter và errors.
- [ ] **M4.2** Create/manage/reopen-close recruitment, valid slot/capacity gồm LEAD, lỗi giữa chừng không orphan group.
- [ ] **M4.3** Apply/approve/reject; không approve lại hoặc quá chỗ khi hai request đồng thời; membership/chat/notification nhất quán.
- [ ] **M4.4** Member/LEAD transfer/leave/remove; không bỏ nhóm không có LEAD, người bị loại mất workspace/chat/doc metadata access.
- [ ] **M4.5** Create/edit assignment/deadline/status/delete task cơ bản; assignee member, invalid date/outsider denied, không bắt PM nâng cao/scheduler.
- [ ] **M4.6** Chỉ member đọc/ghi group document metadata, paste URL trực tiếp không lộ metadata private; UI nêu rõ URL ngoài không thể thu hồi quyền bytes.
- [ ] **M4.7** Hai user bắt đầu DM từ member context, không self/unverified/outsider chat; history >50 và nhận tin bằng poll/refresh; stale A→B không ghi đè, gửi lỗi giữ draft.

## 6. M5 — Dev 1

**Development implemented — Pending final acceptance.** Toàn bộ 6 nhóm tính năng M5.1–M5.6 đã hoàn tất triển khai, rà soát độc lập, sửa lỗi xác nhận và đạt kiểm thử tự động trên snapshot cuối (tích hợp PostgreSQL kết hợp M1+M2+M5 30/30, migration fresh/upgrade, Chrome E2E thật `m5-local-e2e` và 6 bộ browser fixture/preview); xem [kết quả](IMPLEMENTATION_STATUS.md#bàn-giao-phát-triển-m5--12122026) và [hướng dẫn chạy](M5_ADMINISTRATION_SETUP.md). Toàn bộ ô bên dưới giữ mở cho đến khi owner nghiệm thu thủ công và hoàn tất gate tích hợp Supabase shared (backup/restore rehearsal, preflight chống trùng mã/email catalog, thứ tự M1 → M2 → M5, PostgREST và RLS/grants).

- [ ] **M5.1** Report mở được từ academic content; verified, target hợp lệ/được thấy, duplicate/rate-limit/threshold reason đúng.
- [ ] **M5.2** Queue thấy hidden content, hide/soft-remove/restore đúng permission và status; metadata review, counters/accepted refs/aggregate/points và audit nhất quán; **staff self-moderation**: staff cannot dismiss reports on or restore their own named/anonymous content (`403 SELF_MODERATION_FORBIDDEN`), while peer moderation and audited violation removal (`-20` Karma once) remain permitted.
- [ ] **M5.3** Warn/suspend/restore user; ADMIN/MODERATOR matrix; login/refresh/token cũ bị suspend chặn ngay; no self/last-admin lockout.
- [ ] **M5.4** ADMIN quản trị faculty/course/lecturer, code unique, tránh cascade phá lịch sử, non-admin denied.
- [ ] **M5.5** Actor/target/reason/time/result, hide/restore/settings/catalog/user actions có audit; log không bị user sửa; lỗi persist không giả thành công.
- [ ] **M5.6** Reward một lần theo contract, atomic ledger/total, duplicate khác DB lỗi, history giữ, không quyền học tập theo tier.
- [ ] **M5-D10** Verify the UX v2 administration and student flows, including loading/empty/error, confirmation, pagination, and responsive states. Verify privacy-safe notices and no false delivery claim against the shared notification provider.

## 7. Cross-module/retirement/demo gates

- [ ] Câu hỏi anonymous → reply → accepted → Karma → notification không lộ author correlation.
- [ ] Resource share → find → preview/download → vote → owner manage → report/hide/restore không stale visibility.
- [ ] Group approval → workspace/task/doc/chat → remove member → từ chối mọi private request cũ.
- [ ] Bell/list/read one/read all toàn tài khoản đúng recipient, failure không thay read-state, link nội bộ hợp lệ.
- [ ] `/marketplace`/`/marketplace/housing/...` tombstone; không nav/form/listing fetch; mọi API prefix 410; no new reports/rewards legacy.
- [ ] Legacy reports/actions/ledger/messages/notifications vẫn giữ; archive legacy report không restore/delete listing hay đổi điểm; SQL06 không đổi.
- [ ] Demo dev/production preview không token/session thật, write bị chặn trước fetch, backend không nhận demo authorization; profile/admin blocked.
- [ ] Desktop/mobile 1440/390/320px, không overflow; loading/empty/error/retry, dialog focus/Tab/Escape, five course tabs đúng code.

## 8. Gate DB/security trước phát hành

Chỉ trên DB `mxh-hssv` / staging đã định danh bởi Developer 2: backup + restore rehearsal; preflight (`full_system_preflight.sql`, `m1_supabase_preflight.sql` via `psql`); apply chỉ các migration còn thiếu theo đúng thứ tự 6 phiên bản đến `202612121200_release_hardening.sql`; `post_migration_verify.sql` đạt 0 lỗi; kiểm tra PostgREST live (`anon`/`authenticated` bị từ chối trên toàn bộ 41 bảng kể cả 7 bảng identity và mọi RPC, `service_role` hoạt động, `m5_admin_audit_logs` chỉ append, SQL06 chỉ đọc); HTTPS cookie/CORS/CSRF/SMTP HUST thực; và safe initial ADMIN promotion (`promote_initial_admin.sql`). Không claim production-ready trước khi Developer 2 ghi `docs/DEPLOYMENT_RESULT.md` và owner ký checklist nghiệm thu thủ công.
