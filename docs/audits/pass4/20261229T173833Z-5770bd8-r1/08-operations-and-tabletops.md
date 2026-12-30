# 08 · Pass 3 Integration Assurance, Operations & Written Tabletops

## 1. Operational Subsystem Review

| Subsystem | Observed Implementation | Verification Evidence | Gap / Operational Risk |
|---|---|---|---|
| **Worker & durable delivery** | DB-backed singleton lease in `lifeline_worker_state` (`tasks/lifeline.py`), `tick()` decoupled from `LIFELINE_PUSH`, bounded batches (`50`), DB locks released during HTTP, `follow_redirects=False`, `429 Retry-After` + jittered backoff, `401`/`403`/redirect fast-fail, `DecryptError` isolation, `device_updated_at` check on `DeviceNotRegistered`, `SIGTERM`/`SIGINT` release. | `E-006` (isolated SQLite + `MockTransport`) | **Not yet proven on PostgreSQL** (`FOR UPDATE` concurrency). Distinguishes provider **ticket** → **receipt** → (unobserved) handset delivery → (unobserved) user acknowledgement. If `LIFELINE_PUSH=0` or worker stalls, missed alerts depend on human polling (`Incoming` every 15s while app active) and desk monitoring. |
| **Notification routing & coexistence** | `notificationHelpers.js` strictly allowlists `screen: "Lifeline"` and ignores `MEDICINE_REMINDER`/`APPOINTMENT_REMINDER`; `LifelineNotificationBridge` uses separate Android channel `lifeline-alerts`, 15s deduper, patient-role check, and clears state on logout; does **not** replace global `Notifications.setNotificationHandler`. | `E-008` (pure JS unit tests only) | **Native OS behavior `BLOCKED`** (`D03`–`D07`). `MedicineReminderController` / `notificationService.js` put drug **names & dosages** on locked screens. `POST /auth/logout` does **not** revoke donor push tokens server-side (`F-008`). `expo-constants` is transitive only (`F-014`). |
| **Masked calling bridge** | `lifeline_bridge.py`: typed `BridgeProvider`, HTTPS + host allowlist, `follow_redirects=False`, 5s timeout, 30s DB idempotency (`ACCEPTED_BY_GATEWAY`, never `CONNECTED`), HMAC-SHA256 + `±300s` replay guard, monotonic transitions. | `E-007` (isolated SQLite + `MockTransport`) | Live vendor unselected/unconfigured. **Note:** `is_bridge_url_valid` accepts *any* HTTPS host when `LIFELINE_BRIDGE_ALLOWED_HOSTS` is blank (`F-018`) — staging/prod must require an explicit non-empty allowlist! Also verify how an anonymous guest caller receives a return callback without making dispatch depend on callbacks. |
| **Monitoring & metrics** | `GET /lifeline/ops/health` (minimal 4-key probe, `no-store`); `GET /lifeline/ops/metrics` (`HOSPITAL_ADMIN` only, aggregate counts, `no-store`); `scripts/lifeline_preflight.py` (`0/1/2` exit codes); `scripts/lifeline_worker_ops.py`. | `E-005`, `E-009` | Metrics return **instantaneous counts**, not windowed rates (`>5 in 15m` thresholds in `WORKER_AND_OPS.md` cannot be evaluated from one point-in-time snapshot without a Prometheus/time-series scraper!). No k-anonymity suppression at low pilot volumes (`F-022`). No alerting pipeline connected. |
| **Recovery & rollback** | Additive `0017` preserves prior schema compatibility for app rollback; `lifeline_worker_ops --recover` clears expired leases; `--requeue-exhausted` is bounded (`<=200`). | `E-004` (SQLite round-trip) | **No live rollback drill, no PostgreSQL backup/restore proof, no documented RPO/RTO**, and no automated purge/retention jobs (`F-024`). `backend/Dockerfile` runs as root without `--no-access-log`, and `docker-compose.yml` omits `lifeline-worker` (`F-027`). |
| **Third-party build chain** | `frontend/package-lock.json` exists; `backend/requirements.txt` uses unpinned `>=` lower bounds (`F-014`). `frontend/app.json` remains `MediConnect` / `com.mediconnect.patient` with no `ios.bundleIdentifier` or `extra.eas.projectId`. | `E-010`, `E-011` | Zero SBOM, zero signed provenance, zero automated advisory gate in CI inspected. |

## 2. Written Tabletop Reviews *(Reviewed as Written Scenarios — **NOT** Live Drills)*

*Guided by WHO Patient Safety Incident Reporting & Learning Systems (2020, ISBN 978-92-4-001033-8). Every scenario below is status: **Reviewed (Written Tabletop — NOT Conducted Live)**.*

### TT-01 · Stale Lifeline Worker During an Unacknowledged Critical Blood SOS
- **Detection signal:** `GET /lifeline/ops/health` returns `workerStale: true` (`workerAgeSec > 45s`); `oldestPendingCaseAgeSec` rises past 180s.
- **Decision owner:** Platform On-Call + Hospital Blood Desk Lead.
- **Immediate patient-safety fallback:** Blood Desk coordinates directly with registered voluntary donor lists, hospital inventory, and neighboring blood banks via phone; never wait solely on automated push expansion.
- **Containment & evidence:** Verify old worker PID exited before running `lifeline_worker_ops --recover`; preserve `lifeline_worker_state.last_error_code` and `audit_logs` without patient payloads.
- **Notification assessment:** Operational incident; assess CERT-In 6h reporting **only** if caused by cyber attack/availability disruption (Annexure I); clinical safety review if delay harmed a patient.
- **Recovery check:** Restart single worker, confirm `workerStale: false` and `expiredHoldLagCount == 0`, review requeue batch before running `--requeue-exhausted`.

### TT-02 · Withdrawn Family Grant While Clinical View Remains Open
- **Detection signal:** Subsequent API mutation/read returns `403` via `resolve_patient_access` or `members()`.
- **Decision owner:** Privacy Lead / Patient Support.
- **Immediate fallback & containment:** Instruct user to refresh/sign out; note **current gaps**: cached client UI state and open WebSocket rooms are not forcibly terminated (`F-002`, `F-017`).
- **Evidence:** Preserve `FAMILY_PERMISSION_UPDATED` / `FAMILY_MEMBER_REMOVED` audit entries (actor role, timestamp, action).
- **Notification assessment:** Assess unauthorized-disclosure impact if stale screen showed sensitive records post-withdrawal; separate DPDP breach assessment (post-May 2027) and CERT-In evaluation if unauthorized access occurred.

### TT-03 · Misdirected or Generic Notification on a Shared Device
- **Detection signal:** User reports seeing another household member's medicine reminder or Lifeline prompt after account switch.
- **Decision owner:** Mobile Engineering Lead + Privacy Lead.
- **Immediate fallback & containment:** Pause donor opt-in manually, revoke JWT, sign out, clear app storage; note **current gaps**: logout does not clear donor push token server-side (`F-008`) and `MedicineReminderController` displays drug names on locked screens.
- **Evidence:** Sanitized notification type + timestamp only (no drug names, tokens, or screenshots of real data).
- **Notification assessment:** Potential data-leak/unauthorized disclosure under SPDI / DPDP / CERT-In Category 9 (if systemic server mix-up).

### TT-04 · Double-Booked Ambulance or Missing GPS Telemetry
- **Detection signal:** `POST /ambulances/assignments/{id}/accept` returns `409`; `staleRideTrackingCount >= 1` (`>120s` old GPS).
- **Decision owner:** Ambulance Dispatch Lead.
- **Immediate fallback & containment:** Dispatch backup staffed vehicle manually; caller told to dial `108`/`112` for immediate danger. Note **current bug `F-005`**: cancelling an SOS currently leaves `AmbulanceAssignment` active and falsely blocks the crew!
- **Evidence:** `emergency_request` audit log timestamps + crew assignment state counts (no raw GPS in incident summary).
- **Recovery check:** Fix `F-005` before pilot; verify reassignment clears stale assignments cleanly.

### TT-05 · Pharmacy Physical Stock Discrepancy During an Active 10-Minute Hold
- **Detection signal:** `POST /stock/count` sets `lot.blocked = true` (quarantined) when counted stock `<` active holds, or version conflict `409`.
- **Decision owner:** Responsible Pharmacist (partner pharmacy).
- **Immediate fallback & containment:** Pharmacist contacts patient via approved desk channel (not guessing availability), confirms alternative store, and releases hold (`POST /holds/{id}/release`). App never charges or authorizes dispensing.
- **Evidence:** `QUARANTINE` / `STOCK_COUNT` / `HOLD` / `RELEASE` audit trail with batch & version numbers.

### TT-06 · Unacknowledged Critical Newborn Screening Flag (e.g., CCHD SpO₂ <90% or Pale Stool #1–#3)
- **Detection signal:** `EMERGENCY_RED_FLAG` or `SCREEN_POSITIVE_PRIORITY` record with `followup_deadline_at` passed and no pediatrician acknowledgement in `DoctorDashboardScreen` (`NBS Alerts`).
- **Decision owner:** Clinical Safety Officer / Linked Pediatrician / Hospital NICU Lead.
- **Immediate fallback & containment:** Parent screen displays emergency 24/7 Allopathy ER / NICU escalation banner and disclaimer (`"Preliminary screening flag — not a final diagnosis"`). **Gap:** Backend sets `doctor_alerted = True` via an in-app `Notification` row **with no external SMS/phone/escalation timer** if the pediatrician is offline (`F-028`)!
- **Evidence:** Record timestamps, `status`, escalation actions, and clinician clearance note (no baby name in external reports).
- **Post-incident learning:** Review under WHO 2020 non-punitive learning process before any newborn pilot.
