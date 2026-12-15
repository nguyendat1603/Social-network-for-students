# M3 · Kho học liệu

Tra cứu theo mã nguồn `1e677ae`. Xem [hợp đồng chung](../SHARED_CONTRACTS.md) và [trạng thái triển khai](../IMPLEMENTATION_STATUS.md) khi xác định phạm vi nghiệm thu.

Giữ `/mine` trước `/:docId` để Express không coi mine là mã tài liệu. Tách bước đọc metadata khỏi thao tác tải xuống có kiểm tra xác minh.

Điểm gắn router trong [app.ts L56](../../backend/src/app.ts#L56). Các điều kiện dưới đây mô tả middleware xác thực và vai trò. Service có thể kiểm tra thêm quyền trên từng bản ghi.

## Tra nhanh

| Phương thức | Đường dẫn tương đối | Điều kiện tại router |
| --- | --- | --- |
| GET | `/hierarchy` | Không gắn middleware xác thực |
| GET | `/` | Không gắn middleware xác thực |
| GET | `/mine` | Đăng nhập · Đã xác minh |
| GET | `/:docId` | Không gắn middleware xác thực |
| POST | `/upload` | Đăng nhập · Đã xác minh |
| PATCH | `/:docId` | Đăng nhập · Đã xác minh |
| DELETE | `/:docId` | Đăng nhập · Đã xác minh |
| POST | `/:docId/download` | Đăng nhập · Đã xác minh |
| POST | `/:docId/vote` | Đăng nhập · Đã xác minh |

## Lần theo mã xử lý

Các tên dưới đây chỉ phản ánh lời gọi trực tiếp. Đối chiếu [quy tắc kiểm tra đầu vào](../../backend/src/modules/resource-hub/resource-hub.validation.ts) trước khi tạo dữ liệu thử.

### `GET /api/v1/resources/hierarchy`

- Khai báo tại [resource-hub.routes.ts L9](../../backend/src/modules/resource-hub/resource-hub.routes.ts#L9)
- Hàm xử lý [getHierarchy L13](../../backend/src/modules/resource-hub/resource-hub.controller.ts#L13)
- Lời gọi nghiệp vụ gồm `resourceHubService.getHierarchyTree`

### `GET /api/v1/resources`

- Khai báo tại [resource-hub.routes.ts L12](../../backend/src/modules/resource-hub/resource-hub.routes.ts#L12)
- Hàm xử lý [listResources L26](../../backend/src/modules/resource-hub/resource-hub.controller.ts#L26)
- Dữ liệu đọc trực tiếp gồm `req.query.facultyId`, `req.query.courseId`, `req.query.courseCode`, `req.query.semester`, `req.query.docType`, `req.query.q`, `req.query.page`, `req.query.limit`
- Kiểm tra đầu vào gồm `queryText`, `queryInt`
- Lời gọi nghiệp vụ gồm `resourceHubService.listResources`

### `GET /api/v1/resources/mine`

- Khai báo tại [resource-hub.routes.ts L17](../../backend/src/modules/resource-hub/resource-hub.routes.ts#L17)
- Hàm xử lý [listMyResources L48](../../backend/src/modules/resource-hub/resource-hub.controller.ts#L48)
- Dữ liệu đọc trực tiếp gồm `req.query.page`, `req.query.limit`, `req.user!.userId`
- Kiểm tra đầu vào gồm `queryInt`
- Lời gọi nghiệp vụ gồm `resourceHubService.listMyResources`

### `GET /api/v1/resources/:docId`

- Khai báo tại [resource-hub.routes.ts L24](../../backend/src/modules/resource-hub/resource-hub.routes.ts#L24)
- Tham số đường dẫn gồm `docId`
- Hàm xử lý [getDetail L84](../../backend/src/modules/resource-hub/resource-hub.controller.ts#L84)
- Dữ liệu đọc trực tiếp gồm `req.params.docId`
- Lời gọi nghiệp vụ gồm `resourceHubService.getResourceDetail`

### `POST /api/v1/resources/upload`

- Khai báo tại [resource-hub.routes.ts L29](../../backend/src/modules/resource-hub/resource-hub.routes.ts#L29)
- Hàm xử lý [uploadResource L67](../../backend/src/modules/resource-hub/resource-hub.controller.ts#L67)
- Dữ liệu đọc trực tiếp gồm `req.body`, `req.user!.userId`
- Kiểm tra đầu vào gồm `uploadDocumentSchema`
- Lời gọi nghiệp vụ gồm `resourceHubService.uploadResource`

### `PATCH /api/v1/resources/:docId`

- Khai báo tại [resource-hub.routes.ts L36](../../backend/src/modules/resource-hub/resource-hub.routes.ts#L36)
- Tham số đường dẫn gồm `docId`
- Hàm xử lý [updateOwnedResource L98](../../backend/src/modules/resource-hub/resource-hub.controller.ts#L98)
- Dữ liệu đọc trực tiếp gồm `req.params.docId`, `req.body`, `req.user!.userId`
- Kiểm tra đầu vào gồm `updateDocumentSchema`
- Lời gọi nghiệp vụ gồm `resourceHubService.updateOwnedResource`

### `DELETE /api/v1/resources/:docId`

- Khai báo tại [resource-hub.routes.ts L43](../../backend/src/modules/resource-hub/resource-hub.routes.ts#L43)
- Tham số đường dẫn gồm `docId`
- Hàm xử lý [deleteOwnedResource L117](../../backend/src/modules/resource-hub/resource-hub.controller.ts#L117)
- Dữ liệu đọc trực tiếp gồm `req.params.docId`, `req.user!.userId`
- Lời gọi nghiệp vụ gồm `resourceHubService.deleteOwnedResource`

### `POST /api/v1/resources/:docId/download`

- Khai báo tại [resource-hub.routes.ts L50](../../backend/src/modules/resource-hub/resource-hub.routes.ts#L50)
- Tham số đường dẫn gồm `docId`
- Hàm xử lý [downloadResource L134](../../backend/src/modules/resource-hub/resource-hub.controller.ts#L134)
- Dữ liệu đọc trực tiếp gồm `req.params.docId`, `req.user!.userId`
- Lời gọi nghiệp vụ gồm `resourceHubService.downloadResource`

### `POST /api/v1/resources/:docId/vote`

- Khai báo tại [resource-hub.routes.ts L57](../../backend/src/modules/resource-hub/resource-hub.routes.ts#L57)
- Tham số đường dẫn gồm `docId`
- Hàm xử lý [voteResource L151](../../backend/src/modules/resource-hub/resource-hub.controller.ts#L151)
- Dữ liệu đọc trực tiếp gồm `req.params.docId`, `req.body`, `req.user!.userId`
- Kiểm tra đầu vào gồm `documentVoteSchema`
- Lời gọi nghiệp vụ gồm `resourceHubService.voteResource`
