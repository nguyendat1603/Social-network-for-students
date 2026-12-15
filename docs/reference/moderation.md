# M5 · Quản trị và kiểm duyệt

Tra cứu theo mã nguồn `1e677ae`. Xem [hợp đồng chung](../SHARED_CONTRACTS.md) và [trạng thái triển khai](../IMPLEMENTATION_STATUS.md) khi xác định phạm vi nghiệm thu.

Quyền ở tiền tố admin áp dụng trước điều kiện riêng của catalog và thao tác sửa settings. Kiểm tra thêm trường hợp người xử lý chính là tác giả nội dung.

Điểm gắn router trong [app.ts L66](../../backend/src/app.ts#L66). Các điều kiện dưới đây mô tả middleware xác thực và vai trò. Service có thể kiểm tra thêm quyền trên từng bản ghi.

## Tra nhanh

| Phương thức | Đường dẫn tương đối | Điều kiện tại router |
| --- | --- | --- |
| GET | `/karma/me` | Đăng nhập |
| GET | `/karma/history` | Đăng nhập |
| GET | `/karma/privileges` | Đăng nhập |
| GET | `/karma/leaderboard` | Đăng nhập |
| POST | `/reports` | Đăng nhập · Đã xác minh |
| GET | `/admin/queue` | Đăng nhập · MODERATOR hoặc ADMIN |
| PATCH | `/admin/queue/:targetType/:targetId/resolve` | Đăng nhập · MODERATOR hoặc ADMIN |
| POST | `/admin/content/:targetType/:targetId/moderate` | Đăng nhập · MODERATOR hoặc ADMIN |
| POST | `/admin/trace-anonymous` | Đăng nhập · MODERATOR hoặc ADMIN |
| POST | `/admin/actions` | Đăng nhập · MODERATOR hoặc ADMIN |
| GET | `/admin/actions` | Đăng nhập · MODERATOR hoặc ADMIN |
| GET | `/admin/audit-logs` | Đăng nhập · MODERATOR hoặc ADMIN |
| GET | `/admin/users` | Đăng nhập · MODERATOR hoặc ADMIN |
| POST | `/admin/users/:userId/sanction` | Đăng nhập · MODERATOR hoặc ADMIN |
| POST | `/admin/users/:userId/restore` | Đăng nhập · MODERATOR hoặc ADMIN |
| GET | `/admin/settings` | Đăng nhập · MODERATOR hoặc ADMIN |
| PATCH | `/admin/settings/:reasonCode` | Đăng nhập · ADMIN |
| GET | `/admin/catalog` | Đăng nhập · ADMIN |
| POST | `/admin/catalog/faculties` | Đăng nhập · ADMIN |
| PATCH | `/admin/catalog/faculties/:id` | Đăng nhập · ADMIN |
| POST | `/admin/catalog/faculties/:id/archive` | Đăng nhập · ADMIN |
| POST | `/admin/catalog/faculties/:id/restore` | Đăng nhập · ADMIN |
| POST | `/admin/catalog/courses` | Đăng nhập · ADMIN |
| PATCH | `/admin/catalog/courses/:id` | Đăng nhập · ADMIN |
| POST | `/admin/catalog/courses/:id/archive` | Đăng nhập · ADMIN |
| POST | `/admin/catalog/courses/:id/restore` | Đăng nhập · ADMIN |
| POST | `/admin/catalog/lecturers` | Đăng nhập · ADMIN |
| PATCH | `/admin/catalog/lecturers/:id` | Đăng nhập · ADMIN |
| POST | `/admin/catalog/lecturers/:id/archive` | Đăng nhập · ADMIN |
| POST | `/admin/catalog/lecturers/:id/restore` | Đăng nhập · ADMIN |

## Lần theo mã xử lý

Các tên dưới đây chỉ phản ánh lời gọi trực tiếp. Đối chiếu [quy tắc kiểm tra đầu vào](../../backend/src/modules/moderation/moderation.validation.ts) trước khi tạo dữ liệu thử.

### `GET /api/v1/moderation/karma/me`

- Khai báo tại [moderation.routes.ts L13](../../backend/src/modules/moderation/moderation.routes.ts#L13)
- Hàm xử lý [getMyKarma L30](../../backend/src/modules/moderation/moderation.controller.ts#L30)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.query`
- Kiểm tra đầu vào gồm `validateKarmaHistoryQuery`
- Lời gọi nghiệp vụ gồm `moderationService.getMyKarma`

### `GET /api/v1/moderation/karma/history`

- Khai báo tại [moderation.routes.ts L14](../../backend/src/modules/moderation/moderation.routes.ts#L14)
- Hàm xử lý [getMyKarmaHistory L41](../../backend/src/modules/moderation/moderation.controller.ts#L41)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.query`
- Kiểm tra đầu vào gồm `validateKarmaHistoryQuery`
- Lời gọi nghiệp vụ gồm `moderationService.getMyKarmaHistory`

### `GET /api/v1/moderation/karma/privileges`

- Khai báo tại [moderation.routes.ts L15](../../backend/src/modules/moderation/moderation.routes.ts#L15)
- Hàm xử lý [getMyPrivileges L52](../../backend/src/modules/moderation/moderation.controller.ts#L52)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`
- Lời gọi nghiệp vụ gồm `moderationService.getMyPrivileges`

### `GET /api/v1/moderation/karma/leaderboard`

- Khai báo tại [moderation.routes.ts L16](../../backend/src/modules/moderation/moderation.routes.ts#L16)
- Hàm xử lý [getLeaderboard L62](../../backend/src/modules/moderation/moderation.controller.ts#L62)
- Dữ liệu đọc trực tiếp gồm `req.query`
- Kiểm tra đầu vào gồm `validateKarmaLeaderboardQuery`
- Lời gọi nghiệp vụ gồm `moderationService.getLeaderboard`

### `POST /api/v1/moderation/reports`

- Khai báo tại [moderation.routes.ts L19](../../backend/src/modules/moderation/moderation.routes.ts#L19)
- Hàm xử lý [submitReport L72](../../backend/src/modules/moderation/moderation.controller.ts#L72)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.body`
- Kiểm tra đầu vào gồm `validateSubmitReport`
- Lời gọi nghiệp vụ gồm `moderationService.submitReport`

### `GET /api/v1/moderation/admin/queue`

- Khai báo tại [moderation.routes.ts L27](../../backend/src/modules/moderation/moderation.routes.ts#L27)
- Hàm xử lý [getModerationQueue L83](../../backend/src/modules/moderation/moderation.controller.ts#L83)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.query`
- Kiểm tra đầu vào gồm `validateModerationQueueQuery`
- Lời gọi nghiệp vụ gồm `moderationService.getModerationQueue`

### `PATCH /api/v1/moderation/admin/queue/:targetType/:targetId/resolve`

- Khai báo tại [moderation.routes.ts L28](../../backend/src/modules/moderation/moderation.routes.ts#L28)
- Tham số đường dẫn gồm `targetType`, `targetId`
- Hàm xử lý [resolveReports L94](../../backend/src/modules/moderation/moderation.controller.ts#L94)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.targetType`, `req.params.targetId`, `req.body`
- Kiểm tra đầu vào gồm `validateResolveReport`
- Lời gọi nghiệp vụ gồm `moderationService.resolveReports`

### `POST /api/v1/moderation/admin/content/:targetType/:targetId/moderate`

- Khai báo tại [moderation.routes.ts L31](../../backend/src/modules/moderation/moderation.routes.ts#L31)
- Tham số đường dẫn gồm `targetType`, `targetId`
- Hàm xử lý [moderateContent L107](../../backend/src/modules/moderation/moderation.controller.ts#L107)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.targetType`, `req.params.targetId`, `req.body`
- Kiểm tra đầu vào gồm `validateDirectContentModeration`
- Lời gọi nghiệp vụ gồm `moderationService.moderateContent`

### `POST /api/v1/moderation/admin/trace-anonymous`

- Khai báo tại [moderation.routes.ts L34](../../backend/src/modules/moderation/moderation.routes.ts#L34)
- Hàm xử lý [traceAnonymousAuthor L120](../../backend/src/modules/moderation/moderation.controller.ts#L120)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.body`
- Kiểm tra đầu vào gồm `validateTraceAnonymousAuthor`
- Lời gọi nghiệp vụ gồm `moderationService.traceAnonymousAuthor`

### `POST /api/v1/moderation/admin/actions`

- Khai báo tại [moderation.routes.ts L37](../../backend/src/modules/moderation/moderation.routes.ts#L37)
- Hàm xử lý [executeDirectAction L133](../../backend/src/modules/moderation/moderation.controller.ts#L133)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.user!.role`, `req.body`
- Kiểm tra đầu vào gồm `validateExecuteModerationAction`
- Lời gọi nghiệp vụ gồm `moderationService.executeDirectAction`

### `GET /api/v1/moderation/admin/actions`

- Khai báo tại [moderation.routes.ts L40](../../backend/src/modules/moderation/moderation.routes.ts#L40)
- Hàm xử lý [listModerationActions L151](../../backend/src/modules/moderation/moderation.controller.ts#L151)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.query`
- Kiểm tra đầu vào gồm `validateKarmaHistoryQuery`
- Lời gọi nghiệp vụ gồm `moderationService.listModerationActions`

### `GET /api/v1/moderation/admin/audit-logs`

- Khai báo tại [moderation.routes.ts L45](../../backend/src/modules/moderation/moderation.routes.ts#L45)
- Hàm xử lý [listAuditLogs L166](../../backend/src/modules/moderation/moderation.controller.ts#L166)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.query`
- Kiểm tra đầu vào gồm `validateAuditLogsQuery`
- Lời gọi nghiệp vụ gồm `moderationService.listAuditLogs`

### `GET /api/v1/moderation/admin/users`

- Khai báo tại [moderation.routes.ts L50](../../backend/src/modules/moderation/moderation.routes.ts#L50)
- Hàm xử lý [listUsers L177](../../backend/src/modules/moderation/moderation.controller.ts#L177)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.query`
- Kiểm tra đầu vào gồm `validateAdminUserListQuery`
- Lời gọi nghiệp vụ gồm `moderationService.listUsers`

### `POST /api/v1/moderation/admin/users/:userId/sanction`

- Khai báo tại [moderation.routes.ts L51](../../backend/src/modules/moderation/moderation.routes.ts#L51)
- Tham số đường dẫn gồm `userId`
- Hàm xử lý [sanctionUser L188](../../backend/src/modules/moderation/moderation.controller.ts#L188)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.userId`, `req.body`
- Kiểm tra đầu vào gồm `validateSanctionUser`
- Lời gọi nghiệp vụ gồm `moderationService.sanctionUser`

### `POST /api/v1/moderation/admin/users/:userId/restore`

- Khai báo tại [moderation.routes.ts L54](../../backend/src/modules/moderation/moderation.routes.ts#L54)
- Tham số đường dẫn gồm `userId`
- Hàm xử lý [restoreUser L200](../../backend/src/modules/moderation/moderation.controller.ts#L200)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.userId`, `req.body`
- Kiểm tra đầu vào gồm `validateRestoreUser`
- Lời gọi nghiệp vụ gồm `moderationService.restoreUser`

### `GET /api/v1/moderation/admin/settings`

- Khai báo tại [moderation.routes.ts L59](../../backend/src/modules/moderation/moderation.routes.ts#L59)
- Hàm xử lý [getAutoModSettings L212](../../backend/src/modules/moderation/moderation.controller.ts#L212)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`
- Lời gọi nghiệp vụ gồm `moderationService.getAutoModSettings`

### `PATCH /api/v1/moderation/admin/settings/:reasonCode`

- Khai báo tại [moderation.routes.ts L62](../../backend/src/modules/moderation/moderation.routes.ts#L62)
- Tham số đường dẫn gồm `reasonCode`
- Hàm xử lý [updateAutoModSetting L222](../../backend/src/modules/moderation/moderation.controller.ts#L222)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.reasonCode`, `req.body`
- Kiểm tra đầu vào gồm `validateUpdateAutoModSetting`
- Lời gọi nghiệp vụ gồm `moderationService.updateAutoModSetting`

### `GET /api/v1/moderation/admin/catalog`

- Khai báo tại [moderation.routes.ts L68](../../backend/src/modules/moderation/moderation.routes.ts#L68)
- Hàm xử lý [listCatalogAdmin L235](../../backend/src/modules/moderation/moderation.controller.ts#L235)
- Dữ liệu đọc trực tiếp gồm `req.query`, `req.user!.userId`
- Kiểm tra đầu vào gồm `validateCatalogListQuery`
- Lời gọi nghiệp vụ gồm `moderationService.listCatalogAdmin`

### `POST /api/v1/moderation/admin/catalog/faculties`

- Khai báo tại [moderation.routes.ts L71](../../backend/src/modules/moderation/moderation.routes.ts#L71)
- Hàm xử lý [createFaculty L245](../../backend/src/modules/moderation/moderation.controller.ts#L245)
- Dữ liệu đọc trực tiếp gồm `req.body`, `req.user!.userId`
- Kiểm tra đầu vào gồm `validateCreateFaculty`
- Lời gọi nghiệp vụ gồm `moderationService.createFaculty`

### `PATCH /api/v1/moderation/admin/catalog/faculties/:id`

- Khai báo tại [moderation.routes.ts L74](../../backend/src/modules/moderation/moderation.routes.ts#L74)
- Tham số đường dẫn gồm `id`
- Hàm xử lý [updateFaculty L255](../../backend/src/modules/moderation/moderation.controller.ts#L255)
- Dữ liệu đọc trực tiếp gồm `req.body`, `req.user!.userId`, `req.params.id`
- Kiểm tra đầu vào gồm `validateUpdateFaculty`
- Lời gọi nghiệp vụ gồm `moderationService.updateFaculty`

### `POST /api/v1/moderation/admin/catalog/faculties/:id/archive`

- Khai báo tại [moderation.routes.ts L77](../../backend/src/modules/moderation/moderation.routes.ts#L77)
- Tham số đường dẫn gồm `id`
- Hàm xử lý [archiveFaculty L265](../../backend/src/modules/moderation/moderation.controller.ts#L265)
- Dữ liệu đọc trực tiếp gồm `req.body`, `req.user!.userId`, `req.params.id`
- Kiểm tra đầu vào gồm `validateCatalogArchive`
- Lời gọi nghiệp vụ gồm `moderationService.archiveFaculty`

### `POST /api/v1/moderation/admin/catalog/faculties/:id/restore`

- Khai báo tại [moderation.routes.ts L80](../../backend/src/modules/moderation/moderation.routes.ts#L80)
- Tham số đường dẫn gồm `id`
- Hàm xử lý [restoreFaculty L275](../../backend/src/modules/moderation/moderation.controller.ts#L275)
- Dữ liệu đọc trực tiếp gồm `req.body`, `req.user!.userId`, `req.params.id`
- Kiểm tra đầu vào gồm `validateCatalogArchive`
- Lời gọi nghiệp vụ gồm `moderationService.restoreFaculty`

### `POST /api/v1/moderation/admin/catalog/courses`

- Khai báo tại [moderation.routes.ts L83](../../backend/src/modules/moderation/moderation.routes.ts#L83)
- Hàm xử lý [createCourse L285](../../backend/src/modules/moderation/moderation.controller.ts#L285)
- Dữ liệu đọc trực tiếp gồm `req.body`, `req.user!.userId`
- Kiểm tra đầu vào gồm `validateCreateCourse`
- Lời gọi nghiệp vụ gồm `moderationService.createCourse`

### `PATCH /api/v1/moderation/admin/catalog/courses/:id`

- Khai báo tại [moderation.routes.ts L86](../../backend/src/modules/moderation/moderation.routes.ts#L86)
- Tham số đường dẫn gồm `id`
- Hàm xử lý [updateCourse L295](../../backend/src/modules/moderation/moderation.controller.ts#L295)
- Dữ liệu đọc trực tiếp gồm `req.body`, `req.user!.userId`, `req.params.id`
- Kiểm tra đầu vào gồm `validateUpdateCourse`
- Lời gọi nghiệp vụ gồm `moderationService.updateCourse`

### `POST /api/v1/moderation/admin/catalog/courses/:id/archive`

- Khai báo tại [moderation.routes.ts L89](../../backend/src/modules/moderation/moderation.routes.ts#L89)
- Tham số đường dẫn gồm `id`
- Hàm xử lý [archiveCourse L305](../../backend/src/modules/moderation/moderation.controller.ts#L305)
- Dữ liệu đọc trực tiếp gồm `req.body`, `req.user!.userId`, `req.params.id`
- Kiểm tra đầu vào gồm `validateCatalogArchive`
- Lời gọi nghiệp vụ gồm `moderationService.archiveCourse`

### `POST /api/v1/moderation/admin/catalog/courses/:id/restore`

- Khai báo tại [moderation.routes.ts L92](../../backend/src/modules/moderation/moderation.routes.ts#L92)
- Tham số đường dẫn gồm `id`
- Hàm xử lý [restoreCourse L315](../../backend/src/modules/moderation/moderation.controller.ts#L315)
- Dữ liệu đọc trực tiếp gồm `req.body`, `req.user!.userId`, `req.params.id`
- Kiểm tra đầu vào gồm `validateCatalogArchive`
- Lời gọi nghiệp vụ gồm `moderationService.restoreCourse`

### `POST /api/v1/moderation/admin/catalog/lecturers`

- Khai báo tại [moderation.routes.ts L95](../../backend/src/modules/moderation/moderation.routes.ts#L95)
- Hàm xử lý [createLecturer L325](../../backend/src/modules/moderation/moderation.controller.ts#L325)
- Dữ liệu đọc trực tiếp gồm `req.body`, `req.user!.userId`
- Kiểm tra đầu vào gồm `validateCreateLecturer`
- Lời gọi nghiệp vụ gồm `moderationService.createLecturer`

### `PATCH /api/v1/moderation/admin/catalog/lecturers/:id`

- Khai báo tại [moderation.routes.ts L98](../../backend/src/modules/moderation/moderation.routes.ts#L98)
- Tham số đường dẫn gồm `id`
- Hàm xử lý [updateLecturer L335](../../backend/src/modules/moderation/moderation.controller.ts#L335)
- Dữ liệu đọc trực tiếp gồm `req.body`, `req.user!.userId`, `req.params.id`
- Kiểm tra đầu vào gồm `validateUpdateLecturer`
- Lời gọi nghiệp vụ gồm `moderationService.updateLecturer`

### `POST /api/v1/moderation/admin/catalog/lecturers/:id/archive`

- Khai báo tại [moderation.routes.ts L101](../../backend/src/modules/moderation/moderation.routes.ts#L101)
- Tham số đường dẫn gồm `id`
- Hàm xử lý [archiveLecturer L345](../../backend/src/modules/moderation/moderation.controller.ts#L345)
- Dữ liệu đọc trực tiếp gồm `req.body`, `req.user!.userId`, `req.params.id`
- Kiểm tra đầu vào gồm `validateCatalogArchive`
- Lời gọi nghiệp vụ gồm `moderationService.archiveLecturer`

### `POST /api/v1/moderation/admin/catalog/lecturers/:id/restore`

- Khai báo tại [moderation.routes.ts L104](../../backend/src/modules/moderation/moderation.routes.ts#L104)
- Tham số đường dẫn gồm `id`
- Hàm xử lý [restoreLecturer L355](../../backend/src/modules/moderation/moderation.controller.ts#L355)
- Dữ liệu đọc trực tiếp gồm `req.body`, `req.user!.userId`, `req.params.id`
- Kiểm tra đầu vào gồm `validateCatalogArchive`
- Lời gọi nghiệp vụ gồm `moderationService.restoreLecturer`
