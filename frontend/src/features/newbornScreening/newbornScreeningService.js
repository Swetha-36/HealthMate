import { API_ENDPOINTS, apiRequest, isRemoteEnabled } from '../../services/apiClient.js';
import { createEntityId, STORAGE_KEYS, storageService } from '../../services/storageService.js';
import {
  EMERGENCY_FLAG_DISCLAIMER,
  FALLBACK_NBS_LABS,
  FALLBACK_NBS_SPECIALISTS,
  FALLBACK_TERTIARY_HOSPITALS,
  G6PD_SAFETY_NOTE,
  GALACTOSEMIA_SAFETY_NOTE,
  JAUNDICE_RED_FLAGS,
  NBS_TEST_META_MAP,
  NEWBORN_SCREENING_GROUPS,
  PRELIMINARY_FLAG_DISCLAIMER,
  SCID_SAFETY_NOTE,
  STOOL_COLOR_SWATCHES,
} from './newbornScreeningCatalog.js';

const ACUTE_EMERGENCY_SYMPTOMS = new Set([
  'jaundice_under_24h',
  'yellow_palms_soles',
  'lethargy',
  'poor_suck',
  'convulsions',
  'sepsis_signs',
  'apnea',
  'grunting',
]);

function addHoursIso(baseIso, hours) {
  const dt = new Date(baseIso);
  if (Number.isNaN(dt.getTime())) return null;
  return new Date(dt.getTime() + hours * 3600 * 1000).toISOString();
}

export function computeRecordWindow(birthIso, testCode) {
  const meta = NBS_TEST_META_MAP[testCode] || {};
  const bucket = meta.windowBucket || '48–72h DBS';
  if (testCode === 'hypoglycemia_bg') {
    return { bucket: '0–24h', dueStartAt: addHoursIso(birthIso, 1), dueEndAt: addHoursIso(birthIso, 24) };
  }
  if (bucket === '24–48h') {
    return { bucket, dueStartAt: addHoursIso(birthIso, 24), dueEndAt: addHoursIso(birthIso, 48) };
  }
  if (bucket === '48–72h DBS') {
    return { bucket, dueStartAt: addHoursIso(birthIso, 48), dueEndAt: addHoursIso(birthIso, 72) };
  }
  if (bucket === 'Day 14') {
    return { bucket, dueStartAt: addHoursIso(birthIso, 14 * 24), dueEndAt: addHoursIso(birthIso, 21 * 24) };
  }
  if (bucket === '3–4w') {
    return { bucket, dueStartAt: addHoursIso(birthIso, 21 * 24), dueEndAt: addHoursIso(birthIso, 28 * 24) };
  }
  if (bucket === '6–8w') {
    return { bucket, dueStartAt: addHoursIso(birthIso, 42 * 24), dueEndAt: addHoursIso(birthIso, 56 * 24) };
  }
  return { bucket, dueStartAt: null, dueEndAt: null };
}

export function buildLocalInitialTestCodes(gestationalWeeks, birthWeightGrams, riskFlags = []) {
  const risks = new Set(riskFlags);
  const codes = [
    'cchd_pulse_ox',
    'tsb_direct_bilirubin',
    'biliary_atresia_screen',
    'oae_hearing',
    'red_reflex_eye',
    'dbs_core_ch_cah_g6pd',
    'dbs_expanded_iem',
    'dbs_blood_immune',
    'ddh_hip',
  ];
  if (
    gestationalWeeks < 37 ||
    birthWeightGrams < 2500 ||
    risks.has('preterm') ||
    risks.has('lbw') ||
    risks.has('diabetic_mother')
  ) {
    codes.unshift('hypoglycemia_bg');
  }
  if (gestationalWeeks < 34 || birthWeightGrams < 1750) {
    codes.push('rop_eye');
  }
  if (gestationalWeeks < 37 || risks.has('nicu_stay') || risks.has('preterm')) {
    codes.push('sepsis_panel');
  }
  return codes;
}

export function evaluateLocalScreeningResult({
  testCode,
  analyte = '',
  numericValue = null,
  secondaryValue = null,
  collectedAgeHours = null,
  symptomFlags = [],
  qualitativeStatus = null,
  resultSummary = '',
}) {
  const code = String(testCode || '').trim().toLowerCase();
  const an = String(analyte || '').trim().toLowerCase();
  const symptoms = new Set((symptomFlags || []).map((s) => String(s).trim().toLowerCase()));
  const meta = NBS_TEST_META_MAP[code] || {};
  const confirmatoryTest = meta.confirmatoryTest || 'Pediatrician confirmatory workup';
  const recommendedSpecialist = meta.recommendedSpecialist || 'Pediatrician';
  const val = numericValue === '' || numericValue === undefined || numericValue === null ? null : Number(numericValue);
  const sec = secondaryValue === '' || secondaryValue === undefined || secondaryValue === null ? null : Number(secondaryValue);
  const ageH = collectedAgeHours === '' || collectedAgeHours === undefined || collectedAgeHours === null ? null : Number(collectedAgeHours);

  const acuteHits = [...symptoms].filter((s) => ACUTE_EMERGENCY_SYMPTOMS.has(s));
  if (acuteHits.length > 0) {
    return {
      status: 'EMERGENCY_RED_FLAG',
      flagReason: `Acute newborn warning sign(s): ${acuteHits.map((h) => h.replace(/_/g, ' ')).join(', ')}.`,
      confirmatoryTest,
      recommendedSpecialist: 'Neonatologist / 24x7 ER',
      disclaimer: EMERGENCY_FLAG_DISCLAIMER,
      g6pdHit: false,
      scidHit: false,
      galactHit: false,
    };
  }

  if (qualitativeStatus === 'BOOKED') {
    return {
      status: 'BOOKED',
      flagReason: 'Screening appointment booked with NABL NBS lab.',
      confirmatoryTest,
      recommendedSpecialist,
      disclaimer: null,
      g6pdHit: false,
      scidHit: false,
      galactHit: false,
    };
  }

  if ((code === 'cchd_pulse_ox' || code === 'rds_respiratory') && val !== null && !Number.isNaN(val)) {
    if (val < 90) {
      return {
        status: 'EMERGENCY_RED_FLAG',
        flagReason: `Critical low oxygen saturation (${val}% < 90%).`,
        confirmatoryTest: 'STAT 2D Pediatric Echocardiography & NICU Blood Gas',
        recommendedSpecialist: 'Pediatric Cardiologist / NICU',
        disclaimer: EMERGENCY_FLAG_DISCLAIMER,
        g6pdHit: false,
        scidHit: false,
        galactHit: false,
      };
    }
    const diff = sec !== null && !Number.isNaN(sec) ? Math.abs(val - sec) : 0;
    if ((val >= 90 && val <= 94) || diff > 3 || (sec !== null && sec >= 90 && sec <= 94)) {
      return {
        status: 'SCREEN_POSITIVE_PRIORITY',
        flagReason: `Borderline/positive CCHD screen (hand SpO₂ ${val}%${sec !== null ? `, foot ${sec}%, diff ${diff}%` : ''}).`,
        confirmatoryTest: '2D Pediatric Echocardiography (Echo)',
        recommendedSpecialist: 'Pediatric Cardiologist',
        disclaimer: PRELIMINARY_FLAG_DISCLAIMER,
        g6pdHit: false,
        scidHit: false,
        galactHit: false,
      };
    }
    return {
      status: 'NORMAL',
      flagReason: `Oxygen saturation within normal screening range (${val}%).`,
      confirmatoryTest,
      recommendedSpecialist,
      disclaimer: null,
      g6pdHit: false,
      scidHit: false,
      galactHit: false,
    };
  }

  if (code === 'hypoglycemia_bg' && val !== null && !Number.isNaN(val)) {
    if (val < 20) {
      return {
        status: 'EMERGENCY_RED_FLAG',
        flagReason: `Critical newborn hypoglycemia (${val} mg/dL < 20 mg/dL).`,
        confirmatoryTest: 'STAT Lab Plasma Glucose & Urgent IV Dextrose Assessment',
        recommendedSpecialist: 'Neonatologist (NICU)',
        disclaimer: EMERGENCY_FLAG_DISCLAIMER,
        g6pdHit: false,
        scidHit: false,
        galactHit: false,
      };
    }
    if (val < 45) {
      return {
        status: 'SCREEN_POSITIVE_PRIORITY',
        flagReason: `Low newborn blood glucose (${val} mg/dL < 45 mg/dL).`,
        confirmatoryTest: 'Laboratory Plasma Glucose Confirmation',
        recommendedSpecialist: 'Neonatologist / Pediatric Endocrinologist',
        disclaimer: PRELIMINARY_FLAG_DISCLAIMER,
        g6pdHit: false,
        scidHit: false,
        galactHit: false,
      };
    }
    return {
      status: 'NORMAL',
      flagReason: `Blood glucose reassuring (${val} mg/dL).`,
      confirmatoryTest,
      recommendedSpecialist,
      disclaimer: null,
      g6pdHit: false,
      scidHit: false,
      galactHit: false,
    };
  }

  if (code === 'sepsis_panel' && val !== null && !Number.isNaN(val) && val > 12) {
    return {
      status: 'EMERGENCY_RED_FLAG',
      flagReason: `Elevated CRP (${val} mg/L > 12 mg/L) — urgent neonatal sepsis workup needed.`,
      confirmatoryTest: 'CBC/ANC, Blood Culture & LP/CSF Evaluation in NICU',
      recommendedSpecialist: 'Neonatologist (NICU)',
      disclaimer: EMERGENCY_FLAG_DISCLAIMER,
      g6pdHit: false,
      scidHit: false,
      galactHit: false,
    };
  }

  if (code === 'tsb_direct_bilirubin' || code === 'biliary_atresia_screen') {
    if ((an === 'direct_bilirubin' || code === 'biliary_atresia_screen') && val !== null && val > 1.0) {
      return {
        status: 'SCREEN_POSITIVE_PRIORITY',
        flagReason: `Elevated Direct Bilirubin (${val} mg/dL > 1.0 mg/dL) — evaluate within 60-day Kasai window.`,
        confirmatoryTest: 'Liver Ultrasound & Pediatric Hepatology Cholestasis Panel',
        recommendedSpecialist: 'Pediatric Hepatologist',
        disclaimer: PRELIMINARY_FLAG_DISCLAIMER,
        g6pdHit: false,
        scidHit: false,
        galactHit: false,
      };
    }
    if (ageH !== null && ageH < 24 && val !== null && val >= 5) {
      return {
        status: 'EMERGENCY_RED_FLAG',
        flagReason: `Elevated bilirubin (${val} mg/dL) in first 24 hours of life.`,
        confirmatoryTest: 'STAT Total/Direct Bilirubin, ABO/Rh DCT & G6PD Assay',
        recommendedSpecialist: 'Neonatologist (NICU)',
        disclaimer: EMERGENCY_FLAG_DISCLAIMER,
        g6pdHit: false,
        scidHit: false,
        galactHit: false,
      };
    }
    if (val !== null && val >= 15) {
      return {
        status: 'SCREEN_POSITIVE_PRIORITY',
        flagReason: `Elevated TSB (${val} mg/dL) — review Bhutani risk zone for phototherapy.`,
        confirmatoryTest,
        recommendedSpecialist: 'Neonatologist / Pediatrician',
        disclaimer: PRELIMINARY_FLAG_DISCLAIMER,
        g6pdHit: false,
        scidHit: false,
        galactHit: false,
      };
    }
  }

  if (code === 'dbs_core_ch_cah_g6pd') {
    if (an === 'g6pd' || symptoms.has('g6pd_low')) {
      return {
        status: 'SCREEN_POSITIVE_PRIORITY',
        flagReason: `Low G6PD enzyme screen. ${G6PD_SAFETY_NOTE}`,
        confirmatoryTest: 'Quantitative Erythrocyte G6PD Enzyme Assay',
        recommendedSpecialist: 'Pediatric Hematologist',
        disclaimer: PRELIMINARY_FLAG_DISCLAIMER,
        g6pdHit: true,
        scidHit: false,
        galactHit: false,
      };
    }
    if ((an === '' || an === 'tsh') && val !== null && !Number.isNaN(val)) {
      if (val > 40) {
        return {
          status: 'SCREEN_POSITIVE_PRIORITY',
          flagReason: `Elevated heel-prick TSH (${val} mU/L > 40 mU/L).`,
          confirmatoryTest: 'Venous TSH + Free T4 (FT4)',
          recommendedSpecialist: 'Pediatric Endocrinologist',
          disclaimer: PRELIMINARY_FLAG_DISCLAIMER,
          g6pdHit: false,
          scidHit: false,
          galactHit: false,
        };
      }
      if (val > 20) {
        return {
          status: 'BORDERLINE_REPEAT',
          flagReason: `Borderline heel-prick TSH (${val} mU/L > 20 mU/L) — repeat venous thyroid test.`,
          confirmatoryTest: 'Venous TSH + Free T4 (FT4)',
          recommendedSpecialist: 'Pediatric Endocrinologist',
          disclaimer: PRELIMINARY_FLAG_DISCLAIMER,
          g6pdHit: false,
          scidHit: false,
          galactHit: false,
        };
      }
    }
  }

  if (code === 'dbs_blood_immune' && (an === 'g6pd' || symptoms.has('g6pd_low'))) {
    return {
      status: 'SCREEN_POSITIVE_PRIORITY',
      flagReason: `Preliminary G6PD deficiency flag. ${G6PD_SAFETY_NOTE}`,
      confirmatoryTest: 'Quantitative Erythrocyte G6PD Enzyme Assay',
      recommendedSpecialist: 'Pediatric Hematologist',
      disclaimer: PRELIMINARY_FLAG_DISCLAIMER,
      g6pdHit: true,
      scidHit: false,
      galactHit: false,
    };
  }

  if (code === 'dbs_blood_immune' && (an === 'scid' || symptoms.has('scid_low_trec'))) {
    return {
      status: 'SCREEN_POSITIVE_PRIORITY',
      flagReason: `Low TREC screen for SCID. ${SCID_SAFETY_NOTE}`,
      confirmatoryTest: 'Lymphocyte Flow Cytometry',
      recommendedSpecialist: 'Pediatric Immunologist',
      disclaimer: PRELIMINARY_FLAG_DISCLAIMER,
      g6pdHit: false,
      scidHit: true,
      galactHit: false,
    };
  }

  if (code === 'dbs_expanded_iem' && (an === 'galactosemia' || symptoms.has('galactosemia'))) {
    return {
      status: 'SCREEN_POSITIVE_PRIORITY',
      flagReason: `Elevated Total Galactose / possible Galactosemia. ${GALACTOSEMIA_SAFETY_NOTE}`,
      confirmatoryTest: 'Quantitative GALT Enzyme Assay',
      recommendedSpecialist: 'Pediatric Metabolic Specialist',
      disclaimer: PRELIMINARY_FLAG_DISCLAIMER,
      g6pdHit: false,
      scidHit: false,
      galactHit: true,
    };
  }

  if (code.startsWith('dbs_') && ageH !== null && !Number.isNaN(ageH) && ageH < 24) {
    return {
      status: 'BORDERLINE_REPEAT',
      flagReason: `DBS sample collected early at ${ageH}h (<24h). Repeat heel-prick DBS at 48–72h for accurate screening.`,
      confirmatoryTest: 'Repeat Heel-Prick DBS at 48–72 hours',
      recommendedSpecialist: 'Pediatrician',
      disclaimer: PRELIMINARY_FLAG_DISCLAIMER,
      g6pdHit: false,
      scidHit: false,
      galactHit: false,
    };
  }

  if (
    qualitativeStatus === 'EMERGENCY_RED_FLAG' ||
    qualitativeStatus === 'SCREEN_POSITIVE_PRIORITY' ||
    qualitativeStatus === 'BORDERLINE_REPEAT'
  ) {
    return {
      status: qualitativeStatus,
      flagReason: resultSummary || 'Abnormal screening entry flagged for pediatrician confirmation.',
      confirmatoryTest,
      recommendedSpecialist,
      disclaimer:
        qualitativeStatus === 'EMERGENCY_RED_FLAG'
          ? EMERGENCY_FLAG_DISCLAIMER
          : PRELIMINARY_FLAG_DISCLAIMER,
      g6pdHit: false,
      scidHit: false,
      galactHit: false,
    };
  }

  return {
    status: 'NORMAL',
    flagReason: resultSummary || 'Screening value within expected reference window.',
    confirmatoryTest,
    recommendedSpecialist,
    disclaimer: null,
    g6pdHit: false,
    scidHit: false,
    galactHit: false,
  };
}

export function evaluateLocalStoolCheck({ swatchNumber, babyAgeDays, jaundicePresent, darkUrine }) {
  const num = Number(swatchNumber);
  const age = Number(babyAgeDays || 0);
  const isPale = num >= 1 && num <= 3;
  const isProlongedCholestatic = age >= 14 && Boolean(jaundicePresent) && Boolean(darkUrine);
  const flaggedBiliaryAtresiaRisk = isPale || isProlongedCholestatic;
  return {
    flaggedBiliaryAtresiaRisk,
    confirmatoryTest: flaggedBiliaryAtresiaRisk
      ? 'Urgent Fractionated Direct Bilirubin & Pediatric Liver Ultrasound'
      : null,
    recommendedSpecialist: flaggedBiliaryAtresiaRisk ? 'Pediatric Hepatologist' : null,
    disclaimer: flaggedBiliaryAtresiaRisk ? PRELIMINARY_FLAG_DISCLAIMER : null,
    kasaiWindowRemainingDays: Math.max(0, 60 - age),
  };
}

function getLocalCatalog() {
  return {
    version: '1.0.0',
    groupCount: NEWBORN_SCREENING_GROUPS.length,
    groups: NEWBORN_SCREENING_GROUPS,
    stoolSwatches: STOOL_COLOR_SWATCHES,
    jaundiceRedFlags: JAUNDICE_RED_FLAGS,
    preliminaryFlagDisclaimer: PRELIMINARY_FLAG_DISCLAIMER,
  };
}

const ALERT_SEVERITY_RANK = {
  EMERGENCY_RED_FLAG: 0,
  SCREEN_POSITIVE_PRIORITY: 1,
  BORDERLINE_REPEAT: 2,
};

export function hasScidAlert(records = []) {
  return (records || []).some((r) => {
    if (
      r?.testCode === 'dbs_blood_immune' &&
      (r.status === 'SCREEN_POSITIVE_PRIORITY' || r.status === 'EMERGENCY_RED_FLAG')
    ) {
      const reason = String(r.flagReason || '').toLowerCase();
      return reason.includes('scid') || reason.includes('trec');
    }
    return false;
  });
}

function decorateLocalProfile(profile) {
  const scidAlertActive = hasScidAlert(profile?.records);
  return {
    ...profile,
    scidAlertActive,
    scidSafetyNote: scidAlertActive ? SCID_SAFETY_NOTE : null,
  };
}

async function readLocalProfiles() {
  const saved = await storageService.getItem(STORAGE_KEYS.NEWBORN_PROFILES, []);
  return Array.isArray(saved) ? saved.map(decorateLocalProfile) : [];
}

async function writeLocalProfiles(list) {
  await storageService.setItem(STORAGE_KEYS.NEWBORN_PROFILES, list);
  return list;
}

export const newbornScreeningService = {
  async getCatalog() {
    if (isRemoteEnabled()) {
      try {
        return await apiRequest(API_ENDPOINTS.NEWBORN_SCREENING_CATALOG);
      } catch {
        // graceful offline fallback to identical mirror
      }
    }
    return getLocalCatalog();
  },

  async getProviders({ testCode = '', condition = '' } = {}) {
    if (isRemoteEnabled()) {
      const qs = new URLSearchParams();
      if (testCode) qs.set('test_code', testCode);
      if (condition) qs.set('condition', condition);
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      try {
        return await apiRequest(`${API_ENDPOINTS.NEWBORN_SCREENING_PROVIDERS}${suffix}`);
      } catch {
        // fallback below
      }
    }
    const meta = NBS_TEST_META_MAP[testCode] || {};
    const needed = new Set(meta.nablCapabilities || []);
    const labs = FALLBACK_NBS_LABS.map((lab) => ({
      ...lab,
      matchScore: needed.size ? lab.capabilities.filter((c) => needed.has(c)).length : 0,
    })).sort((a, b) => b.matchScore - a.matchScore || a.distanceKm - b.distanceKm);
    return {
      filter: { testCode: testCode || null, condition: condition || null },
      recommendedSpecialist: meta.recommendedSpecialist || 'Pediatrician / Neonatologist',
      nbsLabs: labs,
      tertiaryHospitals: FALLBACK_TERTIARY_HOSPITALS,
      specialists: FALLBACK_NBS_SPECIALISTS,
    };
  },

  async listProfiles() {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.NEWBORN_SCREENING_PROFILES);
      return Array.isArray(res?.profiles) ? res.profiles : [];
    }
    return readLocalProfiles();
  },

  async createProfile(payload) {
    if (isRemoteEnabled()) {
      return apiRequest(API_ENDPOINTS.NEWBORN_SCREENING_PROFILES, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    const risks = new Set(payload.riskFlags || []);
    if (Number(payload.gestationalWeeks) < 37) risks.add('preterm');
    if (Number(payload.birthWeightGrams) < 2500) risks.add('lbw');
    const nowIso = new Date().toISOString();
    const birthIso = new Date(payload.birthDatetime).toISOString();
    const profileId = createEntityId('nbs_baby');
    const codes = buildLocalInitialTestCodes(
      Number(payload.gestationalWeeks),
      Number(payload.birthWeightGrams),
      [...risks],
    );
    const records = codes.map((code) => {
      const meta = NBS_TEST_META_MAP[code] || {};
      const win = computeRecordWindow(birthIso, code);
      return {
        id: createEntityId('nbs_rec'),
        newbornProfileId: profileId,
        testCode: code,
        title: meta.shortTitle || code,
        fullName: meta.name || code,
        category: meta.groupKey || 'general',
        windowBucket: win.bucket,
        idealWindow: meta.idealWindow || win.bucket,
        dueStartAt: win.dueStartAt,
        dueEndAt: win.dueEndAt,
        status: 'PENDING',
        collectedAgeHours: null,
        labName: null,
        resultSummary:
          code === 'rop_eye'
            ? 'Auto-scheduled because gestational age <34 weeks or birth weight <1,750 g.'
            : code === 'ddh_hip' && risks.has('breech')
              ? 'Breech risk factor noted — prioritize Infant Hip Ultrasound at 6 weeks.'
              : code === 'tsb_direct_bilirubin' && risks.has('maternal_abo_rh_mismatch')
                ? 'Mother Rh-/O mismatch noted — prioritize Cord Blood Direct Coombs Test (DCT) and early <24h bilirubin check.'
                : code === 'dbs_blood_immune' && risks.has('nicu_transfusion')
                  ? 'NICU transfusion noted — G6PD & Sickle Cell (HPLC) screens can be false-normal; schedule mandatory 90–120 day repeat.'
                  : null,
        flagReason: null,
        confirmatoryTest: meta.confirmatoryTest || null,
        recommendedSpecialist: meta.recommendedSpecialist || null,
        followupDeadlineAt: null,
        doctorAlerted: false,
        homeDbsAvailable: Boolean(meta.homeDbsAvailable),
        disclaimer: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    });

    const created = {
      id: profileId,
      patientId: 'local_patient',
      babyName: String(payload.babyName || 'Baby').trim(),
      birthDatetime: birthIso,
      gestationalWeeks: Number(payload.gestationalWeeks),
      birthWeightGrams: Number(payload.birthWeightGrams),
      riskFlags: [...risks].sort(),
      linkedPediatricianId: payload.linkedPediatricianId || null,
      linkedHospitalId: payload.linkedHospitalId || null,
      g6pdAlertActive: false,
      g6pdSafetyNote: null,
      scidAlertActive: false,
      scidSafetyNote: null,
      records,
      stoolChecks: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const existing = await readLocalProfiles();
    await writeLocalProfiles([created, ...existing]);
    return created;
  },

  async updateProfile(profileId, patch = {}) {
    if (isRemoteEnabled()) {
      return apiRequest(API_ENDPOINTS.NEWBORN_SCREENING_PROFILE_UPDATE(profileId), {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
    }
    const list = await readLocalProfiles();
    const idx = list.findIndex((p) => p.id === profileId);
    if (idx < 0) throw new Error('Newborn profile not found.');

    const current = { ...list[idx] };
    if (Object.prototype.hasOwnProperty.call(patch, 'linkedPediatricianId')) {
      current.linkedPediatricianId = patch.linkedPediatricianId || null;
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'linkedHospitalId')) {
      current.linkedHospitalId = patch.linkedHospitalId || null;
    }
    if (Array.isArray(patch.riskFlags)) {
      const risks = new Set(patch.riskFlags);
      if (Number(current.gestationalWeeks) < 37) risks.add('preterm');
      if (Number(current.birthWeightGrams) < 2500) risks.add('lbw');
      current.riskFlags = [...risks].sort();
    }
    current.updatedAt = new Date().toISOString();
    const decorated = decorateLocalProfile(current);
    list[idx] = decorated;
    await writeLocalProfiles(list);
    return decorated;
  },

  async listDoctorAlerts(doctorId) {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.NEWBORN_SCREENING_DOCTOR_ALERTS);
      return Array.isArray(res?.alerts) ? res.alerts : [];
    }
    const profiles = await readLocalProfiles();
    const relevant = profiles.filter((p) => {
      if (doctorId && p.linkedPediatricianId) {
        return p.linkedPediatricianId === doctorId;
      }
      return true;
    });
    const alerts = [];
    for (const prof of relevant) {
      for (const rec of prof.records || []) {
        if (!Object.prototype.hasOwnProperty.call(ALERT_SEVERITY_RANK, rec.status)) continue;
        alerts.push({
          id: rec.id,
          alertType: 'screening_record',
          profileId: prof.id,
          babyName: prof.babyName,
          gestationalWeeks: prof.gestationalWeeks,
          birthWeightGrams: prof.birthWeightGrams,
          g6pdAlertActive: Boolean(prof.g6pdAlertActive),
          scidAlertActive: Boolean(prof.scidAlertActive),
          status: rec.status,
          record: rec,
          followupDeadlineAt: rec.followupDeadlineAt || null,
          updatedAt: rec.updatedAt || prof.updatedAt || '',
        });
      }
      for (const stool of prof.stoolChecks || []) {
        if (!stool.flaggedBiliaryAtresiaRisk) continue;
        const deadlineIso = addHoursIso(stool.createdAt, 48);
        alerts.push({
          id: stool.id,
          alertType: 'stool_check',
          profileId: prof.id,
          babyName: prof.babyName,
          gestationalWeeks: prof.gestationalWeeks,
          birthWeightGrams: prof.birthWeightGrams,
          g6pdAlertActive: Boolean(prof.g6pdAlertActive),
          scidAlertActive: Boolean(prof.scidAlertActive),
          status: 'SCREEN_POSITIVE_PRIORITY',
          record: {
            id: stool.id,
            testCode: 'biliary_atresia_screen',
            title: `Pale Stool Check (#${stool.swatchNumber} ${stool.swatchLabel || ''})`.trim(),
            status: 'SCREEN_POSITIVE_PRIORITY',
            flagReason: `Pale stool swatch #${stool.swatchNumber} logged at Day ${stool.babyAgeDays}. Evaluate for biliary atresia within the 60-day Kasai golden window.`,
            confirmatoryTest: stool.confirmatoryTest,
            recommendedSpecialist: stool.recommendedSpecialist,
            followupDeadlineAt: deadlineIso,
            disclaimer: PRELIMINARY_FLAG_DISCLAIMER,
          },
          followupDeadlineAt: deadlineIso,
          updatedAt: stool.createdAt || '',
        });
      }
    }
    alerts.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    alerts.sort(
      (a, b) => (ALERT_SEVERITY_RANK[a.status] ?? 99) - (ALERT_SEVERITY_RANK[b.status] ?? 99),
    );
    return alerts;
  },

  async submitResult(profileId, payload) {
    if (isRemoteEnabled()) {
      return apiRequest(API_ENDPOINTS.NEWBORN_SCREENING_RESULTS(profileId), {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    const list = await readLocalProfiles();
    const idx = list.findIndex((p) => p.id === profileId);
    if (idx < 0) throw new Error('Newborn profile not found.');

    const profile = { ...list[idx] };
    const evalOut = evaluateLocalScreeningResult(payload);
    const nowIso = new Date().toISOString();
    const deadlineIso =
      evalOut.status === 'SCREEN_POSITIVE_PRIORITY' || evalOut.status === 'EMERGENCY_RED_FLAG'
        ? addHoursIso(nowIso, 48)
        : evalOut.status === 'BORDERLINE_REPEAT'
          ? addHoursIso(nowIso, 72)
          : null;

    if (evalOut.g6pdHit) {
      profile.g6pdAlertActive = true;
      profile.g6pdSafetyNote = G6PD_SAFETY_NOTE;
    }

    const recs = Array.isArray(profile.records) ? [...profile.records] : [];
    const rIdx = recs.findIndex((r) => r.testCode === payload.testCode);
    const baseRec = rIdx >= 0 ? recs[rIdx] : {
      id: createEntityId('nbs_rec'),
      newbornProfileId: profileId,
      testCode: payload.testCode,
      title: NBS_TEST_META_MAP[payload.testCode]?.shortTitle || payload.testCode,
      fullName: NBS_TEST_META_MAP[payload.testCode]?.name || payload.testCode,
      category: NBS_TEST_META_MAP[payload.testCode]?.groupKey || 'general',
      windowBucket: NBS_TEST_META_MAP[payload.testCode]?.windowBucket || '48–72h DBS',
      idealWindow: NBS_TEST_META_MAP[payload.testCode]?.idealWindow || '',
      homeDbsAvailable: Boolean(NBS_TEST_META_MAP[payload.testCode]?.homeDbsAvailable),
      createdAt: nowIso,
    };

    const updatedRec = {
      ...baseRec,
      status: evalOut.status,
      collectedAgeHours: payload.collectedAgeHours ?? null,
      labName: payload.labName || baseRec.labName || null,
      resultSummary: payload.resultSummary || evalOut.flagReason,
      flagReason: evalOut.flagReason,
      confirmatoryTest: evalOut.confirmatoryTest,
      recommendedSpecialist: evalOut.recommendedSpecialist,
      followupDeadlineAt: deadlineIso,
      doctorAlerted:
        evalOut.status === 'SCREEN_POSITIVE_PRIORITY' || evalOut.status === 'EMERGENCY_RED_FLAG',
      disclaimer: evalOut.disclaimer,
      updatedAt: nowIso,
    };

    if (rIdx >= 0) recs[rIdx] = updatedRec;
    else recs.push(updatedRec);

    profile.records = recs;
    profile.updatedAt = nowIso;
    const decoratedProfile = decorateLocalProfile(profile);
    list[idx] = decoratedProfile;
    await writeLocalProfiles(list);

    return {
      record: updatedRec,
      g6pdAlertActive: Boolean(decoratedProfile.g6pdAlertActive),
      scidAlertActive: Boolean(decoratedProfile.scidAlertActive),
      safetyNotes: [
        evalOut.g6pdHit ? G6PD_SAFETY_NOTE : null,
        evalOut.scidHit ? SCID_SAFETY_NOTE : null,
        evalOut.galactHit ? GALACTOSEMIA_SAFETY_NOTE : null,
      ].filter(Boolean),
      notificationsSent: updatedRec.doctorAlerted ? 2 : 0,
      doctorAlerted: Boolean(updatedRec.doctorAlerted),
    };
  },

  async submitStoolCheck(profileId, payload) {
    if (isRemoteEnabled()) {
      return apiRequest(API_ENDPOINTS.NEWBORN_SCREENING_STOOL_CHECKS(profileId), {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    const list = await readLocalProfiles();
    const idx = list.findIndex((p) => p.id === profileId);
    if (idx < 0) throw new Error('Newborn profile not found.');

    const evalOut = evaluateLocalStoolCheck(payload);
    const swatch = STOOL_COLOR_SWATCHES.find((s) => s.number === Number(payload.swatchNumber));
    const nowIso = new Date().toISOString();
    const checkRow = {
      id: createEntityId('nbs_stool'),
      newbornProfileId: profileId,
      swatchNumber: Number(payload.swatchNumber),
      swatchLabel: swatch?.label || `Swatch #${payload.swatchNumber}`,
      swatchHex: swatch?.hex || '#D8D3B8',
      babyAgeDays: Number(payload.babyAgeDays || 0),
      jaundicePresent: Boolean(payload.jaundicePresent),
      darkUrine: Boolean(payload.darkUrine),
      flaggedBiliaryAtresiaRisk: evalOut.flaggedBiliaryAtresiaRisk,
      confirmatoryTest: evalOut.confirmatoryTest,
      recommendedSpecialist: evalOut.recommendedSpecialist,
      disclaimer: evalOut.disclaimer,
      notes: payload.notes || null,
      kasaiWindowRemainingDays: evalOut.kasaiWindowRemainingDays,
      doctorAlerted: evalOut.flaggedBiliaryAtresiaRisk,
      createdAt: nowIso,
    };

    const profile = { ...list[idx] };
    profile.stoolChecks = [checkRow, ...(profile.stoolChecks || [])];
    if (evalOut.flaggedBiliaryAtresiaRisk && Array.isArray(profile.records)) {
      profile.records = profile.records.map((r) =>
        r.testCode === 'biliary_atresia_screen'
          ? {
              ...r,
              status: 'SCREEN_POSITIVE_PRIORITY',
              flagReason: `Pale/acholic stool swatch #${checkRow.swatchNumber} logged at Day ${checkRow.babyAgeDays}. Urgent Direct Bilirubin recommended (60-day Kasai golden window).`,
              confirmatoryTest: 'Fractionated Direct Bilirubin & Pediatric Liver Ultrasound',
              recommendedSpecialist: 'Pediatric Hepatologist',
              followupDeadlineAt: addHoursIso(nowIso, 48),
              doctorAlerted: true,
              disclaimer: PRELIMINARY_FLAG_DISCLAIMER,
              updatedAt: nowIso,
            }
          : r,
      );
    }
    list[idx] = profile;
    await writeLocalProfiles(list);
    return checkRow;
  },
};
