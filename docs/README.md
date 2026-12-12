# Tài liệu Campus Social

## Nguồn chính thức (đọc theo thứ tự)

1. [DEPLOYMENT_HANDOFF](DEPLOYMENT_HANDOFF.md) — Authoritative self-contained deployment runbook for Developer 2 (Supabase `mxh-hssv`, backend hosting, Vercel `campus-social-students`, SMTP/OTP, admin provisioning, live acceptance).
2. [FULL_SYSTEM_SETUP](FULL_SYSTEM_SETUP.md) — Isolated local verification and 6-migration order reference.
3. [PROJECT_SPEC](PROJECT_SPEC.md) — 5 module, 33 nhóm; Marketplace/Housing ngoài sản phẩm.
4. [TEAM_ASSIGNMENT](TEAM_ASSIGNMENT.md) — Dev 1 M1/M2/M5; Dev 2 M3/M4; file owners and final deployment split.
5. [SHARED_CONTRACTS](SHARED_CONTRACTS.md) — interface hiện tại/đích, authorization, staff self-moderation governance, URL-first, notifications/Karma.
6. [IMPLEMENTATION_STATUS](IMPLEMENTATION_STATUS.md) — code đã có, hardening & verification evidence.
7. [ACCEPTANCE_CHECKLIST](ACCEPTANCE_CHECKLIST.md) — automated/manual/integration release gates.
8. [MARKETPLACE_RETIREMENT](MARKETPLACE_RETIREMENT.md) — gỡ ứng dụng, giữ schema/data/history.
9. [AGENTS](../AGENTS.md) — quy tắc cho AI coding agents.

## Tham khảo còn hữu ích

[navigation](navigation.md), [sample-data](sample-data.md), [Vercel frontend](vercel-deployment.md), [prototype UX v2](../design-reference/campus-social-nav-v2/README.md).

## Lịch sử — không được ghi đè scope/contract mới

- [MVP tám module](mvp-specification.md), [feature audit cũ](feature-audit.md).
- [architecture](architecture.md), [API snapshot](api-specification.md), [ERD/SQL snapshot](database-erd.md), [deployment guide](deployment-guide.md): giữ để tra cứu, có chênh lệch được ghi tại status mới.
- [School style](design.md), [Figma prompt cũ](figma-design-prompt.md): không là yêu cầu redesign. **Giữ Campus Social UX v2**.

Historical documents không chứng minh cloud DB/realtime/mail/storage hoạt động. Không chạy SQL/seed chỉ vì guide cũ hướng dẫn.
