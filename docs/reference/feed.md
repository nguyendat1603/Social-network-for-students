# M2 · Bảng tin và thảo luận

Tra cứu theo mã nguồn `1e677ae`. Xem [hợp đồng chung](../SHARED_CONTRACTS.md) và [trạng thái triển khai](../IMPLEMENTATION_STATUS.md) khi xác định phạm vi nghiệm thu.

Phân biệt vote với reaction. Khi kiểm tra câu trả lời được chấp nhận, đối chiếu cả mã bài đăng và mã bình luận. Các hàm vote và follows dùng chung logic cho nhiều route.

Điểm gắn router trong [app.ts L42](../../backend/src/app.ts#L42). Các điều kiện dưới đây mô tả middleware xác thực và vai trò. Service có thể kiểm tra thêm quyền trên từng bản ghi.

## Tra nhanh

| Phương thức | Đường dẫn tương đối | Điều kiện tại router |
| --- | --- | --- |
| GET | `/` | Đăng nhập tùy chọn |
| GET | `/posts/:postId` | Đăng nhập tùy chọn |
| POST | `/posts` | Đăng nhập · Đã xác minh |
| PATCH | `/posts/:postId` | Đăng nhập · Đã xác minh |
| DELETE | `/posts/:postId` | Đăng nhập · Đã xác minh |
| POST | `/posts/:postId/vote` | Đăng nhập · Đã xác minh |
| POST | `/posts/:postId/reactions` | Đăng nhập · Đã xác minh |
| POST | `/comments/:commentId/vote` | Đăng nhập · Đã xác minh |
| POST | `/posts/:postId/comments` | Đăng nhập · Đã xác minh |
| PATCH | `/posts/:postId/comments/:commentId/accept` | Đăng nhập · Đã xác minh |
| DELETE | `/posts/:postId/accepted-answer` | Đăng nhập · Đã xác minh |
| GET | `/follows` | Đăng nhập · Đã xác minh |
| PUT | `/follows/:courseCode` | Đăng nhập · Đã xác minh |
| DELETE | `/follows/:courseCode` | Đăng nhập · Đã xác minh |

## Lần theo mã xử lý

Các tên dưới đây chỉ phản ánh lời gọi trực tiếp. Đối chiếu [quy tắc kiểm tra đầu vào](../../backend/src/modules/feed/feed.validation.ts) trước khi tạo dữ liệu thử.

### `GET /api/v1/feed`

- Khai báo tại [feed.routes.ts L8](../../backend/src/modules/feed/feed.routes.ts#L8)
- Hàm xử lý [listFeed L21](../../backend/src/modules/feed/feed.controller.ts#L21)
- Dữ liệu đọc trực tiếp gồm `req.query`, `req.user`
- Kiểm tra đầu vào gồm `feedFilterSchema`
- Lời gọi nghiệp vụ gồm `feedService.listFeed`

### `GET /api/v1/feed/posts/:postId`

- Khai báo tại [feed.routes.ts L9](../../backend/src/modules/feed/feed.routes.ts#L9)
- Tham số đường dẫn gồm `postId`
- Hàm xử lý [getPostDetail L25](../../backend/src/modules/feed/feed.controller.ts#L25)
- Dữ liệu đọc trực tiếp gồm `req.user`
- Lời gọi nghiệp vụ gồm `feedService.getPostDetail`

### `POST /api/v1/feed/posts`

- Khai báo tại [feed.routes.ts L10](../../backend/src/modules/feed/feed.routes.ts#L10)
- Hàm xử lý [createPost L26](../../backend/src/modules/feed/feed.controller.ts#L26)
- Dữ liệu đọc trực tiếp gồm `req.user`, `req.body`
- Kiểm tra đầu vào gồm `createPostSchema`
- Lời gọi nghiệp vụ gồm `feedService.savePost`

### `PATCH /api/v1/feed/posts/:postId`

- Khai báo tại [feed.routes.ts L11](../../backend/src/modules/feed/feed.routes.ts#L11)
- Tham số đường dẫn gồm `postId`
- Hàm xử lý [updatePost L28](../../backend/src/modules/feed/feed.controller.ts#L28)
- Dữ liệu đọc trực tiếp gồm `req.user`, `req.body`
- Kiểm tra đầu vào gồm `updatePostSchema`
- Lời gọi nghiệp vụ gồm `feedService.savePost`

### `DELETE /api/v1/feed/posts/:postId`

- Khai báo tại [feed.routes.ts L12](../../backend/src/modules/feed/feed.routes.ts#L12)
- Tham số đường dẫn gồm `postId`
- Hàm xử lý [removePost L30](../../backend/src/modules/feed/feed.controller.ts#L30)
- Dữ liệu đọc trực tiếp gồm `req.user`
- Lời gọi nghiệp vụ gồm `feedService.removePost`

### `POST /api/v1/feed/posts/:postId/vote`

- Khai báo tại [feed.routes.ts L13](../../backend/src/modules/feed/feed.routes.ts#L13)
- Tham số đường dẫn gồm `postId`
- Hàm xử lý [votePost L31](../../backend/src/modules/feed/feed.controller.ts#L31)
- Dữ liệu đọc trực tiếp gồm `req.body`, `req.user!.userId`
- Kiểm tra đầu vào gồm `voteSchema`
- Lời gọi nghiệp vụ gồm `feedService.vote`

### `POST /api/v1/feed/posts/:postId/reactions`

- Khai báo tại [feed.routes.ts L14](../../backend/src/modules/feed/feed.routes.ts#L14)
- Tham số đường dẫn gồm `postId`
- Hàm xử lý [togglePostReaction L33](../../backend/src/modules/feed/feed.controller.ts#L33)
- Dữ liệu đọc trực tiếp gồm `req.body`, `req.user!.userId`
- Kiểm tra đầu vào gồm `postReactionSchema`
- Lời gọi nghiệp vụ gồm `feedService.toggleReaction`

### `POST /api/v1/feed/comments/:commentId/vote`

- Khai báo tại [feed.routes.ts L15](../../backend/src/modules/feed/feed.routes.ts#L15)
- Tham số đường dẫn gồm `commentId`
- Hàm xử lý [voteComment L32](../../backend/src/modules/feed/feed.controller.ts#L32)
- Dữ liệu đọc trực tiếp gồm `req.body`, `req.user!.userId`
- Kiểm tra đầu vào gồm `voteSchema`
- Lời gọi nghiệp vụ gồm `feedService.vote`

### `POST /api/v1/feed/posts/:postId/comments`

- Khai báo tại [feed.routes.ts L16](../../backend/src/modules/feed/feed.routes.ts#L16)
- Tham số đường dẫn gồm `postId`
- Hàm xử lý [createComment L37](../../backend/src/modules/feed/feed.controller.ts#L37)
- Dữ liệu đọc trực tiếp gồm `req.user`, `req.body`
- Kiểm tra đầu vào gồm `createCommentSchema`
- Lời gọi nghiệp vụ gồm `nestedCommentService.createComment`

### `PATCH /api/v1/feed/posts/:postId/comments/:commentId/accept`

- Khai báo tại [feed.routes.ts L17](../../backend/src/modules/feed/feed.routes.ts#L17)
- Tham số đường dẫn gồm `postId`, `commentId`
- Hàm xử lý [acceptAnswer L39](../../backend/src/modules/feed/feed.controller.ts#L39)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`
- Lời gọi nghiệp vụ gồm `nestedCommentService.markAcceptedAnswer`

### `DELETE /api/v1/feed/posts/:postId/accepted-answer`

- Khai báo tại [feed.routes.ts L18](../../backend/src/modules/feed/feed.routes.ts#L18)
- Tham số đường dẫn gồm `postId`
- Hàm xử lý [clearAnswer L41](../../backend/src/modules/feed/feed.controller.ts#L41)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`
- Lời gọi nghiệp vụ gồm `nestedCommentService.markAcceptedAnswer`

### `GET /api/v1/feed/follows`

- Khai báo tại [feed.routes.ts L19](../../backend/src/modules/feed/feed.routes.ts#L19)
- Hàm xử lý [listFollows L43](../../backend/src/modules/feed/feed.controller.ts#L43)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.courseCode`
- Kiểm tra đầu vào gồm `courseCodeSchema`
- Lời gọi nghiệp vụ gồm `feedService.follows`

### `PUT /api/v1/feed/follows/:courseCode`

- Khai báo tại [feed.routes.ts L20](../../backend/src/modules/feed/feed.routes.ts#L20)
- Tham số đường dẫn gồm `courseCode`
- Hàm xử lý [followCourse L44](../../backend/src/modules/feed/feed.controller.ts#L44)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.courseCode`
- Kiểm tra đầu vào gồm `courseCodeSchema`
- Lời gọi nghiệp vụ gồm `feedService.follows`

### `DELETE /api/v1/feed/follows/:courseCode`

- Khai báo tại [feed.routes.ts L21](../../backend/src/modules/feed/feed.routes.ts#L21)
- Tham số đường dẫn gồm `courseCode`
- Hàm xử lý [unfollowCourse L45](../../backend/src/modules/feed/feed.controller.ts#L45)
- Dữ liệu đọc trực tiếp gồm `req.user!.userId`, `req.params.courseCode`
- Kiểm tra đầu vào gồm `courseCodeSchema`
- Lời gọi nghiệp vụ gồm `feedService.follows`
