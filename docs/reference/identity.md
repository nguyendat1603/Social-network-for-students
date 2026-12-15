# M1 · Tài khoản và hồ sơ

Tra cứu theo mã nguồn `1e677ae`. Xem [hợp đồng chung](../SHARED_CONTRACTS.md) và [trạng thái triển khai](../IMPLEMENTATION_STATUS.md) khi xác định phạm vi nghiệm thu.

Khi gặp lỗi phiên, kiểm tra header `X-Campus-Session: 1`, Origin và đường dẫn cookie. Callback SSO trả 501. Route catalog đứng trước middleware đặt `no-store`.

Điểm gắn router trong [app.ts L38](../../backend/src/app.ts#L38). Các điều kiện dưới đây mô tả middleware xác thực và vai trò. Service có thể kiểm tra thêm quyền trên từng bản ghi.

## Tra nhanh

| Phương thức | Đường dẫn tương đối | Điều kiện tại router |
| --- | --- | --- |
| GET | `/catalog` | Không gắn middleware xác thực |
| GET | `/auth-mode` | Không gắn middleware xác thực |
| POST | `/register-edu` | Loopback khi bật demo |
| POST | `/resend-otp` | Loopback khi bật demo |
| POST | `/verify-otp` | Loopback khi bật demo · Kiểm tra header phiên |
| POST | `/forgot-password` | Loopback khi bật demo |
| POST | `/reset-password` | Loopback khi bật demo |
| POST | `/login` | Kiểm tra header phiên |
| POST | `/refresh` | Kiểm tra header phiên |
| POST | `/logout` | Kiểm tra header phiên |
| POST | `/oauth/school/callback` | Không gắn middleware xác thực |
| GET | `/profile/me` | Đăng nhập |
| GET | `/profile/:userId` | Đăng nhập |
| PUT | `/profile` | Đăng nhập |
| PATCH | `/anonymous-handle` | Đăng nhập · Đã xác minh |

## Lần theo mã xử lý

Các tên dưới đây chỉ phản ánh lời gọi trực tiếp. Đối chiếu [quy tắc kiểm tra đầu vào](../../backend/src/modules/identity/identity.validation.ts) trước khi tạo dữ liệu thử.

### `GET /api/v1/identity/catalog`

- Khai báo tại [identity.routes.ts L49](../../backend/src/modules/identity/identity.routes.ts#L49)
- Dữ liệu đọc trực tiếp gồm `req.query.includeArchived`
- Lời gọi nghiệp vụ gồm `identityRepository.listFacultiesAndCourses`

### `GET /api/v1/identity/auth-mode`

- Khai báo tại [identity.routes.ts L53](../../backend/src/modules/identity/identity.routes.ts#L53)
- Dữ liệu đọc trực tiếp gồm `req.ip`

### `POST /api/v1/identity/register-edu`

- Khai báo tại [identity.routes.ts L59](../../backend/src/modules/identity/identity.routes.ts#L59)
- Dữ liệu đọc trực tiếp gồm `req.body`
- Kiểm tra đầu vào gồm `registerEduSchema`
- Lời gọi nghiệp vụ gồm `identityService.registerWithEduEmail`

### `POST /api/v1/identity/resend-otp`

- Khai báo tại [identity.routes.ts L61](../../backend/src/modules/identity/identity.routes.ts#L61)
- Dữ liệu đọc trực tiếp gồm `req.body`
- Kiểm tra đầu vào gồm `resendOtpSchema`
- Lời gọi nghiệp vụ gồm `identityService.resendEduOtp`

### `POST /api/v1/identity/verify-otp`

- Khai báo tại [identity.routes.ts L63](../../backend/src/modules/identity/identity.routes.ts#L63)
- Dữ liệu đọc trực tiếp gồm `req.body`
- Kiểm tra đầu vào gồm `verifyOtpSchema`
- Lời gọi nghiệp vụ gồm `identityService.verifyEduOtp`

### `POST /api/v1/identity/forgot-password`

- Khai báo tại [identity.routes.ts L65](../../backend/src/modules/identity/identity.routes.ts#L65)
- Dữ liệu đọc trực tiếp gồm `req.body`
- Kiểm tra đầu vào gồm `resendOtpSchema`
- Lời gọi nghiệp vụ gồm `identityService.forgotPassword`

### `POST /api/v1/identity/reset-password`

- Khai báo tại [identity.routes.ts L67](../../backend/src/modules/identity/identity.routes.ts#L67)
- Dữ liệu đọc trực tiếp gồm `req.body`
- Kiểm tra đầu vào gồm `resetPasswordSchema`
- Lời gọi nghiệp vụ gồm `identityService.resetPassword`

### `POST /api/v1/identity/login`

- Khai báo tại [identity.routes.ts L69](../../backend/src/modules/identity/identity.routes.ts#L69)
- Dữ liệu đọc trực tiếp gồm `req.body`
- Kiểm tra đầu vào gồm `loginSchema`
- Lời gọi nghiệp vụ gồm `identityService.login`

### `POST /api/v1/identity/refresh`

- Khai báo tại [identity.routes.ts L71](../../backend/src/modules/identity/identity.routes.ts#L71)
- Lời gọi nghiệp vụ gồm `identityService.refresh`

### `POST /api/v1/identity/logout`

- Khai báo tại [identity.routes.ts L78](../../backend/src/modules/identity/identity.routes.ts#L78)
- Lời gọi nghiệp vụ gồm `identityService.logout`

### `POST /api/v1/identity/oauth/school/callback`

- Khai báo tại [identity.routes.ts L88](../../backend/src/modules/identity/identity.routes.ts#L88)

### `GET /api/v1/identity/profile/me`

- Khai báo tại [identity.routes.ts L91](../../backend/src/modules/identity/identity.routes.ts#L91)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`
- Lời gọi nghiệp vụ gồm `academicProfileService.getAcademicProfile`

### `GET /api/v1/identity/profile/:userId`

- Khai báo tại [identity.routes.ts L93](../../backend/src/modules/identity/identity.routes.ts#L93)
- Tham số đường dẫn gồm `userId`
- Dữ liệu đọc trực tiếp gồm `req.params.userId`
- Lời gọi nghiệp vụ gồm `academicProfileService.getAcademicProfile`

### `PUT /api/v1/identity/profile`

- Khai báo tại [identity.routes.ts L95](../../backend/src/modules/identity/identity.routes.ts#L95)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.body`
- Kiểm tra đầu vào gồm `updateAcademicProfileSchema`
- Lời gọi nghiệp vụ gồm `academicProfileService.updateAcademicProfile`

### `PATCH /api/v1/identity/anonymous-handle`

- Khai báo tại [identity.routes.ts L97](../../backend/src/modules/identity/identity.routes.ts#L97)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.body`
- Kiểm tra đầu vào gồm `updateAnonymousHandleSchema`
- Lời gọi nghiệp vụ gồm `changeAnonymousHandle`
