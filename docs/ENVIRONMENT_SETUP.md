# HealthMate / MediConnect — Environment Setup Guide

This guide explains how to configure and run the HealthMate FastAPI backend (`backend/`) and connect the React Native / Expo frontend (`frontend/`).

Basic backend APIs start cleanly **without** Google Maps, Firebase, SMTP, Gemini, or Redis credentials—each external integration degrades gracefully when unconfigured.

---

## 1. Prerequisites

- **Python**: 3.11+ (project `.venv` already uses Python 3.14)
- **PostgreSQL 16 + PostGIS 3.4** *(recommended for development/production)* **or SQLite** *(zero-setup local fallback)*
- **Redis 7+** *(optional; required only for background Celery SOS timeout escalation)*
- **Node.js 20+** *(only if running the React Native / Expo frontend)*

---

## 2. Backend Setup (Local PostgreSQL + PostGIS & Redis)

### Step A — Create `backend/.env`
Copy the template and replace placeholder secrets:
```powershell
cd backend
Copy-Item .env.example .env
```
Generate cryptographically random keys for `JWT_SECRET_KEY` and `ENCRYPTION_KEY`:
```powershell
.\.venv\Scripts\python.exe -c "import secrets; print('JWT_SECRET_KEY=' + secrets.token_urlsafe(48)); print('ENCRYPTION_KEY=' + secrets.token_urlsafe(32))"
```

### Step B — Start PostgreSQL + PostGIS and Redis
- **With Docker Compose** ([backend/docker-compose.yml](file:///c:/Users/suman/OneDrive/%E6%96%87%E6%A1%A3/healthcare/HealthMate/backend/docker-compose.yml)):
  ```powershell
  docker compose up -d postgres redis
  ```
- **Or with Local Services**:
  Ensure PostgreSQL is listening on `localhost:5432` with PostGIS installed, and create the database/user matching `DATABASE_URL` in `backend/.env`:
  ```sql
  CREATE USER healthmate_user WITH PASSWORD 'your_local_password';
  CREATE DATABASE healthmate OWNER healthmate_user;
  \c healthmate
  CREATE EXTENSION IF NOT EXISTS postgis;
  ```

### Step C — Install Python Dependencies (if creating a fresh venv)
```powershell
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
```

### Step D — Apply Alembic Migrations & Seed Initial Catalog
```powershell
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\python.exe -m scripts.seed_and_migrate
```
- Migrations apply `0001_initial_postgis` (18 core tables + PostGIS `GIST` indexes) and `0002_patient_family_auth_concurrency` (medicines, dose logs, medical documents, family permissions, revoked tokens, password resets, notification preferences, video consultation metadata, soft-delete columns, and appointment slot concurrency index).
- If you do **not** have PostgreSQL running yet, you can still run locally against SQLite by setting:
  ```powershell
  $env:DATABASE_URL = "sqlite:///./healthmate_dev.sqlite"
  ```

### Step E — Start the Backend API Server
```powershell
.\.venv\Scripts\uvicorn.exe app.main:app --host 0.0.0.0 --port 8000 --reload
```
Verify startup at:
- Health endpoint: `http://127.0.0.1:8000/api/v1/health`
- Interactive Swagger UI: `http://127.0.0.1:8000/docs`

*(Optional Celery worker if `CELERY_ENABLED=true` and `REDIS_URL` is configured:)*
```powershell
.\.venv\Scripts\celery.exe -A app.tasks.celery_app:celery_app worker --loglevel=info
```

---

## 3. Complete Environment Variable Reference (`backend/.env.example`)

| Variable | Requirement | Feature / Consumers | Purpose & Graceful Fallback |
| --- | --- | --- | --- |
| `ENVIRONMENT` | Mandatory (`development`) | Startup, security guards, reset token visibility | Enforces strict secret/CORS checks when `"production"`. |
| `APP_NAME`, `API_V1_PREFIX`, `PORT` | Optional | FastAPI OpenAPI & routing | Defaults to `HealthMate API`, `/api/v1`, port `8000`. |
| `CORS_ORIGINS` | Mandatory in prod / Optional in dev | Browser / Expo Web CORS | Defaults to localhost Expo origins (`*` rejected in production). |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT` | Mandatory for Docker | `docker-compose.yml` Postgres container | Credentials for containerized PostGIS DB. |
| `DATABASE_URL` | Mandatory | SQLAlchemy, Alembic, all models | PostgreSQL+PostGIS URI (or SQLite URI for local standalone runs). |
| `LEGACY_SQLITE_PATH` | Optional | `scripts/seed_and_migrate.py` | Path to legacy SQLite export; skipped cleanly if omitted/absent. |
| `JWT_SECRET_KEY`, `JWT_ALGORITHM`, `JWT_EXPIRE_MINUTES` | `JWT_SECRET_KEY` Mandatory | `/auth/*`, RBAC, WebSockets | Signs/verifies Bearer JWTs; production blocks placeholder values or `< 32` chars. |
| `ENCRYPTION_KEY` | Mandatory | Emergency SOS AES-256-GCM QR payloads | Derives encryption key; production blocks placeholder values or `< 24` chars. |
| `HEALTHMATE_DEV_SEED_PASSWORD` | Optional | `scripts/seed_and_migrate.py` | Overrides password used for non-prod demo seed accounts (`DemoCare@2026`). |
| `UPLOAD_DIR`, `MAX_UPLOAD_BYTES` | Optional | `/api/v1/medical-documents/upload` | Local directory & byte cap (10 MB default) for medical document uploads. |
| `DEFAULT_PAGE_LIMIT` | Optional | List endpoints | Default pagination page size (`50`). |
| `REDIS_PORT`, `REDIS_URL`, `CELERY_ENABLED`, `SOS_ESCALATION_TIMEOUT_SECONDS` | Optional | Celery SOS escalation | When `REDIS_URL` is blank or `CELERY_ENABLED=false`, SOS timeout scheduling is a clean NOOP and basic APIs start normally. Rate limiting uses in-memory storage. |
| `RATE_LIMIT_DEFAULT`, `RATE_LIMIT_AUTH`, `RATE_LIMIT_SOS` | Optional | `slowapi` rate limiter | Per-minute throttling caps (`120/minute`, `20/minute`, `15/minute`). |
| `GOOGLE_MAPS_API_KEY`, `GOOGLE_*_BASE_URL` | Optional | `/api/v1/maps/*`, Ambulance route ETA | When blank, backend starts normally, SOS ambulance ETA falls back to Haversine calculation, and `/maps/*` proxy routes return `503 Service Unavailable`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`, `SMTP_USE_TLS` | Optional | Password reset email delivery | When blank, backend starts normally (`smtpConfigured: false`) and password reset token persistence still works cleanly. |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CREDENTIALS_JSON` | Optional | Remote push alerts (FCM) | When blank, backend starts normally (`firebaseConfigured: false`) and alerts persist to the database `notifications` table. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Optional | Optional cloud AI assistant enrichment | When blank, backend starts normally (`geminiConfigured: false`) and Medmini operates purely via offline rules. |

---

## 4. Obtaining Optional External Credentials

1. **Google Maps Platform (`GOOGLE_MAPS_API_KEY`)**:
   - Open [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → Library** and enable **Places API (New)**, **Routes API**, and **Geocoding API**.
   - Go to **APIs & Services → Credentials → Create Credentials → API Key**.
   - Restrict the server key by IP address / backend APIs (keep Android/iOS client SDK map keys separate in `frontend/.env`).
2. **Firebase Cloud Messaging (`FIREBASE_PROJECT_ID`, `FIREBASE_CREDENTIALS_JSON`)**:
   - Open [Firebase Console](https://console.firebase.google.com/) → **Project Settings → Service accounts → Generate new private key**.
3. **SMTP Email Provider (`SMTP_*`)**:
   - Use any transactional email provider (SendGrid, Amazon SES, Postmark) or a local test relay such as Mailpit (`localhost:1025`), and paste the host, port, username, password, and verified sender email into `backend/.env`.
4. **Google Gemini API (`GEMINI_API_KEY`)**:
   - Generate an API key in [Google AI Studio](https://aistudio.google.com/apikey).

---

## 5. Connecting the Frontend (`frontend/.env`)

To run the React Native / Expo app against your local FastAPI server instead of `LOCAL` `AsyncStorage` mode, create `frontend/.env` from [frontend/.env.example](file:///c:/Users/suman/OneDrive/%E6%96%87%E6%A1%A3/healthcare/HealthMate/frontend/.env.example):
```env
EXPO_PUBLIC_DATA_SOURCE_MODE=REMOTE
EXPO_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1
```
*(Use your computer's LAN IP—e.g., `http://192.168.1.50:8000/api/v1`—when testing from a physical Android/iOS device over Expo Go.)*

---

## 6. Verification Commands

Run all checks from the repository root / respective folders:
```powershell
# Backend tests & offline Alembic DDL check
cd backend
.\.venv\Scripts\pytest.exe -v
.\.venv\Scripts\alembic.exe upgrade head --sql

# Frontend tests & targeted lint
cd ..\frontend
$testFiles = Get-ChildItem -Path tests -Filter *.test.mjs | ForEach-Object { $_.FullName }
node --test $testFiles
```
