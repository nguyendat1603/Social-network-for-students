# Phân công chính thức và quy trình độc lập

Phân công này **thay mọi phân công cũ**, đặc biệt đề xuất giao M5/catalog cho Dev 2 trong audit local. Mỗi developer sở hữu **frontend + backend + business rules + schema changes + security + tests** của module mình.

## 1. Owner duy nhất

| Owner | Business | Technical implementations |
| --- | --- | --- |
| **Dev 1** | **M1, M2, M5** | `frontend/src/features/{identity,feed,course-review,moderation}/`; BE `backend/src/modules/{identity,feed,course-review,moderation}/`; các services/types FE cùng tên |
| **Dev 2** | **M3, M4** | `frontend/src/features/{resource-hub,study-group,communication}/`; BE `backend/src/modules/{resource-hub,study-group,communication}/`; các services/types FE cùng tên |

Giữ cấu trúc kỹ thuật hiện có. `course-review` thuộc M2; `communication` phục vụ M4 + shared notifications, không là module thứ sáu.

## 2. Shared files và dịch vụ

| Phần dùng chung | Người được sửa chính | Người còn lại sử dụng thế nào |
| --- | --- | --- |
| Auth/session/status/roles, `backend/src/common/middlewares/{auth,verified-student,anonymous-context,role}*`, JWT/profile utils | Dev 1 | Dev 2 dùng `req.user.userId`, auth/verified middleware; không tự viết auth hoặc tin client role |
| FE `services/api.client.ts`, `store/auth.store.ts`, auth/anonymous hooks/types | Dev 1 | Dev 2 chỉ gọi service hiện hành; thay đổi additive theo contract, test mock trong module mình |
| `router.tsx`, `config/{routes.config,navigation.config,course-navigation}.ts`, shared shell/breadcrumb/layouts | Dev 1 | Dev 2 giữ route hiện tại; gửi patch ngắn cho owner nếu cần thêm route. Không sửa router đồng thời |
| `components/common`, `CampusIcon`, `index.css`, `assets/styles/{global,variables,campus-pages}.css` | Dev 1 | Dev 2 style component/module CSS riêng và reuse tokens; không tạo shell/design system riêng |
| Messaging/notifications, `communicationService`, `RealtimeNotificationService`, DTO communication | Dev 2 | Dev 1 gọi cùng service, giữ recipient/actor/reference rules; không duplicate producer/storage |
| Karma/moderation/constants, catalog read/admin, `identity/catalog` | Dev 1 | Dev 2 dùng GET catalog và `recordKarmaTransaction`; không gọi DB catalog/points để tự quản trị |
| File/document URL/access contract | Dev 2 | Dev 1 hiển thị attachment URL theo contract, không giả private storage/bytes upload |
| `backend/src/app.ts`, env config, package/lockfiles, root scripts, AGENTS và official docs | Dev 1 (integration owner) | Dev 2 không thêm dependency hay mount mới tùy ý; đề xuất patch, giữ script chuẩn |
| `demo/sample-data.ts`, `demo/demo.fixtures.ts`, shared browser harness, baseline regression tests | Dev 1 (integration owner) | Dev 2 giữ fixture tương thích; test module riêng không cần đổi shared mock |
| `database/schema/01,02,04,08`, Prisma identity model | Dev 1 | Không sửa schema miền người khác |
| `database/schema/03,05,07` | Dev 2 | Không sửa schema miền người khác |
| SQL06 retirement | Giữ nguyên, owner dự án duyệt riêng | Không ai drop/data-cleanup trong backlog thường |

File test module thuộc owner module; notification tests thuộc Dev 2, shared navigation/demo tests thuộc Dev 1. Không assign cùng một shared implementation cho hai người.

## 3. Database/migration và dependency chưa hoàn thiện

- Schema legacy dùng để tra cứu; thay đổi tương lai dùng **migration riêng có version**, tên `YYYYMMDDHHMM_dev1_<purpose>.sql` hoặc `..._dev2_...`. Không sửa migration đã merge, không auto-run.
- Mỗi người dùng DB dev riêng do owner định danh; staging tích hợp chung chỉ ghi khi được duyệt. Shared change vào `users`/catalog/role/status do Dev 1; Dev 2 chỉ tham chiếu UUID/FK.
- Theo [SHARED_CONTRACTS](SHARED_CONTRACTS.md). Nếu provider bên kia chưa có, viết test fake cùng interface; không giả runtime auth/điểm/thông báo thành công hoặc thêm API cạnh tranh.
- Interface additive đã xác định không cần tái thiết kế. Nếu buộc thay shared signature/schema ngoài contract: dừng riêng phần đó, gửi đề xuất cho owner; tiếp tục phần độc lập khác. Không hứa “không bao giờ cần phối hợp”.

## 4. Nhánh và cách giao việc cho agent

Sau khi owner merge preparation PR, ghi lại **cùng merge SHA trên main** vào task hai người:
- Dev 1: `dev1/academic-community-admin`.
- Dev 2: `dev2/resources-collaboration`.

Mỗi developer tự tạo nhánh từ đúng baseline sau được phép trong task, giao AI agent đọc AGENTS và năm docs chính thức, nêu rõ owner, nhóm feature và acceptance IDs. Làm theo vertical slice (UI/API/rules/migration/test), tự debug/verify, cập nhật IMPLEMENTATION_STATUS cho dòng thuộc mình. Không rebase/merge/push tự động nếu task chưa cho phép.

Giữ local `.gitignore`/env/`locals/` cá nhân ngoài commit; không dùng `git add .` khi có thay đổi người khác. Không chép tài liệu ignored vào official docs dưới dạng link bắt buộc người khác không đọc được.

## 5. Tích hợp và nghiệm thu cuối

1. Mỗi nhánh cung cấp diff, tests thực chạy, migration plan, API compatibility và giới hạn còn lại.
2. Owner/integration owner review shared-file changes, quyền/privacy, schema; chỉ merge bằng PR sau cho phép, không force.
3. Tích hợp vào main/staging theo thứ tự: Dev 1 auth/status/catalog/contracts trước; Dev 2 consumer tương thích sau. Có thể merge từng slice, không đợi toàn bộ module mới test.
4. Chạy lại typecheck/build/baseline, tests module và DB integration trên staging đã duyệt; manual checklist hai user/role/mobile/anonymous/chat/moderation.
5. Owner ký acceptance; build/demo xanh **không thay nghiệm thu thật**. Preparation branch chỉ chuẩn bị nền, không xác nhận backlog đã xong.

## 6. Final Release & Deployment Responsibility Assignment (Post-Integration)

With all five application modules and 33 feature groups implemented and locally integrated on `integration/full-system` (preserving each developer's historical module ownership above), the project owner finalized the remaining release and deployment responsibilities:

- **Developer 1 (Minh) — Completed:** Application source code, security hardening and defect resolution, automated regression/PostgreSQL verification, deployment-related source configuration (`.vercelignore`, `backend/src/config/env.config.ts`, `frontend/src/config/api.config.ts`, `.env.example` templates, safe initial admin SQL template), Git publication on `integration/full-system`, and authoritative technical documentation including [DEPLOYMENT_HANDOFF.md](DEPLOYMENT_HANDOFF.md). Developer 1 does not register cloud hosting accounts, manage infrastructure credentials, or operate shared deployments.
- **Developer 2 (Dat) — Active Deployment Owner:** All external accounts and infrastructure; administration of the existing shared Supabase project `mxh-hssv`; database backup, restore rehearsal, preflight/postflight execution, and versioned migration rollout; backend hosting selection and provisioning; existing Vercel project `campus-social-students` frontend hosting and same-origin API rewrite; SMTP account and HUST OTP configuration; production environment variables and credentials; live website deployment and verification; and publishing [DEPLOYMENT_RESULT.md](DEPLOYMENT_RESULT.md).
