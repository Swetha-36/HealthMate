# 04 · Regressions, Cross-Check & ID-Linked Return Tickets

## 1. Discrepancies vs. Developer Claims & Candidate Status
- **Missing candidate handoff:** No `docs/audits/pass4b/` implementation directory, `02-remediation.csv`, or `06-candidate-manifest.sha256` exists. The working tree matches the Pass 4 baseline manifest (`PASS4_MANIFEST_MATCH=OK`, 414/414 files).
- **No developer Pass 4B claim could be verified as remediated:** Every single finding (`F-001`–`F-028`) remains **`OPEN`** (`22 FAIL`, `1 PARTIAL` `F-019`, `5 BLOCKED` `F-020, F-024, F-025, F-026, F-028`, **`0` closed or engineering verified**).
- **Adjacent regression confirmed:** Pass 3 added double-assignment locking in `ambulances.py:243`, which works correctly inside isolated tests — **but** because legacy `emergency.py:374` (`F-005`) leaves `AmbulanceAssignment` in `"Assigned"` after SOS cancellation, cancelling a legacy SOS now deadlocks that ambulance crew on subsequent `accept` calls (`409`).
- **Additional nuance on `F-022` probe:** In `IV-003`, `bank_v2` admin received HTTP `200` on global `GET /lifeline/ops/metrics` (confirming lack of facility scoping). `oldestPendingCaseAgeSec > 0` printed `False` solely because `case_v1.opened` used current timestamp (`elapsed < 1s`); zero site filtering or `<5` count suppression exists in `lifeline_ops.py`.
- **Skipped / excluded checks:** `frontend/tests/frontendApiIntegration.test.mjs` excluded (requires live loopback `:8019` blocked in sandbox). Zero backend tests skipped (`57/57` ran). `15` backend warnings match baseline (`1×` Starlette `httpx2`, `13×` `slowapi` Py 3.16, `1×` Alembic `path_separator`).

## 2. `LF01–LF10`, `P3-01–P3-10` & `D01–D12` Cross-Check
- **`LF01`–`LF10`:** Code unchanged since Pass 4; active defects confirmed on `LF04` (`F-003`), `LF06` (`F-005`, `F-018`), `LF07` (`F-001`, `F-006`, `F-016`), `LF02` (`F-023`), and `LF01`/`LF09` (`F-022`).
- **`P3-01`–`P3-10`:** Reproduced cleanly inside `57/57` isolated SQLite backend suite (`IV-004`). Note `P3-08` covers Lifeline `/card` only — legacy SOS `F-001` remains open.
- **`D01`–`D12` (Android + iOS):** All 24 OS-specific cells remain **`BLOCKED`** (no signed native builds, `extra.eas.projectId`, `ios.bundleIdentifier`, or physical hardware). Pass 2 web QA does **not** carry over as native qualification.

## 3. Verbatim Behavioral Harness Output (`IV-003`)
```text
F-001_STAFF_QR_EXPOSED: 200 True
F-004_ALL3_PATIENT_ADVANCE: 200 200 200
F-016_SOS_TOKEN_AFTER_MED_SHRINK: 200 True
F-005_CANCEL: 200 amb= Available asg= Assigned
F-002_WS_AFTER_CANCEL: True
F-006_ORM_DEFAULT: True
F-011_NULL_HOSP_ACCEPT: 200 TERMINAL_REJECT: 200
F-009_UNREDACTED_COUNT: 5 OF 5
F-010_UNAUTH_MAP_PHOTO: 503
F-015_REJECT_BG22_WT8: True True
F-018_BLANK_ALLOWLIST_HTTPS: True
F-019_UNAUTH_NBS_PROVIDERS: 200
F-017_DISK_KEPT: True ORPHAN_DEP_KEPT: True
F-022_CROSS_SITE_METRICS: 200 oldestPendingAgeSec>0? False
F-023_EXIF_MARKER_RETAINED: True
```

## 4. Return Tickets (`RT-001`–`RT-028` + Candidate Handoff)

| Return Ticket | Linked Finding | Priority | Safe Retest Assertion Required on Next Frozen Candidate |
|---|---|---|---|
| **RT-000** | Missing Candidate | P0 | `docs/audits/pass4b/<RUN>/` exists with `06-candidate-manifest.sha256` matching checkout 100% |
| **RT-001** | `F-001` | P0 | Staff `GET /emergency/{id}` & list return `emergencyQrToken=null` and `consentAuthorizedMedical=null` until verified `/qr-access` |
| **RT-002** | `F-002` | P0 | `WS /ws/ambulances/{id}` closes `1008` for cancelled/arrived/reassigned incidents & drops open subscribers |
| **RT-003** | `F-003` | P0 | No conflicting `45kg/90d/14d` auto-clearance defaults; MO-approved or bank-entered review date tested |
| **RT-004** | `F-004` | P0 | `PATIENT POST` to pharmacy, diagnostics, & OPD advance routes all return `403` with unchanged DB |
| **RT-005** | `F-005` | P0 | Cancel SOS sets active `AmbulanceAssignment` `Cancelled`; crew accepts next valid SOS (`200`) |
| **RT-006** | `F-006` | P1 | Fresh ORM row, fallback profile, & dependent creation all default `qr_consent_granted=False` |
| **RT-007** | `F-007` | P1 | External AI/TTS OFF by default; `MockTransport` confirms zero egress; no plaintext MP3 cache |
| **RT-008** | `F-008` | P1 | Logout clears `lifeline_donors.device` & user `AsyncStorage` keys while preserving guest receipts |
| **RT-009** | `F-009` | P1 | `_redact_path` strips canary IDs across all 18 routers (`0` unredacted) |
| **RT-010** | `F-010` | P1 | Unauth `/maps/place-photo` returns `401`; redirects refused; `/medmini/chat` enforces `429` |
| **RT-011** | `F-011` | P1 | Accept with `amb.hospital_id=None` returns `403`; reject/readiness on terminal SOS returns `409` |
| **RT-012** | `F-012` | P1 | Fake local SMTP sink receives reset token; unconfigured mode displays honest disabled state |
| **RT-013** | `F-013` | P2 | `provider-app/README.md` accurately describes empty roadmap placeholder |
| **RT-014** | `F-014` | P1 | Hashed `uv.lock`, direct `expo-constants`, `edge-tts` resolved, versioned SBOM & advisory report |
| **RT-015** | `F-015` | P1 | `BG=22 mg/dL` & pediatric weights route safely to clinician/ER guidance (no silent `422` dismissal) |
| **RT-016** | `F-016` | P1 | Shrinking `medicineIds` clears `EmergencyRequest.emergency_qr_token` atomically |
| **RT-017** | `F-017` | P1 | Soft-delete doc & removed family dependent follow policy-gated disposal (no orphan leak) |
| **RT-018** | `F-018` | P1 | `is_bridge_url_valid` & preflight fail closed when allowlist blank with bridge URL set |
| **RT-019** | `F-019` | P2 | Unauth `GET /newborn-screening/providers` exposes zero personal clinician contact fields |
| **RT-020** | `F-020` | P1 | Age-aware guardian consent records & legal sign-off supplied |
| **RT-021** | `F-021` | P1 | Versioned notices + export/correction/erasure-review/nomination/grievance synthetic E2E |
| **RT-022** | `F-022` | P2 | `bank_v2` admin cannot observe `bank_v1` counts; counts `<5` suppressed; windowed rates emitted |
| **RT-023** | `F-023` | P2 | Synthetic JPEG with APP1 `Exif` marker stores zero `Exif` bytes in encrypted proof |
| **RT-024** | `F-024` | P1 | Dry-run disposition policy + legal holds + timed encrypted PostgreSQL restore report |
| **RT-025** | `F-025` | P1 | CERT-In PoC roster, 6h playbook, NTP sync & 180d India log evidence |
| **RT-026** | `F-026` | P1 | Signed CDSCO MDR-2017 SaMD & Telemedicine 2020 AI counsel decision pack |
| **RT-027** | `F-027` | P2 | Non-root `Dockerfile`, `--no-access-log`, dev-only compose label, PG runtime-role check |
| **RT-028** | `F-028` | P1 | Fake-clock overdue critical NBS flag escalates to backup role & survives restart |
