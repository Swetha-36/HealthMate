/**
 * Evidence-based 42-week Pregnancy Care & Maternity Journey clinical dataset.
 * Educational antenatal reference only — confirm all dosages, tests, vaccines,
 * and symptoms with an OB-GYN. Zero AI/LLM calls.
 */

export const PREGNANCY_CLINICAL_DISCLAIMER =
  'Educational antenatal guidance only — not a medical diagnosis or prescription. Confirm all dosages, tests, vaccines, and symptoms with your OB-GYN.';

export const RH_STATUS_OPTIONS = ['Positive', 'Negative', 'Not sure'];
export const SYMPTOM_SEVERITY_OPTIONS = ['Mild', 'Moderate', 'Severe'];

export const IRON_CALCIUM_WARNING =
  'Never take Iron and Calcium tablets together — separate them by at least 2 hours (e.g., Iron with Vitamin C/water after lunch; Calcium after dinner) because calcium inhibits iron absorption.';

export const WEEKLY_MILESTONES_42 = {
  1: { size: 'Microscopic', milestone: 'Cycle prepares the uterine lining for potential conception.', maternal: 'Begin 400 mcg folic acid if planning pregnancy.' },
  2: { size: 'Microscopic', milestone: 'Ovulation and possible fertilization occur around day 14.', maternal: 'Maintain balanced nutrition, hydration, and prenatal folate.' },
  3: { size: 'Pinhead', milestone: 'Fertilized egg divides and travels toward the uterus.', maternal: 'Most women feel normal; avoid alcohol, tobacco, and unapproved meds.' },
  4: { size: 'Poppy seed', milestone: 'Blastocyst implants; early amniotic sac begins forming.', maternal: 'A home test may turn positive around missed period.' },
  5: { size: 'Sesame seed', milestone: 'Neural tube (future brain and spine) starts closing.', maternal: 'Mild fatigue or breast tenderness may begin; keep taking folic acid.' },
  6: { size: 'Lentil', milestone: 'Primitive heart tube begins rhythmic pulsing.', maternal: 'Book your first OB-GYN visit; eat small snacks if nauseated.' },
  7: { size: 'Blueberry', milestone: 'Arm and leg buds lengthen; brain hemispheres grow quickly.', maternal: 'Frequent urination and morning nausea are common.' },
  8: { size: 'Raspberry', milestone: 'Major organs begin forming; webbed fingers and toes appear.', maternal: 'Ideal window for booking visit & early dating scan.' },
  9: { size: 'Cherry', milestone: 'Embryonic tail disappears; heart valves begin developing.', maternal: 'Rest as needed and sip water or ginger water for nausea.' },
  10: { size: 'Strawberry', milestone: 'Fetal stage begins; vital organs continue maturing.', maternal: 'Waistline may feel snug; wear comfortable breathable clothing.' },
  11: { size: 'Lime', milestone: 'Tooth buds form; tiny fingers open and curl.', maternal: 'Plan your NT scan & first-trimester screening (Weeks 11–14).' },
  12: { size: 'Plum', milestone: 'Reflexes develop; kidneys begin producing tiny urine amounts.', maternal: 'First-trimester nausea often begins easing soon.' },
  13: { size: 'Peach', milestone: 'Vocal cords start forming; placenta fully supports nutrition.', maternal: 'End of Trimester 1 — energy typically improves.' },
  14: { size: 'Lemon', milestone: 'Baby practices facial expressions and subtle sucking motions.', maternal: 'Start Trimester 2 Iron + Calcium review with your OB-GYN.' },
  15: { size: 'Apple', milestone: 'Fine hair (lanugo) grows; skeleton continues hardening.', maternal: 'Mild nasal congestion or gum sensitivity may appear.' },
  16: { size: 'Avocado', milestone: 'Eyes shift toward center; hearing bones begin forming.', maternal: 'Mid-trimester checkup window (Weeks 16–18).' },
  17: { size: 'Pear', milestone: 'Fat stores begin forming beneath delicate skin.', maternal: 'Gentle walking or prenatal yoga supports circulation.' },
  18: { size: 'Bell pepper', milestone: 'Ears move into final position; baby may yawn or hiccup.', maternal: 'Level II / Anomaly scan window opens (Weeks 18–22).' },
  19: { size: 'Mango', milestone: 'Protective vernix coating covers skin; sensory pathways build.', maternal: 'First light flutters (quickening) may start soon.' },
  20: { size: 'Banana', milestone: 'Halfway milestone! Detailed anatomy & heart chambers visible on scan.', maternal: 'Switch to left-lateral side sleeping for optimal uterine blood flow.' },
  21: { size: 'Carrot', milestone: 'Swallowing practice matures; coordinated limb kicks strengthen.', maternal: 'Keep Iron & Calcium separated by at least 2 hours.' },
  22: { size: 'Papaya', milestone: 'Eyebrows and eyelids are well-defined; grip strengthens.', maternal: 'Mild end-of-day ankle swelling is common; elevate legs when resting.' },
  23: { size: 'Grapefruit', milestone: 'Inner ear balance develops; baby recognizes familiar voices.', maternal: 'Stay hydrated and monitor for any sudden swelling or headaches.' },
  24: { size: 'Corn cob', milestone: 'Viability milestone; lung air sacs begin forming surfactant.', maternal: 'Prepare for OGTT glucose screening (Weeks 24–28).' },
  25: { size: 'Cauliflower', milestone: 'Hands gain dexterity; hair texture and color begin forming.', maternal: 'Stretch gently and maintain pelvic floor/Kegel exercises.' },
  26: { size: 'Lettuce head', milestone: 'Eyes begin opening slightly; sleep-wake cycles emerge.', maternal: 'Check CBC/hemoglobin and discuss Tdap vaccination timing.' },
  27: { size: 'Cabbage', milestone: 'Brain tissue grooves deepen; regular breathing practice continues.', maternal: 'Wrap up Trimester 2; plan Rh Anti-D if Rh-negative.' },
  28: { size: 'Eggplant', milestone: 'Trimester 3 begins! Rapid brain growth and eye blinking.', maternal: 'Tdap window & Week 28 Anti-D (if Rh-negative); start kick tracking.' },
  29: { size: 'Acorn squash', milestone: 'Muscles and lungs mature further; bones absorb extra calcium.', maternal: 'Eat fiber-rich foods & stay hydrated to ease constipation.' },
  30: { size: 'Cucumber', milestone: 'About 1.3 kg average weight; brain controls body temperature better.', maternal: 'Attend Week 30–32 checkup for BP, urine, and movement review.' },
  31: { size: 'Coconut', milestone: 'All five senses actively process light, sound, and touch.', maternal: 'Small frequent meals reduce late-pregnancy heartburn.' },
  32: { size: 'Squash', milestone: 'Toenails complete; baby practices rhythmic breathing movements.', maternal: 'Childbirth Readiness Checklist & hospital bag planning unlocked.' },
  33: { size: 'Pineapple', milestone: 'Skull bones remain soft and flexible for delivery passage.', maternal: 'Review True vs False Labor signs with your OB-GYN.' },
  34: { size: 'Cantaloupe', milestone: 'Central nervous system and lungs grow steadily stronger.', maternal: 'Growth & Doppler scan check window (Weeks 32–36).' },
  35: { size: 'Honeydew', milestone: 'Kidneys are fully developed; liver processes some waste.', maternal: 'Most babies begin settling head-down in the pelvis.' },
  36: { size: 'Romaine lettuce', milestone: 'Gains steady weight each week; shedding fine body hair.', maternal: 'Finalize birth plan, hospital route, and emergency contact.' },
  37: { size: 'Swiss chard', milestone: 'Early term! Organs prepare for smooth transition outside womb.', maternal: 'Weekly OB-GYN visits begin; note regular painful contractions.' },
  38: { size: 'Leek', milestone: 'Vocal cords, lungs, and brain reflexes are well coordinated.', maternal: 'Keep MCP/antenatal documents and hospital bag by the door.' },
  39: { size: 'Watermelon', milestone: 'Full term! Baby has steady fat layers and strong sucking reflex.', maternal: 'Watch for water breaking, bloody show, or timed contractions.' },
  40: { size: 'Pumpkin', milestone: 'Expected due date milestone! Baby is ready to meet you.', maternal: 'Attend scheduled monitoring; report reduced movements immediately.' },
  41: { size: 'Large pumpkin', milestone: 'Late term: placenta and fluid checks ensure baby stays well.', maternal: 'Follow OB-GYN NST/biophysical monitoring and induction plan.' },
  42: { size: 'Post-term melon', milestone: 'Post-term monitoring closely tracks baby heart rate & fluid.', maternal: 'Stay in direct daily contact with your OB-GYN delivery team.' },
};

export const PREGNANCY_PARTS_SUMMARY = [
  { part: 'Part 1 — Trimester 1 (Weeks 1–13)', cadence: '1–2 visits', focus: 'Confirmation, booking panel, dating & NT scan' },
  { part: 'Part 2 — Trimester 2 (Weeks 14–27)', cadence: 'Monthly (~3–4 visits)', focus: 'Anomaly scan (TIFFA), OGTT glucose screen' },
  { part: 'Part 3A — Early Trimester 3 (Weeks 28–36)', cadence: 'Every 2 weeks (~4 visits)', focus: 'Growth scan, Tdap, fetal movement & BP checks' },
  { part: 'Part 3B — Late Trimester 3 (Weeks 37–40+)', cadence: 'Weekly until childbirth', focus: 'Presentation check, labor readiness & monitoring' },
];

export const ANTENATAL_VISITS = [
  { code: 'visit_booking', part: 'Part 1 — Trimester 1', title: 'Booking Visit & Dating Scan', startWeek: 6, endWeek: 10, description: 'Confirm pregnancy, baseline blood panel, urine test, BP, and early viability/dating ultrasound.' },
  { code: 'visit_nt_scan', part: 'Part 1 — Trimester 1', title: 'NT Scan & First-Trimester Screen', startWeek: 11, endWeek: 14, description: 'Nuchal translucency ultrasound and Dual Marker screening with OB-GYN review.' },
  { code: 'visit_mid_tri2', part: 'Part 2 — Trimester 2', title: 'Mid-Trimester Antenatal Check', startWeek: 16, endWeek: 18, description: 'BP, weight, urine protein/glucose, and Iron + Calcium tolerance review.' },
  { code: 'visit_anomaly', part: 'Part 2 — Trimester 2', title: 'Anomaly Scan (Level II / TIFFA)', startWeek: 18, endWeek: 22, description: 'Detailed ultrasound checking fetal anatomy, heart chambers, placenta position, and fluid.' },
  { code: 'visit_ogtt_tdap', part: 'Part 2 — Trimester 2', title: 'OGTT Glucose, CBC & Tdap / Anti-D', startWeek: 24, endWeek: 28, description: 'Gestational diabetes screen, repeat hemoglobin, Tdap vaccine planning, and Anti-D if Rh-negative.' },
  { code: 'visit_tri3_check', part: 'Part 3A — Early Trimester 3', title: 'Third-Trimester BP & Movement Review', startWeek: 30, endWeek: 32, description: 'Check BP, urine protein, fundal height, and fetal movement counting routine.' },
  { code: 'visit_growth_scan', part: 'Part 3A — Early Trimester 3', title: 'Growth & Doppler Scan + Birth Plan', startWeek: 32, endWeek: 36, description: 'Assess baby growth, amniotic fluid, fetal presentation, and hospital birth preferences.' },
  { code: 'visit_term_weekly', part: 'Part 3B — Late Trimester 3', title: 'Weekly Term Checks & Labor Readiness', startWeek: 37, endWeek: 42, description: 'Weekly BP, heart rate, fetal position, membrane/labor signs, and delivery planning.' },
];

export const SUPPLEMENTS_CATALOG = [
  {
    code: 'folic_acid',
    name: 'Folic Acid',
    referenceDose: '400 mcg once daily (Trimester 1 reference)',
    timingHint: 'Morning with water; continue as directed by OB-GYN.',
    trimesters: [1],
    purpose: 'Supports early neural tube (brain & spine) development.',
  },
  {
    code: 'iron_folate',
    name: 'Iron + Folic Acid (IFA)',
    referenceDose: '30–60 mg elemental iron + 400–500 mcg folic acid',
    timingHint: 'After lunch with Vitamin C/water. Keep 2+ hours away from Calcium, tea, or coffee.',
    trimesters: [2, 3],
    purpose: 'Prevents maternal anemia and supports expanding blood volume.',
  },
  {
    code: 'calcium_vit_d',
    name: 'Calcium + Vitamin D3',
    referenceDose: '500 mg elemental calcium + 250 IU Vitamin D3 twice daily',
    timingHint: 'After dinner or evening meal. Never take together with Iron tablet.',
    trimesters: [2, 3],
    purpose: 'Builds baby’s bones/teeth and protects maternal bone density & BP.',
  },
];

export const CHILDBIRTH_READINESS_ITEMS = [
  { group: 'Documents & Records', items: ['Antenatal / MCP card & scan reports', 'Photo ID, insurance & hospital registration papers', 'Emergency contact numbers & birth plan notes'] },
  { group: 'For Mother', items: ['Front-open cotton nightgowns & maternity pads', 'Lip balm, water bottle, warm socks & comfortable slippers', 'Toiletries, hair tie & loose going-home outfit'] },
  { group: 'For Newborn', items: ['Soft pre-washed cotton onesies & receiving blankets', 'Newborn diapers, wipes & gentle cap/mittens', 'Rear-facing infant car seat ready for discharge'] },
];

export const LABOR_COMPARISON = [
  { aspect: 'Timing & Pattern', falseLabor: 'Irregular, unpredictable spacing', trueLabor: 'Regular intervals that steadily get closer (e.g., every 5 min)' },
  { aspect: 'Intensity', falseLabor: 'Mild tightening; stays same or fades', trueLabor: 'Stronger, longer, more painful contractions over time' },
  { aspect: 'Rest / Movement', falseLabor: 'Often eases with walking, rest, or water', trueLabor: 'Continues despite resting or changing position' },
  { aspect: 'Location', falseLabor: 'Usually felt only in lower front belly', trueLabor: 'Often starts in lower back and wraps forward' },
];

export const NUTRITION_BY_TRIMESTER = {
  1: 'Folate-rich foods, Vitamin B6 + small frequent meals for nausea, and steady hydration.',
  2: 'High Iron paired with Vitamin C, Calcium + Vitamin D, and steady protein (~+300–350 kcal/day reference).',
  3: 'Omega-3/DHA for fetal brain development, fiber-rich foods for constipation, and smaller meals for heartburn.',
};

export const NUTRITION_CATEGORIES = [
  { name: 'Folate', foods: ['Spinach (palak)', 'Lentils (dal)', 'Chickpeas', 'Citrus fruits', 'Fortified grains'] },
  { name: 'Iron (+ Vitamin C)', foods: ['Dark leafy greens', 'Dates & jaggery/ragi', 'Legumes', 'Lean meats/eggs paired with lemon, amla, or orange'] },
  { name: 'Calcium', foods: ['Curd / yogurt', 'Paneer', 'Milk', 'Ragi & sesame seeds', 'Fortified tofu'] },
  { name: 'Protein & DHA', foods: ['Eggs & dal', 'Sprouts & paneer', 'Well-cooked poultry / low-mercury fish', 'Soaked almonds & walnuts'] },
];

export const FOODS_TO_AVOID = [
  'Unpasteurized milk & soft cheeses',
  'Raw or undercooked eggs, meat, or sushi',
  'High-mercury fish (shark, swordfish, king mackerel)',
  'Unwashed fruits or raw vegetables',
  'Excess caffeine (keep under 200 mg/day)',
  'Excess refined sugar & ultra-processed foods',
];

export const PREGNANCY_SYMPTOM_CATALOG = [
  // TIER 1 — GREEN (Expected / Routine)
  { code: 'mild_nausea', label: 'Mild nausea / morning sickness', tier: 'GREEN' },
  { code: 'mild_fatigue', label: 'Mild fatigue', tier: 'GREEN' },
  { code: 'mild_heartburn', label: 'Mild heartburn / acidity', tier: 'GREEN' },
  { code: 'mild_constipation', label: 'Mild constipation', tier: 'GREEN' },
  { code: 'round_ligament_ache', label: 'Mild round ligament ache', tier: 'GREEN' },
  { code: 'mild_ankle_swelling', label: 'Mild end-of-day ankle swelling', tier: 'GREEN' },
  { code: 'braxton_hicks', label: 'Irregular painless tightening (Braxton Hicks)', tier: 'GREEN' },

  // TIER 2 — AMBER (Contact OB-GYN Within 24 Hours)
  { code: 'persistent_nausea', label: 'Persistent nausea/vomiting (able to sip fluids)', tier: 'AMBER' },
  { code: 'painful_urination', label: 'Burning or pain during urination (possible UTI)', tier: 'AMBER' },
  { code: 'abnormal_discharge', label: 'Itching or foul-smelling vaginal discharge', tier: 'AMBER' },
  { code: 'pelvic_back_pressure', label: 'Persistent pelvic or lower back pressure', tier: 'AMBER' },
  { code: 'mild_fever', label: 'Mild fever (99.5°F–100.3°F)', tier: 'AMBER' },
  { code: 'palms_soles_itching', label: 'Persistent itching of palms or soles', tier: 'AMBER' },
  { code: 'unusual_swelling', label: 'Unusual swelling', tier: 'AMBER' },

  // TIER 3 — RED (12 CDC HEAR HER Urgent Warning Signs)
  { code: 'vaginal_bleeding', label: 'Vaginal bleeding (more than light spotting)', tier: 'RED' },
  { code: 'water_leaking', label: 'Watery fluid leaking / gush of fluid', tier: 'RED' },
  { code: 'severe_headache', label: 'Severe headache that will not go away', tier: 'RED' },
  { code: 'vision_changes', label: 'Vision changes (blurred, flashing lights, dark spots)', tier: 'RED' },
  { code: 'sudden_swelling', label: 'Sudden/extreme swelling of face, eyes, or hands', tier: 'RED' },
  { code: 'reduced_fetal_movement', label: 'Baby’s movements slowed down or stopped (Week 24+)', tier: 'RED' },
  { code: 'severe_abdominal_pain', label: 'Severe belly pain or preterm contractions (< Wk 37)', tier: 'RED' },
  { code: 'high_fever', label: 'Fever of 100.4°F (38°C) or higher', tier: 'RED' },
  { code: 'breathing_chest_pain', label: 'Trouble breathing, chest pain, or racing heart', tier: 'RED' },
  { code: 'severe_vomiting', label: 'Severe vomiting — no fluids kept down > 8 hrs', tier: 'RED' },
  { code: 'one_leg_swelling', label: 'Pain, redness, warmth, or swelling in one leg/calf', tier: 'RED' },
  { code: 'dizziness_fainting', label: 'Dizziness, fainting, or seizures', tier: 'RED' },
  { code: 'self_harm_thoughts', label: 'Overwhelming hopelessness / thoughts of self-harm', tier: 'RED' },
];

export const RED_FLAG_REASONS = {
  vaginal_bleeding: 'Vaginal bleeding (more than light spotting) requires immediate emergency evaluation to rule out placental or early-pregnancy complications.',
  water_leaking: 'Watery fluid leaking or a gush of fluid may indicate ruptured membranes (water breaking) and needs prompt hospital assessment.',
  severe_headache: 'A severe, persistent headache can be an urgent warning sign of high blood pressure or preeclampsia.',
  vision_changes: 'Blurred vision, flashing lights, dark spots, or double vision may signal preeclampsia and require emergency care.',
  sudden_swelling: 'Sudden or extreme swelling of the face, eyes, or hands can indicate preeclampsia.',
  reduced_fetal_movement: 'Noticeably slowed or stopped fetal movements require prompt fetal heart-rate evaluation at the hospital.',
  severe_abdominal_pain: 'Severe belly pain or regular painful contractions before Week 37 can signal preterm labor or placental concern.',
  high_fever: 'A fever of 100.4°F (38°C) or higher requires urgent medical evaluation to protect mother and baby.',
  breathing_chest_pain: 'Shortness of breath at rest, trouble breathing, chest pain, or racing heart are urgent emergency warning signs.',
  severe_vomiting: 'Inability to keep water or fluids down for more than 8 hours risks dehydration and needs urgent treatment.',
  one_leg_swelling: 'Pain, redness, warmth, or swelling in one leg or calf can be a sign of a blood clot (DVT).',
  dizziness_fainting: 'Dizziness, fainting, or seizures require immediate emergency care.',
  self_harm_thoughts: 'Overwhelming hopelessness or thoughts of harming yourself or your baby require immediate compassionate support — contact emergency care or a crisis helpline right away.',
};

export const AMBER_FLAG_REASONS = {
  persistent_nausea: 'Persistent nausea/vomiting (even while sipping fluids) should be checked by your OB-GYN within 24 hours.',
  painful_urination: 'Burning or pain during urination can indicate a UTI, which should be treated promptly during pregnancy.',
  abnormal_discharge: 'Itching or foul-smelling vaginal discharge warrants a prompt clinic check to treat infection safely.',
  pelvic_back_pressure: 'Persistent pelvic or lower back pressure warrants same-day/24-hour OB-GYN guidance.',
  mild_fever: 'Mild fever (99.5°F–100.3°F) should be discussed with your OB-GYN within 24 hours.',
  palms_soles_itching: 'Persistent itching of palms or soles can signal pregnancy cholestasis and requires a liver-function check.',
  unusual_swelling: 'Unusual swelling beyond mild end-of-day ankles should be checked for blood pressure changes.',
};
