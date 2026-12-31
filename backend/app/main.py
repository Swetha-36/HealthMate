"""HealthMate Python FastAPI entrypoint."""
import hashlib
import logging
import re
import secrets
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse, Response
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.db.session import get_db
from app.models import care_workflows as _care_workflow_models  # noqa: F401
from app.routers import (
    ambulances,
    auth_patients,
    blood,
    care_workflows,
    caretakers,
    diagnostics_recovery,
    doctors_appointments,
    ecosystem_portals,
    emergency,
    extended_features,
    home_care,
    hospitals,
    lifeline,
    maps,
    medical_systems,
    medmini,
    newborn_screening,
    patient_family,
    pharmacy,
    pregnancy,
    privacy,
    services,
    telehealth_chat,
    vitals,
)
from app.websocket.routes import router as ws_router

settings = get_settings()
logger = logging.getLogger("healthmate.api")
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)

_DYNAMIC_SEGMENT_RE = re.compile(
    r"/(lifeline/(?:cases|holds|beds|bridge/(?:donor|requester|pharmacy))|diagnostics/(?:staff/)?bookings|pharmacy/(?:staff/)?orders|admin/facility-assignments|emergency|emergency-requests|ambulances(?:/assignments)?|medical-documents|appointments|patients|family|notifications)/([^/]+)"
)


def _redact_path(request: Request|str) -> str:
    if isinstance(request,str):
        return _DYNAMIC_SEGMENT_RE.sub(r"/\1/:id",request)
    return getattr(request.scope.get("route"),"path","<unmatched>")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings.assert_production_ready()
    yield


is_prod = settings.environment in {"production","staging"}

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


def handle_rate_limit(request: Request, exc: Exception) -> Response:
    if not isinstance(exc, RateLimitExceeded):
        raise exc
    return _rate_limit_exceeded_handler(request, exc)


app.add_exception_handler(RateLimitExceeded, handle_rate_limit)


@app.exception_handler(pregnancy.FemaleProfileRequiredError)
async def pregnancy_female_gate_handler(_request: Request, exc: pregnancy.FemaleProfileRequiredError):
    return JSONResponse(
        status_code=403,
        content={"detail": exc.message, "error": exc.message},
    )


@app.exception_handler(RequestValidationError)
async def invalid_payload(request:Request,exc:RequestValidationError):
    # Pydantic errors can include passwords, medical text and contact details.
    return JSONResponse(status_code=422,content={"detail":"Invalid request","errors":[{"type":x["type"],"field":str(x["loc"][0]) if x["loc"] else "body"} for x in exc.errors()]},headers={"Cache-Control":"no-store"})


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, _exc: Exception):
    req_id = getattr(request.state, "request_id", None) or secrets.token_hex(6)
    logger.error("Unhandled server exception request_id=%s path=%s", req_id, _redact_path(request))
    return JSONResponse(
        status_code=500,headers={"Cache-Control":"no-store"},
        content={"detail": "An internal server error occurred.", "requestId": req_id},
    )


PUBLIC_CATALOG_CACHE_CONTROL = "public, max-age=60, stale-while-revalidate=300"
PUBLIC_CATALOG_PREFIXES = (
    f"{settings.api_v1_prefix}/medical-systems",
    f"{settings.api_v1_prefix}/medmini/kb-index",
    f"{settings.api_v1_prefix}/taxonomy/",
    f"{settings.api_v1_prefix}/services/categories",
    f"{settings.api_v1_prefix}/childcare/specialties",
    f"{settings.api_v1_prefix}/childcare/problems",
    f"{settings.api_v1_prefix}/childcare/otc-medications",
    f"{settings.api_v1_prefix}/childcare/vaccines",
    f"{settings.api_v1_prefix}/newborn-screening/catalog",
)


def _is_public_catalog_path(path: str) -> bool:
    for prefix in PUBLIC_CATALOG_PREFIXES:
        if prefix.endswith("/"):
            if path.startswith(prefix):
                return True
        elif path == prefix or path.startswith(f"{prefix}/"):
            return True
    return False


def _apply_common_headers(response: Response, request_id: str) -> None:
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    if settings.environment in {"production","staging"}:
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"


def _if_none_match_matches(header_value: str | None, etag: str) -> bool:
    if not header_value:
        return False
    return any(tag.strip() == etag for tag in header_value.split(","))


@app.middleware("http")
async def request_context_middleware(request: Request, call_next):
    request_id = f"req_{secrets.token_hex(6)}"
    request.state.request_id = request_id
    started = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = round((time.perf_counter() - started) * 1000, 1)

    if (
        request.method == "GET"
        and not request.headers.get("authorization")
        and response.status_code == 200
        and _is_public_catalog_path(request.url.path)
    ):
        body = b""
        async for chunk in response.body_iterator:
            body += chunk if isinstance(chunk, (bytes, bytearray)) else chunk.encode("utf-8")
        etag = f'W/"{hashlib.sha256(body).hexdigest()[:16]}"'
        preserved_headers = {
            k: v
            for k, v in response.headers.items()
            if k.lower() not in {"content-length", "content-encoding", "cache-control", "etag"}
        }
        preserved_headers["Cache-Control"] = PUBLIC_CATALOG_CACHE_CONTROL
        preserved_headers["ETag"] = etag
        preserved_headers["Vary"] = "Accept-Encoding"

        if _if_none_match_matches(request.headers.get("if-none-match"), etag):
            not_modified_headers = {
                k: v
                for k, v in preserved_headers.items()
                if k.lower() != "content-type"
            }
            not_modified = Response(status_code=304, headers=not_modified_headers)
            _apply_common_headers(not_modified, request_id)
            logger.info("%s %s status=304 ms=%s req_id=%s", request.method, _redact_path(request), elapsed_ms, request_id)
            return not_modified

        cached_response = Response(
            content=body,
            status_code=response.status_code,
            headers=preserved_headers,
            media_type=response.media_type,
        )
        _apply_common_headers(cached_response, request_id)
        logger.info("%s %s status=%s ms=%s req_id=%s", request.method, _redact_path(request), cached_response.status_code, elapsed_ms, request_id)
        return cached_response

    response.headers["Cache-Control"] = "no-store"
    _apply_common_headers(response, request_id)
    # Never log headers, request bodies, tokens, path identifiers, or PHI fields
    logger.info("%s %s status=%s ms=%s req_id=%s", request.method, _redact_path(request), response.status_code, elapsed_ms, request_id)
    return response


allowed_origins = settings.cors_origin_list()
allow_wildcard = "*" in allowed_origins or not allowed_origins

app.add_middleware(SlowAPIMiddleware)
app.add_middleware(GZipMiddleware, minimum_size=500)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"] if allow_wildcard else allowed_origins,
    allow_credentials=False if allow_wildcard else True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=[
        "Authorization",
        "Content-Type",
        "X-Request-ID",
        "If-None-Match",
        "Idempotency-Key",
        "X-Correlation-Id",
        "X-Tenant-Id",
    ],
    expose_headers=["ETag", "X-Request-ID", "X-Correlation-Id"],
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
    privacy.router,
    care_workflows.router,
    services.router,
    blood.router,
    caretakers.router,
    ecosystem_portals.router,
    lifeline.router,
    extended_features.router,
    auth_patients.router,
    patient_family.router,
    pharmacy.router,
    home_care.router,
    diagnostics_recovery.router,
    hospitals.router,
    doctors_appointments.router,
    medical_systems.router,
    medmini.router,
    newborn_screening.router,
    maps.router,
    emergency.router,
    ambulances.router,
    pregnancy.router,
    vitals.router,
    telehealth_chat.router,
):
    app.include_router(r, prefix=settings.api_v1_prefix)
app.include_router(ws_router)
