"""Clinical rule catalog, birth-clock scheduler, auto-flagging engine & NBS provider matcher."""
import json
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from fastapi import HTTPException, status
from sqlalchemy.orm import Session, selectinload

from app.core.dependencies import AuthPrincipal, UserRole
from app.models.domain import Doctor, DoctorHospitalAssignment, Hospital, Notification, User
from app.models.newborn_screening import (
    NewbornProfile,
    NewbornScreeningRecord,
    NewbornStoolCheck,
)
from app.schemas.newborn_screening import (
    NewbornProfileCreateRequest,
    NewbornProfileUpdateRequest,
    NewbornScreeningResultRequest,
    NewbornStoolCheckRequest,
)
from app.services.patient_access import doctor_has_care_relationship
from app.services.privacy import guardian_matches, live_authorities, require_guardian, restricted
from app.services.serializers import (
    availability_by_doctor,
    create_id,
    hydrate_doctors,
    hydrate_hospital,
    log_audit,
)

PRELIMINARY_FLAG_DISCLAIMER = (
    "Preliminary screening flag — not a final diagnosis. "
    "Your pediatrician has been alerted to arrange a quick confirmatory test."
)
EMERGENCY_FLAG_DISCLAIMER = (
    "Urgent newborn warning sign detected — not a final diagnosis. "
    "Please seek immediate 24/7 Allopathy ER / NICU evaluation or tap Emergency SOS."
)
G6PD_SAFETY_NOTE = (
    "G6PD Alert: Avoid naphthalene/mothballs, fava beans, primaquine, sulfonamides, "
    "methylene blue, and henna dyes. Always show this alert before any medicine."
)
SCID_SAFETY_NOTE = (
    "SCID Preliminary Flag: Hold live vaccines (BCG, Rotavirus, OPV) immediately "
    "until Pediatric Immunology confirms lymphocyte flow cytometry."
)
GALACTOSEMIA_SAFETY_NOTE = (
    "Galactosemia Preliminary Flag: Discuss immediate temporary switch to soy-based "
    "formula with your pediatrician while GALT enzyme confirmation runs."
)

STOOL_COLOR_SWATCHES: tuple[dict[str, Any], ...] = (
    {
        "number": 1,
        "label": "Chalky White",
        "hex": "#F1EFE9",
        "isPaleWarning": True,
        "guidance": "Warning pale/acholic stool — arrange urgent Direct Bilirubin test and Pediatric Hepatologist review.",
    },
    {
        "number": 2,
        "label": "Pale Cream",
        "hex": "#E9E1C7",
        "isPaleWarning": True,
        "guidance": "Warning pale/acholic stool — arrange urgent Direct Bilirubin test and Pediatric Hepatologist review.",
    },
    {
        "number": 3,
        "label": "Light Clay Grey",
        "hex": "#D8D3B8",
        "isPaleWarning": True,
        "guidance": "Warning pale/clay stool — check for biliary atresia within the 60-day Kasai golden window.",
    },
    {
        "number": 4,
        "label": "Golden Mustard",
        "hex": "#D9A426",
        "isPaleWarning": False,
        "guidance": "Healthy newborn stool color. Continue routine feeding and Day-14 jaundice check.",
    },
    {
        "number": 5,
        "label": "Olive Green",
        "hex": "#6E8538",
        "isPaleWarning": False,
        "guidance": "Healthy stool color — normal bile flow present.",
    },
    {
        "number": 6,
        "label": "Warm Brown",
        "hex": "#8B5A2B",
        "isPaleWarning": False,
        "guidance": "Healthy stool color — normal bile flow present.",
    },
)

JAUNDICE_RED_FLAGS: tuple[dict[str, Any], ...] = (
    {
        "key": "jaundice_under_24h",
        "title": "Jaundice in the first 24 hours of life",
        "severity": "emergency",
        "detail": "Always pathological until proven otherwise — urgent ER/NICU TSB, ABO/Rh DCT, and G6PD check.",
    },
    {
        "key": "yellow_palms_soles",
        "title": "Yellow palms or soles",
        "severity": "emergency",
        "detail": "Suggests high bilirubin zone (Kramer Zone 5) needing urgent TSB & possible phototherapy.",
    },
    {
        "key": "lethargy",
        "title": "Lethargy, floppy tone, or hard to wake",
        "severity": "emergency",
        "detail": "Urgent acute encephalopathy / sepsis warning sign — proceed to 24/7 ER/NICU immediately.",
    },
    {
        "key": "poor_suck",
        "title": "Poor feeding / weak suck or high-pitched cry",
        "severity": "emergency",
        "detail": "Acute newborn danger sign — requires immediate emergency hospital evaluation.",
    },
    {
        "key": "convulsions",
        "title": "Convulsions, abnormal movements, or stiffening",
        "severity": "emergency",
        "detail": "Immediate emergency escalation — check blood sugar and call Emergency SOS.",
    },
    {
        "key": "dark_urine",
        "title": "Dark tea-colored urine staining the diaper",
        "severity": "priority",
        "detail": "Possible conjugated (direct) bilirubin rise — combine with Stool Color Card check.",
    },
)

NEWBORN_SCREENING_CATALOG: tuple[dict[str, Any], ...] = (
    {
        "groupKey": "jaundice_liver",
        "groupTitle": "Jaundice & Liver",
        "summary": "Separate common physiological jaundice from urgent pathological jaundice and silent Biliary Atresia.",
        "conditions": [
            {
                "testCode": "tsb_direct_bilirubin",
                "name": "Neonatal Jaundice (Physiological vs Pathological)",
                "shortTitle": "Jaundice (TcB / TSB)",
                "plainLanguage": "Checks yellow pigment levels before discharge and at Day 14. Early jaundice (<24h) or yellow palms/soles needs urgent care.",
                "screeningTest": "TcB / TSB + ABO/Rh Direct Coombs Test (DCT) + G6PD",
                "idealWindow": "24–48h & Day 14 if still yellow",
                "windowBucket": "24–48h",
                "flagThreshold": "Jaundice <24h, yellow palms/soles, or TSB above Bhutani risk zone (typically >15 mg/dL at 48–72h)",
                "confirmatoryTest": "Serum Total & Fractionated Bilirubin, DCT, Retic count & G6PD Assay",
                "recommendedSpecialist": "Neonatologist / Pediatrician",
                "emergencyCriteria": "Jaundice <24h, yellow palms/soles, lethargy, poor suck, or convulsions",
                "nablCapabilities": ["Direct Bilirubin", "TSB", "G6PD Assay"],
                "homeDbsAvailable": False,
            },
            {
                "testCode": "biliary_atresia_screen",
                "name": "Biliary Atresia & Cholestatic Liver Disease",
                "shortTitle": "Biliary Atresia (Direct Bilirubin + Stool Card)",
                "plainLanguage": "Detects blocked bile ducts early using a pale-stool check and direct bilirubin test before the 60-day Kasai golden window.",
                "screeningTest": "Fractionated Direct Bilirubin + 6-Swatch Daylight Stool Color Card",
                "idealWindow": "Day 14 (and any pale stool 0–60d)",
                "windowBucket": "Day 14",
                "flagThreshold": "Direct Bilirubin >1.0 mg/dL or Stool Swatches #1–#3 (chalky/cream/clay)",
                "confirmatoryTest": "Liver Ultrasound, HIDA Scan / Intraoperative Cholangiogram",
                "recommendedSpecialist": "Pediatric Hepatologist",
                "emergencyCriteria": "Pale stool with lethargy, fever, or bleeding spots",
                "nablCapabilities": ["Direct Bilirubin", "LFT Panel"],
                "homeDbsAvailable": False,
            },
        ],
    },
    {
        "groupKey": "heart_lungs",
        "groupTitle": "Heart & Lungs",
        "summary": "Pain-free oxygen screening catches silent critical heart defects and breathing distress before leaving the hospital.",
        "conditions": [
            {
                "testCode": "cchd_pulse_ox",
                "name": "Critical Congenital Heart Disease (CCHD)",
                "shortTitle": "CCHD Pulse Oximetry",
                "plainLanguage": "A quick 2-minute light sensor on the right hand and foot checks if oxygen-rich blood circulates normally.",
                "screeningTest": "Dual-Site Pulse Oximetry (Right Hand & Foot)",
                "idealWindow": "24–48h after birth (>24h)",
                "windowBucket": "24–48h",
                "flagThreshold": "SpO₂ <90% (Immediate ER); 90–94% or >3% hand–foot difference on repeat",
                "confirmatoryTest": "2D Pediatric Echocardiography (Echo) & Cardiology Review",
                "recommendedSpecialist": "Pediatric Cardiologist",
                "emergencyCriteria": "SpO₂ <90%, blue lips/tongue, or fast labored breathing",
                "nablCapabilities": ["Pediatric Echo Referral"],
                "homeDbsAvailable": False,
            },
            {
                "testCode": "rds_respiratory",
                "name": "Respiratory Distress Syndrome (RDS)",
                "shortTitle": "RDS Oxygen & NICU Screen",
                "plainLanguage": "Monitors breathing rate, oxygen saturation, and surfactant readiness—especially vital in preterm babies.",
                "screeningTest": "SpO₂ Monitoring + NICU Blood Gas / Chest X-Ray (when symptomatic)",
                "idealWindow": "0–24h (birth / NICU)",
                "windowBucket": "24–48h",
                "flagThreshold": "SpO₂ <90%, grunting, nasal flaring, or chest retractions",
                "confirmatoryTest": "NICU Arterial/Capillary Blood Gas & Chest Radiograph",
                "recommendedSpecialist": "Neonatologist (NICU)",
                "emergencyCriteria": "SpO₂ <90%, apnea, grunting, or severe retractions",
                "nablCapabilities": ["NICU Blood Gas", "Portable X-Ray"],
                "homeDbsAvailable": False,
            },
        ],
    },
    {
        "groupKey": "infections",
        "groupTitle": "Infections",
        "summary": "Rapid detection of life-threatening newborn bloodstream infections and congenital TORCH infections.",
        "conditions": [
            {
                "testCode": "sepsis_panel",
                "name": "Neonatal Sepsis",
                "shortTitle": "Neonatal Sepsis Panel",
                "plainLanguage": "Newborn infections can progress quickly without high fever. Checks inflammation markers and blood cultures immediately on suspicion.",
                "screeningTest": "CRP, CBC / ANC, Blood Culture (+ LP/CSF if indicated)",
                "idealWindow": "Immediate on suspicion / NICU stay",
                "windowBucket": "24–48h",
                "flagThreshold": "CRP >12 mg/L, abnormal WBC/platelets, fever/hypothermia, or lethargy",
                "confirmatoryTest": "Paired Blood Culture & CSF Analysis in NICU",
                "recommendedSpecialist": "Neonatologist (NICU)",
                "emergencyCriteria": "Temperature instability, lethargy, poor suck, fast breathing, or CRP >12 mg/L",
                "nablCapabilities": ["CRP", "CBC", "Blood Culture"],
                "homeDbsAvailable": False,
            },
            {
                "testCode": "torch_panel",
                "name": "TORCH Congenital Infections",
                "shortTitle": "TORCH Screen (CMV / Syphilis / HSV / Rubella / Toxo)",
                "plainLanguage": "Screens infections passed during pregnancy (especially CMV within the first 2–3 weeks when treatment protects hearing).",
                "screeningTest": "CMV Urine/Saliva PCR (<2–3 wks), Syphilis RPR/VDRL + FTA-ABS, Toxoplasma IgM/PCR, Rubella IgM, HSV CSF/Blood PCR",
                "idealWindow": "Birth–21 days (if maternal risk or small baby)",
                "windowBucket": "Day 14",
                "flagThreshold": "Positive PCR/IgM or RPR/VDRL >= 4× maternal titer",
                "confirmatoryTest": "Targeted Quantitative PCR, FTA-ABS & Cranial Ultrasound / Hearing Eval",
                "recommendedSpecialist": "Pediatric Infectious Diseases Specialist",
                "emergencyCriteria": "Suspected HSV vesicles, lethargy, or convulsions",
                "nablCapabilities": ["CMV PCR", "TORCH IgM/PCR", "RPR/VDRL"],
                "homeDbsAvailable": False,
            },
        ],
    },
    {
        "groupKey": "endocrine_sugar",
        "groupTitle": "Blood Sugar & Endocrine",
        "summary": "Protects brain growth by catching low newborn blood sugar, Congenital Hypothyroidism, and CAH early.",
        "conditions": [
            {
                "testCode": "hypoglycemia_bg",
                "name": "Neonatal Hypoglycemia",
                "shortTitle": "Newborn Blood Glucose",
                "plainLanguage": "Preterm, low-birth-weight, or infants of diabetic mothers need scheduled heel glucose checks to safeguard brain energy.",
                "screeningTest": "Bedside Heel-Prick Blood Glucose (confirmed by Lab Plasma Glucose)",
                "idealWindow": "0–24h (1–2h post-feed if at risk)",
                "windowBucket": "24–48h",
                "flagThreshold": "BG <45 mg/dL (priority); BG <20 mg/dL (immediate emergency)",
                "confirmatoryTest": "STAT Laboratory Plasma Glucose (critical insulin/ketone panel if persistent)",
                "recommendedSpecialist": "Neonatologist / Pediatric Endocrinologist",
                "emergencyCriteria": "BG <20 mg/dL, jitteriness, apnea, lethargy, or convulsions",
                "nablCapabilities": ["Plasma Glucose STAT"],
                "homeDbsAvailable": False,
            },
            {
                "testCode": "dbs_core_ch_cah_g6pd",
                "name": "Congenital Hypothyroidism (CH) & CAH",
                "shortTitle": "Core DBS: CH (TSH) & CAH (17-OHP)",
                "plainLanguage": "A few dried blood drops from the heel at 48–72 hours prevent intellectual disability (CH) and salt-wasting crisis (CAH).",
                "screeningTest": "Heel-Prick Dried Blood Spot (DBS) — TSH & 17-OHP (+ G6PD)",
                "idealWindow": "48–72h (repeat if collected <24h)",
                "windowBucket": "48–72h DBS",
                "flagThreshold": "TSH >20 mU/L (borderline repeat), >40 mU/L (priority); elevated 17-OHP",
                "confirmatoryTest": "Venous TSH + Free T4 (for CH); 2nd-tier LC-MS/MS 17-OHP + Electrolytes (for CAH)",
                "recommendedSpecialist": "Pediatric Endocrinologist",
                "emergencyCriteria": "Vomiting, poor feeding, or dehydration in suspected CAH",
                "nablCapabilities": ["Home Heel-Prick DBS Collection", "CH/CAH Immunoassay", "LC-MS/MS"],
                "homeDbsAvailable": True,
            },
        ],
    },
    {
        "groupKey": "metabolic_iem",
        "groupTitle": "Metabolic IEM (LC-MS/MS)",
        "summary": "Expanded 48–72h heel-prick LC-MS/MS detects dozens of treatable amino acid, fatty acid, and organic acid disorders.",
        "conditions": [
            {
                "testCode": "dbs_expanded_iem",
                "name": "Expanded Inborn Errors of Metabolism (IEM)",
                "shortTitle": "LC-MS/MS: PKU, Galactosemia, Biotinidase, FAO & OA",
                "plainLanguage": "Screens PKU, Galactosemia (switch to soy formula on suspicion), Biotinidase deficiency, Fatty Acid Oxidation (MCAD/VLCAD/LCHAD), and Organic Acidemias.",
                "screeningTest": "Expanded Heel-Prick DBS via LC-MS/MS + TGal/GALT + Biotinidase Assay",
                "idealWindow": "48–72h after full feeds established",
                "windowBucket": "48–72h DBS",
                "flagThreshold": "Elevated Phe (PKU), TGal/low GALT, low Biotinidase, abnormal acylcarnitines (MCAD/VLCAD/LCHAD) or organic acids",
                "confirmatoryTest": "Quantitative Plasma Amino Acids, Urine Organic Acids, GALT Enzyme & Molecular Confirmation",
                "recommendedSpecialist": "Pediatric Metabolic / Genetic Specialist",
                "emergencyCriteria": "Poor feeding, vomiting, lethargy, or hypoglycemia in suspected FAO/OA",
                "nablCapabilities": ["LC-MS/MS", "Home Heel-Prick DBS Collection", "GALT/Biotinidase"],
                "homeDbsAvailable": True,
            },
        ],
    },
    {
        "groupKey": "blood_genetic_immune",
        "groupTitle": "Blood, Genetic & Immune",
        "summary": "Catches G6PD drug-sensitivity risk, Sickle Cell, Cystic Fibrosis, SCID (hold live vaccines), and SMA early.",
        "conditions": [
            {
                "testCode": "dbs_blood_immune",
                "name": "G6PD, Sickle Cell, CF, SCID & SMA",
                "shortTitle": "G6PD / HPLC / CF / SCID / SMA Panel",
                "plainLanguage": "Protects babies from oxidant-drug jaundice (G6PD), live-vaccine harm (SCID — hold BCG/Rotavirus), sickle crises, CF, and progressive muscle weakness (SMA).",
                "screeningTest": "G6PD Assay, HPLC (Sickle/Hemoglobinopathies), IRT (CF), TREC (SCID), SMN1 PCR (SMA)",
                "idealWindow": "48–72h Heel-Prick DBS (or 1st week)",
                "windowBucket": "48–72h DBS",
                "flagThreshold": "Low G6PD enzyme; HbS/variant peak; elevated IRT; low TREC; absent SMN1 exon 7",
                "confirmatoryTest": "Quantitative G6PD; Repeat HPLC/DNA; Sweat Chloride (CF); Flow Cytometry (SCID); SMN1 MLPA (SMA)",
                "recommendedSpecialist": "Pediatric Hematologist / Immunologist / Geneticist",
                "emergencyCriteria": "Acute pallor/dark urine (G6PD hemolysis) or severe infection (SCID)",
                "nablCapabilities": ["G6PD Assay", "HPLC Hemoglobinopathy", "LC-MS/MS", "Home Heel-Prick DBS Collection"],
                "homeDbsAvailable": True,
            },
        ],
    },
    {
        "groupKey": "sensory_hips",
        "groupTitle": "Hearing, Eyes & Hips",
        "summary": "Bedside checks for silent hearing loss, cataracts, preterm ROP blindness prevention, and hip dysplasia (DDH).",
        "conditions": [
            {
                "testCode": "oae_hearing",
                "name": "Congenital Hearing Loss",
                "shortTitle": "OAE Hearing Screen",
                "plainLanguage": "Pain-free ear probe tests inner-ear echoes while baby sleeps. Confirm before 3 months and start support before 6 months.",
                "screeningTest": "Otoacoustic Emissions (OAE) → Automated ABR (AABR)",
                "idealWindow": "24–48h (confirm <3 mo, treat <6 mo)",
                "windowBucket": "24–48h",
                "flagThreshold": "'Refer' result in either or both ears on two checks",
                "confirmatoryTest": "Diagnostic AABR / BERA (<3 mo) & Tympanometry",
                "recommendedSpecialist": "Pediatric Audiologist / ENT",
                "emergencyCriteria": "None unless paired with acute ear infection / fever",
                "nablCapabilities": ["OAE/BERA"],
                "homeDbsAvailable": False,
            },
            {
                "testCode": "red_reflex_eye",
                "name": "Congenital Cataract & Eye Red Reflex",
                "shortTitle": "Red Reflex Eye Check",
                "plainLanguage": "Simple light test checks for white pupil reflection (leukocoria) or congenital cataract early.",
                "screeningTest": "Bruckner Red Reflex Examination",
                "idealWindow": "24–72h & 6–8w checkup",
                "windowBucket": "24–48h",
                "flagThreshold": "Absent, asymmetric, or white pupil reflection (leukocoria)",
                "confirmatoryTest": "Dilated Pediatric Ophthalmologic / Slit-Lamp Exam",
                "recommendedSpecialist": "Pediatric Ophthalmologist",
                "emergencyCriteria": "Sudden cloudy cornea or painful red eye",
                "nablCapabilities": ["Pediatric Eye Referral"],
                "homeDbsAvailable": False,
            },
            {
                "testCode": "rop_eye",
                "name": "Retinopathy of Prematurity (ROP)",
                "shortTitle": "Preterm ROP Retinal Screen",
                "plainLanguage": "Essential eye check for babies born <34 weeks or <1,750 g at 3–4 weeks of life to prevent avoidable blindness.",
                "screeningTest": "Dilated Indirect Ophthalmoscopy / RetCam Retinal Imaging",
                "idealWindow": "3–4 weeks after birth (preterm <34w / <1,750g)",
                "windowBucket": "3–4w",
                "flagThreshold": "Any immature vascularization, Plus disease, or Stage >=2 ROP",
                "confirmatoryTest": "Serial Pediatric Retina Specialist Grading (within 48h if severe)",
                "recommendedSpecialist": "Pediatric Ophthalmologist (Retina / ROP)",
                "emergencyCriteria": "Missed 4-week window in extremely preterm newborn",
                "nablCapabilities": ["Pediatric Eye Referral"],
                "homeDbsAvailable": False,
            },
            {
                "testCode": "ddh_hip",
                "name": "Developmental Dysplasia of the Hip (DDH)",
                "shortTitle": "DDH Hip Check (Barlow / Ortolani)",
                "plainLanguage": "Gentle hip check at birth and 6–8 weeks detects loose hip sockets early; breech babies benefit from a hip ultrasound.",
                "screeningTest": "Barlow & Ortolani Maneuvers (+ Hip Ultrasound if breech/risk)",
                "idealWindow": "<72h & 6–8 weeks",
                "windowBucket": "6–8w",
                "flagThreshold": "Positive 'clunk', limited hip abduction, uneven thigh creases, or breech presentation",
                "confirmatoryTest": "Dynamic Infant Hip Ultrasound (preferred <4–6 mo)",
                "recommendedSpecialist": "Pediatric Orthopedist",
                "emergencyCriteria": "None (routine priority orthopedic evaluation)",
                "nablCapabilities": ["Infant Hip Ultrasound"],
                "homeDbsAvailable": False,
            },
        ],
    },
)

SPECIALIZED_NBS_LABS: tuple[dict[str, Any], ...] = (
    {
        "id": "nbs_lab_vijaya",
        "name": "Vijaya Diagnostics — NBS & Metabolic Wing",
        "nablAccredited": True,
        "nablCertNumber": "NABL-MC-2941",
        "area": "Jubilee Hills",
        "city": "Hyderabad",
        "distanceKm": 1.6,
        "rating": 4.9,
        "supportsHomeDbs": True,
        "homeCollectionFeeInr": 180,
        "turnaroundHours": 24,
        "capabilities": [
            "LC-MS/MS",
            "Home Heel-Prick DBS Collection",
            "Direct Bilirubin",
            "G6PD Assay",
            "CH/CAH Immunoassay",
        ],
    },
    {
        "id": "nbs_lab_lal",
        "name": "Dr. Lal PathLabs — National NBS Reference Lab",
        "nablAccredited": True,
        "nablCertNumber": "NABL-MC-3318",
        "area": "Banjara Hills",
        "city": "Hyderabad",
        "distanceKm": 2.3,
        "rating": 4.8,
        "supportsHomeDbs": True,
        "homeCollectionFeeInr": 200,
        "turnaroundHours": 36,
        "capabilities": [
            "LC-MS/MS",
            "Home Heel-Prick DBS Collection",
            "HPLC Hemoglobinopathy",
            "G6PD Assay",
            "GALT/Biotinidase",
            "TORCH IgM/PCR",
        ],
    },
    {
        "id": "nbs_lab_apollo",
        "name": "Apollo Newborn Diagnostics — Madhapur",
        "nablAccredited": True,
        "nablCertNumber": "NABL-MC-4012",
        "area": "Madhapur",
        "city": "Hyderabad",
        "distanceKm": 3.1,
        "rating": 4.8,
        "supportsHomeDbs": True,
        "homeCollectionFeeInr": 150,
        "turnaroundHours": 18,
        "capabilities": [
            "Home Heel-Prick DBS Collection",
            "Direct Bilirubin",
            "TSB",
            "CRP",
            "CBC",
            "Blood Culture",
            "OAE/BERA",
        ],
    },
    {
        "id": "nbs_lab_lucid",
        "name": "Lucid Pediatric Screening & Imaging Centre",
        "nablAccredited": True,
        "nablCertNumber": "NABL-MC-4887",
        "area": "Kondapur",
        "city": "Hyderabad",
        "distanceKm": 4.2,
        "rating": 4.7,
        "supportsHomeDbs": True,
        "homeCollectionFeeInr": 200,
        "turnaroundHours": 24,
        "capabilities": [
            "Infant Hip Ultrasound",
            "OAE/BERA",
            "Pediatric Echo Referral",
            "Direct Bilirubin",
            "CMV PCR",
        ],
    },
)

TEST_META_MAP: dict[str, dict[str, Any]] = {
    cond["testCode"]: {**cond, "groupKey": grp["groupKey"], "groupTitle": grp["groupTitle"]}
    for grp in NEWBORN_SCREENING_CATALOG
    for cond in grp["conditions"]
}

ACUTE_EMERGENCY_SYMPTOMS = {
    "jaundice_under_24h",
    "yellow_palms_soles",
    "lethargy",
    "poor_suck",
    "convulsions",
    "sepsis_signs",
    "apnea",
    "grunting",
}


def _parse_iso_datetime(raw: str) -> datetime:
    cleaned = raw.strip()
    if cleaned.endswith("Z"):
        cleaned = cleaned[:-1] + "+00:00"
    try:
        dt = datetime.fromisoformat(cleaned)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid birthDatetime format. Expected ISO-8601 string.",
        ) from exc
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _owner_patient_id(user: AuthPrincipal) -> str:
    return user.linked_patient_id or user.sub


def _safe_risk_flags(raw: str) -> list[str]:
    try:
        parsed = json.loads(raw or "[]")
        if isinstance(parsed, list):
            return [str(x) for x in parsed if x]
    except Exception:
        pass
    return []


def _record_window(birth_dt: datetime, test_code: str) -> tuple[str, Optional[str], Optional[str]]:
    meta = TEST_META_MAP.get(test_code, {})
    bucket = meta.get("windowBucket") or "48–72h DBS"
    if test_code == "hypoglycemia_bg":
        start, end = birth_dt + timedelta(hours=1), birth_dt + timedelta(hours=24)
        return "0–24h", start.isoformat(), end.isoformat()
    if bucket == "24–48h":
        start, end = birth_dt + timedelta(hours=24), birth_dt + timedelta(hours=48)
        return "24–48h", start.isoformat(), end.isoformat()
    if bucket == "48–72h DBS":
        start, end = birth_dt + timedelta(hours=48), birth_dt + timedelta(hours=72)
        return "48–72h DBS", start.isoformat(), end.isoformat()
    if bucket == "Day 14":
        start, end = birth_dt + timedelta(days=14), birth_dt + timedelta(days=21)
        return "Day 14", start.isoformat(), end.isoformat()
    if bucket == "3–4w":
        start, end = birth_dt + timedelta(days=21), birth_dt + timedelta(days=28)
        return "3–4w", start.isoformat(), end.isoformat()
    if bucket == "6–8w":
        start, end = birth_dt + timedelta(days=42), birth_dt + timedelta(days=56)
        return "6–8w", start.isoformat(), end.isoformat()
    return bucket, None, None


def _record_out(row: NewbornScreeningRecord, birth_dt: datetime) -> dict[str, Any]:
    meta = TEST_META_MAP.get(row.test_code, {})
    bucket, due_start, due_end = _record_window(birth_dt, row.test_code)
    return {
        "id": row.id,
        "newbornProfileId": row.newborn_profile_id,
        "testCode": row.test_code,
        "title": meta.get("shortTitle") or row.test_code,
        "fullName": meta.get("name") or row.test_code,
        "category": row.category,
        "windowBucket": bucket,
        "idealWindow": meta.get("idealWindow") or bucket,
        "dueStartAt": due_start,
        "dueEndAt": due_end,
        "status": row.status,
        "collectedAgeHours": row.collected_age_hours,
        "labName": row.lab_name,
        "resultSummary": row.result_summary,
        "flagReason": row.flag_reason,
        "confirmatoryTest": row.confirmatory_test or meta.get("confirmatoryTest"),
        "recommendedSpecialist": row.recommended_specialist or meta.get("recommendedSpecialist"),
        "followupDeadlineAt": row.followup_deadline_at.isoformat() if row.followup_deadline_at else None,
        "doctorAlerted": bool(row.doctor_alerted),
        "homeDbsAvailable": bool(meta.get("homeDbsAvailable", False)),
        "disclaimer": (
            EMERGENCY_FLAG_DISCLAIMER
            if row.status == "EMERGENCY_RED_FLAG"
            else (
                PRELIMINARY_FLAG_DISCLAIMER
                if row.status in {"SCREEN_POSITIVE_PRIORITY", "BORDERLINE_REPEAT"}
                else None
            )
        ),
        "createdAt": row.created_at.isoformat(),
        "updatedAt": row.updated_at.isoformat(),
    }


def _stool_check_out(row: NewbornStoolCheck) -> dict[str, Any]:
    swatch = next((s for s in STOOL_COLOR_SWATCHES if s["number"] == row.swatch_number), None)
    return {
        "id": row.id,
        "newbornProfileId": row.newborn_profile_id,
        "swatchNumber": row.swatch_number,
        "swatchLabel": swatch["label"] if swatch else f"Swatch #{row.swatch_number}",
        "swatchHex": swatch["hex"] if swatch else "#D8D3B8",
        "babyAgeDays": row.baby_age_days,
        "jaundicePresent": bool(row.jaundice_present),
        "darkUrine": bool(row.dark_urine),
        "flaggedBiliaryAtresiaRisk": bool(row.flagged_biliary_atresia_risk),
        "confirmatoryTest": (
            "Urgent Fractionated Direct Bilirubin & Pediatric Liver Ultrasound"
            if row.flagged_biliary_atresia_risk
            else None
        ),
        "recommendedSpecialist": "Pediatric Hepatologist" if row.flagged_biliary_atresia_risk else None,
        "disclaimer": PRELIMINARY_FLAG_DISCLAIMER if row.flagged_biliary_atresia_risk else None,
        "notes": row.notes,
        "createdAt": row.created_at.isoformat(),
    }


def _has_scid_alert(records: list[NewbornScreeningRecord]) -> bool:
    for rec in records:
        if rec.test_code == "dbs_blood_immune" and rec.status in {
            "SCREEN_POSITIVE_PRIORITY",
            "EMERGENCY_RED_FLAG",
        }:
            reason = (rec.flag_reason or "").lower()
            if "scid" in reason or "trec" in reason:
                return True
    return False


def _profile_out(
    row: NewbornProfile,
    records: list[NewbornScreeningRecord],
    stool_checks: list[NewbornStoolCheck],
) -> dict[str, Any]:
    birth_dt = row.birth_datetime
    if birth_dt.tzinfo is None:
        birth_dt = birth_dt.replace(tzinfo=timezone.utc)
    risks = _safe_risk_flags(row.risk_flags_json)
    scid_active = _has_scid_alert(records)
    return {
        "id": row.id,
        "patientId": row.patient_id,
        "babyName": row.baby_name,
        "birthDatetime": birth_dt.isoformat(),
        "gestationalWeeks": row.gestational_weeks,
        "birthWeightGrams": row.birth_weight_grams,
        "riskFlags": risks,
        "linkedPediatricianId": row.linked_pediatrician_id,
        "linkedHospitalId": row.linked_hospital_id,
        "g6pdAlertActive": bool(row.g6pd_alert_active),
        "g6pdSafetyNote": G6PD_SAFETY_NOTE if row.g6pd_alert_active else None,
        "scidAlertActive": scid_active,
        "scidSafetyNote": SCID_SAFETY_NOTE if scid_active else None,
        "records": [_record_out(r, birth_dt) for r in records],
        "stoolChecks": [_stool_check_out(s) for s in stool_checks],
        "createdAt": row.created_at.isoformat(),
        "updatedAt": row.updated_at.isoformat(),
    }


def get_catalog_payload() -> dict[str, Any]:
    return {
        "version": "1.0.0",
        "clinicalDisclaimer": (
            "Educational screening coordination tool — not a final medical diagnosis. "
            "Acute newborn danger signs require immediate 24/7 Allopathy ER / NICU evaluation."
        ),
        "preliminaryFlagDisclaimer": PRELIMINARY_FLAG_DISCLAIMER,
        "groupCount": len(NEWBORN_SCREENING_CATALOG),
        "groups": list(NEWBORN_SCREENING_CATALOG),
        "stoolSwatches": list(STOOL_COLOR_SWATCHES),
        "jaundiceRedFlags": list(JAUNDICE_RED_FLAGS),
    }


def _resolve_doctor_recipient_user_id(db: Session, pediatrician_id: str) -> str:
    doc = db.get(Doctor, pediatrician_id)
    if doc and doc.user_id:
        return doc.user_id
    acct = db.query(User).filter(User.linked_doctor_id == pediatrician_id).first()
    if acct:
        return acct.id
    return pediatrician_id


def _resolve_patient_recipient_user_id(db: Session, profile: NewbornProfile, acting_user: AuthPrincipal) -> str:
    if acting_user.role == UserRole.PATIENT:
        return acting_user.sub
    acct = db.query(User).filter(User.linked_patient_id == profile.patient_id).first()
    return acct.id if acct else profile.patient_id


def _send_dual_alerts(
    db: Session,
    *,
    profile: NewbornProfile,
    acting_user: AuthPrincipal,
    title: str,
    body: str,
    doctor_title: str,
    doctor_body: str,
    category: str,
    related_id: str,
) -> tuple[bool, int]:
    parent_uid = _resolve_patient_recipient_user_id(db, profile, acting_user)
    db.add(
        Notification(
            id=create_id("notif"),
            user_id=parent_uid,
            category=category,
            title=title,
            body=body,
            related_id=related_id,
            is_read=False,
        )
    )
    count = 1
    doctor_alerted = False
    if profile.linked_pediatrician_id:
        doc_uid = _resolve_doctor_recipient_user_id(db, profile.linked_pediatrician_id)
        db.add(
            Notification(
                id=create_id("notif"),
                user_id=doc_uid,
                category="NBS_PEDIATRICIAN_ALERT",
                title=doctor_title,
                body=doctor_body,
                related_id=related_id,
                is_read=False,
            )
        )
        doctor_alerted = True
        count += 1
    return doctor_alerted, count


def _build_initial_test_codes(
    gestational_weeks: float,
    birth_weight_grams: int,
    risk_flags: set[str],
) -> list[str]:
    codes = [
        "cchd_pulse_ox",
        "tsb_direct_bilirubin",
        "biliary_atresia_screen",
        "oae_hearing",
        "red_reflex_eye",
        "dbs_core_ch_cah_g6pd",
        "dbs_expanded_iem",
        "dbs_blood_immune",
        "ddh_hip",
    ]
    if (
        gestational_weeks < 37.0
        or birth_weight_grams < 2500
        or bool(risk_flags & {"preterm", "lbw", "diabetic_mother"})
    ):
        codes.insert(0, "hypoglycemia_bg")
    if gestational_weeks < 34.0 or birth_weight_grams < 1750:
        codes.append("rop_eye")
    if gestational_weeks < 37.0 or bool(risk_flags & {"nicu_stay", "preterm"}):
        codes.append("sepsis_panel")
    return codes


def create_newborn_profile(
    db: Session,
    user: AuthPrincipal,
    payload: NewbornProfileCreateRequest,
) -> dict[str, Any]:
    birth_dt = _parse_iso_datetime(payload.birthDatetime)
    require_guardian(db,user.sub,payload.babyName,birth_dt.date().isoformat())
    risks = set(payload.riskFlags)
    if payload.gestationalWeeks < 37.0:
        risks.add("preterm")
    if payload.birthWeightGrams < 2500:
        risks.add("lbw")

    now = datetime.now(timezone.utc)
    profile = NewbornProfile(
        id=create_id("nbs_baby"),
        patient_id=_owner_patient_id(user),
        baby_name=payload.babyName.strip(),
        birth_datetime=birth_dt,
        gestational_weeks=payload.gestationalWeeks,
        birth_weight_grams=payload.birthWeightGrams,
        risk_flags_json=json.dumps(sorted(risks)),
        linked_pediatrician_id=payload.linkedPediatricianId.strip() if payload.linkedPediatricianId else None,
        linked_hospital_id=payload.linkedHospitalId.strip() if payload.linkedHospitalId else None,
        g6pd_alert_active=False,
        created_at=now,
        updated_at=now,
    )
    db.add(profile)
    db.flush()

    records: list[NewbornScreeningRecord] = []
    for code in _build_initial_test_codes(payload.gestationalWeeks, payload.birthWeightGrams, set[str](risks)):
        meta = TEST_META_MAP.get(code, {})
        summary = None
        if code == "ddh_hip" and "breech" in risks:
            summary = "Breech risk factor noted — prioritize Infant Hip Ultrasound at 6 weeks."
        elif code == "rop_eye":
            summary = "Auto-scheduled because gestational age <34 weeks or birth weight <1,750 g."
        elif code == "hypoglycemia_bg":
            summary = "Auto-scheduled due to preterm / low birth weight / diabetic mother risk."
        elif code == "tsb_direct_bilirubin" and "maternal_abo_rh_mismatch" in risks:
            summary = (
                "Mother Rh-/O mismatch noted — prioritize Cord Blood Direct Coombs Test (DCT) "
                "and early <24h bilirubin check."
            )
        elif code == "dbs_blood_immune" and "nicu_transfusion" in risks:
            summary = (
                "NICU transfusion noted — G6PD & Sickle Cell (HPLC) screens can be false-normal; "
                "schedule mandatory 90–120 day repeat."
            )
        rec = NewbornScreeningRecord(
            id=create_id("nbs_rec"),
            newborn_profile_id=profile.id,
            test_code=code,
            category=meta.get("groupKey", "general"),
            status="PENDING",
            result_summary=summary,
            confirmatory_test=meta.get("confirmatoryTest"),
            recommended_specialist=meta.get("recommendedSpecialist"),
            doctor_alerted=False,
            created_at=now,
            updated_at=now,
        )
        db.add(rec)
        records.append(rec)

    log_audit(
        db,
        entity_type="newborn_profile",
        entity_id=profile.id,
        actor_user_id=user.sub,
        actor_role=user.role.value,
        action="CREATE_NEWBORN_PROFILE",
        details={"testsScheduled": len(records), "riskFlagCount": len(risks)},
    )
    db.commit()
    db.refresh(profile)
    return _profile_out(profile, records, [])


def list_newborn_profiles(db: Session, user: AuthPrincipal) -> dict[str, Any]:
    owner_id = _owner_patient_id(user)
    profiles = (
        db.query(NewbornProfile)
        .filter(NewbornProfile.patient_id == owner_id)
        .order_by(NewbornProfile.created_at.desc())
        .all()
    )
    if restricted():
        proofs=live_authorities(db,user.sub,"guardian")
        profiles=[p for p in profiles if guardian_matches(proofs,p.baby_name,p.birth_datetime.date().isoformat())]
    if not profiles:
        return {"profiles": []}

    profile_ids = [p.id for p in profiles]
    all_records = (
        db.query(NewbornScreeningRecord)
        .filter(NewbornScreeningRecord.newborn_profile_id.in_(profile_ids))
        .order_by(NewbornScreeningRecord.created_at.asc())
        .all()
    )
    all_stools = (
        db.query(NewbornStoolCheck)
        .filter(NewbornStoolCheck.newborn_profile_id.in_(profile_ids))
        .order_by(NewbornStoolCheck.created_at.desc())
        .all()
    )

    rec_by_profile: dict[str, list[NewbornScreeningRecord]] = {}
    for r in all_records:
        rec_by_profile.setdefault(r.newborn_profile_id, []).append(r)

    stool_by_profile: dict[str, list[NewbornStoolCheck]] = {}
    for s in all_stools:
        stool_by_profile.setdefault(s.newborn_profile_id, []).append(s)

    return {
        "profiles": [
            _profile_out(p, rec_by_profile.get(p.id, []), stool_by_profile.get(p.id, []))
            for p in profiles
        ]
    }


def _authorize_profile(
    db: Session,
    user: AuthPrincipal,
    profile_id: str,
    *,
    allow_doctor: bool = False,
) -> NewbornProfile:
    profile = db.get(NewbornProfile, profile_id)
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Newborn profile not found.")

    if user.role == UserRole.PATIENT:
        if profile.patient_id != _owner_patient_id(user):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this newborn profile.")
        require_guardian(db,user.sub,profile.baby_name,profile.birth_datetime.date().isoformat())
        return profile

    if allow_doctor and user.role == UserRole.DOCTOR and user.linked_doctor_id:
        is_linked = profile.linked_pediatrician_id == user.linked_doctor_id
        has_care = doctor_has_care_relationship(db, user.linked_doctor_id, profile.patient_id)
        if is_linked and (has_care or not restricted()):
            return profile
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this newborn profile.")


def _evaluate_result(
    payload: NewbornScreeningResultRequest,
) -> tuple[str, str, Optional[str], Optional[str], bool, bool, bool]:
    """Return (status, reason, confirmatory, specialist, g6pd_hit, scid_hit, galact_hit)."""
    code = payload.testCode.strip().lower()
    analyte = (payload.analyte or "").strip().lower()
    symptoms = {s.strip().lower() for s in payload.symptomFlags if s.strip()}
    val = payload.numericValue
    sec = payload.secondaryValue
    age_h = payload.collectedAgeHours

    meta = TEST_META_MAP.get(code, {})
    confirmatory = meta.get("confirmatoryTest")
    specialist = meta.get("recommendedSpecialist") or "Pediatrician"
    g6pd_hit = False
    scid_hit = False
    galact_hit = False

    # 1. Explicit acute danger symptom escalation always wins
    acute_hits = sorted(symptoms & ACUTE_EMERGENCY_SYMPTOMS)
    if acute_hits:
        reason = f"Acute newborn warning sign(s): {', '.join(h.replace('_', ' ') for h in acute_hits)}."
        return "EMERGENCY_RED_FLAG", reason, confirmatory, "Neonatologist / 24x7 ER", g6pd_hit, scid_hit, galact_hit

    if payload.qualitativeStatus == "BOOKED":
        return "BOOKED", "Screening appointment booked with NABL NBS lab.", confirmatory, specialist, False, False, False

    # 2. Numeric clinical cutoffs
    if code in {"cchd_pulse_ox", "rds_respiratory"} and val is not None:
        if val < 90.0:
            return (
                "EMERGENCY_RED_FLAG",
                f"Critical low oxygen saturation ({val:g}% < 90%).",
                "STAT 2D Pediatric Echocardiography & NICU Arterial Blood Gas",
                "Pediatric Cardiologist / NICU",
                False,
                False,
                False,
            )
        diff = abs(val - sec) if sec is not None else 0.0
        if (90.0 <= val <= 94.0) or diff > 3.0 or (sec is not None and 90.0 <= sec <= 94.0):
            return (
                "SCREEN_POSITIVE_PRIORITY",
                f"Borderline/positive CCHD screen (hand SpO₂ {val:g}%"
                + (f", foot {sec:g}%, diff {diff:g}%)." if sec is not None else ")."),
                "2D Pediatric Echocardiography (Echo)",
                "Pediatric Cardiologist",
                False,
                False,
                False,
            )
        return "NORMAL", f"Oxygen saturation within normal screening range ({val:g}%).", confirmatory, specialist, False, False, False

    if code == "hypoglycemia_bg" and val is not None:
        if val < 20.0:
            return (
                "EMERGENCY_RED_FLAG",
                f"Critical newborn hypoglycemia ({val:g} mg/dL < 20 mg/dL).",
                "STAT Lab Plasma Glucose & Urgent IV Dextrose Assessment",
                "Neonatologist (NICU)",
                False,
                False,
                False,
            )
        if val < 45.0:
            return (
                "SCREEN_POSITIVE_PRIORITY",
                f"Low newborn blood glucose ({val:g} mg/dL < 45 mg/dL).",
                "Laboratory Plasma Glucose Confirmation",
                "Neonatologist / Pediatric Endocrinologist",
                False,
                False,
                False,
            )
        return "NORMAL", f"Blood glucose reassuring ({val:g} mg/dL).", confirmatory, specialist, False, False, False

    if code == "sepsis_panel" and val is not None:
        if val > 12.0:
            return (
                "EMERGENCY_RED_FLAG",
                f"Elevated CRP ({val:g} mg/L > 12 mg/L) — urgent neonatal sepsis workup needed.",
                "CBC/ANC, Blood Culture & LP/CSF Evaluation in NICU",
                "Neonatologist (NICU)",
                False,
                False,
                False,
            )
        return "NORMAL", f"CRP within normal screening range ({val:g} mg/L).", confirmatory, specialist, False, False, False

    if code == "tsb_direct_bilirubin" or code == "biliary_atresia_screen":
        if analyte == "direct_bilirubin" or code == "biliary_atresia_screen":
            if val is not None and val > 1.0:
                return (
                    "SCREEN_POSITIVE_PRIORITY",
                    f"Elevated Direct Bilirubin ({val:g} mg/dL > 1.0 mg/dL) — evaluate biliary atresia within 60-day Kasai window.",
                    "Liver Ultrasound & Pediatric Hepatology Cholestasis Panel",
                    "Pediatric Hepatologist",
                    False,
                    False,
                    False,
                )
        if age_h is not None and age_h < 24.0 and (val is not None and val >= 5.0):
            return (
                "EMERGENCY_RED_FLAG",
                f"Elevated bilirubin ({val:g} mg/dL) in first 24 hours of life.",
                "STAT Total/Direct Bilirubin, ABO/Rh DCT & G6PD Assay",
                "Neonatologist (NICU)",
                False,
                False,
                False,
            )
        if val is not None and val >= 15.0:
            return (
                "SCREEN_POSITIVE_PRIORITY",
                f"Elevated TSB ({val:g} mg/dL) — review Bhutani risk zone for phototherapy.",
                "Serum Total & Direct Bilirubin, ABO/Rh DCT & G6PD Assay",
                "Neonatologist / Pediatrician",
                False,
                False,
                False,
            )
        if val is not None:
            return "NORMAL", f"Bilirubin level reassuring ({val:g} mg/dL).", confirmatory, specialist, False, False, False

    if code in {"dbs_core_ch_cah_g6pd", "dbs_tsh", "dbs_cah", "dbs_g6pd"}:
        if analyte == "g6pd" or code == "dbs_g6pd" or "g6pd_low" in symptoms:
            if (val is not None and val < 6.0) or "g6pd_low" in symptoms or payload.qualitativeStatus == "SCREEN_POSITIVE_PRIORITY":
                g6pd_hit = True
                return (
                    "SCREEN_POSITIVE_PRIORITY",
                    f"Low G6PD enzyme screen. {G6PD_SAFETY_NOTE}",
                    "Quantitative Erythrocyte G6PD Enzyme Assay",
                    "Pediatric Hematologist",
                    True,
                    False,
                    False,
                )
        if analyte in {"17ohp", "cah"} or code == "dbs_cah":
            if val is not None and val > 30.0:
                return (
                    "SCREEN_POSITIVE_PRIORITY",
                    f"Elevated 17-OHP ({val:g} ng/mL) — urgent CAH confirmation needed.",
                    "2nd-tier LC-MS/MS 17-OHP & Serum Electrolytes",
                    "Pediatric Endocrinologist",
                    False,
                    False,
                    False,
                )
        if analyte in {"", "tsh"} and val is not None:
            if val > 40.0:
                return (
                    "SCREEN_POSITIVE_PRIORITY",
                    f"Elevated heel-prick TSH ({val:g} mU/L > 40 mU/L).",
                    "Venous TSH + Free T4 (FT4)",
                    "Pediatric Endocrinologist",
                    False,
                    False,
                    False,
                )
            if val > 20.0:
                return (
                    "BORDERLINE_REPEAT",
                    f"Borderline heel-prick TSH ({val:g} mU/L > 20 mU/L) — repeat venous thyroid test.",
                    "Venous TSH + Free T4 (FT4)",
                    "Pediatric Endocrinologist",
                    False,
                    False,
                    False,
                )

    if code == "dbs_expanded_iem":
        if "galactosemia" in analyte or "galactosemia" in symptoms or "tgal" in analyte:
            if (val is not None and val > 10.0) or "galactosemia" in symptoms or payload.qualitativeStatus == "SCREEN_POSITIVE_PRIORITY":
                galact_hit = True
                return (
                    "SCREEN_POSITIVE_PRIORITY",
                    f"Elevated Total Galactose / possible Galactosemia. {GALACTOSEMIA_SAFETY_NOTE}",
                    "Quantitative GALT Enzyme Assay & Galactose-1-Phosphate",
                    "Pediatric Metabolic Specialist",
                    False,
                    False,
                    True,
                )
        if "abnormal_lcms" in symptoms:
            return (
                "SCREEN_POSITIVE_PRIORITY",
                "Abnormal expanded LC-MS/MS metabolic marker — urgent confirmation needed.",
                confirmatory or "Plasma Amino Acids, Urine Organic Acids & Molecular Testing",
                "Pediatric Metabolic / Genetic Specialist",
                False,
                False,
                False,
            )

    if code == "dbs_blood_immune":
        if "g6pd" in analyte or "g6pd_low" in symptoms:
            g6pd_hit = True
            return (
                "SCREEN_POSITIVE_PRIORITY",
                f"Preliminary G6PD deficiency flag. {G6PD_SAFETY_NOTE}",
                "Quantitative Erythrocyte G6PD Enzyme Assay",
                "Pediatric Hematologist",
                True,
                False,
                False,
            )
        if "scid" in analyte or "trec" in analyte or "scid_low_trec" in symptoms:
            scid_hit = True
            return (
                "SCREEN_POSITIVE_PRIORITY",
                f"Low TREC screen for SCID. {SCID_SAFETY_NOTE}",
                "Lymphocyte Flow Cytometry (hold live BCG/Rotavirus vaccines)",
                "Pediatric Immunologist",
                False,
                True,
                False,
            )
        if "sma" in analyte or "smn1_absent" in symptoms:
            return (
                "SCREEN_POSITIVE_PRIORITY",
                "Preliminary SMN1 deletion screen for SMA.",
                "SMN1 / SMN2 Copy Number MLPA",
                "Pediatric Neurologist / Geneticist",
                False,
                False,
                False,
            )
        if "cf" in analyte or "irt" in analyte:
            if val is not None and val > 60.0:
                return (
                    "SCREEN_POSITIVE_PRIORITY",
                    f"Elevated IRT ({val:g} ng/mL) — arrange Cystic Fibrosis confirmation.",
                    "Sweat Chloride Test & CFTR DNA Panel",
                    "Pediatric Pulmonologist",
                    False,
                    False,
                    False,
                )

    if code == "oae_hearing" and ("refer" in symptoms or payload.qualitativeStatus in {"SCREEN_POSITIVE_PRIORITY", "BORDERLINE_REPEAT"}):
        return (
            "SCREEN_POSITIVE_PRIORITY",
            "OAE 'Refer' result — confirm with diagnostic AABR/BERA before 3 months (treat <6 months).",
            "Diagnostic AABR / BERA",
            "Pediatric Audiologist / ENT",
            False,
            False,
            False,
        )

    if code == "red_reflex_eye" and ("leukocoria" in symptoms or payload.qualitativeStatus == "SCREEN_POSITIVE_PRIORITY"):
        return (
            "SCREEN_POSITIVE_PRIORITY",
            "Abnormal red reflex / leukocoria noted — arrange prompt Pediatric Ophthalmology review.",
            "Dilated Slit-Lamp & Retinal Examination",
            "Pediatric Ophthalmologist",
            False,
            False,
            False,
        )

    if code == "ddh_hip" and ("clunk_positive" in symptoms or payload.qualitativeStatus == "SCREEN_POSITIVE_PRIORITY"):
        return (
            "SCREEN_POSITIVE_PRIORITY",
            "Positive Barlow/Ortolani hip finding — arrange Infant Hip Ultrasound.",
            "Dynamic Infant Hip Ultrasound (<4–6 mo)",
            "Pediatric Orthopedist",
            False,
            False,
            False,
        )

    # 3. Early DBS <24h sampling repeat safeguard
    if code.startswith("dbs_") and age_h is not None and age_h < 24.0:
        return (
            "BORDERLINE_REPEAT",
            f"DBS sample collected early at {age_h:g}h (<24h). Repeat heel-prick DBS at 48–72h for accurate TSH/17-OHP/IEM screening.",
            "Repeat Heel-Prick DBS at 48–72 hours",
            "Pediatrician",
            False,
            False,
            False,
        )

    # 4. Explicit qualitative override
    if payload.qualitativeStatus in {"EMERGENCY_RED_FLAG", "SCREEN_POSITIVE_PRIORITY", "BORDERLINE_REPEAT"}:
        return (
            payload.qualitativeStatus,
            payload.resultSummary or "Abnormal screening entry flagged for pediatrician confirmation.",
            confirmatory,
            specialist,
            g6pd_hit,
            scid_hit,
            galact_hit,
        )

    return "NORMAL", "Screening value within expected reference window.", confirmatory, specialist, False, False, False


def submit_screening_result(
    db: Session,
    user: AuthPrincipal,
    profile_id: str,
    payload: NewbornScreeningResultRequest,
) -> dict[str, Any]:
    profile = _authorize_profile(db, user, profile_id, allow_doctor=True)
    code = payload.testCode.strip().lower()
    meta = TEST_META_MAP.get(code, {})
    now = datetime.now(timezone.utc)

    record = (
        db.query(NewbornScreeningRecord)
        .filter(
            NewbornScreeningRecord.newborn_profile_id == profile.id,
            NewbornScreeningRecord.test_code == code,
        )
        .first()
    )
    if not record:
        record = NewbornScreeningRecord(
            id=create_id("nbs_rec"),
            newborn_profile_id=profile.id,
            test_code=code,
            category=meta.get("groupKey", "general"),
            status="PENDING",
            created_at=now,
            updated_at=now,
        )
        db.add(record)

    eval_status, flag_reason, confirmatory, specialist, g6pd_hit, scid_hit, galact_hit = _evaluate_result(payload)

    record.status = eval_status
    record.collected_age_hours = payload.collectedAgeHours
    if payload.labName:
        record.lab_name = payload.labName.strip()
    record.result_summary = payload.resultSummary.strip() if payload.resultSummary else flag_reason
    record.flag_reason = flag_reason
    record.confirmatory_test = confirmatory
    record.recommended_specialist = specialist
    record.updated_at = now

    if g6pd_hit:
        profile.g6pd_alert_active = True
        profile.updated_at = now

    doctor_alerted = False
    notifications_sent = 0
    if eval_status in {"SCREEN_POSITIVE_PRIORITY", "EMERGENCY_RED_FLAG"}:
        record.followup_deadline_at = now + timedelta(hours=48)
        disclaimer = EMERGENCY_FLAG_DISCLAIMER if eval_status == "EMERGENCY_RED_FLAG" else PRELIMINARY_FLAG_DISCLAIMER
        title = (
            f"Urgent Newborn Alert: {meta.get('shortTitle') or code}"
            if eval_status == "EMERGENCY_RED_FLAG"
            else f"Screening Flag: {meta.get('shortTitle') or code}"
        )
        body = f"{disclaimer} Next step: {confirmatory or 'Confirmatory test'} with {specialist}."
        doctor_alerted, notifications_sent = _send_dual_alerts(
            db,
            profile=profile,
            acting_user=user,
            title=title,
            body=body,
            doctor_title=f"URGENT NBS Alert — {profile.baby_name} ({eval_status})",
            doctor_body=f"{meta.get('shortTitle') or code}: {flag_reason} Recommend {confirmatory or 'confirmation'} ({specialist}).",
            category="NEWBORN_SCREENING",
            related_id=record.id,
        )
        record.doctor_alerted = doctor_alerted
    elif eval_status == "BORDERLINE_REPEAT":
        record.followup_deadline_at = now + timedelta(days=3)
        record.doctor_alerted = False
    else:
        record.followup_deadline_at = None
        record.doctor_alerted = False

    log_audit(
        db,
        entity_type="newborn_screening_record",
        entity_id=record.id,
        actor_user_id=user.sub,
        actor_role=user.role.value,
        action="SUBMIT_SCREENING_RESULT",
        details={"testCode": code, "status": eval_status, "doctorAlerted": doctor_alerted},
    )
    db.commit()
    db.refresh(record)
    db.refresh(profile)

    birth_dt = profile.birth_datetime
    if birth_dt.tzinfo is None:
        birth_dt = birth_dt.replace(tzinfo=timezone.utc)

    all_records = (
        db.query(NewbornScreeningRecord)
        .filter(NewbornScreeningRecord.newborn_profile_id == profile.id)
        .order_by(NewbornScreeningRecord.created_at.asc())
        .all()
    )
    scid_active = _has_scid_alert(all_records)

    return {
        "record": _record_out(record, birth_dt),
        "g6pdAlertActive": bool(profile.g6pd_alert_active),
        "scidAlertActive": scid_active,
        "safetyNotes": [
            n
            for n in (
                G6PD_SAFETY_NOTE if g6pd_hit else None,
                SCID_SAFETY_NOTE if scid_hit else None,
                GALACTOSEMIA_SAFETY_NOTE if galact_hit else None,
            )
            if n
        ],
        "notificationsSent": notifications_sent,
        "doctorAlerted": bool(record.doctor_alerted),
    }


def update_newborn_profile(
    db: Session,
    user: AuthPrincipal,
    profile_id: str,
    payload: NewbornProfileUpdateRequest,
) -> dict[str, Any]:
    profile = _authorize_profile(db, user, profile_id, allow_doctor=False)
    now = datetime.now(timezone.utc)
    changed_fields: list[str] = []

    if "linkedPediatricianId" in payload.model_fields_set:
        profile.linked_pediatrician_id = (
            payload.linkedPediatricianId.strip() if payload.linkedPediatricianId else None
        )
        changed_fields.append("linkedPediatricianId")
    if "linkedHospitalId" in payload.model_fields_set:
        profile.linked_hospital_id = (
            payload.linkedHospitalId.strip() if payload.linkedHospitalId else None
        )
        changed_fields.append("linkedHospitalId")
    if payload.riskFlags is not None:
        risks = set(payload.riskFlags)
        if profile.gestational_weeks < 37.0:
            risks.add("preterm")
        if profile.birth_weight_grams < 2500:
            risks.add("lbw")
        profile.risk_flags_json = json.dumps(sorted(risks))
        changed_fields.append("riskFlags")

    profile.updated_at = now
    log_audit(
        db,
        entity_type="newborn_profile",
        entity_id=profile.id,
        actor_user_id=user.sub,
        actor_role=user.role.value,
        action="UPDATE_NEWBORN_PROFILE",
        details={"changedFields": changed_fields},
    )
    db.commit()
    db.refresh(profile)

    records = (
        db.query(NewbornScreeningRecord)
        .filter(NewbornScreeningRecord.newborn_profile_id == profile.id)
        .order_by(NewbornScreeningRecord.created_at.asc())
        .all()
    )
    stools = (
        db.query(NewbornStoolCheck)
        .filter(NewbornStoolCheck.newborn_profile_id == profile.id)
        .order_by(NewbornStoolCheck.created_at.desc())
        .all()
    )
    return _profile_out(profile, records, stools)


_ALERT_SEVERITY_RANK = {
    "EMERGENCY_RED_FLAG": 0,
    "SCREEN_POSITIVE_PRIORITY": 1,
    "BORDERLINE_REPEAT": 2,
}


def list_doctor_nbs_alerts(db: Session, user: AuthPrincipal) -> dict[str, Any]:
    doctor_id = user.linked_doctor_id
    if not doctor_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Doctor assignment required to view NBS alert queue.",
        )

    query=db.query(NewbornProfile).filter(NewbornProfile.linked_pediatrician_id==doctor_id)
    if restricted():
        from app.models.domain import Appointment
        now=datetime.now(timezone.utc)
        eligible=db.query(Appointment.patient_id).filter(
            Appointment.doctor_id==doctor_id,Appointment.status!="Cancelled",
            Appointment.appointment_date.between((now-timedelta(days=30)).date().isoformat(), (now+timedelta(days=7)).date().isoformat()))
        query=query.filter(NewbornProfile.patient_id.in_(eligible))
    accessible_profiles=query.order_by(NewbornProfile.updated_at.desc()).all()
    if not accessible_profiles:
        return {"alerts": []}

    profile_map = {p.id: p for p in accessible_profiles}
    profile_ids = list(profile_map.keys())

    all_records = (
        db.query(NewbornScreeningRecord)
        .filter(NewbornScreeningRecord.newborn_profile_id.in_(profile_ids))
        .all()
    )
    flagged_stools = (
        db.query(NewbornStoolCheck)
        .filter(
            NewbornStoolCheck.newborn_profile_id.in_(profile_ids),
            NewbornStoolCheck.flagged_biliary_atresia_risk.is_(True),
        )
        .all()
    )

    records_by_profile: dict[str, list[NewbornScreeningRecord]] = {}
    for rec in all_records:
        records_by_profile.setdefault(rec.newborn_profile_id, []).append(rec)

    scid_by_profile = {
        pid: _has_scid_alert(records_by_profile.get(pid, [])) for pid in profile_ids
    }

    alerts: list[dict[str, Any]] = []
    for rec in all_records:
        if rec.status not in _ALERT_SEVERITY_RANK:
            continue
        prof = profile_map[rec.newborn_profile_id]
        birth_dt = prof.birth_datetime
        if birth_dt.tzinfo is None:
            birth_dt = birth_dt.replace(tzinfo=timezone.utc)
        rec_out = _record_out(rec, birth_dt)
        updated_iso = rec.updated_at.isoformat() if rec.updated_at else ""
        alerts.append(
            {
                "id": rec.id,
                "alertType": "screening_record",
                "profileId": prof.id,
                "babyName": prof.baby_name,
                "gestationalWeeks": prof.gestational_weeks,
                "birthWeightGrams": prof.birth_weight_grams,
                "g6pdAlertActive": bool(prof.g6pd_alert_active),
                "scidAlertActive": scid_by_profile.get(prof.id, False),
                "status": rec.status,
                "record": rec_out,
                "followupDeadlineAt": rec_out["followupDeadlineAt"],
                "updatedAt": updated_iso,
            }
        )

    for stool in flagged_stools:
        prof = profile_map[stool.newborn_profile_id]
        stool_out = _stool_check_out(stool)
        created_at = stool.created_at
        if created_at.tzinfo is None:
            created_at = created_at.replace(tzinfo=timezone.utc)
        deadline_iso = (created_at + timedelta(hours=48)).isoformat()
        alerts.append(
            {
                "id": stool.id,
                "alertType": "stool_check",
                "profileId": prof.id,
                "babyName": prof.baby_name,
                "gestationalWeeks": prof.gestational_weeks,
                "birthWeightGrams": prof.birth_weight_grams,
                "g6pdAlertActive": bool(prof.g6pd_alert_active),
                "scidAlertActive": scid_by_profile.get(prof.id, False),
                "status": "SCREEN_POSITIVE_PRIORITY",
                "record": {
                    "id": stool.id,
                    "testCode": "biliary_atresia_screen",
                    "title": f"Pale Stool Check (#{stool.swatch_number} {stool_out['swatchLabel']})",
                    "status": "SCREEN_POSITIVE_PRIORITY",
                    "flagReason": (
                        f"Pale stool swatch #{stool.swatch_number} logged at Day {stool.baby_age_days}. "
                        "Evaluate for biliary atresia within the 60-day Kasai golden window."
                    ),
                    "confirmatoryTest": stool_out["confirmatoryTest"],
                    "recommendedSpecialist": stool_out["recommendedSpecialist"],
                    "followupDeadlineAt": deadline_iso,
                    "disclaimer": PRELIMINARY_FLAG_DISCLAIMER,
                },
                "followupDeadlineAt": deadline_iso,
                "updatedAt": created_at.isoformat(),
            }
        )

    alerts.sort(key=lambda item: item["updatedAt"], reverse=True)
    alerts.sort(key=lambda item: _ALERT_SEVERITY_RANK.get(item["status"], 99))
    return {"alerts": alerts}


def submit_stool_check(
    db: Session,
    user: AuthPrincipal,
    profile_id: str,
    payload: NewbornStoolCheckRequest,
) -> dict[str, Any]:
    profile = _authorize_profile(db, user, profile_id, allow_doctor=False)
    now = datetime.now(timezone.utc)

    is_pale = payload.swatchNumber in (1, 2, 3)
    is_prolonged_cholestatic = payload.babyAgeDays >= 14 and payload.jaundicePresent and payload.darkUrine
    flagged = bool(is_pale or is_prolonged_cholestatic)

    row = NewbornStoolCheck(
        id=create_id("nbs_stool"),
        newborn_profile_id=profile.id,
        swatch_number=payload.swatchNumber,
        baby_age_days=payload.babyAgeDays,
        jaundice_present=payload.jaundicePresent,
        dark_urine=payload.darkUrine,
        flagged_biliary_atresia_risk=flagged,
        notes=payload.notes.strip() if payload.notes else None,
        created_at=now,
    )
    db.add(row)

    doctor_alerted = False
    if flagged:
        # Also mirror the alert onto the biliary_atresia_screen timeline card if present
        ba_rec = (
            db.query(NewbornScreeningRecord)
            .filter(
                NewbornScreeningRecord.newborn_profile_id == profile.id,
                NewbornScreeningRecord.test_code == "biliary_atresia_screen",
            )
            .first()
        )
        reason = (
            f"Pale/acholic stool swatch #{payload.swatchNumber} logged at Day {payload.babyAgeDays}."
            if is_pale
            else f"Prolonged jaundice with dark urine logged at Day {payload.babyAgeDays}."
        )
        reason += " Urgent Fractionated Direct Bilirubin recommended (60-day Kasai golden window)."

        doctor_alerted, _ = _send_dual_alerts(
            db,
            profile=profile,
            acting_user=user,
            title="Biliary Atresia Screening Alert — Direct Bilirubin Needed",
            body=f"{PRELIMINARY_FLAG_DISCLAIMER} {reason}",
            doctor_title=f"URGENT Biliary Atresia Risk — {profile.baby_name} (Day {payload.babyAgeDays})",
            doctor_body=f"{reason} Recommend Fractionated Direct Bilirubin & Pediatric Hepatology referral.",
            category="NEWBORN_SCREENING",
            related_id=row.id,
        )
        if ba_rec:
            ba_rec.status = "SCREEN_POSITIVE_PRIORITY"
            ba_rec.flag_reason = reason
            ba_rec.confirmatory_test = "Fractionated Direct Bilirubin & Pediatric Liver Ultrasound"
            ba_rec.recommended_specialist = "Pediatric Hepatologist"
            ba_rec.followup_deadline_at = now + timedelta(hours=48)
            ba_rec.doctor_alerted = doctor_alerted
            ba_rec.updated_at = now

    log_audit(
        db,
        entity_type="newborn_stool_check",
        entity_id=row.id,
        actor_user_id=user.sub,
        actor_role=user.role.value,
        action="SUBMIT_STOOL_CHECK",
        details={"swatchNumber": payload.swatchNumber, "flagged": flagged},
    )
    db.commit()
    db.refresh(row)

    out = _stool_check_out(row)
    out["doctorAlerted"] = doctor_alerted
    out["kasaiWindowRemainingDays"] = max(0, 60 - payload.babyAgeDays)
    return out


def get_nbs_ecosystem_providers(
    db: Session,
    *,
    test_code: Optional[str] = None,
    condition: Optional[str] = None,
) -> dict[str, Any]:
    tc = (test_code or "").strip().lower()
    cond_low = (condition or "").strip().lower()
    meta = TEST_META_MAP.get(tc, {})

    needed_caps = set(meta.get("nablCapabilities") or [])
    labs = []
    for lab in SPECIALIZED_NBS_LABS:
        cap_hits = len(needed_caps & set(lab["capabilities"])) if needed_caps else 0
        labs.append({**lab, "matchScore": cap_hits})
    labs.sort(key=lambda x: (-x["matchScore"], x["distanceKm"]))

    hosp_rows = (
        db.query(Hospital)
        .filter(Hospital.deleted_at.is_(None))
        .options(
            selectinload(Hospital.beds),
            selectinload(Hospital.photos),
            selectinload(Hospital.facilities),
            selectinload(Hospital.equipment),
            selectinload(Hospital.doctor_assignments).joinedload(DoctorHospitalAssignment.doctor),
        )
        .order_by(Hospital.name.asc())
        .all()
    )
    doc_ids = {link.doctor_id for row in hosp_rows for link in row.doctor_assignments}
    hours = availability_by_doctor(db, doc_ids)
    tertiary_hospitals = []
    for h_row in hosp_rows:
        h_out = hydrate_hospital(db, h_row, None, None, availability=hours)
        tertiary_hospitals.append(
            {
                **h_out,
                "nbsCapabilities": [
                    "Level-III NICU Referral",
                    "Phototherapy / Exchange Transfusion",
                    "Pediatric Cardiology & Echo",
                    "Pediatric Ophthalmology / ROP",
                ],
            }
        )

    all_docs = hydrate_doctors(
        db,
        db.query(Doctor).filter(Doctor.deleted_at.is_(None)).order_by(Doctor.rating.desc()).all(),
    )
    target_spec_text = f"{meta.get('recommendedSpecialist') or ''} {cond_low}".lower()
    ranked_docs = []
    for d in all_docs:
        spec_low = f"{d.get('specialization') or ''} {d.get('roleSummary') or ''}".lower()
        score = 0
        if "pediat" in spec_low or "neonat" in spec_low:
            score += 40
        if target_spec_text:
            for token in ("cardio", "endocrin", "hepat", "ophthalm", "orthoped", "ent", "hemat", "immun", "neuro"):
                if token in target_spec_text and token in spec_low:
                    score += 30
        ranked_docs.append({**d, "nbsMatchScore": score})
    ranked_docs.sort(key=lambda d: (-d["nbsMatchScore"], -(d.get("rating") or 0)))

    return {
        "filter": {"testCode": tc or None, "condition": cond_low or None},
        "recommendedSpecialist": meta.get("recommendedSpecialist") or "Pediatrician / Neonatologist",
        "nbsLabs": labs,
        "tertiaryHospitals": tertiary_hospitals[:5],
        "specialists": ranked_docs[:6],
    }
