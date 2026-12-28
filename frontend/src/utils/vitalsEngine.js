/**
 * Deterministic Vitals & Biomarker classification engine (shared between LOCAL mode & UI previews).
 * All thresholds are educational reference guardrails — never autonomous medical diagnosis.
 */

export const VITALS_CLINICAL_DISCLAIMER =
  'Educational reference range only—confirm abnormal readings and care changes with your physician or OB-GYN.';

export const PREGNANCY_BP_WARNING =
  'BP ≥ 140/90 during pregnancy requires prompt OB-GYN evaluation. Seek emergency care if paired with severe headache, vision changes, or upper abdominal pain.';

export const VITAL_METRICS = [
  { key: 'BP', label: 'Blood Pressure', shortLabel: 'BP', unit: 'mmHg', min: 60, max: 260, minSecondary: 40, maxSecondary: 160 },
  { key: 'GLUCOSE', label: 'Blood Glucose', shortLabel: 'Glucose', unit: 'mg/dL', min: 30, max: 600 },
  { key: 'HEART_RATE', label: 'Heart Rate', shortLabel: 'Heart Rate', unit: 'bpm', min: 30, max: 220 },
  { key: 'WEIGHT', label: 'Weight', shortLabel: 'Weight', unit: 'kg', min: 20, max: 300 },
  { key: 'SPO2', label: 'SpO2', shortLabel: 'SpO2', unit: '%', min: 50, max: 100 },
];

export const VITAL_METRIC_MAP = Object.fromEntries(VITAL_METRICS.map((m) => [m.key, m]));

export const GLUCOSE_CONTEXTS = ['Fasting', 'Post-Meal', 'Random'];
export const HEART_RATE_CONTEXTS = ['Resting', 'Post-Activity'];

export function validateVitalInput({ metricType, valuePrimary, valueSecondary = null }) {
  const meta = VITAL_METRIC_MAP[metricType];
  if (!meta) return `Unsupported metric type: ${metricType}.`;
  const primary = Number(valuePrimary);
  if (!Number.isFinite(primary)) return `Enter a valid numeric ${meta.label.toLowerCase()} value.`;
  if (primary < meta.min || primary > meta.max) {
    return `${metricType === 'BP' ? 'Systolic BP' : meta.label} must be between ${meta.min} and ${meta.max} ${meta.unit}.`;
  }
  if (metricType === 'BP') {
    const secondary = Number(valueSecondary);
    if (!Number.isFinite(secondary)) return 'Enter a valid diastolic BP value.';
    if (secondary < meta.minSecondary || secondary > meta.maxSecondary) {
      return `Diastolic BP must be between ${meta.minSecondary} and ${meta.maxSecondary} mmHg.`;
    }
    if (secondary >= primary) return 'Diastolic BP must be lower than Systolic BP.';
  }
  return null;
}

export function classifyVital({
  metricType,
  valuePrimary,
  valueSecondary = null,
  context = '',
  isPregnant = false,
}) {
  const v = Number(valuePrimary);
  if (metricType === 'BP') {
    const sys = v;
    const dia = Number(valueSecondary ?? 0);
    if (sys >= 180 || dia >= 120) {
      return {
        statusLevel: 'RED',
        statusLabel: 'Crisis',
        alertMessage: isPregnant
          ? `Seek urgent medical attention immediately. ${PREGNANCY_BP_WARNING}`
          : 'Seek urgent medical attention immediately.',
        pregnancyWarning: isPregnant ? PREGNANCY_BP_WARNING : null,
      };
    }
    if (sys >= 140 || dia >= 90) {
      return {
        statusLevel: 'RED',
        statusLabel: 'High (Stage 2) / Urgent',
        alertMessage: isPregnant
          ? PREGNANCY_BP_WARNING
          : 'Elevated blood pressure in Stage 2 range. Recheck after resting and contact your doctor.',
        pregnancyWarning: isPregnant ? PREGNANCY_BP_WARNING : null,
      };
    }
    if ((sys >= 130 && sys <= 139) || (dia >= 80 && dia <= 89)) {
      return {
        statusLevel: 'AMBER',
        statusLabel: 'High (Stage 1)',
        alertMessage: 'Slightly above target range. Monitor consistently and share trends with your doctor.',
        pregnancyWarning: null,
      };
    }
    if (sys >= 120 && sys <= 129 && dia < 80) {
      return {
        statusLevel: 'AMBER',
        statusLabel: 'Elevated',
        alertMessage: 'Elevated systolic reading. Continue tracking trends and review lifestyle habits.',
        pregnancyWarning: null,
      };
    }
    return {
      statusLevel: 'GREEN',
      statusLabel: 'Normal',
      alertMessage: null,
      pregnancyWarning: null,
    };
  }

  if (metricType === 'GLUCOSE') {
    const isFasting = String(context || 'Random').trim().toLowerCase() === 'fasting';
    if (v < 70) {
      return {
        statusLevel: 'RED',
        statusLabel: 'Low (Hypoglycemia)',
        alertMessage: 'Blood glucose is below 70 mg/dL. Follow your hypoglycemia plan and seek help if symptomatic.',
        pregnancyWarning: null,
      };
    }
    if (isFasting) {
      if (v <= 99) return { statusLevel: 'GREEN', statusLabel: 'Normal', alertMessage: null, pregnancyWarning: null };
      if (v <= 125) {
        return {
          statusLevel: 'AMBER',
          statusLabel: 'Borderline / Elevated',
          alertMessage: 'Fasting glucose is above the standard reference range. Track trends for your doctor.',
          pregnancyWarning: null,
        };
      }
      return {
        statusLevel: 'RED',
        statusLabel: 'High',
        alertMessage: 'Fasting glucose is in the high range. Confirm with your physician.',
        pregnancyWarning: null,
      };
    }
    if (v <= 139) return { statusLevel: 'GREEN', statusLabel: 'Normal', alertMessage: null, pregnancyWarning: null };
    if (v <= 199) {
      return {
        statusLevel: 'AMBER',
        statusLabel: 'Borderline / Elevated',
        alertMessage: 'Reading is above optimal target. Share this trend with your care team.',
        pregnancyWarning: null,
      };
    }
    return {
      statusLevel: 'RED',
      statusLabel: 'High',
      alertMessage: 'Blood glucose is in the high range. Recheck and contact your clinician if persistent.',
      pregnancyWarning: null,
    };
  }

  if (metricType === 'HEART_RATE') {
    if (v >= 60 && v <= 100) {
      return { statusLevel: 'GREEN', statusLabel: 'Normal', alertMessage: null, pregnancyWarning: null };
    }
    if ((v >= 50 && v <= 59) || (v >= 101 && v <= 115)) {
      return {
        statusLevel: 'AMBER',
        statusLabel: 'Borderline',
        alertMessage: 'Heart rate is slightly outside the typical resting range (60–100 bpm).',
        pregnancyWarning: null,
      };
    }
    return {
      statusLevel: 'RED',
      statusLabel: 'Urgent',
      alertMessage: 'Heart rate is significantly outside resting range. Seek prompt evaluation if symptomatic.',
      pregnancyWarning: null,
    };
  }

  if (metricType === 'SPO2') {
    if (v >= 95) return { statusLevel: 'GREEN', statusLabel: 'Normal', alertMessage: null, pregnancyWarning: null };
    if (v >= 92) {
      return {
        statusLevel: 'AMBER',
        statusLabel: 'Borderline',
        alertMessage: 'Oxygen saturation is borderline (92–94%). Recheck and contact your doctor.',
        pregnancyWarning: null,
      };
    }
    return {
      statusLevel: 'RED',
      statusLabel: 'Urgent',
      alertMessage: 'Blood oxygen below 92% requires urgent medical evaluation.',
      pregnancyWarning: null,
    };
  }

  return { statusLevel: 'INFO', statusLabel: 'Logged', alertMessage: null, pregnancyWarning: null };
}

export function formatVitalValue(reading) {
  if (!reading) return '—';
  if (reading.metricType === 'BP') {
    return `${Math.round(reading.valuePrimary)}/${Math.round(reading.valueSecondary ?? 0)}`;
  }
  if (reading.metricType === 'WEIGHT') {
    return Number(reading.valuePrimary).toFixed(1);
  }
  return String(Math.round(reading.valuePrimary));
}

export function computeVitalsSummary(readingsDesc = []) {
  const latestByMetric = {};
  const counts = { BP: 0, GLUCOSE: 0, HEART_RATE: 0, WEIGHT: 0, SPO2: 0 };
  let redAlerts = 0;
  let amberAlerts = 0;
  const weights = [];

  for (const item of readingsDesc) {
    const m = item.metricType;
    if (m in counts) counts[m] += 1;
    if (!latestByMetric[m]) latestByMetric[m] = item;
    if (item.statusLevel === 'RED') redAlerts += 1;
    else if (item.statusLevel === 'AMBER') amberAlerts += 1;
    if (m === 'WEIGHT') weights.push(Number(item.valuePrimary));
  }

  const weightDeltaKg = weights.length >= 2 ? Number((weights[0] - weights[weights.length - 1]).toFixed(1)) : null;

  return {
    latestByMetric,
    summary: {
      totalReadings: readingsDesc.length,
      redAlerts,
      amberAlerts,
      counts,
      weightDeltaKg,
      disclaimer: VITALS_CLINICAL_DISCLAIMER,
    },
  };
}

export function getReferenceBand(metricType, context = 'Fasting') {
  if (metricType === 'BP') return { label: 'Target < 120/80 mmHg', lineHigh: 120, lineSecondary: 80 };
  if (metricType === 'GLUCOSE') {
    const isFasting = String(context || '').toLowerCase() === 'fasting';
    return {
      label: isFasting ? 'Fasting target 70–99 mg/dL' : 'Target 70–140 mg/dL',
      bandLow: 70,
      bandHigh: isFasting ? 99 : 140,
    };
  }
  if (metricType === 'HEART_RATE') return { label: 'Resting target 60–100 bpm', bandLow: 60, bandHigh: 100 };
  if (metricType === 'SPO2') return { label: 'Healthy target 95–100%', lineHigh: 95 };
  return { label: 'Tracks 7D / 30D trend' };
}
