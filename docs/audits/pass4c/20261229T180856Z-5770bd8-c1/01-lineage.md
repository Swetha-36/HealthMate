# 01 · Lineage, Source Completeness & Mode Determination

## 1. Live Baseline & Checksum Verification (`2026-12-29T18:08:56Z`)

| Check | Expected / Historical Reference | Observed in Pass 4C | Result |
|---|---|---|---|
| Repository root | `/Users/dineshwinpamarti/healthprojectbuild/HealthMate` | `/Users/dineshwinpamarti/healthprojectbuild/HealthMate` | `MATCH` |
| Branch / HEAD commit | `dineshwin` / `5770bd8` | `dineshwin` / `5770bd8` | `MATCH` |
| Working-tree delta (excl. `docs/audits/`) | `23` modified tracked + `33` untracked (`56` entries) | `23` modified tracked (`918+ / 470-` lines) + `33` untracked (`56` entries) | `MATCH` |
| Pass 4 external manifest (`/tmp/hm-pass4-meta/manifest.sha256`) | `414` entries, zero drift | `shasum -a 256 -c ... --quiet` exit `0` (`MANIFEST_OK`) | `MATCH` |
| `A4/10-findings-and-remediation.csv` SHA-256 | `1a0b077f43bc284c21c6a46cfde340294e9b0949094e4508c588aea7408a0dfe` | `1a0b077f43bc284c21c6a46cfde340294e9b0949094e4508c588aea7408a0dfe` | `MATCH` |
| Alembic source head (`backend/.venv/bin/alembic heads`) | `0017_lifeline_pass3_ops` | `0017_lifeline_pass3_ops (head)` | `MATCH` |
| Backend router files (`backend/app/routers/*.py`) | `18` routers (`+ __init__.py`) | `19` `.py` files (`18` router modules + `__init__.py`) | `VERIFIED` |
| `docs/audits/pass4b/` (remediated candidate `B`) | Required for Mode B | `No such file or directory` | **`MISSING (CT-000 OPEN)`** |
| `docs/audits/pass4c/` prior runs | None | Created new unique `20261229T180856Z-5770bd8-c1` | `CLEAN` |
| `V1` (`20261229T175306Z-5770bd8-v1/`) | Preserved unchanged | `6` files intact | `INTACT` |
| `V2` (`20261229T175657Z-5770bd8-v2/`) | Preserved unchanged | `6` files intact (`01-retest-plan.csv` quote fix documented in `IV-007`) | `INTACT` |

> **Important provenance limit:** Commit `5770bd8` does **not** identify this build. `23` modified tracked files and `33` untracked Pass 1–3 files remain uncommitted in the working tree. Even `/tmp/hm-pass4-meta/manifest.sha256` (`414` entries) proves zero drift relative to Pass 4 — it does **not** verify installed PostgreSQL schema, runtime grants, extra files outside the manifest allowlist, or any future checkout.

## 2. Application & Build Identity Snapshot

- **Frontend Expo identity (`frontend/app.json`, unchanged):**
  - `name`: `MediConnect` *(unresolved naming mismatch vs. HealthMate)*
  - `slug`: `mediconnect`
  - `version`: `1.0.0`
  - `android.package`: `com.mediconnect.patient`
  - `ios.bundleIdentifier`: **MISSING**
  - `extra.eas.projectId`: **MISSING**
  - Plugins include `expo-sharing`, `expo-secure-store`, `expo-camera` (`recordAudioAndroid: false`), `expo-notifications`, `expo-image-picker`.
- **Workspace mismatch (`provider-app/`):** All `7` `provider-app/src` subfolders are empty and no `package.json` exists, contradicting `provider-app/README.md` (`F-013`).
- **Backend packaging & containerization:**
  - `backend/requirements.txt`: loose `>=` lower-bound pins, no hashed `uv.lock`, no SBOM, unofficial `edge-tts` present (`F-014`).
  - `backend/Dockerfile`: runs as `root` (no `USER`), `CMD` omits `--no-access-log` (`F-027`).
  - `backend/docker-compose.yml`: dev stack using default ports `5432`/`6379` and omitting `lifeline-worker` (`F-027`).
  - `backend/ops/lifeline.compose.example.yml`: opt-in template on isolated ports `15432`/`18019`, `postgis/postgis:16-3.4`, `LIFELINE_PUSH: "0"`, `--no-access-log`, `lifeline-worker` (`replicas: 1`, `stop_grace_period: 30s`).
  - `backend/ops/lifeline-worker.service.example`: opt-in systemd unit with `SIGTERM`, `TimeoutStopSec=30`, `NoNewPrivileges=true`, `PrivateTmp=true`, `ProtectSystem=strict`, `ProtectHome=true`.

## 3. Working-Tree Files Outside `docs/audits/` (`56` Entries)

- **Modified tracked (`23`):** `backend/.env.example`, `backend/app/core/config.py`, `backend/app/main.py`, `backend/app/models/domain.py`, `backend/app/routers/ambulances.py`, `backend/app/routers/auth_patients.py`, `backend/app/routers/emergency.py`, `backend/app/schemas/auth.py`, `backend/app/schemas/emergency_ambulance.py`, `backend/app/services/emergency_service.py`, `frontend/app.json`, `frontend/package-lock.json`, `frontend/package.json`, `frontend/src/navigation/AppNavigator.js`, `frontend/src/screens/AmbulanceDashboardScreen.js`, `frontend/src/screens/EmergencyCardScreen.js`, `frontend/src/screens/HomeScreen.js`, `frontend/src/screens/HospitalDashboardScreen.js`, `frontend/src/screens/onboarding/FeaturesIntroScreen.js`, `frontend/src/screens/onboarding/SimpleOnboardingScreen.js`, `frontend/src/screens/services/EmergencyServicesScreen.js`, `frontend/src/services/ambulanceService.js`, `frontend/src/services/profileService.js`.
- **Untracked Pass 1–3 (`33`):** `backend/LIFELINE.md`, `backend/alembic/versions/0014_lifeline.py`–`0017_lifeline_pass3_ops.py`, `backend/app/models/lifeline.py`, `backend/app/routers/lifeline.py`, `backend/app/services/lifeline*.py` (`4` files), `backend/app/tasks/lifeline.py`, `backend/ops/lifeline-worker.service.example`, `backend/ops/lifeline.compose.example.yml`, `backend/scripts/lifeline_*.py` (`4` files), `backend/tests/test_lifeline*.py` (`2` files), `docs/lifeline/*.md` (`4` files), `frontend/src/features/lifeline/*.js` (`8` files), `frontend/tests/lifeline.test.mjs`.

## 4. `LF01–LF10`, `P3-01–P3-10` & `D01–D12` Separation (No 1:1 Equivalence)

| Series | Scope | Count | Latest Verified Status (Historical A4/V2 Basis) | Key Open Cross-Links |
|---|---|---|---|---|
| **`LF01`–`LF10`** | Emergency Lifeline user & staff screen workflows | `10` | `LF01, LF02, LF03, LF05, LF08, LF09, LF10`: local SQLite contract `PASS` (native `BLOCKED`); `LF04`: **`FAIL`** (`F-003`); `LF06`: **`PARTIAL`** (`F-005`, `F-018`); `LF07`: **`PARTIAL`** (`F-001`, `F-006`, `F-016`) | `LF01`/`LF09`: `F-022`; `LF02`: `F-023`; `LF04`: `F-008` |
| **`P3-01`–`P3-10`** | Pass 3 real-auth SQLite backend checks (`DEVICE_QA_MATRIX.md`) | `10` | `10/10` historical SQLite `PASS` (`E-005`, `IV-004`). **Important distinction:** `P3-08` tests Lifeline `/lifeline/card` ONLY — legacy SOS `/emergency/{id}` (`F-001`) remains **`FAIL`**! `P3-10` tests zero-ID aggregate `no-store` — facility scoping & `<5` suppression (`F-022`) remain **`FAIL`**! | PG/PostGIS concurrency & real deployments `BLOCKED` |
| **`D01`–`D12` (Android + iOS)** | Physical-device qualification matrix | `24` (`12×2`) | **`24/24 BLOCKED`** (`D03, D04, D06` JS helpers unit-tested; `D10` web viewport QA in Pass 2; `D07` local code **`FAIL`** via `F-008`). Web/simulator results do **not** satisfy native rows. | `F-008`, `F-014`, missing `ios.bundleIdentifier` & `extra.eas.projectId` |

### 4.1 Explicit `LF01–LF10` Reconciliation

| ID | Workflow Surface | Local Status | Native Android/iOS | Open Linked Findings / Hazards |
|---|---|---|---|---|
| `LF01` | Hub and radar | `PASS` (SQLite) | `BLOCKED` | `F-022`, `HZ-001` |
| `LF02` | Blood/SDP request | `PASS` (SQLite) | `BLOCKED` | `F-023`, `HZ-002` |
| `LF03` | Tracker and inter-bank transfers | `PASS` (SQLite) | `BLOCKED` | `HZ-003` (PG `ST-06` pending) |
| `LF04` | Donor onboarding | **`FAIL`** | `BLOCKED` | `F-003`, `F-008`, `HZ-004` |
| `LF05` | Alert and check-in | `PASS` (SQLite) | `BLOCKED` | `HZ-005` (live push/QR `D02`–`D08`) |
| `LF06` | Ambulance and ETA | **`PARTIAL`** | `BLOCKED` | `F-005`, `F-018`, `HZ-006` |
| `LF07` | Medical ID | **`PARTIAL`** | `BLOCKED` | `F-001`, `F-006`, `F-016`, `HZ-007` |
| `LF08` | Urgent stock search | `PASS` (SQLite) | `BLOCKED` | `HZ-008` |
| `LF09` | Hospital blood desk | `PASS` (SQLite) | `BLOCKED` | `F-022`, `HZ-009` |
| `LF10` | Pharmacy stock desk | `PASS` (SQLite) | `BLOCKED` | `HZ-010` (PG `ST-06` pending) |

### 4.2 Explicit `P3-01–P3-10` Reconciliation

| ID | Check (`DEVICE_QA_MATRIX.md`) | Historical SQLite Status | PG / Live Staging | Boundary Note |
|---|---|---|---|---|
| `P3-01` | Guest transport & retry idempotency | `PASS` (`E-005`/`IV-004`) | `BLOCKED` (`ST-06`) | Single `AmbulanceAssignment` on duplicate receipt |
| `P3-02` | Family permission grant & revoke | `PASS` (`E-005`/`IV-004`) | `BLOCKED` (`ST-07`) | `F-017` orphan dependent rows remain open |
| `P3-03` | Wrong-site bank desk isolation | `PASS` (`E-005`/`IV-004`) | `BLOCKED` (`ST-07`) | `desk_b` rejected `403` on `bank_a` case |
| `P3-04` | Blood proof ownership privacy | `PASS` (`E-005`/`IV-004`) | `BLOCKED` (`ST-07`) | Non-owner `403`; `F-023` EXIF strip open |
| `P3-05` | Donor accept → QR scan → donated & revoke | `PASS` (`E-005`/`IV-004`) | `BLOCKED` (`ST-06`/`ST-07`) | Revoked `lifeline_staff` returns `403` mid-session |
| `P3-06` | Pharmacy hold release ownership | `PASS` (`E-005`/`IV-004`) | `BLOCKED` (`ST-07`) | Unrelated user rejected `403` |
| `P3-07` | Pharmacy optimistic version lock | `PASS` (`E-005`/`IV-004`) | `BLOCKED` (`ST-06`) | Stale `version` returns `409`; concurrent PG pending |
| `P3-08` | Medical ID QR role gating | `PASS` (`E-005`/`IV-004`) | `BLOCKED` (`ST-07`) | `/lifeline/card` ONLY — legacy SOS `F-001` remains `FAIL` |
| `P3-09` | Minimal ops health probe | `PASS` (`E-005`/`IV-004`) | `BLOCKED` (`ST-12`) | `4` non-PHI keys + `Cache-Control: no-store` |
| `P3-10` | Admin-only ops metrics & leak check | `PASS` (`E-005`/`IV-004`) | `BLOCKED` (`ST-07`/`ST-12`) | Zero IDs + `no-store`; site scope & `<5` suppression `F-022` `FAIL` |

## 5. Return Memo to Pass 4B Engineering (Mode B Entry Checklist)

Pass 4C remains in **Mode A** until ALL items below are supplied under a single unambiguous `docs/audits/pass4b/<RUN>/` directory:

1. `00-baseline.md` & `02-remediation.csv` covering `CT-000` + `F-001`–`F-028` (preserving all parent IDs, with child rows where obligations split, before/after paths, and migration IDs such as `0018_*` for `F-006`).
2. `06-candidate-manifest.sha256` covering allowlisted tracked + untracked source files (no path traversal, no secrets/DBs/uploads/caches) matching the live checkout **100%**, plus detection of extra relevant files.
3. `07-verifier-handoff.md` & `08-provisional-gates.md` listing commit, manifest checksum, build IDs, migration heads, redacted config profile names (no values), environment owner, and candidate date.
4. A **fresh independent read-only Pass 4B verification run** strictly **post-dating** the frozen candidate manifest and verifying Wave A–D code corrections, full backend/frontend suites, `frontendApiIntegration.test.mjs` against an isolated target (or explicit blocker), and all P0 safety prerequisites (`F-001`–`F-005`).
5. Explicit written owner decisions for unblocked human items (`F-003` MO policy, `F-013` `provider-app/` fate, `app.json` identity, `F-015` CSO protocol, `F-020`/`F-021`/`F-024`/`F-025`/`F-026` legal/DPO/counsel records).

*Do not copy the baseline as a fake `pass4b` candidate, do not rename `pass4b-retest/`, and do not combine unrelated checkouts.*
