# HealthMate – Separate Frontend and Python Backend

HealthMate / MediConnect is divided into two independent applications:

- **`frontend/`**: React Native + Expo mobile and web client (`src/`, `assets/`, `tests/`, Expo configs). Works standalone in `LOCAL` mode via `AsyncStorage` or connects to FastAPI in `REMOTE` mode.
- **`backend/`**: Independent Python FastAPI REST + WebSocket backend backed by PostgreSQL + PostGIS (`GeoAlchemy2`), Alembic migrations, JWT + bcrypt RBAC, AES-256-GCM emergency payload encryption, Redis + Celery escalation tasks, and server-side Google Maps Platform proxies.
- **`docs/`**: Shared [System Architecture](docs/architecture/SYSTEM_ARCHITECTURE.md) and [API Documentation](docs/API_DOCUMENTATION.md).

---

## Quick Start

### 1. Run Python Backend (`backend/`)
#### Using Docker Compose (PostgreSQL + PostGIS + Redis + FastAPI)
```bash
cd backend
cp .env.example .env
docker compose up -d --build
docker compose exec api python -m scripts.seed_and_migrate
```

#### Using Local Virtualenv
```bash
cd backend
cp .env.example .env
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m scripts.seed_and_migrate
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```
- Swagger UI: `http://localhost:8000/docs`
- Backend tests: `cd backend && .\.venv\Scripts\pytest.exe -v`

### 2. Run React Native / Expo Frontend (`frontend/`)
```bash
cd frontend
npm install
npx expo start
```
- Defaults to `LOCAL` mode (`EXPO_PUBLIC_DATA_SOURCE_MODE=LOCAL` in [frontend/.env.example](frontend/.env.example)) so the app works without the backend.
- To connect to the Python backend, set `EXPO_PUBLIC_DATA_SOURCE_MODE=REMOTE` and `EXPO_PUBLIC_API_BASE_URL=http://localhost:8000/api/v1` (or configure the backend URL in **Profile → Care Team & Hospital Portals**).
- Frontend tests & lint: `cd frontend && npx expo lint --no-cache && npm test`
