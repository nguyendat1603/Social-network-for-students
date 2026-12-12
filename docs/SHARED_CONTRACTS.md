# Hợp đồng kỹ thuật dùng chung

## Full-system integration & final code hardening update

The following integration and release-hardening contracts supersede older descriptions of Dev 2 gaps or individual migration sequences below. See the [authoritative deployment handoff](DEPLOYMENT_HANDOFF.md) and [six-migration rollout order](FULL_SYSTEM_SETUP.md). Test adapters and SMTP catchers are not part of production startup.

- **Database privilege & migration safety (`202612121200_release_hardening.sql` + safety amendment on `202612120900`):** All 41 `public` tables (explicitly including the 7 identity tables: `users`, `academic_profiles`, `student_verifications`, `user_skills`, `identity_sessions`, `identity_spent_refresh`, `identity_rate_limits`) have RLS enabled and zero effective table, column, or inherited privileges for `PUBLIC`, `anon`, and `authenticated`. All `m1_*`, `m2_*`, `m5_*`, `campus_*`, and `set_updated_at` functions deny `EXECUTE` to `PUBLIC`/`anon`/`authenticated` and grant `EXECUTE` only to `service_role`. `m5_admin_audit_logs` remains append-only (`SELECT, INSERT` only for `service_role` + immutability trigger); retired SQL06 tables (`marketplace_items`, `marketplace_item_images`, `housing_listings`) are read-only (`SELECT` only for `service_role`). `202612120900` enforces M1/Dev 2/M2/M5/baseline prerequisites and blocks orphaned `PROJECT_GROUP` conversations and invalid `DIRECT` conversation mappings before reconciliation; `202612121200` enforces structural `CHECK` constraints on `public.conversations`.
- **Staff self-moderation governance (finalized policy):** Enforced transactionally inside `public.m2_moderate` across all 4 academic targets (`POST`, `COMMENT`, `COURSE_REVIEW`, `DOCUMENT`), for both named and anonymous content without weakening anonymous queue/audit redaction:
  - Staff (`MODERATOR` and `ADMIN`) **cannot dismiss reports** (`PATCH /moderation/admin/queue/:targetType/:targetId/resolve` with `RESOLVED_DISMISSED`) against their own content (`403 SELF_MODERATION_FORBIDDEN`).
  - Staff **cannot restore** (`POST /moderation/admin/content/:targetType/:targetId/moderate` or legacy `POST /moderation/admin/actions` with `RESTORE_CONTENT`) their own moderated content (`403 SELF_MODERATION_FORBIDDEN`).
  - Audited violation removal (`RESOLVED_REMOVED` / `DELETE_CONTENT`) remains permitted under the existing Karma (`-20` once) and immutable audit contract.
  - Existing account sanction restrictions (`SELF_SANCTION_FORBIDDEN`, `PROTECTED_STAFF_ACCOUNT`, `LAST_ACTIVE_ADMIN_PROTECTED`) and immutable audit logging remain unchanged.
- **Deployment runtime contract:** Production frontend defaults to relative `/api/v1` (same-origin HTTPS rewrite via Vercel `vercel.json` once Developer 2 sets the live backend URL). Production backend requires `NODE_ENV=production`, exact HTTPS `CORS_ORIGIN`, exact HTTPS `SUPABASE_URL`, server-only `SUPABASE_SERVICE_ROLE_KEY`, and independent 64-hex `JWT_ACCESS_SECRET` and `IDENTITY_OTP_PEPPER`. Safe initial `ADMIN` promotion uses `database/admin/promote_initial_admin.sql` requiring exactly one already OTP-verified, password-bearing, `ACTIVE` HUST account.

- **Identity and privacy:** M3 writes and private M4 routes reuse the M1 session and verified gates; SQL also checks live eligibility and group/conversation access. Staff have no workspace or chat bypass. Group discovery requires a live session but not verification, and does not list other groups’ members to outsiders. Projections whitelist named display data (`student_code` remains `null` in the resource uploader alias); email, student code, class and anonymous handle correlations are not provided.
- **Resources:** Existing `/resources` routes and page/limit/total envelope remain. New associations consume `m5_assert_active_catalog` within the write. History remains readable after catalog archival. Owner edits/removal require `PUBLISHED`; hidden/removed resources are not exposed by ordinary routes or duplicate errors. The fingerprint is metadata, not bytes; download has no Karma gate. The shared DOCUMENT report and M2/M5 lifecycle apply. `campus_document_vote` locks the document, updates vote/counters and uses the same `m2_record_karma` primitive in one transaction (`+5` once per recipient/document, no self-vote or reversal).
- **Groups:** Creation, recruiting/capacity updates, review, leadership, removal and task/document writes run transactionally. Group writes serialize on the group row. Membership and chat permission commit or roll back together; removal unassigns incomplete tasks and frees known filled slots. Application decisions are retained when superseded. `DONE` maintains its timestamp without earning Karma. The app withdraws access to group metadata, not externally hosted bytes.
- **Messaging:** Direct chat requires eligible accounts and uses one normalized pair. Sends check current participant access and direct-recipient eligibility. Pages are newest-window-first and rows within the window are chronological. New `meta.nextCursor` values are opaque (exact timestamp plus message UUID); legacy timestamp-only cursors remain accepted. The existing browser REST polling/refresh is retained.
- **Notifications:** `GET /communication/notifications` accepts `page`, `limit` and optional `unread=true`; preserves `data.items` and account-wide `data.unreadCount`, with additional envelope `meta.page/limit/total`. Read one/all only affects the caller’s inbox. Legacy accepted-answer actors require corroborating named question ownership; the actor is suppressed for ambiguous old replies, without changing stored records. `reference_url` is additive; only internal links (including legacy tombstones) are returned. M2/M5 and group notices remain post-commit, identity-safe and best-effort, without delivery claims.

**Contract baseline 1 — 09/12/2026.** [Scope](PROJECT_SPEC.md), [owner file](TEAM_ASSIGNMENT.md), [hiện trạng](IMPLEMENTATION_STATUS.md).

Phần M1, M2 và M5 dưới đây mô tả code đã triển khai: **Development implemented — Pending final acceptance.** Kiểm thử SQL/HTTP/SMTP và browser E2E local đã đạt cho M1/M2/M5; owner đã chấp thuận kiến trúc/phát triển M1/M2 và hoãn toàn bộ nghiệm thu thủ công cùng tích hợp Supabase shared đến giai đoạn tích hợp toàn hệ thống (M1 ghi nhận trước đó có ca xác minh OTP thủ công không thành công, chưa xác định nguyên nhân gốc). Test adapter/catcher chỉ phục vụ local, không thuộc API contract hoặc startup production. Các phần M3/M4 (Dev 2) vẫn giữ các phân biệt baseline/đích. Xem [kết quả](IMPLEMENTATION_STATUS.md) và [gate còn mở](ACCEPTANCE_CHECKLIST.md).

## 1. HTTP, identifiers, errors và pagination (Dev 1)

Hiện tại `backend/src/common/utils/response.util.ts`:

```ts
{ success: true, data: T, meta: { page?: number, limit?: number, total?: number } | null, error: null }
{ success: false, data: null, meta: null, error: { code: string, message: string, details?: unknown } }
```

- Base `/api/v1`, JSON request, `Authorization: Bearer <accessToken>`. Không gửi JWT/query secrets vào URL. Request camelCase; record response hiện có snake_case/aliases, **không rename ngầm**.
- `courses.id`, `users.id`, group/document/post/comment/conversation IDs: UUID strings theo SQL; `courses.code`: mã học phần như `IT3080`, không phải PK. `facultyId/courseId` không hoán đổi với code. Validator nhóm còn nhận integer legacy; DB repo là UUID, không phát sinh integer giả ở code mới.
- Semester `YYYY.1/2/3`; ngày ISO-8601 UTC, validate server. URL ngoài chỉ http/https, không javascript/file/data cho input user; demo generated PDF là fixture riêng.
- List feed/forum/resources: `page=1`, `limit=20`, max 50, meta total là số rows phù hợp; future queue grouping total phải cùng đơn vị item. Mã môn sai trả 404 `COURSE_NOT_FOUND`, không fallback toàn bộ. Unfiltered request chỉ khi không truyền code.
- `apiRequest<T>` vẫn trả `data`. Extension `apiRequestWithMeta<T>` trả `{data,meta}`, `ApiError` có `status,code,details`; không viết API client thứ hai. Shared client refresh một lần, preflight refresh khi JWT sắp hết hạn, chỉ retry GET/HEAD. Không retry write đã gửi; nếu phải refresh sau khi write bị 401, người dùng bấm lại với draft còn nguyên do consumer quản lý.
- Đích: 400 invalid, 401 thiếu/sai/hết phiên, 403 sai quyền/verified/status, 404 không tồn tại/không được thấy public, 409 conflict, 410 retired, 429 cooldown/rate limit, 500 generic. Public error không trả DB message/stack/secrets; log server phải redacted. Đây **chưa được enforce đầy đủ** bởi `errorMiddleware`.
- Runtime prepared: mọi operation `/marketplace...` trả 410 `FEATURE_RETIRED` qua `retiredMarketplaceMiddleware`; FE `/marketplace/*` tombstone không load listing. Giữ read-state notification khi đi link cũ.

## 2. Identity, session, verified và ADMIN/MODERATOR (Dev 1)

`req.user`: `userId,email,role,isVerifiedStudent,anonymousHandle?` đọc mới từ DB qua `authMiddleware`, không lấy từ JWT claims. JWT HS256 có subject/session ID, 10 phút; refresh cookie HttpOnly same-site, max 30 ngày không gia hạn thêm, rotation theo session family và thu hồi cả family khi token đã dùng xuất hiện lại. FE store `setSession(user,accessToken[,legacyRefreshToken])` không giữ refresh trong JS. Dev 2 dùng `userId` làm actor, giữ checks owner/member/participant, không lấy actor/role từ body. `optionalAuth`, `verifiedStudentMiddleware`, `requireRoles(...)` tiếp tục được dùng chung.

Các đường rút gọn dưới đây thuộc `/api/v1/identity`. `/oauth/school/callback` giữ endpoint `501`, không còn dev trust client assertions.

| API | Input/quyền | Output |
| --- | --- | --- |
| POST `/register-edu` | Public, `fullName,email,password,passwordConfirmation` | 202 generic `{email,message,otpTtlSeconds,otpExpiresAt}`; không phân biệt trùng |
| POST `/resend-otp` | Public, `{email}` whitelist HUST | 202 cùng shape; 429 rate limit |
| POST `/verify-otp` | Public, `{email,otpCode,password}` | `{user,accessToken}` + refresh cookie; mật khẩu là bằng chứng tài khoản ban đầu |
| POST `/login` | Public, `{email,password}` | `{user,accessToken}` + refresh cookie |
| POST `/refresh`, `/logout` | Cookie + `X-Campus-Session: 1`, Origin nếu có phải đúng; logout có thể dùng JWT còn hiệu lực | `{user,accessToken}` + cookie mới / `{loggedOut:true}` + clear cookie |
| POST `/forgot-password` | Public, `{email}` legacy cũng được | 202 `{message}` trung tính |
| POST `/reset-password` | Public, `{email,otpCode,password,passwordConfirmation}` | `{message}`, thu hồi mọi phiên cũ |
| GET `/catalog` | Public | Catalog giữ shape |
| GET `/profile/:userId` | Phiên ACTIVE/WARNED, kể cả unverified | Chỉ DTO học thuật theo whitelist kể cả truy vấn chính mình; dùng `/profile/me` cho owner DTO. Guest nhận `401`; response `private, no-store`. |
| GET `/profile/me`, PUT `/profile` | Phiên ACTIVE/WARNED, kể cả unverified; API update strict | Owner DTO; profile và skills ghi atomic |
| PATCH `/anonymous-handle` | Verified + session; `{anonymousHandle}` | Owner DTO, cooldown 30 ngày; client avatar cũ bị bỏ qua |

`/login` và `/verify-otp` dùng cùng header/session origin rule. `refreshToken` không còn ở body/response: đây là thay đổi wire có chủ đích cho auth client Dev 1; Dev 2 gửi request qua client cũ không cần tự thao tác refresh/cookie. Payload lỗi chung `400 INVALID_OTP` cho sai/hết hạn/đã dùng; 202 không bảo đảm thư đã tới. Verify và reset là hai purpose; OTP 5 phút, tối đa 5 lần; 60 giây giữa lần gửi / 5 lần mỗi giờ theo email/purpose, thêm IP buckets. Xác minh chứng minh kiểm soát hộp thư, không chứng nhận đang học.

### Ma trận đích

| Operation | Guest | Unverified ACTIVE | Verified ACTIVE/WARNED | MODERATOR | ADMIN |
| --- | --- | --- | --- | --- | --- |
| Đọc feed/review/resource public PUBLISHED/catalog | Có | Có | Có | Có | Có |
| Đọc hồ sơ học thuật theo ID | Không | Có | Có | Có | Có |
| OTP/register/login/recovery | Public, rate-limit | Own verification | Own recovery | Own recovery | Own recovery |
| GET own profile, PUT own academic fields/skills | Không | Có (trừ verified/status/role/Karma) | Có | Own | Own |
| Đổi anonymous handle | Không | Không | Own + cooldown | Own | Own |
| Đóng góp/vote/download event, nhóm/apply, chat, report | Không | **Không** | Có + owner/member/participant/rules | Theo cùng resource rules | Theo cùng resource rules |
| Queue, trace reported author, hide/restore/soft-remove | Không | Không | Không | Có + reason/audit | Có + reason/audit |
| Warn/suspend/restore sinh viên thường | Không | Không | Không | Có; không self hoặc staff | Có; không self/last admin |
| Permanent ban, quản lý role/staff, catalog/settings | Không | Không | Không | Không | Có + audit |
| Đọc administrative log | Không | Không | Không | Có trong phạm vi moderation | Có |

Không tự động cho ADMIN quyền đọc mọi private conversation/file nhóm. Staff contribution vẫn cần verified flag. Guest/unverified không tham gia group/chat bằng request trực tiếp.

Đích suspension: login/refresh/authenticated requests đều kiểm trạng thái **hiện thời**, không chỉ claim; BANNED/SUSPENDED từ chối authenticated access (public anonymous read vẫn có thể đọc). WARNED vẫn dùng như ACTIVE. Temporary ban chỉ hết khi policy expiry được kiểm và ghi restore; JWT cũ không bypass ban/role downgrade. FE cache không là authorization.

HUST whitelist chính xác `hust.edu.vn`, `sis.hust.edu.vn` (case-insensitive), không mở rộng tự động sang subdomain. Login/recovery vẫn tương thích email của account cũ. M1 không tự hết hạn sanction: SUSPENDED/BANNED thu hồi phiên; restore có audit/expiry là M5. M1 app mount đã gate conversation và workspace/write nhóm, moderation/report cần verified, moderation settings write chỉ ADMIN; chưa thay nghiệp vụ Dev 2. Xem [tích hợp Dev 2](#tích-hợp-dev-2-sau-m1) bên dưới.

## 3. Anonymous identity và ownership flags (Dev 1)

`sanitizeAnonymousAuthor` đã được dùng ở feed/detail, comment/replies, forum và review (list/create), không có cờ moderator bypass.

Đích:
- Public anonymous: chỉ `author: { anonymous_handle, anonymous_avatar: null }`; không real author_id/id/name/MSSV/email/avatar hoặc liên kết profile.
- Public named: real display fields tối thiểu, **không anonymous_handle/avatar**. Profile khác không lộ handle; own profile có thể trả handle cho owner.
- Authenticated own content thêm additive `permissions: { canEdit: boolean, canDelete: boolean, canAcceptAnswer: boolean }`. FE không suy ownership anonymous từ author.id. Anonymous owner không được lộ ID để chữa nút accept.
- Moderator trace chỉ nên ở reported-content admin API, kiểm M/target, audit lý do/actor/time; không optional trace public GET. Audit trace hoàn chỉnh còn thuộc M5.
- Notification actor=null cho reply anonymous và accept của chủ câu hỏi anonymous; áp dụng event mới, không sửa lịch sử. Hủy legacy avatar của authors ở tầng trình bày; không liên kết real profile qua thông tin public. `updatedAt`/`verifiedAt` chính xác, email/MSSV/lớp và handle không có trong profile người khác.

### Tích hợp Dev 2 sau M1

- Backend lấy actor từ `req.user.userId` do `authMiddleware` đọc trạng thái/role/verified hiện tại; không nhận actor từ body hoặc tin dữ liệu FE. Dùng thêm `verifiedStudentMiddleware` tại đóng góp/participation. Giữ ownership của resource, member/role của nhóm và participant của chat kiểm tra phía server dù gate M1 đã pass; staff không bypass tài nguyên riêng.
- Giữ `communicationService`, button DM, DTO/REST và kiểm tra participant/member; target DM khác caller, tồn tại, ACTIVE/WARNED + verified. Dev 1 đã gate mount `/communication/conversations**` và `/study-groups` trừ GET/HEAD discovery; router mới phải duy trì `authMiddleware` + verified ở hành động tương ứng. Có smoke route local, chưa có bằng chứng trên Supabase shared.
- Rà projection `academic_profiles.student_code` trong resource list/detail, member/workspace/task/doc, conversation/participant/sender, notification actor. Chỉ trả public display fields; nếu cần alias trong rollout, trả `null`, không trả MSSV/lớp/email/handle của người khác. Đây là thay đổi Dev 2 chưa triển khai ở M1.
- Notification provider giữ `actorId:null` và không suy từ reference. Dev 2 cần redaction khi đọc legacy `ANSWER_ACCEPTED` liên quan câu hỏi anonymous (cả `actor_id` và actor object; fail closed nếu chưa xác định); giữ row lịch sử, không update/xóa.
- FE giữ `apiRequest<T>` hoặc dùng `apiRequestWithMeta<T>`/`ApiError`; không tự đọc/ghi refresh cookie, không retry write đã gửi. Hồ sơ người khác cần phiên nhưng catalog/nội dung học thuật public giữ contract cũ. Không chuyển hóa demo data thành phiên API.

## 4. Catalog, schema và migration

Dev 1 sở hữu đọc/admin catalog; **giữ** `identityService.getCatalog()` và GET `/identity/catalog`:

```ts
{ faculties: { id: string; code: string; name: string; description: string | null }[];
  courses: { id: string; code: string; name: string; faculty_id: string; credits: number }[] }
```

Dev 2 consume shape này hoặc hierarchy hiện tại; không ghi catalog từ resource/group flow. Mặc định `GET /identity/catalog` chỉ trả bản ghi chưa lưu trữ (giữ nguyên shape); truyền `?includeArchived=true` bổ sung `archived_at`/`is_archived` khi cần đọc lịch sử. Dev 1 cung cấp `catalogAdminService.assertActiveCatalogContext` (`m5_assert_active_catalog`) kiểm khoa/môn/giảng viên tồn tại, chưa lưu trữ và khớp quan hệ khoa để Dev 1/Dev 2 dùng chung khi tạo liên kết mới. Môn phải thuộc khoa khi share resource. UI semester dùng danh mục thực thay hardcode về sau. Lecturer là catalog dùng review; không enrollment.

Baseline có 35 bảng SQL (gồm ledger/reference_url); migration M1 thêm `identity_sessions`, `identity_spent_refresh`, `identity_rate_limits` và cột OTP; migration M2 thêm `course_follows`, `m2_answer_notice_claims`, `posts.owner_removed_at`; migration M5 (`202612112300_dev1_m5_administration.sql`) thêm cột chế tài trên `users`, cột lưu trữ mềm (`archived_at`, `archived_by`, `archive_reason`) trên `faculties`/`courses`/`lecturers`, bảng nhật ký bất biến `m5_admin_audit_logs`, các chỉ mục/ràng buộc và các RPC `m5_*` (thu hồi quyền trực tiếp `anon`/`authenticated`). Supabase SDK dùng server key, JWT backend **không tự tạo auth.uid()**. Service-role bypass RLS nên permission check server bắt buộc. Không đổi kiến trúc thành Supabase Auth/Prisma/Redis.

Future migration có version + rollback/backfill plan, riêng Dev 1/Dev 2 theo TEAM_ASSIGNMENT; shared users/catalog do Dev 1. Không áp dụng migration trong baseline chuẩn bị. Không auto-seed khi start/build/test. Cloud schema/policy/grants phải xác minh trên DB đã định danh.

## 5. M3 resources và group documents (Dev 2)

Hiện tại `resourceHubService.uploadResource` → POST `/resources/upload` JSON:

```ts
{ facultyId: string; courseId: string; semester: string; docType: DocumentType;
  title: string; description?: string | null; fileUrl: string; fileName: string;
  previewUrl?: string | null; fileSize?: number }
```

`documents` có uploader_id/faculty_id/course_id/semester/doc_type/file_url/preview_url/file_name/file_size/file_sha256/status. `DocumentType`: MIDTERM_EXAM/FINAL_EXAM/ASSIGNMENT_PROJECT/LECTURE_SLIDE/SUMMARY_NOTE.

Đích URL-first: không bytes upload, không checksum-content/OCR/scanning claim; metadata size không đo được thì không giả số. Preview iframe/link có fallback không embed được; download mở external URL và ghi event nếu hợp lệ, **không kiểm quota theo Karma**. GET public chỉ PUBLISHED; own list/edit/gỡ metadata có owner/status checks. Các endpoint quản lý cá nhân là công việc Dev 2, không cần đổi API chung của Dev 1.

`GroupStorageService.uploadGroupDocument`: POST `/study-groups/:groupId/documents`, `{title,fileUrl,fileName?,fileSizeBytes?}`; workspace trả documents. Metadata `group_documents` chỉ member hiện tại được đọc/ghi; không public list/share leak. Rời nhóm thu hồi metadata/chat membership theo transaction policy. **External URL vẫn có thể truy cập nếu đã biết**, Campus Social không thu hồi bytes/permission bên host ngoài; UI phải nói rõ. Private upload infrastructure chỉ làm khi owner duyệt riêng, không mặc định cần để hoàn thành URL-first.

Dev 1 attachment render dùng URL/type/name; muốn storage mới phải qua contract Dev 2, không tự xây upload service.

## 6. Group/chat REST (Dev 2)

Giữ existing `studyGroupService`/BE services và membership LEAD/MEMBER, Kanban TODO/IN_PROGRESS/REVIEW/DONE. Membership approve + slot/capacity + chat participant phải nhất quán/idempotent (backlog), không cấp participant trước approval.

`communicationService` (FE), `DirectMessageService`, `GroupChatService`, `CommunicationRepository` (BE):

| Interface hiện tại | Contract giữ |
| --- | --- |
| POST `/communication/conversations/direct` `{targetUserId,initialMessage?}` | Get/create DIRECT theo normalized pair key; khác self, target tồn tại, auth+verified đích; trả conversation `{id,type,...}` |
| GET `/communication/conversations` | Chỉ hội thoại tham gia, giữ participants/latest_message aliases |
| GET `/communication/conversations/:conversationId/messages?cursor=` | Chỉ participant; API hiện ASC+50 có lỗi history. Dev 2 sửa consistent cursor, giữ mảng response cho client cũ; bổ sung cursor metadata bằng extension nếu cần |
| POST cùng path messages | `{content?,messageType?,fileUrl?,fileName?,fileSizeBytes?}`; server chọn sender từ auth, text hoặc URL; no fake SYSTEM từ user |

SQL conversation type `DIRECT/PROJECT_GROUP/COURSE_CHANNEL`; TypeScript cũ có `COURSE_GROUP` là drift backlog, **không triển khai course channel mới**. Messages dùng attachment_url/name; file_url/name là response aliases.

Đích polling/refresh tối giản; phải xem được tin mới và history, hủy/bỏ stale result khi đổi convId, gửi lỗi giữ draft. Không WebSocket/Redis/typing/presence. GET messages hiện ghi last_read_at nên không dùng để “read-only cloud smoke”.

Preparation thêm `StartDirectMessageButton` tại danh sách member: dùng existing service, ẩn demo/self/unverified; **server verified/status enforcement vẫn là backlog Dev 1/2**, không tin nút ẩn là bảo mật.

## 7. Notifications (Dev 2 provider, Dev 1 caller)

BE `RealtimeNotificationService.dispatchNotification` trong `modules/communication/services/realtime-notification.service.ts`:

```ts
type DispatchNotificationPayload = {
  recipientId: string; actorId?: string | null;
  type: 'POST_REPLY' | 'ANSWER_ACCEPTED' | 'GROUP_INVITE' |
        'APPLICATION_STATUS' | 'TASK_DEADLINE' | 'KARMA_REWARD';
  title: string; body: string; referenceUrl?: string | null;
};
// Hiện tại Promise<record | null>; self-notification skip; lỗi persist log rồi null.
```

| Sự kiện nghiệp vụ | Type / recipient / link |
| --- | --- |
| Comment mới | POST_REPLY / chủ post (khác actor), actor null nếu anonymous / `/feed/posts/:postId` |
| Accept answer | ANSWER_ACCEPTED / chủ answer khác người chọn / post detail; actor null nếu thao tác làm lộ anonymous question owner |
| Apply | GROUP_INVITE / LEAD / `/study-groups/:groupId/workspace` |
| Approve/reject | APPLICATION_STATUS / applicant / workspace khi approved, `/study-groups` khi rejected |
| Nhắc deadline (tùy chọn scheduler sau) | TASK_DEADLINE / assignee hiện là member / workspace |
| Reward (tùy chọn thông báo) | KARMA_REWARD / recipient / `/karma` |
| M5 sanctions and moderation | `POST_REPLY` with `actorId: null`; account notices link to `/profile`, content notices omit a link. Use fixed, identity-safe copy (never staff-entered reasons). Dispatch after the transaction commits; the API confirms the action, not notification delivery. No new enum or provider. |

Contract đích: UUID recipient/actor, không self, title/body không secrets/identity correlations; referenceUrl chỉ internal path được giữ lại. Old `/marketplace/*` đi tombstone, không xóa notification.

GET `/communication/notifications` → `{items,unreadCount}`, count toàn tài khoản; PATCH `/communication/notifications/read` `{notificationId?}`, bỏ ID = all của caller, `{updated:boolean}`. FE dispatch `NOTIFICATIONS_READ_EVENT` (`mxh-hssv:notifications-read`) **sau success**; bell poll 20s + reload event, list còn 30 item. Ownership recipient phải server enforce. Caller dùng một service này, không insert notifications trực tiếp/duplicate queue. Dev 2 bổ sung safe failure/idempotency nếu cần; không biến thất bại notification thành thành công giả của nghiệp vụ chính.

## 8. Moderation, legacy và Karma (Dev 1 provider)

Academic target mới chỉ **POST/COMMENT/DOCUMENT/COURSE_REVIEW**. Reasons LEAKED_EXAM/HARASSMENT_TOXIC/COPYRIGHT_WRONG_DOC/SPAM. REPORT_TARGET_TYPES/types còn legacy để đọc lịch sử, không cho submit/action mới vào Marketplace; SCAM_HOUSING chỉ lịch sử.

Visibility đích: PUBLISHED đọc public; HIDDEN_PENDING_REVIEW ẩn khỏi list/detail/interactions thông thường; DELETED là **soft removal** (đừng xóa row). Owner/admin API có thể xem theo quyền; restore ghi PUBLISHED, update accepted pointers/counters/review aggregate/reward theo policy. Report unique reporter-target; tồn tại/visibility target, verified reporter và thresholds phải được test.

M5 hoàn thiện quy trình quản trị và kiểm duyệt trong phạm vi Dev 1 (`202612112300_dev1_m5_administration.sql`, `moderation.routes.ts`, [thiết lập M5](M5_ADMINISTRATION_SETUP.md)):
- Báo cáo học thuật (`POST /moderation/reports`, verified) chấp nhận `POST`/`COMMENT`/`COURSE_REVIEW`/`DOCUMENT`; từ chối mục tiêu ngoài phạm vi `400`, từ chối Marketplace/Housing/`SCAM_HOUSING` `410 FEATURE_RETIRED`, chặn trùng `409 DUPLICATE_REPORT` và giới hạn tần suất `429 REPORT_RATE_LIMIT`. Auto-hide chỉ `AUTO_HIDE` (ngưỡng nguyên `1..50`) đếm theo số người báo cáo phân biệt trong giao dịch `m2_submit_report`, không tự trừ Karma hay chế tài user.
- Hàng đợi `GET /moderation/admin/queue` gom nhóm theo mục tiêu với `meta.total` tính theo nhóm, không lộ tác giả ẩn danh. Kiểm duyệt nội dung qua `PATCH /moderation/admin/queue/:targetType/:targetId/resolve` hoặc `POST /moderation/admin/content/:targetType/:targetId/moderate` (`HIDE_CONTENT`/`RESTORE_CONTENT`/`DELETE_CONTENT`) hỗ trợ đủ 4 loại kể cả `DOCUMENT` (`PUBLISHED` ↔ `HIDDEN_PENDING_REVIEW` → `DELETED`, không dùng `APPROVED` cũ), giữ nguyên invariant M2 và trừ `-20` Karma tối đa một lần.
- Truy vết tác giả ẩn danh chỉ đi qua `POST /moderation/admin/trace-anonymous` (`POST`/`COMMENT`/`COURSE_REVIEW` đã có báo cáo, lý do `>= 10` ký tự), ghi `m5_admin_audit_logs` (`TRACE_ANONYMOUS_AUTHOR`) trước khi trả dữ liệu trong cùng giao dịch (lỗi audit tự rollback), phản hồi `Cache-Control: private, no-store` và chỉ hiển thị tạm trên FE.
- Quản trị user (`GET /moderation/admin/users`, `POST .../sanction`, `POST .../restore`): `WARN`, `TEMPORARY_BAN` (`1`/`7`/`30` ngày), `PERMANENT_BAN`, `RESTORE_USER`; `SUSPENDED`/`BANNED` thu hồi ngay phiên M1; hết hạn tạm đình chỉ tự khôi phục `ACTIVE` + audit `SYSTEM` (`SUSPENSION_EXPIRED`) nhưng không hồi sinh phiên đã thu hồi; `MODERATOR` không khóa vĩnh viễn và không chế tài nhân sự; chặn tự chế tài và khóa chống mất `ADMIN` hoạt động cuối cùng.
- Quản trị catalog (`GET/POST/PATCH /moderation/admin/catalog/...`, archive/restore) chỉ dành cho `ADMIN`, dùng lưu trữ mềm, kiểm duy nhất mã không phân biệt hoa thường và ràng buộc cha/con khi lưu trữ hoặc khôi phục.
- Nhật ký quản trị (`GET /moderation/admin/audit-logs`, `GET /moderation/admin/actions`) bất biến ở tầng DB (không cấp `UPDATE`/`DELETE` + trigger bảo vệ), phân phạm vi theo vai trò (`MODERATOR` chỉ thấy moderation/sanction/trace; `ADMIN` thấy toàn bộ gồm catalog/settings) và che danh tính mục tiêu ẩn danh.
- Academic Karma (`GET /moderation/karma/{me,history,privileges,leaderboard}`): đơn giản hóa thành ghi nhận đóng góp, giữ `recordKarmaTransaction` cho Dev 2, gỡ bỏ giới hạn tải/tạo nhóm theo hạng, và trả `410 FEATURE_RETIRED` cho bulk recalculation cũ.

Legacy preparation: `/marketplace/*` FE tombstone, API 410; new legacy report/action 410; auto-mod legacy no-op. Admin chỉ dismiss legacy reports để lưu lịch sử (`ARCHIVED_LEGACY`) qua RPC giao dịch `m5_archive_legacy_reports`, append `moderation_actions.action_taken='ARCHIVE_LEGACY_REPORT'` và `m5_admin_audit_logs`, không restore/remove listing/đổi điểm. Không drop/alter SQL06.

### Karma service giữ chữ ký hiện tại

```ts
recordKarmaTransaction({
  userId: string, actorUserId?: string, actionType: string,
  pointsDelta: number, referenceType: string, referenceId: string
}): Promise<void>
```

Dev 2 gọi **`academicKarmaService`** thay vì tự update users.karma_points/insert ledger.

| Sự kiện đích đơn giản | Delta / idempotency |
| --- | --- |
| ANSWER_ACCEPTED | +15, reference COMMENT/commentId, một lần/recipient/answer |
| DOCUMENT_UPVOTED | +5, DOCUMENT/documentId, một lần/recipient/document, không mỗi voter |
| POST_OR_COMMENT_UPVOTED | +2, POST hoặc COMMENT/id, một lần/content, không mỗi voter |
| CONTENT_REMOVED_VIOLATION | -20, academic target/id, một lần/remove-confirmed event |
| Task / giveaway mới | **Không thưởng toàn hệ thống ở bản đích**; task caller hiện còn cần Dev 2 bỏ; giveaway đã dừng trong preparation |

No self-reward, no farming qua toggle. Bản đầu không đảo điểm khi unvote/đổi accepted; label là ghi nhận đóng góp một lần, không tổng phiếu hiện thời. Giữ historical ledger cả reward cũ; không tự recalc/trừ điểm giveaway. Restore không tự phát lại reward. Không quota download/tier gate/custom-group privilege; UI có thể hiển thị score/history đơn giản.

Unique `(user_id,action_type,reference_type,reference_id)` dedup event non-null một lần, **không có voter**. Shared `recordKarmaTransaction` giữ chữ ký và dùng primitive SQL chung với M2: insert ledger + cộng/trừ điểm trong cùng transaction; duplicate no-op, lỗi khác rollback. M2 giữ eligibility của positive vote hiện có (`UPVOTE` hoặc `HELPFUL`), không thưởng `DOWNVOTE`, không thêm điểm khi đổi giữa hai loại tích cực và không đảo điểm khi bỏ vote/đáp án. Không chạy cân lại Karma lịch sử trong migration. Dev 2 giữ service call hiện có; tích hợp môi trường shared chưa kiểm.

### M2 — API và consistency

- `GET /feed` và `GET /course-reviews/forum/search` trả mảng + `meta.page/limit/total`. `answered=true|false` chỉ lọc QUESTION; forum giữ `onlyAccepted=true` cũ. `scope=COURSE` cần `courseCode` hoặc `courseId`; dùng primary **hoặc** tag hợp lệ. Code rỗng/sai cú pháp: 400; code đúng cú pháp nhưng không có: 404. Tìm chuỗi literal trong title/content, sắp xếp có ID tie-breaker. `comment_count` đếm toàn bộ node PUBLISHED đi được từ root PUBLISHED của post PUBLISHED.
- `PATCH/DELETE /feed/posts/:postId` cho chủ bài; PATCH chỉ title, `contentBody`, URL `attachments`, `courseTagIds`. `DELETE` trả `{postId}`; đánh dấu owner removal khác moderation, giữ lịch sử. Create cũng nhận `courseTagIds`. Quyền từ session; `permissions` chỉ bật trên nguồn cho phép, không dựa vào tên/ID DTO.
- Vote giữ `POST …/vote`; gửi `{voteType, set:true}` để đặt trạng thái đích idempotent, `voteType:null` hủy. Client legacy không gửi `set` vẫn toggle theo hành vi cũ; client hiện tại không retry write. DTO trả `currentVote` cho chính viewer. Root answer: PATCH route cũ; `DELETE /feed/posts/:postId/accepted-answer` bỏ chọn. `karmaAwarded` là số điểm thực ghi trong giao dịch, không phải trạng thái delivery.
- `GET /feed/follows`, `PUT/DELETE /feed/follows/:courseCode`: chỉ verified actor, danh sách riêng, không nhận userId từ client. Follow unknown → 404; unfollow unknown là no-op. Catalog hiện không có cờ archive; FK dọn quan hệ nếu entry bị xóa khỏi catalog theo quy trình M5.
- Review giữ routes và năm tiêu chí: mặc định anonymous, conflict 409 theo unique key kể cả lecturer null. Aggregate khóa theo course, chỉ PUBLISHED. Không thêm API cho sửa/xóa review cá nhân.
- Comment/accept gọi provider Dev 2 sau commit, `actorId:null` cho actor ẩn danh. Notification claim theo answer ngăn gửi lại khi đổi/xóa/chọn lại; không bảo đảm delivery/retry sau lỗi. Chưa thay schema notifications hoặc sửa projection lịch sử của Dev 2. Xem [thiết lập M2](M2_COMMUNITY_SETUP.md).

## 9. UI/demo/test contract

Giữ `MainLayout → CampusAppShell`, `courseNavigation(code)` năm tab và existing URLs, loading/empty/error/retry/mobile/focus `useDialog`. Dev 2 chỉ sửa module CSS, shared shell do Dev 1.

Demo store `enter('gakusei','4444')` chỉ sessionStorage; `apiRequest` intercept GET fixtures và chặn mọi write trước fetch. Public preview không tạo JWT; backend không đọc/trust demo headers/localStorage. Test negative API với demo flag phải vẫn 401. Không coi fixture privacy mẫu là production serializer đã an toàn.

Tests chỉ dùng `.invalid`/synthetic IDs; no env/DB trong Node tests, browser fixture chặn API. DB integration cần project được owner duyệt, migrations riêng + backup strategy, không chạy khi setup/build.
