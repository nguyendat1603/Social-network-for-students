# Tra cứu hàm PostgreSQL trong các migration

Tra cứu theo mã nguồn `1e677ae`. Xem [hợp đồng chung](../SHARED_CONTRACTS.md) và [trạng thái triển khai](../IMPLEMENTATION_STATUS.md) khi xác định phạm vi nghiệm thu.

Khi một RPC có nhiều định nghĩa, so sánh từng phiên bản và lịch sử triển khai của môi trường đích. Danh sách theo tên file chỉ mô tả mã SQL trong Git. Xem [hướng dẫn triển khai](../DEPLOYMENT_HANDOFF.md) trước khi xác định thứ tự áp dụng.

Tên trong thân hàm là tham chiếu tĩnh có tiền tố `public.`, có thể gồm bảng, kiểu và hàm khác. Các vị trí gọi từ TypeScript dựa trên chuỗi trùng tên, có thể bỏ sót lời gọi động.

## 202612090900 dev1 m1 identity

### `m1_take_limit`

- Định nghĩa tại [202612090900_dev1_m1_identity.sql L52](../../database/migrations/202612090900_dev1_m1_identity.sql#L52)
- Tham số theo thứ tự gồm `p_key text`, `p_seconds integer`, `p_max integer`
- Kiểu trả về `boolean` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `identity_rate_limits`
- Tên hàm xuất hiện trong [identity.service.ts L25](../../backend/src/modules/identity/identity.service.ts#L25)

### `m1_credentials`

- Định nghĩa tại [202612090900_dev1_m1_identity.sql L66](../../database/migrations/202612090900_dev1_m1_identity.sql#L66)
- Tham số theo thứ tự gồm `p_email text`
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `users`
- Tên hàm xuất hiện trong [identity.service.ts L32](../../backend/src/modules/identity/identity.service.ts#L32)

### `m1_issue_otp`

- Định nghĩa tại [202612090900_dev1_m1_identity.sql L72](../../database/migrations/202612090900_dev1_m1_identity.sql#L72)
- Tham số theo thứ tự gồm `p_email text`, `p_purpose text`, `p_digest text`, `p_other_digest text`, `p_name text`, `p_password_hash text`, `p_handle text`
- Kiểu trả về `uuid` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `users`, `academic_profiles`, `student_verifications`
- Tên hàm xuất hiện trong [identity.service.ts L54](../../backend/src/modules/identity/identity.service.ts#L54)

### `m1_consume_otp`

- Định nghĩa tại [202612090900_dev1_m1_identity.sql L100](../../database/migrations/202612090900_dev1_m1_identity.sql#L100)
- Tham số theo thứ tự gồm `p_email text`, `p_purpose text`, `p_digest text`, `p_expected_hash text`, `p_new_hash text`, `p_sid uuid`, `p_refresh_hash text`
- Kiểu trả về `uuid` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `users`, `student_verifications`, `user_role`, `identity_sessions`
- Tên hàm xuất hiện trong [identity.service.ts L188](../../backend/src/modules/identity/identity.service.ts#L188)

### `m1_start_session`

- Định nghĩa tại [202612090900_dev1_m1_identity.sql L134](../../database/migrations/202612090900_dev1_m1_identity.sql#L134)
- Tham số theo thứ tự gồm `p_user uuid`, `p_expected_hash text`, `p_sid uuid`, `p_refresh_hash text`
- Kiểu trả về `text` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `users`, `identity_sessions`
- Tên hàm xuất hiện trong [identity.service.ts L220](../../backend/src/modules/identity/identity.service.ts#L220)

### `m1_rotate_session`

- Định nghĩa tại [202612090900_dev1_m1_identity.sql L146](../../database/migrations/202612090900_dev1_m1_identity.sql#L146)
- Tham số theo thứ tự gồm `p_sid uuid`, `p_old text`, `p_new text`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `identity_sessions`, `users`, `identity_spent_refresh`, `m1_read_profile`
- Tên hàm xuất hiện trong [identity.service.ts L233](../../backend/src/modules/identity/identity.service.ts#L233)

### `m1_end_session`

- Định nghĩa tại [202612090900_dev1_m1_identity.sql L169](../../database/migrations/202612090900_dev1_m1_identity.sql#L169)
- Tham số theo thứ tự gồm `p_sid uuid`, `p_hash text`, `p_actor uuid`
- Kiểu trả về `void` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `users`, `identity_sessions`, `identity_spent_refresh`
- Tên hàm xuất hiện trong [identity.service.ts L245](../../backend/src/modules/identity/identity.service.ts#L245)

### `m1_live_session`

- Định nghĩa tại [202612090900_dev1_m1_identity.sql L180](../../database/migrations/202612090900_dev1_m1_identity.sql#L180)
- Tham số theo thứ tự gồm `p_sid uuid`, `p_user uuid`
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `identity_sessions`, `users`, `academic_profiles`
- Tên hàm xuất hiện trong [auth.middleware.ts L23](../../backend/src/common/middlewares/auth.middleware.ts#L23)

### `m1_revoke_on_restriction`

- Định nghĩa tại [202612090900_dev1_m1_identity.sql L190](../../database/migrations/202612090900_dev1_m1_identity.sql#L190)
- Hàm không nhận tham số.
- Kiểu trả về `trigger` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `identity_sessions`

### `m1_read_profile`

- Định nghĩa tại [202612090900_dev1_m1_identity.sql L200](../../database/migrations/202612090900_dev1_m1_identity.sql#L200)
- Tham số theo thứ tự gồm `p_user uuid`, `p_owner boolean`
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `user_skills`, `users`, `academic_profiles`, `faculties`
- Tên hàm xuất hiện trong [academic-profile.service.ts L11](../../backend/src/modules/identity/services/academic-profile.service.ts#L11)

### `m1_update_profile`

- Định nghĩa tại [202612090900_dev1_m1_identity.sql L219](../../database/migrations/202612090900_dev1_m1_identity.sql#L219)
- Tham số theo thứ tự gồm `p_user uuid`, `p_patch jsonb`, `p_skills jsonb`
- Kiểu trả về `text` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `users`, `academic_profiles`, `user_skills`, `skill_category`, `skill_proficiency`
- Tên hàm xuất hiện trong [academic-profile.service.ts L21](../../backend/src/modules/identity/services/academic-profile.service.ts#L21)

### `m1_change_handle`

- Định nghĩa tại [202612090900_dev1_m1_identity.sql L249](../../database/migrations/202612090900_dev1_m1_identity.sql#L249)
- Tham số theo thứ tự gồm `p_user uuid`, `p_handle text`
- Kiểu trả về `text` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `users`, `academic_profiles`
- Tên hàm xuất hiện trong [anonymous-handle.service.ts L9](../../backend/src/modules/identity/services/anonymous-handle.service.ts#L9)

## 202612111000 dev1 m2 community

### `m2_fail`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L32](../../database/migrations/202612111000_dev1_m2_community.sql#L32)
- Tham số theo thứ tự gồm `p_status int`, `p_code text`
- Kiểu trả về `void` · Ngôn ngữ `plpgsql`

### `m2_actor`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L37](../../database/migrations/202612111000_dev1_m2_community.sql#L37)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_staff boolean DEFAULT false`
- Kiểu trả về `public.user_role` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `user_role`, `users`, `m2_fail`

### `m2_record_karma`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L51](../../database/migrations/202612111000_dev1_m2_community.sql#L51)
- Tham số theo thứ tự gồm `p_user uuid`, `p_actor uuid`, `p_action text`, `p_delta int`, `p_type text`, `p_ref text`
- Kiểu trả về `integer` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `karma_ledger`, `users`
- Tên hàm xuất hiện trong [academic-karma.service.ts L32](../../backend/src/modules/moderation/services/academic-karma.service.ts#L32)

### `m2_visible_comments`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L66](../../database/migrations/202612111000_dev1_m2_community.sql#L66)
- Tham số theo thứ tự gồm `p_post uuid`
- Kiểu trả về `SETOF public.comments` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `comments`, `posts`

### `m2_comment_visible`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L79](../../database/migrations/202612111000_dev1_m2_community.sql#L79)
- Tham số theo thứ tự gồm `p_post uuid`, `p_comment uuid`
- Kiểu trả về `boolean` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `comments`, `posts`

### `m2_author`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L92](../../database/migrations/202612111000_dev1_m2_community.sql#L92)
- Tham số theo thứ tự gồm `p_user uuid`, `p_anonymous boolean`
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `academic_profiles`

### `m2_post_projection`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L100](../../database/migrations/202612111000_dev1_m2_community.sql#L100)
- Tham số theo thứ tự gồm `p public.posts`, `p_viewer uuid`
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `m2_author`, `votes`, `faculties`, `courses`, `post_attachments`, `post_course_tags`

### `m2_comment_projection`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L115](../../database/migrations/202612111000_dev1_m2_community.sql#L115)
- Tham số theo thứ tự gồm `c public.comments`, `p_viewer uuid`
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `m2_author`, `votes`

### `m2_feed`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L123](../../database/migrations/202612111000_dev1_m2_community.sql#L123)
- Tham số theo thứ tự gồm `p_viewer uuid`, `p_filter jsonb`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `courses`, `post_type`, `m2_fail`, `faculties`, `posts`, `post_course_tags`, `m2_post_projection`
- Tên hàm xuất hiện trong [feed.service.ts L34](../../backend/src/modules/feed/feed.service.ts#L34)

### `m2_post_detail`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L177](../../database/migrations/202612111000_dev1_m2_community.sql#L177)
- Tham số theo thứ tự gồm `p_post uuid`, `p_viewer uuid`
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `m2_post_projection`, `m2_comment_projection`, `m2_visible_comments`, `posts`
- Tên hàm xuất hiện trong [feed.service.ts L54](../../backend/src/modules/feed/feed.service.ts#L54)

### `m2_save_post`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L185](../../database/migrations/202612111000_dev1_m2_community.sql#L185)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_post uuid`, `p_input jsonb`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `posts`, `user_role`, `m2_actor`, `feed_scope`, `post_type`, `m2_fail`, `courses`, `faculties`, `post_course_tags`, `post_attachments`, `m2_post_projection`
- Tên hàm xuất hiện trong [feed.service.ts L42](../../backend/src/modules/feed/feed.service.ts#L42)

### `m2_refresh_thread`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L255](../../database/migrations/202612111000_dev1_m2_community.sql#L255)
- Tham số theo thứ tự gồm `p_post uuid`, `p_clear boolean DEFAULT false`
- Kiểu trả về `void` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `posts`, `comments`, `m2_visible_comments`

### `m2_remove_own_post`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L271](../../database/migrations/202612111000_dev1_m2_community.sql#L271)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_post uuid`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `posts`, `m2_actor`, `m2_fail`, `m2_refresh_thread`
- Tên hàm xuất hiện trong [feed.service.ts L50](../../backend/src/modules/feed/feed.service.ts#L50)

### `m2_create_comment`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L291](../../database/migrations/202612111000_dev1_m2_community.sql#L291)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_post uuid`, `p_input jsonb`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `posts`, `comments`, `m2_actor`, `m2_fail`, `m2_comment_visible`, `m2_comment_projection`
- Tên hàm xuất hiện trong [nested-comment.service.ts L55](../../backend/src/modules/feed/services/nested-comment.service.ts#L55)

### `m2_vote`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L310](../../database/migrations/202612111000_dev1_m2_community.sql#L310)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_type public.vote_target_type`, `p_target uuid`, `p_vote public.vote_type`, `p_set boolean`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `vote_type`, `m2_actor`, `comments`, `posts`, `m2_fail`, `m2_comment_visible`, `votes`, `m2_record_karma`
- Tên hàm xuất hiện trong [feed.service.ts L61](../../backend/src/modules/feed/feed.service.ts#L61)

### `m2_accept_answer`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L350](../../database/migrations/202612111000_dev1_m2_community.sql#L350)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_post uuid`, `p_comment uuid`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `posts`, `m2_actor`, `m2_fail`, `comments`, `m2_record_karma`, `m2_answer_notice_claims`
- Tên hàm xuất hiện trong [nested-comment.service.ts L69](../../backend/src/modules/feed/services/nested-comment.service.ts#L69)

### `m2_follows`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L380](../../database/migrations/202612111000_dev1_m2_community.sql#L380)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_code text`, `p_follow boolean`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `m2_actor`, `course_follows`, `courses`, `m2_fail`
- Tên hàm xuất hiện trong [feed.service.ts L69](../../backend/src/modules/feed/feed.service.ts#L69)

### `m2_refresh_review_aggregate`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L401](../../database/migrations/202612111000_dev1_m2_community.sql#L401)
- Tham số theo thứ tự gồm `p_course uuid`, `p_lecturer uuid`
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `course_review_aggregates`, `course_reviews`

### `m2_lecturer_projection`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L416](../../database/migrations/202612111000_dev1_m2_community.sql#L416)
- Tham số theo thứ tự gồm `l public.lecturers`
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`

### `m2_review_projection`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L421](../../database/migrations/202612111000_dev1_m2_community.sql#L421)
- Tham số theo thứ tự gồm `r public.course_reviews`
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `m2_author`, `m2_lecturer_projection`, `lecturers`

### `m2_review_aggregate`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L427](../../database/migrations/202612111000_dev1_m2_community.sql#L427)
- Tham số theo thứ tự gồm `p_course uuid`
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `course_review_aggregates`

### `m2_course_projection`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L434](../../database/migrations/202612111000_dev1_m2_community.sql#L434)
- Tham số theo thứ tự gồm `c public.courses`
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `faculties`

### `m2_review_directory`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L440](../../database/migrations/202612111000_dev1_m2_community.sql#L440)
- Tham số theo thứ tự gồm `p_faculty uuid`
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `m2_course_projection`, `m2_review_aggregate`, `courses`, `m2_lecturer_projection`, `lecturers`, `faculties`
- Tên hàm xuất hiện trong [course-review.repository.ts L8](../../backend/src/modules/course-review/course-review.repository.ts#L8)

### `m2_review_detail`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L451](../../database/migrations/202612111000_dev1_m2_community.sql#L451)
- Tham số theo thứ tự gồm `p_code text`
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `m2_course_projection`, `m2_review_aggregate`, `m2_review_projection`, `course_reviews`, `m2_lecturer_projection`, `lecturers`, `courses`
- Tên hàm xuất hiện trong [course-review.repository.ts L9](../../backend/src/modules/course-review/course-review.repository.ts#L9)

### `m2_create_review`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L461](../../database/migrations/202612111000_dev1_m2_community.sql#L461)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_input jsonb`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `course_reviews`, `m2_actor`, `courses`, `m2_fail`, `lecturers`, `m2_refresh_review_aggregate`, `m2_review_projection`
- Tên hàm xuất hiện trong [course-review.repository.ts L11](../../backend/src/modules/course-review/course-review.repository.ts#L11)

### `m2_moderation_target`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L486](../../database/migrations/202612111000_dev1_m2_community.sql#L486)
- Tham số theo thứ tự gồm `p_type text`, `p_target uuid`
- Kiểu trả về `TABLE(author_id uuid, status public.content_status, visible boolean)` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `posts`, `comments`, `m2_comment_visible`, `course_reviews`, `courses`, `m2_fail`

### `m2_set_moderation_status`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L508](../../database/migrations/202612111000_dev1_m2_community.sql#L508)
- Tham số theo thứ tự gồm `p_type text`, `p_target uuid`, `p_status public.content_status`
- Kiểu trả về `boolean` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `posts`, `m2_refresh_thread`, `comments`, `course_reviews`, `m2_refresh_review_aggregate`, `m2_fail`

### `m2_submit_report`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L535](../../database/migrations/202612111000_dev1_m2_community.sql#L535)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_type text`, `p_target uuid`, `p_reason text`, `p_description text`, `p_default_threshold int`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `content_reports`, `m2_actor`, `m2_moderation_target`, `m2_fail`, `auto_mod_settings`, `m2_set_moderation_status`, `moderation_actions`
- Tên hàm xuất hiện trong [report-engine.service.ts L99](../../backend/src/modules/moderation/services/report-engine.service.ts#L99)

### `m2_moderate`

- Định nghĩa tại [202612111000_dev1_m2_community.sql L563](../../database/migrations/202612111000_dev1_m2_community.sql#L563)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_type text`, `p_target uuid`, `p_resolution text`, `p_action text`, `p_reason text`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `moderation_actions`, `m2_actor`, `m2_moderation_target`, `m2_fail`, `content_reports`, `m2_set_moderation_status`, `m2_record_karma`
- Tên hàm xuất hiện trong [report-engine.service.ts L261](../../backend/src/modules/moderation/services/report-engine.service.ts#L261)

## 202612112300 dev1 m5 administration

### `m5_clear_suspended_until`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L22](../../database/migrations/202612112300_dev1_m5_administration.sql#L22)
- Hàm không nhận tham số.
- Kiểu trả về `trigger` · Ngôn ngữ `plpgsql`

### `m5_immutable_audit`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L125](../../database/migrations/202612112300_dev1_m5_administration.sql#L125)
- Hàm không nhận tham số.
- Kiểu trả về `trigger` · Ngôn ngữ `plpgsql`

### `m5_try_uuid`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L139](../../database/migrations/202612112300_dev1_m5_administration.sql#L139)
- Tham số theo thứ tự gồm `p_text text`
- Kiểu trả về `uuid` · Ngôn ngữ `sql`

### `m5_require_admin`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L147](../../database/migrations/202612112300_dev1_m5_administration.sql#L147)
- Tham số theo thứ tự gồm `p_actor uuid`
- Kiểu trả về `public.user_role` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `user_role`, `m2_actor`, `m2_fail`

### `m5_write_audit`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L159](../../database/migrations/202612112300_dev1_m5_administration.sql#L159)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_actor_type text`, `p_scope text`, `p_action text`, `p_target_type text`, `p_target_id text`, `p_target_user uuid`, `p_reason text`, `p_result text DEFAULT 'SUCCESS'`, `p_metadata jsonb DEFAULT '{}'::jsonb`, `p_legacy_action_id uuid DEFAULT NULL`
- Kiểu trả về `uuid` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `m5_admin_audit_logs`

### `m5_is_anonymous_content`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L188](../../database/migrations/202612112300_dev1_m5_administration.sql#L188)
- Tham số theo thứ tự gồm `p_type text`, `p_target_id text`
- Kiểu trả về `boolean` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `posts`, `m5_try_uuid`, `comments`, `course_reviews`

### `m5_expire_suspension_if_due`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L202](../../database/migrations/202612112300_dev1_m5_administration.sql#L202)
- Tham số theo thứ tự gồm `p_user uuid`
- Kiểu trả về `boolean` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `users`, `moderation_actions`, `m5_write_audit`

### `m5_expire_due_suspensions`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L244](../../database/migrations/202612112300_dev1_m5_administration.sql#L244)
- Tham số theo thứ tự gồm `p_user uuid DEFAULT NULL`
- Kiểu trả về `integer` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `m5_expire_suspension_if_due`, `users`

### `m1_live_session`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L267](../../database/migrations/202612112300_dev1_m5_administration.sql#L267)
- Tham số theo thứ tự gồm `p_sid uuid`, `p_user uuid`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `identity_sessions`, `users`, `academic_profiles`, `m5_expire_suspension_if_due`, `user_status`
- Tên hàm xuất hiện trong [auth.middleware.ts L23](../../backend/src/common/middlewares/auth.middleware.ts#L23)

### `m1_start_session`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L300](../../database/migrations/202612112300_dev1_m5_administration.sql#L300)
- Tham số theo thứ tự gồm `p_user uuid`, `p_expected_hash text`, `p_sid uuid`, `p_refresh_hash text`
- Kiểu trả về `text` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `users`, `m5_expire_suspension_if_due`, `identity_sessions`
- Tên hàm xuất hiện trong [identity.service.ts L220](../../backend/src/modules/identity/identity.service.ts#L220)

### `m1_issue_otp`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L317](../../database/migrations/202612112300_dev1_m5_administration.sql#L317)
- Tham số theo thứ tự gồm `p_email text`, `p_purpose text`, `p_digest text`, `p_other_digest text`, `p_name text`, `p_password_hash text`, `p_handle text`
- Kiểu trả về `uuid` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `users`, `academic_profiles`, `m5_expire_suspension_if_due`, `student_verifications`
- Tên hàm xuất hiện trong [identity.service.ts L54](../../backend/src/modules/identity/identity.service.ts#L54)

### `m1_consume_otp`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L349](../../database/migrations/202612112300_dev1_m5_administration.sql#L349)
- Tham số theo thứ tự gồm `p_email text`, `p_purpose text`, `p_digest text`, `p_expected_hash text`, `p_new_hash text`, `p_sid uuid`, `p_refresh_hash text`
- Kiểu trả về `uuid` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `users`, `student_verifications`, `m5_expire_suspension_if_due`, `user_role`, `identity_sessions`
- Tên hàm xuất hiện trong [identity.service.ts L188](../../backend/src/modules/identity/identity.service.ts#L188)

### `m1_update_profile`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L388](../../database/migrations/202612112300_dev1_m5_administration.sql#L388)
- Tham số theo thứ tự gồm `p_user uuid`, `p_patch jsonb`, `p_skills jsonb`
- Kiểu trả về `text` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `users`, `academic_profiles`, `faculties`, `user_skills`, `skill_category`, `skill_proficiency`
- Tên hàm xuất hiện trong [academic-profile.service.ts L21](../../backend/src/modules/identity/services/academic-profile.service.ts#L21)

### `m5_assert_active_catalog`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L434](../../database/migrations/202612112300_dev1_m5_administration.sql#L434)
- Tham số theo thứ tự gồm `p_faculty uuid DEFAULT NULL`, `p_course uuid DEFAULT NULL`, `p_lecturer uuid DEFAULT NULL`
- Kiểu trả về `boolean` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `faculties`, `courses`, `lecturers`, `m2_fail`
- Tên hàm xuất hiện trong [catalog-admin.service.ts L21](../../backend/src/modules/moderation/services/catalog-admin.service.ts#L21)

### `m2_follows`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L473](../../database/migrations/202612112300_dev1_m5_administration.sql#L473)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_code text`, `p_follow boolean`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `m2_actor`, `course_follows`, `courses`, `m2_fail`
- Tên hàm xuất hiện trong [feed.service.ts L69](../../backend/src/modules/feed/feed.service.ts#L69)

### `m2_save_post`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L502](../../database/migrations/202612112300_dev1_m5_administration.sql#L502)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_post uuid`, `p_input jsonb`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `posts`, `user_role`, `m2_actor`, `feed_scope`, `post_type`, `m2_fail`, `courses`, `faculties`, `post_course_tags`, `post_attachments`, `m2_post_projection`
- Tên hàm xuất hiện trong [feed.service.ts L42](../../backend/src/modules/feed/feed.service.ts#L42)

### `m2_course_projection`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L591](../../database/migrations/202612112300_dev1_m5_administration.sql#L591)
- Tham số theo thứ tự gồm `c public.courses`
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `faculties`

### `m2_review_directory`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L600](../../database/migrations/202612112300_dev1_m5_administration.sql#L600)
- Tham số theo thứ tự gồm `p_faculty uuid`
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `m2_course_projection`, `m2_review_aggregate`, `courses`, `m2_lecturer_projection`, `lecturers`, `faculties`
- Tên hàm xuất hiện trong [course-review.repository.ts L8](../../backend/src/modules/course-review/course-review.repository.ts#L8)

### `m2_review_detail`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L615](../../database/migrations/202612112300_dev1_m5_administration.sql#L615)
- Tham số theo thứ tự gồm `p_code text`
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `m2_course_projection`, `m2_review_aggregate`, `m2_review_projection`, `course_reviews`, `m2_lecturer_projection`, `lecturers`, `courses`
- Tên hàm xuất hiện trong [course-review.repository.ts L9](../../backend/src/modules/course-review/course-review.repository.ts#L9)

### `m2_create_review`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L628](../../database/migrations/202612112300_dev1_m5_administration.sql#L628)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_input jsonb`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `course_reviews`, `m2_actor`, `courses`, `m2_fail`, `lecturers`, `m2_refresh_review_aggregate`, `m2_review_projection`
- Tên hàm xuất hiện trong [course-review.repository.ts L11](../../backend/src/modules/course-review/course-review.repository.ts#L11)

### `m2_moderation_target`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L667](../../database/migrations/202612112300_dev1_m5_administration.sql#L667)
- Tham số theo thứ tự gồm `p_type text`, `p_target uuid`
- Kiểu trả về `TABLE(author_id uuid, status public.content_status, visible boolean)` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `posts`, `comments`, `m2_comment_visible`, `course_reviews`, `courses`, `documents`, `m2_fail`

### `m2_set_moderation_status`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L691](../../database/migrations/202612112300_dev1_m5_administration.sql#L691)
- Tham số theo thứ tự gồm `p_type text`, `p_target uuid`, `p_status public.content_status`
- Kiểu trả về `boolean` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `posts`, `m2_refresh_thread`, `comments`, `course_reviews`, `m2_refresh_review_aggregate`, `documents`, `m2_fail`

### `m2_submit_report`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L725](../../database/migrations/202612112300_dev1_m5_administration.sql#L725)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_type text`, `p_target uuid`, `p_reason text`, `p_description text`, `p_default_threshold int`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `content_reports`, `m2_actor`, `m2_fail`, `m1_take_limit`, `m2_moderation_target`, `auto_mod_settings`, `users`, `m2_set_moderation_status`, `moderation_actions`, `m5_write_audit`
- Tên hàm xuất hiện trong [report-engine.service.ts L99](../../backend/src/modules/moderation/services/report-engine.service.ts#L99)

### `m2_moderate`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L809](../../database/migrations/202612112300_dev1_m5_administration.sql#L809)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_type text`, `p_target uuid`, `p_resolution text`, `p_action text`, `p_reason text`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `user_role`, `moderation_actions`, `m2_actor`, `m2_moderation_target`, `m2_fail`, `m5_is_anonymous_content`, `content_reports`, `m2_set_moderation_status`, `m2_record_karma`, `m5_write_audit`
- Tên hàm xuất hiện trong [report-engine.service.ts L261](../../backend/src/modules/moderation/services/report-engine.service.ts#L261)

### `m5_archive_legacy_reports`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L960](../../database/migrations/202612112300_dev1_m5_administration.sql#L960)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_type text`, `p_target text`, `p_reason text`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `user_role`, `m2_actor`, `m2_fail`, `content_reports`, `moderation_actions`, `m5_write_audit`
- Tên hàm xuất hiện trong [report-engine.service.ts L174](../../backend/src/modules/moderation/services/report-engine.service.ts#L174)

### `m5_moderation_queue`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L995](../../database/migrations/202612112300_dev1_m5_administration.sql#L995)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_filter jsonb`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `m2_actor`, `m2_fail`, `content_reports`, `users`, `academic_profiles`, `posts`, `m5_try_uuid`, `comments`, `course_reviews`, `documents`
- Tên hàm xuất hiện trong [report-engine.service.ts L136](../../backend/src/modules/moderation/services/report-engine.service.ts#L136)

### `m5_trace_anonymous_author`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L1158](../../database/migrations/202612112300_dev1_m5_administration.sql#L1158)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_type text`, `p_target uuid`, `p_reason text`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `user_role`, `content_status`, `m2_actor`, `m2_fail`, `content_reports`, `posts`, `comments`, `course_reviews`, `users`, `academic_profiles`, `m5_write_audit`
- Tên hàm xuất hiện trong [report-engine.service.ts L245](../../backend/src/modules/moderation/services/report-engine.service.ts#L245)

### `m5_list_users`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L1246](../../database/migrations/202612112300_dev1_m5_administration.sql#L1246)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_filter jsonb`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `user_role`, `m2_actor`, `m5_expire_due_suspensions`, `users`, `academic_profiles`, `identity_sessions`, `faculties`
- Tên hàm xuất hiện trong [user-admin.service.ts L39](../../backend/src/modules/moderation/services/user-admin.service.ts#L39)

### `m5_sanction_user`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L1344](../../database/migrations/202612112300_dev1_m5_administration.sql#L1344)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_target uuid`, `p_action text`, `p_reason text`, `p_duration_days int DEFAULT NULL`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `user_role`, `users`, `user_status`, `moderation_actions`, `m2_fail`, `m2_actor`, `m5_expire_due_suspensions`, `identity_sessions`, `m5_write_audit`
- Tên hàm xuất hiện trong [user-admin.service.ts L54](../../backend/src/modules/moderation/services/user-admin.service.ts#L54)

### `m5_restore_user`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L1491](../../database/migrations/202612112300_dev1_m5_administration.sql#L1491)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_target uuid`, `p_reason text`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `user_role`, `users`, `moderation_actions`, `m2_fail`, `m2_actor`, `m5_expire_suspension_if_due`, `m5_write_audit`
- Tên hàm xuất hiện trong [user-admin.service.ts L90](../../backend/src/modules/moderation/services/user-admin.service.ts#L90)

### `m5_catalog_list`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L1579](../../database/migrations/202612112300_dev1_m5_administration.sql#L1579)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_filter jsonb`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `m5_require_admin`, `courses`, `lecturers`, `faculties`
- Tên hàm xuất hiện trong [catalog-admin.service.ts L33](../../backend/src/modules/moderation/services/catalog-admin.service.ts#L33)

### `m5_catalog_save_faculty`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L1655](../../database/migrations/202612112300_dev1_m5_administration.sql#L1655)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_id uuid`, `p_input jsonb`, `p_reason text`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `faculties`, `m5_require_admin`, `m5_write_audit`, `m2_fail`
- Tên hàm xuất hiện trong [catalog-admin.service.ts L44](../../backend/src/modules/moderation/services/catalog-admin.service.ts#L44)

### `m5_catalog_archive_faculty`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L1711](../../database/migrations/202612112300_dev1_m5_administration.sql#L1711)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_id uuid`, `p_archive boolean`, `p_reason text`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `faculties`, `m5_require_admin`, `m2_fail`, `courses`, `lecturers`, `m5_write_audit`
- Tên hàm xuất hiện trong [catalog-admin.service.ts L66](../../backend/src/modules/moderation/services/catalog-admin.service.ts#L66)

### `m5_catalog_save_course`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L1761](../../database/migrations/202612112300_dev1_m5_administration.sql#L1761)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_id uuid`, `p_input jsonb`, `p_reason text`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `faculties`, `courses`, `m5_require_admin`, `m2_fail`, `m5_write_audit`
- Tên hàm xuất hiện trong [catalog-admin.service.ts L84](../../backend/src/modules/moderation/services/catalog-admin.service.ts#L84)

### `m5_catalog_archive_course`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L1844](../../database/migrations/202612112300_dev1_m5_administration.sql#L1844)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_id uuid`, `p_archive boolean`, `p_reason text`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `courses`, `m5_require_admin`, `m2_fail`, `faculties`, `m5_write_audit`
- Tên hàm xuất hiện trong [catalog-admin.service.ts L114](../../backend/src/modules/moderation/services/catalog-admin.service.ts#L114)

### `m5_catalog_save_lecturer`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L1895](../../database/migrations/202612112300_dev1_m5_administration.sql#L1895)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_id uuid`, `p_input jsonb`, `p_reason text`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `faculties`, `lecturers`, `m5_require_admin`, `m2_fail`, `m5_write_audit`
- Tên hàm xuất hiện trong [catalog-admin.service.ts L132](../../backend/src/modules/moderation/services/catalog-admin.service.ts#L132)

### `m5_catalog_archive_lecturer`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L1976](../../database/migrations/202612112300_dev1_m5_administration.sql#L1976)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_id uuid`, `p_archive boolean`, `p_reason text`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `lecturers`, `m5_require_admin`, `m2_fail`, `faculties`, `m5_write_audit`
- Tên hàm xuất hiện trong [catalog-admin.service.ts L162](../../backend/src/modules/moderation/services/catalog-admin.service.ts#L162)

### `m5_get_auto_mod_settings`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L2031](../../database/migrations/202612112300_dev1_m5_administration.sql#L2031)
- Tham số theo thứ tự gồm `p_actor uuid`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `m2_actor`, `auto_mod_settings`
- Tên hàm xuất hiện trong [moderation.repository.ts L5](../../backend/src/modules/moderation/moderation.repository.ts#L5)

### `m5_update_auto_mod_setting`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L2050](../../database/migrations/202612112300_dev1_m5_administration.sql#L2050)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_reason_code text`, `p_threshold int`, `p_enabled boolean`, `p_reason text DEFAULT NULL`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `auto_mod_settings`, `m5_require_admin`, `m2_fail`, `m5_write_audit`
- Tên hàm xuất hiện trong [moderation.repository.ts L17](../../backend/src/modules/moderation/moderation.repository.ts#L17)

### `m5_list_audit_logs`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L2105](../../database/migrations/202612112300_dev1_m5_administration.sql#L2105)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_filter jsonb`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `user_role`, `m2_actor`, `m2_fail`, `m5_admin_audit_logs`, `m5_is_anonymous_content`, `users`, `academic_profiles`
- Tên hàm xuất hiện trong [report-engine.service.ts L369](../../backend/src/modules/moderation/services/report-engine.service.ts#L369)

### `m5_list_moderation_actions`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L2207](../../database/migrations/202612112300_dev1_m5_administration.sql#L2207)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_page int DEFAULT 1`, `p_limit int DEFAULT 50`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `m2_actor`, `moderation_actions`, `m5_is_anonymous_content`, `academic_profiles`, `users`
- Tên hàm xuất hiện trong [report-engine.service.ts L351](../../backend/src/modules/moderation/services/report-engine.service.ts#L351)

### `m5_karma_summary`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L2274](../../database/migrations/202612112300_dev1_m5_administration.sql#L2274)
- Tham số theo thứ tự gồm `p_user uuid`, `p_page int DEFAULT 1`, `p_limit int DEFAULT 20`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `users`, `m2_fail`, `karma_ledger`
- Tên hàm xuất hiện trong [academic-karma.service.ts L60](../../backend/src/modules/moderation/services/academic-karma.service.ts#L60)

### `m5_karma_leaderboard`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L2373](../../database/migrations/202612112300_dev1_m5_administration.sql#L2373)
- Tham số theo thứ tự gồm `p_faculty uuid DEFAULT NULL`, `p_page int DEFAULT 1`, `p_limit int DEFAULT 20`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `users`, `academic_profiles`, `faculties`
- Tên hàm xuất hiện trong [academic-karma.service.ts L82](../../backend/src/modules/moderation/services/academic-karma.service.ts#L82)

### `m5_user_privileges`

- Định nghĩa tại [202612112300_dev1_m5_administration.sql L2434](../../database/migrations/202612112300_dev1_m5_administration.sql#L2434)
- Tham số theo thứ tự gồm `p_user uuid`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `users`, `m2_fail`
- Tên hàm xuất hiện trong [privilege-unlock.service.ts L25](../../backend/src/modules/moderation/services/privilege-unlock.service.ts#L25)

## 202612120900 integration full system

### `campus_active_link`

- Định nghĩa tại [202612120900_integration_full_system.sql L173](../../database/migrations/202612120900_integration_full_system.sql#L173)
- Hàm không nhận tham số.
- Kiểu trả về `trigger` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `courses`, `faculties`, `m5_assert_active_catalog`

### `campus_document_vote`

- Định nghĩa tại [202612120900_integration_full_system.sql L196](../../database/migrations/202612120900_integration_full_system.sql#L196)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_document uuid`, `p_vote public.vote_type`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `documents`, `vote_type`, `m2_actor`, `m2_fail`, `document_votes`, `m2_record_karma`
- Tên hàm xuất hiện trong [document-rating.service.ts L10](../../backend/src/modules/resource-hub/services/document-rating.service.ts#L10)

### `campus_document_download`

- Định nghĩa tại [202612120900_integration_full_system.sql L227](../../database/migrations/202612120900_integration_full_system.sql#L227)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_document uuid`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `documents`, `m2_actor`, `m2_fail`, `document_downloads`
- Tên hàm xuất hiện trong [pdf-preview.service.ts L10](../../backend/src/modules/resource-hub/services/pdf-preview.service.ts#L10)

### `campus_group_command`

- Định nghĩa tại [202612120900_integration_full_system.sql L247](../../database/migrations/202612120900_integration_full_system.sql#L247)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_group uuid`, `p_action text`, `p_input jsonb`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `study_groups`, `group_members`, `recruitment_slots`, `group_applications`, `kanban_tasks`, `group_documents`, `kanban_task_status`, `m2_actor`, `m2_fail`, `target_grade_goal`, `conversations`, `conversation_participants`, `messages`, `application_status`, `academic_profiles`
- Tên hàm xuất hiện trong [teammate-matching.service.ts L6](../../backend/src/modules/study-group/services/teammate-matching.service.ts#L6)

### `campus_send_message`

- Định nghĩa tại [202612120900_integration_full_system.sql L430](../../database/migrations/202612120900_integration_full_system.sql#L430)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_conversation uuid`, `p_input jsonb`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `conversations`, `messages`, `m2_actor`, `study_groups`, `group_members`, `m2_fail`, `conversation_participants`, `users`, `chat_message_type`, `academic_profiles`
- Tên hàm xuất hiện trong [communication.repository.ts L32](../../backend/src/modules/communication/communication.repository.ts#L32)

### `campus_direct`

- Định nghĩa tại [202612120900_integration_full_system.sql L455](../../database/migrations/202612120900_integration_full_system.sql#L455)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_target uuid`, `p_message text`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `conversations`, `m2_actor`, `m2_fail`, `users`, `conversation_participants`, `campus_send_message`
- Tên hàm xuất hiện trong [direct-message.service.ts L5](../../backend/src/modules/communication/services/direct-message.service.ts#L5)

### `campus_public_user`

- Định nghĩa tại [202612120900_integration_full_system.sql L480](../../database/migrations/202612120900_integration_full_system.sql#L480)
- Tham số theo thứ tự gồm `p_user uuid`, `p_extended boolean DEFAULT false`
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `user_skills`, `users`, `academic_profiles`

### `campus_workspace`

- Định nghĩa tại [202612120900_integration_full_system.sql L491](../../database/migrations/202612120900_integration_full_system.sql#L491)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_group uuid`, `p_docs_only boolean`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `study_groups`, `group_members`, `m2_actor`, `m2_fail`, `campus_public_user`, `group_documents`, `courses`, `recruitment_slots`, `kanban_tasks`, `group_applications`, `conversations`
- Tên hàm xuất hiện trong [group-storage.service.ts L15](../../backend/src/modules/study-group/services/group-storage.service.ts#L15), [group-workspace.service.ts L6](../../backend/src/modules/study-group/services/group-workspace.service.ts#L6)

### `campus_message_view`

- Định nghĩa tại [202612120900_integration_full_system.sql L524](../../database/migrations/202612120900_integration_full_system.sql#L524)
- Tham số theo thứ tự gồm `m public.messages`
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `campus_public_user`

### `campus_messages`

- Định nghĩa tại [202612120900_integration_full_system.sql L530](../../database/migrations/202612120900_integration_full_system.sql#L530)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_conversation uuid`, `p_before timestamptz`, `p_before_id uuid`, `p_limit int`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `conversations`, `m2_actor`, `study_groups`, `group_members`, `m2_fail`, `conversation_participants`, `messages`, `campus_message_view`
- Tên hàm xuất hiện trong [communication.repository.ts L23](../../backend/src/modules/communication/communication.repository.ts#L23)

### `campus_conversations`

- Định nghĩa tại [202612120900_integration_full_system.sql L560](../../database/migrations/202612120900_integration_full_system.sql#L560)
- Tham số theo thứ tự gồm `p_actor uuid`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `m2_actor`, `study_groups`, `courses`, `campus_public_user`, `conversation_participants`, `campus_message_view`, `messages`, `conversations`, `group_members`
- Tên hàm xuất hiện trong [communication.repository.ts L10](../../backend/src/modules/communication/communication.repository.ts#L10)

### `campus_discover_groups`

- Định nghĩa tại [202612120900_integration_full_system.sql L579](../../database/migrations/202612120900_integration_full_system.sql#L579)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_filter jsonb`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `courses`, `m2_fail`, `study_groups`, `recruitment_slots`, `campus_public_user`, `group_members`, `group_applications`
- Tên hàm xuất hiện trong [study-group.repository.ts L7](../../backend/src/modules/study-group/study-group.repository.ts#L7)

### `campus_resource_view`

- Định nghĩa tại [202612120900_integration_full_system.sql L615](../../database/migrations/202612120900_integration_full_system.sql#L615)
- Tham số theo thứ tự gồm `d public.documents`
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `faculties`, `courses`, `campus_public_user`

### `campus_resource_query`

- Định nghĩa tại [202612120900_integration_full_system.sql L623](../../database/migrations/202612120900_integration_full_system.sql#L623)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_document uuid`, `p_filter jsonb`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `documents`, `m2_fail`, `campus_resource_view`, `m2_actor`, `courses`
- Tên hàm xuất hiện trong [resource-hub.repository.ts L8](../../backend/src/modules/resource-hub/resource-hub.repository.ts#L8)

### `campus_resource_save`

- Định nghĩa tại [202612120900_integration_full_system.sql L657](../../database/migrations/202612120900_integration_full_system.sql#L657)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_document uuid`, `p_input jsonb`, `p_remove boolean`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `documents`, `m2_actor`, `m2_fail`, `document_type`, `campus_resource_view`
- Tên hàm xuất hiện trong [resource-hub.repository.ts L18](../../backend/src/modules/resource-hub/resource-hub.repository.ts#L18)

### `campus_resource_hierarchy`

- Định nghĩa tại [202612120900_integration_full_system.sql L702](../../database/migrations/202612120900_integration_full_system.sql#L702)
- Hàm không nhận tham số.
- Kiểu trả về `jsonb` · Ngôn ngữ `sql`
- Tham chiếu trong SQL gồm `documents`, `courses`, `faculties`
- Tên hàm xuất hiện trong [document-hierarchy.service.ts L5](../../backend/src/modules/resource-hub/services/document-hierarchy.service.ts#L5)

### `campus_notifications`

- Định nghĩa tại [202612120900_integration_full_system.sql L716](../../database/migrations/202612120900_integration_full_system.sql#L716)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_page int`, `p_limit int`, `p_unread boolean`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `users`, `m2_fail`, `notifications`, `posts`, `campus_public_user`
- Tên hàm xuất hiện trong [realtime-notification.service.ts L33](../../backend/src/modules/communication/services/realtime-notification.service.ts#L33)

### `campus_notifications_read`

- Định nghĩa tại [202612120900_integration_full_system.sql L745](../../database/migrations/202612120900_integration_full_system.sql#L745)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_id uuid`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `users`, `m2_fail`, `notifications`
- Tên hàm xuất hiện trong [realtime-notification.service.ts L41](../../backend/src/modules/communication/services/realtime-notification.service.ts#L41)

## 202612121200 release hardening

### `m2_moderate`

- Định nghĩa tại [202612121200_release_hardening.sql L250](../../database/migrations/202612121200_release_hardening.sql#L250)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_type text`, `p_target uuid`, `p_resolution text`, `p_action text`, `p_reason text`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `user_role`, `moderation_actions`, `m2_actor`, `m2_moderation_target`, `m2_fail`, `m5_is_anonymous_content`, `content_reports`, `m2_set_moderation_status`, `m2_record_karma`, `m5_write_audit`
- Tên hàm xuất hiện trong [report-engine.service.ts L261](../../backend/src/modules/moderation/services/report-engine.service.ts#L261)

### `campus_send_message`

- Định nghĩa tại [202612121200_release_hardening.sql L409](../../database/migrations/202612121200_release_hardening.sql#L409)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_conversation uuid`, `p_input jsonb`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `conversations`, `messages`, `m2_actor`, `m2_fail`, `study_groups`, `group_members`, `conversation_participants`, `users`, `chat_message_type`, `academic_profiles`
- Tên hàm xuất hiện trong [communication.repository.ts L32](../../backend/src/modules/communication/communication.repository.ts#L32)

### `campus_discover_groups`

- Định nghĩa tại [202612121200_release_hardening.sql L435](../../database/migrations/202612121200_release_hardening.sql#L435)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_filter jsonb`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `courses`, `m2_fail`, `study_groups`, `recruitment_slots`, `campus_public_user`, `group_members`, `group_applications`
- Tên hàm xuất hiện trong [study-group.repository.ts L7](../../backend/src/modules/study-group/study-group.repository.ts#L7)

### `campus_resource_query`

- Định nghĩa tại [202612121200_release_hardening.sql L472](../../database/migrations/202612121200_release_hardening.sql#L472)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_document uuid`, `p_filter jsonb`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `documents`, `m2_fail`, `campus_resource_view`, `m2_actor`, `courses`
- Tên hàm xuất hiện trong [resource-hub.repository.ts L8](../../backend/src/modules/resource-hub/resource-hub.repository.ts#L8)

### `campus_notifications`

- Định nghĩa tại [202612121200_release_hardening.sql L507](../../database/migrations/202612121200_release_hardening.sql#L507)
- Tham số theo thứ tự gồm `p_actor uuid`, `p_page int`, `p_limit int`, `p_unread boolean`
- Kiểu trả về `jsonb` · Ngôn ngữ `plpgsql`
- Tham chiếu trong SQL gồm `users`, `m2_fail`, `notifications`, `posts`, `campus_public_user`
- Tên hàm xuất hiện trong [realtime-notification.service.ts L33](../../backend/src/modules/communication/services/realtime-notification.service.ts#L33)
