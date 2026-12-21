"""Environment-driven application configuration."""
from functools import lru_cache
from pathlib import Path
from typing import Optional

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    environment: str = Field(default="development", alias="ENVIRONMENT")
    app_name: str = Field(default="HealthMate API", alias="APP_NAME")
    api_v1_prefix: str = Field(default="/api/v1", alias="API_V1_PREFIX")
    port: int = Field(default=8000, alias="PORT")

    database_url: str = Field(
        default="postgresql+psycopg://healthmate_user:healthmate_dev_pass@localhost:5432/healthmate",
        alias="DATABASE_URL",
    )

    jwt_secret_key: str = Field(
        default="dev-only-ephemeral-healthmate-jwt-key-32bytes",
        alias="JWT_SECRET_KEY",
    )
    jwt_algorithm: str = Field(default="HS256", alias="JWT_ALGORITHM")
    jwt_expire_minutes: int = Field(default=720, alias="JWT_EXPIRE_MINUTES")
    encryption_key: str = Field(
        default="dev-only-ephemeral-healthmate-aes256-key",
        alias="ENCRYPTION_KEY",
    )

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

    @field_validator("environment")
    @classmethod
    def validate_prod_secrets(cls, value: str) -> str:
        return value.strip().lower()

    def assert_production_ready(self) -> None:
        if self.environment == "production":
            if "dev-only" in self.jwt_secret_key or "change-me" in self.jwt_secret_key or len(self.jwt_secret_key) < 32:
                raise RuntimeError("JWT_SECRET_KEY must be set (>= 32 chars) in production.")
            if "dev-only" in self.encryption_key or "change-me" in self.encryption_key or len(self.encryption_key) < 24:
                raise RuntimeError("ENCRYPTION_KEY must be securely configured in production.")


@lru_cache
def get_settings() -> Settings:
    return Settings()
