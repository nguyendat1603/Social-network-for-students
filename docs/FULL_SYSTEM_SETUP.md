# Full-system development and deployment handover

Dev 1 owns M1/M2/M5 and the shared identity, catalog, moderation and Karma contracts. Dev 2 owns M3/M4, messaging and notifications. The integration branch preserves both histories and uses the same React shell, Express REST API and Supabase service-role architecture. Marketplace/Housing remain retired at the application layer; historical rows are retained. This document is not manual acceptance or permission to access shared infrastructure.

## Isolated Windows verification

Use Node 22, PostgreSQL 18, Chrome, and `npm.cmd --prefix backend ci` / `npm.cmd --prefix frontend ci`. Run from the repository root. This lane uses synthetic accounts, the Express app, the existing **test-only** `psql` adapter and marked loopback databases. No backend `.env` is used; it does not test PostgREST or shared Supabase.

```powershell
$env:CAMPUS_FULL_SYSTEM_FIXTURE='1'
# Only on machines that block the native extension DLLs:
$env:M5_TEST_SKIP_NATIVE_EXTENSIONS='1'
node backend/tests/integration/m5-fixture.cjs db
node backend/tests/integration/m5-local.cjs seed
$env:M2_USE_M5_FIXTURE='1'
node backend/tests/integration/m2-local.cjs seed
$env:M1_USE_M5_FIXTURE='1'
$env:M1_ALLOW_ISOLATED_TEST='1'; $env:M2_ALLOW_ISOLATED_TEST='1'; $env:M5_ALLOW_ISOLATED_TEST='1'
node --test --test-concurrency=1 backend/tests/integration/full-system-postgres.test.cjs backend/tests/integration/m1-postgres.test.cjs backend/tests/integration/m2-postgres.test.cjs backend/tests/integration/m5-postgres.test.cjs
```

Use separate terminals for `node scripts/m1-mail-inbox.mjs` (SMTP 1025, inbox 8025), `node backend/tests/integration/m5-local.cjs` (with `CAMPUS_FULL_SYSTEM_FIXTURE=1`, API 4000), and the frontend:

```powershell
$env:VITE_API_BASE_URL='http://localhost:4000/api/v1'
npm.cmd --prefix frontend run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Use `localhost` for both API and browser to preserve same-site cookies. `/api/v1/health` must show `X-Campus-Fixture: full-system-loopback`. Run `node frontend/tests/campus-shell.browser.cjs http://localhost:5173 integration-local-e2e` or replace the mode with `m1-local-e2e`, `m1-local-inbox`, `m2-local-e2e`, `m5-local-e2e`. Set `CAMPUS_FULL_SYSTEM_FIXTURE=1` and `M1_USE_M5_FIXTURE=1` in the browser test terminal so the M1 fixture CLI uses the same DB. Local account names are in [M5 setup](M5_ADMINISTRATION_SETUP.md); never use them on shared. Stop services with Ctrl+C and shut down the isolated fixture with `node backend/tests/integration/m5-fixture.cjs stop` under the same fixture flag.

The fixture commands `db --fresh-check`, `db --upgrade-check`, and `db --partial-check` use separate disposable directories/ports. The upgrade lane simulates pre-M5 historical data and a missing `notifications.reference_url`; the partial lane applies the missing Dev 2 migration after Dev 1. Use `cleanup` with the same option **only** for those disposable fixtures. The optional native-extension omission affects the unversioned fixture setup (two extensions and two trigram indexes), not the migrations.

## M3/M4 test drive

- **M3:** In a course’s Tài liệu tab, a verified student shares a link, checks description/type/semester and previews it. A second student filters, opens the external link, votes, then reports via the shared moderation modal. The owner edits or removes published metadata under Tài liệu của tôi. A moderator can hide/restore; ordinary detail, download and vote do not expose hidden rows. An archived course still displays its history but does not accept new resources. Resource fingerprints are metadata, not byte checksums.
- **M4:** Create a group from Nhóm học, apply as a second user, approve as LEAD, then use tasks, group documents and chat. Transfer leadership or remove a member and confirm old workspace/document/group-chat links reject the former member. Verify direct messaging from another member context as well. External links already known to someone can still be accessed if the external host permits it; the app revokes only its own metadata/workspace access.

## Migration and deployment gates (not run on shared)

1. **Identify and authorize staging**. Inventory migration ledger, actual definitions, extensions, enums, FKs, RLS policies and grants, including inherited roles, views and RPCs. Enable and verify backups. Rehearse restore into a separate approved environment, including auth and historical modules; confirm counts and access. `pg_restore --list` alone is not a rehearsal.
2. **Preflight**. Use the existing [M1 preflight](../database/checks/m1_supabase_preflight.sql) and [full-system count-only checks](../database/checks/full_system_preflight.sql). Resolve normalized user/faculty/course/lecturer collisions with the owner, not by auto-merging or deleting records. Verify Dev 2 slot checks, capacity, application FKs, group chat type, expected record counts and any unrecorded/partially applied objects. The integration migration reconciles derived lead/chat access, not conflicting legacy associations. For pre-existing drift, stop and review definitions before authorizing writes.
3. **Exact order for a fresh installation:** baseline `database/schema/01_*.sql` through `08_*.sql`, then:
   1. `202612090900_dev1_m1_identity.sql`
   2. `202612101100_dev2_m3_m4_resources_collaboration.sql`
   3. `202612111000_dev1_m2_community.sql`
   4. `202612112300_dev1_m5_administration.sql`
   5. `202612120900_integration_full_system.sql`

   On upgrade never re-run baseline, reset, or seed. Match actual objects against recorded migrations and apply only missing versions. If M1/M2/M5 are already present, the missing Dev 2 version can run after M5, before integration (covered locally). Pause old writers across the cutover; the old compensating-write implementation is not compatible with the new membership/application invariants. `reference_url` is added only if missing. The final migration demotes duplicate LEAD flags based on `study_groups.leader_id`, creates missing chat links, and removes stale chat access mappings; it does not delete messages or notifications. Use a transactional forward fix or the approved restore plan on failure; do not reopen raw grants as a workaround.
4. **PostgREST and permissions**. Refresh schema cache; exercise each production RPC through the server SDK, not just `psql`. Verify anon/authenticated cannot read direct protected tables/columns or execute service-only RPCs; verify service role can, and confirm direct visibility of catalog through Express only. Keep all legacy rows and compare ledger/report/message/notification counts. Use synthetic accounts to smoke-test source-to-UI and verify denial, audit and race behavior. Avoid including real IDs, keys, personal data or tokens in evidence.
5. **Configure hosting**. Backend runtime: `NODE_ENV`, `HOST`, `PORT`, `CORS_ORIGIN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_ACCESS_SECRET`, `IDENTITY_OTP_PEPPER`, and when applicable `TRUSTED_PROXY_CIDRS`. SMTP: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`. Frontend: `VITE_API_BASE_URL` at build time; SPA fallback and HTTPS. Use HTTPS on same-site frontend/API hosts, exact credentialed CORS origin, trusted proxy configuration only behind sanitized ingress, and verify CSRF header and Origin validation, Secure/HttpOnly refresh rotation, replay/revocation and multi-tab. Never publish service keys or OTP/JWT secrets via `VITE_*`.
6. **SMTP and smoke**. Verify sender/domain/TLS, delivery and bounce handling, real allowed HUST inbox registration and recovery (including the previously unresolved manual OTP attempt), then run the five course tabs, disclosure boundaries, provider failure behavior, chat, notifications, moderation/audit and retirement smoke in the deployed configuration. Recheck advisories and performance with representative volumes. Confirm governance on staff self-moderation, historical retention, moderation staffing, and external-link policy. Local Chrome and SMTP evidence do not prove any of these deployment gates.
7. **Manual acceptance**. The owner must complete all 33 groups in [ACCEPTANCE_CHECKLIST](ACCEPTANCE_CHECKLIST.md), cross-module and release gates, record evidence and decide release separately. No production readiness claim is made here.
