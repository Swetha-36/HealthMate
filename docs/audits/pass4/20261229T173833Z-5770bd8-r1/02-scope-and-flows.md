# 02 · Scope, Inventory, Data Flows & Trust Boundaries

## 1. Repository & Application Boundary Reconciliation

| Component | Path | Actual Status | Notes / Documentation Delta |
|---|---|---|---|
| **Patient & Family App (+ embedded Role Dashboards)** | `frontend/` (Expo `~58.1.3`, RN `0.88.2`, JS `.js`, React Navigation) | **Implemented** (`LOCAL` + `REMOTE` dual mode; web + native code) | Houses patient tabs AND `DoctorDashboardScreen`, `HospitalDashboardScreen`, `AmbulanceDashboardScreen`, `BloodDesk`, `StockPortal`. |
| **HealthMate Pro (`provider-app/`)** | `provider-app/` | **Documentation-only / Empty shell** | `provider-app/README.md` describes Doctor, D2D, Billing & Front Desk, and Hospital Console on `:8082`, but all 7 `src/*` folders are empty and no `package.json` exists (`F-013`). |
| **FastAPI Backend** | `backend/app/` (Python `3.14`, SQLAlchemy 2.0, Alembic head `0017`) | **Implemented** (18 routers + 4 WebSocket endpoints + `/health`) | Billing, payer claims, D2D network, and e-prescribing are **absent / not evidenced** in backend routers. |
| **Lifeline Worker** | `backend/app/tasks/lifeline.py` | **Implemented (isolated tests)** | Not wired into root `backend/docker-compose.yml`; only in opt-in template `backend/ops/lifeline.compose.example.yml`. |
| **Celery SOS Escalation** | `backend/app/tasks/celery_app.py` | **Conditional / dormant** | Disabled unless `CELERY_ENABLED=true` and `REDIS_URL` set. |
| **External Integrations** | Push (Expo), Bridge (HTTP), Gemini, Sarvam, Fish, `edge-tts`, Google Maps, WebRTC SFU, SMTP, Payment Gateway | **Partial / unconfigured** | WebRTC SFU & Payment Gateway have `configured: false` in `apiClient.js`; SMTP is never invoked in `auth_patients.py` (`F-012`); `edge-tts` is unofficial (`F-014`). |

## 2. Complete Registered Router Inventory (All 18 Routers + WebSockets)

| Clinical Journey / Domain | Router File | Key Data Classes | Auth / Boundary | Mode / Evidence |
|---|---|---|---|---|
| **Auth & Profiles** | `auth_patients.py` | User creds, JWT `jti`, Patient demographics, allergies, QR token & consent, notifications | Public register/login/reset/demo-login (`dev`+loopback); Bearer JWT for `/me`, `/patients/me`, `/notifications` | Implemented; reset email unimplemented (`F-012`); `qr_consent_granted` default `True` (`F-006`) |
| **Patient Care, Meds, Docs & Family** | `patient_family.py` | Medicines, doses, AES-encrypted uploads (`<=10 MB`), family links & permissions, notif prefs | `PATIENT` (+ `DOCTOR` read on care relationship); `resolve_patient_access` | Implemented; dependent cleanup gap on `DELETE` (`F-017`) |
| **Pharmacy Refills & Orders** | `pharmacy.py` | Refill suggestions, partner list, orders, Rx doc IDs, delivery address/phone, INR totals | `PATIENT` (+ `DOCTOR` on partners) | Implemented; `PATIENT` can self-advance status (`F-004`) |
| **Home Caretakers** | `home_care.py` | Caregiver catalog, home-care bookings, shift logs, replacement requests | `PATIENT` (+ `DOCTOR` on providers) | Implemented; real-world vetting external/unverified |
| **Diagnostics, Recovery & OPD** | `diagnostics_recovery.py` | Lab catalog, test bookings, recovery checklists, OPD queue state | `PATIENT` (+ `DOCTOR` on labs & OPD) | Implemented; `PATIENT` can self-advance diagnostics/OPD (`F-004`) |
| **Vitals & Biomarkers** | `vitals.py` | BP, glucose, HR, weight, SpO₂, status flags, pregnancy-aware BP alert | `PATIENT` only | Implemented; adult-only bounds (`F-015`) |
| **Pregnancy Care** | `pregnancy.py` | Active gestation, LMP/EDD, Rh status, visits, supplements, symptoms, kick counts | `PATIENT` + `require_female_patient` (`403` non-female) | Implemented; clinical triage unapproved (`CD-*`) |
| **Newborn Screening (NBS)** | `newborn_screening.py` | Baby name, birth timestamp, gestation, weight, risk flags, screening results, stool swatches | Public `/catalog` & `/providers`; `PATIENT`/`DOCTOR` for profiles/results | Implemented; `/providers` unauthenticated (`F-019`); thresholds unapproved |
| **Extended Features / Childcare / Taxonomy** | `extended_features.py` | Taxonomy, childcare 0–14y OTC/vaccines, pediatric appts, service inquiries, recent searches, reminder prefs, `/medmini/status` | Mixed public catalogs (`PUBLIC_CATALOG_PREFIXES`) + `PATIENT` | Implemented |
| **Medical Systems & Directory** | `medical_systems.py` | 8 medical systems (Allopathy, Ayurveda, Homeopathy, Unani, Siddha, Naturopathy, Dental, Physio) & care search | Public catalog (`ETag`) | Implemented |
| **Doctors & Appointments** | `doctors_appointments.py` | Doctor profiles, slots, appointments, doctor-portal views, video session metadata | Public catalog + `PATIENT`/`DOCTOR` | Implemented; video provider unconfigured |
| **Telehealth & Clinical Chat** | `telehealth_chat.py` | RTC config, chat messages, read receipts, call event logs | `PATIENT`/`DOCTOR` appointment participants | Implemented; SFU unconfigured |
| **MedMini AI & Voice** | `medmini.py` | Modular `.md` KB index, chat queries + `contextSummary`, TTS text & MP3 audio | Public `/kb-index`; `PATIENT` for `/chat`, `/tts` | Implemented; `/chat` unthrottled (`F-010`); external AI/TTS + disk cache (`F-007`) |
| **Hospitals & Inventory** | `hospitals.py` | Verified hospitals, photos, facilities, equipment, beds, doctor assignments | Public read + `HOSPITAL_ADMIN` write | Implemented |
| **Google Maps Proxy** | `maps.py` | Nearby places, place details, routes, geocoding, place photos | Public `/status` & `/place-photo`; Bearer JWT elsewhere | Implemented; `/place-photo` unauthenticated + `follow_redirects=True` (`F-010`) |
| **Legacy Emergency SOS** | `emergency.py` | SOS location, encrypted medical payload, QR token, readiness, audit | `PATIENT`/`HOSPITAL_ADMIN`/`AMBULANCE_STAFF` | Implemented; `emergencyQrToken` exposed (`F-001`), cancel leaves assignment (`F-005`), race gaps (`F-011`) |
| **Ambulances & Telemetry** | `ambulances.py` | Fleet metadata, crew assignments, live GPS stream, ETA | `HOSPITAL_ADMIN`/`AMBULANCE_STAFF` | Implemented; Pass 3 locks & terminal guards added |
| **Emergency Lifeline** | `lifeline.py` | Donor profile/proof/token/installId, blood cases/proof/QR/offers, pharmacy lots/holds, guest ride receipts/handover codes, Medical ID card, bridge webhook, ops health/metrics | Mixed: guest (`receipt`/`transport`/`track`/`bridge/ambulance`), HMAC webhook, public minimal `ops/health`, `PATIENT`, `DOCTOR`/`AMBULANCE_STAFF`/`HOSPITAL_ADMIN`, `lifeline_staff` site scope | Pass 1–3 implemented; local SQLite verified; external integrations `BLOCKED` |
| **Real-Time WebSockets** | `websocket/routes.py` | Emergency tracking, ambulance telemetry, hospital dispatch, consultation chat rooms | JWT auth (`authenticate_websocket`) | Implemented; `ws_ambulance_telemetry` lacks active-trip filter (`F-002`) |

## 3. Trust Boundaries

1. **Unauthenticated public / guest boundary:** Public catalogs (`PUBLIC_CATALOG_PREFIXES` with `ETag`, no PHI), `/health`, `/lifeline/ops/health`, guest ambulance (`receipt`, `transport`, `track`, `bridge/ambulance`), unauthenticated `/maps/place-photo` (`F-010`), `/newborn-screening/providers` (`F-019`).
2. **Signed-in client boundary (`frontend/`):** In-memory bearer token (`authToken` in `apiClient.js`), unencrypted `AsyncStorage` (`localStorage` on web) for `LOCAL` data & UI caches (`F-008`), React Navigation stack & web deep links (`/emergency/*`, `/hospital/blood-desk`, `/pharmacy/stock-portal`).
3. **API & RBAC boundary (`backend/app/`):** FastAPI `no-store` default on non-catalog responses, SlowAPI rate limits, JWT + `RevokedToken` + `password_changed_at` + `linked_*_id` checks, `lifeline_staff` site scope, `FamilyAccessPermission` checks, `GZipMiddleware` wrapping outside `request_context_middleware`.
4. **Data & encryption boundary:** PostgreSQL/PostGIS (staging/prod) or SQLite (tests), AES-256-GCM field/file encryption (`ENCRYPTION_KEY`) for SOS medical payloads, uploaded docs, Lifeline proofs, and push tokens; SHA-256 hashed guest receipts & password-reset tokens; plaintext MP3 TTS disk cache (`F-007`).
5. **External processor boundary:** Expo Push / APNs / FCM (`LIFELINE_PUSH=0` default), HTTP Masked Calling Bridge (unconfigured), Google Maps Platform, Google Gemini, Sarvam AI, Fish Audio, unofficial `edge-tts`.

## 4. Architecture & Lifecycle Diagrams

### 4.1 Guest Ambulance Transport Flow
```mermaid
sequenceDiagram
  actor Caller as Signed-Out Caller
  participant App as LifeTransport UI
  participant API as FastAPI /lifeline
  participant DB as DB (Ride / EmergencyRequest / Ambulance)
  participant Crew as Ambulance Crew Dashboard

  Caller->>App: Select fleet (BLS/ALS/ICU/NICU) + landmark + GPS
  App->>API: POST /lifeline/receipt (10/min)
  API-->>App: 200 {receipt} (stored client-side; SHA-256 stored server-side)
  App->>API: POST /lifeline/transport (5/min, idempotent by receipt hash)
  API->>DB: Create Ride + transport_only EmergencyRequest (no QR/medical)
  API->>DB: Match staffed Available ambulance (skip_locked) or leave unassigned
  API-->>App: 200 snapshot (state, vehicle, masked flag, handoverCode if bed held)
  Crew->>API: POST /ambulances/assignments/{id}/accept (row-locked, no double trip)
  Crew->>API: POST /ambulances/assignments/{id}/status (En Route -> Picked Up -> Arrived)
  App->>API: POST /lifeline/track (30/min) — read-only live status
```

### 4.2 Blood Request, Bank Review & Check-In Flow
```mermaid
sequenceDiagram
  actor Req as Requester (Patient/Family)
  actor Desk as Hospital Blood Desk
  actor Donor as Volunteer Donor
  participant API as FastAPI /lifeline
  participant W as Singleton Worker

  Req->>API: POST /lifeline/cases (nonce, proof <=2MB JPEG/PNG, member check)
  API-->>Req: 200 {id} (state=PENDING; zero donor alerts yet)
  Desk->>API: GET /lifeline/cases/{id}/proof (site-scoped, audited)
  Desk->>API: POST /lifeline/cases/{id} {action: verify}
  API->>W: state=VERIFIED (2h expiry), ring=5-10km, Invites delivery_state=QUEUED
  W-->>Donor: Optional push (if LIFELINE_PUSH=1; generic body only)
  Donor->>API: POST /lifeline/cases/{id} {action: accept} -> single-use QR token
  Desk->>API: POST /lifeline/cases/{id} {action: scan, token} -> state=CHECKED_IN (filled still 0)
  Desk->>API: POST /lifeline/cases/{id} {action: donated, units, until?} -> updates filled & cooldown
```

### 4.3 Notification Lifecycle & Coexistence
```mermaid
sequenceDiagram
  participant W as Lifeline Worker
  participant Expo as Expo Push Gateway
  participant OS as Android (lifeline-alerts) / iOS
  participant Bridge as LifelineNotificationBridge
  participant Med as MedicineReminderController

  W->>Expo: POST /push/send (data:{screen:"Lifeline"}, generic text)
  Expo-->>W: Ticket -> TICKET_ACCEPTED (later getReceipts -> RECEIPT_OK)
  Expo-->>OS: Deliver notification
  OS->>Bridge: Tap response (foreground/background/cold start)
  Bridge->>Bridge: resolveLifelineNotification(data) + 15s deduper
  alt data.type is MEDICINE_REMINDER / APPOINTMENT_REMINDER
    Bridge--xMed: Ignored by Lifeline; handled solely by MedicineReminderController
  else data.screen == "Lifeline" AND patient signed in AND navReady
    Bridge->>OS: Navigate to Lifeline (deduplicated against Incoming poll)
  end
```

### 4.4 Consent / Staff Grant Withdrawal Flow
```mermaid
flowchart LR
  Revoke["Revoke Action (Family / QR / Staff / Logout)"] --> F1["Family permission set Revoked or deleted"]
  F1 --> F1a["Next API call blocked via resolve_patient_access / members()"]
  F1 --> F1b["GAP (F-017): Orphan dependent Patient/Docs remain; open WS/client screens stay cached until refresh"]
  Revoke --> Q1["QR consent false / rotated / field unchecked"]
  Q1 --> Q1a["resolve_card rejects old token; rotate clears SOS QR token"]
  Q1 --> Q1b["GAP (F-016): Unchecking medicineIds alone misses SOS token clear; printed cards stay readable"]
  Revoke --> S1["scripts.lifeline_access --revoke deletes lifeline_staff row"]
  S1 --> S1a["Next desk/pharmacy API call returns 403 even with valid JWT"]
  Revoke --> L1["POST /auth/logout revokes JWT jti"]
  L1 --> L1a["GAP (F-008): Donor push token NOT cleared server-side; AsyncStorage PHI remains on device"]
```
