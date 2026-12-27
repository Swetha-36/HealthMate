"""HealthMate Python FastAPI entrypoint."""
import logging
import secrets
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.db.session import get_db
from app.routers import (
    ambulances,
    auth_patients,
    diagnostics_recovery,
    doctors_appointments,
    emergency,
    extended_features,
    home_care,
    hospitals,
    maps,
    medical_systems,
    patient_family,
    pharmacy,
    pregnancy,
    telehealth_chat,
    vitals,
)
from app.websocket.routes import router as ws_router

settings = get_settings()
logger = logging.getLogger("healthmate.api")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings.assert_production_ready()
    yield


is_prod = settings.environment == "production"

app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description=(
        "HealthMate / MediConnect Healthcare Platform Backend — PostgreSQL + PostGIS spatial "
        "hospital discovery, Google Maps proxy, Doctor & Appointment scheduling, Emergency SOS "
        "dispatch with encrypted scoped QR consent, and real-time FastAPI WebSocket ambulance tracking."
    ),
    docs_url=None if is_prod else "/docs",
    redoc_url=None if is_prod else "/redoc",
    openapi_url=None if is_prod else "/openapi.json",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)


@app.exception_handler(pregnancy.FemaleProfileRequiredError)
async def pregnancy_female_gate_handler(_request: Request, exc: pregnancy.FemaleProfileRequiredError):
    return JSONResponse(
        status_code=403,
        content={"detail": exc.message, "error": exc.message},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, _exc: Exception):
    req_id = getattr(request.state, "request_id", None) or secrets.token_hex(6)
    logger.error("Unhandled server exception request_id=%s path=%s", req_id, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal server error occurred.", "requestId": req_id},
    )


@app.middleware("http")
async def request_context_middleware(request: Request, call_next):
    request_id = f"req_{secrets.token_hex(6)}"
    request.state.request_id = request_id
    started = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = round((time.perf_counter() - started) * 1000, 1)
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    if settings.environment == "production":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    # Never log headers, request bodies, tokens, or PHI fields
    logger.info("%s %s status=%s ms=%s req_id=%s", request.method, request.url.path, response.status_code, elapsed_ms, request_id)
    return response


allowed_origins = settings.cors_origin_list()
allow_wildcard = "*" in allowed_origins or not allowed_origins

app.add_middleware(SlowAPIMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if allow_wildcard else allowed_origins,
    allow_credentials=False if allow_wildcard else True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
)


@app.get(f"{settings.api_v1_prefix}/health", tags=["Health"])
def health_check(db: Session = Depends(get_db)):
    dialect = db.bind.dialect.name if db.bind else "unknown"
    db.execute(text("SELECT 1"))
    integrations = settings.integration_status()
    return {
        "status": "ok",
        "backend": "python-fastapi",
        "database": dialect,
        "realtime": "websockets",
        "googleMapsConfigured": integrations["googleMapsConfigured"],
        "integrations": integrations,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


for r in (
    extended_features.router,
    auth_patients.router,
    patient_family.router,
    pharmacy.router,
    home_care.router,
    diagnostics_recovery.router,
    hospitals.router,
    doctors_appointments.router,
    medical_systems.router,
    maps.router,
    emergency.router,
    ambulances.router,
    pregnancy.router,
    vitals.router,
    telehealth_chat.router,
):
    app.include_router(r, prefix=settings.api_v1_prefix)
app.include_router(ws_router)
