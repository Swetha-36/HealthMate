"""Idempotent seed script for all extended frontend demo features.

Reads canonical snapshot at backend/app/data/frontend_catalog_seed.json (generated directly
from frontend/src/constants/*.js) so backend PostgreSQL tables match frontend 1:1.

Run via:
  cd backend && .venv/bin/python -m scripts.seed_extended_catalog
"""
import json
from pathlib import Path
from typing import Dict

from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models.extended_features import (
    ChildcareOtcMedication,
    ChildhoodVaccine,
    MedicalDomain,
    MedicalSpecialty,
    PediatricDoctor,
    PediatricHospital,
    PediatricProblem,
    ServiceCategory,
    ServiceItem,
)

SNAPSHOT_PATH = Path(__file__).resolve().parents[1] / "app" / "data" / "frontend_catalog_seed.json"


def _slugify(value: str) -> str:
    return "".join(ch.lower() if ch.isalnum() else "_" for ch in value).strip("_")[:56]


def seed_extended_catalog(db: Session) -> Dict[str, int]:
    data = json.loads(SNAPSHOT_PATH.read_text(encoding="utf-8"))
    counts = {
        "medical_domains": 0,
        "medical_specialties": 0,
        "pediatric_hospitals": 0,
        "pediatric_doctors": 0,
        "pediatric_problems": 0,
        "childcare_otc_medications": 0,
        "childhood_vaccines": 0,
        "service_categories": 0,
        "service_items": 0,
    }

    # 1. Medical Domains (5 Pediatric + 7 Adult)
    sort_idx = 0
    for dom in data.get("pediatricDomains", []):
        sort_idx += 1
        row = db.get(MedicalDomain, dom["id"]) or MedicalDomain(id=dom["id"])
        row.category = "Pediatrics"
        row.label = dom["label"]
        row.full_label = dom.get("fullLabel", dom["label"])
        row.short_desc = dom.get("shortDesc", "")
        row.core_specialties_json = []
        row.deep_subspecialties_json = []
        row.sub_tags_json = []
        row.sort_order = sort_idx
        db.merge(row)
        counts["medical_domains"] += 1

    for dom in data.get("adultMedicalDomains", []):
        sort_idx += 1
        row = db.get(MedicalDomain, dom["id"]) or MedicalDomain(id=dom["id"])
        row.category = dom.get("category", dom["label"])
        row.label = dom["label"]
        row.full_label = dom.get("category", dom["label"])
        row.short_desc = ", ".join(dom.get("coreSpecialties", [])[:4])
        row.core_specialties_json = dom.get("coreSpecialties", [])
        row.deep_subspecialties_json = dom.get("deepSubspecialties", [])
        row.sub_tags_json = dom.get("subTags", [])
        row.sort_order = sort_idx
        db.merge(row)
        counts["medical_domains"] += 1

    db.flush()

    # 2. Medical Specialties (39 Pediatric + Adult core specialties)
    spec_idx = 0
    for item in data.get("pediatricTaxonomy", []):
        spec_idx += 1
        row = db.get(MedicalSpecialty, item["id"]) or MedicalSpecialty(id=item["id"])
        row.category = "Pediatrics"
        row.domain_id = item["domainId"]
        row.domain_label = item["domainLabel"]
        row.specialty = item["specialty"]
        row.short_title = item.get("shortTitle", item["specialty"])
        row.age_focus = item.get("ageFocus")
        row.age_bands_json = item.get("ageBands", [])
        row.clinical_focus = item.get("clinicalFocus", "")
        row.sub_tags_json = item.get("subTags", [])
        row.hospital_id = item.get("hospitalId")
        row.sort_order = spec_idx
        db.merge(row)
        counts["medical_specialties"] += 1

    for dom in data.get("adultMedicalDomains", []):
        for spec_name in dom.get("coreSpecialties", []):
            spec_idx += 1
            sid = f"ad_{dom['id'][:10]}_{_slugify(spec_name)}"[:64]
            row = db.get(MedicalSpecialty, sid) or MedicalSpecialty(id=sid)
            row.category = dom.get("category", dom["label"])
            row.domain_id = dom["id"]
            row.domain_label = dom["label"]
            row.specialty = spec_name
            row.short_title = spec_name
            row.age_focus = "Adult / General"
            row.age_bands_json = []
            row.clinical_focus = ", ".join(dom.get("deepSubspecialties", [])[:3])
            row.sub_tags_json = dom.get("subTags", [])
            row.hospital_id = None
            row.sort_order = spec_idx
            db.merge(row)
            counts["medical_specialties"] += 1

    # 3. Pediatric Hospitals
    for h in data.get("pediatricHospitals", []):
        coords = h.get("coordinates") or {}
        row = db.get(PediatricHospital, h["id"]) or PediatricHospital(id=h["id"])
        row.name = h["name"]
        row.address = h.get("address", "")
        row.city = h.get("city", "")
        row.area = h.get("area")
        row.pin_code = h.get("pinCode")
        row.latitude = coords.get("latitude")
        row.longitude = coords.get("longitude")
        row.default_distance_km = h.get("defaultDistanceKm")
        row.phone = h.get("phone")
        row.email = h.get("email")
        row.description = h.get("description")
        row.operating_hours = h.get("operatingHours")
        row.age_range_label = h.get("ageRangeLabel", "0–14 years")
        row.is_open = bool(h.get("isOpen", True))
        row.emergency_available = bool(h.get("emergencyAvailable", True))
        row.facilities_json = h.get("facilities", [])
        row.beds_json = h.get("beds", [])
        row.equipment_json = h.get("equipment", [])
        row.photos_json = h.get("photos", [])
        row.is_sample = bool(h.get("isSample", True))
        row.raw_json = h
        db.merge(row)
        counts["pediatric_hospitals"] += 1

    # 4. Pediatric Doctors (all 40 specialists across 39 pediatric specialties)
    for d in data.get("pediatricDoctors", []):
        row = db.get(PediatricDoctor, d["id"]) or PediatricDoctor(id=d["id"])
        row.full_name = d["fullName"]
        row.category = d.get("category", "Pediatrics")
        row.domain_id = d.get("domainId", "primary_age")
        row.domain = d.get("domain", "Primary & Age-Specific Pediatrics")
        row.specialization = d["specialization"]
        row.qualifications = d.get("qualifications")
        row.experience_years = int(d.get("experienceYears") if d.get("experienceYears") is not None else 5)
        row.rating = float(d.get("rating") if d.get("rating") is not None else 4.8)
        row.review_count = int(d.get("reviewCount") if d.get("reviewCount") is not None else 0)
        in_person = float(d.get("inPersonFee") if d.get("inPersonFee") is not None else 80)
        video_raw = d.get("videoFee")
        row.in_person_fee = in_person
        row.video_fee = float(video_raw) if video_raw is not None else in_person
        row.currency = d.get("currency", "USD")
        row.hospital_id = d.get("hospitalId")
        row.hospital_name = d.get("hospitalName")
        row.city = d.get("city")
        row.area = d.get("area")
        row.age_bands_json = d.get("ageBands", [])
        row.age_range_label = d.get("ageRangeLabel", "0–14 years")
        row.clinical_focus = d.get("clinicalFocus")
        row.sub_tags_json = d.get("subTags", [])
        row.diseases_json = d.get("diseasesTreated", [])
        row.symptoms_json = d.get("symptomsHandled", [])
        row.consultation_types_json = d.get("consultationTypes", ["In-Person", "Video"])
        row.working_days_json = d.get("workingDays", [1, 2, 3, 4, 5])
        row.slot_template_json = d.get("slotTemplate", ["09:00", "10:30", "14:00", "16:00"])
        row.video_slot_template_json = d.get("videoSlotTemplate", ["09:30", "13:00", "17:00"])
        row.raw_json = d
        db.merge(row)
        counts["pediatric_doctors"] += 1

    # 5. Pediatric Problems
    for idx, prob in enumerate(data.get("pediatricProblems", []), 1):
        row = db.get(PediatricProblem, prob["id"]) or PediatricProblem(id=prob["id"])
        row.title = prob["title"]
        row.problem_tag = prob.get("problemTag")
        row.subtitle = prob.get("subtitle")
        row.specialization = prob["specialization"]
        row.age_bands_json = prob.get("ageBands", [])
        row.icon = prob.get("icon")
        row.tone = prob.get("tone", "primary")
        row.sort_order = idx
        db.merge(row)
        counts["pediatric_problems"] += 1

    # 6. OTC Emergency Medications (no-prescription)
    for idx, med in enumerate(data.get("childcareOtcMedications", []), 1):
        row = db.get(ChildcareOtcMedication, med["id"]) or ChildcareOtcMedication(id=med["id"])
        row.name = med["name"]
        row.category = med["category"]
        row.prescription_required = bool(med.get("prescriptionRequired", False))
        row.age_rule = med["ageRule"]
        row.age_bands_json = med.get("ageBands", [])
        row.treats = med.get("treats")
        row.safe_parent_steps_json = med.get("safeParentSteps", [])
        row.avoid_when = med["avoidWhen"]
        row.red_flags_to_doctor = med.get("redFlagsToDoctor")
        row.recommended_specialty = med["recommendedSpecialty"]
        row.sort_order = idx
        db.merge(row)
        counts["childcare_otc_medications"] += 1

    # 7. Childhood Vaccines (0-3y educational guide)
    for idx, vac in enumerate(data.get("childhoodVaccines", []), 1):
        row = db.get(ChildhoodVaccine, vac["id"]) or ChildhoodVaccine(id=vac["id"])
        row.vaccine_name = vac["vaccineName"]
        row.dose_label = vac.get("doseLabel")
        row.milestone_key = vac["milestoneKey"]
        row.age_label = vac["ageLabel"]
        row.route = vac.get("route")
        row.diseases_prevented_json = vac.get("diseasesPrevented", [])
        row.why_required = vac["whyRequired"]
        row.typical_mild_reactions = vac.get("typicalMildReactions")
        row.when_to_consult_doctor = vac.get("whenToConsultDoctor")
        row.recommended_specialty = vac["recommendedSpecialty"]
        row.sort_order = idx
        db.merge(row)
        counts["childhood_vaccines"] += 1

    # 8. Healthcare Services Categories & Items
    cat_by_route: Dict[str, str] = {}
    for idx, cat in enumerate(data.get("serviceCategories", []), 1):
        row = db.get(ServiceCategory, cat["id"]) or ServiceCategory(id=cat["id"])
        row.title = cat["title"]
        row.subtitle = cat.get("subtitle")
        row.icon = cat.get("icon")
        row.route = cat.get("route") or cat["id"]
        row.keywords_json = cat.get("keywords", [])
        row.enabled = bool(cat.get("enabled", True))
        row.category_type = cat.get("category", "standard")
        row.group_name = cat.get("group", "primary")
        row.direct_shortcuts_json = cat.get("directShortcuts", [])
        row.sort_order = idx
        db.merge(row)
        cat_by_route[row.route] = row.id
        counts["service_categories"] += 1

    db.flush()

    for route_key, items in (data.get("servicePageItems") or {}).items():
        cat_id = cat_by_route.get(route_key)
        if not cat_id:
            continue
        for idx, item in enumerate(items, 1):
            iid = f"{_slugify(route_key)}_{_slugify(item['id'])}"[:64]
            row = db.get(ServiceItem, iid) or ServiceItem(id=iid)
            row.category_id = cat_id
            row.route_key = route_key
            row.item_code = item["id"]
            row.title = item["title"]
            row.subtitle = item.get("subtitle")
            row.icon = item.get("icon")
            row.availability = item.get("availability", "available")
            row.target_type = item.get("targetType")
            row.target_route = item.get("route")
            row.params_json = item.get("params") or {}
            row.sort_order = idx
            db.merge(row)
            counts["service_items"] += 1

    db.commit()
    return counts


def main():
    with SessionLocal() as db:
        counts = seed_extended_catalog(db)
        print("Extended catalog seeded:", json.dumps(counts, indent=2))


if __name__ == "__main__":
    main()
