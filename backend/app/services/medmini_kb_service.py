"""Modular markdown knowledge base loader, progressive selector, Gemini chat & ₹0 local_md fallback."""
import logging
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any, Dict, Optional

import httpx

from app.core.config import get_settings
from app.services.medical_systems_seed import RED_FLAG_KEYWORDS

logger = logging.getLogger("healthmate.medmini.kb")

KB_DIR = Path(__file__).resolve().parent.parent / "medmini_kb"
GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"


@dataclass(frozen=True)
class KbDocument:
    id: str
    filename: str
    title: str
    route: str
    tour_id: Optional[str]
    keywords: tuple[str, ...]
    body: str


def _parse_frontmatter(raw: str) -> tuple[dict[str, str], str]:
    match = re.match(r"^---\s*\n(.*?)\n---\s*\n(.*)$", raw, flags=re.DOTALL)
    if not match:
        return {}, raw.strip()
    meta: dict[str, str] = {}
    for line in match.group(1).splitlines():
        if ":" not in line:
            continue
        k, v = line.split(":", 1)
        meta[k.strip().lower()] = v.strip().strip('"').strip("'")
    return meta, match.group(2).strip()


def _extract_title(body: str, fallback: str) -> str:
    for line in body.splitlines():
        stripped = line.strip()
        if stripped.startswith("# "):
            return stripped[2:].strip()
    return fallback


def _clean_for_voice(text: str) -> str:
    cleaned = re.sub(r"[*_`#>]+", "", text)
    cleaned = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned[:420]


@lru_cache(maxsize=1)
def load_kb_documents() -> tuple[KbDocument, list[KbDocument]]:
    index_path = KB_DIR / "INDEX.md"
    index_raw = index_path.read_text(encoding="utf-8") if index_path.exists() else ""
    idx_meta, idx_body = _parse_frontmatter(index_raw)
    index_doc = KbDocument(
        id=idx_meta.get("id", "index"),
        filename="INDEX.md",
        title=_extract_title(idx_body, "MedMini Master Knowledge Index"),
        route=idx_meta.get("route", "Home"),
        tour_id=idx_meta.get("tour_id", "Home"),
        keywords=(),
        body=idx_body,
    )

    modules: list[KbDocument] = []
    for path in sorted(KB_DIR.glob("*.md")):
        if path.name == "INDEX.md":
            continue
        meta, body = _parse_frontmatter(path.read_text(encoding="utf-8"))
        raw_kws = meta.get("keywords", "")
        keywords = tuple(k.strip().lower() for k in raw_kws.split(",") if k.strip())
        modules.append(
            KbDocument(
                id=meta.get("id", path.stem),
                filename=path.name,
                title=_extract_title(body, path.stem.replace("_", " ").title()),
                route=meta.get("route", "Home"),
                tour_id=meta.get("tour_id") or None,
                keywords=keywords,
                body=body,
            )
        )
    return index_doc, modules


def get_kb_index_payload() -> dict[str, Any]:
    index_doc, modules = load_kb_documents()
    return {
        "version": "1.0.0",
        "indexFile": index_doc.filename,
        "title": index_doc.title,
        "moduleCount": len(modules),
        "tourIds": sorted({m.tour_id for m in modules if m.tour_id}),
        "modules": [
            {
                "id": m.id,
                "filename": m.filename,
                "title": m.title,
                "route": m.route,
                "tourId": m.tour_id,
                "keywords": list(m.keywords[:12]),
            }
            for m in modules
        ],
    }


def _select_relevant_modules(query: str, screen: str) -> list[KbDocument]:
    _, modules = load_kb_documents()
    q_low = (query or "").strip().lower()
    screen_low = (screen or "").strip().lower()

    scored: list[tuple[int, KbDocument]] = []
    for mod in modules:
        score = 0
        if screen_low and mod.route.lower() == screen_low:
            score += 4
        for kw in mod.keywords:
            if kw and kw in q_low:
                score += 6 if " " in kw else 4
        if mod.id.replace("_", " ") in q_low:
            score += 5
        if score > 0:
            scored.append((score, mod))

    scored.sort(key=lambda item: (-item[0], item[1].filename))
    if not scored:
        fallback = next((m for m in modules if m.route.lower() == "home"), modules[0] if modules else None)
        return [fallback] if fallback else []
    return [doc for _, doc in scored[:2]]


def _detect_red_flag(query: str) -> bool:
    q_low = (query or "").strip().lower()
    return any(kw in q_low for kw in RED_FLAG_KEYWORDS)


def _wants_tour(query: str) -> bool:
    q_low = (query or "").strip().lower()
    return bool(
        re.search(
            r"\b(tour|walkthrough|guide|show me|how (?:do i|to)|tutorial|where (?:is|can i)|find|book|explore|navigate)\b",
            q_low,
        )
    )


def _resolve_suggested_action(doc: Optional[KbDocument], is_emergency: bool) -> Optional[dict[str, str]]:
    if is_emergency:
        return {"type": "OPEN_EMERGENCY_CARD", "label": "Open Emergency SOS"}
    if not doc:
        return None
    mapping = {
        "multi_system_doctors": {"type": "OPEN_APPOINTMENTS", "label": "Explore Doctors"},
        "pharmacy_refills": {"type": "OPEN_PHARMACY_REFILL", "label": "Open Pharmacy"},
        "home_care": {"type": "OPEN_HOME_CARE_CARETAKER", "label": "Browse Home Care"},
        "diagnostics_recovery": {"type": "OPEN_DIAGNOSTICS", "label": "Open Diagnostics"},
        "emergency_sos": {"type": "OPEN_EMERGENCY_CARD", "label": "Open Emergency Card"},
    }
    return mapping.get(doc.id)


def _synthesize_local_md(
    query: str,
    selected: list[KbDocument],
    is_emergency: bool,
    wants_tour: bool,
    context_summary: Optional[Dict[str, Any]],
) -> dict[str, Any]:
    if is_emergency:
        reply = (
            "Acute emergency symptoms need immediate medical attention. "
            "Please open Emergency SOS or go directly to the nearest 24/7 Allopathy ER hospital (or call 108 / 112 in India). "
            "I cannot diagnose symptoms—please get urgent clinician care right away."
        )
        return {
            "reply": reply,
            "voiceScript": _clean_for_voice(reply),
            "suggestedTourId": None,
            "suggestedAction": _resolve_suggested_action(None, True),
            "kbSources": ["INDEX.md", "emergency_sos.md"],
            "source": "local_md",
        }

    primary = selected[0] if selected else None
    kb_sources = ["INDEX.md", *[m.filename for m in selected]]

    summary_lines: list[str] = []
    if primary:
        # Extract first concise overview/bullet sentences from the matched .md module
        for line in primary.body.splitlines():
            clean = line.strip()
            if not clean or clean.startswith("#"):
                continue
            if clean.startswith("- "):
                clean = clean[2:].strip()
            if clean.lower().startswith("educational") or clean.lower().startswith("prescription medicines"):
                continue
            summary_lines.append(re.sub(r"\*\*|`", "", clean))
            if len(summary_lines) >= 2:
                break

    if primary and primary.id == "multi_system_doctors":
        reply = (
            "HealthMate connects you with verified doctors across Allopathy (NMC), Ayurveda (NCISM), "
            "Homeopathy (NCH), Unani, Siddha, Naturopathy, Dental (DCI), and Physiotherapy (NCAHP). "
            "Tap a system pill or use Compare Systems to filter by role, language, and fee. "
            "For acute emergencies, always use Emergency SOS and 24/7 Allopathy ER."
        )
    elif primary and primary.id == "home_dashboard":
        reply = (
            "On Home, use Caring for at the top to switch between yourself and your parents, "
            "tap any time on the navy Dose card to review today's medicines, and use Quick Services "
            "for Pharmacy, Home Care, Diagnostics, or Recovery. Remember, this is read-only guidance."
        )
    elif summary_lines:
        reply = " ".join(summary_lines)
        if "diagnos" not in reply.lower():
            reply += " (Educational guidance only—please confirm clinical decisions with your doctor.)"
    else:
        reply = (
            "I’m MedMini, your read-only HealthMate guide. I can walk you through Home, Multi-System Doctors, "
            "Pharmacy refills, Home Care, Diagnostics, Family Hub, or Emergency SOS. (Educational guidance only.)"
        )

    if context_summary and isinstance(context_summary, dict):
        doses_taken = context_summary.get("dosesTaken")
        doses_total = context_summary.get("dosesTotal")
        if "dose" in (query or "").lower() and doses_total is not None and doses_taken is not None:
            reply = f"You have logged {doses_taken} of {doses_total} doses scheduled today. " + reply

    suggested_tour = None
    if wants_tour and primary and primary.tour_id in {"Home", "Appointments"}:
        suggested_tour = primary.tour_id
    elif wants_tour and primary:
        suggested_tour = primary.tour_id

    return {
        "reply": reply,
        "voiceScript": _clean_for_voice(reply),
        "suggestedTourId": suggested_tour,
        "suggestedAction": _resolve_suggested_action(primary, False),
        "kbSources": kb_sources,
        "source": "local_md",
    }


async def answer_medmini_chat(
    *,
    query: str,
    screen: str = "Home",
    language: str = "en-IN",
    context_summary: Optional[Dict[str, Any]] = None,
) -> dict[str, Any]:
    index_doc, _ = load_kb_documents()
    selected = _select_relevant_modules(query, screen)
    is_emergency = _detect_red_flag(query)
    wants_tour = _wants_tour(query)

    # Always short-circuit acute emergency red flags deterministically (never wait on LLM)
    if is_emergency:
        return _synthesize_local_md(query, selected, True, False, context_summary)

    settings = get_settings()
    api_key = (settings.gemini_api_key or "").strip()
    if not api_key:
        return _synthesize_local_md(query, selected, False, wants_tour, context_summary)

    kb_context = "\n\n".join(
        [
            f"### {index_doc.filename}\n{index_doc.body}",
            *[f"### {doc.filename}\n{doc.body}" for doc in selected],
        ]
    )
    safe_ctx = context_summary or {}
    system_prompt = (
        "You are MedMini, HealthMate's warm, calm, respectful Indian family care assistant. "
        "Reply in 1–3 concise, voice-friendly sentences strictly grounded in the provided markdown knowledge base. "
        "Never diagnose, prescribe, change doses, or claim to perform bookings/orders silently. "
        f"Preferred response language: {language}.\n\n{kb_context}"
    )
    user_prompt = (
        f"Current screen: {screen}\n"
        f"Read-only summary context: {safe_ctx}\n"
        f"User question: {query}"
    )

    model = (settings.gemini_model or "gemini-3.5-flash-lite").strip()
    endpoint = f"{GEMINI_BASE_URL}/{model}:generateContent"
    payload = {
        "system_instruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {"temperature": 0.3, "maxOutputTokens": 220},
    }

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            res = await client.post(
                endpoint,
                headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
                json=payload,
            )
            if res.status_code != 200:
                logger.info("Gemini fallback status=%s model=%s", res.status_code, model)
                return _synthesize_local_md(query, selected, False, wants_tour, context_summary)
            body = res.json()
            candidates = body.get("candidates") or []
            parts = ((candidates[0].get("content") or {}).get("parts") or []) if candidates else []
            text = " ".join(str(p.get("text", "")).strip() for p in parts if p.get("text")).strip()
            if not text:
                return _synthesize_local_md(query, selected, False, wants_tour, context_summary)
            primary = selected[0] if selected else None
            return {
                "reply": text,
                "voiceScript": _clean_for_voice(text),
                "suggestedTourId": primary.tour_id if (wants_tour and primary) else None,
                "suggestedAction": _resolve_suggested_action(primary, False),
                "kbSources": ["INDEX.md", *[m.filename for m in selected]],
                "source": "gemini_md",
            }
    except Exception:
        logger.info("Gemini unavailable; falling back to local_md")
        return _synthesize_local_md(query, selected, False, wants_tour, context_summary)
