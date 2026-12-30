# HealthMate ecosystem stabilization

Branch `fix/healthmate-ecosystem-stabilization` starts at `1053163`. This pass covers the existing Expo app and FastAPI backend. The separate provider application remains untouched.

## What changed

| Pass | Scope | Verification |
| --- | --- | --- |
| 0A | Reconciled imports, dependencies and shared backend definitions after the merge. | Check the existing lockfile with `npm ls --all` and the Python environment with `uv pip check --python .venv/bin/python`. |
| 0B | Restored 15 mapped tables and three nullable staff links. Added migration `0018_ecosystem` and explicit SQLite demo fixtures. | Tested fresh and populated SQLite databases and a disposable PostGIS 3.4 database on PostgreSQL 16. |
| 0C | Registered services, blood, caretakers and ecosystem portals. Connected 24 client URL patterns and 11 screens. | Opened seven local patient screens and signed in to four staff dashboards against isolated FastAPI fixtures. |
| 0D | Corrected type errors, stale assignment handling, booking transitions and feedback routing. | Run both suites, lint, mypy and Expo exports as described below. |

## Where to start

- Patients open **Profile → Healthcare services** to browse the directory, book services, find blood, register as donors, browse or book caretakers, and request scheduled transport.
- Staff open **Log In → Staff Portal → Providers & Admin**. A provisioned account determines the dashboard. A nurse opens the provider portal, blood bank staff open inventory and requests, caretakers open assigned shifts, and admins open their role-specific controls.
- Local demo data fills missing storage keys. Existing values, including empty collections, are retained. Remote staff permissions are checked against the current account and its assignment.
- Scheduled ambulance bookings remain separate from acute Lifeline dispatch. A request starts in `Requested`. An unassigned crew sees no patient identity, phone, notes or street addresses. A successful acceptance assigns the crew and rejects a repeated acceptance.
- Existing catalog consumers keep `GET /api/v1/services/categories`. Booking specialties use `GET /api/v1/services/booking-categories`.

## Database rollout

Use a restored staging copy first. Record the active Alembic revision and take a verified backup before any shared deployment. Check that existing ecosystem tables, if present, match the mapped columns. The migration skips pre-existing tables and does not reconcile arbitrary schema drift.

From `backend/`, check the target with `.venv/bin/alembic current`. Upgrade a reviewed copy from `0017_lifeline_pass3_ops` with `.venv/bin/alembic upgrade head` and verify `0018_ecosystem` before starting the updated API. Compare record counts and assignment links. SQLite installations with custom user triggers or enforced foreign keys may require a reviewed offline migration for the role constraint.

A downgrade retains the additive tables, columns and widened role constraint. It stops when ecosystem roles or assignments exist. Never remove records to force a downgrade. Use the verified backup for an exact schema rollback.

The optional `seed_ecosystem_catalog` helper in `scripts/seed_and_migrate.py` is for disposable SQLite fixtures only. It runs after the baseline catalog in the ecosystem tests. Real staff and partner records require provisioning. Starting the API does not populate provider data.

## Repeatable checks

Run from `backend/` with test settings, isolated storage and no shared Redis connection.

```sh
uv pip check --python .venv/bin/python
.venv/bin/ruff check .
.venv/bin/mypy app
.venv/bin/python -m pytest -q
.venv/bin/alembic heads
```

Run from `frontend/` with the intended public API configuration.

```sh
npm ls --all
npm test
npx --no-install expo lint --no-cache
npx --no-install expo export --platform web
npx --no-install expo export --platform android
npx --no-install expo export --platform ios
```

The browser checks used synthetic accounts and loopback traffic. Native exports verify bundling. Device permissions, live partner integrations, production data migration and formal AarogyaTwin v2 acceptance and recovery scenarios remain separate verification work.
