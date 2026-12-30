# Emergency Lifeline — Worker Reliability, Monitoring & Incident Ops

## Singleton Worker Architecture

Run exactly **one** logical worker per database using `backend/app/tasks/lifeline.py`. Even if a deployment accidentally launches a second replica during a rolling restart, a DB-backed singleton lease in `lifeline_worker_state` (`owner_id`, `lease_expires_at`, `last_heartbeat_at`, `last_cycle_ok_at`, `cycles_total`, `last_error_code`) ensures only one active worker runs a cycle at a time.

### Cycle Invariants
1. `tick(db, clock=now)` runs **even when `LIFELINE_PUSH=0`** so case radius expansion, case expiry, and pharmacy hold expiry never depend on external push health.
2. Push claiming runs in a short transaction (critical cases first, oldest invite first, bounded by `LIFELINE_PUSH_BATCH_SIZE=50`).
3. DB write locks are **released before HTTP calls** (`follow_redirects=False`, 6s timeout).
4. Before committing provider outcomes, each invite/case is re-checked so mid-flight withdrawal, cancellation, or expiration wins over stale retries.
5. `429 Retry-After` and transient `5xx`/timeouts schedule jittered exponential backoff up to `LIFELINE_PUSH_MAX_ATTEMPTS=5`. `401`/`403` and redirects fail fast to `EXHAUSTED`.
6. Undecryptable tokens isolate to `INVALID_DESTINATION` (`DecryptError`) without poisoning the batch.
7. `DeviceNotRegistered` clears `lifeline_donors.device` **only** when `device_updated_at <= sent_at`, preventing a stale receipt from wiping a newly rotated device token.
8. `SIGTERM` / `SIGINT` exits the loop gracefully and releases `lifeline_worker_state.owner_id`.

## Endpoints & CLI Tools

- **`GET /api/v1/lifeline/ops/health`** (public minimal probe, `Cache-Control: no-store`): returns only `status`, `workerStale`, `pushMode`, `bridgeMode` — zero IDs, names, secrets, or PHI.
- **`GET /api/v1/lifeline/ops/metrics`** (`HOSPITAL_ADMIN` only, `Cache-Control: no-store`): aggregate counts only (`queueDepthByState`, `retryCount`, `exhaustedCount`, `receiptBacklogCount`, `expiredHoldLagCount`, `staleRideTrackingCount`, `bridgeCountsByStatus`, `oldestPendingCaseAgeSec`, `workerAgeSec`).
- **Preflight CLI:** `.venv/bin/python -m scripts.lifeline_preflight --pretty`
  - Exit `0`: OK
  - Exit `1`: DEGRADED (e.g., SQLite dialect, non-prod dev keys, stale/unstarted worker)
  - Exit `2`: FAIL (unreachable DB, missing tables, partial provider config, weak secrets or `.demo` accounts in production)
- **Worker Recovery CLI:**
  - `.venv/bin/python -m scripts.lifeline_worker_ops --status`
  - `.venv/bin/python -m scripts.lifeline_worker_ops --recover` (expired leases only; add `--force` only after confirming old PID stopped)
  - `.venv/bin/python -m scripts.lifeline_worker_ops --requeue-exhausted --limit 50` (requeues only still-verified, unexpired, `OFFERED` invites)

## Logging & Redaction Policy

- Dynamic identifiers in access/unhandled-error logs are redacted via `_redact_path()` in `backend/app/main.py` (`/lifeline/cases/:id/proof`, `/lifeline/holds/:id/release`, `/lifeline/beds/:id`, `/lifeline/bridge/<kind>/:id`).
- `httpx` and `httpcore` loggers are quieted to `WARNING` so outbound URLs and auth headers are never emitted at `INFO`.
- Never log raw request bodies, phone numbers, push tokens, QR payloads, base64 proofs, GPS coordinates, or environment values.

## Provisional Alert Thresholds (Pending Pilot Sign-Off)

| Signal | Warning | Critical | Owner | Immediate Action |
|---|---|---|---|---|
| `workerAgeSec` / `workerStale` | `> 45s` | `> 120s` | Platform On-Call | Check systemd/container status; run `--recover` only after old PID stops. |
| `oldestPendingCaseAgeSec` | `> 180s` | `> 600s` | Hospital Blood Desk Lead | Verify desk staffing and active `/hospital/blood-desk` logins. |
| `exhaustedCount` (invites) | `> 5` in 15m | `> 20` in 15m | Platform On-Call | Inspect `pushMode`, Expo status/auth, then `--requeue-exhausted` once fixed. |
| `expiredHoldLagCount` | `> 5` | `> 25` | Platform On-Call | Confirms `tick()` stalled; verify worker lease and DB lock waits. |
| `staleRideTrackingCount` | `> 1` active ride >120s stale | `> 3` | Ambulance Dispatch Lead | Confirm crew mobile connectivity and advise direct dispatch fallback. |
| `bridgeCountsByStatus.FAILED` | `> 3` in 10m | `> 10` in 10m | Platform On-Call | Disable bridge env vars if gateway degraded; desk coordinates manually. |

## Instant Disable Switches

- **Pause external push (keeps core tick/expiry running):** set `LIFELINE_PUSH=0` and restart the worker.
- **Pause masked calling (fails closed cleanly with HTTP `503`):** clear `LIFELINE_BRIDGE_URL` and `LIFELINE_BRIDGE_KEY` together and restart API.
- **Pause webhook processing:** clear `LIFELINE_BRIDGE_WEBHOOK_SECRET` and restart API.
- **Revoke a compromised staff desk account immediately:** `.venv/bin/python -m scripts.lifeline_access --user <USER_ID> --revoke` (takes effect on next API request).
