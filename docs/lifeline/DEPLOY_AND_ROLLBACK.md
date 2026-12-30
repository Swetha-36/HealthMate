# Emergency Lifeline — Deployment, Rollback & Release Gates

## Environment & Database Separation

- **Never** run default `docker compose up` (ports `5432`/`6379`) or touch the shared local database (`127.0.0.1:55489`).
- Use the opt-in templates under `backend/ops/`:
  - [lifeline.compose.example.yml](../../backend/ops/lifeline.compose.example.yml) (uses isolated ports `15432`/`18019` and defaults `LIFELINE_PUSH=0`)
  - [lifeline-worker.service.example](../../backend/ops/lifeline-worker.service.example) (systemd singleton unit with `SIGTERM` and `TimeoutStopSec=30`)
- Separate PostgreSQL roles:
  - **Migration/admin role:** owns DDL and runs `alembic upgrade head`.
  - **Runtime role (`hm_runtime`):** `SELECT, INSERT, UPDATE, DELETE` only on runtime tables (see GRANT block in [backend/LIFELINE.md](../../backend/LIFELINE.md)).
- Staging and production **must** run PostgreSQL with PostGIS installed (`preflight` fails if missing on PostgreSQL).

## Additive Rollout Sequence (`0016` → `0017`)

1. Take a verified database backup/snapshot (point-in-time recovery confirmed).
2. Run preflight read-only check before migration (expect schema warning if not yet at `0017`).
3. With the admin/migration role:
   ```bash
   cd backend
   .venv/bin/alembic upgrade head
   ```
   Migration `0017_lifeline_pass3_ops` is additive and idempotent (`sa.inspect` + `op.batch_alter_table`). It adds:
   - `lifeline_donors.device_installation_id`, `lifeline_donors.device_updated_at`
   - `lifeline_invites` durable delivery columns (`delivery_state` default `'QUEUED'`, `delivery_attempts`, `next_attempt_at`, `lease_owner`, `lease_expires_at`, `provider_ticket_id`, `last_error_code`, `receipt_checked_at`) + index
   - `lifeline_worker_state`
   - `lifeline_bridge_requests` + indexes
4. Grant `SELECT, INSERT, UPDATE, DELETE` on `lifeline_worker_state` and `lifeline_bridge_requests` (and verify existing Lifeline tables) to `hm_runtime`.
5. Roll API first with `LIFELINE_PUSH=0` and empty `LIFELINE_BRIDGE_*`, verify `GET /api/v1/lifeline/ops/health` returns HTTP `200` with `Cache-Control: no-store`.
6. Start the **single** `lifeline-worker` process and verify `workerStale` becomes `false` within 15 seconds.
7. Run `.venv/bin/python -m scripts.lifeline_preflight --pretty` and verify exit code `0` (on PostGIS staging with strong secrets and no `.demo` accounts).

## Rollback Plan

- **Application rollback (preferred, zero data loss):**
  1. Set `LIFELINE_PUSH=0` and clear `LIFELINE_BRIDGE_*` if rolling back due to provider faults.
  2. Roll API & worker image back to previous release; `0017` columns/tables are additive with defaults (`QUEUED`, `0`, nullable) so previous code continues working untouched.
- **Schema rollback (only if explicitly required):**
  1. Stop worker first (`SIGTERM`).
  2. `.venv/bin/alembic downgrade 0016_lifeline_pass1` (drops `lifeline_bridge_requests`, `lifeline_worker_state`, and `0017` added columns).

## Retention, Backup & Recovery Inventory

| Data Category | Table / Column | Sensitivity | Proposed Retention (Legal/Clinical Review Required) | Notes |
|---|---|---|---|---|
| Blood requisition proof photo | `lifeline_cases.proof` (AES-256-GCM) | High PHI | 30–90 days post-closure (policy TBD) | Currently stored encrypted in DB (`<=2 MB` base64); object-storage migration deferred. |
| Donor card optional proof | `lifeline_donors.proof` (AES-256-GCM) | High PHI | Cleared on group change; review retention annually | Not clinical eligibility clearance. |
| Donor push token | `lifeline_donors.device` (AES-256-GCM) | Sensitive device secret | Cleared immediately on pause, logout/override, or `DeviceNotRegistered` | Guarded by `device_updated_at`. |
| Guest ambulance receipt hash | `lifeline_rides.id` (SHA-256) | Pseudonymous | 24h active window; purge policy TBD | Plaintext receipt never stored server-side. |
| Masked bridge request metadata | `lifeline_bridge_requests` | Operational metadata | 7–30 days (policy TBD) | Zero phone numbers stored; only `caller_ref` & `provider_ref`. |
| Audit trail | `audit_logs` | Compliance | Per institutional medical-record retention | Action codes only; zero PHI payloads. |

## Independent 6-Gate Release Decision

Gates are evaluated **independently** — never averaged into a single percentage.

| Gate | Status | Evidence / Reason |
|---|---|---|
| **1. Local implementation** | **PASS** | Migrations `0016`/`0017`, durable worker, bridge contract, ambulance guards, real-auth SQLite E2E (`57/57` backend pytest), push allowlisting (`6/6` Lifeline JS), `0` lint errors, redacted logging, runbooks. |
| **2. Staging integration (PostgreSQL/PostGIS)** | **BLOCKED** | Docker daemon & disposable PostGIS staging DB are unavailable in this sandbox (shared `55489` intentionally untouched). |
| **3. Provider validation (Expo / APNs / FCM / Bridge)** | **BLOCKED** | No EAS `projectId`, APNs/FCM keys, or approved masked-calling gateway credentials/webhook secret provisioned. |
| **4. Device qualification (Android + iOS)** | **BLOCKED** | No signed native builds or physical Android/iOS test hardware attached (`D01`–`D12` pending). |
| **5. Controlled pilot** | **NO-GO** | Requires Gates 2, 3, and 4 to pass plus clinical threshold sign-off, hospital/bank/pharmacy SOP agreements, and privacy retention approval. |
| **6. Production** | **NO-GO** | Requires successful controlled pilot, load testing, incident drill, external security review, and owner go-live approval. |
