# M2 · Học phần và đánh giá

Tra cứu theo mã nguồn `1e677ae`. Xem [hợp đồng chung](../SHARED_CONTRACTS.md) và [trạng thái triển khai](../IMPLEMENTATION_STATUS.md) khi xác định phạm vi nghiệm thu.

Tra cứu danh mục qua directory. Khi kiểm tra dữ liệu cá nhân hóa ở trang chi tiết và tìm kiếm, so sánh kết quả của khách với người dùng đã đăng nhập.

Điểm gắn router trong [app.ts L53](../../backend/src/app.ts#L53). Các điều kiện dưới đây mô tả middleware xác thực và vai trò. Service có thể kiểm tra thêm quyền trên từng bản ghi.

## Tra nhanh

| Phương thức | Đường dẫn tương đối | Điều kiện tại router |
| --- | --- | --- |
| GET | `/directory` | Không gắn middleware xác thực |
| GET | `/courses/:courseCode` | Đăng nhập tùy chọn |
| GET | `/forum/search` | Đăng nhập tùy chọn |
| POST | `/` | Đăng nhập · Đã xác minh |

## Lần theo mã xử lý

Các tên dưới đây chỉ phản ánh lời gọi trực tiếp. Đối chiếu [quy tắc kiểm tra đầu vào](../../backend/src/modules/course-review/course-review.validation.ts) trước khi tạo dữ liệu thử.

### `GET /api/v1/course-reviews/directory`

- Khai báo tại [course-review.routes.ts L9](../../backend/src/modules/course-review/course-review.routes.ts#L9)
- Hàm xử lý [listDirectory L9](../../backend/src/modules/course-review/course-review.controller.ts#L9)
- Dữ liệu đọc trực tiếp gồm `req.query.facultyId`
- Kiểm tra đầu vào gồm `uuidSchema`
- Lời gọi nghiệp vụ gồm `courseReviewService.listDirectory`

### `GET /api/v1/course-reviews/courses/:courseCode`

- Khai báo tại [course-review.routes.ts L12](../../backend/src/modules/course-review/course-review.routes.ts#L12)
- Tham số đường dẫn gồm `courseCode`
- Hàm xử lý [getCourseDetail L23](../../backend/src/modules/course-review/course-review.controller.ts#L23)
- Dữ liệu đọc trực tiếp gồm `req.params.courseCode`
- Kiểm tra đầu vào gồm `courseCodeSchema`
- Lời gọi nghiệp vụ gồm `courseReviewService.getCourseReviewDetail`

### `GET /api/v1/course-reviews/forum/search`

- Khai báo tại [course-review.routes.ts L15](../../backend/src/modules/course-review/course-review.routes.ts#L15)
- Hàm xử lý [searchForum L51](../../backend/src/modules/course-review/course-review.controller.ts#L51)
- Dữ liệu đọc trực tiếp gồm `req.query`, `req.user`
- Kiểm tra đầu vào gồm `forumFilterSchema`
- Lời gọi nghiệp vụ gồm `feedService.listFeed`

### `POST /api/v1/course-reviews`

- Khai báo tại [course-review.routes.ts L20](../../backend/src/modules/course-review/course-review.routes.ts#L20)
- Hàm xử lý [createReview L37](../../backend/src/modules/course-review/course-review.controller.ts#L37)
- Dữ liệu đọc trực tiếp gồm `req.body`, `req.user!.userId`
- Kiểm tra đầu vào gồm `createCourseReviewSchema`
- Lời gọi nghiệp vụ gồm `courseReviewService.createReview`
