# 03 · Backup, Restore, Rollback & Infrastructure Qualification (`ST-09`, `ST-10`, `ST-12`)

> **Execution status:** **BLOCKED — NOT EXECUTED (`Mode A`).** Zero database commands, container starts, migrations, dumps, restores, or rollbacks were run against any PostgreSQL server or shared port (`55489`, `5432`, `6379`, `8019`). No RPO or RTO measurements exist.

## 1. Safety Boundary & Dual Target-Assurance Rule

Before any future Mode B staging mutation (`ST-03`–`ST-10`), the operator **must** verify **two independent target assurances** and abort immediately if either is ambiguous:
1. Dedicated disposable project/DB identity (e.g., `healthmate_lifeline_staging` on isolated port `15432`, distinct from shared Mac container `healthmate-ceo-db` on `127.0.0.1:55489` and default Compose `5432`/`6379`).
2. Explicit environment marker (`LIFELINE_DISPOSABLE_ENV=1`) plus synthetic dataset attestation (`lifeline_synthetic.py --confirm-disposable`, zero real patient/staff records, zero real admin creds).

## 2. Static Template & Container Audit Findings

| File Inspected | Observed Good Controls | Observed Gaps / Required Fixes Before Staging |
|---|---|---|
| `backend/ops/lifeline.compose.example.yml` | Uses `postgis/postgis:16-3.4`; isolated `127.0.0.1:15432` and `127.0.0.1:18019`; `LIFELINE_PUSH: "0"`; uvicorn `--no-access-log`; `lifeline-worker` `replicas: 1`, `stop_grace_period: 30s`, `LIFELINE_WORKER_LEASE_SECONDS: 20`, `LIFELINE_WORKER_STALE_SECONDS: 45`. | Uses required admin env vars on `lifeline-db`; separate non-DDL runtime role (`hm_runtime`) DB credentials must be injected for `api` and `lifeline-worker` rather than reusing admin creds. Ensure image itself runs non-root (`F-027`). |
| `backend/ops/lifeline-worker.service.example` | `SIGTERM`, `TimeoutStopSec=30`, `NoNewPrivileges=true`, `PrivateTmp=true`, `ProtectSystem=strict`, `ProtectHome=true`, `<RUNTIME_USER>` placeholder. | Replace placeholders in staging; verify `ReadWritePaths` excludes plaintext `.cache/medmini_tts/` once `F-007` resolved; confirm single active unit across hosts. |
| `backend/Dockerfile` | Slim Python 3.14 base. | **GAP (`F-027`):** Runs as `root` (no `USER`), `CMD` lacks `--no-access-log`, `requirements.txt` uses loose `>=` pins (`F-014`). |
| `backend/docker-compose.yml` | Local dev reference only. | **GAP (`F-027`):** Binds default `5432`/`6379`, uses default dev passwords, runs `alembic upgrade head` in API container, omits `lifeline-worker`, omits `--no-access-log`. Must never be used for staging/pilot. |

## 3. Backup & Restore Plan (`ST-09`) — Commands Actually Run vs. Proposed

- **Commands actually run in Pass 4C:** **NONE** (read-only inspection of `DEPLOY_AND_ROLLBACK.md`, `backend/LIFELINE.md`, `lifeline.compose.example.yml`, `lifeline-worker.service.example`, `Dockerfile`, `docker-compose.yml`).
- **Proposed isolated staging drill (Mode B ONLY, with owner-approved RPO/RTO targets and encrypted backup store):**
  1. Confirm target DB is disposable synthetic PostgreSQL 16 + PostGIS (`healthmate_lifeline_staging`, port `15432`), record `T0` UTC timestamp, table counts, `alembic_version`, pending `lifeline_cases`, active `lifeline_invites`, active `lifeline_holds`, active `AmbulanceAssignment`, and `lifeline_worker_state`.
  2. Export encrypted logical backup (e.g., `pg_dump -Fc` piped to approved encryption key store in India region) — **never** write plaintext SQL dumps containing PHI or proofs into repo or shared `/tmp`.
  3. Record backup artifact checksum & creation timestamp `T1`; restore into a **separate** disposable DB instance (`healthmate_lifeline_restore_test`). Record restore finish `T2`.
  4. Re-apply `hm_runtime` least-privilege `GRANT SELECT, INSERT, UPDATE, DELETE` verification (`backend/LIFELINE.md`) and verify DDL denial (`CREATE TABLE` fails as `hm_runtime`).
  5. Verify row counts, foreign keys, PostGIS `geometry`/`geography` objects, pending cases, active assignments, hold expiry state, and non-duplication after starting one worker with `LIFELINE_PUSH=0`.
  6. Compute measured **RPO** (oldest unbacked synthetic write timestamp delta) and **RTO** (`T2 - T0` / restore-to-healthy delta) against **owner-approved targets** *(currently **UNSET** — do NOT fabricate SLA numbers)*.
  7. Execute approved teardown of both disposable DBs + encrypted drill dump; record cleanup verification owner and UTC timestamp.

## 4. Application & Schema Rollback Plan (`ST-10`) — Proposed Protocol

- **Preferred (application-only rollback, zero data loss):**
  1. Set `LIFELINE_PUSH=0` and clear `LIFELINE_BRIDGE_URL`, `LIFELINE_BRIDGE_KEY`, `LIFELINE_BRIDGE_WEBHOOK_SECRET`.
  2. Roll API and singleton worker containers back to previous compatible image tag **only** if that image does **not** reintroduce resolved P0 security/consent bugs (`F-001`–`F-005`). *Note: rolling back below a Pass 4B security fix reintroduces unsafe behavior — in that case, **halt affected routes / fail closed** and perform **forward recovery** instead of downgrading!*
  3. Verify `GET /api/v1/lifeline/ops/health` returns `200` with `Cache-Control: no-store`, active cases/holds/privacy choices remain intact, and `workerStale` becomes `false` within `15s`.
- **Schema rollback (`alembic downgrade` — exception path only):**
  1. Stop `lifeline-worker` first via `SIGTERM` and wait up to `30s` for lease release.
  2. Note `0017_lifeline_pass3_ops -> 0016_lifeline_pass1` drops `lifeline_bridge_requests`, `lifeline_worker_state`, and `0017` columns — **causes data loss** for Pass 3 delivery/bridge history. Never downgrade past `0018_*` (`F-006`) if reverting restores `qr_consent_granted` default `True`!
- **Measured RPO / RTO:** **UNMEASURED (`BLOCKED`)** — SQLite round-trip (`E-004`, `IV-002`) does **not** satisfy PostgreSQL recovery or rollback qualification.

## 5. Retention Purge & Disposal Gap (`F-024`)

Draft periods in `docs/lifeline/DEPLOY_AND_ROLLBACK.md` (`30–90d` blood proofs, `7–30d` bridge metadata, `24h` guest receipt window) are **unapproved proposals with zero automated purge jobs**. They must be reconciled with **CERT-In 180-day India ICT log retention** (`F-025`) and medical-record retention laws before any automated deletion runs. No purge job was executed in Pass 4C.

## 6. Cleanup Status

- **Resources created by Pass 4C inside target environments:** None (no containers, DBs, volumes, services, or background workers started).
- **Files created:** Only the 16 documentation/register files inside `docs/audits/pass4c/20261229T180856Z-5770bd8-c1/` (and read-only `/tmp/hm-pass4c-gitstatus.txt` helper output).
