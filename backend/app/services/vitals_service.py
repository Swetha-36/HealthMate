"""Deterministic clinical classification service for Vitals & Biomarker Trend Hub.

All thresholds are rule-based educational guardrails and never replace clinician evaluation.
"""
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

CLINICAL_DISCLAIMER = (
    "Educational reference range only—confirm abnormal readings and care changes with your physician or OB-GYN."
)

PREGNANCY_BP_WARNING = (
    "BP ≥ 140/90 during pregnancy requires prompt OB-GYN evaluation. "
    "Seek emergency care if paired with severe headache, vision changes, or upper abdominal pain."
)

METRIC_UNITS: Dict[str, str] = {
    "BP": "mmHg",
    "GLUCOSE": "mg/dL",
    "HEART_RATE": "bpm",
    "WEIGHT": "kg",
    "SPO2": "%",
}

METRIC_BOUNDS: Dict[str, tuple[float, float]] = {
    "BP": (60.0, 260.0),
    "GLUCOSE": (30.0, 600.0),
    "HEART_RATE": (30.0, 220.0),
    "WEIGHT": (20.0, 300.0),
    "SPO2": (50.0, 100.0),
}


def validate_vital_bounds(
    metric_type: str, value_primary: float, value_secondary: Optional[float] = None
) -> Optional[str]:
    if metric_type not in METRIC_BOUNDS:
        return f"Unsupported metric type: {metric_type}."
    lo, hi = METRIC_BOUNDS[metric_type]
    if value_primary < lo or value_primary > hi:
        label = "Systolic BP" if metric_type == "BP" else metric_type
        return f"{label} must be between {int(lo)} and {int(hi)} {METRIC_UNITS[metric_type]}."
    if metric_type == "BP":
        if value_secondary is None:
            return "Diastolic BP is required for Blood Pressure readings."
        if value_secondary < 40.0 or value_secondary > 160.0:
            return "Diastolic BP must be between 40 and 160 mmHg."
        if value_secondary >= value_primary:
            return "Diastolic BP must be lower than Systolic BP."
    return None


def classify_vital(
    metric_type: str,
    value_primary: float,
    value_secondary: Optional[float] = None,
    context: Optional[str] = None,
    is_pregnant: bool = False,
) -> Dict[str, Any]:
    if metric_type == "BP":
        sys_val = float(value_primary)
        dia_val = float(value_secondary or 0)
        if sys_val >= 180 or dia_val >= 120:
            msg = "Seek urgent medical attention immediately."
            if is_pregnant:
                msg = f"{msg} {PREGNANCY_BP_WARNING}"
            return {
                "statusLevel": "RED",
                "statusLabel": "Crisis",
                "alertMessage": msg,
                "pregnancyWarning": PREGNANCY_BP_WARNING if is_pregnant else None,
            }
        if sys_val >= 140 or dia_val >= 90:
            msg = "Elevated blood pressure in Stage 2 range. Recheck after resting and contact your doctor."
            if is_pregnant:
                msg = PREGNANCY_BP_WARNING
            return {
                "statusLevel": "RED",
                "statusLabel": "High (Stage 2) / Urgent",
                "alertMessage": msg,
                "pregnancyWarning": PREGNANCY_BP_WARNING if is_pregnant else None,
            }
        if (130 <= sys_val <= 139) or (80 <= dia_val <= 89):
            return {
                "statusLevel": "AMBER",
                "statusLabel": "High (Stage 1)",
                "alertMessage": "Slightly above target range. Monitor consistently and share trends with your doctor.",
                "pregnancyWarning": None,
            }
        if 120 <= sys_val <= 129 and dia_val < 80:
            return {
                "statusLevel": "AMBER",
                "statusLabel": "Elevated",
                "alertMessage": "Elevated systolic reading. Continue tracking trends and review lifestyle habits.",
                "pregnancyWarning": None,
            }
        return {
            "statusLevel": "GREEN",
            "statusLabel": "Normal",
            "alertMessage": None,
            "pregnancyWarning": None,
        }

    if metric_type == "GLUCOSE":
        val = float(value_primary)
        ctx = (context or "Random").strip().lower()
        is_fasting = ctx == "fasting"
        if val < 70:
            return {
                "statusLevel": "RED",
                "statusLabel": "Low (Hypoglycemia)",
                "alertMessage": "Blood glucose is below 70 mg/dL. Follow your hypoglycemia plan and seek help if symptomatic.",
                "pregnancyWarning": None,
            }
        if is_fasting:
            if val <= 99:
                return {"statusLevel": "GREEN", "statusLabel": "Normal", "alertMessage": None, "pregnancyWarning": None}
            if val <= 125:
                return {
                    "statusLevel": "AMBER",
                    "statusLabel": "Borderline / Elevated",
                    "alertMessage": "Fasting glucose is above the standard reference range. Track trends for your doctor.",
                    "pregnancyWarning": None,
                }
            return {
                "statusLevel": "RED",
                "statusLabel": "High",
                "alertMessage": "Fasting glucose is in the high range. Confirm with your physician.",
                "pregnancyWarning": None,
            }
        if val <= 139:
            return {"statusLevel": "GREEN", "statusLabel": "Normal", "alertMessage": None, "pregnancyWarning": None}
        if val <= 199:
            return {
                "statusLevel": "AMBER",
                "statusLabel": "Borderline / Elevated",
                "alertMessage": "Reading is above optimal target. Share this trend with your care team.",
                "pregnancyWarning": None,
            }
        return {
            "statusLevel": "RED",
            "statusLabel": "High",
            "alertMessage": "Blood glucose is in the high range. Recheck and contact your clinician if persistent.",
            "pregnancyWarning": None,
        }

    if metric_type == "HEART_RATE":
        val = float(value_primary)
        if 60 <= val <= 100:
            return {"statusLevel": "GREEN", "statusLabel": "Normal", "alertMessage": None, "pregnancyWarning": None}
        if (50 <= val <= 59) or (101 <= val <= 115):
            return {
                "statusLevel": "AMBER",
                "statusLabel": "Borderline",
                "alertMessage": "Heart rate is slightly outside the typical resting range (60–100 bpm).",
                "pregnancyWarning": None,
            }
        return {
            "statusLevel": "RED",
            "statusLabel": "Urgent",
            "alertMessage": "Heart rate is significantly outside resting range. Seek prompt evaluation if accompanied by dizziness or chest pain.",
            "pregnancyWarning": None,
        }

    if metric_type == "SPO2":
        val = float(value_primary)
        if val >= 95:
            return {"statusLevel": "GREEN", "statusLabel": "Normal", "alertMessage": None, "pregnancyWarning": None}
        if val >= 92:
            return {
                "statusLevel": "AMBER",
                "statusLabel": "Borderline",
                "alertMessage": "Oxygen saturation is borderline (92–94%). Recheck warm finger and contact your doctor.",
                "pregnancyWarning": None,
            }
        return {
            "statusLevel": "RED",
            "statusLabel": "Urgent",
            "alertMessage": "Blood oxygen below 92% requires urgent medical evaluation.",
            "pregnancyWarning": None,
        }

    # WEIGHT
    return {"statusLevel": "INFO", "statusLabel": "Logged", "alertMessage": None, "pregnancyWarning": None}


def vital_to_dict(row: Any, is_pregnant: bool = False) -> Dict[str, Any]:
    classification = classify_vital(
        row.metric_type,
        row.value_primary,
        row.value_secondary,
        row.context,
        is_pregnant=is_pregnant,
    )
    recorded_iso = row.recorded_at.isoformat() if row.recorded_at else None
    created_iso = row.created_at.isoformat() if row.created_at else None
    return {
        "id": row.id,
        "patientId": row.patient_id,
        "metricType": row.metric_type,
        "valuePrimary": row.value_primary,
        "valueSecondary": row.value_secondary,
        "unit": row.unit,
        "context": row.context or "",
        "statusLevel": row.status_level,
        "statusLabel": row.status_label,
        "alertMessage": classification["alertMessage"],
        "pregnancyWarning": classification["pregnancyWarning"],
        "notes": row.notes or "",
        "recordedAt": recorded_iso,
        "createdAt": created_iso,
    }


def compute_vitals_summary(readings_desc: List[Dict[str, Any]]) -> Dict[str, Any]:
    latest_by_metric: Dict[str, Any] = {}
    counts: Dict[str, int] = {"BP": 0, "GLUCOSE": 0, "HEART_RATE": 0, "WEIGHT": 0, "SPO2": 0}
    red_alerts = 0
    amber_alerts = 0
    weight_values: List[float] = []

    for item in readings_desc:
        m = item["metricType"]
        if m in counts:
            counts[m] += 1
        if m not in latest_by_metric:
            latest_by_metric[m] = item
        if item["statusLevel"] == "RED":
            red_alerts += 1
        elif item["statusLevel"] == "AMBER":
            amber_alerts += 1
        if m == "WEIGHT":
            weight_values.append(float(item["valuePrimary"]))

    weight_delta = None
    if len(weight_values) >= 2:
        weight_delta = round(weight_values[0] - weight_values[-1], 1)

    return {
        "latestByMetric": latest_by_metric,
        "summary": {
            "totalReadings": len(readings_desc),
            "redAlerts": red_alerts,
            "amberAlerts": amber_alerts,
            "counts": counts,
            "weightDeltaKg": weight_delta,
            "disclaimer": CLINICAL_DISCLAIMER,
        },
    }


def parse_recorded_at(raw: Optional[str]) -> datetime:
    if not raw:
        return datetime.now(timezone.utc)
    try:
        parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed
    except ValueError:
        return datetime.now(timezone.utc)


def cutoff_for_days(days: Optional[int]) -> Optional[datetime]:
    if not days or days <= 0:
        return None
    return datetime.now(timezone.utc) - timedelta(days=days)
