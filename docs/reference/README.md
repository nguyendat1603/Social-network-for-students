# Campus Social · Tra cứu kỹ thuật và kiểm thử

Tra cứu theo mã nguồn `1e677ae`. Xem [hợp đồng chung](../SHARED_CONTRACTS.md) và [trạng thái triển khai](../IMPLEMENTATION_STATUS.md) khi xác định phạm vi nghiệm thu.

## Chọn điểm bắt đầu

- [M1 · Tài khoản và hồ sơ](identity.md)
- [M2 · Bảng tin và thảo luận](feed.md)
- [M2 · Học phần và đánh giá](course-review.md)
- [M3 · Kho học liệu](resource-hub.md)
- [M4 · Nhóm học tập](study-group.md)
- [M4 · Hội thoại và thông báo](communication.md)
- [M5 · Quản trị và kiểm duyệt](moderation.md)
- [Hàm PostgreSQL](sql-functions.md)
- [Lỗi HTTP](errors.md)

## Đọc kết quả

Tên ca được giữ nguyên để tìm trong log. Các liên kết chỉ đến khai báo test và các nhóm assertion theo vị trí trong file. Số vị trí tĩnh có thể khác số lần chạy do vòng lặp và điều kiện bỏ qua. Với test lồng nhau, đọc cả phần thiết lập ở test cha.

Đây là danh mục các ca có tên cố định trong file `*.test.cjs`. Kiểm tra điều kiện chạy trong [hướng dẫn môi trường cô lập](../FULL_SYSTEM_SETUP.md) trước khi dùng các suite tích hợp. Đối chiếu [checklist nghiệm thu](../ACCEPTANCE_CHECKLIST.md) để xác định các bước cần kiểm tra trên trình duyệt.

## `backend/tests/integration/full-system-postgres.test.cjs`

### Full-system HTTP and real PostgreSQL

- Mở [khai báo test L9](../../backend/tests/integration/full-system-postgres.test.cjs#L9)
- `assert.equal` tại [L11](../../backend/tests/integration/full-system-postgres.test.cjs#L11)
- `assert.ok` tại [L30](../../backend/tests/integration/full-system-postgres.test.cjs#L30)
- `assert.doesNotMatch` tại [L39](../../backend/tests/integration/full-system-postgres.test.cjs#L39)

### resource search, URL handling, ownership, archive and reporting visibility

- Mở [khai báo test L48](../../backend/tests/integration/full-system-postgres.test.cjs#L48)
- `assert.rejects` tại [L58](../../backend/tests/integration/full-system-postgres.test.cjs#L58)
- `assert.equal` tại [L60](../../backend/tests/integration/full-system-postgres.test.cjs#L60), [L68](../../backend/tests/integration/full-system-postgres.test.cjs#L68), [L71](../../backend/tests/integration/full-system-postgres.test.cjs#L71), [L72](../../backend/tests/integration/full-system-postgres.test.cjs#L72), [L73](../../backend/tests/integration/full-system-postgres.test.cjs#L73), [L75](../../backend/tests/integration/full-system-postgres.test.cjs#L75), [L77](../../backend/tests/integration/full-system-postgres.test.cjs#L77), [L78](../../backend/tests/integration/full-system-postgres.test.cjs#L78), [L79](../../backend/tests/integration/full-system-postgres.test.cjs#L79), [L94](../../backend/tests/integration/full-system-postgres.test.cjs#L94), [L103](../../backend/tests/integration/full-system-postgres.test.cjs#L103)
- `assert.doesNotMatch` tại [L90](../../backend/tests/integration/full-system-postgres.test.cjs#L90)

### resource vote, counters and Karma commit or roll back together

- Mở [khai báo test L107](../../backend/tests/integration/full-system-postgres.test.cjs#L107)
- `assert.equal` tại [L118](../../backend/tests/integration/full-system-postgres.test.cjs#L118), [L125](../../backend/tests/integration/full-system-postgres.test.cjs#L125)

### last-slot approval, task/document ACL, leadership and revocation

- Mở [khai báo test L131](../../backend/tests/integration/full-system-postgres.test.cjs#L131)
- `assert.equal` tại [L137](../../backend/tests/integration/full-system-postgres.test.cjs#L137), [L151](../../backend/tests/integration/full-system-postgres.test.cjs#L151), [L159](../../backend/tests/integration/full-system-postgres.test.cjs#L159), [L163](../../backend/tests/integration/full-system-postgres.test.cjs#L163), [L178](../../backend/tests/integration/full-system-postgres.test.cjs#L178), [L181](../../backend/tests/integration/full-system-postgres.test.cjs#L181), [L196](../../backend/tests/integration/full-system-postgres.test.cjs#L196), [L197](../../backend/tests/integration/full-system-postgres.test.cjs#L197), [L199](../../backend/tests/integration/full-system-postgres.test.cjs#L199)
- `assert.deepEqual` tại [L138](../../backend/tests/integration/full-system-postgres.test.cjs#L138)
- `assert.ok` tại [L176](../../backend/tests/integration/full-system-postgres.test.cjs#L176), [L195](../../backend/tests/integration/full-system-postgres.test.cjs#L195)

### DM eligibility, tied history pagination beyond 50, suspension and notification redaction

- Mở [khai báo test L203](../../backend/tests/integration/full-system-postgres.test.cjs#L203)
- `assert.equal` tại [L212](../../backend/tests/integration/full-system-postgres.test.cjs#L212), [L221](../../backend/tests/integration/full-system-postgres.test.cjs#L221), [L223](../../backend/tests/integration/full-system-postgres.test.cjs#L223), [L235](../../backend/tests/integration/full-system-postgres.test.cjs#L235), [L236](../../backend/tests/integration/full-system-postgres.test.cjs#L236), [L238](../../backend/tests/integration/full-system-postgres.test.cjs#L238), [L243](../../backend/tests/integration/full-system-postgres.test.cjs#L243), [L245](../../backend/tests/integration/full-system-postgres.test.cjs#L245), [L247](../../backend/tests/integration/full-system-postgres.test.cjs#L247)
- `assert.ok` tại [L221](../../backend/tests/integration/full-system-postgres.test.cjs#L221)
- `assert.notEqual` tại [L242](../../backend/tests/integration/full-system-postgres.test.cjs#L242)

## `backend/tests/integration/m1-local-http.test.cjs`

### M1 running local API uses live roles/status and revokes a suspended session

- Mở [khai báo test L8](../../backend/tests/integration/m1-local-http.test.cjs#L8)
- `assert.ok` tại [L13](../../backend/tests/integration/m1-local-http.test.cjs#L13)
- `assert.equal` tại [L25](../../backend/tests/integration/m1-local-http.test.cjs#L25), [L28](../../backend/tests/integration/m1-local-http.test.cjs#L28), [L33](../../backend/tests/integration/m1-local-http.test.cjs#L33), [L34](../../backend/tests/integration/m1-local-http.test.cjs#L34), [L35](../../backend/tests/integration/m1-local-http.test.cjs#L35), [L37](../../backend/tests/integration/m1-local-http.test.cjs#L37), [L39](../../backend/tests/integration/m1-local-http.test.cjs#L39), [L40](../../backend/tests/integration/m1-local-http.test.cjs#L40), [L42](../../backend/tests/integration/m1-local-http.test.cjs#L42), [L43](../../backend/tests/integration/m1-local-http.test.cjs#L43), [L45](../../backend/tests/integration/m1-local-http.test.cjs#L45)

## `backend/tests/integration/m1-postgres.test.cjs`

### M1 PostgreSQL / HTTP / SMTP fixture suite

- Mở [khai báo test L60](../../backend/tests/integration/m1-postgres.test.cjs#L60)
- `assert.equal` tại [L66](../../backend/tests/integration/m1-postgres.test.cjs#L66)

### DB denies direct data/RPC to anon/authenticated, service_role is allowed; rate limit atomic

- Mở [khai báo test L107](../../backend/tests/integration/m1-postgres.test.cjs#L107)
- `assert.equal` tại [L108](../../backend/tests/integration/m1-postgres.test.cjs#L108), [L114](../../backend/tests/integration/m1-postgres.test.cjs#L114)

### register, resumption, duplicate, wrong/superseded/reused OTP and current-role app permissions

- Mở [khai báo test L117](../../backend/tests/integration/m1-postgres.test.cjs#L117)
- `assert.equal` tại [L120](../../backend/tests/integration/m1-postgres.test.cjs#L120), [L122](../../backend/tests/integration/m1-postgres.test.cjs#L122), [L123](../../backend/tests/integration/m1-postgres.test.cjs#L123), [L125](../../backend/tests/integration/m1-postgres.test.cjs#L125), [L126](../../backend/tests/integration/m1-postgres.test.cjs#L126), [L128](../../backend/tests/integration/m1-postgres.test.cjs#L128), [L131](../../backend/tests/integration/m1-postgres.test.cjs#L131), [L133](../../backend/tests/integration/m1-postgres.test.cjs#L133), [L134](../../backend/tests/integration/m1-postgres.test.cjs#L134), [L135](../../backend/tests/integration/m1-postgres.test.cjs#L135), [L136](../../backend/tests/integration/m1-postgres.test.cjs#L136), [L137](../../backend/tests/integration/m1-postgres.test.cjs#L137), [L139](../../backend/tests/integration/m1-postgres.test.cjs#L139), [L141](../../backend/tests/integration/m1-postgres.test.cjs#L141), [L144](../../backend/tests/integration/m1-postgres.test.cjs#L144), [L145](../../backend/tests/integration/m1-postgres.test.cjs#L145), [L147](../../backend/tests/integration/m1-postgres.test.cjs#L147), [L148](../../backend/tests/integration/m1-postgres.test.cjs#L148), [L149](../../backend/tests/integration/m1-postgres.test.cjs#L149), [L152](../../backend/tests/integration/m1-postgres.test.cjs#L152), [L154](../../backend/tests/integration/m1-postgres.test.cjs#L154), [L155](../../backend/tests/integration/m1-postgres.test.cjs#L155), [L156](../../backend/tests/integration/m1-postgres.test.cjs#L156), [L157](../../backend/tests/integration/m1-postgres.test.cjs#L157), [L159](../../backend/tests/integration/m1-postgres.test.cjs#L159), [L160](../../backend/tests/integration/m1-postgres.test.cjs#L160), [L162](../../backend/tests/integration/m1-postgres.test.cjs#L162), [L163](../../backend/tests/integration/m1-postgres.test.cjs#L163), [L164](../../backend/tests/integration/m1-postgres.test.cjs#L164), [L165](../../backend/tests/integration/m1-postgres.test.cjs#L165), [L167](../../backend/tests/integration/m1-postgres.test.cjs#L167), [L168](../../backend/tests/integration/m1-postgres.test.cjs#L168), [L170](../../backend/tests/integration/m1-postgres.test.cjs#L170), [L172](../../backend/tests/integration/m1-postgres.test.cjs#L172)
- `assert.match` tại [L129](../../backend/tests/integration/m1-postgres.test.cjs#L129), [L130](../../backend/tests/integration/m1-postgres.test.cjs#L130)
- `assert.notEqual` tại [L143](../../backend/tests/integration/m1-postgres.test.cjs#L143)

### TTL, failed-attempt lockout, missing mail setup, and controlled SMTP rejection

- Mở [khai báo test L175](../../backend/tests/integration/m1-postgres.test.cjs#L175)
- `assert.equal` tại [L177](../../backend/tests/integration/m1-postgres.test.cjs#L177), [L180](../../backend/tests/integration/m1-postgres.test.cjs#L180), [L182](../../backend/tests/integration/m1-postgres.test.cjs#L182), [L186](../../backend/tests/integration/m1-postgres.test.cjs#L186), [L187](../../backend/tests/integration/m1-postgres.test.cjs#L187), [L188](../../backend/tests/integration/m1-postgres.test.cjs#L188), [L190](../../backend/tests/integration/m1-postgres.test.cjs#L190), [L191](../../backend/tests/integration/m1-postgres.test.cjs#L191), [L192](../../backend/tests/integration/m1-postgres.test.cjs#L192), [L195](../../backend/tests/integration/m1-postgres.test.cjs#L195)

### refresh rotation + parallel replay, logout fallback bearer, and suspend/ban revoke old sessions

- Mở [khai báo test L198](../../backend/tests/integration/m1-postgres.test.cjs#L198)
- `assert.equal` tại [L200](../../backend/tests/integration/m1-postgres.test.cjs#L200), [L203](../../backend/tests/integration/m1-postgres.test.cjs#L203), [L208](../../backend/tests/integration/m1-postgres.test.cjs#L208), [L210](../../backend/tests/integration/m1-postgres.test.cjs#L210), [L212](../../backend/tests/integration/m1-postgres.test.cjs#L212), [L214](../../backend/tests/integration/m1-postgres.test.cjs#L214), [L215](../../backend/tests/integration/m1-postgres.test.cjs#L215), [L219](../../backend/tests/integration/m1-postgres.test.cjs#L219), [L221](../../backend/tests/integration/m1-postgres.test.cjs#L221), [L222](../../backend/tests/integration/m1-postgres.test.cjs#L222), [L226](../../backend/tests/integration/m1-postgres.test.cjs#L226), [L227](../../backend/tests/integration/m1-postgres.test.cjs#L227), [L228](../../backend/tests/integration/m1-postgres.test.cjs#L228), [L231](../../backend/tests/integration/m1-postgres.test.cjs#L231)
- `assert.notEqual` tại [L213](../../backend/tests/integration/m1-postgres.test.cjs#L213)
- `assert.deepEqual` tại [L218](../../backend/tests/integration/m1-postgres.test.cjs#L218)

### recovery generic result, separate purpose, expiration, parallel single-use, all sessions revoked

- Mở [khai báo test L234](../../backend/tests/integration/m1-postgres.test.cjs#L234)
- `assert.equal` tại [L242](../../backend/tests/integration/m1-postgres.test.cjs#L242), [L246](../../backend/tests/integration/m1-postgres.test.cjs#L246), [L248](../../backend/tests/integration/m1-postgres.test.cjs#L248), [L250](../../backend/tests/integration/m1-postgres.test.cjs#L250), [L255](../../backend/tests/integration/m1-postgres.test.cjs#L255), [L256](../../backend/tests/integration/m1-postgres.test.cjs#L256), [L257](../../backend/tests/integration/m1-postgres.test.cjs#L257), [L259](../../backend/tests/integration/m1-postgres.test.cjs#L259), [L260](../../backend/tests/integration/m1-postgres.test.cjs#L260), [L261](../../backend/tests/integration/m1-postgres.test.cjs#L261), [L262](../../backend/tests/integration/m1-postgres.test.cjs#L262)
- `assert.deepEqual` tại [L243](../../backend/tests/integration/m1-postgres.test.cjs#L243), [L254](../../backend/tests/integration/m1-postgres.test.cjs#L254)
- `assert.notEqual` tại [L245](../../backend/tests/integration/m1-postgres.test.cjs#L245), [L252](../../backend/tests/integration/m1-postgres.test.cjs#L252)

### profile and skills rollback and anonymous change cooldown under concurrency

- Mở [khai báo test L265](../../backend/tests/integration/m1-postgres.test.cjs#L265)
- `assert.equal` tại [L273](../../backend/tests/integration/m1-postgres.test.cjs#L273), [L274](../../backend/tests/integration/m1-postgres.test.cjs#L274), [L275](../../backend/tests/integration/m1-postgres.test.cjs#L275), [L277](../../backend/tests/integration/m1-postgres.test.cjs#L277), [L278](../../backend/tests/integration/m1-postgres.test.cjs#L278), [L283](../../backend/tests/integration/m1-postgres.test.cjs#L283)
- `assert.deepEqual` tại [L282](../../backend/tests/integration/m1-postgres.test.cjs#L282)

## `backend/tests/integration/m2-postgres.test.cjs`

### M2 real authentication → Express → isolated PostgreSQL

- Mở [khai báo test L9](../../backend/tests/integration/m2-postgres.test.cjs#L9)
- `assert.equal` tại [L13](../../backend/tests/integration/m2-postgres.test.cjs#L13), [L65](../../backend/tests/integration/m2-postgres.test.cjs#L65), [L66](../../backend/tests/integration/m2-postgres.test.cjs#L66), [L67](../../backend/tests/integration/m2-postgres.test.cjs#L67), [L70](../../backend/tests/integration/m2-postgres.test.cjs#L70)
- `assert.ok` tại [L31](../../backend/tests/integration/m2-postgres.test.cjs#L31), [L37](../../backend/tests/integration/m2-postgres.test.cjs#L37)

### service-only grants including raw author columns and private follow data

- Mở [khai báo test L74](../../backend/tests/integration/m2-postgres.test.cjs#L74)
- `assert.equal` tại [L75](../../backend/tests/integration/m2-postgres.test.cjs#L75), [L80](../../backend/tests/integration/m2-postgres.test.cjs#L80)

### scope consistency, public cross-scope navigation, literal search and stable page totals

- Mở [khai báo test L84](../../backend/tests/integration/m2-postgres.test.cjs#L84)
- `assert.equal` tại [L96](../../backend/tests/integration/m2-postgres.test.cjs#L96), [L97](../../backend/tests/integration/m2-postgres.test.cjs#L97), [L104](../../backend/tests/integration/m2-postgres.test.cjs#L104), [L109](../../backend/tests/integration/m2-postgres.test.cjs#L109)
- `assert.deepEqual` tại [L98](../../backend/tests/integration/m2-postgres.test.cjs#L98), [L102](../../backend/tests/integration/m2-postgres.test.cjs#L102), [L111](../../backend/tests/integration/m2-postgres.test.cjs#L111)
- `assert.ok` tại [L107](../../backend/tests/integration/m2-postgres.test.cjs#L107), [L109](../../backend/tests/integration/m2-postgres.test.cjs#L109)
- `assert.match` tại [L117](../../backend/tests/integration/m2-postgres.test.cjs#L117)

### own edit privacy, immutable context and rollback of post/tag/attachment writes

- Mở [khai báo test L120](../../backend/tests/integration/m2-postgres.test.cjs#L120)
- `assert.equal` tại [L127](../../backend/tests/integration/m2-postgres.test.cjs#L127), [L132](../../backend/tests/integration/m2-postgres.test.cjs#L132), [L133](../../backend/tests/integration/m2-postgres.test.cjs#L133), [L138](../../backend/tests/integration/m2-postgres.test.cjs#L138), [L139](../../backend/tests/integration/m2-postgres.test.cjs#L139)
- `assert.rejects` tại [L134](../../backend/tests/integration/m2-postgres.test.cjs#L134)
- `assert.deepEqual` tại [L140](../../backend/tests/integration/m2-postgres.test.cjs#L140)

### concurrent comments and nested replies preserve privacy and visible counters

- Mở [khai báo test L144](../../backend/tests/integration/m2-postgres.test.cjs#L144)
- `assert.equal` tại [L156](../../backend/tests/integration/m2-postgres.test.cjs#L156), [L157](../../backend/tests/integration/m2-postgres.test.cjs#L157), [L158](../../backend/tests/integration/m2-postgres.test.cjs#L158)

### duplicate/switch/cancel votes, persisted viewer state and one shared Karma award

- Mở [khai báo test L168](../../backend/tests/integration/m2-postgres.test.cjs#L168)
- `assert.equal` tại [L175](../../backend/tests/integration/m2-postgres.test.cjs#L175), [L176](../../backend/tests/integration/m2-postgres.test.cjs#L176), [L177](../../backend/tests/integration/m2-postgres.test.cjs#L177), [L179](../../backend/tests/integration/m2-postgres.test.cjs#L179), [L180](../../backend/tests/integration/m2-postgres.test.cjs#L180), [L183](../../backend/tests/integration/m2-postgres.test.cjs#L183)

### accepted answer switching/clearing, repeated and concurrent operations, anonymous notices

- Mở [khai báo test L186](../../backend/tests/integration/m2-postgres.test.cjs#L186)
- `assert.deepEqual` tại [L188](../../backend/tests/integration/m2-postgres.test.cjs#L188), [L191](../../backend/tests/integration/m2-postgres.test.cjs#L191), [L194](../../backend/tests/integration/m2-postgres.test.cjs#L194)
- `assert.equal` tại [L195](../../backend/tests/integration/m2-postgres.test.cjs#L195), [L196](../../backend/tests/integration/m2-postgres.test.cjs#L196), [L198](../../backend/tests/integration/m2-postgres.test.cjs#L198)

### moderation removes a full branch, clears acceptance and never resurrects owner removal

- Mở [khai báo test L201](../../backend/tests/integration/m2-postgres.test.cjs#L201)
- `assert.equal` tại [L206](../../backend/tests/integration/m2-postgres.test.cjs#L206), [L208](../../backend/tests/integration/m2-postgres.test.cjs#L208), [L209](../../backend/tests/integration/m2-postgres.test.cjs#L209), [L216](../../backend/tests/integration/m2-postgres.test.cjs#L216), [L217](../../backend/tests/integration/m2-postgres.test.cjs#L217), [L226](../../backend/tests/integration/m2-postgres.test.cjs#L226), [L232](../../backend/tests/integration/m2-postgres.test.cjs#L232), [L236](../../backend/tests/integration/m2-postgres.test.cjs#L236)
- `assert.ok` tại [L210](../../backend/tests/integration/m2-postgres.test.cjs#L210)

### private idempotent follows across fresh real login, no unverified follow or forged owner

- Mở [khai báo test L239](../../backend/tests/integration/m2-postgres.test.cjs#L239)
- `assert.deepEqual` tại [L243](../../backend/tests/integration/m2-postgres.test.cjs#L243), [L246](../../backend/tests/integration/m2-postgres.test.cjs#L246), [L248](../../backend/tests/integration/m2-postgres.test.cjs#L248)

### a hide racing votes, replies and answer selection produces no visible orphan or accepted pointer

- Mở [khai báo test L252](../../backend/tests/integration/m2-postgres.test.cjs#L252)
- `assert.equal` tại [L263](../../backend/tests/integration/m2-postgres.test.cjs#L263), [L265](../../backend/tests/integration/m2-postgres.test.cjs#L265), [L270](../../backend/tests/integration/m2-postgres.test.cjs#L270), [L271](../../backend/tests/integration/m2-postgres.test.cjs#L271)
- `assert.deepEqual` tại [L266](../../backend/tests/integration/m2-postgres.test.cjs#L266)

### Karma persistence failure rolls back the vote, counters and ledger together

- Mở [khai báo test L274](../../backend/tests/integration/m2-postgres.test.cjs#L274)
- `assert.equal` tại [L281](../../backend/tests/integration/m2-postgres.test.cjs#L281), [L282](../../backend/tests/integration/m2-postgres.test.cjs#L282)

### anonymous/named reviews, concurrent duplicate conflict and five published-only aggregates

- Mở [khai báo test L288](../../backend/tests/integration/m2-postgres.test.cjs#L288)
- `assert.ok` tại [L298](../../backend/tests/integration/m2-postgres.test.cjs#L298), [L311](../../backend/tests/integration/m2-postgres.test.cjs#L311)
- `assert.equal` tại [L299](../../backend/tests/integration/m2-postgres.test.cjs#L299), [L302](../../backend/tests/integration/m2-postgres.test.cjs#L302), [L303](../../backend/tests/integration/m2-postgres.test.cjs#L303), [L305](../../backend/tests/integration/m2-postgres.test.cjs#L305), [L310](../../backend/tests/integration/m2-postgres.test.cjs#L310), [L313](../../backend/tests/integration/m2-postgres.test.cjs#L313), [L316](../../backend/tests/integration/m2-postgres.test.cjs#L316), [L317](../../backend/tests/integration/m2-postgres.test.cjs#L317)
- `assert.deepEqual` tại [L306](../../backend/tests/integration/m2-postgres.test.cjs#L306)

### live suspension and ban reject old sessions and contributions without hiding public reads

- Mở [khai báo test L320](../../backend/tests/integration/m2-postgres.test.cjs#L320)
- `assert.equal` tại [L322](../../backend/tests/integration/m2-postgres.test.cjs#L322)

## `backend/tests/integration/m5-postgres.test.cjs`

### M5 real authentication → Express → isolated PostgreSQL

- Mở [khai báo test L10](../../backend/tests/integration/m5-postgres.test.cjs#L10)
- `assert.equal` tại [L12](../../backend/tests/integration/m5-postgres.test.cjs#L12)
- `assert.ok` tại [L42](../../backend/tests/integration/m5-postgres.test.cjs#L42), [L56](../../backend/tests/integration/m5-postgres.test.cjs#L56), [L65](../../backend/tests/integration/m5-postgres.test.cjs#L65)

### T1: DB grants deny anon/authenticated and enforce immutable audit log

- Mở [khai báo test L95](../../backend/tests/integration/m5-postgres.test.cjs#L95)
- `assert.equal` tại [L96](../../backend/tests/integration/m5-postgres.test.cjs#L96), [L105](../../backend/tests/integration/m5-postgres.test.cjs#L105)
- `assert.rejects` tại [L111](../../backend/tests/integration/m5-postgres.test.cjs#L111), [L115](../../backend/tests/integration/m5-postgres.test.cjs#L115)

### T2: reporting auth, concurrent duplicates and server-side rate limiting

- Mở [khai báo test L124](../../backend/tests/integration/m5-postgres.test.cjs#L124)
- `assert.equal` tại [L144](../../backend/tests/integration/m5-postgres.test.cjs#L144), [L145](../../backend/tests/integration/m5-postgres.test.cjs#L145), [L158](../../backend/tests/integration/m5-postgres.test.cjs#L158), [L163](../../backend/tests/integration/m5-postgres.test.cjs#L163)

### T3: distinct-reporter auto-hide without Karma/sanction and ADMIN-only settings

- Mở [khai báo test L169](../../backend/tests/integration/m5-postgres.test.cjs#L169)
- `assert.equal` tại [L181](../../backend/tests/integration/m5-postgres.test.cjs#L181), [L183](../../backend/tests/integration/m5-postgres.test.cjs#L183), [L190](../../backend/tests/integration/m5-postgres.test.cjs#L190), [L191](../../backend/tests/integration/m5-postgres.test.cjs#L191), [L192](../../backend/tests/integration/m5-postgres.test.cjs#L192), [L194](../../backend/tests/integration/m5-postgres.test.cjs#L194), [L195](../../backend/tests/integration/m5-postgres.test.cjs#L195)

### T4: hide/restore/soft-remove lifecycle, DOCUMENT statuses, M2 invariants & exactly-once penalty

- Mở [khai báo test L201](../../backend/tests/integration/m5-postgres.test.cjs#L201)
- `assert.equal` tại [L208](../../backend/tests/integration/m5-postgres.test.cjs#L208), [L209](../../backend/tests/integration/m5-postgres.test.cjs#L209), [L215](../../backend/tests/integration/m5-postgres.test.cjs#L215), [L221](../../backend/tests/integration/m5-postgres.test.cjs#L221), [L222](../../backend/tests/integration/m5-postgres.test.cjs#L222), [L226](../../backend/tests/integration/m5-postgres.test.cjs#L226), [L236](../../backend/tests/integration/m5-postgres.test.cjs#L236), [L237](../../backend/tests/integration/m5-postgres.test.cjs#L237), [L238](../../backend/tests/integration/m5-postgres.test.cjs#L238), [L259](../../backend/tests/integration/m5-postgres.test.cjs#L259), [L260](../../backend/tests/integration/m5-postgres.test.cjs#L260), [L265](../../backend/tests/integration/m5-postgres.test.cjs#L265), [L266](../../backend/tests/integration/m5-postgres.test.cjs#L266), [L278](../../backend/tests/integration/m5-postgres.test.cjs#L278), [L279](../../backend/tests/integration/m5-postgres.test.cjs#L279)

### T5 & T6: grouped queue pagination, anonymous privacy, audited trace and audit-failure rollback

- Mở [khai báo test L285](../../backend/tests/integration/m5-postgres.test.cjs#L285)
- `assert.equal` tại [L306](../../backend/tests/integration/m5-postgres.test.cjs#L306), [L307](../../backend/tests/integration/m5-postgres.test.cjs#L307), [L308](../../backend/tests/integration/m5-postgres.test.cjs#L308), [L309](../../backend/tests/integration/m5-postgres.test.cjs#L309), [L311](../../backend/tests/integration/m5-postgres.test.cjs#L311), [L316](../../backend/tests/integration/m5-postgres.test.cjs#L316), [L317](../../backend/tests/integration/m5-postgres.test.cjs#L317), [L318](../../backend/tests/integration/m5-postgres.test.cjs#L318), [L320](../../backend/tests/integration/m5-postgres.test.cjs#L320), [L321](../../backend/tests/integration/m5-postgres.test.cjs#L321), [L322](../../backend/tests/integration/m5-postgres.test.cjs#L322), [L337](../../backend/tests/integration/m5-postgres.test.cjs#L337), [L338](../../backend/tests/integration/m5-postgres.test.cjs#L338), [L339](../../backend/tests/integration/m5-postgres.test.cjs#L339), [L340](../../backend/tests/integration/m5-postgres.test.cjs#L340), [L347](../../backend/tests/integration/m5-postgres.test.cjs#L347), [L348](../../backend/tests/integration/m5-postgres.test.cjs#L348), [L349](../../backend/tests/integration/m5-postgres.test.cjs#L349), [L350](../../backend/tests/integration/m5-postgres.test.cjs#L350), [L351](../../backend/tests/integration/m5-postgres.test.cjs#L351), [L365](../../backend/tests/integration/m5-postgres.test.cjs#L365), [L366](../../backend/tests/integration/m5-postgres.test.cjs#L366), [L367](../../backend/tests/integration/m5-postgres.test.cjs#L367)
- `assert.ok` tại [L312](../../backend/tests/integration/m5-postgres.test.cjs#L312), [L341](../../backend/tests/integration/m5-postgres.test.cjs#L341), [L346](../../backend/tests/integration/m5-postgres.test.cjs#L346)
- `assert.match` tại [L336](../../backend/tests/integration/m5-postgres.test.cjs#L336)

### T7: staff role matrix, sanctions, suspension expiry, session non-resurrection & concurrent last-admin guard

- Mở [khai báo test L377](../../backend/tests/integration/m5-postgres.test.cjs#L377)
- `assert.equal` tại [L399](../../backend/tests/integration/m5-postgres.test.cjs#L399), [L401](../../backend/tests/integration/m5-postgres.test.cjs#L401), [L421](../../backend/tests/integration/m5-postgres.test.cjs#L421), [L438](../../backend/tests/integration/m5-postgres.test.cjs#L438), [L439](../../backend/tests/integration/m5-postgres.test.cjs#L439), [L440](../../backend/tests/integration/m5-postgres.test.cjs#L440), [L475](../../backend/tests/integration/m5-postgres.test.cjs#L475), [L477](../../backend/tests/integration/m5-postgres.test.cjs#L477)
- `assert.doesNotMatch` tại [L404](../../backend/tests/integration/m5-postgres.test.cjs#L404), [L420](../../backend/tests/integration/m5-postgres.test.cjs#L420)
- `assert.ok` tại [L419](../../backend/tests/integration/m5-postgres.test.cjs#L419)

### T8: ADMIN-only catalog management, uniqueness, archive parent/child rules & historical preservation

- Mở [khai báo test L494](../../backend/tests/integration/m5-postgres.test.cjs#L494)
- `assert.equal` tại [L509](../../backend/tests/integration/m5-postgres.test.cjs#L509), [L554](../../backend/tests/integration/m5-postgres.test.cjs#L554), [L556](../../backend/tests/integration/m5-postgres.test.cjs#L556), [L586](../../backend/tests/integration/m5-postgres.test.cjs#L586), [L587](../../backend/tests/integration/m5-postgres.test.cjs#L587), [L606](../../backend/tests/integration/m5-postgres.test.cjs#L606)
- `assert.ok` tại [L582](../../backend/tests/integration/m5-postgres.test.cjs#L582), [L584](../../backend/tests/integration/m5-postgres.test.cjs#L584)

### T9: role-scoped audit visibility, filters and fixed moderation_actions join

- Mở [khai báo test L615](../../backend/tests/integration/m5-postgres.test.cjs#L615)
- `assert.ok` tại [L618](../../backend/tests/integration/m5-postgres.test.cjs#L618), [L619](../../backend/tests/integration/m5-postgres.test.cjs#L619), [L625](../../backend/tests/integration/m5-postgres.test.cjs#L625), [L629](../../backend/tests/integration/m5-postgres.test.cjs#L629), [L630](../../backend/tests/integration/m5-postgres.test.cjs#L630)

### T10: simplified Karma summary/history/leaderboard and retired Karma access restrictions

- Mở [khai báo test L636](../../backend/tests/integration/m5-postgres.test.cjs#L636)
- `assert.equal` tại [L649](../../backend/tests/integration/m5-postgres.test.cjs#L649), [L650](../../backend/tests/integration/m5-postgres.test.cjs#L650), [L651](../../backend/tests/integration/m5-postgres.test.cjs#L651), [L652](../../backend/tests/integration/m5-postgres.test.cjs#L652), [L657](../../backend/tests/integration/m5-postgres.test.cjs#L657), [L658](../../backend/tests/integration/m5-postgres.test.cjs#L658), [L662](../../backend/tests/integration/m5-postgres.test.cjs#L662), [L666](../../backend/tests/integration/m5-postgres.test.cjs#L666), [L673](../../backend/tests/integration/m5-postgres.test.cjs#L673), [L674](../../backend/tests/integration/m5-postgres.test.cjs#L674), [L675](../../backend/tests/integration/m5-postgres.test.cjs#L675), [L676](../../backend/tests/integration/m5-postgres.test.cjs#L676), [L681](../../backend/tests/integration/m5-postgres.test.cjs#L681), [L682](../../backend/tests/integration/m5-postgres.test.cjs#L682), [L683](../../backend/tests/integration/m5-postgres.test.cjs#L683), [L684](../../backend/tests/integration/m5-postgres.test.cjs#L684), [L685](../../backend/tests/integration/m5-postgres.test.cjs#L685)
- `assert.ok` tại [L656](../../backend/tests/integration/m5-postgres.test.cjs#L656), [L659](../../backend/tests/integration/m5-postgres.test.cjs#L659), [L660](../../backend/tests/integration/m5-postgres.test.cjs#L660), [L661](../../backend/tests/integration/m5-postgres.test.cjs#L661), [L663](../../backend/tests/integration/m5-postgres.test.cjs#L663), [L671](../../backend/tests/integration/m5-postgres.test.cjs#L671)
- `assert.notEqual` tại [L667](../../backend/tests/integration/m5-postgres.test.cjs#L667)

## `backend/tests/integration/release-hardening-postgres.test.cjs`

### Release hardening: migration safety, identity column grants, preflight/postflight, and admin provisioning

- Mở [khai báo test L74](../../backend/tests/integration/release-hardening-postgres.test.cjs#L74)

### 1. Baseline 01..08 preflight + prerequisite enforcement when Dev 2, integration, or baseline constraints are missing

- Mở [khai báo test L77](../../backend/tests/integration/release-hardening-postgres.test.cjs#L77)
- `assert.equal` tại [L84](../../backend/tests/integration/release-hardening-postgres.test.cjs#L84)
- `assert.match` tại [L85](../../backend/tests/integration/release-hardening-postgres.test.cjs#L85)
- `assert.rejects` tại [L91](../../backend/tests/integration/release-hardening-postgres.test.cjs#L91), [L96](../../backend/tests/integration/release-hardening-postgres.test.cjs#L96), [L104](../../backend/tests/integration/release-hardening-postgres.test.cjs#L104)

### 2. Orphaned PROJECT_GROUP conversation fails safely, preserves historical participants/messages, and identity column grants close completely

- Mở [khai báo test L110](../../backend/tests/integration/release-hardening-postgres.test.cjs#L110)
- `assert.equal` tại [L163](../../backend/tests/integration/release-hardening-postgres.test.cjs#L163), [L173](../../backend/tests/integration/release-hardening-postgres.test.cjs#L173), [L175](../../backend/tests/integration/release-hardening-postgres.test.cjs#L175), [L213](../../backend/tests/integration/release-hardening-postgres.test.cjs#L213), [L228](../../backend/tests/integration/release-hardening-postgres.test.cjs#L228), [L229](../../backend/tests/integration/release-hardening-postgres.test.cjs#L229), [L261](../../backend/tests/integration/release-hardening-postgres.test.cjs#L261), [L262](../../backend/tests/integration/release-hardening-postgres.test.cjs#L262), [L266](../../backend/tests/integration/release-hardening-postgres.test.cjs#L266), [L270](../../backend/tests/integration/release-hardening-postgres.test.cjs#L270), [L274](../../backend/tests/integration/release-hardening-postgres.test.cjs#L274), [L302](../../backend/tests/integration/release-hardening-postgres.test.cjs#L302), [L303](../../backend/tests/integration/release-hardening-postgres.test.cjs#L303), [L304](../../backend/tests/integration/release-hardening-postgres.test.cjs#L304)
- `assert.match` tại [L164](../../backend/tests/integration/release-hardening-postgres.test.cjs#L164), [L165](../../backend/tests/integration/release-hardening-postgres.test.cjs#L165), [L166](../../backend/tests/integration/release-hardening-postgres.test.cjs#L166)
- `assert.rejects` tại [L169](../../backend/tests/integration/release-hardening-postgres.test.cjs#L169), [L193](../../backend/tests/integration/release-hardening-postgres.test.cjs#L193), [L218](../../backend/tests/integration/release-hardening-postgres.test.cjs#L218), [L231](../../backend/tests/integration/release-hardening-postgres.test.cjs#L231), [L252](../../backend/tests/integration/release-hardening-postgres.test.cjs#L252), [L277](../../backend/tests/integration/release-hardening-postgres.test.cjs#L277), [L281](../../backend/tests/integration/release-hardening-postgres.test.cjs#L281)
- `assert.notEqual` tại [L289](../../backend/tests/integration/release-hardening-postgres.test.cjs#L289), [L291](../../backend/tests/integration/release-hardening-postgres.test.cjs#L291), [L295](../../backend/tests/integration/release-hardening-postgres.test.cjs#L295), [L299](../../backend/tests/integration/release-hardening-postgres.test.cjs#L299), [L306](../../backend/tests/integration/release-hardening-postgres.test.cjs#L306)

### 3. Staff self-moderation governance: blocks self-dismiss & self-restore (named + anonymous), allows peer moderation and audited self-removal

- Mở [khai báo test L309](../../backend/tests/integration/release-hardening-postgres.test.cjs#L309)
- `assert.ok` tại [L337](../../backend/tests/integration/release-hardening-postgres.test.cjs#L337), [L372](../../backend/tests/integration/release-hardening-postgres.test.cjs#L372)
- `assert.equal` tại [L367](../../backend/tests/integration/release-hardening-postgres.test.cjs#L367), [L373](../../backend/tests/integration/release-hardening-postgres.test.cjs#L373), [L374](../../backend/tests/integration/release-hardening-postgres.test.cjs#L374), [L381](../../backend/tests/integration/release-hardening-postgres.test.cjs#L381), [L382](../../backend/tests/integration/release-hardening-postgres.test.cjs#L382), [L383](../../backend/tests/integration/release-hardening-postgres.test.cjs#L383), [L390](../../backend/tests/integration/release-hardening-postgres.test.cjs#L390), [L395](../../backend/tests/integration/release-hardening-postgres.test.cjs#L395), [L396](../../backend/tests/integration/release-hardening-postgres.test.cjs#L396), [L403](../../backend/tests/integration/release-hardening-postgres.test.cjs#L403), [L437](../../backend/tests/integration/release-hardening-postgres.test.cjs#L437), [L444](../../backend/tests/integration/release-hardening-postgres.test.cjs#L444), [L445](../../backend/tests/integration/release-hardening-postgres.test.cjs#L445), [L446](../../backend/tests/integration/release-hardening-postgres.test.cjs#L446), [L447](../../backend/tests/integration/release-hardening-postgres.test.cjs#L447), [L448](../../backend/tests/integration/release-hardening-postgres.test.cjs#L448)

## `backend/tests/regression/dev2-m3-resource-hub.test.cjs`

### M3 validation enforces safe URL-first metadata and non-empty updates

- Mở [khai báo test L25](../../backend/tests/regression/dev2-m3-resource-hub.test.cjs#L25)
- `assert.equal` tại [L27](../../backend/tests/regression/dev2-m3-resource-hub.test.cjs#L27), [L28](../../backend/tests/regression/dev2-m3-resource-hub.test.cjs#L28), [L30](../../backend/tests/regression/dev2-m3-resource-hub.test.cjs#L30), [L31](../../backend/tests/regression/dev2-m3-resource-hub.test.cjs#L31), [L32](../../backend/tests/regression/dev2-m3-resource-hub.test.cjs#L32)

### M3 repository maps callers to versioned RPC boundary; soft removal does not hard-delete

- Mở [khai báo test L35](../../backend/tests/regression/dev2-m3-resource-hub.test.cjs#L35)
- `assert.deepEqual` tại [L40](../../backend/tests/regression/dev2-m3-resource-hub.test.cjs#L40), [L42](../../backend/tests/regression/dev2-m3-resource-hub.test.cjs#L42)
- `assert.equal` tại [L43](../../backend/tests/regression/dev2-m3-resource-hub.test.cjs#L43)

### M3 vote/download RPCs receive server actor and provider errors are safely mapped

- Mở [khai báo test L46](../../backend/tests/regression/dev2-m3-resource-hub.test.cjs#L46)
- `assert.deepEqual` tại [L50](../../backend/tests/regression/dev2-m3-resource-hub.test.cjs#L50), [L52](../../backend/tests/regression/dev2-m3-resource-hub.test.cjs#L52)
- `assert.equal` tại [L53](../../backend/tests/regression/dev2-m3-resource-hub.test.cjs#L53)
- `assert.rejects` tại [L59](../../backend/tests/regression/dev2-m3-resource-hub.test.cjs#L59)

## `backend/tests/regression/dev2-m4-study-group-communication.test.cjs`

### M4 validation rejects unsafe URLs, invalid dates/capacity, and forged SYSTEM message types

- Mở [khai báo test L23](../../backend/tests/regression/dev2-m4-study-group-communication.test.cjs#L23)
- `assert.throws` tại [L26](../../backend/tests/regression/dev2-m4-study-group-communication.test.cjs#L26), [L27](../../backend/tests/regression/dev2-m4-study-group-communication.test.cjs#L27), [L28](../../backend/tests/regression/dev2-m4-study-group-communication.test.cjs#L28), [L30](../../backend/tests/regression/dev2-m4-study-group-communication.test.cjs#L30)
- `assert.equal` tại [L31](../../backend/tests/regression/dev2-m4-study-group-communication.test.cjs#L31)

### M4 group commands and communication RPCs use authenticated actor arguments

- Mở [khai báo test L34](../../backend/tests/regression/dev2-m4-study-group-communication.test.cjs#L34)
- `assert.equal` tại [L39](../../backend/tests/regression/dev2-m4-study-group-communication.test.cjs#L39), [L40](../../backend/tests/regression/dev2-m4-study-group-communication.test.cjs#L40), [L41](../../backend/tests/regression/dev2-m4-study-group-communication.test.cjs#L41), [L42](../../backend/tests/regression/dev2-m4-study-group-communication.test.cjs#L42)
- `assert.deepEqual` tại [L46](../../backend/tests/regression/dev2-m4-study-group-communication.test.cjs#L46)
- `assert.throws` tại [L47](../../backend/tests/regression/dev2-m4-study-group-communication.test.cjs#L47)

### M4 notification provider does not claim delivery on persistence failure; unknown RPC errors are sanitized

- Mở [khai báo test L50](../../backend/tests/regression/dev2-m4-study-group-communication.test.cjs#L50)
- `assert.equal` tại [L54](../../backend/tests/regression/dev2-m4-study-group-communication.test.cjs#L54)
- `assert.rejects` tại [L58](../../backend/tests/regression/dev2-m4-study-group-communication.test.cjs#L58)

## `backend/tests/regression/m1-identity.test.cjs`

### exact, case-insensitive HUST allowlist and new password confirmation

- Mở [khai báo test L14](../../backend/tests/regression/m1-identity.test.cjs#L14)
- `assert.equal` tại [L16](../../backend/tests/regression/m1-identity.test.cjs#L16), [L18](../../backend/tests/regression/m1-identity.test.cjs#L18), [L20](../../backend/tests/regression/m1-identity.test.cjs#L20), [L23](../../backend/tests/regression/m1-identity.test.cjs#L23), [L24](../../backend/tests/regression/m1-identity.test.cjs#L24)

### M1 rejects oversized skills before visiting individual entries

- Mở [khai báo test L27](../../backend/tests/regression/m1-identity.test.cjs#L27)
- `assert.equal` tại [L31](../../backend/tests/regression/m1-identity.test.cjs#L31)
- `assert.deepEqual` tại [L32](../../backend/tests/regression/m1-identity.test.cjs#L32)

### identity endpoints fail closed without server key, and require auth for member profile

- Mở [khai báo test L35](../../backend/tests/regression/m1-identity.test.cjs#L35)
- `assert.fail` tại [L37](../../backend/tests/regression/m1-identity.test.cjs#L37)
- `assert.equal` tại [L47](../../backend/tests/regression/m1-identity.test.cjs#L47), [L53](../../backend/tests/regression/m1-identity.test.cjs#L53), [L55](../../backend/tests/regression/m1-identity.test.cjs#L55), [L56](../../backend/tests/regression/m1-identity.test.cjs#L56), [L57](../../backend/tests/regression/m1-identity.test.cjs#L57)
- `assert.match` tại [L48](../../backend/tests/regression/m1-identity.test.cjs#L48)

### OTP digest separates purpose/email; password hashes remain compatible

- Mở [khai báo test L63](../../backend/tests/regression/m1-identity.test.cjs#L63)
- `assert.match` tại [L67](../../backend/tests/regression/m1-identity.test.cjs#L67)
- `assert.notEqual` tại [L68](../../backend/tests/regression/m1-identity.test.cjs#L68), [L69](../../backend/tests/regression/m1-identity.test.cjs#L69)
- `assert.ok` tại [L72](../../backend/tests/regression/m1-identity.test.cjs#L72)
- `assert.equal` tại [L73](../../backend/tests/regression/m1-identity.test.cjs#L73), [L74](../../backend/tests/regression/m1-identity.test.cjs#L74)

### access JWT has no account claims; verifies binding and expiry

- Mở [khai báo test L77](../../backend/tests/regression/m1-identity.test.cjs#L77)
- `assert.equal` tại [L83](../../backend/tests/regression/m1-identity.test.cjs#L83), [L84](../../backend/tests/regression/m1-identity.test.cjs#L84), [L85](../../backend/tests/regression/m1-identity.test.cjs#L85)
- `assert.throws` tại [L89](../../backend/tests/regression/m1-identity.test.cjs#L89)

### anonymous author has no real fields, named has no handle or MSSV, owner flags are viewer-specific

- Mở [khai báo test L92](../../backend/tests/regression/m1-identity.test.cjs#L92)
- `assert.equal` tại [L98](../../backend/tests/regression/m1-identity.test.cjs#L98), [L99](../../backend/tests/regression/m1-identity.test.cjs#L99), [L100](../../backend/tests/regression/m1-identity.test.cjs#L100), [L101](../../backend/tests/regression/m1-identity.test.cjs#L101), [L103](../../backend/tests/regression/m1-identity.test.cjs#L103), [L104](../../backend/tests/regression/m1-identity.test.cjs#L104), [L105](../../backend/tests/regression/m1-identity.test.cjs#L105)

### nested replies are sanitized and accepting an anonymous question omits the notification actor

- Mở [khai báo test L108](../../backend/tests/regression/m1-identity.test.cjs#L108)
- `assert.equal` tại [L118](../../backend/tests/regression/m1-identity.test.cjs#L118), [L131](../../backend/tests/regression/m1-identity.test.cjs#L131), [L132](../../backend/tests/regression/m1-identity.test.cjs#L132), [L135](../../backend/tests/regression/m1-identity.test.cjs#L135), [L136](../../backend/tests/regression/m1-identity.test.cjs#L136), [L137](../../backend/tests/regression/m1-identity.test.cjs#L137), [L138](../../backend/tests/regression/m1-identity.test.cjs#L138), [L139](../../backend/tests/regression/m1-identity.test.cjs#L139), [L140](../../backend/tests/regression/m1-identity.test.cjs#L140), [L141](../../backend/tests/regression/m1-identity.test.cjs#L141), [L142](../../backend/tests/regression/m1-identity.test.cjs#L142), [L144](../../backend/tests/regression/m1-identity.test.cjs#L144), [L145](../../backend/tests/regression/m1-identity.test.cjs#L145), [L146](../../backend/tests/regression/m1-identity.test.cjs#L146), [L147](../../backend/tests/regression/m1-identity.test.cjs#L147), [L148](../../backend/tests/regression/m1-identity.test.cjs#L148)
- `assert.deepEqual` tại [L119](../../backend/tests/regression/m1-identity.test.cjs#L119)

### demo auth mode allows any valid email with fixed OTP 123456, persists VERIFIED_STUDENT, and isolates real/admin accounts

- Mở [khai báo test L288](../../backend/tests/regression/m1-identity.test.cjs#L288)
- `assert.fail` tại [L329](../../backend/tests/regression/m1-identity.test.cjs#L329), [L330](../../backend/tests/regression/m1-identity.test.cjs#L330)
- `assert.equal` tại [L339](../../backend/tests/regression/m1-identity.test.cjs#L339), [L352](../../backend/tests/regression/m1-identity.test.cjs#L352), [L355](../../backend/tests/regression/m1-identity.test.cjs#L355), [L362](../../backend/tests/regression/m1-identity.test.cjs#L362), [L369](../../backend/tests/regression/m1-identity.test.cjs#L369), [L371](../../backend/tests/regression/m1-identity.test.cjs#L371), [L372](../../backend/tests/regression/m1-identity.test.cjs#L372), [L380](../../backend/tests/regression/m1-identity.test.cjs#L380), [L392](../../backend/tests/regression/m1-identity.test.cjs#L392), [L399](../../backend/tests/regression/m1-identity.test.cjs#L399), [L407](../../backend/tests/regression/m1-identity.test.cjs#L407), [L408](../../backend/tests/regression/m1-identity.test.cjs#L408), [L420](../../backend/tests/regression/m1-identity.test.cjs#L420), [L427](../../backend/tests/regression/m1-identity.test.cjs#L427)
- `assert.deepEqual` tại [L340](../../backend/tests/regression/m1-identity.test.cjs#L340)
- `assert.ok` tại [L354](../../backend/tests/regression/m1-identity.test.cjs#L354), [L373](../../backend/tests/regression/m1-identity.test.cjs#L373)

### non-demo mode preserves HUST-only registration and reports demoMode=false

- Mở [khai báo test L433](../../backend/tests/regression/m1-identity.test.cjs#L433)
- `assert.fail` tại [L435](../../backend/tests/regression/m1-identity.test.cjs#L435)
- `assert.deepEqual` tại [L454](../../backend/tests/regression/m1-identity.test.cjs#L454)
- `assert.equal` tại [L466](../../backend/tests/regression/m1-identity.test.cjs#L466), [L467](../../backend/tests/regression/m1-identity.test.cjs#L467)

## `backend/tests/regression/m2-community.test.cjs`

### staff review queue calls grouped RPC without exposing anonymous identity or private profile fields

- Mở [khai báo test L10](../../backend/tests/regression/m2-community.test.cjs#L10)
- `assert.equal` tại [L15](../../backend/tests/regression/m2-community.test.cjs#L15), [L54](../../backend/tests/regression/m2-community.test.cjs#L54), [L55](../../backend/tests/regression/m2-community.test.cjs#L55), [L56](../../backend/tests/regression/m2-community.test.cjs#L56), [L57](../../backend/tests/regression/m2-community.test.cjs#L57), [L58](../../backend/tests/regression/m2-community.test.cjs#L58), [L60](../../backend/tests/regression/m2-community.test.cjs#L60), [L61](../../backend/tests/regression/m2-community.test.cjs#L61)
- `assert.doesNotMatch` tại [L59](../../backend/tests/regression/m2-community.test.cjs#L59)

### a failed shared notification does not replay, fail or masquerade as delivery of a committed accepted answer

- Mở [khai báo test L64](../../backend/tests/regression/m2-community.test.cjs#L64)
- `assert.equal` tại [L73](../../backend/tests/regression/m2-community.test.cjs#L73)
- `assert.deepEqual` tại [L79](../../backend/tests/regression/m2-community.test.cjs#L79), [L80](../../backend/tests/regression/m2-community.test.cjs#L80)

## `backend/tests/regression/m5-administration.test.cjs`

### M5 validation enforces reporting scope, durations, reasons, thresholds, audit range, and catalog inputs

- Mở [khai báo test L18](../../backend/tests/regression/m5-administration.test.cjs#L18)
- `assert.throws` tại [L24](../../backend/tests/regression/m5-administration.test.cjs#L24), [L26](../../backend/tests/regression/m5-administration.test.cjs#L26), [L29](../../backend/tests/regression/m5-administration.test.cjs#L29), [L30](../../backend/tests/regression/m5-administration.test.cjs#L30), [L31](../../backend/tests/regression/m5-administration.test.cjs#L31), [L32](../../backend/tests/regression/m5-administration.test.cjs#L32), [L33](../../backend/tests/regression/m5-administration.test.cjs#L33), [L37](../../backend/tests/regression/m5-administration.test.cjs#L37), [L38](../../backend/tests/regression/m5-administration.test.cjs#L38), [L42](../../backend/tests/regression/m5-administration.test.cjs#L42), [L43](../../backend/tests/regression/m5-administration.test.cjs#L43), [L44](../../backend/tests/regression/m5-administration.test.cjs#L44), [L49](../../backend/tests/regression/m5-administration.test.cjs#L49), [L52](../../backend/tests/regression/m5-administration.test.cjs#L52), [L57](../../backend/tests/regression/m5-administration.test.cjs#L57), [L58](../../backend/tests/regression/m5-administration.test.cjs#L58), [L59](../../backend/tests/regression/m5-administration.test.cjs#L59), [L60](../../backend/tests/regression/m5-administration.test.cjs#L60)
- `assert.equal` tại [L34](../../backend/tests/regression/m5-administration.test.cjs#L34), [L39](../../backend/tests/regression/m5-administration.test.cjs#L39), [L45](../../backend/tests/regression/m5-administration.test.cjs#L45), [L48](../../backend/tests/regression/m5-administration.test.cjs#L48), [L53](../../backend/tests/regression/m5-administration.test.cjs#L53)

### moderationRpc maps allowlisted domain errors including INVALID_POST_CONTEXT cleanly to HTTP 4xx

- Mở [khai báo test L64](../../backend/tests/regression/m5-administration.test.cjs#L64)
- `assert.rejects` tại [L76](../../backend/tests/regression/m5-administration.test.cjs#L76)

### M5-D09 retires Karma download/group privilege gates and unsafe legacy recalculation

- Mở [khai báo test L82](../../backend/tests/regression/m5-administration.test.cjs#L82)
- `assert.equal` tại [L85](../../backend/tests/regression/m5-administration.test.cjs#L85), [L86](../../backend/tests/regression/m5-administration.test.cjs#L86), [L87](../../backend/tests/regression/m5-administration.test.cjs#L87), [L88](../../backend/tests/regression/m5-administration.test.cjs#L88), [L90](../../backend/tests/regression/m5-administration.test.cjs#L90), [L91](../../backend/tests/regression/m5-administration.test.cjs#L91), [L95](../../backend/tests/regression/m5-administration.test.cjs#L95), [L96](../../backend/tests/regression/m5-administration.test.cjs#L96), [L97](../../backend/tests/regression/m5-administration.test.cjs#L97), [L103](../../backend/tests/regression/m5-administration.test.cjs#L103), [L104](../../backend/tests/regression/m5-administration.test.cjs#L104)
- `assert.rejects` tại [L98](../../backend/tests/regression/m5-administration.test.cjs#L98), [L99](../../backend/tests/regression/m5-administration.test.cjs#L99)

## `backend/tests/regression/mail-transport.test.cjs`

### Brevo SMTP port 2525 enforces STARTTLS in production and delivers OTP via sendMail

- Mở [khai báo test L63](../../backend/tests/regression/mail-transport.test.cjs#L63)
- `assert.deepEqual` tại [L82](../../backend/tests/regression/mail-transport.test.cjs#L82)
- `assert.equal` tại [L98](../../backend/tests/regression/mail-transport.test.cjs#L98), [L99](../../backend/tests/regression/mail-transport.test.cjs#L99), [L100](../../backend/tests/regression/mail-transport.test.cjs#L100), [L101](../../backend/tests/regression/mail-transport.test.cjs#L101)
- `assert.match` tại [L102](../../backend/tests/regression/mail-transport.test.cjs#L102)

### Brevo HTTPS API fallback posts expected JSON payload for display-name and bare MAIL_FROM

- Mở [khai báo test L105](../../backend/tests/regression/mail-transport.test.cjs#L105)
- `assert.equal` tại [L121](../../backend/tests/regression/mail-transport.test.cjs#L121), [L123](../../backend/tests/regression/mail-transport.test.cjs#L123), [L124](../../backend/tests/regression/mail-transport.test.cjs#L124), [L125](../../backend/tests/regression/mail-transport.test.cjs#L125), [L126](../../backend/tests/regression/mail-transport.test.cjs#L126), [L127](../../backend/tests/regression/mail-transport.test.cjs#L127), [L142](../../backend/tests/regression/mail-transport.test.cjs#L142)
- `assert.deepEqual` tại [L129](../../backend/tests/regression/mail-transport.test.cjs#L129), [L130](../../backend/tests/regression/mail-transport.test.cjs#L130), [L144](../../backend/tests/regression/mail-transport.test.cjs#L144), [L145](../../backend/tests/regression/mail-transport.test.cjs#L145)
- `assert.match` tại [L131](../../backend/tests/regression/mail-transport.test.cjs#L131), [L146](../../backend/tests/regression/mail-transport.test.cjs#L146)

### Brevo HTTPS API non-2xx fails without leaking secrets and malformed MAIL_FROM throws 503 MAIL_UNAVAILABLE

- Mở [khai báo test L149](../../backend/tests/regression/mail-transport.test.cjs#L149)
- `assert.rejects` tại [L161](../../backend/tests/regression/mail-transport.test.cjs#L161)
- `assert.equal` tại [L164](../../backend/tests/regression/mail-transport.test.cjs#L164)
- `assert.doesNotMatch` tại [L165](../../backend/tests/regression/mail-transport.test.cjs#L165)
- `assert.throws` tại [L176](../../backend/tests/regression/mail-transport.test.cjs#L176)

### Empty SMTP_HOST and empty BREVO_API_KEY throws 503 MAIL_UNAVAILABLE

- Mở [khai báo test L183](../../backend/tests/regression/mail-transport.test.cjs#L183)
- `assert.throws` tại [L190](../../backend/tests/regression/mail-transport.test.cjs#L190)

### SMTP_HOST takes precedence over BREVO_API_KEY when both are set

- Mở [khai báo test L196](../../backend/tests/regression/mail-transport.test.cjs#L196)
- `assert.equal` tại [L217](../../backend/tests/regression/mail-transport.test.cjs#L217), [L218](../../backend/tests/regression/mail-transport.test.cjs#L218)

## `backend/tests/regression/post-reactions.test.cjs`

### postReactionSchema accepts allowlisted emojis and rejects arbitrary input

- Mở [khai báo test L8](../../backend/tests/regression/post-reactions.test.cjs#L8)
- `assert.equal` tại [L12](../../backend/tests/regression/post-reactions.test.cjs#L12)
- `assert.throws` tại [L14](../../backend/tests/regression/post-reactions.test.cjs#L14), [L15](../../backend/tests/regression/post-reactions.test.cjs#L15), [L16](../../backend/tests/regression/post-reactions.test.cjs#L16)

### togglePostReaction inserts, switches, toggles off, and rejects non-published posts

- Mở [khai báo test L19](../../backend/tests/regression/post-reactions.test.cjs#L19)
- `assert.equal` tại [L78](../../backend/tests/regression/post-reactions.test.cjs#L78), [L83](../../backend/tests/regression/post-reactions.test.cjs#L83), [L88](../../backend/tests/regression/post-reactions.test.cjs#L88)
- `assert.deepEqual` tại [L79](../../backend/tests/regression/post-reactions.test.cjs#L79), [L84](../../backend/tests/regression/post-reactions.test.cjs#L84), [L89](../../backend/tests/regression/post-reactions.test.cjs#L89)
- `assert.rejects` tại [L93](../../backend/tests/regression/post-reactions.test.cjs#L93)

## `backend/tests/regression/product-scope.test.cjs`

### All retired HTTP operations return 410 without auth or database access

- Mở [khai báo test L17](../../backend/tests/regression/product-scope.test.cjs#L17)
- `assert.equal` tại [L30](../../backend/tests/regression/product-scope.test.cjs#L30), [L32](../../backend/tests/regression/product-scope.test.cjs#L32), [L33](../../backend/tests/regression/product-scope.test.cjs#L33), [L37](../../backend/tests/regression/product-scope.test.cjs#L37), [L39](../../backend/tests/regression/product-scope.test.cjs#L39)

### New retired reports/actions are rejected, academic report DTO stays compatible

- Mở [khai báo test L45](../../backend/tests/regression/product-scope.test.cjs#L45)
- `assert.throws` tại [L48](../../backend/tests/regression/product-scope.test.cjs#L48), [L49](../../backend/tests/regression/product-scope.test.cjs#L49), [L51](../../backend/tests/regression/product-scope.test.cjs#L51)
- `assert.equal` tại [L53](../../backend/tests/regression/product-scope.test.cjs#L53), [L55](../../backend/tests/regression/product-scope.test.cjs#L55)

### Legacy auto-moderation and removal never touch retired tables or points

- Mở [khai báo test L58](../../backend/tests/regression/product-scope.test.cjs#L58)
- `assert.equal` tại [L62](../../backend/tests/regression/product-scope.test.cjs#L62), [L66](../../backend/tests/regression/product-scope.test.cjs#L66)
- `assert.rejects` tại [L63](../../backend/tests/regression/product-scope.test.cjs#L63), [L64](../../backend/tests/regression/product-scope.test.cjs#L64)

### Archiving legacy reports runs atomically via dedicated RPC without touching listing/chat/ledger

- Mở [khai báo test L69](../../backend/tests/regression/product-scope.test.cjs#L69)
- `assert.equal` tại [L74](../../backend/tests/regression/product-scope.test.cjs#L74), [L75](../../backend/tests/regression/product-scope.test.cjs#L75), [L76](../../backend/tests/regression/product-scope.test.cjs#L76), [L85](../../backend/tests/regression/product-scope.test.cjs#L85), [L86](../../backend/tests/regression/product-scope.test.cjs#L86)

### Retired implementation is removed, schema/history and academic DM entry remain

- Mở [khai báo test L89](../../backend/tests/regression/product-scope.test.cjs#L89)
- `assert.equal` tại [L93](../../backend/tests/regression/product-scope.test.cjs#L93), [L96](../../backend/tests/regression/product-scope.test.cjs#L96)
- `assert.ok` tại [L94](../../backend/tests/regression/product-scope.test.cjs#L94)
- `assert.match` tại [L97](../../backend/tests/regression/product-scope.test.cjs#L97), [L98](../../backend/tests/regression/product-scope.test.cjs#L98)

## `backend/tests/regression/release-hardening.test.cjs`

### SELF_MODERATION_FORBIDDEN is mapped cleanly to HTTP 403 in both communityRpc and moderationRpc

- Mở [khai báo test L11](../../backend/tests/regression/release-hardening.test.cjs#L11)
- `assert.rejects` tại [L26](../../backend/tests/regression/release-hardening.test.cjs#L26), [L30](../../backend/tests/regression/release-hardening.test.cjs#L30)

### production env.config enforces HTTPS SUPABASE_URL, CORS_ORIGIN, service key, and independent secrets

- Mở [khai báo test L36](../../backend/tests/regression/release-hardening.test.cjs#L36)
- `assert.equal` tại [L55](../../backend/tests/regression/release-hardening.test.cjs#L55), [L56](../../backend/tests/regression/release-hardening.test.cjs#L56), [L57](../../backend/tests/regression/release-hardening.test.cjs#L57)
- `assert.throws` tại [L59](../../backend/tests/regression/release-hardening.test.cjs#L59), [L60](../../backend/tests/regression/release-hardening.test.cjs#L60), [L61](../../backend/tests/regression/release-hardening.test.cjs#L61), [L62](../../backend/tests/regression/release-hardening.test.cjs#L62), [L63](../../backend/tests/regression/release-hardening.test.cjs#L63), [L64](../../backend/tests/regression/release-hardening.test.cjs#L64), [L65](../../backend/tests/regression/release-hardening.test.cjs#L65), [L66](../../backend/tests/regression/release-hardening.test.cjs#L66)

### deployment config preserves relative /api/v1, hardens .vercelignore, and avoids placeholder rewrites or unused VITE_SUPABASE vars

- Mở [khai báo test L69](../../backend/tests/regression/release-hardening.test.cjs#L69)
- `assert.equal` tại [L71](../../backend/tests/regression/release-hardening.test.cjs#L71), [L72](../../backend/tests/regression/release-hardening.test.cjs#L72), [L73](../../backend/tests/regression/release-hardening.test.cjs#L73)
- `assert.ok` tại [L74](../../backend/tests/regression/release-hardening.test.cjs#L74), [L81](../../backend/tests/regression/release-hardening.test.cjs#L81)
- `assert.doesNotMatch` tại [L76](../../backend/tests/regression/release-hardening.test.cjs#L76), [L85](../../backend/tests/regression/release-hardening.test.cjs#L85), [L89](../../backend/tests/regression/release-hardening.test.cjs#L89), [L96](../../backend/tests/regression/release-hardening.test.cjs#L96)
- `assert.match` tại [L86](../../backend/tests/regression/release-hardening.test.cjs#L86), [L91](../../backend/tests/regression/release-hardening.test.cjs#L91), [L93](../../backend/tests/regression/release-hardening.test.cjs#L93), [L97](../../backend/tests/regression/release-hardening.test.cjs#L97)

### AUTH_DEMO_MODE defaults to false and rejects production or non-loopback configuration at startup

- Mở [khai báo test L100](../../backend/tests/regression/release-hardening.test.cjs#L100)
- `assert.equal` tại [L119](../../backend/tests/regression/release-hardening.test.cjs#L119), [L121](../../backend/tests/regression/release-hardening.test.cjs#L121)
- `assert.throws` tại [L123](../../backend/tests/regression/release-hardening.test.cjs#L123), [L128](../../backend/tests/regression/release-hardening.test.cjs#L128), [L129](../../backend/tests/regression/release-hardening.test.cjs#L129), [L130](../../backend/tests/regression/release-hardening.test.cjs#L130), [L131](../../backend/tests/regression/release-hardening.test.cjs#L131)

## `frontend/tests/campus-navigation.test.cjs`

### Every navigation destination is an existing route, with no placeholders

- Mở [khai báo test L24](../../frontend/tests/campus-navigation.test.cjs#L24)
- `assert.ok` tại [L27](../../frontend/tests/campus-navigation.test.cjs#L27), [L28](../../frontend/tests/campus-navigation.test.cjs#L28), [L29](../../frontend/tests/campus-navigation.test.cjs#L29), [L32](../../frontend/tests/campus-navigation.test.cjs#L32)
- `assert.equal` tại [L31](../../frontend/tests/campus-navigation.test.cjs#L31)

### Primary navigation defers saved posts and followed-course placeholders

- Mở [khai báo test L35](../../frontend/tests/campus-navigation.test.cjs#L35)
- `assert.deepEqual` tại [L36](../../frontend/tests/campus-navigation.test.cjs#L36)

### Academic modules and shared communication retain their real entry points

- Mở [khai báo test L39](../../frontend/tests/campus-navigation.test.cjs#L39)
- `assert.ok` tại [L42](../../frontend/tests/campus-navigation.test.cjs#L42), [L50](../../frontend/tests/campus-navigation.test.cjs#L50), [L51](../../frontend/tests/campus-navigation.test.cjs#L51)
- `assert.match` tại [L45](../../frontend/tests/campus-navigation.test.cjs#L45), [L46](../../frontend/tests/campus-navigation.test.cjs#L46), [L47](../../frontend/tests/campus-navigation.test.cjs#L47)
- `assert.equal` tại [L49](../../frontend/tests/campus-navigation.test.cjs#L49)

### All MainLayout consumers use the shared Campus shell and keep messaging

- Mở [khai báo test L54](../../frontend/tests/campus-navigation.test.cjs#L54)
- `assert.match` tại [L56](../../frontend/tests/campus-navigation.test.cjs#L56), [L57](../../frontend/tests/campus-navigation.test.cjs#L57)
- `assert.doesNotMatch` tại [L58](../../frontend/tests/campus-navigation.test.cjs#L58)

## `frontend/tests/demo-access.test.cjs`

### Demo accepts only the sample username/password and never changes real authentication

- Mở [khai báo test L40](../../frontend/tests/demo-access.test.cjs#L40)
- `assert.equal` tại [L43](../../frontend/tests/demo-access.test.cjs#L43), [L44](../../frontend/tests/demo-access.test.cjs#L44), [L45](../../frontend/tests/demo-access.test.cjs#L45), [L46](../../frontend/tests/demo-access.test.cjs#L46), [L47](../../frontend/tests/demo-access.test.cjs#L47), [L48](../../frontend/tests/demo-access.test.cjs#L48), [L49](../../frontend/tests/demo-access.test.cjs#L49), [L51](../../frontend/tests/demo-access.test.cjs#L51), [L52](../../frontend/tests/demo-access.test.cjs#L52)

### Demo reads only isolated fixtures; every write and unknown endpoint is rejected without fetch

- Mở [khai báo test L55](../../frontend/tests/demo-access.test.cjs#L55)
- `assert.match` tại [L59](../../frontend/tests/demo-access.test.cjs#L59)
- `assert.notEqual` tại [L61](../../frontend/tests/demo-access.test.cjs#L61)
- `assert.rejects` tại [L63](../../frontend/tests/demo-access.test.cjs#L63), [L65](../../frontend/tests/demo-access.test.cjs#L65), [L66](../../frontend/tests/demo-access.test.cjs#L66)
- `assert.equal` tại [L67](../../frontend/tests/demo-access.test.cjs#L67), [L68](../../frontend/tests/demo-access.test.cjs#L68)

### Real API path remains unchanged outside demo, including login and Authorization header

- Mở [khai báo test L71](../../frontend/tests/demo-access.test.cjs#L71)
- `assert.equal` tại [L75](../../frontend/tests/demo-access.test.cjs#L75), [L76](../../frontend/tests/demo-access.test.cjs#L76), [L77](../../frontend/tests/demo-access.test.cjs#L77), [L78](../../frontend/tests/demo-access.test.cjs#L78)
- `assert.deepEqual` tại [L79](../../frontend/tests/demo-access.test.cjs#L79)

### Production preview stays isolated: sample storage is not API authorization

- Mở [khai báo test L82](../../frontend/tests/demo-access.test.cjs#L82)
- `assert.equal` tại [L85](../../frontend/tests/demo-access.test.cjs#L85), [L86](../../frontend/tests/demo-access.test.cjs#L86), [L87](../../frontend/tests/demo-access.test.cjs#L87), [L91](../../frontend/tests/demo-access.test.cjs#L91), [L92](../../frontend/tests/demo-access.test.cjs#L92), [L94](../../frontend/tests/demo-access.test.cjs#L94), [L95](../../frontend/tests/demo-access.test.cjs#L95)
- `assert.ok` tại [L89](../../frontend/tests/demo-access.test.cjs#L89)
- `assert.rejects` tại [L90](../../frontend/tests/demo-access.test.cjs#L90)

## `frontend/tests/m1-session.test.cjs`

### expired concurrent reads share one refresh and preserve Dev 2 data/meta and fresh live profile

- Mở [khai báo test L32](../../frontend/tests/m1-session.test.cjs#L32)
- `assert.equal` tại [L37](../../frontend/tests/m1-session.test.cjs#L37), [L38](../../frontend/tests/m1-session.test.cjs#L38), [L39](../../frontend/tests/m1-session.test.cjs#L39), [L41](../../frontend/tests/m1-session.test.cjs#L41), [L42](../../frontend/tests/m1-session.test.cjs#L42), [L43](../../frontend/tests/m1-session.test.cjs#L43)

### near-expired access refreshes before writes, unexpected request 401 never replays a write

- Mở [khai báo test L46](../../frontend/tests/m1-session.test.cjs#L46)
- `assert.rejects` tại [L51](../../frontend/tests/m1-session.test.cjs#L51)
- `assert.equal` tại [L52](../../frontend/tests/m1-session.test.cjs#L52), [L55](../../frontend/tests/m1-session.test.cjs#L55)
- `assert.deepEqual` tại [L56](../../frontend/tests/m1-session.test.cjs#L56)

### invalid refresh clears the session, with no automatic retry loop

- Mở [khai báo test L59](../../frontend/tests/m1-session.test.cjs#L59)
- `assert.rejects` tại [L62](../../frontend/tests/m1-session.test.cjs#L62)
- `assert.equal` tại [L63](../../frontend/tests/m1-session.test.cjs#L63)
- `assert.deepEqual` tại [L64](../../frontend/tests/m1-session.test.cjs#L64)

### logout uses cookie and bearer; failure cannot appear as success

- Mở [khai báo test L67](../../frontend/tests/m1-session.test.cjs#L67)
- `assert.rejects` tại [L70](../../frontend/tests/m1-session.test.cjs#L70)
- `assert.ok` tại [L71](../../frontend/tests/m1-session.test.cjs#L71)
- `assert.equal` tại [L74](../../frontend/tests/m1-session.test.cjs#L74), [L75](../../frontend/tests/m1-session.test.cjs#L75)

### email-policy keeps HUST-only check strict while isValidEmail accepts general emails

- Mở [khai báo test L78](../../frontend/tests/m1-session.test.cjs#L78)
- `assert.equal` tại [L82](../../frontend/tests/m1-session.test.cjs#L82), [L83](../../frontend/tests/m1-session.test.cjs#L83), [L84](../../frontend/tests/m1-session.test.cjs#L84), [L85](../../frontend/tests/m1-session.test.cjs#L85), [L86](../../frontend/tests/m1-session.test.cjs#L86), [L87](../../frontend/tests/m1-session.test.cjs#L87)

## `frontend/tests/notifications-page.test.cjs`

### Tải, chuyển Tất cả/Chưa đọc và giữ liên kết

- Mở [khai báo test L112](../../frontend/tests/notifications-page.test.cjs#L112)
- `assert.match` tại [L114](../../frontend/tests/notifications-page.test.cjs#L114), [L117](../../frontend/tests/notifications-page.test.cjs#L117), [L123](../../frontend/tests/notifications-page.test.cjs#L123), [L127](../../frontend/tests/notifications-page.test.cjs#L127)
- `assert.equal` tại [L118](../../frontend/tests/notifications-page.test.cjs#L118), [L124](../../frontend/tests/notifications-page.test.cjs#L124)
- `assert.doesNotMatch` tại [L122](../../frontend/tests/notifications-page.test.cjs#L122)

### Đọc riêng chỉ gửi một ID, giảm bộ đếm sau thành công

- Mở [khai báo test L130](../../frontend/tests/notifications-page.test.cjs#L130)
- `assert.match` tại [L135](../../frontend/tests/notifications-page.test.cjs#L135), [L140](../../frontend/tests/notifications-page.test.cjs#L140), [L145](../../frontend/tests/notifications-page.test.cjs#L145)
- `assert.deepEqual` tại [L139](../../frontend/tests/notifications-page.test.cjs#L139)
- `assert.doesNotMatch` tại [L144](../../frontend/tests/notifications-page.test.cjs#L144)

### Chặn gửi lặp và xung đột đọc riêng/đọc tất cả khi đang chờ

- Mở [khai báo test L148](../../frontend/tests/notifications-page.test.cjs#L148)
- `assert.deepEqual` tại [L157](../../frontend/tests/notifications-page.test.cjs#L157)
- `assert.equal` tại [L158](../../frontend/tests/notifications-page.test.cjs#L158)

### Lỗi API không đổi trạng thái và có thể thử lại

- Mở [khai báo test L163](../../frontend/tests/notifications-page.test.cjs#L163)
- `assert.match` tại [L168](../../frontend/tests/notifications-page.test.cjs#L168), [L172](../../frontend/tests/notifications-page.test.cjs#L172)
- `assert.ok` tại [L169](../../frontend/tests/notifications-page.test.cjs#L169), [L173](../../frontend/tests/notifications-page.test.cjs#L173)

### updated=false không được coi là thành công

- Mở [khai báo test L176](../../frontend/tests/notifications-page.test.cjs#L176)
- `assert.match` tại [L180](../../frontend/tests/notifications-page.test.cjs#L180), [L181](../../frontend/tests/notifications-page.test.cjs#L181)

### Đọc tất cả được giữ nguyên, bộ lọc chưa đọc trở thành rỗng

- Mở [khai báo test L184](../../frontend/tests/notifications-page.test.cjs#L184)
- `assert.deepEqual` tại [L188](../../frontend/tests/notifications-page.test.cjs#L188)
- `assert.match` tại [L189](../../frontend/tests/notifications-page.test.cjs#L189), [L192](../../frontend/tests/notifications-page.test.cjs#L192)

### Lỗi đọc tất cả giữ nguyên các mục chưa đọc

- Mở [khai báo test L195](../../frontend/tests/notifications-page.test.cjs#L195)
- `assert.match` tại [L199](../../frontend/tests/notifications-page.test.cjs#L199)
- `assert.ok` tại [L200](../../frontend/tests/notifications-page.test.cjs#L200)

### Lỗi tải có thông báo và nút tải lại, không báo rỗng giả

- Mở [khai báo test L203](../../frontend/tests/notifications-page.test.cjs#L203)
- `assert.match` tại [L207](../../frontend/tests/notifications-page.test.cjs#L207), [L211](../../frontend/tests/notifications-page.test.cjs#L211)
- `assert.doesNotMatch` tại [L208](../../frontend/tests/notifications-page.test.cjs#L208)

### Danh sách rỗng hiển thị thông điệp đúng

- Mở [khai báo test L214](../../frontend/tests/notifications-page.test.cjs#L214)
- `assert.match` tại [L217](../../frontend/tests/notifications-page.test.cjs#L217)

### Inbox pages use server totals and never reuse first-page rows

- Mở [khai báo test L220](../../frontend/tests/notifications-page.test.cjs#L220)
- `assert.match` tại [L224](../../frontend/tests/notifications-page.test.cjs#L224), [L228](../../frontend/tests/notifications-page.test.cjs#L228)
- `assert.doesNotMatch` tại [L229](../../frontend/tests/notifications-page.test.cjs#L229)
- `assert.equal` tại [L230](../../frontend/tests/notifications-page.test.cjs#L230)

### Bấm liên kết vẫn đánh dấu đúng ID và xử lý lỗi

- Mở [khai báo test L233](../../frontend/tests/notifications-page.test.cjs#L233)
- `assert.equal` tại [L237](../../frontend/tests/notifications-page.test.cjs#L237)
- `assert.deepEqual` tại [L240](../../frontend/tests/notifications-page.test.cjs#L240)
- `assert.match` tại [L241](../../frontend/tests/notifications-page.test.cjs#L241)

### Service gửi PATCH theo ID và chỉ báo chuông sau thành công

- Mở [khai báo test L262](../../frontend/tests/notifications-page.test.cjs#L262)
- `assert.equal` tại [L267](../../frontend/tests/notifications-page.test.cjs#L267), [L268](../../frontend/tests/notifications-page.test.cjs#L268), [L269](../../frontend/tests/notifications-page.test.cjs#L269)
- `assert.deepEqual` tại [L270](../../frontend/tests/notifications-page.test.cjs#L270), [L273](../../frontend/tests/notifications-page.test.cjs#L273)

### Service đọc tất cả vẫn gửi đối tượng rỗng

- Mở [khai báo test L276](../../frontend/tests/notifications-page.test.cjs#L276)
- `assert.deepEqual` tại [L280](../../frontend/tests/notifications-page.test.cjs#L280)
- `assert.equal` tại [L281](../../frontend/tests/notifications-page.test.cjs#L281)

### Service không báo thành công cho chuông nếu API lỗi hoặc updated=false

- Mở [khai báo test L284](../../frontend/tests/notifications-page.test.cjs#L284)
- `assert.rejects` tại [L286](../../frontend/tests/notifications-page.test.cjs#L286)
- `assert.equal` tại [L287](../../frontend/tests/notifications-page.test.cjs#L287), [L290](../../frontend/tests/notifications-page.test.cjs#L290)

### Chuông tải lại sau sự kiện đọc, bỏ phản hồi cũ và gỡ listener

- Mở [khai báo test L293](../../frontend/tests/notifications-page.test.cjs#L293)
- `assert.equal` tại [L336](../../frontend/tests/notifications-page.test.cjs#L336), [L338](../../frontend/tests/notifications-page.test.cjs#L338), [L339](../../frontend/tests/notifications-page.test.cjs#L339)
