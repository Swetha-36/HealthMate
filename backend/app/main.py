"""HealthMate Python FastAPI entrypoint."""
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.routers import (
    ambulances,
    auth_patients,
    doctors_appointments,
    emergency,
    hospitals,
    maps,
)
from app.core.rate_limit import limiter
from app.db.session import get_db
from app.websocket.routes import router as ws_router

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings.assert_production_ready()
    yield


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description=(
        "HealthMate / MediConnect Healthcare Platform Backend — PostgreSQL + PostGIS spatial "
        "hospital discovery, Google Maps proxy, Doctor & Appointment scheduling, Emergency SOS "
        "dispatch with encrypted scoped QR consent, and real-time FastAPI WebSocket ambulance tracking."
    ),
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get(f"{settings.api_v1_prefix}/health", tags=["Health"])
def health_check(db: Session = Depends(get_db)):
    dialect = db.bind.dialect.name if db.bind else "unknown"
    db.execute(text("SELECT 1"))
    return {
        "status": "ok",
        "backend": "python-fastapi",
        "database": dialect,
        "realtime": "websockets",
        "googleMapsConfigured": bool((settings.google_maps_api_key or "").strip()),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


for r in (
    auth_patients.router,
    hospitals.router,
    doctors_appointments.router,
    maps.router,
    emergency.router,
    ambulances.router,
):
    app.include_router(r, prefix=settings.api_v1_prefix)
app.include_router(ws_router)
