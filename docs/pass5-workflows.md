# HealthMate Pass 5 — Verified Lab Reports & Pharmacy Fulfillment

> **Branch:** `fix/healthmate-verified-care-workflows`
> **Source branch / base note:** Earlier Gate 0 recorded `security/healthmate-dpdp-foundation` @ `7f88f862b6390e8f56d7a9d3ac45d6a93`. Current `HEAD` verified at finish: `50ee36c6066ef001b5cdefa289ccec379a58cfcc` (`origin/main`, Merge PR #35; all Pass 5 changes are uncommitted in the working tree; no commit/push/deploy performed).
> **Alembic head:** `0020_verified_care_workflows` (chained from `0019_privacy`)
> **Workspace:** `/Users/dineshwinpamarti/healthprojectbuild/HealthMate` (`provider-app/` untouched — contains only `provider-app/README.md`)
> **External files:** `/Users/dineshwinpamarti/Desktop/healthcare/` returned `Operation not permitted` in the sandbox. Inline AarogyaTwin v2 constraints from the prompt were applied; `AarogyaTwin_Global_contracts_v2.2.json` and `AarogyaTwin_Global_Master_BRD_v2.2.1_Final_Indexed.pdf` are **unavailable** in this session (no unverified JSON-schema validation claimed).

## Gate Status Checkpoint

| Gate | Status | Evidence & Notes |
|---|---|---|
| Gate 0 — Baseline & Evidence Map | **PASS** | Clean branch created from `7f88f86`; baseline `5 passed, 15 warnings in 6.02s` (`ENVIRONMENT=test`, `REDIS_URL=""`, temp SQLite & upload dir). |
| Gate 1 — Prevent False Records | **PASS** | Pre-fix capture confirmed `PATIENT` received `200 OK` on both `/advance-status` routes. Post-fix: `PATIENT` gets `403`, other roles get `410`; dead `BIOMARKER_TEMPLATES` & `_booking_out`/`_order_out` removed from backend; `REMOTE` silent fallbacks & demo advance controls removed from frontend. |
| Gate 2 — Shared Authority, Consistency & Recovery | **PASS** | `care_facility_assignments` (explicit admin provisioning, capabilities, expiry, revocation, tenant isolation), `workflow_idempotency_keys` (auth & replay checked BEFORE version/state!), `workflow_events` (SQL history, **not WORM**), `workflow_outbox` + `app/tasks/care_workflows.py` CAS worker, and `0020_verified_care_workflows` migration (fresh + populated pre-0020 + repeat upgrade verified). |
| Gate 3 — Verified Diagnostics E2E | **PASS** (SQLite + API fixture) | Assigned lab queue, accept/assign, reject, OTP `compare_digest` collection, sample reject/recollect, start processing, AES-256-GCM encrypted `.pdf`/`.png`/`.jpg`/`.jpeg` magic-byte-verified release (zero template measurements, `clinical_signed=False`), v+1 correction supersession, authenticated download (`X-Content-Type-Options: nosniff`, `Cache-Control: no-store`), outbox notification dedupe. |
| Gate 4 — Verified Pharmacy E2E | **PASS** (SQLite + API fixture) | Separated `PHARMACY_VERIFY` vs `PHARMACY_PACK`/`DISPATCH`/`DELIVER` capabilities, Rx version binding (re-checked at verify & dispatch), sole-writer `pharmacy_inventory_ledger` (`0 <= reserved <= on_hand`), `packEvidenceRef`/`dispatchEvidenceRef`/`deliveryEvidenceRef`, `DeliveryVerificationAdapter` (`test_fixture` blocked with `503` in staging/prod), `deliveryEventId` dedupe, short-supply & uncertain-receipt patient confirmation, single-apply `applied_to_balance` CAS (`Medicine.pills_remaining`), **never activates schedule**, no unverified invoice. |
| Gate 5 — Patient Clarity & i18n | **PASS** (static/lint/unit/web bundle) | `DiagnosticsScreen`, `PharmacyScreen`, `OrderTimelineTracker`, `ActiveServicesStrip`, `VerifiedStaffQueues` in `ProviderDashboardScreen`, and `en`/`hi`/`te` keys in `i18n.js` (**flagged for human translation review**). Bounded foreground polling (`setTimeout` backoff 30s→120s, max 6 ticks, stops on unmount / `401` / `403` / terminal state); `signOut()` clears `pharmacyOrders` & `diagnosticBookings`. |
| Gate 6 — Verification & Audit Report | **PASS** (SQLite/JS/web export) · **BLOCKED** (PG/PostGIS, live `:8019` integration, native device/browser E2E) | `601 passed` backend pytest, `92 passed` frontend pure JS tests, `0` ruff/mypy/expo-lint errors, web export bundled cleanly. Disposable PostgreSQL/PostGIS, live `:8019` server (`frontendApiIntegration.test.mjs`), external adapters, and physical-device/browser interactive E2E were not executed here. |

## Sequence Diagrams (Implemented Behavior & Failure Paths)

### 1. Verified Lab Diagnostics Journey

```mermaid
sequenceDiagram
    actor Patient
    participant UI as DiagnosticsScreen
    participant API as FastAPI (/api/v1)
    participant DB as SQLite / PostgreSQL
    participant Outbox as workflow_outbox Worker
    actor Lab as Assigned LAB_STAFF

    Patient->>UI: Book test/scan (NABL lab)
    UI->>API: POST /diagnostics/bookings
    API->>DB: Save booked v1 (technician_name=NULL, source_verified=false) + WorkflowEvent
    Note over API,DB: Staging/prod returns 503 if lab.verified_fulfillment=false
    Patient--xAPI: POST /diagnostics/bookings/{id}/advance-status
    API-->>Patient: 403 Forbidden (retired generic route)

    Lab->>API: POST /accept-assign (UUID headers, expectedVersion=1)
    Note over API,DB: Order: auth/tenant/capability -> idempotency replay -> version/state CAS
    API-->>Lab: 403 if unassigned/revoked/expired/wrong tenant; 409 if stale version or key reused w/ new body
    API->>DB: v2 technician_assigned + WorkflowEvent

    Lab->>API: POST /collect-sample (OTP, specimenRef, accessionNumber, evidenceRef)
    API-->>Lab: 403 if OTP mismatch (compare_digest); optional POST /reject-sample -> sample_rejected -> recollect
    API->>DB: v3 sample_collected + WorkflowEvent

    Lab->>API: POST /start-processing -> v4 processing
    Lab->>API: POST /release-report (multipart PDF/PNG/JPG/JPEG)
    API-->>Lab: 400 if magic bytes mismatch (no doc written, file unlinked on DB error)
    API->>DB: Encrypt AES-256-GCM + SHA-256, MedicalDocument (clinical_signed=false), v5 report_ready + outbox
    Outbox->>DB: CAS claim -> deduplicated LAB_REPORT_READY notification

    Patient->>API: GET /medical-documents/{docId}/download
    API-->>Patient: Decrypts exact file (live auth check, no-store, nosniff); 403 for unrelated user

    opt Correction
        Lab->>API: POST /correct-report (reason + new artifact)
        API->>DB: Mark old version is_current=false, create v2 doc/version + outbox LAB_REPORT_CORRECTED
    end
```

### 2. Verified Pharmacy Refill Fulfillment Journey

```mermaid
sequenceDiagram
    actor Patient
    participant UI as PharmacyScreen
    participant API as FastAPI (/api/v1)
    participant DB as SQLite / PostgreSQL
    participant Adapter as DeliveryVerificationAdapter
    participant Outbox as workflow_outbox Worker
    actor RxV as PHARMACY_STAFF (VERIFY)
    actor RxO as PHARMACY_STAFF (PACK/DISPATCH/DELIVER)

    Patient->>UI: Place refill order (Rx doc or callback)
    UI->>API: POST /pharmacy/orders
    API->>DB: Validate current Rx version (if attached), placed v1, courier_name=NULL, PharmacyFulfillmentLines
    Note over API,DB: Staging/prod returns 503 if partner.verified_fulfillment=false
    Patient--xAPI: POST /pharmacy/orders/{id}/advance-status
    API-->>Patient: 403 Forbidden (retired generic route)

    RxV->>API: POST /verify (expectedVersion=1, evidenceRef, optional short-supply qty)
    API-->>RxV: 403 if missing PHARMACY_VERIFY; 409 if Rx superseded or stock insufficient
    API->>DB: Reserve in pharmacy_inventory_ledger (0 <= reserved <= on_hand), v2 pharmacist_verified

    Note over Patient,API: Patient may cancel while placed or pharmacist_verified (releases reserved stock)
    RxO->>API: POST /pack (evidenceRef) -> v3 packed
    RxO->>API: POST /dispatch (re-checks Rx binding, courierName, evidenceRef) -> v4 out_for_delivery
    Patient--xAPI: POST /cancel after packed/dispatched -> 409 Conflict

    RxO->>API: POST /deliver (deliveryEventId, evidenceRef, deliveredPacks, uncertainReceipt)
    API->>Adapter: verify_delivery(...)
    Adapter-->>API: 503 in staging/prod (UnconfiguredLogisticsAdapter); test_fixture disabled outside local/test
    API->>DB: Dedupe deliveryEventId, deduct ledger on_hand & release reserved, v5 delivered + outbox

    alt Uncertain receipt
        Outbox->>DB: Hold balance update (PENDING_RECONCILIATION)
        Patient->>API: POST /confirm-receipt (lineId, receivedUnits)
        API->>DB: Resolve line + enqueue outbox event
    end
    Outbox->>DB: Atomic CAS applied_to_balance=true -> increment Medicine.pills_remaining ONCE (status/schedule unchanged)
    Note over API,DB: No fake Billing & Invoice document created without verified invoice_evidence_ref
```

## Key Defects Discovered & Fixed During Verification
1. **Idempotency ordering bug (caught by `test_pass5_verified_workflows.py`):** `_cas_booking` / `_cas_order` ran before `require_facility_assignment` and `check_idempotency`, causing idempotent retries to return `409 VERSION_CONFLICT` instead of `200 OK` cached replay and risking state disclosure. Fixed across all lab and pharmacy mutation functions (`auth -> idempotency -> version/state`).
2. **Alembic `0020` check-constraint naming-convention bug (caught by populated migration test):** `batch.drop_constraint("ck_diagnostic_bookings_diag_booking_valid_status")` got double-prefixed by SQLAlchemy naming convention and ran at `impl.flush()` outside the `try/except`. Fixed by inspecting `insp.get_check_constraints(...)`, checking SQL text for new enum values, and stripping the table prefix when dropping.
3. **ORM `server_default` parity (caught by `test_lifeline_pass3.py`):** Added `server_default` (`false()`/`true()`/`"1"`/`"0"`) on Pass 5 `NOT NULL` columns in `DiagnosticLab`, `DiagnosticBooking`, `PharmacyPartner`, `PharmacyOrder`, and `MedicalDocument` so raw pre-0020 inserts remain compatible.
4. **Module-level `settings.upload_dir` consistency (caught by `test_security_hardening.py`):** Kept `patient_family.py` using `settings.upload_dir` (matching `sec_client` fixture) and aligned `p5_env` in `test_pass5_verified_workflows.py`.
5. **Inventory script minimal projection:** Updated `backend/scripts/pass5_legacy_inventory.py` to use `func.count(Model.id)` instead of projecting unneeded columns.
6. **React Hook lint rules (caught by `expo lint`):** Replaced synchronous `loadQueue()` calls inside `useEffect` in `VerifiedStaffQueues.js` with cancellable promise chains.
7. **Account-switch state clearing:** Cleared `pharmacyOrders` and `diagnosticBookings` synchronously in `useAppData.js` `signOut()`.

## Verification Commands & Observed Results (Final Run)

| Command | Result |
|---|---|
| `cd backend && .venv/bin/alembic heads` | `0020_verified_care_workflows (head)` |
| `cd backend && .venv/bin/ruff check .` | `All checks passed!` |
| `cd backend && .venv/bin/mypy app` | `Success: no issues found in 95 source files` |
| `ENVIRONMENT=test REDIS_URL="" DATABASE_URL=sqlite:////tmp/hm-pass5-full/full.sqlite UPLOAD_DIR=/tmp/hm-pass5-full/uploads backend/.venv/bin/python -m pytest -q backend/tests` | **`601 passed, 16 warnings in 93.16s`** (1× Starlette `httpx2`, 14× `slowapi` Py 3.16, 1× Alembic `path_separator`) |
| `cd frontend && EXPO_NO_TELEMETRY=1 ./node_modules/.bin/expo lint --no-cache` | **`0 errors, 0 warnings`** |
| `cd frontend && node --test __tests__/apiClientCaching.test.mjs <all 22 pure tests in tests/*.test.mjs>` | **`92 passed, 0 failed, 0 skipped`** |
| `cd frontend && EXPO_NO_TELEMETRY=1 ./node_modules/.bin/expo export --platform web --output-dir /tmp/hm-pass5-export` | **Bundled 1687ms (3217 modules)** (temp dir deleted) |
| `git diff --check` | **Passed (exit 0, 0 whitespace/conflict issues)** |
| Hardcoded hex scan across edited UI files | `NO_HARDCODED_HEX` |
| `frontend/tests/frontendApiIntegration.test.mjs` | **NOT RUN** (requires live `:8019` backend; intentionally avoided touching live stack) |
| Disposable PostgreSQL/PostGIS row-lock & migration test | **BLOCKED** (Docker daemon/disposable PG unavailable in sandbox; shared port `55489` untouched) |
| Real-device / browser interactive E2E | **NOT RUN** (no authorized physical device or live `:8019` server used) |

## Migration, Feature Switches, Rollback & Legacy Review
- **Migration:** `0020_verified_care_workflows` is additive, SQLite + PG safe (`sa.inspect` + `op.batch_alter_table`), marks pre-existing `report_synced=true`, `stock_restocked=true`, and binary-less `Lab Report` / `Billing & Invoice` documents as `legacy_unverified=true` (`source_type='LEGACY_UNVERIFIED'`).
- **Feature Switches / Environment Gates:**
  - `DiagnosticLab.verified_fulfillment` and `PharmacyPartner.verified_fulfillment` default to `false`; `staging`/`production` reject creation with `503` until explicitly enabled by an operator.
  - `get_delivery_adapter()` returns `UnconfiguredLogisticsAdapter` (`503`) in `staging`/`production`; `TestFixtureDeliveryAdapter` refuses execution outside local/test.
  - Frontend `isRemoteEnabled()` gates real server flows; simulation controls and `DOCTOR_ORDERED_DEMO` are strictly restricted to `LOCAL` mode.
- **Rollback:** `downgrade()` in `0020` is intentionally a non-destructive no-op so clinical evidence history, security restrictions, and `legacy_unverified` flags are never dropped. Roll back application binaries behind `verified_fulfillment=false` if needed.
- **Legacy Inventory:** Run `cd backend && PYTHONPATH=. .venv/bin/python scripts/pass5_legacy_inventory.py` against a target DB (read-only aggregate counts only, zero PHI/IDs). Pre-existing ambiguous records require authorized human review before any remediation.
- **Known Limitations (Explicitly Disclosed):**
  - `workflow_events` is append-only in SQL application logic, **not** cryptographic WORM storage.
  - Lab upload + SHA-256 checksum confirms file integrity only, **not** an external clinical/pathologist digital signature (`clinical_signed=False`).
  - Operator assignment `credentialVerified` records manual onboarding evidence ref, **not** automated professional licensing/registry verification.
  - `en`/`hi`/`te` Pass 5 strings in `frontend/src/constants/i18n.js` require human translation review.
  - `advance_opd_queue` still allows patient advance in `development` (tracked separately from Pass 5).
  - External `AarogyaTwin_Global_contracts_v2.2.json` and BRD PDF were sandbox-inaccessible.

## Deployment Blockers & Go / No-Go Recommendation
- **Verified Lab Reports — Local Demo: GO · Staging/Production: NO-GO**
  - Blockers: (1) Disposable PostgreSQL/PostGIS migration + concurrency test (**Engineering/Infra**); (2) Object storage + KMS/WORM audit archive + clinical pathologist signing integration (**Platform/Clinical Ops**); (3) NABL partner onboarding + `verified_fulfillment=true` + credential checks (**Ops/Compliance**); (4) Human review of `hi`/`te` strings & legacy unverified reports (**Clinical/Product**); (5) Browser + physical iOS/Android E2E against staging (**QA**).
- **Verified Pharmacy Fulfillment — Local Demo: GO · Staging/Production: NO-GO**
  - Blockers: (1) Real logistics `DeliveryVerificationAdapter` + signed webhook verification (**Backend/Partner Vendor**); (2) Real payment/invoice gateway (`invoice_evidence_ref`) (**Finance/Platform**); (3) Disposable PostgreSQL/PostGIS row-level lock & concurrency test on `pharmacy_inventory_ledger` (**Engineering/Infra**); (4) Licensed pharmacist drug-registry/onboarding verification & `verified_fulfillment=true` (**Ops/Compliance**); (5) Browser + physical iOS/Android E2E + human translation review (**QA/Product**).
