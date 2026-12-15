# M4 · Nhóm học tập

Tra cứu theo mã nguồn `1e677ae`. Xem [hợp đồng chung](../SHARED_CONTRACTS.md) và [trạng thái triển khai](../IMPLEMENTATION_STATUS.md) khi xác định phạm vi nghiệm thu.

Ở tầng app, GET và HEAD tại gốc được đi tiếp tới router. Router vẫn yêu cầu đăng nhập. Các thao tác workspace cần đối chiếu thêm quyền thành viên và trưởng nhóm trong service.

Điểm gắn router trong [app.ts L46](../../backend/src/app.ts#L46). Các điều kiện dưới đây mô tả middleware xác thực và vai trò. Service có thể kiểm tra thêm quyền trên từng bản ghi.

## Tra nhanh

| Phương thức | Đường dẫn tương đối | Điều kiện tại router |
| --- | --- | --- |
| GET | `/` | Đăng nhập |
| POST | `/` | Đăng nhập · Đã xác minh |
| PATCH | `/:groupId` | Đăng nhập · Đã xác minh |
| POST | `/:groupId/apply` | Đăng nhập · Đã xác minh |
| PATCH | `/:groupId/applications/:applicationId` | Đăng nhập · Đã xác minh |
| GET | `/:groupId/workspace` | Đăng nhập · Đã xác minh |
| POST | `/:groupId/leave` | Đăng nhập · Đã xác minh |
| DELETE | `/:groupId/members/:memberUserId` | Đăng nhập · Đã xác minh |
| POST | `/:groupId/transfer-lead` | Đăng nhập · Đã xác minh |
| POST | `/:groupId/tasks` | Đăng nhập · Đã xác minh |
| PATCH | `/:groupId/tasks/:taskId` | Đăng nhập · Đã xác minh |
| DELETE | `/:groupId/tasks/:taskId` | Đăng nhập · Đã xác minh |
| GET | `/:groupId/documents` | Đăng nhập · Đã xác minh |
| POST | `/:groupId/documents` | Đăng nhập · Đã xác minh |
| DELETE | `/:groupId/documents/:docId` | Đăng nhập · Đã xác minh |

## Lần theo mã xử lý

Các tên dưới đây chỉ phản ánh lời gọi trực tiếp. Đối chiếu [quy tắc kiểm tra đầu vào](../../backend/src/modules/study-group/study-group.validation.ts) trước khi tạo dữ liệu thử.

### `GET /api/v1/study-groups`

- Khai báo tại [study-group.routes.ts L11](../../backend/src/modules/study-group/study-group.routes.ts#L11)
- Hàm xử lý [listStudyGroups L18](../../backend/src/modules/study-group/study-group.controller.ts#L18)
- Dữ liệu đọc trực tiếp gồm `req.query.courseId`, `req.query.courseCode`, `req.query.targetGrade`, `req.query.roleName`, `req.query.onlyRecruiting`, `req.query.search`, `req.query.page`, `req.query.limit`, `req.user?.userId`
- Kiểm tra đầu vào gồm `queryText`, `queryInt`
- Lời gọi nghiệp vụ gồm `studyGroupService.listStudyGroups`

### `POST /api/v1/study-groups`

- Khai báo tại [study-group.routes.ts L14](../../backend/src/modules/study-group/study-group.routes.ts#L14)
- Hàm xử lý [createStudyGroup L40](../../backend/src/modules/study-group/study-group.controller.ts#L40)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.body`
- Kiểm tra đầu vào gồm `validateCreateStudyGroup`, `inputRecord`
- Lời gọi nghiệp vụ gồm `studyGroupService.createStudyGroup`

### `PATCH /api/v1/study-groups/:groupId`

- Khai báo tại [study-group.routes.ts L17](../../backend/src/modules/study-group/study-group.routes.ts#L17)
- Tham số đường dẫn gồm `groupId`
- Hàm xử lý [updateStudyGroup L51](../../backend/src/modules/study-group/study-group.controller.ts#L51)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.groupId`, `req.body`
- Kiểm tra đầu vào gồm `validateUpdateStudyGroup`, `inputRecord`
- Lời gọi nghiệp vụ gồm `studyGroupService.updateStudyGroup`

### `POST /api/v1/study-groups/:groupId/apply`

- Khai báo tại [study-group.routes.ts L20](../../backend/src/modules/study-group/study-group.routes.ts#L20)
- Tham số đường dẫn gồm `groupId`
- Hàm xử lý [applyToStudyGroup L63](../../backend/src/modules/study-group/study-group.controller.ts#L63)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.groupId`, `req.body`
- Kiểm tra đầu vào gồm `validateApplyToStudyGroup`, `inputRecord`
- Lời gọi nghiệp vụ gồm `studyGroupService.applyToStudyGroup`

### `PATCH /api/v1/study-groups/:groupId/applications/:applicationId`

- Khai báo tại [study-group.routes.ts L23](../../backend/src/modules/study-group/study-group.routes.ts#L23)
- Tham số đường dẫn gồm `groupId`, `applicationId`
- Hàm xử lý [reviewApplication L75](../../backend/src/modules/study-group/study-group.controller.ts#L75)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.groupId`, `req.params.applicationId`, `req.body`
- Kiểm tra đầu vào gồm `validateReviewApplication`, `inputRecord`
- Lời gọi nghiệp vụ gồm `studyGroupService.reviewApplication`

### `GET /api/v1/study-groups/:groupId/workspace`

- Khai báo tại [study-group.routes.ts L28](../../backend/src/modules/study-group/study-group.routes.ts#L28)
- Tham số đường dẫn gồm `groupId`
- Hàm xử lý [getWorkspace L93](../../backend/src/modules/study-group/study-group.controller.ts#L93)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.groupId`
- Lời gọi nghiệp vụ gồm `studyGroupService.getWorkspace`

### `POST /api/v1/study-groups/:groupId/leave`

- Khai báo tại [study-group.routes.ts L31](../../backend/src/modules/study-group/study-group.routes.ts#L31)
- Tham số đường dẫn gồm `groupId`
- Hàm xử lý [leaveGroup L104](../../backend/src/modules/study-group/study-group.controller.ts#L104)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.groupId`
- Lời gọi nghiệp vụ gồm `studyGroupService.leaveGroup`

### `DELETE /api/v1/study-groups/:groupId/members/:memberUserId`

- Khai báo tại [study-group.routes.ts L34](../../backend/src/modules/study-group/study-group.routes.ts#L34)
- Tham số đường dẫn gồm `groupId`, `memberUserId`
- Hàm xử lý [removeMember L115](../../backend/src/modules/study-group/study-group.controller.ts#L115)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.groupId`, `req.params.memberUserId`
- Lời gọi nghiệp vụ gồm `studyGroupService.removeMember`

### `POST /api/v1/study-groups/:groupId/transfer-lead`

- Khai báo tại [study-group.routes.ts L39](../../backend/src/modules/study-group/study-group.routes.ts#L39)
- Tham số đường dẫn gồm `groupId`
- Hàm xử lý [transferLead L127](../../backend/src/modules/study-group/study-group.controller.ts#L127)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.groupId`, `req.body`
- Kiểm tra đầu vào gồm `validateTransferLead`, `inputRecord`
- Lời gọi nghiệp vụ gồm `studyGroupService.transferLead`

### `POST /api/v1/study-groups/:groupId/tasks`

- Khai báo tại [study-group.routes.ts L42](../../backend/src/modules/study-group/study-group.routes.ts#L42)
- Tham số đường dẫn gồm `groupId`
- Hàm xử lý [createKanbanTask L139](../../backend/src/modules/study-group/study-group.controller.ts#L139)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.groupId`, `req.body`
- Kiểm tra đầu vào gồm `validateCreateKanbanTask`, `inputRecord`
- Lời gọi nghiệp vụ gồm `studyGroupService.createKanbanTask`

### `PATCH /api/v1/study-groups/:groupId/tasks/:taskId`

- Khai báo tại [study-group.routes.ts L45](../../backend/src/modules/study-group/study-group.routes.ts#L45)
- Tham số đường dẫn gồm `groupId`, `taskId`
- Hàm xử lý [updateKanbanTask L151](../../backend/src/modules/study-group/study-group.controller.ts#L151)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.groupId`, `req.params.taskId`, `req.body`
- Kiểm tra đầu vào gồm `validateUpdateKanbanTask`, `inputRecord`
- Lời gọi nghiệp vụ gồm `studyGroupService.updateKanbanTask`

### `DELETE /api/v1/study-groups/:groupId/tasks/:taskId`

- Khai báo tại [study-group.routes.ts L48](../../backend/src/modules/study-group/study-group.routes.ts#L48)
- Tham số đường dẫn gồm `groupId`, `taskId`
- Hàm xử lý [deleteKanbanTask L164](../../backend/src/modules/study-group/study-group.controller.ts#L164)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.groupId`, `req.params.taskId`
- Lời gọi nghiệp vụ gồm `studyGroupService.deleteKanbanTask`

### `GET /api/v1/study-groups/:groupId/documents`

- Khai báo tại [study-group.routes.ts L51](../../backend/src/modules/study-group/study-group.routes.ts#L51)
- Tham số đường dẫn gồm `groupId`
- Hàm xử lý [listGroupDocuments L176](../../backend/src/modules/study-group/study-group.controller.ts#L176)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.groupId`
- Lời gọi nghiệp vụ gồm `studyGroupService.listGroupDocuments`

### `POST /api/v1/study-groups/:groupId/documents`

- Khai báo tại [study-group.routes.ts L54](../../backend/src/modules/study-group/study-group.routes.ts#L54)
- Tham số đường dẫn gồm `groupId`
- Hàm xử lý [uploadGroupDocument L187](../../backend/src/modules/study-group/study-group.controller.ts#L187)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.groupId`, `req.body`
- Kiểm tra đầu vào gồm `validateCreateGroupDocument`, `inputRecord`
- Lời gọi nghiệp vụ gồm `studyGroupService.uploadGroupDocument`

### `DELETE /api/v1/study-groups/:groupId/documents/:docId`

- Khai báo tại [study-group.routes.ts L57](../../backend/src/modules/study-group/study-group.routes.ts#L57)
- Tham số đường dẫn gồm `groupId`, `docId`
- Hàm xử lý [deleteGroupDocument L199](../../backend/src/modules/study-group/study-group.controller.ts#L199)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.groupId`, `req.params.docId`
- Lời gọi nghiệp vụ gồm `studyGroupService.deleteGroupDocument`
