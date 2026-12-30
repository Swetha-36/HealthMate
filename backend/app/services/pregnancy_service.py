"""Pregnancy care clinical calculation, 42-week guidance, and deterministic 3-tier triage engine.

Educational antenatal reference only — never diagnoses conditions or prescribes dosages.
"""
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

FEMALE_TOKENS = {"female", "woman", "f"}
FULL_TERM_DAYS = 280
MIN_WEEK = 1
MAX_WEEK = 42

CLINICAL_DISCLAIMER = (
    "Educational antenatal guidance only — not a medical diagnosis or prescription. "
    "Confirm all dosages, tests, vaccines, and symptoms with your OB-GYN."
)


def is_female_gender(gender: Optional[str]) -> bool:
    """Strict female eligibility gate: only 'female', 'woman', or 'f' pass."""
    if gender is None:
        return False
    return str(gender).strip().lower() in FEMALE_TOKENS


def clamp_week(week: Optional[int], fallback: int = 12) -> int:
    try:
        val = int(week) if week is not None else fallback
    except (TypeError, ValueError):
        val = fallback
    return max(MIN_WEEK, min(MAX_WEEK, val))


def parse_iso_date(raw: Optional[str]) -> Optional[date]:
    if not raw:
        return None
    text = str(raw).strip()[:10]
    try:
        return date.fromisoformat(text)
    except ValueError:
        return None


def get_trimester_info(week: int) -> Dict[str, Any]:
    w = clamp_week(week)
    if w <= 13:
        return {"number": 1, "label": "Trimester 1", "range": "Weeks 1–13"}
    if w <= 27:
        return {"number": 2, "label": "Trimester 2", "range": "Weeks 14–27"}
    if w <= 40:
        return {"number": 3, "label": "Trimester 3", "range": "Weeks 28–40"}
    return {"number": 3, "label": "Post-Term", "range": "Weeks 41–42"}


def sync_pregnancy_dates(
    current_week: Optional[int] = None,
    lmp_date: Optional[str] = None,
    edd_date: Optional[str] = None,
    today: Optional[date] = None,
) -> Dict[str, Any]:
    """Naegele's Rule bidirectional sync (EDD = LMP + 280 days)."""
    ref_today = today or datetime.now(timezone.utc).date()
    parsed_lmp = parse_iso_date(lmp_date)
    parsed_edd = parse_iso_date(edd_date)

    if current_week is not None:
        week = clamp_week(current_week)
        computed_lmp = ref_today - timedelta(days=(week - 1) * 7)
        computed_edd = computed_lmp + timedelta(days=FULL_TERM_DAYS)
    elif parsed_lmp is not None:
        days_elapsed = max(0, (ref_today - parsed_lmp).days)
        week = clamp_week((days_elapsed // 7) + 1)
        computed_lmp = parsed_lmp
        computed_edd = parsed_lmp + timedelta(days=FULL_TERM_DAYS)
    elif parsed_edd is not None:
        computed_lmp = parsed_edd - timedelta(days=FULL_TERM_DAYS)
        days_elapsed = max(0, (ref_today - computed_lmp).days)
        week = clamp_week((days_elapsed // 7) + 1)
        computed_edd = parsed_edd
    else:
        week = 12
        computed_lmp = ref_today - timedelta(days=(week - 1) * 7)
        computed_edd = computed_lmp + timedelta(days=FULL_TERM_DAYS)

    days_remaining = max(0, (computed_edd - ref_today).days)
    tri = get_trimester_info(week)
    return {
        "currentWeek": week,
        "lmpDate": computed_lmp.isoformat(),
        "eddDate": computed_edd.isoformat(),
        "daysRemaining": days_remaining,
        "trimester": tri["number"],
        "trimesterLabel": tri["label"],
        "trimesterRange": tri["range"],
    }


def compute_live_week(
    gestational_weeks_at_start: int,
    pregnancy_started_at: Optional[datetime],
    edd_date: Optional[str] = None,
    today: Optional[date] = None,
) -> Tuple[int, int]:
    """Auto-advance gestational week as calendar days pass from pregnancy_started_at."""
    ref_today = today or datetime.now(timezone.utc).date()
    base_week = clamp_week(gestational_weeks_at_start, 1)
    if pregnancy_started_at is not None:
        start_d = pregnancy_started_at.date() if isinstance(pregnancy_started_at, datetime) else pregnancy_started_at
        elapsed_days = max(0, (ref_today - start_d).days)
        live_week = clamp_week(base_week + (elapsed_days // 7))
    else:
        live_week = base_week

    parsed_edd = parse_iso_date(edd_date)
    if parsed_edd is None:
        parsed_edd = ref_today + timedelta(days=max(0, (40 - live_week) * 7))
    days_remaining = max(0, (parsed_edd - ref_today).days)
    return live_week, days_remaining


# Complete 42-week clinical milestones (size comparison, fetal milestone, maternal body note)
WEEKLY_MILESTONES_42: Dict[int, Dict[str, str]] = {
    1: {"size": "Microscopic", "milestone": "Cycle prepares the uterine lining for potential conception.", "maternal": "Begin 400 mcg folic acid if planning pregnancy."},
    2: {"size": "Microscopic", "milestone": "Ovulation and possible fertilization occur around day 14.", "maternal": "Maintain balanced nutrition, hydration, and prenatal folate."},
    3: {"size": "Pinhead", "milestone": "Fertilized egg divides and travels toward the uterus.", "maternal": "Most women feel normal; avoid alcohol, tobacco, and unapproved meds."},
    4: {"size": "Poppy seed", "milestone": "Blastocyst implants; early amniotic sac begins forming.", "maternal": "A home test may turn positive around missed period."},
    5: {"size": "Sesame seed", "milestone": "Neural tube (future brain and spine) starts closing.", "maternal": "Mild fatigue or breast tenderness may begin; keep taking folic acid."},
    6: {"size": "Lentil", "milestone": "Primitive heart tube begins rhythmic pulsing.", "maternal": "Book your first OB-GYN visit; eat small snacks if nauseated."},
    7: {"size": "Blueberry", "milestone": "Arm and leg buds lengthen; brain hemispheres grow quickly.", "maternal": "Frequent urination and morning nausea are common."},
    8: {"size": "Raspberry", "milestone": "Major organs begin forming; webbed fingers and toes appear.", "maternal": "Ideal window for booking visit & early dating scan."},
    9: {"size": "Cherry", "milestone": "Embryonic tail disappears; heart valves begin developing.", "maternal": "Rest as needed and sip water or ginger water for nausea."},
    10: {"size": "Strawberry", "milestone": "Fetal stage begins; vital organs continue maturing.", "maternal": "Waistline may feel snug; wear comfortable breathable clothing."},
    11: {"size": "Lime", "milestone": "Tooth buds form; tiny fingers open and curl.", "maternal": "Plan your NT scan & first-trimester screening (Weeks 11–14)."},
    12: {"size": "Plum", "milestone": "Reflexes develop; kidneys begin producing tiny urine amounts.", "maternal": "First-trimester nausea often begins easing soon."},
    13: {"size": "Peach", "milestone": "Vocal cords start forming; placenta fully supports nutrition.", "maternal": "End of Trimester 1 — energy typically improves."},
    14: {"size": "Lemon", "milestone": "Baby practices facial expressions and subtle sucking motions.", "maternal": "Start Trimester 2 Iron + Calcium review with your OB-GYN."},
    15: {"size": "Apple", "milestone": "Fine hair (lanugo) grows; skeleton continues hardening.", "maternal": "Mild nasal congestion or gum sensitivity may appear."},
    16: {"size": "Avocado", "milestone": "Eyes shift toward center; hearing bones begin forming.", "maternal": "Mid-trimester checkup window (Weeks 16–18)."},
    17: {"size": "Pear", "milestone": "Fat stores begin forming beneath delicate skin.", "maternal": "Gentle walking or prenatal yoga supports circulation."},
    18: {"size": "Bell pepper", "milestone": "Ears move into final position; baby may yawn or hiccup.", "maternal": "Level II / Anomaly scan window opens (Weeks 18–22)."},
    19: {"size": "Mango", "milestone": "Protective vernix coating covers skin; sensory pathways build.", "maternal": "First light flutters (quickening) may start soon."},
    20: {"size": "Banana", "milestone": "Halfway milestone! Detailed anatomy & heart chambers visible on scan.", "maternal": "Switch to left-lateral side sleeping for optimal uterine blood flow."},
    21: {"size": "Carrot", "milestone": "Swallowing practice matures; coordinated limb kicks strengthen.", "maternal": "Keep Iron & Calcium separated by at least 2 hours."},
    22: {"size": "Papaya", "milestone": "Eyebrows and eyelids are well-defined; grip strengthens.", "maternal": "Mild end-of-day ankle swelling is common; elevate legs when resting."},
    23: {"size": "Grapefruit", "milestone": "Inner ear balance develops; baby recognizes familiar voices.", "maternal": "Stay hydrated and monitor for any sudden swelling or headaches."},
    24: {"size": "Corn cob", "milestone": "Viability milestone; lung air sacs begin forming surfactant.", "maternal": "Prepare for OGTT glucose screening (Weeks 24–28)."},
    25: {"size": "Cauliflower", "milestone": "Hands gain dexterity; hair texture and color begin forming.", "maternal": "Stretch gently and maintain pelvic floor/Kegel exercises."},
    26: {"size": "Lettuce head", "milestone": "Eyes begin opening slightly; sleep-wake cycles emerge.", "maternal": "Check CBC/hemoglobin and discuss Tdap vaccination timing."},
    27: {"size": "Cabbage", "milestone": "Brain tissue grooves deepen; regular breathing practice continues.", "maternal": "Wrap up Trimester 2; plan Rh Anti-D if Rh-negative."},
    28: {"size": "Eggplant", "milestone": "Trimester 3 begins! Rapid brain growth and eye blinking.", "maternal": "Tdap window & Week 28 Anti-D (if Rh-negative); start kick tracking."},
    29: {"size": "Acorn squash", "milestone": "Muscles and lungs mature further; bones absorb extra calcium.", "maternal": "Eat fiber-rich foods & stay hydrated to ease constipation."},
    30: {"size": "Cucumber", "milestone": "About 1.3 kg average weight; brain controls body temperature better.", "maternal": "Attend Week 30–32 checkup for BP, urine, and movement review."},
    31: {"size": "Coconut", "milestone": "All five senses actively process light, sound, and touch.", "maternal": "Small frequent meals reduce late-pregnancy heartburn."},
    32: {"size": "Squash", "milestone": "Toenails complete; baby practices rhythmic breathing movements.", "maternal": "Childbirth Readiness Checklist & hospital bag planning unlocked."},
    33: {"size": "Pineapple", "milestone": "Skull bones remain soft and flexible for delivery passage.", "maternal": "Review True vs False Labor signs with your OB-GYN."},
    34: {"size": "Cantaloupe", "milestone": "Central nervous system and lungs grow steadily stronger.", "maternal": "Growth & Doppler scan check window (Weeks 32–36)."},
    35: {"size": "Honeydew", "milestone": "Kidneys are fully developed; liver processes some waste.", "maternal": "Most babies begin settling head-down in the pelvis."},
    36: {"size": "Romaine lettuce", "milestone": "Gains steady weight each week; shedding fine body hair.", "maternal": "Finalize birth plan, hospital route, and emergency contact."},
    37: {"size": "Swiss chard", "milestone": "Early term! Organs prepare for smooth transition outside womb.", "maternal": "Weekly OB-GYN visits begin; note regular painful contractions."},
    38: {"size": "Leek", "milestone": "Vocal cords, lungs, and brain reflexes are well coordinated.", "maternal": "Keep MCP/antenatal documents and hospital bag by the door."},
    39: {"size": "Watermelon", "milestone": "Full term! Baby has steady fat layers and strong sucking reflex.", "maternal": "Watch for water breaking, bloody show, or timed contractions."},
    40: {"size": "Pumpkin", "milestone": "Expected due date milestone! Baby is ready to meet you.", "maternal": "Attend scheduled monitoring; report reduced movements immediately."},
    41: {"size": "Large pumpkin", "milestone": "Late term: placenta and fluid checks ensure baby stays well.", "maternal": "Follow OB-GYN NST/biophysical monitoring and induction plan."},
    42: {"size": "Post-term melon", "milestone": "Post-term monitoring closely tracks baby heart rate & fluid.", "maternal": "Stay in direct daily contact with your OB-GYN delivery team."},
}

ANTENATAL_VISITS: list[dict[str, Any]] = [
    {"code": "visit_booking", "part": "Part 1 — Trimester 1", "title": "Booking Visit & Dating Scan", "startWeek": 6, "endWeek": 10, "description": "Confirm pregnancy, baseline blood panel, urine test, BP, and early viability/dating ultrasound."},
    {"code": "visit_nt_scan", "part": "Part 1 — Trimester 1", "title": "NT Scan & First-Trimester Screen", "startWeek": 11, "endWeek": 14, "description": "Nuchal translucency ultrasound and Dual Marker screening with OB-GYN review."},
    {"code": "visit_mid_tri2", "part": "Part 2 — Trimester 2", "title": "Mid-Trimester Antenatal Check", "startWeek": 16, "endWeek": 18, "description": "BP, weight, urine protein/glucose, and Iron + Calcium tolerance review."},
    {"code": "visit_anomaly", "part": "Part 2 — Trimester 2", "title": "Anomaly Scan (Level II / TIFFA)", "startWeek": 18, "endWeek": 22, "description": "Detailed ultrasound checking fetal anatomy, heart chambers, placenta position, and fluid."},
    {"code": "visit_ogtt_tdap", "part": "Part 2 — Trimester 2", "title": "OGTT Glucose, CBC & Tdap / Anti-D", "startWeek": 24, "endWeek": 28, "description": "Gestational diabetes screen, repeat hemoglobin, Tdap vaccine planning, and Anti-D if Rh-negative."},
    {"code": "visit_tri3_check", "part": "Part 3A — Early Trimester 3", "title": "Third-Trimester BP & Movement Review", "startWeek": 30, "endWeek": 32, "description": "Check BP, urine protein, fundal height, and fetal movement counting routine."},
    {"code": "visit_growth_scan", "part": "Part 3A — Early Trimester 3", "title": "Growth & Doppler Scan + Birth Plan", "startWeek": 32, "endWeek": 36, "description": "Assess baby growth, amniotic fluid, fetal presentation, and hospital birth preferences."},
    {"code": "visit_term_weekly", "part": "Part 3B — Late Trimester 3", "title": "Weekly Term Checks & Labor Readiness", "startWeek": 37, "endWeek": 42, "description": "Weekly BP, heart rate, fetal position, membrane/labor signs, and delivery planning."},
]

SUPPLEMENTS_CATALOG = [
    {"code": "folic_acid", "name": "Folic Acid", "referenceDose": "400 mcg once daily (Trimester 1 reference)", "timingHint": "Morning with water; continue as directed by OB-GYN.", "trimesters": [1], "purpose": "Supports early neural tube (brain & spine) development."},
    {"code": "iron_folate", "name": "Iron + Folic Acid (IFA)", "referenceDose": "30–60 mg elemental iron + 400–500 mcg folic acid", "timingHint": "After lunch with Vitamin C/water. Keep 2+ hours away from Calcium, tea, or coffee.", "trimesters": [2, 3], "purpose": "Prevents maternal anemia and supports expanding blood volume."},
    {"code": "calcium_vit_d", "name": "Calcium + Vitamin D3", "referenceDose": "500 mg elemental calcium + 250 IU Vitamin D3 twice daily", "timingHint": "After dinner or evening meal. Never take together with Iron tablet.", "trimesters": [2, 3], "purpose": "Builds baby’s bones/teeth and protects maternal bone density & BP."},
]

RED_FLAG_RULES: Dict[str, str] = {
    "vaginal_bleeding": "Vaginal bleeding (more than light spotting) requires immediate emergency evaluation to rule out placental or early-pregnancy complications.",
    "water_leaking": "Watery fluid leaking or a gush of fluid may indicate ruptured membranes (water breaking) and needs prompt hospital assessment.",
    "severe_headache": "A severe, persistent headache can be an urgent warning sign of high blood pressure or preeclampsia.",
    "vision_changes": "Blurred vision, flashing lights, dark spots, or double vision may signal preeclampsia and require emergency care.",
    "sudden_swelling": "Sudden or extreme swelling of the face, eyes, or hands can indicate preeclampsia.",
    "reduced_fetal_movement": "Noticeably slowed or stopped fetal movements require prompt fetal heart-rate evaluation at the hospital.",
    "severe_abdominal_pain": "Severe belly pain or regular painful contractions before Week 37 can signal preterm labor or placental concern.",
    "high_fever": "A fever of 100.4°F (38°C) or higher requires urgent medical evaluation to protect mother and baby.",
    "breathing_chest_pain": "Shortness of breath at rest, trouble breathing, chest pain, or racing heart are urgent emergency warning signs.",
    "severe_vomiting": "Inability to keep water or fluids down for more than 8 hours risks dehydration and needs urgent treatment.",
    "one_leg_swelling": "Pain, redness, warmth, or swelling in one leg or calf can be a sign of a blood clot (DVT).",
    "dizziness_fainting": "Dizziness, fainting, or seizures require immediate emergency care.",
    "self_harm_thoughts": "Overwhelming hopelessness or thoughts of harming yourself or your baby require immediate compassionate support — contact emergency care or a crisis helpline right away.",
}

AMBER_RULES: Dict[str, str] = {
    "persistent_nausea": "Persistent nausea/vomiting (even while sipping fluids) should be checked by your OB-GYN within 24 hours.",
    "painful_urination": "Burning or pain during urination can indicate a UTI, which should be treated promptly during pregnancy.",
    "abnormal_discharge": "Itching or foul-smelling vaginal discharge warrants a prompt clinic check to treat infection safely.",
    "pelvic_back_pressure": "Persistent pelvic or lower back pressure warrants same-day/24-hour OB-GYN guidance.",
    "mild_fever": "Mild fever (99.5°F–100.3°F) should be discussed with your OB-GYN within 24 hours.",
    "palms_soles_itching": "Persistent itching of palms or soles can signal pregnancy cholestasis and requires a liver-function check.",
    "unusual_swelling": "Unusual swelling beyond mild end-of-day ankles should be checked for blood pressure changes.",
}

GREEN_SYMPTOMS = {
    "mild_nausea": "Mild nausea/morning sickness",
    "mild_fatigue": "Mild fatigue",
    "mild_heartburn": "Mild heartburn/acidity",
    "mild_constipation": "Mild constipation",
    "round_ligament_ache": "Mild round ligament ache",
    "mild_ankle_swelling": "Mild end-of-day ankle swelling",
    "braxton_hicks": "Irregular painless tightening (Braxton Hicks)",
}

SYMPTOM_ALIAS_MAP = {
    "vaginal bleeding": "vaginal_bleeding",
    "bleeding": "vaginal_bleeding",
    "watery fluid leaking": "water_leaking",
    "gush of fluid": "water_leaking",
    "severe headache": "severe_headache",
    "vision changes": "vision_changes",
    "blurred vision": "vision_changes",
    "sudden swelling": "sudden_swelling",
    "reduced fetal movement": "reduced_fetal_movement",
    "reduced movement": "reduced_fetal_movement",
    "slowed movement": "reduced_fetal_movement",
    "severe abdominal pain": "severe_abdominal_pain",
    "preterm contractions": "severe_abdominal_pain",
    "high fever": "high_fever",
    "fever >= 100.4": "high_fever",
    "shortness of breath": "breathing_chest_pain",
    "chest pain": "breathing_chest_pain",
    "severe vomiting": "severe_vomiting",
    "one leg swelling": "one_leg_swelling",
    "calf pain": "one_leg_swelling",
    "dizziness": "dizziness_fainting",
    "fainting": "dizziness_fainting",
    "seizures": "dizziness_fainting",
    "self harm": "self_harm_thoughts",
    "hopelessness": "self_harm_thoughts",
}


def evaluate_symptoms(
    symptoms: List[str],
    severity: str = "Mild",
    gestational_week: int = 12,
) -> Dict[str, Any]:
    """Deterministic 3-tier clinical escalation engine (zero AI/LLM calls)."""
    matched_red: List[str] = []
    matched_amber: List[str] = []
    reasons: List[str] = []

    for raw in symptoms:
        key = str(raw).strip().lower()
        canonical = SYMPTOM_ALIAS_MAP.get(key, key)
        if canonical in RED_FLAG_RULES:
            if canonical not in matched_red:
                matched_red.append(canonical)
                reasons.append(RED_FLAG_RULES[canonical])
        elif canonical in AMBER_RULES:
            if canonical not in matched_amber:
                matched_amber.append(canonical)
                reasons.append(AMBER_RULES[canonical])

    if matched_red:
        return {
            "triageLevel": "RED",
            "title": "Urgent Warning Sign — Seek Emergency Care Immediately",
            "summary": " ".join(reasons),
            "actionLabel": "Go to Hospital / ER Now",
            "matchedFlags": matched_red,
            "disclaimer": CLINICAL_DISCLAIMER,
        }

    if matched_amber or severity == "Severe":
        if not reasons and severity == "Severe":
            reasons.append("You marked your symptom severity as Severe — contact your OB-GYN promptly within 24 hours.")
        return {
            "triageLevel": "AMBER",
            "title": "Contact Your OB-GYN Within 24 Hours",
            "summary": " ".join(reasons),
            "actionLabel": "Message or Call OB-GYN",
            "matchedFlags": matched_amber,
            "disclaimer": CLINICAL_DISCLAIMER,
        }

    week = clamp_week(gestational_week)
    tri = get_trimester_info(week)
    return {
        "triageLevel": "GREEN",
        "title": f"Expected / Routine ({tri['label']} — Week {week})",
        "summary": (
            "These symptoms are commonly reported in pregnancy when mild. Rest, hydrate, eat small "
            "balanced meals, use supportive side-sleeping posture, and mention them at your next "
            "scheduled antenatal visit. Seek urgent care immediately if symptoms worsen."
        ),
        "actionLabel": "Monitor & Mention at Next Visit",
        "matchedFlags": [],
        "disclaimer": CLINICAL_DISCLAIMER,
    }


def get_week_guidance(
    week: int,
    rh_status: str = "Not sure",
    is_high_risk: bool = False,
) -> Dict[str, Any]:
    w = clamp_week(week)
    tri = get_trimester_info(w)
    milestone = WEEKLY_MILESTONES_42[w]

    dos = [
        "Walk 20–30 minutes daily or practice gentle prenatal yoga (with OB-GYN approval).",
        "Practice daily pelvic floor (Kegel) exercises for delivery recovery.",
        "Stay hydrated with 8–10 glasses of safe drinking water daily.",
        "Maintain gentle rest and regular dental & personal hygiene.",
        "Wear seatbelts safely with the lap strap snug below your belly, never across it.",
        "On long trips, stretch legs every 2 hours; verify airline cutoff (commonly 36 weeks).",
    ]
    if w >= 20:
        dos.insert(
            0,
            "Sleep on your left side (left-lateral posture) from Week 20 onward to support uterine blood flow — avoid prolonged back-sleeping.",
        )

    donts = [
        "Zero alcohol, tobacco, vaping, or secondhand smoke exposure.",
        "Do not self-medicate (avoid NSAIDs like ibuprofen, retinoids, or unverified herbs) without OB-GYN approval.",
        "Avoid hot tubs, saunas, overheating, and X-rays/radiation without medical shielding.",
        "Avoid heavy lifting, high-impact sports, and contact/fall-risk activities.",
        "Avoid raw or unwashed produce and never clean cat litter (toxoplasmosis risk).",
    ]

    if tri["number"] == 1:
        nutrition_focus = "Folate-rich greens & lentils, Vitamin B6 + small frequent meals for nausea, steady hydration."
    elif tri["number"] == 2:
        nutrition_focus = "Iron paired with Vitamin C, Calcium + Vitamin D, and steady protein (~+300–350 kcal/day reference)."
    else:
        nutrition_focus = "Omega-3/DHA for fetal brain growth, fiber & fluids for constipation, and smaller meals for heartburn."

    anti_d_note = (
        "PRIORITY AT WEEK 28: Your profile lists Rh-negative — discuss Anti-D Immunoglobulin with your OB-GYN."
        if rh_status == "Negative"
        else "Check with your OB-GYN if you are Rh-negative (Anti-D typically given around Week 28)."
    )

    visit_roadmap = []
    for visit in ANTENATAL_VISITS:
        if w > visit["endWeek"]:
            status = "Due Now" if visit["code"] == "visit_term_weekly" and w >= 37 else "Recommended Window Passed"
        elif visit["startWeek"] <= w <= visit["endWeek"]:
            status = "Due Now"
        else:
            status = "Upcoming"
        visit_roadmap.append({**visit, "windowStatus": status})

    return {
        "week": w,
        "trimester": tri["number"],
        "trimesterLabel": tri["label"],
        "trimesterRange": tri["range"],
        "babySize": milestone["size"],
        "fetalMilestone": milestone["milestone"],
        "maternalChange": milestone["maternal"],
        "childbirthReadinessUnlocked": w >= 32,
        "kickCounterUnlocked": w >= 28,
        "leftSideSleepActive": w >= 20,
        "highRiskReminder": (
            "Your profile notes High-Risk Pregnancy — follow your OB-GYN specialist visit cadence closely."
            if is_high_risk
            else None
        ),
        "precautions": {"dos": dos, "donts": donts},
        "nutrition": {
            "focus": nutrition_focus,
            "absorptionTip": "Avoid tea or coffee within 1 hour of iron-rich meals or iron tablets.",
            "categories": [
                {"name": "Folate", "foods": ["Spinach (palak)", "Lentils (dal)", "Chickpeas", "Citrus fruits", "Fortified grains"]},
                {"name": "Iron (+ Vitamin C)", "foods": ["Dark leafy greens", "Dates & ragi", "Legumes & jaggery", "Lean meats/eggs + lemon/amla/orange"]},
                {"name": "Calcium", "foods": ["Curd / yogurt", "Paneer", "Milk", "Ragi & sesame", "Fortified tofu"]},
                {"name": "Protein & DHA", "foods": ["Eggs & dal", "Sprouts & paneer", "Well-cooked poultry / low-mercury fish", "Soaked almonds & walnuts"]},
            ],
            "avoid": [
                "Unpasteurized milk & soft cheeses",
                "Raw/undercooked eggs, meat, or sushi",
                "High-mercury fish (shark, swordfish, king mackerel)",
                "Unwashed fruits/vegetables",
                "Excess caffeine (keep under 200 mg/day)",
                "Excess refined sugar & ultra-processed foods",
            ],
        },
        "supplements": {
            "interactionWarning": (
                "Never take Iron and Calcium tablets together — separate them by at least 2 hours "
                "(e.g., Iron after lunch with Vitamin C/water; Calcium after dinner) because calcium inhibits iron absorption."
            ),
            "catalog": SUPPLEMENTS_CATALOG,
            "vaccinations": [
                {"code": "tdap", "name": "Tdap / Td Vaccine", "timing": "Weeks 27–36 (typically Week 28)", "note": "Protects newborn against pertussis (whooping cough) and tetanus."},
                {"code": "influenza", "name": "Inactivated Influenza Vaccine", "timing": "Any trimester during flu season", "note": "Safe inactive shot protecting mother and baby."},
                {"code": "anti_d", "name": "Anti-D Immunoglobulin", "timing": "Around Week 28 (if Rh-negative)", "note": anti_d_note, "highlight": rh_status == "Negative" and w >= 24},
            ],
        },
        "visits": visit_roadmap,
        "disclaimer": CLINICAL_DISCLAIMER,
    }
