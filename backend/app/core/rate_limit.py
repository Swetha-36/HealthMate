"""Rate limiter singleton built on slowapi."""
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.core.config import get_settings

settings = get_settings()

limiter_kwargs: dict = {
    "key_func": get_remote_address,
    "default_limits": [settings.rate_limit_default],
    "in_memory_fallback_enabled": True,
    "in_memory_fallback": [settings.rate_limit_default],
}
if settings.redis_url and settings.redis_url.strip():
    limiter_kwargs["storage_uri"] = settings.redis_url.strip()

limiter = Limiter(**limiter_kwargs)
