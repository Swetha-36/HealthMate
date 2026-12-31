"""Authoritative 8-system medical care taxonomy & idempotent Hyderabad ecosystem seeder."""
import json
from typing import Any

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password
from app.db.spatial import to_wkt_point
from app.models.domain import (
    Doctor,
    DoctorAvailability,
    DoctorHospitalAssignment,
    Hospital,
    HospitalBed,
    HospitalFacility,
    User,
)
from app.models.medical_systems import MedicalSystem, MedicalSystemRole

RED_FLAG_KEYWORDS = (
    "chest pain",
    "heart attack",
    "stroke",
    "can't breathe",
    "cannot breathe",
    "shortness of breath",
    "severe bleeding",
    "unconscious",
    "seizure",
    "accident",
    "trauma",
    "cardiac arrest",
    "paralysis",
)

MEDICAL_SYSTEMS_SEED: list[dict[str, Any]] = [
    {
        "key": "allopathy",
        "name": "Allopathy (Modern Medicine)",
        "short_label": "Allopathy",
        "degrees": "MBBS, MD, MS, DM, MCh",
        "council_name": "NMC — National Medical Commission",
        "best_suited_for": (
            "Acute emergencies, surgery, ICU/trauma, infections, diagnostics, "
            "and evidence-based chronic disease management."
        ),
        "emergency_capable": True,
        "scope_disclaimer": (
            "Verified NMC practitioner. Primary route for acute emergencies, trauma, "
            "surgery, ICU care, and Emergency SOS dispatch."
        ),
        "keywords": [
            "allopathy", "modern medicine", "mbbs", "md", "ms", "cardiology", "heart",
            "fever", "infection", "surgery", "emergency", "icu", "trauma", "diabetes",
            "hypertension", "chest pain", "stroke", "pediatrics", "pregnancy", "neurology",
            "orthopedic", "blood pressure", "asthma", "general physician",
        ],
        "display_order": 1,
        "roles": [
            ("allopathy_general_physician", "General Physician", "Primary adult medicine, fever & chronic disease", ["fever", "cold", "infection", "diabetes", "bp", "hypertension", "fatigue", "checkup"]),
            ("allopathy_cardiologist", "Cardiologist", "Heart health, ECG, arrhythmias & hypertension", ["heart", "chest pain", "palpitations", "ecg", "blood pressure", "cholesterol", "cardiac"]),
            ("allopathy_obgyn", "OB-GYN", "Maternity, pregnancy, PCOS & women's medicine", ["pregnancy", "maternity", "pcos", "fertility", "periods", "menopause", "obgyn"]),
            ("allopathy_pediatrician", "Pediatrician", "Childhood illnesses, growth & immunizations", ["child", "baby", "vaccine", "infant", "fever child", "pediatric"]),
            ("allopathy_neurologist", "Neurologist", "Stroke, migraine, epilepsy & nerve disorders", ["migraine", "headache", "stroke", "seizure", "epilepsy", "nerve", "vertigo"]),
            ("allopathy_ortho_surgeon", "Orthopedic & General Surgeon", "Fractures, joint replacement & surgical care", ["fracture", "knee", "bone", "surgery", "joint", "trauma", "hernia"]),
            ("allopathy_er_specialist", "ER Specialist", "24x7 acute emergency, resuscitation & trauma", ["emergency", "er", "accident", "bleeding", "unconscious", "acute", "trauma", "chest pain"]),
        ],
    },
    {
        "key": "ayurveda",
        "name": "Ayurveda",
        "short_label": "Ayurveda",
        "degrees": "BAMS, MD/MS (Ayurveda)",
        "council_name": "NCISM",
        "best_suited_for": (
            "Chronic lifestyle disorders, digestive/joint wellness, Panchakarma detox, "
            "preventive immunity, and supportive holistic care."
        ),
        "emergency_capable": False,
        "scope_disclaimer": (
            "Verified NCISM practitioner. For acute emergencies, always use "
            "Emergency SOS / 24x7 Allopathy ER."
        ),
        "keywords": [
            "ayurveda", "ayurvedic", "bams", "panchakarma", "kayachikitsa", "detox",
            "dosha", "arthritis", "digestive", "acidity", "joint pain", "immunity",
            "holistic", "herbal", "prasuti", "shalakya", "shalya", "chronic lifestyle",
        ],
        "display_order": 2,
        "roles": [
            ("ayurveda_kayachikitsa", "Kayachikitsa (Internal Medicine)", "Metabolic balance, digestion, skin & lifestyle care", ["acidity", "digestion", "ibs", "diabetes", "thyroid", "arthritis", "immunity", "lifestyle"]),
            ("ayurveda_panchakarma", "Panchakarma Specialist", "Supervised detoxification, Abhyanga & rejuvenation", ["panchakarma", "detox", "stress", "joint stiffness", "abhyanga", "shirodhara", "rejuvenation"]),
            ("ayurveda_prasuti", "Prasuti Tantra (Women's Health)", "PCOS, menstrual wellness & postnatal Ayurvedic care", ["pcos", "periods", "women", "postnatal", "hormonal", "prasuti"]),
            ("ayurveda_shalakya", "Shalakya (ENT/Eye)", "Sinus, migraine, eye strain & allergic rhinitis care", ["sinus", "ent", "eye", "migraine", "allergy", "tinnitus", "shalakya"]),
            ("ayurveda_shalya", "Shalya", "Anorectal & para-surgical Ayurvedic consultations", ["piles", "fistula", "ksharasutra", "shalya", "wound"]),
        ],
    },
    {
        "key": "homeopathy",
        "name": "Homeopathy",
        "short_label": "Homeopathy",
        "degrees": "BHMS, MD (Hom)",
        "council_name": "NCH — National Commission for Homoeopathy",
        "best_suited_for": (
            "Chronic allergies, skin conditions (eczema/psoriasis), migraine, "
            "respiratory sensitivities, and gentle constitutional care."
        ),
        "emergency_capable": False,
        "scope_disclaimer": (
            "Verified NCH practitioner. For acute emergencies, always use "
            "Emergency SOS / 24x7 Allopathy ER."
        ),
        "keywords": [
            "homeopathy", "homoeopathy", "bhms", "allergy", "eczema", "psoriasis",
            "migraine", "sinusitis", "asthma support", "constitutional", "gentle",
            "urticaria", "hair fall", "classical homeopath",
        ],
        "display_order": 3,
        "roles": [
            ("homeopathy_classical", "Classical Homeopath", "Individualized constitutional remedies & chronic follow-up", ["classical", "constitutional", "chronic", "holistic", "immunity", "fatigue"]),
            ("homeopathy_constitutional", "Constitutional Physician", "Migraine, hormonal & long-term sensitivity care", ["migraine", "headache", "thyroid", "pcos", "stress", "insomnia"]),
            ("homeopathy_pediatric", "Pediatric Homeopathy Consultant", "Gentle support for recurrent colds, tonsils & allergies", ["child allergy", "tonsils", "recurrent cold", "pediatric homeopathy", "adenoids"]),
            ("homeopathy_skin_allergy", "Skin & Allergy Homeopathy Consultant", "Eczema, psoriasis, acne, hives & allergic rhinitis", ["eczema", "psoriasis", "skin", "allergy", "acne", "urticaria", "hives", "dermatitis"]),
        ],
    },
    {
        "key": "unani",
        "name": "Unani",
        "short_label": "Unani",
        "degrees": "BUMS, MD (Unani)",
        "council_name": "NCISM",
        "best_suited_for": (
            "Regimenal therapies (cupping/hijama, dietetics), musculoskeletal "
            "stiffness, and metabolic & digestive balance."
        ),
        "emergency_capable": False,
        "scope_disclaimer": (
            "Verified NCISM practitioner. For acute emergencies, always use "
            "Emergency SOS / 24x7 Allopathy ER."
        ),
        "keywords": [
            "unani", "bums", "hijama", "cupping", "moalajat", "ilaj-bit-tadbeer",
            "regimenal", "amraz-e-niswan", "digestive", "stiffness", "metabolic", "liver",
        ],
        "display_order": 4,
        "roles": [
            ("unani_moalajat", "Moalajat (Internal Medicine)", "Digestive, metabolic, respiratory & liver wellness", ["digestion", "liver", "metabolic", "diabetes", "chronic cough", "moalajat"]),
            ("unani_tadbeer", "Ilaj-bit-Tadbeer (Regimenal Therapy)", "Cupping (Hijama), massage & therapeutic dietetics", ["cupping", "hijama", "back pain", "stiffness", "migraine", "tadbeer", "regimenal"]),
            ("unani_niswan", "Amraz-e-Niswan (Women's Care)", "Women's reproductive & hormonal wellness in Unani", ["women", "pcos", "hormonal", "menstrual", "niswan"]),
        ],
    },
    {
        "key": "siddha",
        "name": "Siddha",
        "short_label": "Siddha",
        "degrees": "BSMS, MD (Siddha)",
        "council_name": "NCISM",
        "best_suited_for": (
            "Traditional South Indian herbo-mineral care, joint/nerve Varmam therapy, "
            "and skin & respiratory wellness."
        ),
        "emergency_capable": False,
        "scope_disclaimer": (
            "Verified NCISM practitioner. For acute emergencies, always use "
            "Emergency SOS / 24x7 Allopathy ER."
        ),
        "keywords": [
            "siddha", "bsms", "varmam", "thokkanam", "maruthuvam", "kuzhanthai",
            "south indian", "nerve pain", "joint pain", "psoriasis", "respiratory",
        ],
        "display_order": 5,
        "roles": [
            ("siddha_maruthuvam", "Maruthuvam (General Medicine)", "Traditional herbo-mineral skin, joint & respiratory care", ["skin", "psoriasis", "joint", "respiratory", "sinus", "maruthuvam"]),
            ("siddha_varmam", "Varmam & Thokkanam (Physical Therapy)", "Vital-point Varmam pressure & nerve mobility therapy", ["varmam", "thokkanam", "neck pain", "nerve", "slip disc", "sciatica", "back pain"]),
            ("siddha_kuzhanthai", "Kuzhanthai Maruthuvam (Pediatric)", "Gentle traditional child immunity & digestive care", ["child", "kuzhanthai", "immunity", "digestion child", "cough child"]),
        ],
    },
    {
        "key": "naturopathy",
        "name": "Yoga & Naturopathy",
        "short_label": "Naturopathy",
        "degrees": "BNYS, MD (Naturopathy)",
        "council_name": "NCISM / State Boards",
        "best_suited_for": (
            "Stress/sleep disorders, metabolic reversal, posture/spine rehab, "
            "and non-pharmacological lifestyle medicine."
        ),
        "emergency_capable": False,
        "scope_disclaimer": (
            "Verified NCISM / State Board practitioner. For acute emergencies, always use "
            "Emergency SOS / 24x7 Allopathy ER."
        ),
        "keywords": [
            "naturopathy", "yoga", "bnys", "insomnia", "sleep", "stress", "hydrotherapy",
            "diet", "metabolic reversal", "weight", "spine posture", "lifestyle medicine",
        ],
        "display_order": 6,
        "roles": [
            ("naturopathy_physician", "Naturopathy Physician", "Drug-free chronic metabolic & fasting lifestyle programs", ["diabetes", "obesity", "metabolic", "bp", "detox", "lifestyle", "naturopathy"]),
            ("naturopathy_yoga", "Therapeutic Yoga Consultant", "Breathwork, stress, insomnia & spine alignment therapy", ["yoga", "insomnia", "sleep", "stress", "anxiety", "posture", "spine", "back pain"]),
            ("naturopathy_hydro_diet", "Hydrotherapy & Clinical Diet Specialist", "Water-based recovery & personalized whole-food diets", ["hydrotherapy", "diet", "nutrition", "gut health", "fatigue", "sleep"]),
        ],
    },
    {
        "key": "dental",
        "name": "Dental Medicine",
        "short_label": "Dental",
        "degrees": "BDS, MDS",
        "council_name": "DCI — Dental Council of India",
        "best_suited_for": (
            "Tooth pain, root canals, braces/aligners, gum care, "
            "dental implants, and oral surgery."
        ),
        "emergency_capable": False,
        "scope_disclaimer": (
            "Verified DCI practitioner. For acute emergencies (jaw trauma, severe swelling "
            "with breathing difficulty), use Emergency SOS / 24x7 Allopathy ER."
        ),
        "keywords": [
            "dental", "dentist", "bds", "mds", "tooth", "toothache", "root canal",
            "rct", "braces", "aligners", "implant", "gum", "wisdom tooth", "cavity",
            "orthodontist", "endodontist", "periodontist", "oral surgeon",
        ],
        "display_order": 7,
        "roles": [
            ("dental_general", "General Dentist", "Checkups, scaling, fillings & preventive oral care", ["toothache", "cavity", "cleaning", "scaling", "filling", "dental"]),
            ("dental_orthodontist", "Orthodontist", "Braces, clear aligners & bite alignment", ["braces", "aligners", "invisalign", "crooked teeth", "bite", "orthodontist"]),
            ("dental_endodontist", "Endodontist", "Root canal therapy (RCT) & cracked tooth rescue", ["root canal", "rct", "severe tooth pain", "sensitivity", "endodontist"]),
            ("dental_oral_surgeon", "Oral & Maxillofacial Surgeon", "Wisdom tooth removal, jaw care & dental implants", ["wisdom tooth", "extraction", "implant", "jaw pain", "oral surgery"]),
            ("dental_periodontist", "Periodontist", "Bleeding gums, pyorrhea & gum grafting", ["bleeding gums", "gum disease", "swollen gums", "bad breath", "periodontist"]),
        ],
    },
    {
        "key": "physiotherapy",
        "name": "Physiotherapy & Rehab",
        "short_label": "Physio",
        "degrees": "BPT, MPT",
        "council_name": "NCAHP / IAP",
        "best_suited_for": (
            "Post-surgery mobility, stroke/neuro recovery, slip disc, "
            "sports injuries, and elderly fall prevention."
        ),
        "emergency_capable": False,
        "scope_disclaimer": (
            "Verified NCAHP / IAP practitioner. For acute emergencies, always use "
            "Emergency SOS / 24x7 Allopathy ER."
        ),
        "keywords": [
            "physiotherapy", "physio", "bpt", "mpt", "rehab", "slip disc", "sciatica",
            "knee rehab", "post-surgery", "stroke rehab", "sports injury", "back pain",
            "frozen shoulder", "mobility", "fall prevention",
        ],
        "display_order": 8,
        "roles": [
            ("physio_ortho", "Ortho Physiotherapist", "Slip disc, back/neck pain & post-knee replacement rehab", ["slip disc", "sciatica", "back pain", "neck pain", "knee", "frozen shoulder", "ortho"]),
            ("physio_neuro", "Neuro Rehab Specialist", "Stroke gait training, Parkinson's & spinal cord recovery", ["stroke", "gait", "paralysis rehab", "parkinson", "balance", "neuro rehab"]),
            ("physio_sports", "Sports Physio", "ACL/ligament tears, sprains & athletic return-to-play", ["sports injury", "acl", "sprain", "tendon", "muscle tear", "runner"]),
            ("physio_cardiopulm", "Cardiopulmonary Rehab", "Post-cardiac surgery breathing & stamina recovery", ["breathing", "post cardiac", "chest physio", "stamina", "copd rehab"]),
        ],
    },
]

SPECIALIZED_HOSPITALS_SEED: list[dict[str, Any]] = [
    {
        "id": "hosp_apollo_jubilee_integrated",
        "name": "Apollo Multi-Specialty, Dental & Rehab Wing — Jubilee Hills",
        "address": "Film Nagar Main Road, Jubilee Hills",
        "city": "Hyderabad",
        "area": "Jubilee Hills",
        "pin_code": "500033",
        "latitude": 17.4156,
        "longitude": 78.4090,
        "phone": "+91 40 2360 7777",
        "email": "care@apollointegrated.demo",
        "description": (
            "24x7 Allopathy ER, Cardiology & Trauma Wing integrated with Dental Medicine "
            "and Orthopedic/Neuro Physiotherapy Rehabilitation."
        ),
        "operating_hours": "Open 24 Hours",
        "is_open": True,
        "emergency_available": True,
        "facility_type": "Integrated Multi-Specialty Hospital",
        "supported_systems": ["allopathy", "dental", "physiotherapy"],
        "facilities": [
            ("emergency", "Emergency Department", True),
            ("icu", "ICU", True),
            ("dental_wing", "Dental & Oral Surgery", True),
            ("rehab_wing", "Physiotherapy & Rehab", True),
            ("pharmacy", "Pharmacy", True),
            ("lab", "Laboratory", True),
            ("radiology", "Radiology", True),
        ],
        "beds": [("ICU", 28, 16), ("General", 140, 88), ("Emergency", 22, 10)],
    },
    {
        "id": "hosp_ayurveda_siddha_banjara",
        "name": "AyuVeda & Siddha Integrated Hospital — Banjara Hills",
        "address": "Road No. 12, Banjara Hills",
        "city": "Hyderabad",
        "area": "Banjara Hills",
        "pin_code": "500034",
        "latitude": 17.4123,
        "longitude": 78.4384,
        "phone": "+91 40 2339 4410",
        "email": "desk@ayuvedasiddha.demo",
        "description": (
            "Dedicated AYUSH inpatient & outpatient hospital offering Panchakarma, "
            "Kayachikitsa, Siddha Varmam therapy, and Therapeutic Yoga & Naturopathy."
        ),
        "operating_hours": "07:30 AM - 08:30 PM",
        "is_open": True,
        "emergency_available": False,
        "facility_type": "Integrated AYUSH Hospital",
        "supported_systems": ["ayurveda", "siddha", "naturopathy"],
        "facilities": [
            ("panchakarma", "Panchakarma Suites", True),
            ("varmam", "Varmam & Thokkanam Unit", True),
            ("yoga_hall", "Therapeutic Yoga & Naturopathy", True),
            ("ayush_pharmacy", "AYUSH Dispensary", True),
        ],
        "beds": [("ICU", 0, 0), ("General", 36, 18), ("Emergency", 0, 0)],
    },
    {
        "id": "hosp_prana_homeopathy_jubilee",
        "name": "Prana Classical Homeopathy & Allergy Centre — Jubilee Hills",
        "address": "Road No. 36, Jubilee Hills",
        "city": "Hyderabad",
        "area": "Jubilee Hills",
        "pin_code": "500033",
        "latitude": 17.4310,
        "longitude": 78.4071,
        "phone": "+91 40 2355 2901",
        "email": "clinic@pranahomeo.demo",
        "description": (
            "NCH-verified specialty clinic for classical constitutional homeopathy, "
            "skin & allergy consultations, and pediatric respiratory support."
        ),
        "operating_hours": "09:00 AM - 07:30 PM",
        "is_open": True,
        "emergency_available": False,
        "facility_type": "Homeopathy Specialty Centre",
        "supported_systems": ["homeopathy"],
        "facilities": [
            ("allergy_unit", "Skin & Allergy Clinic", True),
            ("hom_pharmacy", "Homeopathy Dispensary", True),
            ("telehealth", "Video Consultation Suite", True),
        ],
        "beds": [("ICU", 0, 0), ("General", 4, 1), ("Emergency", 0, 0)],
    },
    {
        "id": "hosp_nizam_unani_abids",
        "name": "Nizam Unani & Regimenal Medicine Hospital — Abids",
        "address": "Tilak Road, Abids",
        "city": "Hyderabad",
        "area": "Abids",
        "pin_code": "500001",
        "latitude": 17.3895,
        "longitude": 78.4776,
        "phone": "+91 40 2475 8820",
        "email": "info@nizamunani.demo",
        "description": (
            "Traditional Unani & Ayurveda integrated hospital offering Moalajat, "
            "Ilaj-bit-Tadbeer (Hijama/cupping), and women's regimenal wellness."
        ),
        "operating_hours": "08:00 AM - 08:00 PM",
        "is_open": True,
        "emergency_available": False,
        "facility_type": "Integrated Unani & AYUSH Hospital",
        "supported_systems": ["unani", "ayurveda"],
        "facilities": [
            ("hijama", "Ilaj-bit-Tadbeer / Hijama Wing", True),
            ("unani_pharmacy", "Unani Dispensary", True),
            ("dietetics", "Regimenal Dietetics Desk", True),
        ],
        "beds": [("ICU", 0, 0), ("General", 28, 12), ("Emergency", 0, 0)],
    },
]

# 16 verified Hyderabad practitioners covering ALL 8 systems (2+ distinct roles for
# Ayurveda, Homeopathy, Dental, Physiotherapy + Allopathy, Unani, Siddha, Naturopathy).
MULTI_SYSTEM_DOCTORS_SEED: list[dict[str, Any]] = [
    # Allopathy (Hyderabad ER + Cardiology + OB-GYN)
    {
        "id": "doc_hyd_vikram_er",
        "email": "vikram.menon@healthmate.demo",
        "full_name": "Dr. Vikram Menon",
        "medical_system_key": "allopathy",
        "role_key": "allopathy_er_specialist",
        "specialization": "ER Specialist",
        "degree_qualification": "MBBS, MD (Emergency Medicine)",
        "registration_council": "NMC — National Medical Commission",
        "registration_number": "TSMC-48219",
        "experience_years": 12,
        "rating": 4.9,
        "review_count": 214,
        "in_person_fee": 900,
        "video_fee": 650,
        "currency": "INR",
        "phone": "+91 98480 31001",
        "languages": ["English", "Telugu", "Hindi"],
        "hospital_id": "hosp_apollo_jubilee_integrated",
        "emergency_available": True,
        "timings": "Open 24 Hours (ER Rotation)",
        "role_summary": "Acute trauma stabilization, chest pain triage, cardiac & respiratory emergency medicine.",
        "treats_keywords": ["chest pain", "heart attack", "stroke", "trauma", "accident", "severe bleeding", "shortness of breath", "emergency", "seizure", "unconscious"],
    },
    {
        "id": "doc_hyd_ananya_cardio",
        "email": "ananya.rao@healthmate.demo",
        "full_name": "Dr. Ananya Rao",
        "medical_system_key": "allopathy",
        "role_key": "allopathy_cardiologist",
        "specialization": "Cardiologist",
        "degree_qualification": "MBBS, MD, DM (Cardiology)",
        "registration_council": "NMC — National Medical Commission",
        "registration_number": "TSMC-41008",
        "experience_years": 14,
        "rating": 4.9,
        "review_count": 318,
        "in_person_fee": 1200,
        "video_fee": 900,
        "currency": "INR",
        "phone": "+91 98480 31002",
        "languages": ["English", "Telugu", "Hindi"],
        "hospital_id": "hosp_apollo_jubilee_integrated",
        "emergency_available": True,
        "timings": "09:30 AM - 05:30 PM",
        "role_summary": "Preventive cardiology, hypertension, cholesterol management & echo diagnostics.",
        "treats_keywords": ["heart", "cardiology", "blood pressure", "hypertension", "chest pain", "palpitations", "cholesterol", "ecg"],
    },
    {
        "id": "doc_hyd_sneha_obgyn",
        "email": "sneha.deshmukh@healthmate.demo",
        "full_name": "Dr. Sneha Deshmukh",
        "medical_system_key": "allopathy",
        "role_key": "allopathy_obgyn",
        "specialization": "OB-GYN",
        "degree_qualification": "MBBS, MS (Obstetrics & Gynaecology)",
        "registration_council": "NMC — National Medical Commission",
        "registration_number": "TSMC-50922",
        "experience_years": 11,
        "rating": 4.8,
        "review_count": 276,
        "in_person_fee": 950,
        "video_fee": 700,
        "currency": "INR",
        "phone": "+91 98480 31003",
        "languages": ["English", "Hindi", "Telugu"],
        "hospital_id": "hosp_apollo_jubilee_integrated",
        "emergency_available": False,
        "timings": "10:00 AM - 06:00 PM",
        "role_summary": "High-risk pregnancy, maternity care, PCOS & preventive women's health.",
        "treats_keywords": ["pregnancy", "maternity", "pcos", "periods", "obgyn", "women", "fertility"],
    },
    # Ayurveda (2 distinct roles: Kayachikitsa + Panchakarma)
    {
        "id": "doc_ayu_raghavendra",
        "email": "raghavendra.ayurveda@healthmate.demo",
        "full_name": "Vd. Raghavendra Shastri",
        "medical_system_key": "ayurveda",
        "role_key": "ayurveda_kayachikitsa",
        "specialization": "Kayachikitsa (Internal Medicine)",
        "degree_qualification": "BAMS, MD (Ayurveda — Kayachikitsa)",
        "registration_council": "NCISM",
        "registration_number": "TSAY-11204",
        "experience_years": 16,
        "rating": 4.9,
        "review_count": 192,
        "in_person_fee": 600,
        "video_fee": 450,
        "currency": "INR",
        "phone": "+91 98480 32001",
        "languages": ["Telugu", "Hindi", "English"],
        "hospital_id": "hosp_ayurveda_siddha_banjara",
        "emergency_available": False,
        "timings": "09:00 AM - 06:00 PM",
        "role_summary": "Classical Ayurvedic internal medicine for digestion, metabolic health & chronic joint wellness.",
        "treats_keywords": ["ayurveda", "kayachikitsa", "acidity", "digestion", "joint pain", "arthritis", "diabetes", "lifestyle", "immunity"],
    },
    {
        "id": "doc_ayu_padmavathi",
        "email": "padmavathi.panchakarma@healthmate.demo",
        "full_name": "Dr. Padmavathi Reddy",
        "medical_system_key": "ayurveda",
        "role_key": "ayurveda_panchakarma",
        "specialization": "Panchakarma Specialist",
        "degree_qualification": "BAMS, MD (Panchakarma)",
        "registration_council": "NCISM",
        "registration_number": "TSAY-14891",
        "experience_years": 11,
        "rating": 4.8,
        "review_count": 154,
        "in_person_fee": 750,
        "video_fee": 500,
        "currency": "INR",
        "phone": "+91 98480 32002",
        "languages": ["Telugu", "English", "Hindi"],
        "hospital_id": "hosp_ayurveda_siddha_banjara",
        "emergency_available": False,
        "timings": "08:00 AM - 04:30 PM",
        "role_summary": "Physician-supervised Panchakarma detox, Shirodhara stress therapy & spinal Abhyanga.",
        "treats_keywords": ["panchakarma", "detox", "ayurveda", "stress", "insomnia", "shirodhara", "joint stiffness", "back pain"],
    },
    {
        "id": "doc_ayu_madhavi",
        "email": "madhavi.prasuti@healthmate.demo",
        "full_name": "Dr. Madhavi Kulkarni",
        "medical_system_key": "ayurveda",
        "role_key": "ayurveda_prasuti",
        "specialization": "Prasuti Tantra (Women's Health)",
        "degree_qualification": "BAMS, MS (Prasuti & Stri Roga)",
        "registration_council": "NCISM",
        "registration_number": "TSAY-16302",
        "experience_years": 9,
        "rating": 4.8,
        "review_count": 128,
        "in_person_fee": 650,
        "video_fee": 450,
        "currency": "INR",
        "phone": "+91 98480 32003",
        "languages": ["Hindi", "Telugu", "English"],
        "hospital_id": "hosp_nizam_unani_abids",
        "emergency_available": False,
        "timings": "10:00 AM - 05:30 PM",
        "role_summary": "Ayurvedic PCOS management, menstrual balance & traditional postnatal care.",
        "treats_keywords": ["prasuti", "pcos", "women", "postnatal", "ayurveda", "hormonal"],
    },
    # Homeopathy (2 distinct roles: Classical + Skin & Allergy)
    {
        "id": "doc_hom_kavya",
        "email": "kavya.homeopathy@healthmate.demo",
        "full_name": "Dr. Kavya Iyer",
        "medical_system_key": "homeopathy",
        "role_key": "homeopathy_classical",
        "specialization": "Classical Homeopath",
        "degree_qualification": "BHMS, MD (Hom — Repertory)",
        "registration_council": "NCH — National Commission for Homoeopathy",
        "registration_number": "NCH-TS-22410",
        "experience_years": 13,
        "rating": 4.9,
        "review_count": 203,
        "in_person_fee": 550,
        "video_fee": 400,
        "currency": "INR",
        "phone": "+91 98480 33001",
        "languages": ["English", "Telugu", "Tamil", "Hindi"],
        "hospital_id": "hosp_prana_homeopathy_jubilee",
        "emergency_available": False,
        "timings": "09:30 AM - 06:30 PM",
        "role_summary": "Individualized constitutional care for migraine, chronic fatigue & respiratory sensitivities.",
        "treats_keywords": ["homeopathy", "homoeopathy", "classical", "migraine", "headache", "chronic", "constitutional", "immunity"],
    },
    {
        "id": "doc_hom_siddharth",
        "email": "siddharth.skin@healthmate.demo",
        "full_name": "Dr. Siddharth Verma",
        "medical_system_key": "homeopathy",
        "role_key": "homeopathy_skin_allergy",
        "specialization": "Skin & Allergy Homeopathy Consultant",
        "degree_qualification": "BHMS, MD (Hom — Dermatology & Allergy)",
        "registration_council": "NCH — National Commission for Homoeopathy",
        "registration_number": "NCH-TS-24915",
        "experience_years": 8,
        "rating": 4.7,
        "review_count": 141,
        "in_person_fee": 500,
        "video_fee": 350,
        "currency": "INR",
        "phone": "+91 98480 33002",
        "languages": ["Hindi", "English", "Telugu"],
        "hospital_id": "hosp_prana_homeopathy_jubilee",
        "emergency_available": False,
        "timings": "11:00 AM - 07:30 PM",
        "role_summary": "Gentle homeopathic management for eczema, psoriasis, hives, acne & allergic rhinitis.",
        "treats_keywords": ["eczema", "psoriasis", "allergy", "skin", "hives", "homeopathy", "acne", "rhinitis", "hair fall"],
    },
    # Unani
    {
        "id": "doc_una_farhan",
        "email": "farhan.unani@healthmate.demo",
        "full_name": "Hakim Dr. Farhan Siddiqui",
        "medical_system_key": "unani",
        "role_key": "unani_tadbeer",
        "specialization": "Ilaj-bit-Tadbeer (Regimenal Therapy)",
        "degree_qualification": "BUMS, MD (Unani — Ilaj-bit-Tadbeer)",
        "registration_council": "NCISM",
        "registration_number": "TSUN-08421",
        "experience_years": 15,
        "rating": 4.8,
        "review_count": 167,
        "in_person_fee": 550,
        "video_fee": 400,
        "currency": "INR",
        "phone": "+91 98480 34001",
        "languages": ["Urdu", "Hindi", "English", "Telugu"],
        "hospital_id": "hosp_nizam_unani_abids",
        "emergency_available": False,
        "timings": "09:00 AM - 06:00 PM",
        "role_summary": "Clinical cupping (Hijama), musculoskeletal stiffness relief & metabolic regimenal dietetics.",
        "treats_keywords": ["unani", "cupping", "hijama", "tadbeer", "regimenal", "back pain", "stiffness", "metabolic", "migraine"],
    },
    {
        "id": "doc_una_zainab",
        "email": "zainab.moalajat@healthmate.demo",
        "full_name": "Dr. Zainab Fatima",
        "medical_system_key": "unani",
        "role_key": "unani_moalajat",
        "specialization": "Moalajat (Internal Medicine)",
        "degree_qualification": "BUMS, MD (Unani — Moalajat)",
        "registration_council": "NCISM",
        "registration_number": "TSUN-09114",
        "experience_years": 10,
        "rating": 4.8,
        "review_count": 112,
        "in_person_fee": 500,
        "video_fee": 350,
        "currency": "INR",
        "phone": "+91 98480 34002",
        "languages": ["Urdu", "Hindi", "English"],
        "hospital_id": "hosp_nizam_unani_abids",
        "emergency_available": False,
        "timings": "10:00 AM - 05:00 PM",
        "role_summary": "Unani internal medicine for liver, digestive balance & women's hormonal wellness.",
        "treats_keywords": ["unani", "moalajat", "digestion", "liver", "pcos", "metabolic", "women"],
    },
    # Siddha
    {
        "id": "doc_sid_karthikeyan",
        "email": "karthikeyan.siddha@healthmate.demo",
        "full_name": "Dr. Karthikeyan Murugan",
        "medical_system_key": "siddha",
        "role_key": "siddha_varmam",
        "specialization": "Varmam & Thokkanam (Physical Therapy)",
        "degree_qualification": "BSMS, MD (Siddha — Varmam)",
        "registration_council": "NCISM",
        "registration_number": "TNSID-06319",
        "experience_years": 14,
        "rating": 4.9,
        "review_count": 148,
        "in_person_fee": 650,
        "video_fee": 450,
        "currency": "INR",
        "phone": "+91 98480 35001",
        "languages": ["Tamil", "Telugu", "English"],
        "hospital_id": "hosp_ayurveda_siddha_banjara",
        "emergency_available": False,
        "timings": "08:30 AM - 05:00 PM",
        "role_summary": "Traditional South Indian Varmam pressure therapy for nerve pain, cervical stiffness & joint care.",
        "treats_keywords": ["siddha", "varmam", "thokkanam", "nerve pain", "neck pain", "slip disc", "sciatica", "joint pain"],
    },
    # Yoga & Naturopathy
    {
        "id": "doc_nat_divya",
        "email": "divya.naturopathy@healthmate.demo",
        "full_name": "Dr. Divya Nandakumar",
        "medical_system_key": "naturopathy",
        "role_key": "naturopathy_yoga",
        "specialization": "Therapeutic Yoga Consultant",
        "degree_qualification": "BNYS, MD (Yoga & Naturopathy)",
        "registration_council": "NCISM / State Boards",
        "registration_number": "BNYS-TS-10288",
        "experience_years": 9,
        "rating": 4.8,
        "review_count": 136,
        "in_person_fee": 600,
        "video_fee": 450,
        "currency": "INR",
        "phone": "+91 98480 36001",
        "languages": ["English", "Telugu", "Hindi"],
        "hospital_id": "hosp_ayurveda_siddha_banjara",
        "emergency_available": False,
        "timings": "07:30 AM - 03:30 PM",
        "role_summary": "Drug-free insomnia, stress/sleep recovery, metabolic reversal & posture/spine yoga rehab.",
        "treats_keywords": ["naturopathy", "yoga", "insomnia", "sleep", "stress", "anxiety", "spine", "posture", "metabolic", "diet"],
    },
    # Dental (2 distinct roles: Endodontist + Orthodontist)
    {
        "id": "doc_den_arjun",
        "email": "arjun.dental@healthmate.demo",
        "full_name": "Dr. Arjun Krishnan",
        "medical_system_key": "dental",
        "role_key": "dental_endodontist",
        "specialization": "Endodontist",
        "degree_qualification": "BDS, MDS (Endodontics & Conservative Dentistry)",
        "registration_council": "DCI — Dental Council of India",
        "registration_number": "TSDC-19402",
        "experience_years": 11,
        "rating": 4.9,
        "review_count": 265,
        "in_person_fee": 700,
        "video_fee": 450,
        "currency": "INR",
        "phone": "+91 98480 37001",
        "languages": ["English", "Telugu", "Hindi"],
        "hospital_id": "hosp_apollo_jubilee_integrated",
        "emergency_available": False,
        "timings": "09:30 AM - 06:30 PM",
        "role_summary": "Microscopic painless root canal therapy (RCT), severe toothache relief & tooth rescue.",
        "treats_keywords": ["dental", "dentist", "root canal", "rct", "toothache", "tooth pain", "cavity", "sensitivity", "endodontist"],
    },
    {
        "id": "doc_den_meera",
        "email": "meera.ortho@healthmate.demo",
        "full_name": "Dr. Meera Subramanian",
        "medical_system_key": "dental",
        "role_key": "dental_orthodontist",
        "specialization": "Orthodontist",
        "degree_qualification": "BDS, MDS (Orthodontics)",
        "registration_council": "DCI — Dental Council of India",
        "registration_number": "TSDC-22119",
        "experience_years": 8,
        "rating": 4.8,
        "review_count": 179,
        "in_person_fee": 650,
        "video_fee": 400,
        "currency": "INR",
        "phone": "+91 98480 37002",
        "languages": ["English", "Tamil", "Hindi", "Telugu"],
        "hospital_id": "hosp_apollo_jubilee_integrated",
        "emergency_available": False,
        "timings": "10:30 AM - 07:00 PM",
        "role_summary": "Clear aligners, ceramic/metal braces & teen/adult bite alignment planning.",
        "treats_keywords": ["dental", "braces", "aligners", "invisalign", "orthodontist", "teeth", "smile"],
    },
    # Physiotherapy & Rehab (2 distinct roles: Ortho + Neuro Rehab)
    {
        "id": "doc_phy_deepak",
        "email": "deepak.physio@healthmate.demo",
        "full_name": "Dr. Deepak Reddy, MPT",
        "medical_system_key": "physiotherapy",
        "role_key": "physio_ortho",
        "specialization": "Ortho Physiotherapist",
        "degree_qualification": "BPT, MPT (Orthopaedics)",
        "registration_council": "NCAHP / IAP",
        "registration_number": "IAP-TS-58112",
        "experience_years": 10,
        "rating": 4.9,
        "review_count": 231,
        "in_person_fee": 750,
        "video_fee": 500,
        "currency": "INR",
        "phone": "+91 98480 38001",
        "languages": ["Telugu", "English", "Hindi"],
        "hospital_id": "hosp_apollo_jubilee_integrated",
        "emergency_available": False,
        "timings": "08:00 AM - 06:00 PM",
        "role_summary": "Slip disc decompression, knee replacement mobility rehab & frozen shoulder recovery.",
        "treats_keywords": ["physiotherapy", "physio", "slip disc", "sciatica", "back pain", "knee", "post-surgery", "frozen shoulder", "mobility"],
    },
    {
        "id": "doc_phy_nisha",
        "email": "nisha.neurorehab@healthmate.demo",
        "full_name": "Dr. Nisha George, MPT",
        "medical_system_key": "physiotherapy",
        "role_key": "physio_neuro",
        "specialization": "Neuro Rehab Specialist",
        "degree_qualification": "BPT, MPT (Neurology)",
        "registration_council": "NCAHP / IAP",
        "registration_number": "IAP-TS-60443",
        "experience_years": 8,
        "rating": 4.8,
        "review_count": 145,
        "in_person_fee": 800,
        "video_fee": 550,
        "currency": "INR",
        "phone": "+91 98480 38002",
        "languages": ["English", "Hindi", "Telugu"],
        "hospital_id": "hosp_apollo_jubilee_integrated",
        "emergency_available": False,
        "timings": "09:00 AM - 05:00 PM",
        "role_summary": "Stroke gait training, elderly fall prevention, balance & neuro-motor rehabilitation.",
        "treats_keywords": ["neuro rehab", "physiotherapy", "physio", "stroke", "balance", "fall prevention", "gait", "paralysis"],
    },
]


def seed_multi_system_ecosystem(db: Session) -> dict[str, int]:
    """Idempotently seed all 8 medical systems, 33 roles, 4 hospitals & 16 doctors."""
    settings = get_settings()
    counts = {"systems": 0, "roles": 0, "hospitals": 0, "doctors": 0, "users": 0}

    # 1. Seed medical_systems & medical_system_roles
    for sys_item in MEDICAL_SYSTEMS_SEED:
        existing_sys = db.get(MedicalSystem, sys_item["key"])
        if not existing_sys:
            db.add(
                MedicalSystem(
                    key=sys_item["key"],
                    name=sys_item["name"],
                    short_label=sys_item["short_label"],
                    degrees=sys_item["degrees"],
                    council_name=sys_item["council_name"],
                    best_suited_for=sys_item["best_suited_for"],
                    emergency_capable=sys_item["emergency_capable"],
                    scope_disclaimer=sys_item["scope_disclaimer"],
                    keywords_json=json.dumps(sys_item["keywords"]),
                    display_order=sys_item["display_order"],
                )
            )
            counts["systems"] += 1
        db.flush()

        for order_idx, (role_key, title, subtitle, kw) in enumerate(sys_item["roles"], start=1):
            role_id = f"msr_{role_key}"
            if not db.query(MedicalSystemRole).filter(MedicalSystemRole.role_key == role_key).first():
                db.add(
                    MedicalSystemRole(
                        id=role_id,
                        system_key=sys_item["key"],
                        role_key=role_key,
                        title=title,
                        subtitle=subtitle,
                        treats_keywords_json=json.dumps(kw),
                        display_order=order_idx,
                    )
                )
                counts["roles"] += 1

    # 2. Ensure existing Allopathy hospitals carry supported_systems_json
    for legacy_hosp_id in ("hosp_st_jude", "hosp_vitalis", "hosp_meadowbrook"):
        existing_h = db.get(Hospital, legacy_hosp_id)
        if existing_h and not existing_h.supported_systems_json:
            existing_h.supported_systems_json = json.dumps(["allopathy"])

    # 3. Seed 4 specialized / integrated Hyderabad hospitals
    for h in SPECIALIZED_HOSPITALS_SEED:
        if not db.get(Hospital, h["id"]):
            db.add(
                Hospital(
                    id=h["id"],
                    name=h["name"],
                    address=h["address"],
                    city=h["city"],
                    area=h["area"],
                    pin_code=h["pin_code"],
                    latitude=h["latitude"],
                    longitude=h["longitude"],
                    location=to_wkt_point(h["latitude"], h["longitude"]),
                    phone=h["phone"],
                    email=h["email"],
                    description=h["description"],
                    operating_hours=h["operating_hours"],
                    is_open=h["is_open"],
                    emergency_available=h["emergency_available"],
                    verified_badge=True,
                    facility_type=h["facility_type"],
                    supported_systems_json=json.dumps(h["supported_systems"]),
                )
            )
            for code, label, avail in h["facilities"]:
                db.add(
                    HospitalFacility(
                        id=f"fac_{h['id']}_{code}",
                        hospital_id=h["id"],
                        facility_code=code,
                        label=label,
                        available=avail,
                    )
                )
            for cat, total, occupied in h["beds"]:
                db.add(
                    HospitalBed(
                        id=f"bed_{h['id']}_{cat.lower()}",
                        hospital_id=h["id"],
                        category=cat,
                        total_beds=total,
                        occupied_beds=occupied,
                        available_beds=max(0, total - occupied),
                    )
                )
            counts["hospitals"] += 1

    db.flush()

    # 4. Backfill existing Allopathy doctors safely (without altering existing fields)
    existing_allopathy = (
        db.query(Doctor)
        .filter(~Doctor.id.in_([d["id"] for d in MULTI_SYSTEM_DOCTORS_SEED]))
        .all()
    )
    for doc in existing_allopathy:
        if not doc.medical_system_key:
            doc.medical_system_key = "allopathy"
        if not doc.degree_qualification and doc.qualifications:
            doc.degree_qualification = doc.qualifications
        if not doc.registration_council:
            doc.registration_council = "NMC — National Medical Commission"

    # 5. Seed 16 multi-system practitioners + real DOCTOR login accounts in non-prod
    pw_hash = hash_password(settings.dev_seed_password) if settings.environment not in {"production","staging"} else None
    for d in MULTI_SYSTEM_DOCTORS_SEED:
        doc_row = db.get(Doctor, d["id"])
        if not doc_row:
            doc_row = Doctor(
                id=d["id"],
                full_name=d["full_name"],
                specialization=d["specialization"],
                qualifications=d["degree_qualification"],
                experience_years=d["experience_years"],
                rating=d["rating"],
                review_count=d["review_count"],
                in_person_fee=d["in_person_fee"],
                video_fee=d["video_fee"],
                currency=d["currency"],
                phone=d["phone"],
                about=d["role_summary"],
                languages=d["languages"],
                emergency_available=d["emergency_available"],
                medical_system_key=d["medical_system_key"],
                role_key=d["role_key"],
                degree_qualification=d["degree_qualification"],
                registration_council=d["registration_council"],
                registration_number=d["registration_number"],
                languages_json=json.dumps(d["languages"]),
                role_summary=d["role_summary"],
                treats_keywords_json=json.dumps(d["treats_keywords"]),
            )
            db.add(doc_row)
            counts["doctors"] += 1
        db.flush()

        if not db.query(DoctorHospitalAssignment).filter_by(doctor_id=d["id"], hospital_id=d["hospital_id"]).first():
            db.add(
                DoctorHospitalAssignment(
                    id=f"dha_{d['id']}",
                    doctor_id=d["id"],
                    hospital_id=d["hospital_id"],
                    is_primary=True,
                    consultation_timings=d["timings"],
                    working_days=[0, 1, 2, 3, 4, 5, 6],
                    emergency_on_call=d["emergency_available"],
                    status="Active",
                )
            )

        if not db.query(DoctorAvailability).filter_by(doctor_id=d["id"]).first():
            db.add(
                DoctorAvailability(
                    id=f"dav_{d['id']}",
                    doctor_id=d["id"],
                    hospital_id=d["hospital_id"],
                    consultation_types=["In-Person", "Video"],
                    slot_template=["09:00", "10:30", "12:00", "15:00", "16:30"],
                    video_slot_template=["09:30", "11:30", "14:00", "17:00"],
                    unavailable_dates=[],
                    current_status="Available",
                )
            )

        if pw_hash:
            uid = f"usr_{d['id']}"
            existing_user = db.query(User).filter(
                (User.id == uid) | (User.email == d["email"])
            ).first()
            if not existing_user:
                db.add(
                    User(
                        id=uid,
                        email=d["email"],
                        password_hash=pw_hash,
                        role="DOCTOR",
                        full_name=d["full_name"],
                        phone=d["phone"],
                        linked_doctor_id=d["id"],
                        linked_hospital_id=d["hospital_id"],
                        active=True,
                    )
                )
                counts["users"] += 1
            db.flush()
            if not doc_row.user_id:
                linked = db.get(User, uid)
                if linked:
                    doc_row.user_id = linked.id

    db.flush()
    return counts
