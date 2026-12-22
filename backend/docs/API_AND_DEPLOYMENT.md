# HealthMate Python FastAPI Backend — API, Migration & Deployment Guide

## 1. Architecture Summary
- **Framework**: FastAPI + Uvicorn + Pydantic v2
- **Database**: PostgreSQL 16 + PostGIS 3.4 (`GeoAlchemy2` `GEOGRAPHY(POINT, 4326)` + GIST spatial indexes) via SQLAlchemy 2.0 & Alembic
- **Real-Time Telemetry**: Authenticated FastAPI WebSockets (`/ws/emergency/{emergency_id}`, `/ws/ambulances/{ambulance_id}`, `/ws/hospitals/{hospital_id}`) with initial state-snapshot recovery on connect
- **Background Escalation**: Celery + Redis (`app/tasks/celery_app.py`) when `CELERY_ENABLED=true` and `REDIS_URL` is configured
- **Maps & Routing**: Server-side async `httpx` proxy (`app/services/google_maps_service.py`) to Google Places API (New), Google Routes API, and Geocoding API (`GOOGLE_MAPS_API_KEY` stays strictly on the backend)

---

## 2. REST & WebSocket Endpoints (`/api/v1`)
Interactive Swagger / OpenAPI docs: `GET /docs`, ReDoc: `GET /redoc`, OpenAPI schema: `GET /openapi.json`.

### Health & Auth
- `GET /api/v1/health` — Database & Google Maps configuration status
- `POST /api/v1/auth/register` — Register `PATIENT`, `DOCTOR`, `HOSPITAL_ADMIN`, or `AMBULANCE_STAFF` (rate-limited)
- `POST /api/v1/auth/login` — Email/password verification (bcrypt) -> JWT bearer token (rate-limited)
- `GET /api/v1/auth/me` — Current authenticated principal
- `GET/PUT /api/v1/patients/me` — Patient profile persistence
- `PUT /api/v1/patients/me/emergency-consent` — Scoped QR consent toggles & token rotation
- `GET /api/v1/notifications`, `PUT /api/v1/notifications/{id}/read`, `POST /api/v1/notifications/read-all`

### Hospitals & PostGIS Spatial Discovery
- `GET /api/v1/hospitals` — Search/filter verified HealthMate hospitals
- `GET /api/v1/hospitals/nearby?lat=...&lng=...&radiusKm=...` — PostGIS `ST_DWithin` + `ST_Distance` nearby discovery
- `POST /api/v1/hospitals`, `GET/PUT /api/v1/hospitals/{id}`
- `POST/DELETE /api/v1/hospitals/{id}/photos`
- `PUT /api/v1/hospitals/{id}/facilities`
- `POST/PUT/DELETE /api/v1/hospitals/{id}/equipment`
- `PUT /api/v1/hospitals/{id}/beds` — Strict `0 <= occupied <= total` validation
- `POST/PUT /api/v1/hospitals/{id}/doctors` — Assign & manage doctors reusing the unified `doctors` table

### Doctors & Appointments
- `GET /api/v1/doctors`, `GET /api/v1/doctors/{id}`, `PUT /api/v1/doctors/{id}/availability`
- `GET /api/v1/doctor-portal/{doctor_id}/emergency-notifications`
- `GET /api/v1/doctor-portal/{doctor_id}/appointments`
- `GET/POST /api/v1/appointments`, `POST /api/v1/appointments/{id}/reschedule|cancel|complete`

### Google Maps Platform Proxy (`/api/v1/maps`)
- `GET /api/v1/maps/status`
- `GET/POST /api/v1/maps/nearby-places` — Returns external places (`source: "google_places"`, `verifiedHealthMate: false`)
- `GET /api/v1/maps/place-details/{place_id}`
- `POST /api/v1/maps/compute-route` — Distance & traffic-aware ETA via Google Routes API
- `POST /api/v1/maps/geocode`

### Emergency SOS, Consent QR & Audit Trail
- `POST /api/v1/emergency` (alias `/api/v1/emergency-requests`) — Patient-authenticated SOS trigger, PostGIS ER ranking, AES-256-GCM encrypted medical consent snapshot, hospital & on-call doctor alerts
- `GET /api/v1/emergency`, `GET /api/v1/emergency/{id}`
- `POST /api/v1/emergency/{id}/accept`, `POST /api/v1/emergency/{id}/reject`, `POST /api/v1/emergency/{id}/escalate`
- `PUT /api/v1/emergency/{id}/readiness`
- `POST /api/v1/emergency/{id}/qr-access` — Verified Hospital/Ambulance access with token + expiry enforcement
- `GET /api/v1/emergency/{id}/tracking`, `POST /api/v1/emergency/{id}/cancel`, `GET /api/v1/emergency/{id}/audit`

### Ambulances & Live Tracking
- `GET/POST /api/v1/ambulances`, `PUT /api/v1/ambulances/{id}`
- `POST /api/v1/ambulances/{id}/location` — Authenticated GPS coordinate push, ETA calculation & WebSocket broadcast
- `GET /api/v1/ambulances/assignments`, `POST /api/v1/ambulances/assignments/{id}/accept|reject|status`
- WebSockets:
  - `WS /ws/emergency/{emergency_id}?token=<jwt>`
  - `WS /ws/ambulances/{ambulance_id}?token=<jwt>`
  - `WS /ws/hospitals/{hospital_id}?token=<jwt>`

---

## 3. Startup & Migration Instructions

### Option A: Docker Compose (PostgreSQL + PostGIS + Redis + FastAPI)
```bash
cd backend-python
cp .env.example .env
# Set strong JWT_SECRET_KEY, ENCRYPTION_KEY, and GOOGLE_MAPS_API_KEY in .env
docker compose up -d --build
```
Migrations (`alembic upgrade head`) run automatically on container startup. Then seed/import non-duplicate legacy SQLite data:
```bash
docker compose exec api python -m scripts.seed_and_migrate
```

### Option B: Local Python Virtualenv + Existing PostgreSQL/PostGIS
```bash
cd backend-python
cp .env.example .env
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m scripts.seed_and_migrate
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```
(Or from repo root: `npm run backend:python`.)

---

## 4. Testing
- **Python Backend Suite**:
  ```bash
  cd backend-python
  .\.venv\Scripts\pytest.exe -v
  ```
- **Alembic PostgreSQL DDL Check**:
  ```bash
  cd backend-python
  .\.venv\Scripts\alembic.exe upgrade head --sql
  ```
- **React Native Frontend Regression & Lint**:
  ```bash
  npx expo lint --no-cache
  npm test
  ```

---

## 5. Production Deployment Checklist
1. Set `ENVIRONMENT=production` with high-entropy 32+ char `JWT_SECRET_KEY` and `ENCRYPTION_KEY` in secrets manager.
2. Put FastAPI behind a TLS reverse proxy (Nginx / Caddy / Cloud Run / ECS) supporting HTTPS and `wss://` WebSocket upgrades.
3. Enable Redis (`REDIS_URL`) and set `CELERY_ENABLED=true`, then run a Celery worker (`celery -A app.tasks.celery_app.celery_app worker --loglevel=info`) for automated SOS timeout escalation.
4. Restrict `GOOGLE_MAPS_API_KEY` in Google Cloud Console to your backend server IP addresses and only enable Places API (New), Routes API, and Geocoding API.
5. Switch `EXPO_PUBLIC_DATA_SOURCE_MODE=REMOTE` and `EXPO_PUBLIC_API_BASE_URL=https://api.yourdomain.com/api/v1` only after end-to-end staging validation passes.
