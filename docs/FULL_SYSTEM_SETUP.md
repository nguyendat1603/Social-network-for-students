# Full-system development and deployment handover

> **Deployment entry point:** For the complete, executable deployment runbook assigned to Developer 2 (existing Supabase `mxh-hssv`, backend hosting, existing Vercel `campus-social-students`, SMTP/OTP, safe initial admin provisioning, and live verification), follow **[DEPLOYMENT_HANDOFF.md](DEPLOYMENT_HANDOFF.md)**.

Dev 1 owns M1/M2/M5 and the shared identity, catalog, moderation and Karma contracts. Dev 2 owns M3/M4, messaging and notifications. The integration branch preserves both histories and uses the same React shell, Express REST API and Supabase service-role architecture. Marketplace/Housing remain retired at the application layer; historical rows are retained read-only. This document is not manual acceptance or permission to access shared infrastructure.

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
node --test --test-concurrency=1 backend/tests/integration/release-hardening-postgres.test.cjs backend/tests/integration/full-system-postgres.test.cjs backend/tests/integration/m1-postgres.test.cjs backend/tests/integration/m2-postgres.test.cjs backend/tests/integration/m5-postgres.test.cjs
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
2. **Preflight**. Use the `psql`-only [M1 preflight](../database/checks/m1_supabase_preflight.sql) and the SQL-Editor/psql-compatible [full-system preflight](../database/checks/full_system_preflight.sql). Resolve normalized user/faculty/course/lecturer collisions, orphaned `PROJECT_GROUP` conversations, invalid `DIRECT` conversation mappings, overfilled slots, over-capacity groups, and cross-group applications explicitly before apply. Do not auto-merge or delete historical records.
3. **Exact order for a fresh installation:** baseline `database/schema/01_*.sql` through `08_*.sql`, then:
   1. `202612090900_dev1_m1_identity.sql`
   2. `202612101100_dev2_m3_m4_resources_collaboration.sql`
   3. `202612111000_dev1_m2_community.sql`
   4. `202612112300_dev1_m5_administration.sql`
   5. `202612120900_integration_full_system.sql` (explicit post-`58bafca` safety amendment enforces prerequisites and blocks orphaned `PROJECT_GROUP` / invalid `DIRECT` mappings before reconciliation; skip ONLY if already applied)
   6. `202612121200_release_hardening.sql` (additive release hardening: closes legacy per-column grants on all 7 identity tables + full 41-table/RPC privilege sweep, adds `conversations` CHECK constraints, locks retired SQL06 tables read-only for `service_role`, enforces staff self-moderation governance in `m2_moderate`, and clamps RPC pagination)
   7. `202612131900_add_post_reactions.sql` (additive post emoji reactions table `public.post_reactions` with RLS enabled and `service_role`-only grants; safe/idempotent to apply after #6)

   On upgrade never re-run baseline, reset, or seed. Apply only missing versions (see [DEPLOYMENT_HANDOFF.md](DEPLOYMENT_HANDOFF.md#25-exact-rollout-order-distinguishing-unapplied-vs-already-applied-environments) for partial and already-applied `58bafca` paths). Pause old writers across cutover. Use [post-migration verification](../database/checks/post_migration_verify.sql) immediately after rollout and [safe initial admin provisioning](../database/admin/promote_initial_admin.sql) only after live HUST OTP verification of the intended administrator account.
4. **PostgREST and permissions**. Refresh schema cache; exercise each production RPC through the server SDK, not just `psql`. Verify `PUBLIC`/`anon`/`authenticated` cannot read direct protected tables/columns (including all 7 identity tables) or execute service-only RPCs; verify `service_role` retains required access with append-only `m5_admin_audit_logs` and read-only retired SQL06 tables. Keep all legacy rows and compare pre/post aggregate counts.
5. **Configure hosting**. Backend runtime (Node 22 LTS): `NODE_ENV`, `HOST`, `PORT`, `CORS_ORIGIN`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_ACCESS_SECRET`, `IDENTITY_OTP_PEPPER`, and when applicable `TRUSTED_PROXY_CIDRS`. SMTP: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`. Frontend (Vercel `campus-social-students`): keep relative `/api/v1` and configure same-origin `/api/:path*` rewrite in `vercel.json` once the live backend HTTPS URL is known. Never publish service keys or OTP/JWT secrets via `VITE_*`. See [DEPLOYMENT_HANDOFF.md](DEPLOYMENT_HANDOFF.md) for complete steps.
6. **SMTP and smoke**. Verify sender/domain/TLS, real allowed HUST inbox registration and password recovery, all five course tabs, staff self-moderation restrictions (`403 SELF_MODERATION_FORBIDDEN` on self-dismiss/self-restore, `-20` Karma on audited removal), chat, notifications, sanctions/audit, and retirement smoke in the deployed configuration. Local Chrome and SMTP evidence do not prove live cloud gates.
7. **Manual acceptance**. The owner must complete all 33 groups in [ACCEPTANCE_CHECKLIST](ACCEPTANCE_CHECKLIST.md), cross-module and release gates, record evidence and decide release separately. No production readiness claim is made here.
