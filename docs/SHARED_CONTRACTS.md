# Hợp đồng kỹ thuật dùng chung

**Contract baseline 1 — 09/12/2026.** [Scope](PROJECT_SPEC.md), [owner file](TEAM_ASSIGNMENT.md), [hiện trạng](IMPLEMENTATION_STATUS.md).

**“Hiện tại”** là source có trong nhánh chuẩn bị. **“Đích”** là cam kết hai developer cần triển khai sau; không được coi bản chuẩn bị đã sửa auth/privacy/moderation/chat. Không đổi directory/API/schema chỉ vì đổi business modules.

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
- `apiRequest<T>` FE hiện chỉ trả `data`, bỏ meta và Error code/status; **Dev 1 bổ sung additive** `apiRequestWithMeta<T>` trả `{data,meta}` và typed `ApiError` (`status,code,details`) trong cùng file, giữ chữ ký/semantics `apiRequest` cho consumer cũ. Dev 2 dùng API hiện tại trước, mock wrapper mục tiêu trong tests khi cần paging; không viết client thứ hai. Dev 1 tự quản refresh/retry, không retry write không idempotent.
- Đích: 400 invalid, 401 thiếu/sai/hết phiên, 403 sai quyền/verified/status, 404 không tồn tại/không được thấy public, 409 conflict, 410 retired, 429 cooldown/rate limit, 500 generic. Public error không trả DB message/stack/secrets; log server phải redacted. Đây **chưa được enforce đầy đủ** bởi `errorMiddleware`.
- Runtime prepared: mọi operation `/marketplace...` trả 410 `FEATURE_RETIRED` qua `retiredMarketplaceMiddleware`; FE `/marketplace/*` tombstone không load listing. Giữ read-state notification khi đi link cũ.

## 2. Identity, session, verified và ADMIN/MODERATOR (Dev 1)

Hiện tại `common/utils/jwt.util.ts:JwtUserPayload` và `req.user`: `userId,email,role,isVerifiedStudent,anonymousHandle?`. FE profile DTO `types/identity.types.ts:AcademicProfile`, store `setSession(user,accessToken,refreshToken)`. Dev 2 chỉ dùng `userId` làm actor, không lấy author/userId do body client để quyết định quyền.

Hiện có POST `/identity/register-edu`, `/verify-otp`, `/resend-otp`, `/login`, `/refresh`; GET `/profile/me`, `/profile/:userId`; PUT `/profile`, PATCH `/anonymous-handle` (đường rút gọn ở đoạn này đều thuộc `/identity`). SSO callback hiện disabled mặc định, **không là yêu cầu release**.

### Ma trận đích

| Operation | Guest | Unverified ACTIVE | Verified ACTIVE/WARNED | MODERATOR | ADMIN |
| --- | --- | --- | --- | --- | --- |
| Đọc feed/review/resource public PUBLISHED/catalog | Có | Có | Có | Có | Có |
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

Dev 1 hoàn thiện refresh rotation/revocation/logout server, recovery token một lần/TTL, email OTP thật; thêm POST `/identity/logout`, `/identity/forgot-password`, `/identity/reset-password` như extension **đích chưa tồn tại**, không thay endpoint login/refresh của Dev 2. Public recovery response không tiết lộ email đã đăng ký.

HUST whitelist chính xác `hust.edu.vn`, `sis.hust.edu.vn` (case-insensitive), không toàn bộ `.edu`. Backend hiện whitelist rộng hơn, profile PUT hiện đòi V; Dev 1 điều chỉnh theo ma trận, **Dev 2 không tự vá middleware khác**.

## 3. Anonymous identity và ownership flags (Dev 1)

`common/middlewares/anonymous-context.middleware.ts:sanitizeAnonymousAuthor` và serializers feed/comment/review hiện có lỗi: named response mang cả real author và anonymous_handle. **Chưa sửa trong preparation**.

Đích:
- Public anonymous: chỉ `author: { anonymous_handle, anonymous_avatar }`; không real author_id/id/name/MSSV/email/avatar hoặc liên kết profile.
- Public named: real display fields tối thiểu, **không anonymous_handle/avatar**. Profile khác không lộ handle; own profile có thể trả handle cho owner.
- Authenticated own content thêm additive `permissions: { canEdit: boolean, canDelete: boolean, canAcceptAnswer: boolean }`. FE không suy ownership anonymous từ author.id. Anonymous owner không được lộ ID để chữa nút accept.
- Moderator trace chỉ ở reported-content admin API, kiểm M/target, audit lý do/actor/time; không optional trace public GET.
- Notification actor=null cho hoạt động anonymous; body/reference không vô tình lộ danh tính. Test public/named/nested/own/mod khác nhau.

## 4. Catalog, schema và migration

Dev 1 sở hữu đọc/admin catalog; **giữ** `identityService.getCatalog()` và GET `/identity/catalog`:

```ts
{ faculties: { id: string; code: string; name: string; description: string | null }[];
  courses: { id: string; code: string; name: string; faculty_id: string; credits: number }[] }
```

Dev 2 consume shape này hoặc hierarchy hiện tại; không ghi catalog từ resource/group flow. Môn phải thuộc khoa khi share resource. UI semester dùng danh mục thực thay hardcode về sau. Lecturer là catalog dùng review; không enrollment.

35 bảng SQL (gồm ledger/reference_url); Supabase SDK dùng server key, JWT backend **không tự tạo auth.uid()**. Service-role bypass RLS nên permission check server bắt buộc. Không đổi kiến trúc thành Supabase Auth/Prisma/Redis.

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
| Moderation legacy/current | Giữ POST_REPLY + `/profile` để không đổi enum trong preparation; Dev 1 không tự thêm DB enum |

Contract đích: UUID recipient/actor, không self, title/body không secrets/identity correlations; referenceUrl chỉ internal path được giữ lại. Old `/marketplace/*` đi tombstone, không xóa notification.

GET `/communication/notifications` → `{items,unreadCount}`, count toàn tài khoản; PATCH `/communication/notifications/read` `{notificationId?}`, bỏ ID = all của caller, `{updated:boolean}`. FE dispatch `NOTIFICATIONS_READ_EVENT` (`mxh-hssv:notifications-read`) **sau success**; bell poll 20s + reload event, list còn 30 item. Ownership recipient phải server enforce. Caller dùng một service này, không insert notifications trực tiếp/duplicate queue. Dev 2 bổ sung safe failure/idempotency nếu cần; không biến thất bại notification thành thành công giả của nghiệp vụ chính.

## 8. Moderation, legacy và Karma (Dev 1 provider)

Academic target mới chỉ **POST/COMMENT/DOCUMENT/COURSE_REVIEW**. Reasons LEAKED_EXAM/HARASSMENT_TOXIC/COPYRIGHT_WRONG_DOC/SPAM. REPORT_TARGET_TYPES/types còn legacy để đọc lịch sử, không cho submit/action mới vào Marketplace; SCAM_HOUSING chỉ lịch sử.

Visibility đích: PUBLISHED đọc public; HIDDEN_PENDING_REVIEW ẩn khỏi list/detail/interactions thông thường; DELETED là **soft removal** (đừng xóa row). Owner/admin API có thể xem theo quyền; restore ghi PUBLISHED, update accepted pointers/counters/review aggregate/reward theo policy. Report unique reporter-target; tồn tại/visibility target, verified reporter và thresholds phải được test.

**Hiện tại** moderation vẫn `.delete()` học thuật, query sai users/profile và document restore APPROVED; Dev 1 sửa sau, preparation không sửa ngoài retirement. Reports/ledger/history luôn giữ.

Legacy preparation: `/marketplace/*` FE tombstone, API 410; new legacy report/action 410; auto-mod legacy no-op. Admin chỉ dismiss legacy reports để lưu lịch sử (`ARCHIVED_LEGACY`), append `moderation_actions.action_taken='ARCHIVE_LEGACY_REPORT'` (cột VARCHAR hiện có), không restore/remove listing/đổi điểm. Không drop/alter SQL.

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

Unique hiện tại `(user_id,action_type,reference_type,reference_id)` phù hợp event non-null một lần, **không có voter**. Target Dev 1: insert ledger + delta atomic, duplicate unique skip nhưng lỗi DB khác phải throw; hiện tại swallow mọi lỗi/lost update vẫn tồn tại. Dev 2 test spy cùng signature/constant; không mock thành công trong production. Khi provider chưa xong, hoàn thành module với service call hiện có và đánh dấu integration unverified.

## 9. UI/demo/test contract

Giữ `MainLayout → CampusAppShell`, `courseNavigation(code)` năm tab và existing URLs, loading/empty/error/retry/mobile/focus `useDialog`. Dev 2 chỉ sửa module CSS, shared shell do Dev 1.

Demo store `enter('gakusei','4444')` chỉ sessionStorage; `apiRequest` intercept GET fixtures và chặn mọi write trước fetch. Public preview không tạo JWT; backend không đọc/trust demo headers/localStorage. Test negative API với demo flag phải vẫn 401. Không coi fixture privacy mẫu là production serializer đã an toàn.

Tests chỉ dùng `.invalid`/synthetic IDs; no env/DB trong Node tests, browser fixture chặn API. DB integration cần project được owner duyệt, migrations riêng + backup strategy, không chạy khi setup/build.
