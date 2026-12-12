# Campus Social

Mạng xã hội học thuật **lấy học phần làm trung tâm**, dành cho sinh viên HUST, quy mô đồ án 5 sinh viên với **2 developer full-stack đang triển khai**.

**Đang phát triển, chưa production-ready.** UI/API hiện diện không đồng nghĩa OTP email, authorization, storage hay nghiệp vụ đã được nghiệm thu. Xem [hiện trạng và lỗi đã biết](docs/IMPLEMENTATION_STATUS.md).

The integration branch (`integration/full-system`) preserves all five modules, Campus Social UX v2, and both developers' histories, and includes final code/SQL hardening and deployment source preparation. **For complete, self-contained deployment execution by Developer 2, start with [docs/DEPLOYMENT_HANDOFF.md](docs/DEPLOYMENT_HANDOFF.md).** For isolated local verification, see [docs/FULL_SYSTEM_SETUP.md](docs/FULL_SYSTEM_SETUP.md). Local verification is not live Supabase/PostgREST/SMTP verification or owner manual acceptance.

## Tài liệu chính thức

1. [Deployment Handoff (Authoritative Developer 2 Runbook)](docs/DEPLOYMENT_HANDOFF.md).
2. [Đặc tả 5 module / 33 nhóm tính năng](docs/PROJECT_SPEC.md).
3. [Phân công Dev 1 / Dev 2 và ownership file](docs/TEAM_ASSIGNMENT.md).
4. [Hợp đồng tích hợp và quyết định chung](docs/SHARED_CONTRACTS.md).
5. [Checklist nghiệm thu](docs/ACCEPTANCE_CHECKLIST.md).
6. [Trạng thái triển khai / kết quả kiểm tra](docs/IMPLEMENTATION_STATUS.md).
7. [Hướng dẫn cho coding agent](AGENTS.md).

Các tài liệu tám module cũ trong `docs/` là **tham khảo lịch sử**, không được ghi đè năm tài liệu chính thức trên. [Mục lục](docs/README.md).

## Phạm vi và người phụ trách

| Module | Owner cả frontend/backend/database/test |
| --- | --- |
| M1 — Identity & Student Profile | Dev 1 |
| M2 — Academic Community (gồm Q&A và review môn) | Dev 1 |
| M3 — Academic Resource Hub (URL-first) | Dev 2 |
| M4 — Study Groups & Collaboration (gồm chat REST) | Dev 2 |
| M5 — Administration & Moderation (gồm catalog/Karma) | Dev 1 |

Thông báo do Dev 2 phụ trách; shell/course navigation/API client/auth do Dev 1 phụ trách. Marketplace/Housing đã ngừng ở tầng ứng dụng: URL cũ là trang thông báo, API cũ trả `410 FEATURE_RETIRED`; **schema/dữ liệu/lịch sử vẫn giữ**.

## Stack đang sử dụng

- FE: React 18.3, TypeScript 5.7, Vite 6, React Router 7, Zustand, CSS/CSS Modules, Campus Social UX v2.
- BE: Node.js, Express 4.21, TypeScript, Zod, JWT, scrypt; REST `/api/v1`.
- DB runtime: Supabase JavaScript SDK 2.50 (server only) + PostgreSQL. Apply the [six versioned migrations in exact order](docs/DEPLOYMENT_HANDOFF.md#25-exact-rollout-order-distinguishing-unapplied-vs-already-applied-environments); **do not use `prisma db push`**.
- Tài liệu/file hiện chia sẻ URL/metadata; chat/thông báo REST, polling/refresh chấp nhận được. Không yêu cầu Redis, Socket.IO, OCR/AI, SSO hay pipeline upload.
- Node **22 LTS** đã được dùng kiểm tra baseline; cài riêng dependency hai package, root không phải npm workspace.

## Setup local

```powershell
npm --prefix backend ci
npm --prefix frontend ci
```

Chỉ tạo env khi chưa có, không ghi đè cấu hình cá nhân:

```powershell
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
if (!(Test-Path frontend/.env)) { Copy-Item frontend/.env.example frontend/.env }
```

Backend cần `SUPABASE_URL`, server-only key, `JWT_ACCESS_SECRET`, `IDENTITY_OTP_PEPPER`, `NODE_ENV`, `CORS_ORIGIN` và cấu hình SMTP để gửi OTP. HUST allowlist cố định `hust.edu.vn`/`sis.hust.edu.vn`. FE dùng `VITE_API_BASE_URL`; mọi `VITE_*` là công khai, **không chứa service-role/JWT secrets**. Đọc [thiết lập và migration M1](docs/M1_IDENTITY_SETUP.md) trước khi thử đăng ký/đăng nhập thật.

Chỉ kết nối DB development/staging đã được owner định danh. Không chạy seed, migration hay SQL lên project không rõ. SQL cũ không phải migration nâng cấp tự động; DB cloud/RLS chưa được xác minh. Các lệnh `seed:*` còn trong package để tham khảo, **không là bước setup mặc định**.

```powershell
npm run dev -- --no-open
```

Lệnh trên chạy BE `localhost:4000`, chờ health rồi FE `localhost:5173`; cần env/dependency và cổng trống. Health chỉ kiểm HTTP, không chứng minh DB. Chạy riêng: `npm run dev:backend`, `npm run dev:frontend`.

### Local Academic Demonstration (Demo Auth Mode)

To demonstrate the full application locally with real Supabase persistence without external SMTP delivery:

1. In `backend/.env`, set:
   - `NODE_ENV=development`
   - `HOST=127.0.0.1`
   - `CORS_ORIGIN=http://localhost:5173`
   - `AUTH_DEMO_MODE=true`
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and two independent 64-hex secrets for `JWT_ACCESS_SECRET` and `IDENTITY_OTP_PEPPER`
2. Start both servers locally: `npm run dev`
3. Open `http://localhost:5173/register-edu`, enter any valid email address, full name, and password (10–100 characters), then verify with the fixed OTP **`123456`**.
4. Log in normally at `http://localhost:5173/login`. Password recovery (`/forgot-password`) with OTP **`123456`** works **only for demo-created accounts**.

Security guarantees:
- `AUTH_DEMO_MODE` is `false` by default (preserving HUST-only `@hust.edu.vn`/`@sis.hust.edu.vn` registration and real email OTP outside demo mode).
- Backend startup rejects `AUTH_DEMO_MODE=true` in `production` or with non-loopback `HOST`/`CORS_ORIGIN`.
- Demo-created accounts are persisted in Supabase with normal scrypt password hashing, JWTs, and `VERIFIED_STUDENT` authorization (never auto-`ADMIN`), and demo OTP cannot verify or reset existing real accounts.

### Demo không cần backend

```powershell
npm --prefix frontend run dev -- --host 127.0.0.1
```

Mở `/login`, dùng **`gakusei / 4444`** (thông tin sample công khai). Demo chỉ đọc fixtures, không tạo JWT hoặc quyền API; preview production được phép. Profile/admin cần đăng nhập thật. Demo/build không chứng minh tích hợp DB.

## Kiểm tra

```powershell
npm --prefix frontend run typecheck
npm --prefix backend run typecheck
npm run build:frontend
npm run build:backend
npm run test:baseline
git diff --check
```
`test:baseline` gồm test FE, regression API Marketplace/identity không dùng DB, và demo/navigation. Browser fixture dùng Chrome/Node 22, không gửi request tới DB; hướng dẫn trong [checklist](docs/ACCEPTANCE_CHECKLIST.md). Suite PostgreSQL M1 là opt-in riêng.

[Hướng dẫn M2](docs/M2_COMMUNITY_SETUP.md) có môi trường nghiệm thu Windows tách biệt, tài khoản synthetic và lệnh test PostgreSQL/Chrome thực.

## Lịch sử phối hợp

Owner duyệt và merge `chore/shared-development-baseline` trước. Hai developer bắt đầu từ **cùng merge SHA trên main**, dùng nhánh riêng theo [TEAM_ASSIGNMENT](docs/TEAM_ASSIGNMENT.md). Không dùng local main cũ `fcf62c2`. Không commit/push/merge tự động bằng agent khi task chưa cho phép.
//updsau