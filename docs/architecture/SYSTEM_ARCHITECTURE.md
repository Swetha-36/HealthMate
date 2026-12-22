# HealthMate System Architecture

## 1. Repository Separation Overview
HealthMate is organized into two independent applications inside a clean monorepo root:

- **`frontend/`**: React Native + Expo (`~58.1.3`) cross-platform mobile and web application (`App.js`, `index.js`, `app.json`, `package.json`, `assets/`, `src/`, `tests/`). Runs standalone in `LOCAL` mode via `AsyncStorage` or connects to FastAPI in `REMOTE` mode.
- **`backend/`**: Independent Python FastAPI service (`app/`, `alembic/`, `tests/`, `scripts/`, `docs/`, `requirements.txt`, `Dockerfile`, `docker-compose.yml`, `.env.example`) backed by PostgreSQL + PostGIS (`GeoAlchemy2`), Alembic migrations, JWT + bcrypt RBAC, AES-256-GCM emergency payload encryption, Redis + Celery escalation tasks, server-side Google Maps Platform APIs, and FastAPI WebSockets.
- **`docs/`**: Shared architecture and API contract documentation across frontend and backend teams.

---

## 2. Boundary & Security Guarantees
1. **Strict Client/Server Separation**:
   - `frontend/` contains zero database drivers, zero Python code, zero server secrets, and zero backend business rules.
   - `backend/` contains zero React Native/Expo UI dependencies or JavaScript application code.
   - Communication uses documented REST JSON APIs (`/api/v1/*`) and authenticated WebSocket channels (`/ws/*`).
2. **Environment & Secret Isolation**:
   - Frontend reads only public runtime config (`EXPO_PUBLIC_DATA_SOURCE_MODE`, `EXPO_PUBLIC_API_BASE_URL`).
   - Database credentials, `JWT_SECRET_KEY`, `ENCRYPTION_KEY`, and `GOOGLE_MAPS_API_KEY` remain exclusively inside `backend/.env`.

---

## 3. Application Layouts
- **`frontend/src/`**: Simple domain-organized React Native layers (`components/`, `screens/`, `services/`, `navigation/`, `hooks/`, `contexts/`, `constants/`, `utils/`).
- **`backend/app/`**: Modular Python layers (`main.py`, `core/`, `db/`, `models/`, `schemas/`, `routers/`, `services/`, `tasks/`, `websocket/`).
