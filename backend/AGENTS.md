# HealthMate Backend — Agent Guide (`backend/`)

Python `3.14` + FastAPI (`/api/v1`) + SQLAlchemy 2.0 + Alembic + PostgreSQL/PostGIS (SQLite for `pytest`). Managed with **`uv`** (no `.venv/bin/pip`).

## Performance & Query Safety

- **NEVER** write per-row `db.get()` calls or lazy-loaded ORM loops inside list endpoints.
- **ALWAYS** batch lookups using `.in_()`, `selectinload()`, or `joinedload()` (see `hydrate_doctors`, `hydrate_appointments`, and `availability_by_doctor` in `app/services/serializers.py`).
- Keep `GZipMiddleware(minimum_size=500)` enabled in `app/main.py` inside `CORSMiddleware` (WebSockets pass through unaffected).

## PHI Caching & Security Boundary

- **NEVER** remove `Cache-Control: no-store` from PHI, clinical, or authenticated user routes (`/patients`, `/medicines`, `/appointments`, `/medical-documents`, `/vitals`, `/emergency`, `/family`, `/pregnancy`, `/consultations`, `/doctor-portal`, `/auth`, `/notifications`, `/pharmacy/orders`, `/home-care/bookings`, `/diagnostics/bookings`, `/recovery-plans`, `/opd-queue`).
- **ONLY** attach public `Cache-Control` / weak `ETag` (`W/"<sha256[:16]>"`) headers to the explicit non-PHI public catalog allowlist in `app/main.py` (`PUBLIC_CATALOG_PREFIXES`).
- Preserve `If-None-Match` in CORS `allow_headers` and `ETag` in `expose_headers`.
- Preserve strict RBAC, ownership checks, constant-time QR token checks, AES-256-GCM upload encryption, and female-only gating on `/api/v1/pregnancy/*` (`403` for non-female profiles).
- **NEVER** log headers, bodies, tokens, credentials, or PHI fields.

## Alembic Migrations

- Always inspect `backend/.venv/bin/alembic heads` first and chain new migrations strictly from the live head (currently `0012_multi_system_medical_ecosystem`).
- Keep migrations **additive** and compatible with **both PostgreSQL/PostGIS and SQLite** (`checkfirst=True` / `sa.inspect(...)` column guards).

## Verification

```bash
backend/.venv/bin/ruff check <touched-files>
backend/.venv/bin/pytest -q
```
