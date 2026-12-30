# Emergency Lifeline operator guide

Use the existing FastAPI service and HealthMate frontend. Run commands below from `backend/` with the existing `.venv` environment (`uv`). Back up the target database and review any pending migrations before upgrading. Run schema migrations with the migration/admin role; run the API and worker with the least-privileged runtime role.

- **Provider setup & 8-provider connectivity matrix:** [PROVIDER_SETUP.md](../docs/lifeline/PROVIDER_SETUP.md)
- **Singleton worker, leases, retries, alerts & recovery:** [WORKER_AND_OPS.md](../docs/lifeline/WORKER_AND_OPS.md)
- **Deployment, migration `0017`, rollback & release gates:** [DEPLOY_AND_ROLLBACK.md](../docs/lifeline/DEPLOY_AND_ROLLBACK.md)
- **End-to-end (`P3-01`–`P3-10`) & device QA (`D01`–`D12`) matrices:** [DEVICE_QA_MATRIX.md](../docs/lifeline/DEVICE_QA_MATRIX.md)

## Quick commands (from `backend/`)

```bash
# 1. Inspect redacted readiness (exit 0=OK, 1=DEGRADED, 2=FAIL)
.venv/bin/python -m scripts.lifeline_preflight --pretty

# 2. Apply additive schema migrations (through 0017_lifeline_pass3_ops)
.venv/bin/alembic upgrade head

# 3. Inspect or recover the singleton worker
.venv/bin/python -m scripts.lifeline_worker_ops --status
.venv/bin/python -m scripts.lifeline_worker_ops --recover
.venv/bin/python -m scripts.lifeline_worker_ops --requeue-exhausted --limit 50

# 4. Run the singleton worker (optional push stays OFF unless LIFELINE_PUSH=1)
.venv/bin/python -m app.tasks.lifeline
```

On PostgreSQL, after running migrations with the admin/migration role (including `0016_lifeline_pass1` and `0017_lifeline_pass3_ops`), confirm the runtime role has table privileges:

```sql
GRANT SELECT, INSERT, UPDATE, DELETE ON
  lifeline_staff,
  lifeline_donors,
  lifeline_cases,
  lifeline_invites,
  lifeline_lots,
  lifeline_holds,
  lifeline_rides,
  lifeline_bank_offers,
  lifeline_worker_state,
  lifeline_bridge_requests
TO hm_runtime;
```

## Push delivery & masked-calling lifecycles

```mermaid
sequenceDiagram
  participant API as FastAPI API
  participant DB as PostgreSQL (lifeline_*)
  participant W as Singleton Worker
  participant Expo as Expo Push Gateway

  API->>DB: Insert Invite (delivery_state=QUEUED)
  W->>DB: Acquire lease (lifeline_worker_state)
  W->>DB: Claim bounded batch (state=SUBMITTED, lease_expires_at)
  Note over W,DB: DB write locks released before HTTP call
  W->>Expo: POST /push/send (follow_redirects=False)
  Expo-->>W: Ticket OK / 429 Retry-After / DeviceNotRegistered
  W->>DB: Re-check live Invite/Case state, commit TICKET_ACCEPTED or RETRY_SCHEDULED
  W->>Expo: POST /getReceipts (later cycle)
  Expo-->>W: RECEIPT_OK or DeviceNotRegistered
  W->>DB: Clear token ONLY if device_updated_at <= sent_at
```

```mermaid
sequenceDiagram
  participant App as HealthMate App
  participant API as FastAPI API
  participant DB as lifeline_bridge_requests
  participant GW as Approved Bridge Gateway

  App->>API: POST /lifeline/bridge/{kind}/{id} (or /bridge/ambulance)
  API->>DB: Lookup 30s bucket Idempotency-Key
  alt Already ACCEPTED_BY_GATEWAY or CONNECTED
    API-->>App: 200 {ok:true, status, deduplicated:true}
  else New call attempt
    API->>DB: Insert REQUESTED
    API->>GW: HTTPS POST (host allowlist, follow_redirects=False, Idempotency-Key)
    GW-->>API: 200 {callId} (or error -> fail closed 503)
    API->>DB: Update ACCEPTED_BY_GATEWAY (never CONNECTED until webhook)
    API-->>App: 200 {ok:true, status:"ACCEPTED_BY_GATEWAY"}
    GW->>API: POST /lifeline/bridge/webhook (X-Lifeline-Timestamp + HMAC-SHA256)
    API->>DB: Replay check (±300s) + monotonic update (CONNECTED / ENDED / FAILED)
  end
```

## Staff setup

Verify staff identity, site, and coordinates offline. Substitute real IDs below. The bank grant requires an active hospital administrator already linked to a verified blood bank. Use a dedicated staff account for a pharmacy. Revoking removes both Lifeline grants for that account.

```bash
.venv/bin/python -m scripts.lifeline_access --user USER_ID --bank HOSPITAL_ID
.venv/bin/python -m scripts.lifeline_access --user USER_ID --pharmacy PARTNER_ID --lat LATITUDE --lon LONGITUDE
.venv/bin/python -m scripts.lifeline_access --user USER_ID --revoke
```

## Disposable synthetic walkthrough

1. For an isolated test database (never port `55489` and never production), set `LIFELINE_DISPOSABLE_ENV=1` and run:
   ```bash
   .venv/bin/python -m scripts.lifeline_synthetic --setup --confirm-disposable
   # ... run QA ...
   .venv/bin/python -m scripts.lifeline_synthetic --cleanup --confirm-disposable
   ```
2. Open Emergency Lifeline from Home, test blood request/bank desk review/QR check-in/donation, pharmacy lot count/hold/release, guest ambulance dispatch/crew status/ER bed hold, and Medical ID QR rotation.
3. Keep `LIFELINE_PUSH=0` and leave `LIFELINE_BRIDGE_*` blank until the external provider checks in [PROVIDER_SETUP.md](../docs/lifeline/PROVIDER_SETUP.md) and device QA in [DEVICE_QA_MATRIX.md](../docs/lifeline/DEVICE_QA_MATRIX.md) pass.
4. Verification uses signed-in accounts and staff review. No automated stamp authentication or independent donor SMS challenge is assumed. Do not place real emergency calls during testing.
