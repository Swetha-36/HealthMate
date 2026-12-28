/**
 * Pure gestational age calculator, female-only gender gate, and deterministic
 * 3-tier clinical symptom triage engine shared across UI, services, and Node tests.
 */
import {
  AMBER_FLAG_REASONS,
  ANTENATAL_VISITS,
  FOODS_TO_AVOID,
  IRON_CALCIUM_WARNING,
  NUTRITION_BY_TRIMESTER,
  NUTRITION_CATEGORIES,
  PREGNANCY_CLINICAL_DISCLAIMER,
  RED_FLAG_REASONS,
  SUPPLEMENTS_CATALOG,
  WEEKLY_MILESTONES_42,
} from '../constants/pregnancyClinicalData';

const FEMALE_TOKENS = new Set(['female', 'woman', 'f']);
const MALE_TOKENS = new Set(['male', 'man', 'm']);
const FULL_TERM_DAYS = 280;
const MS_PER_DAY = 86400000;

export function isFemaleGender(gender) {
  if (!gender) return false;
  return FEMALE_TOKENS.has(String(gender).trim().toLowerCase());
}

export function isMaleGender(gender) {
  if (!gender) return false;
  return MALE_TOKENS.has(String(gender).trim().toLowerCase());
}

export function clampWeek(week, fallback = 12) {
  const num = Number(week);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(1, Math.min(42, Math.round(num)));
}

function parseIsoDateUtc(raw) {
  if (!raw) return null;
  const text = String(raw).trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const [y, m, d] = text.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (Number.isNaN(dt.getTime())) return null;
  return dt;
}

function formatIsoDateUtc(dt) {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysUtc(dt, days) {
  return new Date(dt.getTime() + days * MS_PER_DAY);
}

function diffDaysUtc(later, earlier) {
  return Math.round((later.getTime() - earlier.getTime()) / MS_PER_DAY);
}

function todayUtcDate(today) {
  if (today instanceof Date) {
    return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  }
  const parsed = parseIsoDateUtc(today);
  if (parsed) return parsed;
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

export function getTrimesterInfo(week) {
  const w = clampWeek(week);
  if (w <= 13) return { number: 1, label: 'Trimester 1', range: 'Weeks 1–13' };
  if (w <= 27) return { number: 2, label: 'Trimester 2', range: 'Weeks 14–27' };
  if (w <= 40) return { number: 3, label: 'Trimester 3', range: 'Weeks 28–40' };
  return { number: 3, label: 'Post-Term', range: 'Weeks 41–42' };
}

/**
 * Bidirectional Naegele's Rule sync: EDD = LMP + 280 days.
 */
export function syncPregnancyDates({ currentWeek = null, lmpDate = null, eddDate = null, today = null } = {}) {
  const refToday = todayUtcDate(today);
  const parsedLmp = parseIsoDateUtc(lmpDate);
  const parsedEdd = parseIsoDateUtc(eddDate);

  let week;
  let computedLmp;
  let computedEdd;

  if (currentWeek !== null && currentWeek !== undefined && currentWeek !== '') {
    week = clampWeek(currentWeek);
    computedLmp = addDaysUtc(refToday, -(week - 1) * 7);
    computedEdd = addDaysUtc(computedLmp, FULL_TERM_DAYS);
  } else if (parsedLmp) {
    const elapsedDays = Math.max(0, diffDaysUtc(refToday, parsedLmp));
    week = clampWeek(Math.floor(elapsedDays / 7) + 1);
    computedLmp = parsedLmp;
    computedEdd = addDaysUtc(parsedLmp, FULL_TERM_DAYS);
  } else if (parsedEdd) {
    computedLmp = addDaysUtc(parsedEdd, -FULL_TERM_DAYS);
    const elapsedDays = Math.max(0, diffDaysUtc(refToday, computedLmp));
    week = clampWeek(Math.floor(elapsedDays / 7) + 1);
    computedEdd = parsedEdd;
  } else {
    week = 12;
    computedLmp = addDaysUtc(refToday, -(week - 1) * 7);
    computedEdd = addDaysUtc(computedLmp, FULL_TERM_DAYS);
  }

  const daysRemaining = Math.max(0, diffDaysUtc(computedEdd, refToday));
  const tri = getTrimesterInfo(week);

  return {
    currentWeek: week,
    lmpDate: formatIsoDateUtc(computedLmp),
    eddDate: formatIsoDateUtc(computedEdd),
    daysRemaining,
    trimester: tri.number,
    trimesterLabel: tri.label,
    trimesterRange: tri.range,
  };
}

export function computeLiveWeek(gestationalWeeksAtStart, pregnancyStartedAt, eddDate = null, today = null) {
  const refToday = todayUtcDate(today);
  const baseWeek = clampWeek(gestationalWeeksAtStart, 1);
  let liveWeek = baseWeek;

  if (pregnancyStartedAt) {
    const startDt = parseIsoDateUtc(pregnancyStartedAt);
    if (startDt) {
      const elapsedDays = Math.max(0, diffDaysUtc(refToday, startDt));
      liveWeek = clampWeek(baseWeek + Math.floor(elapsedDays / 7));
    }
  }

  const parsedEdd = parseIsoDateUtc(eddDate) || addDaysUtc(refToday, Math.max(0, (40 - liveWeek) * 7));
  const daysRemaining = Math.max(0, diffDaysUtc(parsedEdd, refToday));
  return { currentWeek: liveWeek, daysRemaining };
}

const SYMPTOM_ALIASES = {
  'vaginal bleeding': 'vaginal_bleeding',
  bleeding: 'vaginal_bleeding',
  'watery fluid leaking': 'water_leaking',
  'gush of fluid': 'water_leaking',
  'severe headache': 'severe_headache',
  'vision changes': 'vision_changes',
  'blurred vision': 'vision_changes',
  'sudden swelling': 'sudden_swelling',
  'reduced fetal movement': 'reduced_fetal_movement',
  'reduced movement': 'reduced_fetal_movement',
  'severe abdominal pain': 'severe_abdominal_pain',
  'preterm contractions': 'severe_abdominal_pain',
  'high fever': 'high_fever',
  'shortness of breath': 'breathing_chest_pain',
  'chest pain': 'breathing_chest_pain',
  'severe vomiting': 'severe_vomiting',
  'one leg swelling': 'one_leg_swelling',
  'calf pain': 'one_leg_swelling',
  dizziness: 'dizziness_fainting',
  fainting: 'dizziness_fainting',
  seizures: 'dizziness_fainting',
  'self harm': 'self_harm_thoughts',
  hopelessness: 'self_harm_thoughts',
};

export function evaluatePregnancySymptoms(symptoms = [], severity = 'Mild', gestationalWeek = 12) {
  const matchedRed = [];
  const matchedAmber = [];
  const reasons = [];

  for (const raw of Array.isArray(symptoms) ? symptoms : []) {
    const key = String(raw || '').trim().toLowerCase();
    const canonical = SYMPTOM_ALIASES[key] || key;
    if (RED_FLAG_REASONS[canonical]) {
      if (!matchedRed.includes(canonical)) {
        matchedRed.push(canonical);
        reasons.push(RED_FLAG_REASONS[canonical]);
      }
    } else if (AMBER_FLAG_REASONS[canonical]) {
      if (!matchedAmber.includes(canonical)) {
        matchedAmber.push(canonical);
        reasons.push(AMBER_FLAG_REASONS[canonical]);
      }
    }
  }

  if (matchedRed.length > 0) {
    return {
      triageLevel: 'RED',
      title: 'Urgent Warning Sign — Seek Emergency Care Immediately',
      summary: reasons.join(' '),
      actionLabel: 'Go to Hospital / ER Now',
      matchedFlags: matchedRed,
      disclaimer: PREGNANCY_CLINICAL_DISCLAIMER,
    };
  }

  if (matchedAmber.length > 0 || severity === 'Severe') {
    if (reasons.length === 0 && severity === 'Severe') {
      reasons.push('You marked your symptom severity as Severe — contact your OB-GYN promptly within 24 hours.');
    }
    return {
      triageLevel: 'AMBER',
      title: 'Contact Your OB-GYN Within 24 Hours',
      summary: reasons.join(' '),
      actionLabel: 'Message or Call OB-GYN',
      matchedFlags: matchedAmber,
      disclaimer: PREGNANCY_CLINICAL_DISCLAIMER,
    };
  }

  const week = clampWeek(gestationalWeek);
  const tri = getTrimesterInfo(week);
  return {
    triageLevel: 'GREEN',
    title: `Expected / Routine (${tri.label} — Week ${week})`,
    summary:
      'These symptoms are commonly reported in pregnancy when mild. Rest, hydrate, eat small balanced meals, use supportive side-sleeping posture, and mention them at your next scheduled antenatal visit. Seek urgent care immediately if symptoms worsen.',
    actionLabel: 'Monitor & Mention at Next Visit',
    matchedFlags: [],
    disclaimer: PREGNANCY_CLINICAL_DISCLAIMER,
  };
}

export function buildWeekGuidance(week, { rhStatus = 'Not sure', isHighRisk = false } = {}) {
  const w = clampWeek(week);
  const tri = getTrimesterInfo(w);
  const milestone = WEEKLY_MILESTONES_42[w];

  const dos = [
    'Walk 20–30 minutes daily or practice gentle prenatal yoga (with OB-GYN approval).',
    'Practice daily pelvic floor (Kegel) exercises for delivery recovery.',
    'Stay hydrated with 8–10 glasses of safe drinking water daily.',
    'Maintain gentle rest and regular dental & personal hygiene.',
    'Wear seatbelts safely with the lap strap snug below your belly, never across it.',
    'On long trips, stretch legs every 2 hours; verify airline cutoff (commonly 36 weeks).',
  ];
  if (w >= 20) {
    dos.unshift(
      'Sleep on your left side (left-lateral posture) from Week 20 onward to support uterine blood flow — avoid prolonged back-sleeping.'
    );
  }

  const donts = [
    'Zero alcohol, tobacco, vaping, or secondhand smoke exposure.',
    'Do not self-medicate (avoid NSAIDs like ibuprofen, retinoids, or unverified herbs) without OB-GYN approval.',
    'Avoid hot tubs, saunas, overheating, and X-rays/radiation without medical shielding.',
    'Avoid heavy lifting, high-impact sports, and contact/fall-risk activities.',
    'Avoid raw or unwashed produce and never clean cat litter (toxoplasmosis risk).',
  ];

  const antiDNote =
    rhStatus === 'Negative'
      ? 'PRIORITY AT WEEK 28: Your profile lists Rh-negative — discuss Anti-D Immunoglobulin with your OB-GYN.'
      : 'Check with your OB-GYN if you are Rh-negative (Anti-D typically given around Week 28).';

  const visits = ANTENATAL_VISITS.map((visit) => {
    let windowStatus;
    if (w > visit.endWeek) {
      windowStatus = visit.code === 'visit_term_weekly' && w >= 37 ? 'Due Now' : 'Recommended Window Passed';
    } else if (w >= visit.startWeek && w <= visit.endWeek) {
      windowStatus = 'Due Now';
    } else {
      windowStatus = 'Upcoming';
    }
    return { ...visit, windowStatus };
  });

  return {
    week: w,
    trimester: tri.number,
    trimesterLabel: tri.label,
    trimesterRange: tri.range,
    babySize: milestone.size,
    fetalMilestone: milestone.milestone,
    maternalChange: milestone.maternal,
    childbirthReadinessUnlocked: w >= 32,
    kickCounterUnlocked: w >= 28,
    leftSideSleepActive: w >= 20,
    highRiskReminder: isHighRisk
      ? 'Your profile notes High-Risk Pregnancy — follow your OB-GYN specialist visit cadence closely.'
      : null,
    precautions: { dos, donts },
    nutrition: {
      focus: NUTRITION_BY_TRIMESTER[tri.number],
      absorptionTip: 'Avoid tea or coffee within 1 hour of iron-rich meals or iron tablets.',
      categories: NUTRITION_CATEGORIES,
      avoid: FOODS_TO_AVOID,
    },
    supplements: {
      interactionWarning: IRON_CALCIUM_WARNING,
      catalog: SUPPLEMENTS_CATALOG,
      vaccinations: [
        { code: 'tdap', name: 'Tdap / Td Vaccine', timing: 'Weeks 27–36 (typically Week 28)', note: 'Protects newborn against pertussis (whooping cough) and tetanus.', highlight: w >= 27 && w <= 36 },
        { code: 'influenza', name: 'Inactivated Influenza Vaccine', timing: 'Any trimester during flu season', note: 'Safe inactive shot protecting mother and baby.', highlight: false },
        { code: 'anti_d', name: 'Anti-D Immunoglobulin', timing: 'Around Week 28 (if Rh-negative)', note: antiDNote, highlight: rhStatus === 'Negative' && w >= 24 },
      ],
    },
    visits,
    disclaimer: PREGNANCY_CLINICAL_DISCLAIMER,
  };
}
