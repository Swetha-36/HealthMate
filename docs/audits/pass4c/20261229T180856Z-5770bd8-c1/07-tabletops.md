# 07 · Six Written Operational Tabletop Briefs *(NOT Observed Live Exercises)*

> **Status:** **Written scenarios prepared for future facilitated exercises (`Mode A`).** Zero live drills have been conducted. **Never** call `108` or `112`, send real push notifications, dispatch vehicles, or use real patient data during any tabletop or drill. Guided by **WHO Patient Safety Incident Reporting & Learning Systems (Sep 2020, ISBN `978-92-4-001033-8`)**. Clinical disposition and exact response SLA targets remain **pending approved protocols**.

| ID | Scenario | Written Brief Status | Observed Exercise? | Linked Tickets / Hazards |
|---|---|---|---|---|
| `TT-01` | Missed donor notifications / stale worker during critical blood SOS | Written & reconciled | **NO (`NOT RUN`)** | `HZ-001`, `HZ-002`, `F-022`, `F-025` |
| `TT-02` | Withdrawal of family permission while clinical view remains open | Written & reconciled | **NO (`NOT RUN`)** | `HZ-007`, `F-002`, `F-017`, `P3-02` |
| `TT-03` | Shared handset alert / account switch leaking prior session cue | Written & reconciled | **NO (`NOT RUN`)** | `HZ-007`, `HZ-011`, `HZ-019`, `F-008`, `D06`, `D07` |
| `TT-04` | Cancelled ambulance followed by another assignment / crew reuse | Written & reconciled | **NO (`NOT RUN`)** | `HZ-006`, `F-005`, `F-011`, `ST-06`, `D11` |
| `TT-05` | Pharmacy physical stock discrepancy during active 10-min hold | Written & reconciled | **NO (`NOT RUN`)** | `HZ-008`, `HZ-010`, `F-004`, `P3-07`, `ST-06` |
| `TT-06` | Overdue critical newborn screening acknowledgement | Written & reconciled | **NO (`NOT RUN`)** | `HZ-013`, `F-020`, `F-028` |

---

### `TT-01` · Missed Donor Notifications (Stale Worker / `LIFELINE_PUSH=0` / Exhausted Queue)
- **Step owners:** (1) Detection — Platform On-Call (`APR-03`); (2) Patient-safety coordination — Hospital Blood Desk Officer (`APR-10`); (3) Escalation — Blood-Centre MO (`APR-10`) & Incident Lead; (4) Recovery — Platform On-Call; (5) Return-to-service — Medical Director / Blood-Centre MO + SRE Lead.
- **Detection & escalation evidence:** `GET /lifeline/ops/health` (`workerStale: true`), `ops/metrics` (`oldestPendingCaseAgeSec`, `exhaustedCount`, `expiredHoldLagCount`) — note `F-022`: current endpoint lacks windowed rates & site scope! Capture sanitized UTC timeline and `lifeline_worker_state.last_error_code` (zero PHI).
- **Manual fallback:** Blood Desk immediately sources blood via licensed bank inventory, neighbouring blood centres, and direct voluntary donor phone tree; never wait solely on automated push expansion.
- **Containment & recovery:** Confirm old worker PID exited before `lifeline_worker_ops --recover`. Fix root cause before `--requeue-exhausted --limit 50`. Assess CERT-In 6h trigger **only** if caused by cyber/availability incident (`F-025`).
- **Return-to-service decision:** Signed check confirming `workerStale: false`, `expiredHoldLagCount == 0`, active pending cases manually accounted for, and clinical review closed.

### `TT-02` · Withdrawal of Family Permission While Clinical View Remains Open
- **Step owners:** (1) Trigger — Grantor patient; (2) Enforcement — Backend RBAC (`resolve_patient_access`); (3) Support triage — Privacy Lead / DPO (`APR-06`); (4) Containment — Mobile/Backend Lead; (5) Closure — DPO + Legal Counsel (`APR-07`).
- **Detection & escalation evidence:** `FAMILY_PERMISSION_UPDATED` / `FAMILY_MEMBER_REMOVED` audit log entries + subsequent `403` responses (no patient payload exported). **Current known gaps:** cached UI screen state, active WS telemetry rooms (`F-002`), and orphan dependent `Patient`/document rows (`F-017`).
- **Manual fallback:** Support directs revoked user to refresh/sign out immediately; DPO reviews potential post-withdrawal view exposure under SPDI / DPDP breach criteria (separate clocks from CERT-In).
- **Return-to-service decision:** Verify `403` on revoked session, document whether cached/WS data was exposed, and track disposition of dependent records under approved retention policy (`F-017`, `F-024`).

### `TT-03` · Shared Handset Alert & Account Switch
- **Step owners:** (1) Reporter — Household member / patient; (2) Immediate containment — Mobile Lead & Support; (3) Server revocation — Backend Lead (`APR-04`); (4) Privacy assessment — DPO (`APR-06`); (5) Return-to-service — Mobile Lead + CSO (`APR-09`).
- **Detection & escalation evidence:** Sanitized notification category (`LIFELINE` vs `MEDICINE_REMINDER`) + UTC timestamp + OS class only — **no** drug names, tokens, or real-data screenshots. **Current known gaps (`F-008`):** `POST /auth/logout` does **not** clear `lifeline_donors.device`, `AsyncStorage` stores plaintext PHI, and `MedicineReminderController` displays drug names on locked screens.
- **Manual fallback:** Pause donor opt-in manually, revoke active JWT, sign out, clear app data; advise household on OS notification privacy settings.
- **Return-to-service decision:** Confirm server-side token clearing & local wipe (`D07`, `F-008`) before permitting shared-device pilot enrollment.

### `TT-04` · Cancelled Ambulance Followed by Another Assignment (Crew Reuse)
- **Step owners:** (1) Caller cancels or dispatcher closes SOS; (2) Dispatch verification — Ambulance Dispatch Lead (`APR-12`); (3) Technical triage — Platform/Backend Lead; (4) Alternate care — Backup vehicle dispatcher; (5) Return-to-service — Dispatch Lead + Medical Director (`APR-08`).
- **Detection & escalation evidence:** `POST /ambulances/assignments/{id}/accept` returning `409` or `staleRideTrackingCount >= 1` (`>120s`). **Confirmed Pass 4/V2 defect (`F-005`):** cancelling legacy SOS leaves `AmbulanceAssignment="Assigned"`, deadlocking that crew against the next SOS! Also `F-002` WS leak on cancelled rides.
- **Manual fallback:** Dispatch backup staffed ambulance via phone/radio; advise caller to dial `108`/`112` for immediate danger (do **not** dial during drill!).
- **Return-to-service decision:** Only after `F-005` & `F-002` pass PostgreSQL concurrent cancellation→reassignment (`ST-06`) and physical GPS handoff (`D11`).

### `TT-05` · Pharmacy Physical Stock Discrepancy During an Active 10-Minute Hold
- **Step owners:** (1) Discovery — Responsible Pharmacist (`APR-11`); (2) System update — `POST /stock/count` (`lot.blocked=true` quarantine / `409` version check); (3) Patient outreach — Pharmacy desk; (4) Alternate sourcing — Nearby verified store; (5) Return-to-service — Responsible Pharmacist.
- **Detection & escalation evidence:** `QUARANTINE`, `STOCK_COUNT`, `HOLD`, and `RELEASE` audit rows with lot version numbers and batch ID (no patient name/Rx image). Note: app never charges money or guarantees dispensing.
- **Manual fallback:** Pharmacist directly informs patient before travel, releases active hold (`POST /holds/{id}/release`), directs to verified alternative stock, and checks physical batch/expiry/recall status.
- **Return-to-service decision:** Unblock lot only after verified physical recount + expiry/recall check attested by Responsible Pharmacist.

### `TT-06` · Overdue Critical Newborn Screening Acknowledgement
- **Step owners:** (1) Trigger — `EMERGENCY_RED_FLAG` or `SCREEN_POSITIVE_PRIORITY` (e.g., CCHD SpO₂ `<90%`, BG `<20 mg/dL`, pale stool `#1`–`#3`); (2) Primary clinician — Linked Pediatrician (`APR-13`); (3) Timed backup — Neonatology / NICU Desk *(missing in code: `F-028`)*; (4) Family guidance — Parent UI 24/7 ER/NICU banner; (5) Governance review — CSO (`APR-09`) + Medical Director (`APR-08`).
- **Detection & escalation evidence:** `followup_deadline_at` elapsed with zero clinician acknowledgement in `DoctorDashboardScreen` (`NBS Alerts`). **Critical gap (`F-028`):** `doctor_alerted=True` inserts a DB row only — zero SMS/phone/on-call timer!
- **Manual fallback:** Parent directed immediately to 24/7 Allopathy ER / NICU with calm preliminary disclaimer (*"Preliminary screening flag — not a final diagnosis"*); desk phone escalation executed per site SOP.
- **Return-to-service decision:** Confirm durable external escalation, retry/restart recovery, clinician acknowledgement log, and signed Neonatology/CSO protocol (`CD-013`–`CD-016`, `F-028`).
