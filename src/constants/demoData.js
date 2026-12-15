import { addDays, toLocalDateString } from '../utils/dateUtils';

export const DEMO_CREDENTIALS = {
  email: 'eleanor.vance@mediconnect.demo',
  password: 'DemoCare@2026',
  patientName: 'Eleanor Vance',
};

export const DEMO_PROFILE_TEMPLATE = {
  fullName: 'Eleanor Vance',
  dateOfBirth: '1958-04-12',
  gender: 'Female',
  phone: '+1 (555) 392-4812',
  email: DEMO_CREDENTIALS.email,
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
};

export const DEMO_MEDICINE_PRESETS = [
  {
    name: 'Lisinopril',
    category: 'Blood Pressure',
    dosage: '10 mg (1 tablet)',
    type: 'Tablet',
    frequency: 'Once daily',
    timings: ['08:30'],
    foodInstruction: 'Before food',
    instructions: 'Take at the same time each morning. Stay hydrated.',
  },
  {
    name: 'Glimepiride',
    category: 'Diabetes',
    dosage: '2 mg (1 tablet)',
    type: 'Tablet',
    frequency: 'Once daily',
    timings: ['07:30'],
    foodInstruction: 'Before food',
    instructions: 'Take just before breakfast; monitor fasting glucose.',
  },
  {
    name: 'Omega-3 Fish Oil',
    category: 'Heart',
    dosage: '1000 mg (1 capsule)',
    type: 'Capsule',
    frequency: 'Twice daily',
    timings: ['09:00', '20:00'],
    foodInstruction: 'With food',
    instructions: 'Take with meals to avoid aftertaste.',
  },
  {
    name: 'Calcium Citrate + D3',
    category: 'Vitamins',
    dosage: '500 mg (1 tablet)',
    type: 'Tablet',
    frequency: 'Once daily',
    timings: ['13:30'],
    foodInstruction: 'After food',
    instructions: 'Take after lunch, separated from thyroid or iron supplements.',
  },
];

export function getDemoAppointmentPreset() {
  const todayStr = toLocalDateString(new Date());
  return {
    doctorName: 'Dr. Priya Nair',
    specialty: 'Endocrinology',
    hospitalName: 'Springfield Endocrine Care',
    date: addDays(todayStr, 5),
    time: '11:15',
    reason: 'Diabetes nutrition & continuous glucose review',
    notes: 'Demo appointment entry. Bring last 7 days of glucose readings.',
  };
}

export const DEMO_RECORD_PRESET = {
  title: 'Annual Lipid & Kidney Panel (Demo)',
  category: 'Blood Test',
  doctorName: 'Dr. Helena Carter',
  hospitalName: 'St. Jude Medical Center',
  notes: 'Demo pre-filled record metadata for testing uploads.',
};
