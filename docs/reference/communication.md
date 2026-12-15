# M4 · Hội thoại và thông báo

Tra cứu theo mã nguồn `1e677ae`. Xem [hợp đồng chung](../SHARED_CONTRACTS.md) và [trạng thái triển khai](../IMPLEMENTATION_STATUS.md) khi xác định phạm vi nghiệm thu.

Nhánh conversations còn qua bước xác minh ở tầng app. Khi kiểm tra quyền, tách tư cách tham gia hội thoại khỏi quyền đọc thông báo cá nhân.

Điểm gắn router trong [app.ts L63](../../backend/src/app.ts#L63). Các điều kiện dưới đây mô tả middleware xác thực và vai trò. Service có thể kiểm tra thêm quyền trên từng bản ghi.

## Tra nhanh

| Phương thức | Đường dẫn tương đối | Điều kiện tại router |
| --- | --- | --- |
| GET | `/conversations` | Đăng nhập · Đã xác minh |
| POST | `/conversations/direct` | Đăng nhập · Đã xác minh |
| GET | `/conversations/:conversationId/messages` | Đăng nhập · Đã xác minh |
| POST | `/conversations/:conversationId/messages` | Đăng nhập · Đã xác minh |
| GET | `/notifications` | Đăng nhập |
| PATCH | `/notifications/read` | Đăng nhập |

## Lần theo mã xử lý

Các tên dưới đây chỉ phản ánh lời gọi trực tiếp. Đối chiếu [quy tắc kiểm tra đầu vào](../../backend/src/modules/communication/communication.validation.ts) trước khi tạo dữ liệu thử.

### `GET /api/v1/communication/conversations`

- Khai báo tại [communication.routes.ts L11](../../backend/src/modules/communication/communication.routes.ts#L11)
- Hàm xử lý [listConversations L11](../../backend/src/modules/communication/communication.controller.ts#L11)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`
- Lời gọi nghiệp vụ gồm `communicationService.listMyConversations`

### `POST /api/v1/communication/conversations/direct`

- Khai báo tại [communication.routes.ts L14](../../backend/src/modules/communication/communication.routes.ts#L14)
- Hàm xử lý [startDirectConversation L21](../../backend/src/modules/communication/communication.controller.ts#L21)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.body`
- Kiểm tra đầu vào gồm `validateStartDirectConversation`, `inputRecord`
- Lời gọi nghiệp vụ gồm `communicationService.startDirectConversation`

### `GET /api/v1/communication/conversations/:conversationId/messages`

- Khai báo tại [communication.routes.ts L17](../../backend/src/modules/communication/communication.routes.ts#L17)
- Tham số đường dẫn gồm `conversationId`
- Hàm xử lý [listMessages L32](../../backend/src/modules/communication/communication.controller.ts#L32)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.conversationId`, `req.query.cursor`, `req.query.limit`
- Kiểm tra đầu vào gồm `queryText`, `queryInt`
- Lời gọi nghiệp vụ gồm `communicationService.listMessages`

### `POST /api/v1/communication/conversations/:conversationId/messages`

- Khai báo tại [communication.routes.ts L22](../../backend/src/modules/communication/communication.routes.ts#L22)
- Tham số đường dẫn gồm `conversationId`
- Hàm xử lý [sendMessage L50](../../backend/src/modules/communication/communication.controller.ts#L50)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.conversationId`, `req.body`
- Kiểm tra đầu vào gồm `validateSendMessage`, `inputRecord`
- Lời gọi nghiệp vụ gồm `communicationService.sendMessage`

### `GET /api/v1/communication/notifications`

- Khai báo tại [communication.routes.ts L29](../../backend/src/modules/communication/communication.routes.ts#L29)
- Hàm xử lý [listNotifications L62](../../backend/src/modules/communication/communication.controller.ts#L62)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.query.limit`, `req.query.page`, `req.query.unread`
- Kiểm tra đầu vào gồm `queryInt`, `queryText`
- Lời gọi nghiệp vụ gồm `communicationService.listNotifications`

### `PATCH /api/v1/communication/notifications/read`

- Khai báo tại [communication.routes.ts L32](../../backend/src/modules/communication/communication.routes.ts#L32)
- Hàm xử lý [markNotificationsRead L75](../../backend/src/modules/communication/communication.controller.ts#L75)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.body`
- Kiểm tra đầu vào gồm `inputRecord`, `queryText`
- Lời gọi nghiệp vụ gồm `communicationService.markNotificationsRead`
