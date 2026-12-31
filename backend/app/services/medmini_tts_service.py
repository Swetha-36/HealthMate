"""Patient speech is never cached or retried through a different processor."""
import base64
import logging
import re
from collections import OrderedDict
from typing import Optional

import httpx

from app.core.config import BASE_DIR, get_settings

logger = logging.getLogger("healthmate.medmini.tts")

DISK_CACHE_DIR = BASE_DIR / ".cache" / "medmini_tts"
MAX_RAM_CLIPS = 100

_ram_cache: "OrderedDict[str, tuple[bytes, str]]" = OrderedDict()

EDGE_VOICE_BY_LANG = {
    "en": "en-IN-NeerjaExpressiveNeural",
    "en-in": "en-IN-NeerjaExpressiveNeural",
    "hi": "hi-IN-SwaraNeural",
    "hi-in": "hi-IN-SwaraNeural",
    "te": "te-IN-ShrutiNeural",
    "te-in": "te-IN-ShrutiNeural",
}


def strip_markdown_for_tts(text: str) -> str:
    cleaned = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text or "")
    cleaned = re.sub(r"[*_`#>~]+", "", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def _normalize_sarvam_lang(language: str) -> str:
    low = (language or "en-IN").lower()
    if low.startswith("hi"):
        return "hi-IN"
    if low.startswith("te"):
        return "te-IN"
    return "en-IN"


def _resolve_edge_voice(language: str) -> str:
    low = (language or "en-IN").strip().lower()
    if low in EDGE_VOICE_BY_LANG:
        return EDGE_VOICE_BY_LANG[low]
    prefix = low.split("-", 1)[0]
    return EDGE_VOICE_BY_LANG.get(prefix, "en-IN-NeerjaExpressiveNeural")


async def _synthesize_sarvam(text: str, language: str, api_key: str, speaker: str) -> Optional[bytes]:
    valid_speaker = speaker if speaker in {"shreya", "simran"} else "shreya"
    payload = {
        "inputs": [text],
        "target_language_code": _normalize_sarvam_lang(language),
        "speaker": valid_speaker,
        "model": "bulbul:v4-flash",
        "enable_preprocessing": True,
    }
    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            res = await client.post(
                "https://api.sarvam.ai/text-to-speech",
                headers={"api-subscription-key": api_key, "Content-Type": "application/json"},
                json=payload,
            )
            if res.status_code in {401, 402, 429} or res.status_code != 200:
                logger.info("Sarvam TTS fallthrough status=%s", res.status_code)
                return None
            audios = res.json().get("audios") or []
            if not audios:
                return None
            return base64.b64decode(audios[0])
    except Exception:
        logger.info("Sarvam TTS fallthrough on error/timeout")
        return None


async def _synthesize_fish(text: str, api_key: str, voice_id: str) -> Optional[bytes]:
    payload: dict[str, object] = {"text": text, "format": "mp3"}
    if voice_id:
        payload["reference_id"] = voice_id
    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            res = await client.post(
                "https://api.fish.audio/v1/tts",
                headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                json=payload,
            )
            if res.status_code != 200 or not res.content:
                logger.info("Fish Audio TTS fallthrough status=%s", res.status_code)
                return None
            return res.content
    except Exception:
        logger.info("Fish Audio TTS fallthrough on error/timeout")
        return None


async def _synthesize_edge(text: str, language: str) -> Optional[bytes]:
    try:
        import edge_tts
    except ImportError:
        return None

    voice = _resolve_edge_voice(language)
    try:
        communicate = edge_tts.Communicate(text=text, voice=voice)
        audio_bytes = bytearray()
        async for chunk in communicate.stream():
            if chunk.get("type") == "audio":
                audio_bytes.extend(chunk.get("data") or b"")
        return bytes(audio_bytes) if audio_bytes else None
    except Exception:
        logger.info("Edge Neural TTS fallthrough on error/timeout")
        return None


async def synthesize_speech(
    text: str,
    language: str = "en-IN",
    provider_override: Optional[str] = None,
) -> dict[str, object]:
    """Returns {'audio': bytes, 'provider': str, 'cached': bool} or {'fallbackToLocal': True, 'provider': 'local'}."""
    cleaned = strip_markdown_for_tts(text)
    if not cleaned:
        return {"fallbackToLocal": True, "provider": "local"}

    settings = get_settings()
    mode = (provider_override or settings.medmini_tts_provider or "auto").strip().lower()
    if mode == "local":
        return {"fallbackToLocal": True, "provider": "local"}

    if mode not in {"sarvam","fish","edge"}:
        return {"fallbackToLocal":True,"provider":"local"}
    order=[mode]
    for candidate in order:
        audio: Optional[bytes] = None
        if candidate == "sarvam" and (settings.sarvam_api_key or "").strip():
            audio = await _synthesize_sarvam(
                cleaned,
                language,
                settings.sarvam_api_key.strip(),
                (settings.sarvam_tts_speaker or "shreya").strip(),
            )
        elif candidate == "fish" and (settings.fish_api_key or "").strip():
            audio = await _synthesize_fish(
                cleaned,
                settings.fish_api_key.strip(),
                (settings.fish_voice_id or "").strip(),
            )
        elif candidate == "edge":
            audio = await _synthesize_edge(cleaned, language)

        if audio:
            return {"audio": audio, "provider": candidate, "cached": False}

    return {"fallbackToLocal": True, "provider": "local"}


def clear_tts_ram_cache() -> None:
    _ram_cache.clear()
