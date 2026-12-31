"""Environment-driven application configuration."""
from functools import lru_cache
from pathlib import Path
from typing import List, Optional

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url

BASE_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    environment: str = Field(default="development", alias="ENVIRONMENT")
    privacy_officers: str = Field(default="",alias="PRIVACY_OFFICER_IDS")
    privacy_contact: str = Field(default="",alias="PRIVACY_CONTACT")
    approved_processors: str = Field(default="",alias="APPROVED_PROCESSORS")
    app_name: str = Field(default="HealthMate API", alias="APP_NAME")
    api_v1_prefix: str = Field(default="/api/v1", alias="API_V1_PREFIX")
    port: int = Field(default=8000, alias="PORT")
    cors_origins: str = Field(
        default="http://localhost:8081,http://127.0.0.1:8081,http://localhost:19006,http://127.0.0.1:19006",
        alias="CORS_ORIGINS",
    )

    database_url: str = Field(
        default="postgresql+psycopg://healthmate_user:healthmate_dev_pass@localhost:5432/healthmate",
        alias="DATABASE_URL",
    )

    jwt_secret_key: str = Field(
        default="dev-only-ephemeral-healthmate-jwt-key-32bytes",
        alias="JWT_SECRET_KEY",
    )
    jwt_algorithm: str = Field(default="HS256", alias="JWT_ALGORITHM")
    jwt_expire_minutes: int = Field(default=15, ge=1, alias="JWT_EXPIRE_MINUTES")
    previous_keys: list[str] = Field(default_factory=list, alias="PREVIOUS_ENCRYPTION_KEYS", repr=False)
    encryption_key: str = Field(
        default="dev-only-ephemeral-healthmate-aes256-key",
        alias="ENCRYPTION_KEY",
    )

    upload_dir: str = Field(default="uploads/medical_documents", alias="UPLOAD_DIR")
    max_upload_bytes: int = Field(default=10 * 1024 * 1024, alias="MAX_UPLOAD_BYTES")
    default_page_limit: int = Field(default=50, alias="DEFAULT_PAGE_LIMIT")

    google_maps_api_key: str = Field(default="", alias="GOOGLE_MAPS_API_KEY")
    google_places_base_url: str = Field(
        default="https://places.googleapis.com/v1",
        alias="GOOGLE_PLACES_BASE_URL",
    )
    google_routes_base_url: str = Field(
        default="https://routes.googleapis.com/directions/v2:computeRoutes",
        alias="GOOGLE_ROUTES_BASE_URL",
    )
    google_geocode_base_url: str = Field(
        default="https://maps.googleapis.com/maps/api/geocode/json",
        alias="GOOGLE_GEOCODE_BASE_URL",
    )

    redis_url: Optional[str] = Field(default=None, alias="REDIS_URL")
    celery_enabled: bool = Field(default=False, alias="CELERY_ENABLED")
    sos_escalation_timeout_seconds: int = Field(default=120, alias="SOS_ESCALATION_TIMEOUT_SECONDS")

    rate_limit_default: str = Field(default="120/minute", alias="RATE_LIMIT_DEFAULT")
    rate_limit_auth: str = Field(default="20/minute", alias="RATE_LIMIT_AUTH")
    rate_limit_sos: str = Field(default="15/minute", alias="RATE_LIMIT_SOS")
    dev_seed_password: str = Field(default="DemoCare@2026", alias="HEALTHMATE_DEV_SEED_PASSWORD")

    # Optional outbound email (SMTP), push (Firebase FCM), and AI assistant (Gemini)
    smtp_host: str = Field(default="", alias="SMTP_HOST")
    smtp_port: int = Field(default=587, alias="SMTP_PORT")
    smtp_user: str = Field(default="", alias="SMTP_USER")
    smtp_password: str = Field(default="", alias="SMTP_PASSWORD")
    smtp_from_email: str = Field(default="", alias="SMTP_FROM_EMAIL")
    smtp_use_tls: bool = Field(default=True, alias="SMTP_USE_TLS")

    firebase_project_id: str = Field(default="", alias="FIREBASE_PROJECT_ID")
    firebase_credentials_json: str = Field(default="", alias="FIREBASE_CREDENTIALS_JSON")

    gemini_api_key: str = Field(default="", alias="GEMINI_API_KEY")
    gemini_model: str = Field(default="gemini-3.5-flash-lite", alias="GEMINI_MODEL")

    # Optional ₹0-first MedMini TTS providers (auto | sarvam | fish | edge | local)
    medmini_tts_provider: str = Field(default="auto", alias="MEDMINI_TTS_PROVIDER")
    sarvam_api_key: str = Field(default="", alias="SARVAM_API_KEY")
    sarvam_tts_speaker: str = Field(default="shreya", alias="SARVAM_TTS_SPEAKER")
    fish_api_key: str = Field(default="", alias="FISH_API_KEY")
    fish_voice_id: str = Field(default="", alias="FISH_VOICE_ID")

    # Emergency Lifeline provider flags (default OFF; fail closed on partial config)
    lifeline_push: str = Field(default="0", alias="LIFELINE_PUSH")
    lifeline_push_url: str = Field(
        default="https://exp.host/--/api/v2/push/send",
        alias="LIFELINE_PUSH_URL",
    )
    lifeline_push_receipts_url: str = Field(
        default="https://exp.host/--/api/v2/push/getReceipts",
        alias="LIFELINE_PUSH_RECEIPTS_URL",
    )
    lifeline_push_batch_size: int = Field(default=50, alias="LIFELINE_PUSH_BATCH_SIZE")
    lifeline_push_max_attempts: int = Field(default=5, alias="LIFELINE_PUSH_MAX_ATTEMPTS")
    lifeline_bridge_url: str = Field(default="", alias="LIFELINE_BRIDGE_URL")
    lifeline_bridge_key: str = Field(default="", alias="LIFELINE_BRIDGE_KEY")
    lifeline_bridge_allowed_hosts: str = Field(default="", alias="LIFELINE_BRIDGE_ALLOWED_HOSTS")
    lifeline_bridge_webhook_secret: str = Field(default="", alias="LIFELINE_BRIDGE_WEBHOOK_SECRET")
    lifeline_worker_lease_seconds: int = Field(default=20, alias="LIFELINE_WORKER_LEASE_SECONDS")
    lifeline_worker_stale_seconds: int = Field(default=45, alias="LIFELINE_WORKER_STALE_SECONDS")
    lifeline_disposable_env: str = Field(default="0", alias="LIFELINE_DISPOSABLE_ENV")

    @field_validator("environment")
    @classmethod
    def validate_prod_secrets(cls, value: str) -> str:
        env=value.strip().lower()
        if env not in {"production","staging","development","test","testing","local"}:
            raise ValueError("Unrecognized environment")
        return env

    def cors_origin_list(self) -> List[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    def integration_status(self) -> dict[str, bool]:
        redis_ok = bool((self.redis_url or "").strip())
        return {
            "googleMapsConfigured": bool((self.google_maps_api_key or "").strip()),
            "redisConfigured": redis_ok,
            "celeryEnabled": bool(self.celery_enabled and redis_ok),
            "smtpConfigured": bool((self.smtp_host or "").strip() and (self.smtp_from_email or "").strip()),
            "firebaseConfigured": bool(
                (self.firebase_project_id or "").strip() and (self.firebase_credentials_json or "").strip()
            ),
            "geminiConfigured": bool((self.gemini_api_key or "").strip()),
        }

    def lifeline_status(self) -> dict[str, str | bool]:
        push_flag = str(self.lifeline_push or "0").strip().lower() in {"1", "true", "yes"}
        push_url_ok = (self.lifeline_push_url or "").startswith("https://")
        push_mode = "enabled" if (push_flag and push_url_ok) else ("invalid_partial" if push_flag else "disabled")

        b_url = (self.lifeline_bridge_url or "").strip()
        b_key = (self.lifeline_bridge_key or "").strip()
        if not b_url and not b_key:
            bridge_mode = "disabled"
        elif b_url.startswith("https://") and b_key:
            bridge_mode = "enabled"
        else:
            bridge_mode = "invalid_partial"

        webhook_enabled = bool((self.lifeline_bridge_webhook_secret or "").strip())
        return {
            "pushMode": push_mode,
            "pushEnabled": push_mode == "enabled",
            "bridgeMode": bridge_mode,
            "bridgeEnabled": bridge_mode == "enabled",
            "bridgeWebhookEnabled": webhook_enabled,
        }

    def assert_production_ready(self) -> None:
        if self.environment in {"production","staging"}:
            if not self.cors_origin_list() or not all(x.startswith("https://") for x in self.cors_origin_list()):
                raise RuntimeError("Explicit HTTPS origins required")
            if len(self.previous_keys)>3 or any(len(k)<24 or k in (self.jwt_secret_key, self.encryption_key) or "dev-only" in k or "change-me" in k for k in self.previous_keys):
                raise RuntimeError("Invalid previous encryption keys")
            if self.jwt_expire_minutes>15 or self.jwt_secret_key==self.encryption_key:
                raise RuntimeError("Separate keys and short access sessions required")
            if not self.privacy_contact or not self.privacy_officers.strip():
                raise RuntimeError("Privacy officer and contact required")
            if not (self.redis_url or "").startswith("rediss://"):
                raise RuntimeError("Shared TLS rate-limit store required")
            url=make_url(self.database_url)
            if url.get_backend_name()!="postgresql" or url.query.get("sslmode")!="verify-full" or url.password=="healthmate_dev_pass":
                raise RuntimeError("Verified PostgreSQL connection required")
            if "dev-only" in self.jwt_secret_key or "change-me" in self.jwt_secret_key or len(self.jwt_secret_key) < 32:
                raise RuntimeError("JWT_SECRET_KEY must be set (>= 32 chars) in production.")
            if "dev-only" in self.encryption_key or "change-me" in self.encryption_key or len(self.encryption_key) < 24:
                raise RuntimeError("ENCRYPTION_KEY must be securely configured in production.")
            if "*" in self.cors_origin_list():
                raise RuntimeError("Wildcard CORS_ORIGINS is not permitted in production.")


@lru_cache
def get_settings() -> Settings:
    return Settings()
