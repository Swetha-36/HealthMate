/**
 * Pure ES module mirroring the authoritative 8-system Indian medical care taxonomy,
 * statutory councils, 33 core roles, symptom-to-system mapper, red-flag detector,
 * and Hyderabad fallback catalog for zero-dependency LOCAL mode & Node unit tests.
 */

export const DEFAULT_HYD_COORDS = { latitude: 17.4156, longitude: 78.4090 };

export const RED_FLAG_KEYWORDS = [
  'chest pain',
  'heart attack',
  'stroke',
  "can't breathe",
  'cannot breathe',
  'shortness of breath',
  'severe bleeding',
  'unconscious',
  'seizure',
  'accident',
  'trauma',
  'cardiac arrest',
  'paralysis',
];

export const MEDICAL_SYSTEMS_CATALOG = [
  {
    key: 'allopathy',
    name: 'Allopathy (Modern Medicine)',
    shortLabel: 'Allopathy',
    icon: 'Stethoscope',
    degrees: 'MBBS, MD, MS, DM, MCh',
    councilName: 'NMC — National Medical Commission',
    bestSuitedFor:
      'Acute emergencies, surgery, ICU/trauma, infections, diagnostics, and evidence-based chronic disease management.',
    emergencyCapable: true,
    scopeDisclaimer:
      'Verified NMC practitioner. Primary route for acute emergencies, trauma, surgery, ICU care, and Emergency SOS dispatch.',
    keywords: [
      'allopathy', 'modern medicine', 'mbbs', 'md', 'ms', 'cardiology', 'heart',
      'fever', 'infection', 'surgery', 'emergency', 'icu', 'trauma', 'diabetes',
      'hypertension', 'chest pain', 'stroke', 'pediatrics', 'pregnancy', 'neurology',
      'orthopedic', 'blood pressure', 'asthma', 'general physician',
    ],
    roles: [
      { roleKey: 'allopathy_general_physician', systemKey: 'allopathy', title: 'General Physician', shortTitle: 'General Physician', subtitle: 'Primary adult medicine, fever & chronic disease', treatsKeywords: ['fever', 'cold', 'infection', 'diabetes', 'bp', 'hypertension', 'fatigue', 'checkup'] },
      { roleKey: 'allopathy_cardiologist', systemKey: 'allopathy', title: 'Cardiologist', shortTitle: 'Cardiologist', subtitle: 'Heart health, ECG, arrhythmias & hypertension', treatsKeywords: ['heart', 'chest pain', 'palpitations', 'ecg', 'blood pressure', 'cholesterol', 'cardiac'] },
      { roleKey: 'allopathy_obgyn', systemKey: 'allopathy', title: 'OB-GYN', shortTitle: 'OB-GYN', subtitle: 'Maternity, pregnancy, PCOS & women’s medicine', treatsKeywords: ['pregnancy', 'maternity', 'pcos', 'fertility', 'periods', 'menopause', 'obgyn'] },
      { roleKey: 'allopathy_pediatrician', systemKey: 'allopathy', title: 'Pediatrician', shortTitle: 'Pediatrician', subtitle: 'Childhood illnesses, growth & immunizations', treatsKeywords: ['child', 'baby', 'vaccine', 'infant', 'fever child', 'pediatric'] },
      { roleKey: 'allopathy_neurologist', systemKey: 'allopathy', title: 'Neurologist', shortTitle: 'Neurologist', subtitle: 'Stroke, migraine, epilepsy & nerve disorders', treatsKeywords: ['migraine', 'headache', 'stroke', 'seizure', 'epilepsy', 'nerve', 'vertigo'] },
      { roleKey: 'allopathy_ortho_surgeon', systemKey: 'allopathy', title: 'Orthopedic & General Surgeon', shortTitle: 'Ortho / Surgeon', subtitle: 'Fractures, joint replacement & surgical care', treatsKeywords: ['fracture', 'knee', 'bone', 'surgery', 'joint', 'trauma', 'hernia'] },
      { roleKey: 'allopathy_er_specialist', systemKey: 'allopathy', title: 'ER Specialist', shortTitle: 'ER Specialist', subtitle: '24x7 acute emergency, resuscitation & trauma', treatsKeywords: ['emergency', 'er', 'accident', 'bleeding', 'unconscious', 'acute', 'trauma', 'chest pain'] },
    ],
  },
  {
    key: 'ayurveda',
    name: 'Ayurveda',
    shortLabel: 'Ayurveda',
    icon: 'Leaf',
    degrees: 'BAMS, MD/MS (Ayurveda)',
    councilName: 'NCISM',
    bestSuitedFor:
      'Chronic lifestyle disorders, digestive/joint wellness, Panchakarma detox, preventive immunity, and supportive holistic care.',
    emergencyCapable: false,
    scopeDisclaimer:
      'Verified NCISM practitioner. For acute emergencies, always use Emergency SOS / 24x7 Allopathy ER.',
    keywords: [
      'ayurveda', 'ayurvedic', 'bams', 'panchakarma', 'kayachikitsa', 'detox',
      'dosha', 'arthritis', 'digestive', 'acidity', 'joint pain', 'immunity',
      'holistic', 'herbal', 'prasuti', 'shalakya', 'shalya',
    ],
    roles: [
      { roleKey: 'ayurveda_kayachikitsa', systemKey: 'ayurveda', title: 'Kayachikitsa (Internal Medicine)', shortTitle: 'Kayachikitsa', subtitle: 'Metabolic balance, digestion, skin & lifestyle care', treatsKeywords: ['acidity', 'digestion', 'ibs', 'diabetes', 'thyroid', 'arthritis', 'immunity', 'lifestyle'] },
      { roleKey: 'ayurveda_panchakarma', systemKey: 'ayurveda', title: 'Panchakarma Specialist', shortTitle: 'Panchakarma', subtitle: 'Supervised detoxification, Abhyanga & rejuvenation', treatsKeywords: ['panchakarma', 'detox', 'stress', 'joint stiffness', 'abhyanga', 'shirodhara', 'rejuvenation'] },
      { roleKey: 'ayurveda_prasuti', systemKey: 'ayurveda', title: 'Prasuti Tantra (Women’s Health)', shortTitle: 'Prasuti Tantra', subtitle: 'PCOS, menstrual wellness & postnatal Ayurvedic care', treatsKeywords: ['pcos', 'periods', 'women', 'postnatal', 'hormonal', 'prasuti'] },
      { roleKey: 'ayurveda_shalakya', systemKey: 'ayurveda', title: 'Shalakya (ENT/Eye)', shortTitle: 'Shalakya', subtitle: 'Sinus, migraine, eye strain & allergic rhinitis care', treatsKeywords: ['sinus', 'ent', 'eye', 'migraine', 'allergy', 'tinnitus', 'shalakya'] },
      { roleKey: 'ayurveda_shalya', systemKey: 'ayurveda', title: 'Shalya', shortTitle: 'Shalya', subtitle: 'Anorectal & para-surgical Ayurvedic consultations', treatsKeywords: ['piles', 'fistula', 'ksharasutra', 'shalya', 'wound'] },
    ],
  },
  {
    key: 'homeopathy',
    name: 'Homeopathy',
    shortLabel: 'Homeopathy',
    icon: 'Droplets',
    degrees: 'BHMS, MD (Hom)',
    councilName: 'NCH — National Commission for Homoeopathy',
    bestSuitedFor:
      'Chronic allergies, skin conditions (eczema/psoriasis), migraine, respiratory sensitivities, and gentle constitutional care.',
    emergencyCapable: false,
    scopeDisclaimer:
      'Verified NCH practitioner. For acute emergencies, always use Emergency SOS / 24x7 Allopathy ER.',
    keywords: [
      'homeopathy', 'homoeopathy', 'bhms', 'allergy', 'eczema', 'psoriasis',
      'migraine', 'sinusitis', 'constitutional', 'gentle', 'urticaria', 'hair fall',
    ],
    roles: [
      { roleKey: 'homeopathy_classical', systemKey: 'homeopathy', title: 'Classical Homeopath', shortTitle: 'Classical', subtitle: 'Individualized constitutional remedies & chronic follow-up', treatsKeywords: ['classical', 'constitutional', 'chronic', 'holistic', 'immunity', 'fatigue'] },
      { roleKey: 'homeopathy_constitutional', systemKey: 'homeopathy', title: 'Constitutional Physician', shortTitle: 'Constitutional', subtitle: 'Migraine, hormonal & long-term sensitivity care', treatsKeywords: ['migraine', 'headache', 'thyroid', 'pcos', 'stress', 'insomnia'] },
      { roleKey: 'homeopathy_pediatric', systemKey: 'homeopathy', title: 'Pediatric Homeopathy Consultant', shortTitle: 'Pediatric', subtitle: 'Gentle support for recurrent colds, tonsils & allergies', treatsKeywords: ['child allergy', 'tonsils', 'recurrent cold', 'pediatric homeopathy', 'adenoids'] },
      { roleKey: 'homeopathy_skin_allergy', systemKey: 'homeopathy', title: 'Skin & Allergy Homeopathy Consultant', shortTitle: 'Skin & Allergy', subtitle: 'Eczema, psoriasis, acne, hives & allergic rhinitis', treatsKeywords: ['eczema', 'psoriasis', 'skin', 'allergy', 'acne', 'urticaria', 'hives', 'dermatitis'] },
    ],
  },
  {
    key: 'unani',
    name: 'Unani',
    shortLabel: 'Unani',
    icon: 'Flower2',
    degrees: 'BUMS, MD (Unani)',
    councilName: 'NCISM',
    bestSuitedFor:
      'Regimenal therapies (cupping/hijama, dietetics), musculoskeletal stiffness, and metabolic & digestive balance.',
    emergencyCapable: false,
    scopeDisclaimer:
      'Verified NCISM practitioner. For acute emergencies, always use Emergency SOS / 24x7 Allopathy ER.',
    keywords: [
      'unani', 'bums', 'hijama', 'cupping', 'moalajat', 'ilaj-bit-tadbeer',
      'regimenal', 'amraz-e-niswan', 'digestive', 'stiffness', 'metabolic', 'liver',
    ],
    roles: [
      { roleKey: 'unani_moalajat', systemKey: 'unani', title: 'Moalajat (Internal Medicine)', shortTitle: 'Moalajat', subtitle: 'Digestive, metabolic, respiratory & liver wellness', treatsKeywords: ['digestion', 'liver', 'metabolic', 'diabetes', 'chronic cough', 'moalajat'] },
      { roleKey: 'unani_tadbeer', systemKey: 'unani', title: 'Ilaj-bit-Tadbeer (Regimenal Therapy)', shortTitle: 'Hijama / Tadbeer', subtitle: 'Cupping (Hijama), massage & therapeutic dietetics', treatsKeywords: ['cupping', 'hijama', 'back pain', 'stiffness', 'migraine', 'tadbeer', 'regimenal'] },
      { roleKey: 'unani_niswan', systemKey: 'unani', title: 'Amraz-e-Niswan (Women’s Care)', shortTitle: 'Amraz-e-Niswan', subtitle: 'Women’s reproductive & hormonal wellness in Unani', treatsKeywords: ['women', 'pcos', 'hormonal', 'menstrual', 'niswan'] },
    ],
  },
  {
    key: 'siddha',
    name: 'Siddha',
    shortLabel: 'Siddha',
    icon: 'Sparkles',
    degrees: 'BSMS, MD (Siddha)',
    councilName: 'NCISM',
    bestSuitedFor:
      'Traditional South Indian herbo-mineral care, joint/nerve Varmam therapy, and skin & respiratory wellness.',
    emergencyCapable: false,
    scopeDisclaimer:
      'Verified NCISM practitioner. For acute emergencies, always use Emergency SOS / 24x7 Allopathy ER.',
    keywords: [
      'siddha', 'bsms', 'varmam', 'thokkanam', 'maruthuvam', 'kuzhanthai',
      'south indian', 'nerve pain', 'joint pain', 'psoriasis', 'respiratory',
    ],
    roles: [
      { roleKey: 'siddha_maruthuvam', systemKey: 'siddha', title: 'Maruthuvam (General Medicine)', shortTitle: 'Maruthuvam', subtitle: 'Traditional herbo-mineral skin, joint & respiratory care', treatsKeywords: ['skin', 'psoriasis', 'joint', 'respiratory', 'sinus', 'maruthuvam'] },
      { roleKey: 'siddha_varmam', systemKey: 'siddha', title: 'Varmam & Thokkanam (Physical Therapy)', shortTitle: 'Varmam', subtitle: 'Vital-point Varmam pressure & nerve mobility therapy', treatsKeywords: ['varmam', 'thokkanam', 'neck pain', 'nerve', 'slip disc', 'sciatica', 'back pain'] },
      { roleKey: 'siddha_kuzhanthai', systemKey: 'siddha', title: 'Kuzhanthai Maruthuvam (Pediatric)', shortTitle: 'Kuzhanthai', subtitle: 'Gentle traditional child immunity & digestive care', treatsKeywords: ['child', 'kuzhanthai', 'immunity', 'digestion child', 'cough child'] },
    ],
  },
  {
    key: 'naturopathy',
    name: 'Yoga & Naturopathy',
    shortLabel: 'Naturopathy',
    icon: 'Sun',
    degrees: 'BNYS, MD (Naturopathy)',
    councilName: 'NCISM / State Boards',
    bestSuitedFor:
      'Stress/sleep disorders, metabolic reversal, posture/spine rehab, and non-pharmacological lifestyle medicine.',
    emergencyCapable: false,
    scopeDisclaimer:
      'Verified NCISM / State Board practitioner. For acute emergencies, always use Emergency SOS / 24x7 Allopathy ER.',
    keywords: [
      'naturopathy', 'yoga', 'bnys', 'insomnia', 'sleep', 'stress', 'hydrotherapy',
      'diet', 'metabolic reversal', 'weight', 'spine posture', 'lifestyle medicine',
    ],
    roles: [
      { roleKey: 'naturopathy_physician', systemKey: 'naturopathy', title: 'Naturopathy Physician', shortTitle: 'Naturopathy', subtitle: 'Drug-free chronic metabolic & fasting lifestyle programs', treatsKeywords: ['diabetes', 'obesity', 'metabolic', 'bp', 'detox', 'lifestyle', 'naturopathy'] },
      { roleKey: 'naturopathy_yoga', systemKey: 'naturopathy', title: 'Therapeutic Yoga Consultant', shortTitle: 'Therapeutic Yoga', subtitle: 'Breathwork, stress, insomnia & spine alignment therapy', treatsKeywords: ['yoga', 'insomnia', 'sleep', 'stress', 'anxiety', 'posture', 'spine', 'back pain'] },
      { roleKey: 'naturopathy_hydro_diet', systemKey: 'naturopathy', title: 'Hydrotherapy & Clinical Diet Specialist', shortTitle: 'Hydro & Diet', subtitle: 'Water-based recovery & personalized whole-food diets', treatsKeywords: ['hydrotherapy', 'diet', 'nutrition', 'gut health', 'fatigue', 'sleep'] },
    ],
  },
  {
    key: 'dental',
    name: 'Dental Medicine',
    shortLabel: 'Dental',
    icon: 'Smile',
    degrees: 'BDS, MDS',
    councilName: 'DCI — Dental Council of India',
    bestSuitedFor:
      'Tooth pain, root canals, braces/aligners, gum care, dental implants, and oral surgery.',
    emergencyCapable: false,
    scopeDisclaimer:
      'Verified DCI practitioner. For acute emergencies (jaw trauma, severe swelling with breathing difficulty), use Emergency SOS / 24x7 Allopathy ER.',
    keywords: [
      'dental', 'dentist', 'bds', 'mds', 'tooth', 'toothache', 'root canal',
      'rct', 'braces', 'aligners', 'implant', 'gum', 'wisdom tooth', 'cavity',
      'orthodontist', 'endodontist', 'periodontist', 'oral surgeon',
    ],
    roles: [
      { roleKey: 'dental_general', systemKey: 'dental', title: 'General Dentist', shortTitle: 'General Dentist', subtitle: 'Checkups, scaling, fillings & preventive oral care', treatsKeywords: ['toothache', 'cavity', 'cleaning', 'scaling', 'filling', 'dental'] },
      { roleKey: 'dental_orthodontist', systemKey: 'dental', title: 'Orthodontist', shortTitle: 'Orthodontist', subtitle: 'Braces, clear aligners & bite alignment', treatsKeywords: ['braces', 'aligners', 'invisalign', 'crooked teeth', 'bite', 'orthodontist'] },
      { roleKey: 'dental_endodontist', systemKey: 'dental', title: 'Endodontist', shortTitle: 'Endodontist', subtitle: 'Root canal therapy (RCT) & cracked tooth rescue', treatsKeywords: ['root canal', 'rct', 'severe tooth pain', 'sensitivity', 'endodontist'] },
      { roleKey: 'dental_oral_surgeon', systemKey: 'dental', title: 'Oral & Maxillofacial Surgeon', shortTitle: 'Oral Surgeon', subtitle: 'Wisdom tooth removal, jaw care & dental implants', treatsKeywords: ['wisdom tooth', 'extraction', 'implant', 'jaw pain', 'oral surgery'] },
      { roleKey: 'dental_periodontist', systemKey: 'dental', title: 'Periodontist', shortTitle: 'Periodontist', subtitle: 'Bleeding gums, pyorrhea & gum grafting', treatsKeywords: ['bleeding gums', 'gum disease', 'swollen gums', 'bad breath', 'periodontist'] },
    ],
  },
  {
    key: 'physiotherapy',
    name: 'Physiotherapy & Rehab',
    shortLabel: 'Physio',
    icon: 'Activity',
    degrees: 'BPT, MPT',
    councilName: 'NCAHP / IAP',
    bestSuitedFor:
      'Post-surgery mobility, stroke/neuro recovery, slip disc, sports injuries, and elderly fall prevention.',
    emergencyCapable: false,
    scopeDisclaimer:
      'Verified NCAHP / IAP practitioner. For acute emergencies, always use Emergency SOS / 24x7 Allopathy ER.',
    keywords: [
      'physiotherapy', 'physio', 'bpt', 'mpt', 'rehab', 'slip disc', 'sciatica',
      'knee rehab', 'post-surgery', 'stroke rehab', 'sports injury', 'back pain',
      'frozen shoulder', 'mobility', 'fall prevention',
    ],
    roles: [
      { roleKey: 'physio_ortho', systemKey: 'physiotherapy', title: 'Ortho Physiotherapist', shortTitle: 'Ortho Physio', subtitle: 'Slip disc, back/neck pain & post-knee replacement rehab', treatsKeywords: ['slip disc', 'sciatica', 'back pain', 'neck pain', 'knee', 'frozen shoulder', 'ortho'] },
      { roleKey: 'physio_neuro', systemKey: 'physiotherapy', title: 'Neuro Rehab Specialist', shortTitle: 'Neuro Rehab', subtitle: 'Stroke gait training, Parkinson’s & spinal cord recovery', treatsKeywords: ['stroke', 'gait', 'paralysis rehab', 'parkinson', 'balance', 'neuro rehab'] },
      { roleKey: 'physio_sports', systemKey: 'physiotherapy', title: 'Sports Physio', shortTitle: 'Sports Physio', subtitle: 'ACL/ligament tears, sprains & athletic return-to-play', treatsKeywords: ['sports injury', 'acl', 'sprain', 'tendon', 'muscle tear', 'runner'] },
      { roleKey: 'physio_cardiopulm', systemKey: 'physiotherapy', title: 'Cardiopulmonary Rehab', shortTitle: 'Cardiopulm Rehab', subtitle: 'Post-cardiac surgery breathing & stamina recovery', treatsKeywords: ['breathing', 'post cardiac', 'chest physio', 'stamina', 'copd rehab'] },
    ],
  },
];

export const GUIDED_CARE_GOALS = [
  {
    key: 'urgent',
    label: 'Acute / Urgent Illness',
    subtitle: 'Chest pain, high fever, trauma, infections',
    emergencyFirst: true,
    recommendations: [
      { systemKey: 'allopathy', roleKey: 'allopathy_er_specialist', why: 'Mandatory 24/7 route for acute emergencies, trauma, and stabilization.' },
      { systemKey: 'allopathy', roleKey: 'allopathy_general_physician', why: 'Rapid diagnostics and evidence-based acute fever or infection care.' },
    ],
  },
  {
    key: 'chronic_pain',
    label: 'Chronic Pain / Joint Care',
    subtitle: 'Arthritis, neck stiffness, back pain',
    recommendations: [
      { systemKey: 'physiotherapy', roleKey: 'physio_ortho', why: 'Targeted mobility therapy, strengthening, and disc decompression.' },
      { systemKey: 'ayurveda', roleKey: 'ayurveda_panchakarma', why: 'Abhyanga and Panchakarma therapies for chronic stiffness.' },
      { systemKey: 'siddha', roleKey: 'siddha_varmam', why: 'Vital-point Varmam pressure therapy for nerve and neck pain.' },
    ],
  },
  {
    key: 'skin_allergy',
    label: 'Skin / Allergy / Migraine',
    subtitle: 'Eczema, psoriasis, sinus, headaches',
    recommendations: [
      { systemKey: 'homeopathy', roleKey: 'homeopathy_skin_allergy', why: 'Gentle constitutional protocols for eczema, hives & recurring allergies.' },
      { systemKey: 'ayurveda', roleKey: 'ayurveda_shalakya', why: 'Supportive herbal & Nasya protocols for chronic sinus and migraine.' },
      { systemKey: 'allopathy', roleKey: 'allopathy_neurologist', why: 'Clinical evaluation for severe or sudden-onset migraine.' },
    ],
  },
  {
    key: 'digestive_metabolic',
    label: 'Digestive & Metabolic',
    subtitle: 'Acidity, diabetes, thyroid, liver wellness',
    recommendations: [
      { systemKey: 'ayurveda', roleKey: 'ayurveda_kayachikitsa', why: 'Individualized diet, herbal & metabolic lifestyle care.' },
      { systemKey: 'unani', roleKey: 'unani_moalajat', why: 'Traditional Unani internal medicine & dietetics balance.' },
      { systemKey: 'allopathy', roleKey: 'allopathy_general_physician', why: 'Lab monitoring (HbA1c, lipid, thyroid) & prescription management.' },
    ],
  },
  {
    key: 'dental',
    label: 'Dental / Tooth Care',
    subtitle: 'Tooth pain, root canal, braces, gums',
    recommendations: [
      { systemKey: 'dental', roleKey: 'dental_endodontist', why: 'Specialist relief for severe toothache and painless root canals.' },
      { systemKey: 'dental', roleKey: 'dental_orthodontist', why: 'Braces and clear aligners for bite & smile alignment.' },
      { systemKey: 'dental', roleKey: 'dental_general', why: 'Routine dental checkups, fillings & preventive cleaning.' },
    ],
  },
  {
    key: 'rehab',
    label: 'Post-Surgery / Spine Rehab',
    subtitle: 'Slip disc, knee replacement, stroke recovery',
    recommendations: [
      { systemKey: 'physiotherapy', roleKey: 'physio_ortho', why: 'Post-operative gait training & slip-disc rehabilitation.' },
      { systemKey: 'physiotherapy', roleKey: 'physio_neuro', why: 'Stroke mobility, balance & elderly fall prevention.' },
      { systemKey: 'allopathy', roleKey: 'allopathy_ortho_surgeon', why: 'Surgical follow-up and imaging evaluation.' },
    ],
  },
  {
    key: 'stress_sleep',
    label: 'Stress & Sleep',
    subtitle: 'Insomnia, burnout, anxiety, posture',
    recommendations: [
      { systemKey: 'naturopathy', roleKey: 'naturopathy_yoga', why: 'Drug-free breathwork, therapeutic yoga & sleep hygiene.' },
      { systemKey: 'ayurveda', roleKey: 'ayurveda_panchakarma', why: 'Shirodhara and restorative nervous-system routines.' },
      { systemKey: 'homeopathy', roleKey: 'homeopathy_classical', why: 'Constitutional support for recurring stress & insomnia.' },
    ],
  },
  {
    key: 'womens_child',
    label: 'Women’s / Child Care',
    subtitle: 'PCOS, maternity, postnatal, child immunity',
    recommendations: [
      { systemKey: 'allopathy', roleKey: 'allopathy_obgyn', why: 'Clinical maternity, pregnancy & high-risk obstetric care.' },
      { systemKey: 'ayurveda', roleKey: 'ayurveda_prasuti', why: 'Traditional PCOS & postnatal restorative wellness.' },
      { systemKey: 'homeopathy', roleKey: 'homeopathy_pediatric', why: 'Gentle supportive care for recurring childhood sensitivities.' },
    ],
  },
];

export const MULTI_SYSTEM_HOSPITALS_FALLBACK = [
  {
    id: 'hosp_apollo_jubilee_integrated',
    name: 'Apollo Multi-Specialty, Dental & Rehab Wing — Jubilee Hills',
    facilityType: 'Integrated Multi-Specialty Hospital',
    supportedSystems: ['allopathy', 'dental', 'physiotherapy'],
    address: 'Film Nagar Main Road, Jubilee Hills',
    city: 'Hyderabad',
    area: 'Jubilee Hills',
    pinCode: '500033',
    coordinates: { latitude: 17.4156, longitude: 78.4090 },
    phone: '+91 40 2360 7777',
    operatingHours: 'Open 24 Hours',
    isOpen: true,
    emergencyAvailable: true,
    verifiedBadge: true,
    bedSummary: { totalBeds: 190, occupiedBeds: 114, availableBeds: 76, icuAvailable: 12, generalAvailable: 52, emergencyAvailableBeds: 12 },
    facilities: [
      { code: 'emergency', label: 'Emergency Department', available: true },
      { code: 'icu', label: 'ICU', available: true },
      { code: 'dental_wing', label: 'Dental & Oral Surgery', available: true },
      { code: 'rehab_wing', label: 'Physiotherapy & Rehab', available: true },
    ],
  },
  {
    id: 'hosp_ayurveda_siddha_banjara',
    name: 'AyuVeda & Siddha Integrated Hospital — Banjara Hills',
    facilityType: 'Integrated AYUSH Hospital',
    supportedSystems: ['ayurveda', 'siddha', 'naturopathy'],
    address: 'Road No. 12, Banjara Hills',
    city: 'Hyderabad',
    area: 'Banjara Hills',
    pinCode: '500034',
    coordinates: { latitude: 17.4123, longitude: 78.4384 },
    phone: '+91 40 2339 4410',
    operatingHours: '07:30 AM - 08:30 PM',
    isOpen: true,
    emergencyAvailable: false,
    verifiedBadge: true,
    bedSummary: { totalBeds: 36, occupiedBeds: 18, availableBeds: 18, icuAvailable: 0, generalAvailable: 18, emergencyAvailableBeds: 0 },
    facilities: [
      { code: 'panchakarma', label: 'Panchakarma Suites', available: true },
      { code: 'varmam', label: 'Varmam & Thokkanam Unit', available: true },
      { code: 'yoga_hall', label: 'Therapeutic Yoga & Naturopathy', available: true },
    ],
  },
  {
    id: 'hosp_prana_homeopathy_jubilee',
    name: 'Prana Classical Homeopathy & Allergy Centre — Jubilee Hills',
    facilityType: 'Homeopathy Specialty Centre',
    supportedSystems: ['homeopathy'],
    address: 'Road No. 36, Jubilee Hills',
    city: 'Hyderabad',
    area: 'Jubilee Hills',
    pinCode: '500033',
    coordinates: { latitude: 17.4310, longitude: 78.4071 },
    phone: '+91 40 2355 2901',
    operatingHours: '09:00 AM - 07:30 PM',
    isOpen: true,
    emergencyAvailable: false,
    verifiedBadge: true,
    bedSummary: { totalBeds: 4, occupiedBeds: 1, availableBeds: 3, icuAvailable: 0, generalAvailable: 3, emergencyAvailableBeds: 0 },
    facilities: [
      { code: 'allergy_unit', label: 'Skin & Allergy Clinic', available: true },
      { code: 'hom_pharmacy', label: 'Homeopathy Dispensary', available: true },
    ],
  },
  {
    id: 'hosp_nizam_unani_abids',
    name: 'Nizam Unani & Regimenal Medicine Hospital — Abids',
    facilityType: 'Integrated Unani & AYUSH Hospital',
    supportedSystems: ['unani', 'ayurveda'],
    address: 'Tilak Road, Abids',
    city: 'Hyderabad',
    area: 'Abids',
    pinCode: '500001',
    coordinates: { latitude: 17.3895, longitude: 78.4776 },
    phone: '+91 40 2475 8820',
    operatingHours: '08:00 AM - 08:00 PM',
    isOpen: true,
    emergencyAvailable: false,
    verifiedBadge: true,
    bedSummary: { totalBeds: 28, occupiedBeds: 12, availableBeds: 16, icuAvailable: 0, generalAvailable: 16, emergencyAvailableBeds: 0 },
    facilities: [
      { code: 'hijama', label: 'Ilaj-bit-Tadbeer / Hijama Wing', available: true },
      { code: 'unani_pharmacy', label: 'Unani Dispensary', available: true },
    ],
  },
];

export const MULTI_SYSTEM_DOCTORS_FALLBACK = [
  { id: 'doc_hyd_vikram_er', fullName: 'Dr. Vikram Menon', email: 'vikram.menon@healthmate.demo', medicalSystemKey: 'allopathy', roleKey: 'allopathy_er_specialist', specialization: 'ER Specialist', degreeQualification: 'MBBS, MD (Emergency Medicine)', qualifications: 'MBBS, MD (Emergency Medicine)', registrationCouncil: 'NMC — National Medical Commission', registrationNumber: 'TSMC-48219', experienceYears: 12, rating: 4.9, reviewCount: 214, inPersonFee: 900, videoFee: 650, currency: 'INR', languages: ['English', 'Telugu', 'Hindi'], hospitalId: 'hosp_apollo_jubilee_integrated', hospitalName: 'Apollo Multi-Specialty, Dental & Rehab Wing — Jubilee Hills', area: 'Jubilee Hills', city: 'Hyderabad', coordinates: { latitude: 17.4156, longitude: 78.4090 }, consultationTypes: ['In-Person', 'Video'], currentStatus: 'Available', emergencyAvailable: true, roleSummary: 'Acute trauma stabilization, chest pain triage, cardiac & respiratory emergency medicine.', treatsKeywords: ['chest pain', 'heart attack', 'stroke', 'trauma', 'accident', 'severe bleeding', 'shortness of breath', 'emergency', 'seizure', 'unconscious'] },
  { id: 'doc_hyd_ananya_cardio', fullName: 'Dr. Ananya Rao', email: 'ananya.rao@healthmate.demo', medicalSystemKey: 'allopathy', roleKey: 'allopathy_cardiologist', specialization: 'Cardiologist', degreeQualification: 'MBBS, MD, DM (Cardiology)', qualifications: 'MBBS, MD, DM (Cardiology)', registrationCouncil: 'NMC — National Medical Commission', registrationNumber: 'TSMC-41008', experienceYears: 14, rating: 4.9, reviewCount: 318, inPersonFee: 1200, videoFee: 900, currency: 'INR', languages: ['English', 'Telugu', 'Hindi'], hospitalId: 'hosp_apollo_jubilee_integrated', hospitalName: 'Apollo Multi-Specialty, Dental & Rehab Wing — Jubilee Hills', area: 'Jubilee Hills', city: 'Hyderabad', coordinates: { latitude: 17.4156, longitude: 78.4090 }, consultationTypes: ['In-Person', 'Video'], currentStatus: 'Available', emergencyAvailable: true, roleSummary: 'Preventive cardiology, hypertension, cholesterol management & echo diagnostics.', treatsKeywords: ['heart', 'cardiology', 'blood pressure', 'hypertension', 'chest pain', 'palpitations', 'cholesterol', 'ecg'] },
  { id: 'doc_hyd_sneha_obgyn', fullName: 'Dr. Sneha Deshmukh', email: 'sneha.deshmukh@healthmate.demo', medicalSystemKey: 'allopathy', roleKey: 'allopathy_obgyn', specialization: 'OB-GYN', degreeQualification: 'MBBS, MS (Obstetrics & Gynaecology)', qualifications: 'MBBS, MS (Obstetrics & Gynaecology)', registrationCouncil: 'NMC — National Medical Commission', registrationNumber: 'TSMC-50922', experienceYears: 11, rating: 4.8, reviewCount: 276, inPersonFee: 950, videoFee: 700, currency: 'INR', languages: ['English', 'Hindi', 'Telugu'], hospitalId: 'hosp_apollo_jubilee_integrated', hospitalName: 'Apollo Multi-Specialty, Dental & Rehab Wing — Jubilee Hills', area: 'Jubilee Hills', city: 'Hyderabad', coordinates: { latitude: 17.4156, longitude: 78.4090 }, consultationTypes: ['In-Person', 'Video'], currentStatus: 'Available', emergencyAvailable: false, roleSummary: 'High-risk pregnancy, maternity care, PCOS & preventive women’s health.', treatsKeywords: ['pregnancy', 'maternity', 'pcos', 'periods', 'obgyn', 'women', 'fertility'] },
  { id: 'doc_ayu_raghavendra', fullName: 'Vd. Raghavendra Shastri', email: 'raghavendra.ayurveda@healthmate.demo', medicalSystemKey: 'ayurveda', roleKey: 'ayurveda_kayachikitsa', specialization: 'Kayachikitsa (Internal Medicine)', degreeQualification: 'BAMS, MD (Ayurveda — Kayachikitsa)', qualifications: 'BAMS, MD (Ayurveda — Kayachikitsa)', registrationCouncil: 'NCISM', registrationNumber: 'TSAY-11204', experienceYears: 16, rating: 4.9, reviewCount: 192, inPersonFee: 600, videoFee: 450, currency: 'INR', languages: ['Telugu', 'Hindi', 'English'], hospitalId: 'hosp_ayurveda_siddha_banjara', hospitalName: 'AyuVeda & Siddha Integrated Hospital — Banjara Hills', area: 'Banjara Hills', city: 'Hyderabad', coordinates: { latitude: 17.4123, longitude: 78.4384 }, consultationTypes: ['In-Person', 'Video'], currentStatus: 'Available', emergencyAvailable: false, roleSummary: 'Classical Ayurvedic internal medicine for digestion, metabolic health & chronic joint wellness.', treatsKeywords: ['ayurveda', 'kayachikitsa', 'acidity', 'digestion', 'joint pain', 'arthritis', 'diabetes', 'lifestyle', 'immunity'] },
  { id: 'doc_ayu_padmavathi', fullName: 'Dr. Padmavathi Reddy', email: 'padmavathi.panchakarma@healthmate.demo', medicalSystemKey: 'ayurveda', roleKey: 'ayurveda_panchakarma', specialization: 'Panchakarma Specialist', degreeQualification: 'BAMS, MD (Panchakarma)', qualifications: 'BAMS, MD (Panchakarma)', registrationCouncil: 'NCISM', registrationNumber: 'TSAY-14891', experienceYears: 11, rating: 4.8, reviewCount: 154, inPersonFee: 750, videoFee: 500, currency: 'INR', languages: ['Telugu', 'English', 'Hindi'], hospitalId: 'hosp_ayurveda_siddha_banjara', hospitalName: 'AyuVeda & Siddha Integrated Hospital — Banjara Hills', area: 'Banjara Hills', city: 'Hyderabad', coordinates: { latitude: 17.4123, longitude: 78.4384 }, consultationTypes: ['In-Person', 'Video'], currentStatus: 'Available', emergencyAvailable: false, roleSummary: 'Physician-supervised Panchakarma detox, Shirodhara stress therapy & spinal Abhyanga.', treatsKeywords: ['panchakarma', 'detox', 'ayurveda', 'stress', 'insomnia', 'shirodhara', 'joint stiffness', 'back pain'] },
  { id: 'doc_ayu_madhavi', fullName: 'Dr. Madhavi Kulkarni', email: 'madhavi.prasuti@healthmate.demo', medicalSystemKey: 'ayurveda', roleKey: 'ayurveda_prasuti', specialization: 'Prasuti Tantra (Women’s Health)', degreeQualification: 'BAMS, MS (Prasuti & Stri Roga)', qualifications: 'BAMS, MS (Prasuti & Stri Roga)', registrationCouncil: 'NCISM', registrationNumber: 'TSAY-16302', experienceYears: 9, rating: 4.8, reviewCount: 128, inPersonFee: 650, videoFee: 450, currency: 'INR', languages: ['Hindi', 'Telugu', 'English'], hospitalId: 'hosp_nizam_unani_abids', hospitalName: 'Nizam Unani & Regimenal Medicine Hospital — Abids', area: 'Abids', city: 'Hyderabad', coordinates: { latitude: 17.3895, longitude: 78.4776 }, consultationTypes: ['In-Person', 'Video'], currentStatus: 'Available', emergencyAvailable: false, roleSummary: 'Ayurvedic PCOS management, menstrual balance & traditional postnatal care.', treatsKeywords: ['prasuti', 'pcos', 'women', 'postnatal', 'ayurveda', 'hormonal'] },
  { id: 'doc_hom_kavya', fullName: 'Dr. Kavya Iyer', email: 'kavya.homeopathy@healthmate.demo', medicalSystemKey: 'homeopathy', roleKey: 'homeopathy_classical', specialization: 'Classical Homeopath', degreeQualification: 'BHMS, MD (Hom — Repertory)', qualifications: 'BHMS, MD (Hom — Repertory)', registrationCouncil: 'NCH — National Commission for Homoeopathy', registrationNumber: 'NCH-TS-22410', experienceYears: 13, rating: 4.9, reviewCount: 203, inPersonFee: 550, videoFee: 400, currency: 'INR', languages: ['English', 'Telugu', 'Tamil', 'Hindi'], hospitalId: 'hosp_prana_homeopathy_jubilee', hospitalName: 'Prana Classical Homeopathy & Allergy Centre — Jubilee Hills', area: 'Jubilee Hills', city: 'Hyderabad', coordinates: { latitude: 17.4310, longitude: 78.4071 }, consultationTypes: ['In-Person', 'Video'], currentStatus: 'Available', emergencyAvailable: false, roleSummary: 'Individualized constitutional care for migraine, chronic fatigue & respiratory sensitivities.', treatsKeywords: ['homeopathy', 'homoeopathy', 'classical', 'migraine', 'headache', 'chronic', 'constitutional', 'immunity'] },
  { id: 'doc_hom_siddharth', fullName: 'Dr. Siddharth Verma', email: 'siddharth.skin@healthmate.demo', medicalSystemKey: 'homeopathy', roleKey: 'homeopathy_skin_allergy', specialization: 'Skin & Allergy Homeopathy Consultant', degreeQualification: 'BHMS, MD (Hom — Dermatology & Allergy)', qualifications: 'BHMS, MD (Hom — Dermatology & Allergy)', registrationCouncil: 'NCH — National Commission for Homoeopathy', registrationNumber: 'NCH-TS-24915', experienceYears: 8, rating: 4.7, reviewCount: 141, inPersonFee: 500, videoFee: 350, currency: 'INR', languages: ['Hindi', 'English', 'Telugu'], hospitalId: 'hosp_prana_homeopathy_jubilee', hospitalName: 'Prana Classical Homeopathy & Allergy Centre — Jubilee Hills', area: 'Jubilee Hills', city: 'Hyderabad', coordinates: { latitude: 17.4310, longitude: 78.4071 }, consultationTypes: ['In-Person', 'Video'], currentStatus: 'Available', emergencyAvailable: false, roleSummary: 'Gentle homeopathic management for eczema, psoriasis, hives, acne & allergic rhinitis.', treatsKeywords: ['eczema', 'psoriasis', 'allergy', 'skin', 'hives', 'homeopathy', 'acne', 'rhinitis', 'hair fall'] },
  { id: 'doc_una_farhan', fullName: 'Hakim Dr. Farhan Siddiqui', email: 'farhan.unani@healthmate.demo', medicalSystemKey: 'unani', roleKey: 'unani_tadbeer', specialization: 'Ilaj-bit-Tadbeer (Regimenal Therapy)', degreeQualification: 'BUMS, MD (Unani — Ilaj-bit-Tadbeer)', qualifications: 'BUMS, MD (Unani — Ilaj-bit-Tadbeer)', registrationCouncil: 'NCISM', registrationNumber: 'TSUN-08421', experienceYears: 15, rating: 4.8, reviewCount: 167, inPersonFee: 550, videoFee: 400, currency: 'INR', languages: ['Urdu', 'Hindi', 'English', 'Telugu'], hospitalId: 'hosp_nizam_unani_abids', hospitalName: 'Nizam Unani & Regimenal Medicine Hospital — Abids', area: 'Abids', city: 'Hyderabad', coordinates: { latitude: 17.3895, longitude: 78.4776 }, consultationTypes: ['In-Person', 'Video'], currentStatus: 'Available', emergencyAvailable: false, roleSummary: 'Clinical cupping (Hijama), musculoskeletal stiffness relief & metabolic regimenal dietetics.', treatsKeywords: ['unani', 'cupping', 'hijama', 'tadbeer', 'regimenal', 'back pain', 'stiffness', 'metabolic', 'migraine'] },
  { id: 'doc_una_zainab', fullName: 'Dr. Zainab Fatima', email: 'zainab.moalajat@healthmate.demo', medicalSystemKey: 'unani', roleKey: 'unani_moalajat', specialization: 'Moalajat (Internal Medicine)', degreeQualification: 'BUMS, MD (Unani — Moalajat)', qualifications: 'BUMS, MD (Unani — Moalajat)', registrationCouncil: 'NCISM', registrationNumber: 'TSUN-09114', experienceYears: 10, rating: 4.8, reviewCount: 112, inPersonFee: 500, videoFee: 350, currency: 'INR', languages: ['Urdu', 'Hindi', 'English'], hospitalId: 'hosp_nizam_unani_abids', hospitalName: 'Nizam Unani & Regimenal Medicine Hospital — Abids', area: 'Abids', city: 'Hyderabad', coordinates: { latitude: 17.3895, longitude: 78.4776 }, consultationTypes: ['In-Person', 'Video'], currentStatus: 'Available', emergencyAvailable: false, roleSummary: 'Unani internal medicine for liver, digestive balance & women’s hormonal wellness.', treatsKeywords: ['unani', 'moalajat', 'digestion', 'liver', 'pcos', 'metabolic', 'women'] },
  { id: 'doc_sid_karthikeyan', fullName: 'Dr. Karthikeyan Murugan', email: 'karthikeyan.siddha@healthmate.demo', medicalSystemKey: 'siddha', roleKey: 'siddha_varmam', specialization: 'Varmam & Thokkanam (Physical Therapy)', degreeQualification: 'BSMS, MD (Siddha — Varmam)', qualifications: 'BSMS, MD (Siddha — Varmam)', registrationCouncil: 'NCISM', registrationNumber: 'TNSID-06319', experienceYears: 14, rating: 4.9, reviewCount: 148, inPersonFee: 650, videoFee: 450, currency: 'INR', languages: ['Tamil', 'Telugu', 'English'], hospitalId: 'hosp_ayurveda_siddha_banjara', hospitalName: 'AyuVeda & Siddha Integrated Hospital — Banjara Hills', area: 'Banjara Hills', city: 'Hyderabad', coordinates: { latitude: 17.4123, longitude: 78.4384 }, consultationTypes: ['In-Person', 'Video'], currentStatus: 'Available', emergencyAvailable: false, roleSummary: 'Traditional South Indian Varmam pressure therapy for nerve pain, cervical stiffness & joint care.', treatsKeywords: ['siddha', 'varmam', 'thokkanam', 'nerve pain', 'neck pain', 'slip disc', 'sciatica', 'joint pain'] },
  { id: 'doc_nat_divya', fullName: 'Dr. Divya Nandakumar', email: 'divya.naturopathy@healthmate.demo', medicalSystemKey: 'naturopathy', roleKey: 'naturopathy_yoga', specialization: 'Therapeutic Yoga Consultant', degreeQualification: 'BNYS, MD (Yoga & Naturopathy)', qualifications: 'BNYS, MD (Yoga & Naturopathy)', registrationCouncil: 'NCISM / State Boards', registrationNumber: 'BNYS-TS-10288', experienceYears: 9, rating: 4.8, reviewCount: 136, inPersonFee: 600, videoFee: 450, currency: 'INR', languages: ['English', 'Telugu', 'Hindi'], hospitalId: 'hosp_ayurveda_siddha_banjara', hospitalName: 'AyuVeda & Siddha Integrated Hospital — Banjara Hills', area: 'Banjara Hills', city: 'Hyderabad', coordinates: { latitude: 17.4123, longitude: 78.4384 }, consultationTypes: ['In-Person', 'Video'], currentStatus: 'Available', emergencyAvailable: false, roleSummary: 'Drug-free insomnia, stress/sleep recovery, metabolic reversal & posture/spine yoga rehab.', treatsKeywords: ['naturopathy', 'yoga', 'insomnia', 'sleep', 'stress', 'anxiety', 'spine', 'posture', 'metabolic', 'diet'] },
  { id: 'doc_den_arjun', fullName: 'Dr. Arjun Krishnan', email: 'arjun.dental@healthmate.demo', medicalSystemKey: 'dental', roleKey: 'dental_endodontist', specialization: 'Endodontist', degreeQualification: 'BDS, MDS (Endodontics & Conservative Dentistry)', qualifications: 'BDS, MDS (Endodontics & Conservative Dentistry)', registrationCouncil: 'DCI — Dental Council of India', registrationNumber: 'TSDC-19402', experienceYears: 11, rating: 4.9, reviewCount: 265, inPersonFee: 700, videoFee: 450, currency: 'INR', languages: ['English', 'Telugu', 'Hindi'], hospitalId: 'hosp_apollo_jubilee_integrated', hospitalName: 'Apollo Multi-Specialty, Dental & Rehab Wing — Jubilee Hills', area: 'Jubilee Hills', city: 'Hyderabad', coordinates: { latitude: 17.4156, longitude: 78.4090 }, consultationTypes: ['In-Person', 'Video'], currentStatus: 'Available', emergencyAvailable: false, roleSummary: 'Microscopic painless root canal therapy (RCT), severe toothache relief & tooth rescue.', treatsKeywords: ['dental', 'dentist', 'root canal', 'rct', 'toothache', 'tooth pain', 'cavity', 'sensitivity', 'endodontist'] },
  { id: 'doc_den_meera', fullName: 'Dr. Meera Subramanian', email: 'meera.ortho@healthmate.demo', medicalSystemKey: 'dental', roleKey: 'dental_orthodontist', specialization: 'Orthodontist', degreeQualification: 'BDS, MDS (Orthodontics)', qualifications: 'BDS, MDS (Orthodontics)', registrationCouncil: 'DCI — Dental Council of India', registrationNumber: 'TSDC-22119', experienceYears: 8, rating: 4.8, reviewCount: 179, inPersonFee: 650, videoFee: 400, currency: 'INR', languages: ['English', 'Tamil', 'Hindi', 'Telugu'], hospitalId: 'hosp_apollo_jubilee_integrated', hospitalName: 'Apollo Multi-Specialty, Dental & Rehab Wing — Jubilee Hills', area: 'Jubilee Hills', city: 'Hyderabad', coordinates: { latitude: 17.4156, longitude: 78.4090 }, consultationTypes: ['In-Person', 'Video'], currentStatus: 'Available', emergencyAvailable: false, roleSummary: 'Clear aligners, ceramic/metal braces & teen/adult bite alignment planning.', treatsKeywords: ['dental', 'braces', 'aligners', 'invisalign', 'orthodontist', 'teeth', 'smile'] },
  { id: 'doc_phy_deepak', fullName: 'Dr. Deepak Reddy, MPT', email: 'deepak.physio@healthmate.demo', medicalSystemKey: 'physiotherapy', roleKey: 'physio_ortho', specialization: 'Ortho Physiotherapist', degreeQualification: 'BPT, MPT (Orthopaedics)', qualifications: 'BPT, MPT (Orthopaedics)', registrationCouncil: 'NCAHP / IAP', registrationNumber: 'IAP-TS-58112', experienceYears: 10, rating: 4.9, reviewCount: 231, inPersonFee: 750, videoFee: 500, currency: 'INR', languages: ['Telugu', 'English', 'Hindi'], hospitalId: 'hosp_apollo_jubilee_integrated', hospitalName: 'Apollo Multi-Specialty, Dental & Rehab Wing — Jubilee Hills', area: 'Jubilee Hills', city: 'Hyderabad', coordinates: { latitude: 17.4156, longitude: 78.4090 }, consultationTypes: ['In-Person', 'Video'], currentStatus: 'Available', emergencyAvailable: false, roleSummary: 'Slip disc decompression, knee replacement mobility rehab & frozen shoulder recovery.', treatsKeywords: ['physiotherapy', 'physio', 'slip disc', 'sciatica', 'back pain', 'knee', 'post-surgery', 'frozen shoulder', 'mobility'] },
  { id: 'doc_phy_nisha', fullName: 'Dr. Nisha George, MPT', email: 'nisha.neurorehab@healthmate.demo', medicalSystemKey: 'physiotherapy', roleKey: 'physio_neuro', specialization: 'Neuro Rehab Specialist', degreeQualification: 'BPT, MPT (Neurology)', qualifications: 'BPT, MPT (Neurology)', registrationCouncil: 'NCAHP / IAP', registrationNumber: 'IAP-TS-60443', experienceYears: 8, rating: 4.8, reviewCount: 145, inPersonFee: 800, videoFee: 550, currency: 'INR', languages: ['English', 'Hindi', 'Telugu'], hospitalId: 'hosp_apollo_jubilee_integrated', hospitalName: 'Apollo Multi-Specialty, Dental & Rehab Wing — Jubilee Hills', area: 'Jubilee Hills', city: 'Hyderabad', coordinates: { latitude: 17.4156, longitude: 78.4090 }, consultationTypes: ['In-Person', 'Video'], currentStatus: 'Available', emergencyAvailable: false, roleSummary: 'Stroke gait training, elderly fall prevention, balance & neuro-motor rehabilitation.', treatsKeywords: ['neuro rehab', 'physiotherapy', 'physio', 'stroke', 'balance', 'fall prevention', 'gait', 'paralysis'] },
];

export const DEMO_DOCTOR_LOGINS = [
  { systemKey: 'allopathy', label: 'Allopathy Cardio', name: 'Dr. Ananya Rao', email: 'ananya.rao@healthmate.demo', doctorId: 'doc_hyd_ananya_cardio', badge: 'MBBS, MD, DM • NMC' },
  { systemKey: 'ayurveda', label: 'Ayurveda', name: 'Vd. Raghavendra Shastri', email: 'raghavendra.ayurveda@healthmate.demo', doctorId: 'doc_ayu_raghavendra', badge: 'BAMS, MD • NCISM' },
  { systemKey: 'homeopathy', label: 'Homeopathy', name: 'Dr. Kavya Iyer', email: 'kavya.homeopathy@healthmate.demo', doctorId: 'doc_hom_kavya', badge: 'BHMS, MD • NCH' },
  { systemKey: 'unani', label: 'Unani', name: 'Hakim Dr. Farhan Siddiqui', email: 'farhan.unani@healthmate.demo', doctorId: 'doc_una_farhan', badge: 'BUMS, MD • NCISM' },
  { systemKey: 'siddha', label: 'Siddha', name: 'Dr. Karthikeyan Murugan', email: 'karthikeyan.siddha@healthmate.demo', doctorId: 'doc_sid_karthikeyan', badge: 'BSMS, MD • NCISM' },
  { systemKey: 'naturopathy', label: 'Naturopathy', name: 'Dr. Divya Nandakumar', email: 'divya.naturopathy@healthmate.demo', doctorId: 'doc_nat_divya', badge: 'BNYS, MD • NCISM' },
  { systemKey: 'dental', label: 'Dental Endodontist', name: 'Dr. Arjun Krishnan', email: 'arjun.dental@healthmate.demo', doctorId: 'doc_den_arjun', badge: 'BDS, MDS • DCI' },
  { systemKey: 'physiotherapy', label: 'Ortho Physio', name: 'Dr. Deepak Reddy, MPT', email: 'deepak.physio@healthmate.demo', doctorId: 'doc_phy_deepak', badge: 'BPT, MPT • NCAHP' },
];

export const CARE_LANGUAGES_FILTER = ['Any', 'Telugu', 'Hindi', 'English', 'Urdu', 'Tamil'];
export const CARE_SORT_OPTIONS = [
  { key: 'relevance', label: 'Relevance' },
  { key: 'nearest', label: 'Nearest' },
  { key: 'fee_low', label: 'Lowest Fee' },
  { key: 'rating', label: 'Top Rated' },
];

export function getSystemMeta(systemKey) {
  const key = String(systemKey || 'allopathy').toLowerCase();
  return MEDICAL_SYSTEMS_CATALOG.find((s) => s.key === key) || MEDICAL_SYSTEMS_CATALOG[0];
}

export function getRolesForSystem(systemKey) {
  const key = String(systemKey || '').toLowerCase();
  if (!key || key === 'all') return [];
  const sys = MEDICAL_SYSTEMS_CATALOG.find((s) => s.key === key);
  return sys ? sys.roles : [];
}

export function getRoleMeta(roleKey) {
  const rk = String(roleKey || '').toLowerCase();
  for (const sys of MEDICAL_SYSTEMS_CATALOG) {
    const found = sys.roles.find((r) => r.roleKey === rk);
    if (found) return found;
  }
  return null;
}

export function getAllSystemRoles() {
  return MEDICAL_SYSTEMS_CATALOG.flatMap((sys) => sys.roles);
}

export function formatConsultFee(fee, currency = 'INR') {
  const n = Number(fee || 0);
  if (String(currency).toUpperCase() === 'USD') return `$${n}`;
  return `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
}

export function getFallbackDoctorById(doctorId) {
  const raw = MULTI_SYSTEM_DOCTORS_FALLBACK.find((d) => d.id === doctorId);
  if (!raw) return null;
  const sys = getSystemMeta(raw.medicalSystemKey);
  const hosp = MULTI_SYSTEM_HOSPITALS_FALLBACK.find((h) => h.id === raw.hospitalId);
  return {
    ...raw,
    medicalSystemName: sys.shortLabel,
    scopeDisclaimer: sys.scopeDisclaimer,
    category: sys.shortLabel,
    domain: `${sys.shortLabel} · ${sys.councilName.split('—')[0].trim()}`,
    hospitalAddress: hosp ? `${hosp.address}, ${hosp.city} - ${hosp.pinCode}` : `${raw.area}, ${raw.city}`,
    hospitalPhone: hosp?.phone || '+91 40 2360 7777',
    about: raw.roleSummary,
    diseasesTreated: raw.treatsKeywords || [],
    subSpecialties: [raw.specialization, sys.name],
    availabilityStatus: raw.currentStatus === 'Off Duty' ? 'Limited Availability' : 'Available Today',
    nextSlot: { label: 'Today, 10:30 AM', time: '10:30' },
    workingDays: [1, 2, 3, 4, 5, 6],
    slotTemplate: ['09:30', '10:30', '11:30', '14:30', '16:00', '17:30'],
    videoSlotTemplate: ['10:00', '11:00', '15:00', '16:30', '18:00'],
    reviews: [],
  };
}

export function getFallbackHospitalById(hospitalId, userCoords = null) {
  const raw = MULTI_SYSTEM_HOSPITALS_FALLBACK.find((h) => h.id === hospitalId);
  if (!raw) return null;
  const doctors = MULTI_SYSTEM_DOCTORS_FALLBACK.filter((d) => d.hospitalId === raw.id).map((d) =>
    getFallbackDoctorById(d.id)
  );
  return {
    ...raw,
    doctors,
    totalDoctors: doctors.length,
    availableDoctorsCount: doctors.filter((d) => d.currentStatus !== 'Off Duty').length,
    emergencyDoctorsCount: doctors.filter((d) => Boolean(d.emergencyAvailable)).length,
    beds: [
      { category: 'ICU', totalBeds: raw.bedSummary?.icuAvailable || 0, occupiedBeds: 0, availableBeds: raw.bedSummary?.icuAvailable || 0 },
      { category: 'General', totalBeds: raw.bedSummary?.generalAvailable || 0, occupiedBeds: 0, availableBeds: raw.bedSummary?.generalAvailable || 0 },
      { category: 'Emergency', totalBeds: raw.bedSummary?.emergencyAvailableBeds || 0, occupiedBeds: 0, availableBeds: raw.bedSummary?.emergencyAvailableBeds || 0 },
    ],
    equipment: [],
    photos: [],
    distanceKm: userCoords ? haversineKmLocal(userCoords, raw.coordinates) : null,
  };
}

export function detectEmergencyRedFlag(rawQuery) {
  const q = String(rawQuery || '').trim().toLowerCase();
  if (!q) return { triggered: false, matchedKeywords: [], message: '', recommendedAction: null };
  const matched = RED_FLAG_KEYWORDS.filter((kw) => q.includes(kw));
  if (matched.length > 0) {
    return {
      triggered: true,
      matchedKeywords: matched,
      message:
        'Acute emergency symptoms detected. Please use Emergency SOS or proceed immediately to the nearest 24/7 Allopathy ER hospital.',
      recommendedAction: 'EmergencySos',
    };
  }
  return { triggered: false, matchedKeywords: [], message: '', recommendedAction: null };
}

function haversineKmLocal(from, to) {
  if (
    !from ||
    !to ||
    typeof from.latitude !== 'number' ||
    typeof to.latitude !== 'number'
  ) {
    return null;
  }
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(to.latitude - from.latitude);
  const dLon = toRad(to.longitude - from.longitude);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.latitude)) *
      Math.cos(toRad(to.latitude)) *
      Math.sin(dLon / 2) ** 2;
  return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

export function searchCareDirectoryLocal({
  q = '',
  system = 'all',
  role = 'all',
  consultationMode = 'all',
  language = 'Any',
  availableToday = false,
  integratedOnly = false,
  maxFeeInr = null,
  userCoords = DEFAULT_HYD_COORDS,
  sort = 'relevance',
  doctors = MULTI_SYSTEM_DOCTORS_FALLBACK,
  hospitals = MULTI_SYSTEM_HOSPITALS_FALLBACK,
} = {}) {
  const qLow = String(q || '').trim().toLowerCase();
  const sysFilter = String(system || 'all').toLowerCase() === 'all' ? '' : String(system).toLowerCase();
  const roleFilter = String(role || 'all').toLowerCase() === 'all' ? '' : String(role).toLowerCase();
  const langFilter = String(language || 'Any').toLowerCase() === 'any' ? '' : String(language).toLowerCase();
  const modeFilter = String(consultationMode || 'all').toLowerCase();
  const tokens = qLow.split(/\s+/).filter((t) => t.length > 1);
  const emergencyAlert = detectEmergencyRedFlag(qLow);

  const matchedSystemKeys = new Set();
  const matchedSystems = [];
  for (const sys of MEDICAL_SYSTEMS_CATALOG) {
    if (!qLow) {
      if (!sysFilter || sys.key === sysFilter) matchedSystems.push(sys);
      continue;
    }
    const hay = `${sys.key} ${sys.name} ${sys.shortLabel} ${sys.degrees} ${sys.councilName} ${sys.bestSuitedFor} ${sys.keywords.join(' ')}`.toLowerCase();
    if (hay.includes(qLow) || sys.keywords.some((k) => qLow.includes(k)) || (tokens.length && tokens.every((t) => hay.includes(t)))) {
      matchedSystemKeys.add(sys.key);
      matchedSystems.push(sys);
    }
  }

  const matchedRoleKeys = new Set();
  const matchedRoles = [];
  for (const sys of MEDICAL_SYSTEMS_CATALOG) {
    if (sysFilter && sys.key !== sysFilter) continue;
    for (const r of sys.roles) {
      if (!qLow) {
        if (sysFilter) matchedRoles.push(r);
        continue;
      }
      const rhay = `${r.roleKey} ${r.title} ${r.subtitle} ${r.treatsKeywords.join(' ')}`.toLowerCase();
      if (rhay.includes(qLow) || r.treatsKeywords.some((k) => qLow.includes(k)) || (tokens.length && tokens.every((t) => rhay.includes(t)))) {
        matchedRoleKeys.add(r.roleKey);
        matchedSystemKeys.add(sys.key);
        matchedRoles.push(r);
      }
    }
  }

  const scoredDoctors = [];
  for (const raw of doctors) {
    const dSys = String(raw.medicalSystemKey || 'allopathy').toLowerCase();
    const dRole = String(raw.roleKey || '').toLowerCase();
    const sysObj = getSystemMeta(dSys);
    if (sysFilter && dSys !== sysFilter) continue;
    if (roleFilter && !(dRole === roleFilter || dRole.endsWith(`_${roleFilter}`))) continue;
    if (modeFilter === 'video' && !(raw.consultationTypes || []).includes('Video')) continue;
    if ((modeFilter === 'in_person' || modeFilter === 'in-person') && !(raw.consultationTypes || []).includes('In-Person')) continue;
    if (langFilter && !(raw.languages || []).some((l) => String(l).toLowerCase().includes(langFilter))) continue;
    if (availableToday && raw.currentStatus === 'Off Duty') continue;
    const effFee =
      modeFilter === 'video'
        ? raw.videoFee
        : modeFilter === 'in_person' || modeFilter === 'in-person'
          ? raw.inPersonFee
          : Math.min(raw.inPersonFee ?? 0, raw.videoFee ?? 0);
    if (maxFeeInr != null && effFee > maxFeeInr) continue;

    let score = 0;
    if (qLow) {
      const treats = (raw.treatsKeywords || []).map((k) => String(k).toLowerCase());
      const specLow = `${raw.specialization || ''} ${dRole}`.toLowerCase();
      const sysHay = `${sysObj.name} ${sysObj.shortLabel} ${dSys}`.toLowerCase();
      const degName = `${raw.fullName || ''} ${raw.degreeQualification || ''} ${raw.qualifications || ''}`.toLowerCase();
      const hospSum = `${raw.hospitalName || ''} ${raw.roleSummary || ''} ${raw.about || ''}`.toLowerCase();
      if (treats.some((k) => qLow.includes(k) || k.includes(qLow))) score += 40;
      if (specLow.includes(qLow) || (dRole && matchedRoleKeys.has(dRole))) score += 35;
      if (sysHay.includes(qLow) || (matchedSystemKeys.has(dSys) && (sysHay.includes(qLow) || score === 0))) score += 25;
      if (degName.includes(qLow)) score += 20;
      if (hospSum.includes(qLow)) score += 12;
      if (tokens.length) {
        const combined = `${treats.join(' ')} ${specLow} ${sysHay} ${degName} ${hospSum}`;
        if (tokens.every((t) => combined.includes(t))) score += 15;
      }
      if (emergencyAlert.triggered && dSys === 'allopathy' && raw.emergencyAvailable) score += 50;
      if (score === 0) continue;
    } else {
      score = 1;
    }

    scoredDoctors.push({
      ...raw,
      medicalSystemKey: dSys,
      medicalSystemName: sysObj.shortLabel,
      scopeDisclaimer: sysObj.scopeDisclaimer,
      distanceKm: haversineKmLocal(userCoords, raw.coordinates),
      effectiveFee: effFee,
      relevanceScore: score,
    });
  }

  if (sort === 'nearest') {
    scoredDoctors.sort((a, b) => (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999) || (b.rating || 0) - (a.rating || 0));
  } else if (sort === 'fee_low') {
    scoredDoctors.sort((a, b) => (a.effectiveFee ?? 0) - (b.effectiveFee ?? 0) || (b.rating || 0) - (a.rating || 0));
  } else if (sort === 'rating') {
    scoredDoctors.sort((a, b) => (b.rating || 0) - (a.rating || 0) || (b.reviewCount || 0) - (a.reviewCount || 0));
  } else {
    scoredDoctors.sort((a, b) => (b.relevanceScore || 0) - (a.relevanceScore || 0) || (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999));
  }

  const targetSystems = emergencyAlert.triggered
    ? new Set(['allopathy'])
    : sysFilter
      ? new Set([sysFilter])
      : matchedSystemKeys;

  const nearestHospitals = hospitals
    .map((h) => ({
      ...h,
      supportedSystems: Array.isArray(h.supportedSystems) && h.supportedSystems.length ? h.supportedSystems : ['allopathy'],
      distanceKm: haversineKmLocal(userCoords, h.coordinates) ?? h.distanceKm ?? null,
    }))
    .filter((h) => {
      if (integratedOnly && h.supportedSystems.length < 2) return false;
      if (emergencyAlert.triggered && !(h.emergencyAvailable && h.supportedSystems.includes('allopathy'))) return false;
      if (targetSystems.size > 0 && !h.supportedSystems.some((s) => targetSystems.has(s))) {
        if (!(qLow && `${h.name} ${h.area || ''} ${h.facilityType || ''}`.toLowerCase().includes(qLow))) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => {
      if (emergencyAlert.triggered) {
        const erDiff = (b.emergencyAvailable ? 1 : 0) - (a.emergencyAvailable ? 1 : 0);
        if (erDiff !== 0) return erDiff;
      }
      return (a.distanceKm ?? 99999) - (b.distanceKm ?? 99999);
    });

  return {
    emergencyAlert,
    matchedSystems,
    matchedRoles,
    doctors: scoredDoctors,
    nearestHospitals,
    totalDoctors: scoredDoctors.length,
    totalHospitals: nearestHospitals.length,
  };
}
