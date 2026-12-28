/**
 * Offline mirror of the Newborn Screening (NBS) & Birth-Condition clinical rule catalog.
 * Matches backend/app/services/newborn_screening_service.py for seamless LOCAL/REMOTE parity.
 */

export const PRELIMINARY_FLAG_DISCLAIMER =
  'Preliminary screening flag — not a final diagnosis. Your pediatrician has been alerted to arrange a quick confirmatory test.';

export const EMERGENCY_FLAG_DISCLAIMER =
  'Urgent newborn warning sign detected — not a final diagnosis. Please seek immediate 24/7 Allopathy ER / NICU evaluation or tap Emergency SOS.';

export const G6PD_SAFETY_NOTE =
  'G6PD Alert: Avoid naphthalene/mothballs, fava beans, primaquine, sulfonamides, methylene blue, and henna dyes. Always show this alert before any medicine.';

export const SCID_SAFETY_NOTE =
  'SCID Preliminary Flag: Hold live vaccines (BCG, Rotavirus, OPV) immediately until Pediatric Immunology confirms lymphocyte flow cytometry.';

export const GALACTOSEMIA_SAFETY_NOTE =
  'Galactosemia Preliminary Flag: Discuss immediate temporary switch to soy-based formula with your pediatrician while GALT enzyme confirmation runs.';

export const NBS_RISK_FLAGS = [
  { key: 'preterm', label: 'Preterm (<37w)' },
  { key: 'lbw', label: 'Low Birth Weight (<2.5kg)' },
  { key: 'breech', label: 'Breech Presentation' },
  { key: 'diabetic_mother', label: 'Diabetic Mother' },
  { key: 'nicu_stay', label: 'NICU Stay' },
  { key: 'family_history', label: 'Family History' },
  { key: 'maternal_abo_rh_mismatch', label: 'Mother Rh- / O Blood Group' },
  { key: 'nicu_transfusion', label: 'NICU Blood Transfusion' },
];

export const NBS_DISCHARGE_CHECKLIST_ITEMS = [
  {
    key: 'cchd_done',
    title: 'CCHD Pulse Oximetry',
    detail: 'Right hand & foot oxygen check >24h',
    linkedTestCodes: ['cchd_pulse_ox'],
  },
  {
    key: 'oae_done',
    title: 'OAE Hearing Screen',
    detail: 'Both ears checked before discharge',
    linkedTestCodes: ['oae_hearing'],
  },
  {
    key: 'jaundice_done',
    title: 'Pre-Discharge Jaundice Check',
    detail: 'TcB/TSB + ABO/Rh DCT if mismatch',
    linkedTestCodes: ['tsb_direct_bilirubin'],
  },
  {
    key: 'red_reflex_done',
    title: 'Eye Red Reflex Check',
    detail: 'Bruckner light check',
    linkedTestCodes: ['red_reflex_eye'],
  },
  {
    key: 'hip_done',
    title: 'Hip Check (Barlow / Ortolani)',
    detail: 'Plus 6w ultrasound plan if breech',
    linkedTestCodes: ['ddh_hip'],
  },
  {
    key: 'dbs_plan_done',
    title: '48–72h Heel-Prick DBS Plan',
    detail: 'Done at hospital after 48h, or Home DBS kit booked',
    linkedTestCodes: ['dbs_core_ch_cah_g6pd', 'dbs_expanded_iem', 'dbs_blood_immune'],
  },
];

export const NBS_STATUS_META = {
  PENDING: { label: 'Pending', tone: 'neutral' },
  BOOKED: { label: 'Booked', tone: 'sage' },
  NORMAL: { label: 'Normal', tone: 'success' },
  BORDERLINE_REPEAT: { label: 'Repeat Needed', tone: 'warning' },
  SCREEN_POSITIVE_PRIORITY: { label: 'Priority Flag', tone: 'warning' },
  EMERGENCY_RED_FLAG: { label: 'Emergency ER', tone: 'danger' },
};

export const NBS_WINDOW_ORDER = [
  '0–24h',
  '24–48h',
  '48–72h DBS',
  'Day 14',
  '3–4w',
  '6–8w',
];

export const STOOL_COLOR_SWATCHES = [
  {
    number: 1,
    label: 'Chalky White',
    hex: '#F1EFE9',
    isPaleWarning: true,
    guidance:
      'Warning pale/acholic stool — arrange urgent Direct Bilirubin test and Pediatric Hepatologist review.',
  },
  {
    number: 2,
    label: 'Pale Cream',
    hex: '#E9E1C7',
    isPaleWarning: true,
    guidance:
      'Warning pale/acholic stool — arrange urgent Direct Bilirubin test and Pediatric Hepatologist review.',
  },
  {
    number: 3,
    label: 'Light Clay Grey',
    hex: '#D8D3B8',
    isPaleWarning: true,
    guidance:
      'Warning pale/clay stool — check for biliary atresia within the 60-day Kasai golden window.',
  },
  {
    number: 4,
    label: 'Golden Mustard',
    hex: '#D9A426',
    isPaleWarning: false,
    guidance:
      'Healthy newborn stool color. Continue routine feeding and Day-14 jaundice check.',
  },
  {
    number: 5,
    label: 'Olive Green',
    hex: '#6E8538',
    isPaleWarning: false,
    guidance: 'Healthy stool color — normal bile flow present.',
  },
  {
    number: 6,
    label: 'Warm Brown',
    hex: '#8B5A2B',
    isPaleWarning: false,
    guidance: 'Healthy stool color — normal bile flow present.',
  },
];

export const JAUNDICE_RED_FLAGS = [
  {
    key: 'jaundice_under_24h',
    title: 'Jaundice in the first 24 hours of life',
    severity: 'emergency',
    detail:
      'Always pathological until proven otherwise — urgent ER/NICU TSB, ABO/Rh DCT, and G6PD check.',
  },
  {
    key: 'yellow_palms_soles',
    title: 'Yellow palms or soles',
    severity: 'emergency',
    detail:
      'Suggests high bilirubin zone (Kramer Zone 5) needing urgent TSB & possible phototherapy.',
  },
  {
    key: 'lethargy',
    title: 'Lethargy, floppy tone, or hard to wake',
    severity: 'emergency',
    detail:
      'Urgent acute encephalopathy / sepsis warning sign — proceed to 24/7 ER/NICU immediately.',
  },
  {
    key: 'poor_suck',
    title: 'Poor feeding / weak suck or high-pitched cry',
    severity: 'emergency',
    detail: 'Acute newborn danger sign — requires immediate emergency hospital evaluation.',
  },
  {
    key: 'convulsions',
    title: 'Convulsions, abnormal movements, or stiffening',
    severity: 'emergency',
    detail: 'Immediate emergency escalation — check blood sugar and call Emergency SOS.',
  },
  {
    key: 'dark_urine',
    title: 'Dark tea-colored urine staining the diaper',
    severity: 'priority',
    detail: 'Possible conjugated (direct) bilirubin rise — combine with Stool Color Card check.',
  },
];

export const NEWBORN_SCREENING_GROUPS = [
  {
    groupKey: 'jaundice_liver',
    groupTitle: 'Jaundice & Liver',
    shortLabel: 'Jaundice/Liver',
    summary:
      'Separate common physiological jaundice from urgent pathological jaundice and silent Biliary Atresia.',
    conditions: [
      {
        testCode: 'tsb_direct_bilirubin',
        name: 'Neonatal Jaundice (Physiological vs Pathological)',
        shortTitle: 'Jaundice (TcB / TSB)',
        plainLanguage:
          'Checks yellow pigment levels before discharge and at Day 14. Early jaundice (<24h) or yellow palms/soles needs urgent care.',
        screeningTest: 'TcB / TSB + ABO/Rh Direct Coombs Test (DCT) + G6PD',
        idealWindow: '24–48h & Day 14 if still yellow',
        windowBucket: '24–48h',
        flagThreshold: 'Jaundice <24h, yellow palms/soles, or TSB >15 mg/dL at 48–72h',
        confirmatoryTest: 'Serum Total & Fractionated Bilirubin, DCT, Retic count & G6PD Assay',
        recommendedSpecialist: 'Neonatologist / Pediatrician',
        nablCapabilities: ['Direct Bilirubin', 'TSB', 'G6PD Assay'],
        homeDbsAvailable: false,
      },
      {
        testCode: 'biliary_atresia_screen',
        name: 'Biliary Atresia & Cholestatic Liver Disease',
        shortTitle: 'Biliary Atresia (Direct Bilirubin + Stool Card)',
        plainLanguage:
          'Detects blocked bile ducts early using a pale-stool check and direct bilirubin test before the 60-day Kasai golden window.',
        screeningTest: 'Fractionated Direct Bilirubin + 6-Swatch Daylight Stool Color Card',
        idealWindow: 'Day 14 (and any pale stool 0–60d)',
        windowBucket: 'Day 14',
        flagThreshold: 'Direct Bilirubin >1.0 mg/dL or Stool Swatches #1–#3 (chalky/cream/clay)',
        confirmatoryTest: 'Liver Ultrasound, HIDA Scan / Intraoperative Cholangiogram',
        recommendedSpecialist: 'Pediatric Hepatologist',
        nablCapabilities: ['Direct Bilirubin', 'LFT Panel'],
        homeDbsAvailable: false,
      },
    ],
  },
  {
    groupKey: 'heart_lungs',
    groupTitle: 'Heart & Lungs',
    shortLabel: 'Heart/Lungs',
    summary:
      'Pain-free oxygen screening catches silent critical heart defects and breathing distress before leaving the hospital.',
    conditions: [
      {
        testCode: 'cchd_pulse_ox',
        name: 'Critical Congenital Heart Disease (CCHD)',
        shortTitle: 'CCHD Pulse Oximetry',
        plainLanguage:
          'A quick 2-minute light sensor on the right hand and foot checks if oxygen-rich blood circulates normally.',
        screeningTest: 'Dual-Site Pulse Oximetry (Right Hand & Foot)',
        idealWindow: '24–48h after birth (>24h)',
        windowBucket: '24–48h',
        flagThreshold: 'SpO₂ <90% (Immediate ER); 90–94% or >3% hand–foot diff',
        confirmatoryTest: '2D Pediatric Echocardiography (Echo) & Cardiology Review',
        recommendedSpecialist: 'Pediatric Cardiologist',
        nablCapabilities: ['Pediatric Echo Referral'],
        homeDbsAvailable: false,
      },
      {
        testCode: 'rds_respiratory',
        name: 'Respiratory Distress Syndrome (RDS)',
        shortTitle: 'RDS Oxygen & NICU Screen',
        plainLanguage:
          'Monitors breathing rate, oxygen saturation, and surfactant readiness—especially vital in preterm babies.',
        screeningTest: 'SpO₂ Monitoring + NICU Blood Gas / Chest X-Ray (when symptomatic)',
        idealWindow: '0–24h (birth / NICU)',
        windowBucket: '24–48h',
        flagThreshold: 'SpO₂ <90%, grunting, nasal flaring, or chest retractions',
        confirmatoryTest: 'NICU Arterial/Capillary Blood Gas & Chest Radiograph',
        recommendedSpecialist: 'Neonatologist (NICU)',
        nablCapabilities: ['NICU Blood Gas', 'Portable X-Ray'],
        homeDbsAvailable: false,
      },
    ],
  },
  {
    groupKey: 'infections',
    groupTitle: 'Infections',
    shortLabel: 'Infections',
    summary:
      'Rapid detection of life-threatening newborn bloodstream infections and congenital TORCH infections.',
    conditions: [
      {
        testCode: 'sepsis_panel',
        name: 'Neonatal Sepsis',
        shortTitle: 'Neonatal Sepsis Panel',
        plainLanguage:
          'Newborn infections can progress quickly without high fever. Checks inflammation markers and blood cultures on suspicion.',
        screeningTest: 'CRP, CBC / ANC, Blood Culture (+ LP/CSF if indicated)',
        idealWindow: 'Immediate on suspicion / NICU stay',
        windowBucket: '24–48h',
        flagThreshold: 'CRP >12 mg/L, abnormal WBC/platelets, or lethargy',
        confirmatoryTest: 'Paired Blood Culture & CSF Analysis in NICU',
        recommendedSpecialist: 'Neonatologist (NICU)',
        nablCapabilities: ['CRP', 'CBC', 'Blood Culture'],
        homeDbsAvailable: false,
      },
      {
        testCode: 'torch_panel',
        name: 'TORCH Congenital Infections',
        shortTitle: 'TORCH Screen (CMV / Syphilis / HSV / Rubella / Toxo)',
        plainLanguage:
          'Screens infections passed during pregnancy (especially CMV within the first 2–3 weeks when treatment protects hearing).',
        screeningTest:
          'CMV Urine/Saliva PCR (<2–3 wks), Syphilis RPR/VDRL + FTA-ABS, Toxo IgM/PCR, Rubella IgM, HSV PCR',
        idealWindow: 'Birth–21 days (if risk or small baby)',
        windowBucket: 'Day 14',
        flagThreshold: 'Positive PCR/IgM or RPR/VDRL >= 4× maternal titer',
        confirmatoryTest: 'Quantitative PCR, FTA-ABS & Cranial Ultrasound / Hearing Eval',
        recommendedSpecialist: 'Pediatric Infectious Diseases Specialist',
        nablCapabilities: ['CMV PCR', 'TORCH IgM/PCR', 'RPR/VDRL'],
        homeDbsAvailable: false,
      },
    ],
  },
  {
    groupKey: 'endocrine_sugar',
    groupTitle: 'Blood Sugar & Endocrine',
    shortLabel: 'Endocrine/Sugar',
    summary:
      'Protects brain growth by catching low newborn blood sugar, Congenital Hypothyroidism, and CAH early.',
    conditions: [
      {
        testCode: 'hypoglycemia_bg',
        name: 'Neonatal Hypoglycemia',
        shortTitle: 'Newborn Blood Glucose',
        plainLanguage:
          'Preterm, low-birth-weight, or infants of diabetic mothers need scheduled heel glucose checks to safeguard brain energy.',
        screeningTest: 'Bedside Heel-Prick Blood Glucose (Lab Plasma Glucose confirm)',
        idealWindow: '0–24h (1–2h post-feed if at risk)',
        windowBucket: '0–24h',
        flagThreshold: 'BG <45 mg/dL (priority); BG <20 mg/dL (immediate emergency)',
        confirmatoryTest: 'STAT Laboratory Plasma Glucose',
        recommendedSpecialist: 'Neonatologist / Pediatric Endocrinologist',
        nablCapabilities: ['Plasma Glucose STAT'],
        homeDbsAvailable: false,
      },
      {
        testCode: 'dbs_core_ch_cah_g6pd',
        name: 'Congenital Hypothyroidism (CH) & CAH',
        shortTitle: 'Core DBS: CH (TSH) & CAH (17-OHP)',
        plainLanguage:
          'A few dried blood drops from the heel at 48–72 hours prevent intellectual disability (CH) and salt-wasting crisis (CAH).',
        screeningTest: 'Heel-Prick Dried Blood Spot (DBS) — TSH & 17-OHP (+ G6PD)',
        idealWindow: '48–72h (repeat if collected <24h)',
        windowBucket: '48–72h DBS',
        flagThreshold: 'TSH >20 mU/L (repeat), >40 mU/L (priority); elevated 17-OHP',
        confirmatoryTest: 'Venous TSH + Free T4; 2nd-tier LC-MS/MS 17-OHP + Electrolytes',
        recommendedSpecialist: 'Pediatric Endocrinologist',
        nablCapabilities: ['Home Heel-Prick DBS Collection', 'CH/CAH Immunoassay', 'LC-MS/MS'],
        homeDbsAvailable: true,
      },
    ],
  },
  {
    groupKey: 'metabolic_iem',
    groupTitle: 'Metabolic IEM (LC-MS/MS)',
    shortLabel: 'Metabolic IEM',
    summary:
      'Expanded 48–72h heel-prick LC-MS/MS detects dozens of treatable amino acid, fatty acid, and organic acid disorders.',
    conditions: [
      {
        testCode: 'dbs_expanded_iem',
        name: 'Expanded Inborn Errors of Metabolism (IEM)',
        shortTitle: 'LC-MS/MS: PKU, Galactosemia, Biotinidase, FAO & OA',
        plainLanguage:
          'Screens PKU, Galactosemia (switch to soy formula on suspicion), Biotinidase, Fatty Acid Oxidation (MCAD/VLCAD/LCHAD), and Organic Acidemias.',
        screeningTest: 'Expanded Heel-Prick DBS via LC-MS/MS + TGal/GALT + Biotinidase',
        idealWindow: '48–72h after full feeds established',
        windowBucket: '48–72h DBS',
        flagThreshold: 'Elevated Phe, TGal/low GALT, low Biotinidase, abnormal acylcarnitines',
        confirmatoryTest: 'Quantitative Plasma Amino Acids, Urine Organic Acids & GALT Assay',
        recommendedSpecialist: 'Pediatric Metabolic / Genetic Specialist',
        nablCapabilities: ['LC-MS/MS', 'Home Heel-Prick DBS Collection', 'GALT/Biotinidase'],
        homeDbsAvailable: true,
      },
    ],
  },
  {
    groupKey: 'blood_genetic_immune',
    groupTitle: 'Blood, Genetic & Immune',
    shortLabel: 'Blood/Genetic',
    summary:
      'Catches G6PD drug-sensitivity risk, Sickle Cell, Cystic Fibrosis, SCID (hold live vaccines), and SMA early.',
    conditions: [
      {
        testCode: 'dbs_blood_immune',
        name: 'G6PD, Sickle Cell, CF, SCID & SMA',
        shortTitle: 'G6PD / HPLC / CF / SCID / SMA Panel',
        plainLanguage:
          'Protects babies from oxidant-drug jaundice (G6PD), live-vaccine harm (SCID — hold BCG/Rotavirus), sickle crises, CF, and SMA.',
        screeningTest: 'G6PD Assay, HPLC (Sickle), IRT (CF), TREC (SCID), SMN1 PCR (SMA)',
        idealWindow: '48–72h Heel-Prick DBS (or 1st week)',
        windowBucket: '48–72h DBS',
        flagThreshold: 'Low G6PD; HbS peak; high IRT; low TREC; absent SMN1 exon 7',
        confirmatoryTest: 'Quantitative G6PD; Sweat Chloride; Flow Cytometry; SMN1 MLPA',
        recommendedSpecialist: 'Pediatric Hematologist / Immunologist / Geneticist',
        nablCapabilities: [
          'G6PD Assay',
          'HPLC Hemoglobinopathy',
          'LC-MS/MS',
          'Home Heel-Prick DBS Collection',
        ],
        homeDbsAvailable: true,
      },
    ],
  },
  {
    groupKey: 'sensory_hips',
    groupTitle: 'Hearing, Eyes & Hips',
    shortLabel: 'Hearing/Eyes/Hips',
    summary:
      'Bedside checks for silent hearing loss, cataracts, preterm ROP blindness prevention, and hip dysplasia (DDH).',
    conditions: [
      {
        testCode: 'oae_hearing',
        name: 'Congenital Hearing Loss',
        shortTitle: 'OAE Hearing Screen',
        plainLanguage:
          'Pain-free ear probe tests inner-ear echoes while baby sleeps. Confirm before 3 months and start support before 6 months.',
        screeningTest: 'Otoacoustic Emissions (OAE) → Automated ABR (AABR)',
        idealWindow: '24–48h (confirm <3 mo, treat <6 mo)',
        windowBucket: '24–48h',
        flagThreshold: "'Refer' result in either or both ears on two checks",
        confirmatoryTest: 'Diagnostic AABR / BERA (<3 mo) & Tympanometry',
        recommendedSpecialist: 'Pediatric Audiologist / ENT',
        nablCapabilities: ['OAE/BERA'],
        homeDbsAvailable: false,
      },
      {
        testCode: 'red_reflex_eye',
        name: 'Congenital Cataract & Eye Red Reflex',
        shortTitle: 'Red Reflex Eye Check',
        plainLanguage:
          'Simple light test checks for white pupil reflection (leukocoria) or congenital cataract early.',
        screeningTest: 'Bruckner Red Reflex Examination',
        idealWindow: '24–72h & 6–8w checkup',
        windowBucket: '24–48h',
        flagThreshold: 'Absent, asymmetric, or white pupil reflection (leukocoria)',
        confirmatoryTest: 'Dilated Pediatric Ophthalmologic / Slit-Lamp Exam',
        recommendedSpecialist: 'Pediatric Ophthalmologist',
        nablCapabilities: ['Pediatric Eye Referral'],
        homeDbsAvailable: false,
      },
      {
        testCode: 'rop_eye',
        name: 'Retinopathy of Prematurity (ROP)',
        shortTitle: 'Preterm ROP Retinal Screen',
        plainLanguage:
          'Essential eye check for babies born <34 weeks or <1,750 g at 3–4 weeks of life to prevent avoidable blindness.',
        screeningTest: 'Dilated Indirect Ophthalmoscopy / RetCam Imaging',
        idealWindow: '3–4 weeks after birth (<34w / <1,750g)',
        windowBucket: '3–4w',
        flagThreshold: 'Immature vascularization, Plus disease, or Stage >=2 ROP',
        confirmatoryTest: 'Serial Pediatric Retina Specialist Grading',
        recommendedSpecialist: 'Pediatric Ophthalmologist (Retina / ROP)',
        nablCapabilities: ['Pediatric Eye Referral'],
        homeDbsAvailable: false,
      },
      {
        testCode: 'ddh_hip',
        name: 'Developmental Dysplasia of the Hip (DDH)',
        shortTitle: 'DDH Hip Check (Barlow / Ortolani)',
        plainLanguage:
          'Gentle hip check at birth and 6–8 weeks detects loose hip sockets early; breech babies benefit from a hip ultrasound.',
        screeningTest: 'Barlow & Ortolani Maneuvers (+ Hip Ultrasound if breech/risk)',
        idealWindow: '<72h & 6–8 weeks',
        windowBucket: '6–8w',
        flagThreshold: "Positive 'clunk', uneven creases, or breech presentation",
        confirmatoryTest: 'Dynamic Infant Hip Ultrasound (preferred <4–6 mo)',
        recommendedSpecialist: 'Pediatric Orthopedist',
        nablCapabilities: ['Infant Hip Ultrasound'],
        homeDbsAvailable: false,
      },
    ],
  },
];

export const NBS_TEST_META_MAP = Object.fromEntries(
  NEWBORN_SCREENING_GROUPS.flatMap((grp) =>
    grp.conditions.map((cond) => [
      cond.testCode,
      { ...cond, groupKey: grp.groupKey, groupTitle: grp.groupTitle },
    ]),
  ),
);

export const FALLBACK_NBS_LABS = [
  {
    id: 'nbs_lab_vijaya',
    name: 'Vijaya Diagnostics — NBS & Metabolic Wing',
    nablAccredited: true,
    nablCertNumber: 'NABL-MC-2941',
    area: 'Jubilee Hills',
    city: 'Hyderabad',
    distanceKm: 1.6,
    rating: 4.9,
    supportsHomeDbs: true,
    homeCollectionFeeInr: 180,
    turnaroundHours: 24,
    capabilities: [
      'LC-MS/MS',
      'Home Heel-Prick DBS Collection',
      'Direct Bilirubin',
      'G6PD Assay',
      'CH/CAH Immunoassay',
    ],
  },
  {
    id: 'nbs_lab_lal',
    name: 'Dr. Lal PathLabs — National NBS Reference Lab',
    nablAccredited: true,
    nablCertNumber: 'NABL-MC-3318',
    area: 'Banjara Hills',
    city: 'Hyderabad',
    distanceKm: 2.3,
    rating: 4.8,
    supportsHomeDbs: true,
    homeCollectionFeeInr: 200,
    turnaroundHours: 36,
    capabilities: [
      'LC-MS/MS',
      'Home Heel-Prick DBS Collection',
      'HPLC Hemoglobinopathy',
      'G6PD Assay',
      'GALT/Biotinidase',
      'TORCH IgM/PCR',
    ],
  },
  {
    id: 'nbs_lab_apollo',
    name: 'Apollo Newborn Diagnostics — Madhapur',
    nablAccredited: true,
    nablCertNumber: 'NABL-MC-4012',
    area: 'Madhapur',
    city: 'Hyderabad',
    distanceKm: 3.1,
    rating: 4.8,
    supportsHomeDbs: true,
    homeCollectionFeeInr: 150,
    turnaroundHours: 18,
    capabilities: [
      'Home Heel-Prick DBS Collection',
      'Direct Bilirubin',
      'TSB',
      'CRP',
      'CBC',
      'Blood Culture',
      'OAE/BERA',
    ],
  },
  {
    id: 'nbs_lab_lucid',
    name: 'Lucid Pediatric Screening & Imaging Centre',
    nablAccredited: true,
    nablCertNumber: 'NABL-MC-4887',
    area: 'Kondapur',
    city: 'Hyderabad',
    distanceKm: 4.2,
    rating: 4.7,
    supportsHomeDbs: true,
    homeCollectionFeeInr: 200,
    turnaroundHours: 24,
    capabilities: [
      'Infant Hip Ultrasound',
      'OAE/BERA',
      'Pediatric Echo Referral',
      'Direct Bilirubin',
      'CMV PCR',
    ],
  },
];

export const FALLBACK_TERTIARY_HOSPITALS = [
  {
    id: 'hosp_meadowbrook',
    name: 'Meadowbrook Women & Children Hospital',
    area: 'Banjara Hills',
    city: 'Hyderabad',
    distanceKm: 2.1,
    emergencyAvailable: true,
    nbsCapabilities: [
      'Level-III NICU',
      'Phototherapy / Exchange Transfusion',
      'Pediatric Cardiology & Echo',
      'Pediatric Ophthalmology / ROP',
    ],
  },
  {
    id: 'hosp_st_jude',
    name: 'St. Jude Tertiary Pediatric & Heart Institute',
    area: 'Jubilee Hills',
    city: 'Hyderabad',
    distanceKm: 3.4,
    emergencyAvailable: true,
    nbsCapabilities: [
      '24x7 Allopathy ER & NICU',
      'Pediatric Echo & Surgery',
      'Metabolic & Hepatology Referral',
    ],
  },
];

export const FALLBACK_NBS_SPECIALISTS = [
  {
    id: 'doc_elena_rostova',
    fullName: 'Dr. Elena Rostova',
    specialization: 'Pediatrician',
    hospitalName: 'Meadowbrook Women & Children Hospital',
    rating: 4.9,
    inPersonFee: 700,
    videoFee: 500,
  },
  {
    id: 'doc_ped_neonatology',
    fullName: 'Dr. Ananya Deshmukh',
    specialization: 'Neonatology & Perinatology',
    hospitalName: 'Rainbow Children’s Center',
    rating: 4.9,
    inPersonFee: 900,
    videoFee: 700,
  },
];
