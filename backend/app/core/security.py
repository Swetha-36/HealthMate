"""Password hashing, JWT lifecycle, and AES-256-GCM field encryption."""
import base64
import hashlib
import json
import os
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, Optional

import bcrypt
import jwt
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import get_settings


def hash_password(password: str) -> str:
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


def hash_reset_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def create_access_token(payload: Dict[str, Any], expires_minutes: Optional[int] = None) -> str:
    settings = get_settings()
    settings.assert_production_ready()
    exp_delta = timedelta(minutes=expires_minutes or settings.jwt_expire_minutes)
    now = datetime.now(timezone.utc)
    claims = {
        **payload,
        "jti": str(payload.get("jti") or secrets.token_hex(12)),
        "iat": int(now.timestamp()),
        "exp": int((now + exp_delta).timestamp()),
    }
    return jwt.encode(claims, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def decode_access_token(token: str) -> Dict[str, Any]:
    settings = get_settings()
    return jwt.decode(
        token,
        settings.jwt_secret_key,
        algorithms=[settings.jwt_algorithm],
        options={"require": ["exp","iat","jti", "sub", "role"]},
    )


def _derive_aes_key() -> bytes:
    settings = get_settings()
    settings.assert_production_ready()
    return hashlib.sha256(settings.encryption_key.encode("utf-8")).digest()


def _decrypt_payload(nonce: bytes, ciphertext: bytes) -> bytes:
    from cryptography.exceptions import InvalidTag
    try:
        return AESGCM(_derive_aes_key()).decrypt(nonce, ciphertext, None)
    except InvalidTag:
        for previous in get_settings().previous_keys:
            try:
                return AESGCM(hashlib.sha256(previous.encode()).digest()).decrypt(nonce, ciphertext, None)
            except InvalidTag:
                continue
        raise


def encrypt_sensitive_json(data: Dict[str, Any]) -> str:
    key = _derive_aes_key()
    nonce = os.urandom(12)
    aesgcm = AESGCM(key)
    plaintext = json.dumps(data, separators=(",", ":"), sort_keys=True).encode("utf-8")
    ciphertext = aesgcm.encrypt(nonce, plaintext, None)
    return base64.b64encode(nonce + ciphertext).decode("ascii")


def decrypt_sensitive_json(encoded: Optional[str]) -> Optional[Dict[str, Any]]:
    if not encoded:
        return None
    try:
        raw = base64.b64decode(encoded.encode("ascii"))
        nonce, ciphertext = raw[:12], raw[12:]
        plaintext = _decrypt_payload(nonce, ciphertext)
        return json.loads(plaintext.decode("utf-8"))
    except Exception:
        return None


FILE_ENC_MAGIC = b"HM1\x00"


def encrypt_bytes(raw: bytes) -> bytes:
    key = _derive_aes_key()
    nonce = os.urandom(12)
    ciphertext = AESGCM(key).encrypt(nonce, raw, None)
    return FILE_ENC_MAGIC + nonce + ciphertext


def decrypt_bytes(blob: bytes) -> bytes:
    if not blob.startswith(FILE_ENC_MAGIC):
        return blob
    payload = blob[len(FILE_ENC_MAGIC):]
    if len(payload) < 28:
        raise ValueError("Corrupted encrypted file payload.")
    nonce, ciphertext = payload[:12], payload[12:]
    return _decrypt_payload(nonce, ciphertext)
