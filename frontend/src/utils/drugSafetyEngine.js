/**
 * Deterministic Medication Allergy, Contraindication & Interaction Guardrail.
 * Pure rule-based educational check — zero network calls, zero autonomous prescribing.
 */

export const SAFETY_DISCLAIMER =
  'Educational safety check only—confirm all prescriptions with your doctor or pharmacist.';

const ALLERGY_CLASSES = [
  {
    key: 'penicillins',
    label: 'Penicillin class',
    allergyKeywords: ['penicillin', 'amoxicillin', 'ampicillin', 'augmentin', 'amoxyclav', 'piperacillin'],
    drugKeywords: ['penicillin', 'amoxicillin', 'ampicillin', 'augmentin', 'amoxyclav', 'piperacillin'],
  },
  {
    key: 'sulfonamides',
    label: 'Sulfonamide / Sulfa class',
    allergyKeywords: ['sulfa', 'sulfonamide', 'sulfamethoxazole', 'bactrim', 'septra', 'sulfasalazine'],
    drugKeywords: ['sulfa', 'sulfamethoxazole', 'bactrim', 'septra', 'sulfasalazine', 'trimethoprim-sulfa'],
    crossCautionKeywords: ['glimepiride', 'glyburide', 'gliclazide', 'glipizide'],
  },
  {
    key: 'nsaids',
    label: 'NSAID / Aspirin class',
    allergyKeywords: ['nsaid', 'aspirin', 'ibuprofen', 'naproxen', 'diclofenac', 'ketorolac', 'celecoxib'],
    drugKeywords: ['aspirin', 'ibuprofen', 'naproxen', 'diclofenac', 'ketorolac', 'celecoxib', 'mefenamic', 'advil', 'motrin', 'aleve'],
  },
  {
    key: 'cephalosporins',
    label: 'Cephalosporin class',
    allergyKeywords: ['cephalosporin', 'cephalexin', 'cefixime', 'ceftriaxone', 'cefuroxime'],
    drugKeywords: ['cephalexin', 'cefixime', 'ceftriaxone', 'cefuroxime'],
  },
  {
    key: 'macrolides',
    label: 'Macrolide class',
    allergyKeywords: ['macrolide', 'azithromycin', 'erythromycin', 'clarithromycin'],
    drugKeywords: ['azithromycin', 'erythromycin', 'clarithromycin'],
  },
];

const PREGNANCY_RED_DRUGS = [
  { keywords: ['ibuprofen', 'naproxen', 'diclofenac', 'ketorolac', 'mefenamic'], label: 'NSAID' },
  { keywords: ['aspirin'], label: 'Aspirin (high-dose caution; confirm low-dose with OB-GYN)' },
  { keywords: ['isotretinoin', 'tretinoin', 'accutane'], label: 'Retinoid' },
  { keywords: ['lisinopril', 'enalapril', 'ramipril', 'captopril', 'losartan', 'telmisartan', 'valsartan', 'olmesartan'], label: 'ACE inhibitor / ARB' },
  { keywords: ['warfarin'], label: 'Warfarin anticoagulant' },
  { keywords: ['valproate', 'valproic'], label: 'Valproate' },
];

const IRON_KEYWORDS = ['iron', 'ferrous', 'ifa', 'folic + iron', 'ferric'];
const CALCIUM_KEYWORDS = ['calcium', 'calcitriol', 'caltrate'];
const THYROID_KEYWORDS = ['levothyroxine', 'thyroxine', 'eltroxin', 'synthroid'];
const NSAID_KEYWORDS = ['ibuprofen', 'naproxen', 'diclofenac', 'ketorolac', 'aspirin', 'celecoxib', 'mefenamic'];
const ACE_ARB_KEYWORDS = ['lisinopril', 'enalapril', 'ramipril', 'captopril', 'losartan', 'telmisartan', 'valsartan'];
const ANTICOAG_KEYWORDS = ['warfarin', 'apixaban', 'rivaroxaban', 'dabigatran', 'eliquis', 'xarelto'];

function matchesAny(text, keywords) {
  return keywords.some((kw) => text.includes(kw));
}

function parseAllergyTokens(allergiesText) {
  if (!allergiesText || typeof allergiesText !== 'string') return [];
  const lower = allergiesText.toLowerCase();
  if (lower.includes('no known') || lower.trim() === 'none' || lower.trim() === 'nkda') return [];
  return lower
    .split(/[;,/\n]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && s !== 'none' && s !== 'n/a');
}

function normalizeMolecule(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/\b\d+(\.\d+)?\s*(mg|mcg|g|ml|iu|%|tab|tabs|tablet|tablets|cap|caps|capsule|capsules)\b/g, ' ')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')[0] || '';
}

function toMinutes(timeStr) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(timeStr || '').trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

function minTimeGapMinutes(timingsA = [], timingsB = []) {
  if (!timingsA.length || !timingsB.length) return null;
  let best = Infinity;
  for (const a of timingsA) {
    const ma = toMinutes(a);
    if (ma === null) continue;
    for (const b of timingsB) {
      const mb = toMinutes(b);
      if (mb === null) continue;
      const diff = Math.abs(ma - mb);
      const circular = Math.min(diff, 1440 - diff);
      if (circular < best) best = circular;
    }
  }
  return Number.isFinite(best) ? best : null;
}

export function evaluateMedicationSafety({
  candidateName = '',
  candidateCategory = '',
  candidateTimings = [],
  activeMedicines = [],
  allergiesText = '',
  conditionsText = '',
  isPregnant = false,
  editingMedicineId = null,
} = {}) {
  const nameLower = String(candidateName || '').trim().toLowerCase();
  if (!nameLower) {
    return { level: 'SAFE', alerts: [], disclaimer: SAFETY_DISCLAIMER };
  }

  const alerts = [];
  const addedCodes = new Set();
  const pushAlert = (alert) => {
    if (addedCodes.has(alert.code)) return;
    addedCodes.add(alert.code);
    alerts.push(alert);
  };

  const allergyTokens = parseAllergyTokens(allergiesText);
  const candidateMolecule = normalizeMolecule(nameLower);
  const activeList = (activeMedicines || []).filter(
    (m) => m && m.status === 'Active' && (!editingMedicineId || m.id !== editingMedicineId)
  );

  // 1. Direct & Drug-Class Allergy Matching
  for (const cls of ALLERGY_CLASSES) {
    const allergyMatchesClass = allergyTokens.some((tok) => matchesAny(tok, cls.allergyKeywords));
    if (!allergyMatchesClass) continue;

    if (matchesAny(nameLower, cls.drugKeywords)) {
      pushAlert({
        code: `allergy_${cls.key}`,
        severity: 'RED',
        title: `Allergy Alert: ${cls.label}`,
        detail: `"${candidateName}" belongs to the ${cls.label}, which conflicts with your recorded allergy (${allergiesText}).`,
        recommendation: 'Do not start this medicine without immediate confirmation from your prescribing doctor or pharmacist.',
      });
    } else if (cls.crossCautionKeywords && matchesAny(nameLower, cls.crossCautionKeywords)) {
      pushAlert({
        code: `cross_${cls.key}`,
        severity: 'AMBER',
        title: 'Potential Sulfa Cross-Sensitivity',
        detail: `"${candidateName}" is a sulfonylurea; your profile lists a sulfa allergy (${allergiesText}).`,
        recommendation: 'Ask your pharmacist or physician to confirm tolerance before taking.',
      });
    }
  }

  for (const tok of allergyTokens) {
    if (tok.length >= 4 && nameLower.includes(tok)) {
      pushAlert({
        code: `allergy_direct_${tok}`,
        severity: 'RED',
        title: `Direct Allergy Match: ${tok}`,
        detail: `"${candidateName}" matches your recorded allergy "${tok}".`,
        recommendation: 'Verify with your physician before taking this medication.',
      });
    }
  }

  // 2. Pregnancy Contraindication Check
  if (isPregnant) {
    for (const rule of PREGNANCY_RED_DRUGS) {
      if (matchesAny(nameLower, rule.keywords)) {
        pushAlert({
          code: `preg_contra_${rule.keywords[0]}`,
          severity: 'RED',
          title: `Pregnancy Warning: ${rule.label}`,
          detail: `"${candidateName}" is flagged for caution or contraindication during pregnancy.`,
          recommendation: 'Consult your OB-GYN immediately before taking or stopping this medication.',
        });
      }
    }
  }

  // 3. Duplicate Active Medicine / Same-Ingredient Overlap
  const dupMatch = activeList.find((m) => {
    const existingLower = String(m.name || '').trim().toLowerCase();
    const existingMolecule = normalizeMolecule(existingLower);
    return (
      existingLower === nameLower ||
      (candidateMolecule.length >= 4 && existingMolecule === candidateMolecule)
    );
  });
  if (dupMatch) {
    pushAlert({
      code: 'duplicate_active',
      severity: 'AMBER',
      title: 'Possible Duplicate Medicine',
      detail: `An active schedule already includes "${dupMatch.name}" (${dupMatch.dosage || 'Active'}).`,
      recommendation: 'Verify you are not unintentionally doubling the same active ingredient.',
    });
  }

  // 4. Drug-Drug & Timing Separation Checks
  const candIsIron = matchesAny(nameLower, IRON_KEYWORDS);
  const candIsCalcium = matchesAny(nameLower, CALCIUM_KEYWORDS);
  const candIsThyroid = matchesAny(nameLower, THYROID_KEYWORDS) || String(candidateCategory).toLowerCase() === 'thyroid';
  const candIsNsaid = matchesAny(nameLower, NSAID_KEYWORDS);
  const candIsAceArb = matchesAny(nameLower, ACE_ARB_KEYWORDS);
  const candIsAnticoag = matchesAny(nameLower, ANTICOAG_KEYWORDS);

  for (const med of activeList) {
    const medLower = String(med.name || '').toLowerCase();
    const medCat = String(med.category || '').toLowerCase();
    const medIsIron = matchesAny(medLower, IRON_KEYWORDS);
    const medIsCalcium = matchesAny(medLower, CALCIUM_KEYWORDS);
    const medIsThyroid = matchesAny(medLower, THYROID_KEYWORDS) || medCat === 'thyroid';
    const medIsNsaid = matchesAny(medLower, NSAID_KEYWORDS);
    const medIsAceArb = matchesAny(medLower, ACE_ARB_KEYWORDS);
    const medIsAnticoag = matchesAny(medLower, ANTICOAG_KEYWORDS);

    // Iron + Calcium < 2h
    if ((candIsIron && medIsCalcium) || (candIsCalcium && medIsIron)) {
      const gap = minTimeGapMinutes(candidateTimings, med.timings || []);
      if (gap === null || gap < 120) {
        pushAlert({
          code: 'iron_calcium_gap',
          severity: 'AMBER',
          title: 'Iron & Calcium Spacing (< 2 hrs)',
          detail: `Scheduled close to active "${med.name}". Separate Iron and Calcium by at least 2 hours so calcium does not block iron absorption.`,
          recommendation: 'Space doses at least 2 hours apart (e.g., Iron after lunch, Calcium after dinner).',
        });
      }
    }

    // Calcium / Iron + Thyroid < 4h
    if (((candIsCalcium || candIsIron) && medIsThyroid) || (candIsThyroid && (medIsCalcium || medIsIron))) {
      const gap = minTimeGapMinutes(candidateTimings, med.timings || []);
      if (gap === null || gap < 240) {
        pushAlert({
          code: 'thyroid_mineral_gap',
          severity: 'AMBER',
          title: 'Thyroid Spacing Required (< 4 hrs)',
          detail: `Mineral supplements interact with "${med.name}" absorption.`,
          recommendation: 'Separate by at least 4 hours from thyroid medication.',
        });
      }
    }

    // NSAID + ACE Inhibitor / ARB
    if ((candIsNsaid && medIsAceArb) || (candIsAceArb && medIsNsaid)) {
      pushAlert({
        code: 'nsaid_ace_arb',
        severity: 'AMBER',
        title: 'NSAID + Blood Pressure Interaction',
        detail: `Combining "${candidateName}" with "${med.name}" may reduce blood pressure control and strain kidneys when combined with ACE inhibitors.`,
        recommendation: 'Ask your physician or pharmacist for a safer pain-relief alternative.',
      });
    }

    // Anticoagulant + NSAID / Aspirin -> RED
    if ((candIsAnticoag && medIsNsaid) || (candIsNsaid && medIsAnticoag)) {
      pushAlert({
        code: 'anticoag_nsaid_bleed',
        severity: 'RED',
        title: 'Bleeding Risk Interaction',
        detail: `Combining "${candidateName}" with "${med.name}" increases bleeding risk.`,
        recommendation: 'Do not combine without direct physician instruction.',
      });
    }
  }

  // Condition awareness note (minor, non-blocking)
  if (candIsNsaid && String(conditionsText || '').toLowerCase().includes('hypertension')) {
    pushAlert({
      code: 'nsaid_hypertension',
      severity: 'AMBER',
      title: 'Hypertension Caution',
      detail: 'NSAIDs can raise blood pressure in patients managing hypertension.',
      recommendation: 'Confirm short-term use and safer options with your doctor.',
    });
  }

  const hasRed = alerts.some((a) => a.severity === 'RED');
  const hasAmber = alerts.some((a) => a.severity === 'AMBER');
  return {
    level: hasRed ? 'RED' : hasAmber ? 'AMBER' : 'SAFE',
    alerts,
    disclaimer: SAFETY_DISCLAIMER,
  };
}
