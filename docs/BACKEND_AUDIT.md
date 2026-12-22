# HealthMate / MediConnect — Backend Audit (Phase 1)

**Audit Scope:** Full inspection of `backend/` (Python FastAPI), `frontend/` (React Native + Expo), `docs/`, Alembic migrations, authentication/RBAC, data persistence, and existing test suites.  
**Repository Branch:** `suma`  
**Stack Status:** FastAPI + PostgreSQL/PostGIS + SQLAlchemy + Alembic + PyJWT + bcrypt + AES-GCM + Redis/Celery + FastAPI WebSockets + React Native/Expo (`~58.x`). **Supabase is not used anywhere in this repository**, so all work extends the existing FastAPI + PostgreSQL/PostGIS architecture cleanly without introducing a competing auth or database system.

---

## 1. Executive Summary of Actual Repository State

HealthMate is already cleanly split into two top-level applications:
- `backend/`: A working FastAPI backend with **18 SQLAlchemy ORM tables** (`backend/app/models/domain.py`), initial Alembic migration (`backend/alembic/versions/0001_initial_postgis.py`), 6 REST routers (`auth_patients`, `hospitals`, `doctors_appointments`, `maps`, `emergency`, `ambulances`), 3 authenticated WebSocket channels (`ws_emergency_tracking`, `ws_ambulance_telemetry`, `ws_hospital_dispatch`), rate limiting (`slowapi`), AES-256-GCM medical QR payload encryption (`backend/app/core/security.py`), and Celery SOS escalation scaffolding (`backend/app/tasks/celery_app.py`).
- `frontend/`: A multi-module React Native + Expo application serving Patient, Doctor, Hospital Admin, and Ambulance Staff portals. However, **`frontend/src/services/apiClient.js` defaults `DATA_SOURCE_MODE = 'LOCAL'`** (with a legacy fallback `API_BASE_URL` pointing at `http://localhost:4000/api/v1` instead of FastAPI port `8000`), and several Patient/Family modules persist **only to device `AsyncStorage`** (`medicineService.js`, `medicineReminderService.js`, `documentService.js`, `familyService.js`, `notificationService.js`, `profileService.js`).

### Observed Baseline Check & Test Results
| Check | Command / Target | Observed Result | Scope & Environment Notes |
| --- | --- | --- | --- |
| **Backend API Pytest Suite** | `backend/.venv/Scripts/pytest.exe -v` | **5 passed, 5 warnings** (`45.84s`) | Covers health/idempotent seeding, SQLite migration idempotency, RBAC + hospitals/beds/equipment/doctors/appointments, Google Maps proxy error/separation checks, SOS encryption/QR/escalation + WebSockets. Runs via `app.dependency_overrides[get_db]` against ephemeral SQLite DBs (PostGIS spatial branches are bypassed in SQLite). |
| **Alembic Offline Migration** | `backend/.venv/Scripts/alembic.exe upgrade head --sql` | **Passed cleanly** (`0001_initial_postgis`) | Verified PostgreSQL + PostGIS DDL SQL emission offline; no local PostgreSQL/Redis daemon was started during Phase 1 audit. |
| **Frontend Unit & Regression Suite** | `node --test` across `frontend/tests/*.test.mjs` | **23 passed, 0 failed** (`0` skipped) | Covers `doseOverview.test.mjs`, `frontendApiIntegration.test.mjs`, `medminiGuides.test.mjs`, `medminiRegression.test.mjs`, `medminiSpeech.test.mjs`, `palettes.test.mjs`. |
| **Frontend Linter** | `.\node_modules\.bin\eslint.cmd src App.js --quiet` (from `frontend/`) | **Passed (`ESLINT_EXIT=0`)** | Zero lint errors across `frontend/src/` and `frontend/App.js`. (`npx expo lint` timed out earlier inside OneDrive directory scanning, so targeted ESLint was used.) |

---

## 2. Critical & High-Priority Backend / Integration Gaps

### 2.1 Unpersisted Clinical & Family Modules (`AsyncStorage`-Only on Frontend)
The backend currently has **no database tables or REST endpoints** for core Patient & Family workflows:
1. **Medicines & Prescriptions (`medicineService.js`)**: `getAllMedicines()` attempts `GET /medicines` in `REMOTE` mode (endpoint does not exist), while `addMedicine`, `updateMedicine`, and discontinue flows write only to `AsyncStorage`.
2. **Medication Reminders & Dose Intake Logs (`medicineReminderService.js`)**: Reminders, snooze state, reminder preferences (`soundEnabled`, `tone`, `vibrationPattern`, `snoozeMinutes`), and intake history (`Taken`, `Skipped`, `Snoozed`, `Missed`) exist only on-device.
3. **Medical Documents / Health Records (`documentService.js`)**: `getDocuments()` queries non-existent `GET /medical-documents`; `addDocument` stores local file URIs via `expo-file-system` + `AsyncStorage`. Backend lacks authenticated multipart upload/download & metadata endpoints.
4. **Family Hub & Consent-Based Access (`familyService.js`)**: Family profiles, caregiver links, and granular permissions (`canViewMedicines`, `canManageSchedules`, `canViewRecords`, `canReceiveMissedDoseAlerts`, etc.) exist solely in `AsyncStorage`.
5. **Notification Synchronization & Preferences (`notificationService.js`)**: Backend exposes `GET /notifications`, `PUT /notifications/{id}/read`, and `POST /notifications/read-all`, yet `notificationService.js` reads/writes exclusively to `AsyncStorage` even when `REMOTE` mode is active, and there is no server persistence for notification preferences.
6. **Emergency Consent Card Persistence (`profileService.js`)**: Backend implements `PUT /patients/me/emergency-consent`, but `profileService.updateEmergencyCardSettings()` writes only to `AsyncStorage`.

### 2.2 Authentication, Token Lifecycle & RBAC Hardening
1. **No Logout / Token Revocation**: `POST /auth/logout` does not exist and JWT payloads do not check a revocation list (`jti` / `revoked_tokens` table / Redis blocklist). Client-side `clearBackendToken()` only clears in-memory state.
2. **No Password Reset Flow**: Neither request nor confirm endpoints exist on the backend. `frontend/src/screens/onboarding/ForgotPasswordScreen.js` explicitly warns users: `"This preview does not send email or change a password"`.
3. **Frontend Auth Screen Disconnect**: `LoginScreen.js`, `SignUpScreen.js`, and `PatientDetailsScreen.js` invoke local `profileService.signIn()` against `AsyncStorage` rather than `authSessionService.loginWithBackend()` / `registerWithBackend()` when `REMOTE` mode is active. `apiClient.js` also lacks automatic `401 Unauthorized` session expiration handling.
4. **Doctor Self-Registration & Profile Linkage**: In `backend/app/routers/auth_patients.py`, registering as `HOSPITAL_ADMIN` auto-provisions a `Hospital` + `HospitalBed` rows and `AMBULANCE_STAFF` auto-provisions an `Ambulance` row, whereas `DOCTOR` registration does not create or validate a `Doctor` record if `linked_doctor_id` is omitted, leaving doctor portal actions unlinked.
5. **RBAC Cross-Portal Verification**: `GET /doctor-portal/{doctor_id}/...` exists for appointments and emergency notifications, but there is no backend endpoint allowing a doctor to view an authorized patient's clinical summary (`GET /doctor-portal/{doctor_id}/patients/{patient_id}`) gated strictly by active appointment or emergency assignment relationships.

### 2.3 Appointment Concurrency, Validation & Frontend Contract Mismatches
1. **Double-Booking Race Condition**: `POST /appointments` and `POST /appointments/{appt_id}/reschedule` (`backend/app/routers/doctors_appointments.py`) check for conflicts via an ORM query before `db.commit()`, but the `appointments` table lacks a partial unique constraint (`UNIQUE (doctor_id, appointment_date, appointment_time) WHERE status != 'Cancelled'`) and row locking / `IntegrityError -> 409 Conflict` handling.
2. **Missing Date / Slot Availability Validation**: `POST /appointments` accepts any `date`/`time` string without verifying ISO date validity, preventing past bookings, checking `DoctorAvailability.unavailable_dates`, or validating configured `slot_template` / `video_slot_template` slots.
3. **Missing Doctor Search & Availability Endpoints**: `doctorService.js` calls `GET /doctors/search` and `GET /doctors/{id}/availability?date=...&consultationType=...` in `REMOTE` mode—neither route exists in `backend/app/routers/doctors_appointments.py` (which only provides `GET /doctors`, `GET /doctors/{id}`, and `PUT /doctors/{id}/availability`).
4. **DTO Wrapper Mismatches**:
   - `GET /doctors/{id}` returns `{ "doctor": ... }`, but `doctorService.getDoctorById()` treats the response as the raw doctor object.
   - `POST /appointments/{id}/reschedule` and `/cancel` return `{ "appointment": ... }`, whereas `appointmentService.js` consumes the raw response directly without unwrapping `.appointment`.
   - `apiClient.js` fallback URL defaults to `http://localhost:4000/api/v1` while the FastAPI backend serves on port `8000`.

### 2.4 Video Consultation & Third-Party Service Honesty
- `videoConsultationService.js` attempts calls to `/video-consultations` (not present on backend) when `REMOTE` is enabled, while `VIDEO_PROVIDER_CONFIG.configured` is `false`. Backend should provide a clean metadata/session lifecycle (`/api/v1/video-consultations`) tied to verified `appointments` while explicitly reporting unconfigured WebRTC/SDK transport rather than faking live media streams.

### 2.5 Security, Privacy, Observability & Production Hardening
1. **Insecure CORS Combination**: `backend/app/main.py` configures `allow_origins=["*"]` alongside `allow_credentials=True`. Production config must restrict origins via `CORS_ORIGINS` environment variable (avoiding wildcard + credentials).
2. **Unhandled Error Sanitization & Request Correlation**: `backend/app/main.py` has no global sanitized exception handler for `500` errors, no `X-Request-ID` correlation middleware, and no structured redaction rule ensuring sensitive medical fields (`allergies`, `conditions`, `encrypted_medical_payload`, JWT tokens) never appear in server logs.
3. **Missing Pagination & Soft-Delete Hygiene**: List endpoints (`GET /appointments`, `GET /hospitals`, `GET /doctors`, `GET /notifications`, `GET /emergency`) lack cursor/offset pagination (`limit`, `offset`, `total`). Clinical entities (`medicines`, `medical_documents`, `patients`, `doctors`, `hospitals`) lack `deleted_at` soft-delete tracking.
4. **PostGIS Parity in Automated Tests**: Current `pytest` runs only against SQLite, so PostgreSQL/PostGIS `ST_DWithin` and `ST_Distance` branches (`backend/app/db/spatial.py`) are not executed in CI without a PostGIS service.

---

## 3. Prioritized Phased Implementation Sequence (After Phase 1 Approval)

1. **Phase 2 — Core Schema, Alembic `0002`, & Security Hardening**: Add missing ORM tables (`revoked_tokens`, `password_reset_tokens`, `medicines`, `medicine_dose_logs`, `medical_documents`, `family_access_permissions`, `notification_preferences`, `video_consultation_sessions`), appointment partial unique index, `deleted_at` soft-delete columns, strict CORS configuration, `X-Request-ID` middleware, and sanitized exception handlers.
2. **Phase 3 — Centralized Auth & RBAC Completion**: Implement `POST /auth/logout` (JWT `jti` revocation), `POST /auth/password-reset/request` & `/confirm`, auto-linked `DOCTOR` registration/profile endpoints, and strict relationship-scoped `GET /doctor-portal/{doctor_id}/patients/{patient_id}`.
3. **Phase 4 — Patient & Family Backend Persistence**: Build `/medicines` (with adherence summary & dose logs), `/medical-documents` (safe local/object storage handler with size/MIME validation), `/family` (explicit permission matrix + caregiver alerts), and `/notifications/preferences`.
4. **Phase 5 — Doctor Discovery, Slot Availability, Concurrency & Video Metadata**: Implement `GET /doctors/search`, `GET /doctors/{doctor_id}/availability`, slot/date validation + DB-atomic booking/rescheduling (`409` on `IntegrityError`), and `/video-consultations` session metadata endpoints.
5. **Phase 6 — Hospital, Emergency SOS & Maps Hardening**: Add pagination to hospital/emergency/appointment lists, enforce transaction-safe bed updates and assignment checks, and verify PostGIS `ST_DWithin` & WebSocket reconnection edge cases.
6. **Phase 7 — Frontend API Client & Service Alignment**: Fix `apiClient.js` port (`8000`) + `401` expiry handler + consistent response unwrapping; wire `LoginScreen`, `SignUpScreen`, `ForgotPasswordScreen`, `profileService`, `medicineService`, `medicineReminderService`, `documentService`, `familyService`, `notificationService`, `doctorService`, and `appointmentService` cleanly to FastAPI in `REMOTE` mode while preserving `LOCAL` mode.
7. **Phase 8 — Automated Verification & Parity Testing**: Expand `backend/tests/` for auth revocation/reset, RBAC isolation, medicines/documents/family CRUD, concurrent double-booking prevention, pagination, and update `frontend/tests/` for `LOCAL`/`REMOTE` parity + regression verification. Run full `pytest`, `alembic`, `node --test`, and ESLint checks.
