/**
 * Pure NABL diagnostic labs catalog, tests/scans catalogue, biomarkers & plain-language explainer.
 */

export const DIAGNOSTIC_STATUS_SEQUENCE = [
  'booked',
  'technician_assigned',
  'sample_collected',
  'processing',
  'report_ready',
];

export const DIAGNOSTIC_STATUS_LABELS = {
  booked: 'Booked · Awaiting Lab',
  technician_assigned: 'Technician Assigned',
  sample_collected: 'Sample Collected',
  sample_rejected: 'Sample Rejected · Recollect',
  processing: 'Lab Processing',
  report_ready: 'Report Ready',
  rejected: 'Declined by Lab',
  cancelled: 'Cancelled',
};

export const DIAGNOSTIC_LABS = [
  {
    id: 'lab_vijaya_jubilee',
    name: 'Vijaya Diagnostic Centre — Jubilee Hills',
    nablAccredited: true,
    nablCertNumber: 'NABL-MC-2941',
    area: 'Jubilee Hills',
    city: 'Hyderabad',
    distanceKm: 1.6,
    rating: 4.9,
    supportsHomeCollection: true,
    supportsImagingScans: true,
    homeCollectionFeeInr: 120,
    reportTurnaroundHours: 8,
  },
  {
    id: 'lab_lal_banjara',
    name: 'Dr. Lal PathLabs — Banjara Hills',
    nablAccredited: true,
    nablCertNumber: 'NABL-MC-3318',
    area: 'Banjara Hills',
    city: 'Hyderabad',
    distanceKm: 2.3,
    rating: 4.8,
    supportsHomeCollection: true,
    supportsImagingScans: false,
    homeCollectionFeeInr: 150,
    reportTurnaroundHours: 10,
  },
  {
    id: 'lab_apollo_madhapur',
    name: 'Apollo Diagnostics — Madhapur',
    nablAccredited: true,
    nablCertNumber: 'NABL-MC-4012',
    area: 'Madhapur',
    city: 'Hyderabad',
    distanceKm: 3.1,
    rating: 4.7,
    supportsHomeCollection: true,
    supportsImagingScans: true,
    homeCollectionFeeInr: 100,
    reportTurnaroundHours: 6,
  },
  {
    id: 'lab_lucid_kondapur',
    name: 'Lucid Medical Diagnostics — Kondapur',
    nablAccredited: true,
    nablCertNumber: 'NABL-MC-4887',
    area: 'Kondapur',
    city: 'Hyderabad',
    distanceKm: 4.2,
    rating: 4.8,
    supportsHomeCollection: true,
    supportsImagingScans: true,
    homeCollectionFeeInr: 150,
    reportTurnaroundHours: 12,
  },
];

export const HOME_COLLECTION_TESTS = [
  { code: 'HBA1C', name: 'HbA1c (3-Month Sugar)', category: 'Diabetes', fastingRequired: false, priceInr: 490 },
  { code: 'FAST_GLU', name: 'Fasting Blood Glucose', category: 'Diabetes', fastingRequired: true, priceInr: 160 },
  { code: 'LIPID', name: 'Lipid Profile (Cholesterol)', category: 'Cardiac', fastingRequired: true, priceInr: 680 },
  { code: 'THYROID', name: 'Complete Thyroid (T3, T4, TSH)', category: 'Endocrine', fastingRequired: false, priceInr: 550 },
  { code: 'CBC', name: 'Complete Blood Count (CBC)', category: 'General', fastingRequired: false, priceInr: 320 },
  { code: 'VITD', name: 'Vitamin D (25-OH)', category: 'Wellness', fastingRequired: false, priceInr: 950 },
  { code: 'VITB12', name: 'Vitamin B12', category: 'Wellness', fastingRequired: false, priceInr: 720 },
  { code: 'FULL_BODY', name: 'Full Body Preventive Package', category: 'Package', fastingRequired: true, priceInr: 1899 },
];

export const CENTRE_SCANS = [
  { code: 'MRI_BRAIN', name: 'MRI Scan (Plain)', category: 'MRI', fastingRequired: false, priceInr: 4500 },
  { code: 'CT_CHEST', name: 'CT Scan (HRCT)', category: 'CT Scan', fastingRequired: false, priceInr: 3200 },
  { code: 'XRAY_CHEST', name: 'Digital X-Ray', category: 'X-Ray', fastingRequired: false, priceInr: 450 },
  { code: 'USG_ABD', name: 'Ultrasound Abdomen', category: 'Ultrasound', fastingRequired: true, priceInr: 1250 },
  { code: 'ECG_12', name: '12-Lead Resting ECG', category: 'Cardiac', fastingRequired: false, priceInr: 350 },
];

export const DOCTOR_ORDERED_DEMO = [
  {
    id: 'ord_doc_1',
    doctorName: 'Dr. Ananya Rao',
    specialty: 'Cardiology',
    orderedDate: '2026-12-24',
    bookingType: 'home_collection',
    tests: [HOME_COLLECTION_TESTS[2], HOME_COLLECTION_TESTS[0]],
  },
  {
    id: 'ord_doc_2',
    doctorName: 'Dr. Vikram Mehta',
    specialty: 'Internal Medicine',
    orderedDate: '2026-12-22',
    bookingType: 'home_collection',
    tests: [HOME_COLLECTION_TESTS[3], HOME_COLLECTION_TESTS[5]],
  },
];

const BIOMARKER_MAP = {
  HBA1C: { name: 'HbA1c', value: '6.1', unit: '%', refRange: '< 5.7 normal (5.7–6.4 borderline)', flag: 'borderline' },
  FAST_GLU: { name: 'Fasting Blood Glucose', value: '114', unit: 'mg/dL', refRange: '70–99 mg/dL', flag: 'high' },
  LIPID: { name: 'LDL Cholesterol', value: '138', unit: 'mg/dL', refRange: '< 100 mg/dL optimal', flag: 'borderline' },
  THYROID: { name: 'TSH', value: '2.4', unit: 'mIU/L', refRange: '0.4–4.0 mIU/L', flag: 'normal' },
  CBC: { name: 'Hemoglobin', value: '12.9', unit: 'g/dL', refRange: '12.0–15.5 g/dL', flag: 'normal' },
  VITD: { name: 'Vitamin D (25-OH)', value: '24', unit: 'ng/mL', refRange: '30–100 ng/mL', flag: 'low' },
  VITB12: { name: 'Vitamin B12', value: '410', unit: 'pg/mL', refRange: '200–900 pg/mL', flag: 'normal' },
};

export function buildBiomarkersForTests(tests = []) {
  const markers = tests.map((t) => {
    const code = String(t.code || '').toUpperCase();
    if (BIOMARKER_MAP[code]) return BIOMARKER_MAP[code];
    return {
      name: t.name || 'Clinical Marker',
      value: 'Within expected range',
      unit: '',
      refRange: 'See attached report',
      flag: 'normal',
    };
  });
  return markers.length > 0 ? markers : [BIOMARKER_MAP.CBC];
}

const TERM_GLOSSARY = {
  hba1c: 'HbA1c reflects average blood sugar over the past 2–3 months.',
  'fasting blood glucose': 'Fasting blood glucose measures sugar level after overnight fasting.',
  'ldl cholesterol': 'LDL is the cholesterol fraction commonly tracked for heart health.',
  tsh: 'TSH helps doctors assess how actively the thyroid gland is working.',
  hemoglobin: 'Hemoglobin is the protein in red blood cells that carries oxygen.',
  'vitamin d': 'Vitamin D supports bone strength, immunity, and muscle health.',
  'vitamin b12': 'Vitamin B12 supports nerve function and red blood cell formation.',
};

/**
 * Pure educational lab-report explanation (non-diagnostic, zero dose advice).
 */
export function buildPlainLanguageLabExplanation(markers = []) {
  const lines = [];
  const flagged = [];
  for (const m of markers || []) {
    const key = Object.keys(TERM_GLOSSARY).find((k) => String(m.name || '').toLowerCase().includes(k));
    const gloss = key ? TERM_GLOSSARY[key] : `${m.name} is a lab marker compared against its printed reference range.`;
    const valStr = [m.value, m.unit].filter(Boolean).join(' ');
    const statusText = m.flag === 'normal' ? 'within the printed range' : `marked ${m.flag} relative to the printed range (${m.refRange})`;
    lines.push(`• ${m.name} (${valStr}): ${statusText}. ${gloss}`);
    if (m.flag && m.flag !== 'normal') {
      flagged.push(m.name);
    }
  }
  const questions = [
    flagged.length > 0
      ? `How should I interpret ${flagged.join(', ')} alongside my medical history?`
      : 'Do these baseline results look steady for my routine check-up?',
    'Should I repeat any of these tests, and if so, in how many months?',
    'Are there lifestyle, diet, or hydration adjustments I should focus on before the next visit?',
  ];
  return [
    lines.join('\n') || '• No biomarker rows were attached yet.',
    '',
    'Questions for your doctor:',
    ...questions.map((q) => `• ${q}`),
    '',
    'Educational summary only — please review results with your doctor.',
  ].join('\n');
}

export function formatDiagInr(val) {
  return `₹${Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}
