import { isRemoteEnabled } from './apiClient';
import { STORAGE_KEYS, storageService } from './storageService';
import { addDays, calculateAge, pad2, toLocalDateString } from '../utils/dateUtils';
import { notificationService } from './notificationService';
import { familyService } from './familyService';
import { DEMO_CREDENTIALS } from '../constants/demoData';

function getUpcomingVideoTimeToday() {
  const target = new Date(Date.now() + 15 * 60 * 1000);
  // If near midnight, keep at 23:45 today so date remains todayStr
  if (target.getDate() !== new Date().getDate()) {
    return '23:45';
  }
  return `${pad2(target.getHours())}:${pad2(target.getMinutes())}`;
}

export function buildSampleHospitals() {
  return [
    {
      id: 'hosp_st_jude',
      name: 'St. Jude Medical Center',
      address: '210 Caregivers Blvd, Downtown',
      city: 'Springfield',
      area: 'Downtown',
      pinCode: '62701',
      phone: '+1 (555) 401-2200',
      email: 'care@stjude.mediconnect.local',
      description:
        '24/7 multi-specialty hospital with emergency trauma bay, cardiac ICU, and endocrine center.',
      operatingHours: 'Open 24 Hours',
      isOpen: true,
      emergencyAvailable: true,
      coordinates: { latitude: 39.799, longitude: -89.644 },
      photos: [],
      facilities: [
        { code: 'emergency', label: 'Emergency Department', available: true },
        { code: 'icu', label: 'ICU', available: true },
        { code: 'wards', label: 'General Wards', available: true },
        { code: 'ot', label: 'Operation Theatres', available: true },
        { code: 'pharmacy', label: 'Pharmacy', available: true },
        { code: 'lab', label: 'Laboratory', available: true },
        { code: 'radiology', label: 'Radiology', available: true },
        { code: 'ambulance', label: 'Ambulance Services', available: true },
        { code: 'blood_bank', label: 'Blood Bank', available: true },
      ],
      beds: [
        { category: 'ICU', totalBeds: 24, occupiedBeds: 18, availableBeds: 6 },
        { category: 'General', totalBeds: 120, occupiedBeds: 86, availableBeds: 34 },
        { category: 'Emergency', totalBeds: 18, occupiedBeds: 10, availableBeds: 8 },
      ],
      equipment: [
        { id: 'eq_1', name: 'Ventilator ICU-X9', category: 'Life Support', totalQuantity: 16, availableQuantity: 11, status: 'Operational' },
        { id: 'eq_2', name: 'CT Scanner 128-Slice', category: 'Radiology', totalQuantity: 2, availableQuantity: 2, status: 'Operational' },
      ],
      isSample: true,
    },
    {
      id: 'hosp_heartcare',
      name: 'HeartCare Clinic Downtown',
      address: '84 Cardiac Way, Suite 400, Midtown',
      city: 'Springfield',
      area: 'Midtown',
      pinCode: '62702',
      phone: '+1 (555) 409-8811',
      email: 'desk@heartcare.mediconnect.local',
      description: 'Specialized cardiology center with emergency cardiac stabilization and ICU.',
      operatingHours: 'Open 24 Hours',
      isOpen: true,
      emergencyAvailable: true,
      coordinates: { latitude: 39.805, longitude: -89.652 },
      photos: [],
      facilities: [
        { code: 'emergency', label: 'Emergency Department', available: true },
        { code: 'icu', label: 'ICU', available: true },
        { code: 'wards', label: 'General Wards', available: true },
        { code: 'pharmacy', label: 'Pharmacy', available: true },
        { code: 'lab', label: 'Laboratory', available: true },
        { code: 'ambulance', label: 'Ambulance Services', available: true },
      ],
      beds: [
        { category: 'ICU', totalBeds: 14, occupiedBeds: 9, availableBeds: 5 },
        { category: 'General', totalBeds: 48, occupiedBeds: 30, availableBeds: 18 },
        { category: 'Emergency', totalBeds: 10, occupiedBeds: 5, availableBeds: 5 },
      ],
      equipment: [
        { id: 'eq_3', name: '12-Lead Digital ECG', category: 'Cardiology', totalQuantity: 10, availableQuantity: 8, status: 'Operational' },
      ],
      isSample: true,
    },
    {
      id: 'hosp_clearview',
      name: 'ClearView Eye & Neuro Institute',
      address: '512 Oakridge Ave, Westside',
      city: 'Springfield',
      area: 'Westside',
      pinCode: '62704',
      phone: '+1 (555) 412-6670',
      email: 'contact@clearview.mediconnect.local',
      description: 'Ophthalmology, retinal imaging, and outpatient neurology clinic.',
      operatingHours: '08:00 AM - 09:00 PM',
      isOpen: true,
      emergencyAvailable: false,
      coordinates: { latitude: 39.788, longitude: -89.671 },
      photos: [],
      facilities: [
        { code: 'wards', label: 'General Wards', available: true },
        { code: 'ot', label: 'Operation Theatres', available: true },
        { code: 'pharmacy', label: 'Pharmacy', available: true },
        { code: 'lab', label: 'Laboratory', available: true },
        { code: 'radiology', label: 'Radiology', available: true },
      ],
      beds: [
        { category: 'ICU', totalBeds: 4, occupiedBeds: 3, availableBeds: 1 },
        { category: 'General', totalBeds: 32, occupiedBeds: 20, availableBeds: 12 },
        { category: 'Emergency', totalBeds: 4, occupiedBeds: 4, availableBeds: 0 },
      ],
      equipment: [
        { id: 'eq_4', name: 'MRI 3T Neuro Scanner', category: 'Radiology', totalQuantity: 1, availableQuantity: 1, status: 'Operational' },
      ],
      isSample: true,
    },
    {
      id: 'hosp_vitalis',
      name: 'Vitalis Multi-Specialty Hospital',
      address: '1045 Eastgate Parkway, Eastgate',
      city: 'Springfield',
      area: 'Eastgate',
      pinCode: '62703',
      phone: '+1 (555) 488-1900',
      email: 'dispatch@vitalis.mediconnect.local',
      description: 'Regional trauma, orthopedic, pulmonary, and emergency surgical hospital with blood bank.',
      operatingHours: 'Open 24 Hours',
      isOpen: true,
      emergencyAvailable: true,
      coordinates: { latitude: 39.814, longitude: -89.612 },
      photos: [],
      facilities: [
        { code: 'emergency', label: 'Emergency Department', available: true },
        { code: 'icu', label: 'ICU', available: true },
        { code: 'wards', label: 'General Wards', available: true },
        { code: 'ot', label: 'Operation Theatres', available: true },
        { code: 'pharmacy', label: 'Pharmacy', available: true },
        { code: 'lab', label: 'Laboratory', available: true },
        { code: 'radiology', label: 'Radiology', available: true },
        { code: 'ambulance', label: 'Ambulance Services', available: true },
        { code: 'blood_bank', label: 'Blood Bank', available: true },
      ],
      beds: [
        { category: 'ICU', totalBeds: 20, occupiedBeds: 12, availableBeds: 8 },
        { category: 'General', totalBeds: 96, occupiedBeds: 62, availableBeds: 34 },
        { category: 'Emergency', totalBeds: 16, occupiedBeds: 7, availableBeds: 9 },
      ],
      equipment: [
        { id: 'eq_5', name: 'Trauma Ventilator', category: 'Life Support', totalQuantity: 12, availableQuantity: 9, status: 'Operational' },
      ],
      isSample: true,
    },
    {
      id: 'hosp_meadowbrook',
      name: 'Meadowbrook Skin & Wellness Clinic',
      address: '37 Maple Terrace, Northpark',
      city: 'Springfield',
      area: 'Northpark',
      pinCode: '62707',
      phone: '+1 (555) 477-3020',
      email: 'hello@meadowbrook.mediconnect.local',
      description: 'Dermatology, pediatrics, and outpatient wellness clinic.',
      operatingHours: '09:00 AM - 07:00 PM',
      isOpen: true,
      emergencyAvailable: false,
      coordinates: { latitude: 39.826, longitude: -89.649 },
      photos: [],
      facilities: [
        { code: 'pharmacy', label: 'Pharmacy', available: true },
        { code: 'lab', label: 'Laboratory', available: true },
      ],
      beds: [
        { category: 'ICU', totalBeds: 0, occupiedBeds: 0, availableBeds: 0 },
        { category: 'General', totalBeds: 12, occupiedBeds: 6, availableBeds: 6 },
        { category: 'Emergency', totalBeds: 0, occupiedBeds: 0, availableBeds: 0 },
      ],
      equipment: [],
      isSample: true,
    },
  ];
}

export function buildSampleDoctors() {
  return [
    {
      id: 'doc_helena_carter',
      fullName: 'Dr. Helena Carter',
      photoUrl: null,
      avatarTone: '#087F73',
      qualifications: 'MD, FACP, MBBS',
      registrationNumber: 'IL-MED-482910',
      registrationCouncil: 'State Medical Board of Illinois',
      experienceYears: 16,
      specialization: 'Endocrinology & Diabetes',
      subSpecialties: ['Internal Medicine', 'Metabolic Care', 'Geriatric Chronic Care'],
      diseasesTreated: [
        'Diabetes',
        'Type 2 Diabetes',
        'Thyroid Disorders',
        'Hypertension',
        'Metabolic Syndrome',
        'Prediabetes',
      ],
      symptomsHandled: [
        'High blood sugar',
        'Fatigue',
        'Frequent urination',
        'Excessive thirst',
        'Unexplained weight change',
        'Dizziness',
      ],
      about:
        'Dr. Helena Carter is a board-certified internist and diabetes specialist with 16 years of clinical experience managing Type 2 diabetes, thyroid disorders, and hypertension with compassionate, evidence-based care plans.',
      languages: ['English', 'Spanish'],
      hospitalId: 'hosp_st_jude',
      hospitalName: 'St. Jude Medical Center',
      hospitalAddress: '210 Caregivers Blvd, Downtown, Springfield',
      hospitalPhone: '+1 (555) 401-2200',
      city: 'Springfield',
      area: 'Downtown',
      coordinates: { latitude: 39.799, longitude: -89.644 },
      defaultDistanceKm: 1.8,
      inPersonFee: 95,
      videoFee: 75,
      currency: 'USD',
      rating: 4.9,
      reviewCount: 248,
      consultationTypes: ['In-Person', 'Video'],
      workingDays: [0, 1, 2, 3, 4, 5, 6],
      slotTemplate: ['09:00', '10:00', '10:30', '11:30', '14:00', '15:30', '16:30'],
      videoSlotTemplate: ['09:30', '10:30', '12:00', '15:00', '16:30', '18:00'],
      unavailableDates: [],
      reviews: [
        {
          id: 'rev_hc_1',
          patientName: 'Margaret L.',
          rating: 5,
          date: '2 weeks ago',
          comment: 'Takes time to explain HbA1c trends and adjusts medication gently.',
        },
        {
          id: 'rev_hc_2',
          patientName: 'Robert K.',
          rating: 5,
          date: '1 month ago',
          comment: 'Prompt video follow-ups and clear written instructions.',
        },
      ],
      isSample: true,
    },
    {
      id: 'doc_marcus_patel',
      fullName: 'Dr. Marcus Patel',
      photoUrl: null,
      avatarTone: '#142B4A',
      qualifications: 'MD, FACC, DM (Cardiology)',
      registrationNumber: 'IL-MED-391044',
      registrationCouncil: 'American Board of Internal Medicine',
      experienceYears: 19,
      specialization: 'Cardiologist',
      subSpecialties: ['Preventive Cardiology', 'Lipidology', 'Heart Failure Care'],
      diseasesTreated: [
        'Heart Disease',
        'Coronary Artery Disease',
        'Hypertension',
        'High Cholesterol',
        'Arrhythmia',
      ],
      symptomsHandled: [
        'Chest pain',
        'Shortness of breath',
        'Palpitations',
        'High blood pressure',
        'Swelling in legs',
      ],
      about:
        'Dr. Marcus Patel leads preventive cardiac care at HeartCare Clinic Downtown, focusing on hypertension control, cholesterol management, non-invasive diagnostics, and long-term heart wellness.',
      languages: ['English', 'Hindi', 'Gujarati'],
      hospitalId: 'hosp_heartcare',
      hospitalName: 'HeartCare Clinic Downtown',
      hospitalAddress: '84 Cardiac Way, Suite 400, Midtown, Springfield',
      hospitalPhone: '+1 (555) 409-8811',
      city: 'Springfield',
      area: 'Midtown',
      coordinates: { latitude: 39.805, longitude: -89.652 },
      defaultDistanceKm: 2.6,
      inPersonFee: 130,
      videoFee: 110,
      currency: 'USD',
      rating: 4.8,
      reviewCount: 312,
      consultationTypes: ['In-Person', 'Video'],
      workingDays: [0, 1, 2, 3, 4, 5, 6],
      slotTemplate: ['09:30', '11:00', '13:30', '15:00', '16:30', '17:30'],
      videoSlotTemplate: ['10:00', '12:30', '15:00', '17:00', '18:30'],
      unavailableDates: [],
      reviews: [
        {
          id: 'rev_mp_1',
          patientName: 'Arthur B.',
          rating: 5,
          date: '1 week ago',
          comment: 'Very reassuring during my ECG review and blood pressure adjustment.',
        },
        {
          id: 'rev_mp_2',
          patientName: 'Sonia D.',
          rating: 4.7,
          date: '3 weeks ago',
          comment: 'Thorough and practical lifestyle recommendations.',
        },
      ],
      isSample: true,
    },
    {
      id: 'doc_elena_rostova',
      fullName: 'Dr. Elena Rostova',
      photoUrl: null,
      avatarTone: '#0E6B61',
      qualifications: 'MD, PhD, FAAN',
      registrationNumber: 'IL-MED-519823',
      registrationCouncil: 'State Medical Board of Illinois',
      experienceYears: 14,
      specialization: 'Neurologist',
      subSpecialties: ['Headache & Migraine', 'Stroke Prevention', 'Neuropathy'],
      diseasesTreated: [
        'Migraine',
        'Chronic Headache',
        'Diabetic Neuropathy',
        'Epilepsy',
        'Vertigo',
      ],
      symptomsHandled: [
        'Severe headache',
        'Migraine aura',
        'Numbness or tingling',
        'Dizziness',
        'Memory lapses',
        'Blurred vision',
      ],
      about:
        'Dr. Elena Rostova specializes in migraine management, peripheral neuropathy, and preventive neurology, combining diagnostic precision with accessible telehealth follow-ups.',
      languages: ['English', 'Russian'],
      hospitalId: 'hosp_clearview',
      hospitalName: 'ClearView Eye & Neuro Institute',
      hospitalAddress: '512 Oakridge Ave, Westside, Springfield',
      hospitalPhone: '+1 (555) 412-6670',
      city: 'Springfield',
      area: 'Westside',
      coordinates: { latitude: 39.788, longitude: -89.671 },
      defaultDistanceKm: 4.1,
      inPersonFee: 140,
      videoFee: 115,
      currency: 'USD',
      rating: 4.9,
      reviewCount: 189,
      consultationTypes: ['In-Person', 'Video'],
      workingDays: [1, 2, 3, 4, 5, 6],
      slotTemplate: ['09:00', '10:30', '12:00', '14:30', '16:00'],
      videoSlotTemplate: ['09:30', '11:30', '14:00', '16:30', '18:00'],
      unavailableDates: [],
      reviews: [
        {
          id: 'rev_er_1',
          patientName: 'Claire H.',
          rating: 5,
          date: '5 days ago',
          comment: 'Finally got my chronic migraines under control after one structured plan.',
        },
      ],
      isSample: true,
    },
    {
      id: 'doc_priya_nair',
      fullName: 'Dr. Priya Nair',
      photoUrl: null,
      avatarTone: '#203247',
      qualifications: 'MD, FAAD, MBBS',
      registrationNumber: 'IL-MED-642190',
      registrationCouncil: 'American Board of Dermatology',
      experienceYears: 11,
      specialization: 'Dermatologist',
      subSpecialties: ['Medical Dermatology', 'Eczema & Psoriasis', 'Teledermatology'],
      diseasesTreated: [
        'Eczema',
        'Psoriasis',
        'Acne',
        'Fungal Skin Infections',
        'Allergic Dermatitis',
      ],
      symptomsHandled: [
        'Skin rash',
        'Itching',
        'Dry scaly skin',
        'Hives',
        'Hair loss',
        'Skin redness',
      ],
      about:
        'Dr. Priya Nair treats acute and chronic dermatological conditions for patients of all ages, offering both clinic procedures and convenient video skin evaluations.',
      languages: ['English', 'Malayalam', 'Hindi'],
      hospitalId: 'hosp_meadowbrook',
      hospitalName: 'Meadowbrook Skin & Wellness Clinic',
      hospitalAddress: '37 Maple Terrace, Northpark, Springfield',
      hospitalPhone: '+1 (555) 477-3020',
      city: 'Springfield',
      area: 'Northpark',
      coordinates: { latitude: 39.826, longitude: -89.649 },
      defaultDistanceKm: 3.4,
      inPersonFee: 85,
      videoFee: 65,
      currency: 'USD',
      rating: 4.8,
      reviewCount: 215,
      consultationTypes: ['In-Person', 'Video'],
      workingDays: [0, 1, 2, 3, 4, 5, 6],
      slotTemplate: ['10:00', '11:00', '13:00', '15:00', '16:30', '17:30'],
      videoSlotTemplate: ['09:00', '10:30', '12:30', '14:30', '17:00', '18:30'],
      unavailableDates: [],
      reviews: [
        {
          id: 'rev_pn_1',
          patientName: 'Daniel W.',
          rating: 5,
          date: '10 days ago',
          comment: 'Video consult was super easy and cleared up my skin flare-up in days.',
        },
      ],
      isSample: true,
    },
    {
      id: 'doc_clara_gomez',
      fullName: 'Dr. Clara Gomez',
      photoUrl: null,
      avatarTone: '#0B5E55',
      qualifications: 'MD, ABO',
      registrationNumber: 'IL-MED-448102',
      registrationCouncil: 'American Board of Ophthalmology',
      experienceYears: 13,
      specialization: 'Ophthalmologist',
      subSpecialties: ['Diabetic Retinopathy', 'Cataract Evaluation', 'Glaucoma'],
      diseasesTreated: [
        'Diabetic Retinopathy',
        'Glaucoma',
        'Cataracts',
        'Dry Eye Syndrome',
        'Macular Degeneration',
      ],
      symptomsHandled: [
        'Blurred vision',
        'Eye strain',
        'Dry itchy eyes',
        'Floaters',
        'Sensitivity to light',
      ],
      about:
        'Dr. Clara Gomez provides comprehensive medical eye care with a focus on diabetic eye screening, glaucoma monitoring, and senior vision preservation.',
      languages: ['English', 'Spanish'],
      hospitalId: 'hosp_clearview',
      hospitalName: 'ClearView Eye & Neuro Institute',
      hospitalAddress: '512 Oakridge Ave, Westside, Springfield',
      hospitalPhone: '+1 (555) 412-6670',
      city: 'Springfield',
      area: 'Westside',
      coordinates: { latitude: 39.788, longitude: -89.671 },
      defaultDistanceKm: 4.1,
      inPersonFee: 105,
      videoFee: null,
      currency: 'USD',
      rating: 4.7,
      reviewCount: 164,
      consultationTypes: ['In-Person'],
      workingDays: [1, 2, 3, 4, 5],
      slotTemplate: ['09:00', '10:15', '11:30', '14:00', '15:30'],
      videoSlotTemplate: [],
      unavailableDates: [],
      reviews: [
        {
          id: 'rev_cg_1',
          patientName: 'Eleanor V.',
          rating: 5,
          date: '1 month ago',
          comment: 'Gentle, patient, and thorough during retinal exams.',
        },
      ],
      isSample: true,
    },
    {
      id: 'doc_samuel_okoro',
      fullName: 'Dr. Samuel Okoro',
      photoUrl: null,
      avatarTone: '#1E3A5F',
      qualifications: 'MD, FCCP, MBBS',
      registrationNumber: 'IL-MED-580312',
      registrationCouncil: 'State Medical Board of Illinois',
      experienceYears: 17,
      specialization: 'Pulmonologist',
      subSpecialties: ['Asthma & COPD', 'Sleep Apnea', 'Post-Infection Respiratory Care'],
      diseasesTreated: [
        'Asthma',
        'COPD',
        'Bronchitis',
        'Sleep Apnea',
        'Respiratory Infections',
      ],
      symptomsHandled: [
        'Persistent cough',
        'Wheezing',
        'Shortness of breath',
        'Chest tightness',
        'Snoring and daytime fatigue',
      ],
      about:
        'Dr. Samuel Okoro treats chronic respiratory conditions including asthma, COPD, and seasonal bronchitis, offering spirometry clinic evaluations and telehealth inhaler reviews.',
      languages: ['English', 'French'],
      hospitalId: 'hosp_vitalis',
      hospitalName: 'Vitalis Multi-Specialty Hospital',
      hospitalAddress: '1045 Eastgate Parkway, Eastgate, Springfield',
      hospitalPhone: '+1 (555) 488-1900',
      city: 'Springfield',
      area: 'Eastgate',
      coordinates: { latitude: 39.814, longitude: -89.612 },
      defaultDistanceKm: 5.2,
      inPersonFee: 115,
      videoFee: 90,
      currency: 'USD',
      rating: 4.8,
      reviewCount: 142,
      consultationTypes: ['In-Person', 'Video'],
      workingDays: [1, 2, 3, 4, 5, 6],
      slotTemplate: ['09:00', '10:30', '13:00', '14:30', '16:00'],
      videoSlotTemplate: ['11:00', '13:30', '16:00', '17:30'],
      unavailableDates: [],
      reviews: [
        {
          id: 'rev_so_1',
          patientName: 'Thomas P.',
          rating: 4.8,
          date: '3 weeks ago',
          comment: 'Clear asthma action plan and very responsive.',
        },
      ],
      isSample: true,
    },
    {
      id: 'doc_david_chen',
      fullName: 'Dr. David Chen',
      photoUrl: null,
      avatarTone: '#2B5B6C',
      qualifications: 'MD, FAAOS',
      registrationNumber: 'IL-MED-307419',
      registrationCouncil: 'American Board of Orthopaedic Surgery',
      experienceYears: 21,
      specialization: 'Orthopedist',
      subSpecialties: ['Joint & Knee Care', 'Arthritis Management', 'Sports Medicine'],
      diseasesTreated: [
        'Osteoarthritis',
        'Back Pain',
        'Joint Pain',
        'Sciatica',
        'Osteoporosis',
      ],
      symptomsHandled: [
        'Knee pain',
        'Lower back pain',
        'Joint stiffness',
        'Shoulder pain',
        'Difficulty walking',
      ],
      about:
        'Dr. David Chen specializes in non-surgical arthritis management, mobility preservation, and orthopedic rehabilitation for adults and seniors.',
      languages: ['English', 'Mandarin'],
      hospitalId: 'hosp_vitalis',
      hospitalName: 'Vitalis Multi-Specialty Hospital',
      hospitalAddress: '1045 Eastgate Parkway, Eastgate, Springfield',
      hospitalPhone: '+1 (555) 488-1900',
      city: 'Springfield',
      area: 'Eastgate',
      coordinates: { latitude: 39.814, longitude: -89.612 },
      defaultDistanceKm: 5.2,
      inPersonFee: 120,
      videoFee: 85,
      currency: 'USD',
      rating: 4.6,
      reviewCount: 276,
      consultationTypes: ['In-Person', 'Video'],
      workingDays: [1, 2, 3, 4, 5],
      slotTemplate: ['09:30', '11:00', '14:00', '15:30', '17:00'],
      videoSlotTemplate: ['12:00', '16:30', '17:30'],
      unavailableDates: [],
      reviews: [
        {
          id: 'rev_dc_1',
          patientName: 'Patricia M.',
          rating: 4.6,
          date: '2 months ago',
          comment: 'Helped relieve my knee osteoarthritis without rushing into surgery.',
        },
      ],
      isSample: true,
    },
    {
      id: 'doc_amara_vance',
      fullName: 'Dr. Amara Brooks',
      photoUrl: null,
      avatarTone: '#087F73',
      qualifications: 'MD, MPH',
      registrationNumber: 'IL-MED-710294',
      registrationCouncil: 'American Board of Family Medicine',
      experienceYears: 9,
      specialization: 'General Physician',
      subSpecialties: ['Primary Care', 'Telehealth Triage', 'Preventive Checkups'],
      diseasesTreated: [
        'Seasonal Flu',
        'Fever',
        'Hypertension',
        'Diabetes',
        'Urinary Tract Infection',
      ],
      symptomsHandled: [
        'Fever',
        'Sore throat',
        'Body ache',
        'Stomach upset',
        'Fatigue',
        'Cough and cold',
      ],
      about:
        'Dr. Amara Brooks offers accessible primary care and rapid video consultations for acute symptoms, routine lab reviews, and prescription renewals.',
      languages: ['English'],
      hospitalId: 'hosp_st_jude',
      hospitalName: 'St. Jude Medical Center',
      hospitalAddress: '210 Caregivers Blvd, Downtown, Springfield',
      hospitalPhone: '+1 (555) 401-2200',
      city: 'Springfield',
      area: 'Downtown',
      coordinates: { latitude: 39.799, longitude: -89.644 },
      defaultDistanceKm: 1.8,
      inPersonFee: 60,
      videoFee: 45,
      currency: 'USD',
      rating: 4.9,
      reviewCount: 340,
      consultationTypes: ['In-Person', 'Video'],
      workingDays: [0, 1, 2, 3, 4, 5, 6],
      slotTemplate: ['08:30', '09:30', '10:30', '11:30', '14:00', '15:00', '16:30', '18:00'],
      videoSlotTemplate: ['08:30', '10:00', '11:30', '13:30', '15:00', '17:00', '19:00'],
      unavailableDates: [],
      reviews: [
        {
          id: 'rev_ab_1',
          patientName: 'Kevin S.',
          rating: 5,
          date: '3 days ago',
          comment: 'Fastest and kindest video check-in when I had a high fever.',
        },
      ],
      isSample: true,
    },
  ];
}

/**
 * Ensures demo doctor/hospital catalog and appointment metadata are seeded in LOCAL mode.
 * Safe to run even if an older app install already set STORAGE_KEYS.INITIALIZED.
 */
export async function ensureDoctorCatalogSeeded() {
  if (isRemoteEnabled()) return false;

  const seeded = await storageService.getItem(STORAGE_KEYS.DOCTORS_SEEDED, false);
  const existingDoctors = await storageService.getItem(STORAGE_KEYS.DOCTORS, []);

  if (!seeded || !Array.isArray(existingDoctors) || existingDoctors.length === 0) {
    await storageService.setItem(STORAGE_KEYS.HOSPITALS, buildSampleHospitals());
    await storageService.setItem(STORAGE_KEYS.DOCTORS, buildSampleDoctors());
    await storageService.setItem(STORAGE_KEYS.DOCTORS_SEEDED, true);
  } else {
    // Upgrade legacy hospital records that predate beds / emergencyAvailable fields
    const existingHospitals = await storageService.getItem(STORAGE_KEYS.HOSPITALS, []);
    const needsHospitalUpgrade =
      !Array.isArray(existingHospitals) ||
      existingHospitals.length === 0 ||
      existingHospitals.some((h) => !Array.isArray(h.beds));
    if (needsHospitalUpgrade) {
      await storageService.setItem(STORAGE_KEYS.HOSPITALS, buildSampleHospitals());
    }
  }

  // Upgrade any legacy appointments that predate consultationType / doctorId / bookingCode
  const existingAppts = await storageService.getItem(STORAGE_KEYS.APPOINTMENTS, []);
  if (Array.isArray(existingAppts) && existingAppts.length > 0) {
    const needsUpgrade = existingAppts.some((a) => !a.consultationType || !a.bookingCode);
    if (needsUpgrade) {
      const todayStr = toLocalDateString(new Date());
      const upgraded = existingAppts.map((a, idx) => {
        if (a.consultationType && a.bookingCode) return a;
        const isCarter = (a.doctorName || '').includes('Helena Carter');
        const isPatel = (a.doctorName || '').includes('Marcus Patel');
        const isGomez = (a.doctorName || '').includes('Clara Gomez');
        return {
          ...a,
          bookingCode: a.bookingCode || `MC-2026-4102${idx + 10}`,
          patientId: a.patientId || 'patient_primary',
          doctorId:
            a.doctorId ||
            (isCarter
              ? 'doc_helena_carter'
              : isPatel
                ? 'doc_marcus_patel'
                : isGomez
                  ? 'doc_clara_gomez'
                  : null),
          consultationType: a.consultationType || (a.id === 'appt_3' ? 'Video' : 'In-Person'),
          fee: a.fee ?? (isPatel ? 130 : isGomez ? 105 : 95),
          currency: a.currency || 'USD',
          paymentStatus:
            a.paymentStatus ||
            (a.status === 'Cancelled' ? 'Refunded' : a.status === 'Completed' ? 'Paid' : 'Paid'),
          hospitalAddress:
            a.hospitalAddress ||
            (isCarter
              ? '210 Caregivers Blvd, Downtown, Springfield'
              : isPatel
                ? '84 Cardiac Way, Suite 400, Midtown, Springfield'
                : '512 Oakridge Ave, Westside, Springfield'),
        };
      });

      // Ensure at least one eligible Video Consultation exists for immediate testing if none exists
      const hasVideoUpcoming = upgraded.some(
        (a) => a.consultationType === 'Video' && a.status === 'Upcoming'
      );
      if (!hasVideoUpcoming) {
        upgraded.unshift({
          id: 'appt_video_today',
          bookingCode: 'MC-2026-582910',
          patientId: 'patient_primary',
          patientName: 'Eleanor Vance',
          doctorId: 'doc_amara_vance',
          doctorName: 'Dr. Amara Brooks',
          specialty: 'General Physician',
          hospitalId: 'hosp_st_jude',
          hospitalName: 'St. Jude Medical Center (Telehealth)',
          hospitalAddress: 'Video Consultation Room',
          consultationType: 'Video',
          date: todayStr,
          time: getUpcomingVideoTimeToday(),
          reason: 'Blood sugar & prescription follow-up check-in',
          notes: 'Have your morning glucose reading ready.',
          fee: 45,
          currency: 'USD',
          paymentStatus: 'Paid',
          paymentMethod: 'Card (Demo)',
          videoRoomId: 'mc-room-mc-2026-582910',
          status: 'Upcoming',
          notificationId: null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }

      await storageService.setItem(STORAGE_KEYS.APPOINTMENTS, upgraded);
    }
  }

  return true;
}

/**
 * Seeds realistic sample patient data on first launch only.
 * Includes an elderly patient profile, multi-dose chronic care medicines,
 * realistic 14-day intake history, appointments, sample documents, and notifications.
 */
export async function ensureSeedData() {
  const initialized = await storageService.getItem(STORAGE_KEYS.INITIALIZED, false);
  if (initialized) {
    await ensureDoctorCatalogSeeded();
    return false;
  }

  const today = new Date();
  const todayStr = toLocalDateString(today);
  const startPast = addDays(todayStr, -20);

  const sampleProfile = {
    id: 'patient_primary',
    fullName: 'Eleanor Vance',
    dateOfBirth: '1958-04-12',
    age: calculateAge('1958-04-12'),
    gender: 'Female',
    phone: '+1 (555) 392-4812',
    email: DEMO_CREDENTIALS.email,
    photoUri: null,
    bloodGroup: 'O+',
    height: '162',
    weight: '66',
    address: '418 Maplewood Terrace, Apt 3B, Springfield',
    emergencyContactName: 'David Vance',
    emergencyContactRelation: 'Son',
    emergencyContactPhone: '+1 (555) 234-8910',
    allergies: 'Penicillin, Sulfa drugs',
    conditions: 'Type 2 Diabetes, Essential Hypertension',
    emergencyInstructions:
      'Carry glucose tablets for mild hypoglycemia. Contact Dr. Helena Carter or David Vance immediately in emergencies.',
    updatedAt: today.toISOString(),
  };

  const sampleMedicines = [
    {
      id: 'med_metformin',
      name: 'Metformin HCl',
      category: 'Diabetes',
      dosage: '500 mg (1 tablet)',
      type: 'Tablet',
      frequency: 'Twice daily',
      timings: ['08:00', '20:00'],
      startDate: startPast,
      endDate: '',
      foodInstruction: 'After food',
      instructions: 'Take with a full glass of water after breakfast and dinner.',
      prescriptionAttachment: null,
      pillsRemaining: 4,
      refillThreshold: 5,
      status: 'Active',
      notificationIds: [],
      createdAt: today.toISOString(),
      updatedAt: today.toISOString(),
    },
    {
      id: 'med_amlodipine',
      name: 'Amlodipine Besylate',
      category: 'Blood Pressure',
      dosage: '5 mg (1 tablet)',
      type: 'Tablet',
      frequency: 'Once daily',
      timings: ['09:00'],
      startDate: startPast,
      endDate: '',
      foodInstruction: 'After food',
      instructions: 'Monitor blood pressure weekly. Do not skip without physician advice.',
      prescriptionAttachment: null,
      pillsRemaining: 28,
      refillThreshold: 5,
      status: 'Active',
      notificationIds: [],
      createdAt: today.toISOString(),
      updatedAt: today.toISOString(),
    },
    {
      id: 'med_atorvastatin',
      name: 'Atorvastatin',
      category: 'Cholesterol',
      dosage: '10 mg (1 tablet)',
      type: 'Tablet',
      frequency: 'Once daily',
      timings: ['21:30'],
      startDate: startPast,
      endDate: '',
      foodInstruction: 'No instruction',
      instructions: 'Best taken consistently in the evening before bedtime.',
      prescriptionAttachment: null,
      pillsRemaining: 19,
      refillThreshold: 5,
      status: 'Active',
      notificationIds: [],
      createdAt: today.toISOString(),
      updatedAt: today.toISOString(),
    },
    {
      id: 'med_vitd3',
      name: 'Vitamin D3',
      category: 'Vitamins',
      dosage: '1000 IU (1 capsule)',
      type: 'Capsule',
      frequency: 'Once daily',
      timings: ['13:00'],
      startDate: startPast,
      endDate: '',
      foodInstruction: 'With food',
      instructions: 'Take with lunch for better absorption.',
      prescriptionAttachment: null,
      pillsRemaining: 24,
      refillThreshold: 5,
      status: 'Active',
      notificationIds: [],
      createdAt: today.toISOString(),
      updatedAt: today.toISOString(),
    },
    {
      id: 'med_amoxicillin_old',
      name: 'Azithromycin',
      category: 'Respiratory',
      dosage: '250 mg (1 tablet)',
      type: 'Tablet',
      frequency: 'Once daily',
      timings: ['10:00'],
      startDate: addDays(todayStr, -30),
      endDate: addDays(todayStr, -25),
      foodInstruction: 'Before food',
      instructions: 'Completed 5-day course for seasonal bronchitis.',
      prescriptionAttachment: null,
      status: 'Discontinued',
      discontinuedAt: addDays(todayStr, -24),
      notificationIds: [],
      createdAt: today.toISOString(),
      updatedAt: today.toISOString(),
    },
  ];

  // Build realistic intake history over the past 13 days (not touching future slots today)
  const sampleIntakes = [];
  for (let offset = -13; offset <= -1; offset += 1) {
    const date = addDays(todayStr, offset);
    sampleMedicines
      .filter((m) => m.status === 'Active')
      .forEach((med, mIdx) => {
        med.timings.forEach((timeStr, tIdx) => {
          let status = 'Taken';
          if (offset === -4 && mIdx === 0 && tIdx === 1) {
            status = 'Skipped';
          } else if (offset === -2 && mIdx === 3) {
            status = 'Missed';
          } else if (offset === -7 && mIdx === 2) {
            status = 'Skipped';
          } else if (offset === -9 && mIdx === 1) {
            status = 'Missed';
          }

          sampleIntakes.push({
            id: `intake_seed_${date}_${med.id}_${timeStr}`,
            medicineId: med.id,
            medicineName: med.name,
            dosage: med.dosage,
            date,
            scheduledTime: timeStr,
            status,
            note: status === 'Skipped' ? 'Felt mild stomach discomfort' : '',
            actionAt: `${date}T${timeStr}:00`,
            snoozedUntil: null,
          });
        });
      });
  }

  if (today.getHours() >= 9) {
    sampleIntakes.push({
      id: `intake_seed_${todayStr}_med_metformin_08:00`,
      medicineId: 'med_metformin',
      medicineName: 'Metformin HCl',
      dosage: '500 mg (1 tablet)',
      date: todayStr,
      scheduledTime: '08:00',
      status: 'Taken',
      note: '',
      actionAt: new Date(today.getFullYear(), today.getMonth(), today.getDate(), 8, 12).toISOString(),
      snoozedUntil: null,
    });
  }

  const sampleAppointments = [
    {
      id: 'appt_video_today',
      bookingCode: 'MC-2026-582910',
      patientId: 'patient_primary',
      patientName: 'Eleanor Vance',
      doctorId: 'doc_amara_vance',
      doctorName: 'Dr. Amara Brooks',
      specialty: 'General Physician',
      hospitalId: 'hosp_st_jude',
      hospitalName: 'St. Jude Medical Center (Telehealth)',
      hospitalAddress: 'Video Consultation Room',
      consultationType: 'Video',
      date: todayStr,
      time: getUpcomingVideoTimeToday(),
      reason: 'Blood sugar & prescription follow-up check-in',
      notes: 'Have your morning glucose reading ready.',
      fee: 45,
      currency: 'USD',
      paymentStatus: 'Paid',
      paymentMethod: 'Card (Demo)',
      videoRoomId: 'mc-room-mc-2026-582910',
      status: 'Upcoming',
      notificationId: null,
      createdAt: today.toISOString(),
      updatedAt: today.toISOString(),
    },
    {
      id: 'appt_1',
      bookingCode: 'MC-2026-410211',
      patientId: 'patient_primary',
      patientName: 'Eleanor Vance',
      doctorId: 'doc_helena_carter',
      doctorName: 'Dr. Helena Carter',
      specialty: 'Endocrinology & Diabetes',
      hospitalId: 'hosp_st_jude',
      hospitalName: 'St. Jude Medical Center',
      hospitalAddress: '210 Caregivers Blvd, Downtown, Springfield',
      consultationType: 'In-Person',
      date: addDays(todayStr, 3),
      time: '10:30',
      reason: 'Quarterly HbA1c & blood pressure follow-up',
      notes: 'Bring recent fasting blood sugar log and current prescription.',
      fee: 95,
      currency: 'USD',
      paymentStatus: 'Paid',
      paymentMethod: 'Card (Demo)',
      videoRoomId: null,
      status: 'Upcoming',
      notificationId: null,
      createdAt: today.toISOString(),
      updatedAt: today.toISOString(),
    },
    {
      id: 'appt_2',
      bookingCode: 'MC-2026-410212',
      patientId: 'patient_primary',
      patientName: 'Eleanor Vance',
      doctorId: 'doc_marcus_patel',
      doctorName: 'Dr. Marcus Patel',
      specialty: 'Cardiologist',
      hospitalId: 'hosp_heartcare',
      hospitalName: 'HeartCare Clinic Downtown',
      hospitalAddress: '84 Cardiac Way, Suite 400, Midtown, Springfield',
      consultationType: 'In-Person',
      date: addDays(todayStr, 11),
      time: '15:00',
      reason: 'Annual ECG and lipid profile review',
      notes: 'Fast 10 hours prior if lab draw is scheduled.',
      fee: 130,
      currency: 'USD',
      paymentStatus: 'Pay at Clinic',
      paymentMethod: 'Pay at Clinic',
      videoRoomId: null,
      status: 'Upcoming',
      notificationId: null,
      createdAt: today.toISOString(),
      updatedAt: today.toISOString(),
    },
    {
      id: 'appt_3',
      bookingCode: 'MC-2026-410213',
      patientId: 'patient_primary',
      patientName: 'Eleanor Vance',
      doctorId: 'doc_helena_carter',
      doctorName: 'Dr. Helena Carter',
      specialty: 'Endocrinology & Diabetes',
      hospitalId: 'hosp_st_jude',
      hospitalName: 'St. Jude Medical Center (Telehealth)',
      hospitalAddress: 'Video Consultation Room',
      consultationType: 'Video',
      date: addDays(todayStr, -18),
      time: '11:00',
      reason: 'Medication dosage review',
      notes: 'Continued Metformin 500 mg twice daily.',
      fee: 75,
      currency: 'USD',
      paymentStatus: 'Paid',
      paymentMethod: 'Card (Demo)',
      videoRoomId: 'mc-room-mc-2026-410213',
      status: 'Completed',
      notificationId: null,
      createdAt: today.toISOString(),
      updatedAt: today.toISOString(),
    },
    {
      id: 'appt_4',
      bookingCode: 'MC-2026-410214',
      patientId: 'patient_primary',
      patientName: 'Eleanor Vance',
      doctorId: 'doc_clara_gomez',
      doctorName: 'Dr. Clara Gomez',
      specialty: 'Ophthalmologist',
      hospitalId: 'hosp_clearview',
      hospitalName: 'ClearView Eye & Neuro Institute',
      hospitalAddress: '512 Oakridge Ave, Westside, Springfield',
      consultationType: 'In-Person',
      date: addDays(todayStr, -5),
      time: '14:00',
      reason: 'Diabetic eye screening',
      notes: 'Rescheduled due to family travel.',
      fee: 105,
      currency: 'USD',
      paymentStatus: 'Refunded',
      paymentMethod: 'Card (Demo)',
      videoRoomId: null,
      status: 'Cancelled',
      notificationId: null,
      createdAt: today.toISOString(),
      updatedAt: today.toISOString(),
    },
  ];

  const sampleDocuments = [
    {
      id: 'doc_1',
      title: 'Comprehensive Metabolic & HbA1c Panel (Demo)',
      category: 'Blood Test',
      notes: 'Sample demonstration record only. Not verified clinical laboratory data.',
      doctorName: 'Dr. Helena Carter',
      hospitalName: 'St. Jude Medical Center',
      fileName: 'HbA1c_Lipid_Demo_Report.pdf',
      mimeType: 'application/pdf',
      fileSize: 284500,
      localUri: null,
      isSample: true,
      syncStatus: 'LOCAL_ONLY',
      uploadedAt: addDays(todayStr, -14) + 'T10:15:00.000Z',
    },
    {
      id: 'doc_2',
      title: 'Chronic Care Prescription Renewal (Demo)',
      category: 'Prescription',
      notes: 'Sample demonstration prescription for Metformin 500 mg, Amlodipine 5 mg, Atorvastatin 10 mg.',
      doctorName: 'Dr. Helena Carter',
      hospitalName: 'St. Jude Medical Center',
      fileName: 'Rx_StJude_Demo.pdf',
      mimeType: 'application/pdf',
      fileSize: 152300,
      localUri: null,
      isSample: true,
      syncStatus: 'LOCAL_ONLY',
      uploadedAt: addDays(todayStr, -18) + 'T11:45:00.000Z',
    },
    {
      id: 'doc_3',
      title: 'Chest X-Ray Summary (Demo)',
      category: 'Scan Report',
      notes: 'Sample demonstration scan entry for preview purposes.',
      doctorName: 'Dr. Marcus Patel',
      hospitalName: 'HeartCare Clinic Downtown',
      fileName: 'Chest_XRay_Demo.png',
      mimeType: 'image/png',
      fileSize: 412000,
      localUri: null,
      isSample: true,
      syncStatus: 'LOCAL_ONLY',
      uploadedAt: addDays(todayStr, -28) + 'T16:20:00.000Z',
    },
  ];

  const sampleNotifications = [
    {
      id: 'notif_seed_1',
      type: 'APPOINTMENT_REMINDER',
      title: 'Upcoming Appointment in 3 Days',
      body: 'Dr. Helena Carter at St. Jude Medical Center (10:30 AM). Bring blood sugar log.',
      relatedId: 'appt_1',
      read: false,
      createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: 'notif_seed_2',
      type: 'MISSED_DOSE',
      title: 'Missed Dose Alert: Vitamin D3',
      body: 'Your 1:00 PM dose 2 days ago was not marked as taken.',
      relatedId: 'med_vitd3',
      read: false,
      createdAt: new Date(Date.now() - 18 * 60 * 60 * 1000).toISOString(),
    },
    {
      id: 'notif_seed_3',
      type: 'PROFILE',
      title: 'Emergency Medical Card Ready',
      body: 'Your consent-protected emergency QR card is configured with blood group and allergies.',
      relatedId: 'patient_primary',
      read: true,
      createdAt: new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString(),
    },
  ];

  await storageService.setItem(STORAGE_KEYS.PROFILE, sampleProfile);
  await storageService.setItem(STORAGE_KEYS.MEDICINES, sampleMedicines);
  await storageService.setItem(STORAGE_KEYS.INTAKES, sampleIntakes);
  await storageService.setItem(STORAGE_KEYS.APPOINTMENTS, sampleAppointments);
  await storageService.setItem(STORAGE_KEYS.DOCUMENTS, sampleDocuments);
  await storageService.setItem(STORAGE_KEYS.NOTIFICATIONS, sampleNotifications);
  await storageService.setItem(STORAGE_KEYS.HOSPITALS, buildSampleHospitals());
  await storageService.setItem(STORAGE_KEYS.DOCTORS, buildSampleDoctors());
  await storageService.setItem(STORAGE_KEYS.DOCTORS_SEEDED, true);
  await storageService.setItem(STORAGE_KEYS.INITIALIZED, true);
  await familyService.ensureInitialized();

  const perm = await notificationService.getPermissionStatus();
  if (perm.granted) {
    for (const med of sampleMedicines.filter((m) => m.status === 'Active')) {
      med.notificationIds = await notificationService.scheduleMedicineReminders(med);
    }
    await storageService.setItem(STORAGE_KEYS.MEDICINES, sampleMedicines);
  }

  return true;
}

/**
 * Restores the clean demonstration dataset while keeping the active demo session.
 */
export async function resetDemoData() {
  const existingMeds = await storageService.getItem(STORAGE_KEYS.MEDICINES, []);
  if (Array.isArray(existingMeds)) {
    for (const med of existingMeds) {
      await notificationService.cancelScheduledNotifications(med.notificationIds);
    }
  }
  await Promise.all([
    storageService.removeItem(STORAGE_KEYS.INITIALIZED),
    storageService.removeItem(STORAGE_KEYS.FAMILY),
    storageService.removeItem(STORAGE_KEYS.FAMILY_MEMBERS),
    storageService.removeItem(STORAGE_KEYS.PATIENT_PROFILES),
    storageService.removeItem(STORAGE_KEYS.FAMILY_PERMISSIONS),
  ]);
  await ensureSeedData();
  return true;
}
