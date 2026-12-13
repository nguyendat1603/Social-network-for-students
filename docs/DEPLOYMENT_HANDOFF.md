# Campus Social — Complete Deployment Handoff (Developer 2 Execution Guide)

> **Purpose:** This is the single authoritative, self-contained deployment runbook for **Developer 2 (Dat)** and Developer 2's coding agent. Every prerequisite, SQL script, environment variable, proxy rule, smoke check, and reporting template is tracked in this repository. No files under `locals/`, private chats, or additional instructions from Developer 1 are required to execute deployment.
>
> **Status boundary:** All 5 application modules and 33 feature groups are implemented, security-hardened, and locally verified against isolated PostgreSQL 18 and Chrome. **Live Supabase rollout, SMTP delivery to HUST inboxes, HTTPS hosting, and manual acceptance have NOT been performed yet** and remain Developer 2's execution gates.

---

## 1. Starting Point & Final Responsibility Assignment

### Repository, Branch, and Synchronization

- **Repository URL:** `https://github.com/nguyendat1603/Social-network-for-students`
- **Authoritative integration branch:** `integration/full-system`
- **Previous pre-hardening candidate:** `58bafcaeb8f8b7e6325e091ade221ac1ed387b9a` (superseded by the current tip of `origin/integration/full-system` containing final SQL/security hardening, staff self-moderation governance, deployment configuration, and this handoff).

Synchronize to the latest published integration revision before starting:

```bash
git fetch origin
git checkout -B integration/full-system origin/integration/full-system
git rev-parse HEAD
git status --short --branch
```

Verify that `docs/DEPLOYMENT_HANDOFF.md`, `database/migrations/202612121200_release_hardening.sql`, `database/checks/post_migration_verify.sql`, and `database/admin/promote_initial_admin.sql` are present in the checked-out commit. Record the exact `git rev-parse HEAD` SHA for `docs/DEPLOYMENT_RESULT.md`.

### Current Architecture (Preserve As-Is)

```text
Browser (HTTPS)
   │
   ▼  Same-origin HTTPS (preferred via Vercel /api/:path* rewrite)
Frontend: React 18 / Vite 6 / TypeScript (Vercel project: campus-social-students)
   │  Relative API base: /api/v1
   ▼
Backend: Express 4 / TypeScript on Node.js 22 LTS (Developer 2 chosen host)
   │  Auth: HS256 access JWT (10m) + HttpOnly SameSite=Lax Secure refresh cookie (30d rotation)
   │  Mail: Nodemailer SMTP (TLS 587 STARTTLS or 465 implicit TLS) for HUST OTP
   │  DB SDK: @supabase/supabase-js (server-only SUPABASE_SERVICE_ROLE_KEY)
   ▼
Database: Existing Supabase PostgreSQL project `mxh-hssv`
   │  All 41 public tables locked down (RLS enabled + zero table/column/RPC grants for PUBLIC/anon/authenticated)
   │  Transactional PostgreSQL RPCs enforce live sessions, privacy, concurrency, audit immutability, and Karma
```

- **No module redevelopment is required.** All 5 modules (M1 Identity, M2 Academic Community, M3 Resource Hub, M4 Study Groups & Communication, M5 Administration & Moderation) and all 33 feature groups are complete at the source level.
- **Marketplace & Housing remain retired** (`410 FEATURE_RETIRED` on `/api/v1/marketplace*`, tombstone frontend pages, historical SQL06 tables retained read-only).
- **Read-only frontend demo** (`gakusei` / `4444`) remains isolated in browser fixtures and never calls the backend or grants real sessions.
- Do **not** introduce Redis, Socket.IO, Supabase Auth, Prisma runtime queries, Docker platforms, or another Supabase project.

### Final Responsibility Split

| Developer | Final Responsibilities |
| --- | --- |
| **Developer 1 (Minh)** — Complete | Application source code, security hardening and defect resolution, automated tests, deployment-related source configuration, Git publication, and technical documentation. Developer 1 does **not** manage cloud accounts, infrastructure credentials, or deployment. |
| **Developer 2 (Dat)** — Active Owner | All external accounts and infrastructure; existing Supabase project `mxh-hssv` administration; database backup, restore rehearsal, and migration rollout; backend hosting selection and provisioning; existing Vercel project `campus-social-students` deployment; SMTP provider and credentials; environment variables; live website verification; and publishing `docs/DEPLOYMENT_RESULT.md`. |

Historical module ownership (Dev 1: M1/M2/M5; Dev 2: M3/M4 & shared communication) is preserved in [TEAM_ASSIGNMENT.md](TEAM_ASSIGNMENT.md).

---

## 2. Existing Supabase Database Rollout (`mxh-hssv`)

> **Hard rule:** Reuse the existing shared Supabase project **`mxh-hssv`**. Do **not** create another permanent Supabase project. Never rerun baseline `database/schema/01..08`, never reset the database, and never run demo/sample user seeds against `mxh-hssv`.

### 2.1 Access & Secure Connection Requirements

- Required permissions: Supabase administrative access to `mxh-hssv` (Dashboard, Database connection details, Backups, API Settings / Service Role key).
- Use PostgreSQL over TLS (`sslmode=require`). Prefer the Supabase **Session Pooler (port `5432`)** on IPv4 networks, or Direct Connection on IPv6-capable networks.
- Supply credentials strictly through ephemeral environment variables (`PGHOST`, `PGPORT`, `PGUSER`, `PGDATABASE`, `PGSSLMODE=require`, `PGPASSWORD`) or `~/.pgpass`. **Never** commit connection strings, passwords, or keys to Git, screenshots, or reports.

### 2.2 Mandatory Backup and Restore Rehearsal (Before Any Write)

1. Capture a full logical backup of `mxh-hssv` before pausing writers or running any DDL:
   ```bash
   pg_dump --format=custom --no-owner --no-privileges --file=mxh-hssv-pre-rollout.dump
   ```
   Also trigger/verify a Supabase dashboard backup snapshot if available on the project plan.
2. **Rehearse restoration** into a separate disposable local or isolated PostgreSQL instance (NEVER restore over `mxh-hssv`):
   ```bash
   createdb mxh_hssv_restore_rehearsal
   pg_restore --no-owner --no-privileges --dbname=mxh_hssv_restore_rehearsal mxh-hssv-pre-rollout.dump
   ```
   Verify that all baseline tables (`users`, `academic_profiles`, `posts`, `comments`, `documents`, `study_groups`, `messages`, `notifications`, `content_reports`, `moderation_actions`, `karma_ledger`, `marketplace_items`, `housing_listings`) restore cleanly and aggregate row counts match the live `mxh-hssv` counts.
   - `pg_restore --list` alone is **not** a valid restore rehearsal.
3. Keep the verified `.dump` artifact outside the repository in a secure local backup location until post-rollout acceptance completes.

### 2.3 Inventory & Read-Only Preflight (psql vs Supabase SQL Editor)

Clearly distinguish tool requirements before running checks:

| Script | Compatible Tools | Purpose |
| --- | --- | --- |
| `database/checks/m1_supabase_preflight.sql` | **`psql` ONLY** (uses `\gset` / `\if` meta-commands; will NOT run in Supabase SQL Editor) | Inspects `supabase_migrations.schema_migrations`, extensions, role inheritance, identity schema/constraints/triggers, and identity table/column grants. |
| `database/checks/full_system_preflight.sql` | **Both `psql` and Supabase SQL Editor** (pure read-only SQL, `statement_timeout = '15s'`) | Full inventory of extensions, roles/inheritance, migration markers, missing/renamed constraints, ALL blocking data collisions & conversation inconsistencies, reconciliation impact preview, effective table/column/RPC grants & RLS, and baseline row counts. |
| `database/checks/post_migration_verify.sql` | **Both `psql` and Supabase SQL Editor** (pure read-only SQL, `statement_timeout = '15s'`) | Post-rollout gate verifying all 41 tables, constraints, zero `PUBLIC`/`anon`/`authenticated` grants, `service_role` grants, append-only audit log, read-only retired tables, zero orphaned/invalid conversations, and post-migration row counts. |

Run both preflight checks against `mxh-hssv`:

```bash
psql -X -v ON_ERROR_STOP=1 -f database/checks/m1_supabase_preflight.sql
psql -X -v ON_ERROR_STOP=1 -f database/checks/full_system_preflight.sql
```

If using the Supabase SQL Editor instead of `psql`, run `database/checks/full_system_preflight.sql` AND run this separate read-only inventory query for the Supabase migration ledger:

```sql
SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version;
```

Save the aggregate row counts from Section 7 of `full_system_preflight.sql` (zero PII/IDs) to compare after rollout.

### 2.4 Inspecting and Safely Resolving Known Preflight Blockers

Every conflict count in Section 4 of `full_system_preflight.sql` **MUST equal `0`** before applying migrations. If any count is non-zero, **STOP** and reconcile explicitly with zero silent deletion of historical records:

1. **Missing extensions (`pgcrypto`, `pg_trgm`):** Verify `extensions` schema and enable missing extensions before M1 if needed.
2. **Missing or renamed baseline constraints** (e.g., `uq_group_applicant`, `uq_karma_ledger_event`, `uq_content_reports_reporter_target`, `uq_course_review_per_semester`, `uq_course_lecturer_aggregate`, `uq_user_target_vote`): Stop and inspect actual `pg_constraint` definitions on `mxh-hssv` before proceeding; do not blindly drop or recreate constraints without confirming uniqueness.
3. **Normalized email / faculty code / course code / lecturer email / active document fingerprint collisions:** Inspect conflicting rows privately (do not print PII in reports) and resolve duplicates explicitly (e.g., deduplicate catalog codes or mark superseded duplicate documents `DELETED`) — never auto-merge accounts or silently delete users.
4. **Orphaned `PROJECT_GROUP` conversations (`orphaned_project_group_conversations > 0`):**
   - `202612120900_integration_full_system.sql` will **refuse to run** if any `PROJECT_GROUP` conversation has `study_group_id IS NULL` or references a missing group, preventing silent deletion of historical `conversation_participants`.
   - Resolution: Inspect the orphaned conversation and its participants/messages. Either link it to its intended `study_groups` row (creating an archived/closed `is_recruiting = false` historical group record if the group row was previously lost, and ensuring its participants are in `group_members`) OR reclassify a mis-typed conversation (`COURSE_CHANNEL` or valid `DIRECT`) only after verifying actual message history. Never delete historical messages or participants.
5. **Invalid `DIRECT` conversation mappings** (`invalid_direct_null_pair_key`, `invalid_direct_malformed_or_self_pair_key`, `invalid_direct_participant_mismatch`, `duplicate_direct_participant_pairs`, `invalid_direct_key_on_non_direct`):
   - Both `202612120900` and `202612121200` enforce canonical `direct_pair_key = least(u1,u2)::text || ':' || greatest(u1,u2)::text` matching the exact 2 `conversation_participants` rows.
   - Resolution: Backfill `direct_pair_key` from the sorted 2 participant UUIDs for valid 2-user legacy DMs; resolve duplicate pairs or broken participant counts explicitly before running migrations while preserving every historical `messages` row.
6. **Overfilled recruitment slots / over-capacity groups including lead / cross-group applications:**
   - Reconcile `recruitment_slots.quantity_needed`, `study_groups.max_members` (must be `>= current_members_including_lead`, max `15`), or `group_applications.slot_id` before running Dev 2 (`202612101100`) and Integration (`202612120900`).
7. **Unexpected inherited role grants on `anon` / `authenticated`:**
   - Check Section 1 (`inherited_roles`) and Section 6 of `full_system_preflight.sql`. `202612121200_release_hardening.sql` revokes all table & per-column privileges from `PUBLIC`, `anon`, and `authenticated` and **fails closed** if any custom inherited role still exposes access on any of the 41 tables. If a custom role inherited by `anon`/`authenticated` holds table/column grants, revoke those grants from the custom role before running `202612121200`.

### 2.5 Exact Rollout Order (Distinguishing Unapplied vs Already-Applied Environments)

**Pause all existing backend/application writers** before applying migrations. Old application writers are incompatible with the new membership, application, and session invariants.

Compare your inventory from Section 2.3 against the exact 6-migration sequence below and apply **ONLY the missing versions in exact order**:

| Order | Migration File | Prerequisites | Notes |
| --- | --- | --- | --- |
| 1 | `database/migrations/202612090900_dev1_m1_identity.sql` | Baseline `01..08` | Unchanged finalized M1 migration. Backfills missing `academic_profiles`, adds `identity_sessions`/`identity_spent_refresh`/`identity_rate_limits` & `m1_*` RPCs. |
| 2 | `database/migrations/202612101100_dev2_m3_m4_resources_collaboration.sql` | Baseline `01..08` + #1 | Unchanged finalized Dev 2 migration. Adds `uq_document_course_sha256_active`, `chk_recruitment_slots_filled_le_needed`, and pagination indexes. |
| 3 | `database/migrations/202612111000_dev1_m2_community.sql` | Baseline `01..08` + #1 | Unchanged finalized M2 migration. Adds `course_follows`, `m2_answer_notice_claims`, `posts.owner_removed_at`, `m2_*` RPCs, and reconciles vote/comment/review aggregates. |
| 4 | `database/migrations/202612112300_dev1_m5_administration.sql` | Baseline `01..08` + #1 + #3 | Unchanged finalized M5 migration. Adds sanction columns, catalog archive columns, immutable `m5_admin_audit_logs` (backfilled from `moderation_actions`), and `m5_*` RPCs. |
| 5 | `database/migrations/202612120900_integration_full_system.sql` | #1 + #2 + #3 + #4 + baseline `uq_group_applicant` | Contains an explicit safety amendment (post-`58bafca`) enforcing prerequisites and blocking orphaned `PROJECT_GROUP` / invalid `DIRECT` rows before reconciliation. Adds `notifications.reference_url` (`IF NOT EXISTS`), `actor_is_public`, `retired_at`, `superseded_at`, and `campus_*` RPCs. **Skip ONLY if `campus_workspace` / `campus_current_application` are already present.** |
| 6 | `database/migrations/202612121200_release_hardening.sql` | #1 + #2 + #3 + #4 + #5 | Additive hardening migration. Safe after either amended #5 OR pre-amendment `58bafca` #5. Closes legacy per-column grants on all 7 identity tables + full 41-table/RPC privilege sweep, adds `conversations` CHECK constraints, enforces staff self-moderation governance in `m2_moderate`, locks retired Marketplace/Housing tables read-only for `service_role`, and clamps RPC pagination. |
| 7 | `database/migrations/202612131900_add_post_reactions.sql` | #6 | Additive migration creating `public.post_reactions` (emoji reactions for posts) with RLS enabled, `PUBLIC`/`anon`/`authenticated` revoked, and `service_role` access only. Safe/idempotent; feed falls back gracefully if not yet applied. |

> **Special cases:**
> - **Unapplied `mxh-hssv` (expected based on 11/12/2026 read-only preflight showing 0 of these 6 applied):** Apply **1 → 2 → 3 → 4 → 5 → 6** in exact order.
> - **Environment with M1/M2/M5 already applied, missing Dev 2:** Apply **#2** (`202612101100`), then **#5** (`202612120900`), then **#6** (`202612121200`).
> - **Environment where pre-amendment `58bafca` #5 was already applied:** Do **NOT** rerun #5; apply **ONLY #6** (`202612121200_release_hardening.sql`).
> - **NEVER rerun baseline `database/schema/01..08`** on `mxh-hssv`.

Run each missing migration individually via `psql` with `ON_ERROR_STOP=1`:

```bash
psql -X -v ON_ERROR_STOP=1 -f database/migrations/202612090900_dev1_m1_identity.sql
psql -X -v ON_ERROR_STOP=1 -f database/migrations/202612101100_dev2_m3_m4_resources_collaboration.sql
psql -X -v ON_ERROR_STOP=1 -f database/migrations/202612111000_dev1_m2_community.sql
psql -X -v ON_ERROR_STOP=1 -f database/migrations/202612112300_dev1_m5_administration.sql
psql -X -v ON_ERROR_STOP=1 -f database/migrations/202612120900_integration_full_system.sql
psql -X -v ON_ERROR_STOP=1 -f database/migrations/202612121200_release_hardening.sql
psql -X -v ON_ERROR_STOP=1 -f database/migrations/202612131900_add_post_reactions.sql
```

If `supabase_migrations.schema_migrations` exists in `mxh-hssv`, record each newly applied version explicitly after it commits so the ledger stays synchronized with actual schema objects:

```sql
INSERT INTO supabase_migrations.schema_migrations (version, name)
VALUES
  ('202612090900', 'dev1_m1_identity'),
  ('202612101100', 'dev2_m3_m4_resources_collaboration'),
  ('202612111000', 'dev1_m2_community'),
  ('202612112300', 'dev1_m5_administration'),
  ('202612120900', 'integration_full_system'),
  ('202612121200', 'release_hardening')
ON CONFLICT (version) DO NOTHING;
```

### 2.6 Rollback Procedure

- Each migration runs inside a single transaction (`BEGIN; ... COMMIT;`). If any guard or DDL statement fails, PostgreSQL rolls back that migration atomically with zero partial schema mutations.
- If a failure occurs after one or more migrations committed, keep application writers paused and either:
  1. Apply a reviewed transactional forward fix, or
  2. Restore `mxh-hssv` from the rehearsed pre-rollout backup (`mxh-hssv-pre-rollout.dump`).
- **Never** reopen raw `anon`/`authenticated` table, column, or RPC grants as a temporary workaround.

### 2.7 Post-Migration Verification & Live PostgREST Positive/Negative Checks

1. Run the read-only post-migration verification script:
   ```bash
   psql -X -v ON_ERROR_STOP=1 -f database/checks/post_migration_verify.sql
   ```
   Confirm **every** `failure_count` row equals **`0`** (`missing_required_objects`, `missing_required_constraints`, `missing_rls_or_public_anon_auth_table_or_column_grants`, `exposed_rpc_execute_or_missing_service_execute`, `service_role_missing_required_access`, `audit_log_immutability_grant_violation`, `orphaned_project_group_conversations`, `invalid_direct_conversations`, `retired_tables_writable_by_service_role`, `overfilled_slots_or_over_capacity_groups`).
2. Compare the Section 2 aggregate row counts against your preflight Section 7 baseline:
   - `users`, `posts`, `comments`, `course_reviews`, `documents`, `study_groups`, `messages`, `notifications`, `content_reports`, `moderation_actions`, `karma_ledger`, `marketplace_items`, and `housing_listings` counts must be preserved (never silently reduced).
   - `academic_profiles` count must equal `users` count; `m5_admin_audit_logs` count must be `>= moderation_actions` count.
3. Confirm PostgREST schema cache reload (`NOTIFY pgrst, 'reload schema';` already runs at the end of #3, #4, #5, and #6; re-run `NOTIFY pgrst, 'reload schema';` if PostgREST reports stale schema).
4. **Live PostgREST Negative Checks (Fail-Closed Proof):**
   Using the project's public `anon` / publishable key (never record the key in docs), verify direct PostgREST REST and RPC calls are **denied** (`401` or `403` / PostgreSQL `42501 permission denied`):
   ```bash
   # Replace <PROJECT_REF> and set ANON_KEY in your shell session only (never commit)
   for tbl in users academic_profiles student_verifications user_skills \
              identity_sessions identity_spent_refresh identity_rate_limits \
              documents messages notifications m5_admin_audit_logs courses housing_listings; do
     curl -s -o /dev/null -w "$tbl -> HTTP %{http_code}\n" \
       -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY" \
       "https://<PROJECT_REF>.supabase.co/rest/v1/${tbl}?select=*&limit=1"
   done

   for rpc in m1_credentials m1_live_session m5_trace_anonymous_author campus_workspace; do
     curl -s -o /dev/null -w "rpc/$rpc -> HTTP %{http_code}\n" \
       -X POST -H "apikey: $ANON_KEY" -H "Authorization: Bearer $ANON_KEY" \
       -H "Content-Type: application/json" -d '{}' \
       "https://<PROJECT_REF>.supabase.co/rest/v1/rpc/${rpc}"
   done
   ```
   Every check above MUST return HTTP `401` or `403` (never `200`). If you also have a Supabase Auth `authenticated` test JWT, repeat the same checks and confirm HTTP `401`/`403` (`42501`).
5. **Live PostgREST Positive Check (Server-Only Service Role):**
   Once the Express backend is deployed (Section 3), verify `GET https://<BACKEND_HOST>/api/v1/identity/catalog` returns HTTP `200` and live auth/RPC calls succeed end-to-end through the Express API.

---

## 3. Backend Hosting Provisioning

### Runtime & Commands

- **Runtime:** Node.js **22 LTS** (`engines.node: "22.x"` in root, `backend/package.json`, and `frontend/package.json`).
- **Build & Start Commands (from repository root):**
  - Install: `npm --prefix backend ci`
  - Build: `npm run build:backend` (compiles TypeScript into `backend/dist`)
  - Start: `npm --prefix backend start` (runs `node dist/server.js`)
- In `NODE_ENV=production`, `backend/src/config/env.config.ts` binds `HOST=0.0.0.0` automatically on `PORT` and fails fast at startup if required production security variables are missing or invalid.

### Provider Requirements & Suggestions

- Requirements: persistent Node.js 22 web service over HTTPS, configurable environment variables, outbound HTTPS to Supabase (`443`), and **outbound SMTP connectivity on port `587` (STARTTLS) or `465` (implicit TLS)**.
- **Suggested starting point (not mandatory):** **Koyeb** free/low-cost web service with Gmail SMTP. Alternatives include Render, Railway, Fly.io, or a small VPS.
- **Developer 2 MUST verify before committing to a host:**
  1. Current free/low-cost tier availability and spending limits (do not enable unapproved paid upgrades).
  2. Whether outbound TCP ports `587` and `465` are allowed (some free PaaS tiers block SMTP ports — test OTP delivery early!).
  3. Cold-start / auto-sleep timeout behavior (ensure login/OTP requests don't time out during wake-up).

### Required Backend Environment Variables

Reference `backend/.env.example`. Configure the following names in your backend host's secret manager (NEVER commit values):

| Variable | Production Requirement |
| --- | --- |
| `NODE_ENV` | `production` |
| `HOST` | `0.0.0.0` (default in production) |
| `PORT` | Provided by hosting platform (e.g., `8000`, `4000`, or `10000`) |
| `CORS_ORIGIN` | Exact HTTPS frontend origin with **no trailing slash**, e.g. `https://campus-social-students.vercel.app` |
| `TRUSTED_PROXY_CIDRS` | Leave **blank** unless your reverse proxy ingress CIDRs are statically known AND the proxy sanitizes `X-Forwarded-For` (never blindly trust spoofable headers). |
| `SUPABASE_URL` | Exact HTTPS URL of `mxh-hssv` (`https://<project-ref>.supabase.co`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase service-role key for `mxh-hssv` |
| `JWT_ACCESS_SECRET` | 64 hex chars (32 random bytes), independent from `IDENTITY_OTP_PEPPER` |
| `IDENTITY_OTP_PEPPER` | 64 hex chars (32 random bytes), independent from `JWT_ACCESS_SECRET` |
| `SMTP_HOST` | SMTP server hostname (e.g., `smtp.gmail.com`) |
| `SMTP_PORT` | `587` (STARTTLS) or `465` (implicit TLS) |
| `SMTP_SECURE` | `false` for port `587` (STARTTLS enforced automatically in prod), `true` for port `465` |
| `SMTP_USER` | SMTP account username |
| `SMTP_PASS` | SMTP password / App Password |
| `MAIL_FROM` | Verified sender address, e.g. `Campus Social <your-sender@example.com>` |

Generate the two independent 64-hex secrets locally:

```bash
node -e "console.log('JWT_ACCESS_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('IDENTITY_OTP_PEPPER=' + require('crypto').randomBytes(32).toString('hex'))"
```

### Health & Database Connectivity Verification

After the backend starts, verify directly against the backend HTTPS URL (record this URL for Section 4 and `docs/DEPLOYMENT_RESULT.md`):

```bash
# 1. Process liveness (HTTP 200)
curl -i "https://<ACTUAL_BACKEND_HOST>/api/v1/health"

# 2. Live Supabase service-role connectivity (HTTP 200 with faculties & courses)
curl -i "https://<ACTUAL_BACKEND_HOST>/api/v1/identity/catalog"

# 3. Retired Marketplace API gate (HTTP 410 FEATURE_RETIRED)
curl -i "https://<ACTUAL_BACKEND_HOST>/api/v1/marketplace/items"
```

---

## 4. Frontend Hosting (Existing Vercel Project `campus-social-students`)

### Project & Branch Setup

- Reuse the existing Vercel project **`campus-social-students`** (do not create an unnecessary duplicate project).
- Configure Vercel Git integration on `https://github.com/nguyendat1603/Social-network-for-students` using branch **`integration/full-system`** (or deploy from this branch cleanly).
- Build settings are already tracked in `vercel.json`:
  - Root directory: repository root
  - Install command: `npm --prefix frontend ci`
  - Build command: `npm run build:frontend`
  - Output directory: `frontend/dist`
  - Node.js version: `22.x`
- `.vercelignore` already blocks `locals/`, `.opencode/`, `.agent/`, `.agents/`, `.vercel/`, `.env*`, `backend/`, `database/`, `docs/`, `scripts/`, and private key/PAT files from being uploaded.

### Same-Origin HTTPS API Proxy Configuration (Required Before Live Login)

The production frontend already defaults to the relative API base **`/api/v1`** (`frontend/src/config/api.config.ts`). Do **not** set cross-origin backend URLs in `VITE_API_BASE_URL` unless same-origin proxying is impossible, because cross-site `SameSite=Lax` cookies will be rejected on refresh!

Once the real backend HTTPS hostname from Section 3 is live and verified:

1. Edit `vercel.json` on `integration/full-system` to add the `/api/:path*` rewrite rule **before** the SPA fallback rule (replace `<ACTUAL_BACKEND_HOST>` with the real HTTPS hostname, no trailing slash):
   ```json
   {
     "$schema": "https://openapi.vercel.sh/vercel.json",
     "framework": "vite",
     "installCommand": "npm --prefix frontend ci",
     "buildCommand": "npm run build:frontend",
     "outputDirectory": "frontend/dist",
     "rewrites": [
       { "source": "/api/:path*", "destination": "https://<ACTUAL_BACKEND_HOST>/api/:path*" },
       { "source": "/((?!api/).*)", "destination": "/index.html" }
     ]
   }
   ```
2. In Vercel Project Environment Variables:
   - Omit `VITE_API_BASE_URL` (or explicitly set `VITE_API_BASE_URL=/api/v1`).
   - **Remove any legacy unused `VITE_SUPABASE_URL` or `VITE_SUPABASE_PUBLISHABLE_KEY` variables** if present in the Vercel dashboard.
   - **Never** add `SUPABASE_SERVICE_ROLE_KEY`, `JWT_ACCESS_SECRET`, `IDENTITY_OTP_PEPPER`, or `SMTP_*` to Vercel.
3. Verify `CORS_ORIGIN` on the backend host matches the exact Vercel HTTPS origin (e.g., `https://campus-social-students.vercel.app`, no trailing slash).
4. Commit and push the `vercel.json` update to `integration/full-system` (normal non-force push) and deploy.

### SPA Routing, HTTPS, and Cookie Smoke Checks

1. Verify `https://<FRONTEND_HOST>/api/v1/health` and `https://<FRONTEND_HOST>/api/v1/identity/catalog` return HTTP `200` through the Vercel same-origin proxy.
2. Open deep SPA routes directly in the browser (full reload, no 404): `/login`, `/feed`, `/courses/IT3080`, `/resources`, `/study-groups`, `/marketplace` (tombstone page, zero API listing fetch).
3. After completing Section 5 OTP registration, verify in Chrome DevTools → Application/Network:
   - `POST /api/v1/identity/login` returns `200` and sets cookie `__Secure-campus_refresh` with flags `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/api/v1/identity`.
   - Hard page reload and multi-tab navigation preserve the session via `POST /api/v1/identity/refresh` (with `X-Campus-Session: 1` and `Origin` matching `CORS_ORIGIN`).
   - `POST /api/v1/identity/logout` returns `200`, revokes the server session, clears `__Secure-campus_refresh`, and subsequent refresh attempts return `401`.

---

## 5. SMTP & Real HUST OTP Verification

### Provider Configuration

- **Gmail SMTP (suggested starting point):**
  1. Use a dedicated Google account with **2-Step Verification** enabled.
  2. Generate a 16-character **Google App Password** (Google Account → Security → App Passwords).
  3. Set backend environment variables:
     - `SMTP_HOST=smtp.gmail.com`
     - `SMTP_PORT=465` and `SMTP_SECURE=true` (implicit TLS), **or** `SMTP_PORT=587` and `SMTP_SECURE=false` (`mail.config.ts` automatically enforces `requireTLS: true` in production).
     - `SMTP_USER=<your-gmail-address>`
     - `SMTP_PASS=<16-char-app-password>`
     - `MAIL_FROM=Campus Social <<your-gmail-address>>`
  4. Verify Gmail's daily quota (~500 messages/day) fits project traffic and test delivery to both `@sis.hust.edu.vn` and `@hust.edu.vn`.
- **Alternatives:** Brevo SMTP, Resend SMTP, Postmark, Mailgun, or institutional SMTP with verified sender domain (SPF/DKIM/DMARC).

### Live Verification Flows

1. **Real HUST Registration OTP (`M1.1`):**
   - Register a real allowed HUST email (`@sis.hust.edu.vn` or `@hust.edu.vn`) through the live frontend.
   - Verify a 6-digit OTP email arrives (check Inbox and Spam/Junk), is not expired (5-minute TTL), and completes verification via `POST /api/v1/identity/verify-otp` (`isVerifiedStudent: true`, role `VERIFIED_STUDENT`).
   - Confirm a non-HUST email (e.g., `@gmail.com` or `@sub.sis.hust.edu.vn`) is rejected with `400`.
   - Confirm wrong/expired/reused OTP returns `400 INVALID_OTP` and rapid resends respect the 60-second cooldown (`429`).
2. **Real Password Recovery OTP (`M1.3`):**
   - Trigger Forgot Password for a registered HUST account -> verify a separate `RESET` 6-digit OTP arrives -> complete `POST /api/v1/identity/reset-password` -> confirm all prior sessions/refresh cookies are immediately invalidated (`401`) and login with the new password succeeds.
3. **Troubleshooting Failed Delivery:**
   - Check backend logs for `[identity] OTP email delivery failed` (the backend intentionally redacts addresses, codes, and provider errors from logs and returns generic `202` to prevent account enumeration).
   - Verify outbound TCP reachability to `SMTP_HOST:SMTP_PORT` from the backend host (blocked ports `587`/`465` are the #1 PaaS failure mode).
   - Verify `SMTP_SECURE` matches the port (`true` for `465`, `false` for `587`), `SMTP_USER` and `SMTP_PASS` are both set, and `MAIL_FROM` is authorized by the SMTP provider.
   - **Never** log, screenshot, or commit SMTP passwords, OTP codes, JWTs, or refresh cookies.

---

## 6. Initial Application Data & Safe Administrator Provisioning

1. **Preserve all existing data in `mxh-hssv`.** Do **not** run `database/seeds/seed_sample_users.sql`, `npm run seed:demo`, or insert synthetic test users into `mxh-hssv`.
2. **Inspect the academic catalog first:**
   ```sql
   SELECT
     (SELECT count(*) FROM public.faculties WHERE archived_at IS NULL) AS active_faculties,
     (SELECT count(*) FROM public.courses WHERE archived_at IS NULL) AS active_courses,
     (SELECT count(*) FROM public.lecturers WHERE archived_at IS NULL) AS active_lecturers;
   ```
   - If real HUST faculties/courses/lecturers already exist, preserve them untouched.
   - If the catalog is empty, populate real HUST faculties/courses/lecturers only after promoting the initial `ADMIN` (via `/admin/moderation` → Catalog Administration, or carefully reviewed SQL with zero synthetic users).
3. **Safe Initial `ADMIN` Provisioning:**
   - The intended administrator MUST first register and complete real HUST email OTP verification via the live website (setting their own password and `verified_at` through normal authentication — never create a default password or bypass OTP).
   - Open `database/admin/promote_initial_admin.sql`, replace `REPLACE_WITH_VERIFIED_HUST_EMAIL@hust.edu.vn` in a local working copy (do **not** commit personal emails back to the template!), and execute it against `mxh-hssv`:
     - Enforces **exact single-account match** (`v_match_count = 1`).
     - Enforces `is_verified_student = true`, `verified_at IS NOT NULL`, `password_hash IS NOT NULL`, `status = 'ACTIVE'`, and non-admin current role.
     - Promotes ONLY `role = 'ADMIN'` and records an immutable `PROMOTE_INITIAL_ADMIN` audit entry in `public.m5_admin_audit_logs`.
   - Log in as the promoted admin and verify `/admin/moderation` loads all 5 tabs: Queue, Users, Catalog, Audit Logs, and Auto-Mod Settings.

---

## 7. Live Acceptance & Verification Checklist

The authoritative 33-group acceptance checklist is tracked in [ACCEPTANCE_CHECKLIST.md](ACCEPTANCE_CHECKLIST.md). Do not mark any checkbox complete without live evidence. Execute and record live smoke/acceptance across all of the following using two real HUST accounts plus the promoted `ADMIN`:

1. **Identity & HTTPS Sessions (`M1.1–M1.6`):** Two-account HUST OTP registration & login, password recovery, profile & skills save/reload, anonymous handle cooldown, HTTPS `__Secure-campus_refresh` rotation, page reload & multi-tab continuity, logout revocation, and unverified/guest denials (`401`/`403`).
2. **Anonymous Privacy (`M1.5`, `M2`, `M5`):** Create an anonymous question/reply/review; confirm zero `author_id`, real name, email, or `student_code` leakage in feed, replies, reviews, notifications, moderation queue, and audit logs; verify controlled audited anonymous trace (`POST /api/v1/moderation/admin/trace-anonymous`) requires a report + reason `>= 10` chars and writes an immutable `TRACE_ANONYMOUS_AUTHOR` audit entry.
3. **Academic Community (`M2.1–M2.8`):** Campus/department/course feeds, all 5 course tabs (`Thảo luận`, `Hỏi đáp`, `Tài liệu`, `Nhóm học`, `Đánh giá`) preserving course code, post edit/soft-remove, nested replies, voting (+2 Karma once), accepted answer (+15 Karma once), literal search/filters, private course follows, and 5-criterion course reviews with live aggregates.
4. **Academic Resource Hub (`M3.1–M3.6`):** Share external URL resource, filter/search, preview & download (no Karma quota), upvote (+5 Karma once, no self-vote), edit/soft-remove own resource, report `DOCUMENT` via shared moderation modal, and verify hidden/removed resources return `404` on public routes.
5. **Study Groups, Workspace, Chat & Notifications (`M4.1–M4.7`):** Discover groups, create group, apply as user #2, approve last slot, use Kanban tasks (verify zero task Karma), share group document (verify outsider `403` and explicit external-host notice), send/receive group chat and 1-on-1 DM (including polling/refresh and history pagination), remove member / transfer lead and confirm immediate revocation (`403`) on workspace/docs/tasks/group chat, and test inbox notifications (read one / read all / unread filter).
6. **Moderation, Staff Self-Moderation, Sanctions, Catalog & Karma (`M5.1–M5.6`):**
   - Report academic content -> distinct-reporter auto-hide -> hide/restore/soft-remove (`-20` Karma once).
   - **Staff self-moderation governance:** Verify staff **cannot** dismiss reports on or restore their own named/anonymous content (`403 SELF_MODERATION_FORBIDDEN`), while a peer staff member can, and audited violation self-removal (`-20` Karma) remains permitted.
   - Warn/suspend/restore a non-staff account and verify immediate session revocation and non-resurrection of old tokens after restore.
   - Create/archive/restore a catalog item as `ADMIN` and confirm immutable audit entries (`m5_admin_audit_logs`) and simplified Karma page/leaderboard.
7. **Retirement, Demo Isolation & Mobile UX:**
   - `/marketplace` and `/marketplace/housing` show tombstone UI with zero listing fetch; `/api/v1/marketplace/*` returns `410 FEATURE_RETIRED`; historical tables preserved read-only.
   - Read-only demo (`gakusei` / `4444`) executes zero backend requests, blocks all writes, and blocks profile/admin routes.
   - Mobile responsiveness at `390px` / `320px` width without horizontal overflow.
8. **Rollback & Failure Readiness:** Confirm backup archive is stored safely and rollback procedure (Section 2.6 + Vercel previous deployment rollback + backend redeploy) is documented and verified.

---

## 8. Required Developer 2 Completion Report (`docs/DEPLOYMENT_RESULT.md`)

Upon completing deployment and live verification, Developer 2 MUST publish a concise tracked English report at:

**`docs/DEPLOYMENT_RESULT.md`**

Include all of the following sections (zero fabricated results, zero credentials/keys/passwords/OTP codes/raw PII):

1. **Deployed Revision:** Exact deployed Git commit SHA on `integration/full-system`.
2. **Live URLs:** Frontend website HTTPS URL (`https://...`) and Backend health HTTPS URL (`https://.../api/v1/health`).
3. **Database Rollout Summary (`mxh-hssv`):** Backup & restore rehearsal evidence, exact migration versions applied, pre/post aggregate row counts, `post_migration_verify.sql` failure counts (all `0`), and live PostgREST negative & positive HTTP status results.
4. **Hosting & Proxy Configuration:** Selected backend host, Node.js runtime version, Vercel `vercel.json` proxy rewrite status, and HTTPS cookie (`__Secure-campus_refresh`) verification.
5. **SMTP & HUST OTP Status:** Selected SMTP provider/port/TLS mode, real HUST registration OTP result, and password recovery OTP result.
6. **Initial Catalog & Admin Status:** Catalog inspection outcome and safe `ADMIN` promotion confirmation (aggregate counts only, no personal email/ID).
7. **Live Verification Evidence:** Pass/fail summary for Section 7 checks and [ACCEPTANCE_CHECKLIST.md](ACCEPTANCE_CHECKLIST.md) items tested.
8. **Remaining Blockers & Required Application Fixes (If Any):** Exact route, HTTP status, error code, and non-secret reproduction steps for any confirmed source-code defect requiring Developer 1.
9. **Overall Deployment & Manual Acceptance Status:** Explicit status (e.g., *Deployed — Pending Final Owner Sign-Off* or *Live Smoke Passed — Manual Acceptance In Progress*).

---

## 9. Autonomous Execution Instructions for Developer 2's Coding Agent

- Execute Sections 1–8 autonomously using **Developer 2's authorized accounts and infrastructure access**.
- Resolve routine infrastructure, hosting, DNS/TLS, SMTP, Vercel rewrite, and environment configuration tasks independently. **Do not send routine operational or hosting questions back to Developer 1.**
- Report back to Developer 1 **only** for confirmed application source-code defects (with exact reproduction steps, HTTP status, error code, and redacted logs).
- You may commit deployment-specific tracked configuration (`vercel.json` same-origin backend rewrite once the real backend URL is verified) and `docs/DEPLOYMENT_RESULT.md` onto **`integration/full-system`** using a normal non-force push. Preserve Git history, do not merge into `main`, do not overwrite either developer's original feature branch, and coordinate if concurrent commits appear (`git pull --ff-only` / clean merge, never force-push).
- **Mandatory safety stops (never bypass):**
  - Never run baseline SQL `01..08`, `DROP`, `TRUNCATE`, reset, or synthetic seeds against `mxh-hssv`.
  - Never proceed past a non-zero preflight blocker (`full_system_preflight.sql` Section 4) or postflight failure (`post_migration_verify.sql`).
  - Never reopen raw `PUBLIC`/`anon`/`authenticated` table, column, or RPC grants to work around an error.
  - Never provision unapproved paid services, expose credentials/tokens/OTP codes in Git/logs/reports, or create authentication bypasses / default admin passwords.
  - If a genuine safety blocker occurs, **stop**, preserve evidence without secrets, and escalate clearly to the project owner.
