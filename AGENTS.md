# HealthMate / MediConnect — Agent Guide

HealthMate is a **split monorepo** with two independent apps:

- **`frontend/`**: React Native `0.88.2` + Expo `~58.1.3` (React `19.3.0`, **JavaScript `.js`**, NOT TypeScript; `react-native-web` supported).
- **`backend/`**: Python `3.14` FastAPI (`/api/v1`) + SQLAlchemy 2.0 + Alembic + PostgreSQL/PostGIS (and SQLite for `pytest`).

Always run frontend commands inside `frontend/` and backend commands inside `backend/`. Ignore any stale root-level `node_modules/`, `android/`, or `.expo/` leftovers.

## Navigation & Architecture (Critical)

- Use **React Navigation**, **NOT Expo Router**.
  - Native stack routes live in `frontend/src/navigation/AppNavigator.js`.
  - 5-tab bottom bar lives in `frontend/src/navigation/TabNavigator.js` (`frontend/src/components/common/BottomNavigation.js`).
  - Do **not** add `src/app/` or import from `expo-router`.
- **Dual Persistence Mode (`LOCAL` + `REMOTE`):**
  - Services check `isRemoteEnabled()` from `frontend/src/services/apiClient.js`.
  - Every new stateful feature must work identically in `LOCAL` (`AsyncStorage` via `frontend/src/services/storageService.js`) and `REMOTE` (FastAPI `/api/v1/*`) with camelCase JSON contracts.
  - `frontend/.env.local` sets `EXPO_PUBLIC_DATA_SOURCE_MODE=REMOTE` and `EXPO_PUBLIC_API_BASE_URL=http://127.0.0.1:8019/api/v1`. Never put secrets or database URLs in `EXPO_PUBLIC_*`.
- **Styling & Theme System (`DESIGN.md`):**
  - Use `createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) => ...)` and `useAppTheme()` from `frontend/src/constants/theme.js` (4 precompiled variants: light/dark × normal/largeText).
  - Never place white text on Soft Mint (`#DFF6F1` / `#EFFAF7`) or `#55E2C8`.

## Expo SDK Version Rule

Expo ships breaking changes every release. Before writing code that touches any Expo, EAS, or React Native API:

1. Read the major version of `expo` in `frontend/package.json` (currently `58`).
2. Check the matching versioned docs: `https://docs.expo.dev/versions/v58.0.0/` (or check installed `.d.ts` types in `frontend/node_modules/<pkg>/`).
3. For broader lookups, consult `https://docs.expo.dev/llms.txt` instead of relying on memory.
4. Keep `frontend/ios/` and `frontend/android/` unedited if generated (configure native behavior in `frontend/app.json` / `app.config.js`). Expo Go only bundles built-in native modules.

## Frontend Commands (`cd frontend`)

```bash
npx expo install <package>                              # Always use instead of npm install for Expo/RN packages
npx expo start --web --localhost --port 8081 --clear    # Dev server (web)
npx expo lint --no-cache                                # ESLint (must pass with 0 errors before finishing)
npm test                                                # Runs node --test tests/*.test.mjs
npx expo export --platform web --output-dir /tmp/hm-web # Web bundle smoke check
npx expo-doctor                                         # Diagnose dependency/config issues
```

For EAS cloud builds, run `npx eas-cli@latest <command>` rather than assuming a global `eas` binary.

## Backend Commands (`cd backend`)

The virtualenv `backend/.venv` is managed by **`uv`** (there is no `.venv/bin/pip`):

```bash
uv pip install --python .venv/bin/python <package>                         # Install into backend/.venv
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8019 --no-access-log
.venv/bin/ruff check .                                                     # Fast Python lint
.venv/bin/mypy app                                                         # Static type check
.venv/bin/pytest -v                                                        # Full backend test suite (SQLite)
```

## Database & Safety Rules

- Local PostgreSQL runs in Docker container **`healthmate-ceo-db`** on **`127.0.0.1:55489`**. Do **not** run `docker compose up` with default ports (`5432`/`6379` are used by another stack on this Mac).
- Alembic migrations must remain **additive** and compatible with **both PostgreSQL/PostGIS and SQLite** (`checkfirst=True` / `sa.inspect(...)` column guards).
- Current Alembic head: `0012_multi_system_medical_ecosystem`.
- Run schema migrations against `healthmate-ceo-db` using `~/.healthmate-local-admin.env` when `hm_runtime` lacks DDL permissions, and grant `SELECT, INSERT, UPDATE, DELETE` on any newly created tables to `hm_runtime`.
- **Never** print, log, commit, or expose values from `backend/.env`, `~/.healthmate-local-admin.env`, or `~/.healthmate-ceo-credentials.tsv`.
- **Demo login:** `POST /api/v1/auth/demo-login` is dev-only, loopback-only, and patient-only.
- **Clinical safety:** Preserve strict RBAC, ownership checks, female-only gating on `/api/v1/pregnancy/*` (HTTP `403` for non-female profiles), and deterministic educational disclaimers across clinical features.

## Nested Agent Guides

Use progressive disclosure — read the matching sub-guide before editing inside either app:

- [backend/AGENTS.md](backend/AGENTS.md) — FastAPI performance, N+1 batching, PHI `no-store` caching rules, and Alembic/SQLite safety.
- [frontend/AGENTS.md](frontend/AGENTS.md) — PraanaLoop theme purity, `apiClient.js` deduplication/caching rules, and navigation invariants.
- [DESIGN.md](DESIGN.md) — Color roles, contrast rules, typography, and surface depth tokens.

## Verification Checklist

Before declaring any code task done:
- Frontend changes: run `npx expo lint --no-cache` and `npm test` inside `frontend/`.
- Backend changes: run `.venv/bin/ruff check .` (on touched files) and `.venv/bin/pytest -v` inside `backend/`.
- Never commit, push, reset, or drop database volumes unless explicitly asked.
