/**
 * Curated 3-Persona Demo Switcher datasets for instant stage-ready presentations.
 * Works atomically in LOCAL mode and updates patient profile metadata safely in REMOTE mode.
 */
import { addDays, calculateAge, toLocalDateString } from '../utils/dateUtils';
import { syncPregnancyDates } from '../utils/pregnancyEngine';
import { VITAL_METRIC_MAP, classifyVital } from '../utils/vitalsEngine';
import { STORAGE_KEYS, storageService } from '../services/storageService';
import { isRemoteEnabled } from '../services/apiClient';
import { DEMO_CREDENTIALS } from './demoData';

function daysAgoIso(daysAgo, hour = 8, minute = 15) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function buildVital(id, metricType, valuePrimary, valueSecondary, context, notes, daysAgo, isPregnant = false) {
  const cls = classifyVital({ metricType, valuePrimary, valueSecondary, context, isPregnant });
  const ts = daysAgoIso(daysAgo);
  return {
    id,
    patientId: 'patient_primary',
    metricType,
    valuePrimary,
    valueSecondary: metricType === 'BP' ? valueSecondary : null,
    unit: VITAL_METRIC_MAP[metricType].unit,
    context,
    statusLevel: cls.statusLevel,
    statusLabel: cls.statusLabel,
    alertMessage: cls.alertMessage,
    pregnancyWarning: cls.pregnancyWarning,
    notes,
    recordedAt: ts,
    createdAt: ts,
  };
}

export const DEMO_PERSONAS = [
  {
    id: 'eleanor',
    shortLabel: 'Eleanor • Senior Care',
    tagline: 'Chronic care, low-stock alert, Penicillin allergy',
    fullName: 'Eleanor Vance',
    gender: 'Female',
    bloodGroup: 'O+',
    pregnancyActive: false,
    pregnancyWeek: null,
    rhStatus: 'Not sure',
    buildData: () => {
      const todayStr = toLocalDateString(new Date());
      const startPast = addDays(todayStr, -20);
      const nowIso = new Date().toISOString();
      return {
        profile: {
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
          emergencyInstructions: 'Carry glucose tablets for mild hypoglycemia. Contact Dr. Helena Carter or David Vance.',
          updatedAt: nowIso,
        },
        medicines: [
          {
            id: 'med_metformin',
            patientId: 'patient_primary',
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
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          {
            id: 'med_amlodipine',
            patientId: 'patient_primary',
            name: 'Amlodipine Besylate',
            category: 'Blood Pressure',
            dosage: '5 mg (1 tablet)',
            type: 'Tablet',
            frequency: 'Once daily',
            timings: ['09:00'],
            startDate: startPast,
            endDate: '',
            foodInstruction: 'After food',
            instructions: 'Monitor blood pressure weekly.',
            prescriptionAttachment: null,
            pillsRemaining: 28,
            refillThreshold: 5,
            status: 'Active',
            notificationIds: [],
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          {
            id: 'med_atorvastatin',
            patientId: 'patient_primary',
            name: 'Atorvastatin',
            category: 'Cholesterol',
            dosage: '10 mg (1 tablet)',
            type: 'Tablet',
            frequency: 'Once daily',
            timings: ['21:30'],
            startDate: startPast,
            endDate: '',
            foodInstruction: 'No instruction',
            instructions: 'Best taken in the evening before bedtime.',
            prescriptionAttachment: null,
            pillsRemaining: 19,
            refillThreshold: 5,
            status: 'Active',
            notificationIds: [],
            createdAt: nowIso,
            updatedAt: nowIso,
          },
        ],
        vitals: [
          buildVital('vit_el_1', 'BP', 118, 76, 'Resting', 'Morning reading', 1),
          buildVital('vit_el_2', 'GLUCOSE', 104, null, 'Fasting', 'Improving trend', 1),
          buildVital('vit_el_3', 'HEART_RATE', 72, null, 'Resting', 'Calm pulse', 1),
          buildVital('vit_el_4', 'SPO2', 98, null, 'Resting', 'Room air', 1),
          buildVital('vit_el_5', 'WEIGHT', 65.9, null, '', 'Morning weigh-in', 2),
          buildVital('vit_el_6', 'BP', 122, 78, 'Resting', 'Mid-week check', 6),
          buildVital('vit_el_7', 'GLUCOSE', 112, null, 'Fasting', 'Baseline', 10),
          buildVital('vit_el_8', 'BP', 124, 78, 'Resting', 'Initial baseline', 12),
          buildVital('vit_el_9', 'WEIGHT', 66.4, null, '', 'Baseline', 13),
        ],
        pregnancyProfile: {
          id: 'preg_eleanor',
          patientId: 'patient_primary',
          isActive: false,
          gestationalWeeksAtStart: 12,
          pregnancyStartedAt: nowIso,
          lmpDate: null,
          eddDate: null,
          rhStatus: 'Not sure',
          isHighRisk: false,
          updatedAt: nowIso,
        },
      };
    },
  },
  {
    id: 'ananya',
    shortLabel: 'Ananya • Week 24 Maternity',
    tagline: 'Rh-negative, prenatal meds, active maternity hub',
    fullName: 'Ananya Rao',
    gender: 'Female',
    bloodGroup: 'B-',
    pregnancyActive: true,
    pregnancyWeek: 24,
    rhStatus: 'Negative',
    buildData: () => {
      const todayStr = toLocalDateString(new Date());
      const startPast = addDays(todayStr, -60);
      const nowIso = new Date().toISOString();
      const synced = syncPregnancyDates({ currentWeek: 24 });
      return {
        profile: {
          id: 'patient_primary',
          fullName: 'Ananya Rao',
          dateOfBirth: '1997-06-18',
          age: calculateAge('1997-06-18'),
          gender: 'Female',
          phone: '+1 (555) 480-9120',
          email: DEMO_CREDENTIALS.email,
          photoUri: null,
          bloodGroup: 'B-',
          height: '160',
          weight: '62',
          address: '92 Lotus Residency, Springfield',
          emergencyContactName: 'Karthik Rao',
          emergencyContactRelation: 'Spouse',
          emergencyContactPhone: '+1 (555) 480-9121',
          allergies: 'None',
          conditions: 'Pregnancy (Week 24)',
          emergencyInstructions: 'Rh-negative maternal profile. Contact OB-GYN immediately for bleeding, reduced movement, or severe headache.',
          updatedAt: nowIso,
        },
        medicines: [
          {
            id: 'med_ifa_ananya',
            patientId: 'patient_primary',
            name: 'Iron + Folic Acid (IFA)',
            category: 'Vitamins',
            dosage: '60 mg / 400 mcg (1 tablet)',
            type: 'Tablet',
            frequency: 'Once daily',
            timings: ['13:30'],
            startDate: startPast,
            endDate: '',
            foodInstruction: 'After food',
            instructions: 'Take after lunch with Vitamin C; separate from Calcium by at least 2 hours.',
            prescriptionAttachment: null,
            pillsRemaining: 4,
            refillThreshold: 5,
            status: 'Active',
            notificationIds: [],
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          {
            id: 'med_calcium_ananya',
            patientId: 'patient_primary',
            name: 'Calcium + Vitamin D3',
            category: 'Vitamins',
            dosage: '500 mg (1 tablet)',
            type: 'Tablet',
            frequency: 'Once daily',
            timings: ['20:30'],
            startDate: startPast,
            endDate: '',
            foodInstruction: 'After food',
            instructions: 'Take after dinner, separated from Iron tablet.',
            prescriptionAttachment: null,
            pillsRemaining: 26,
            refillThreshold: 5,
            status: 'Active',
            notificationIds: [],
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          {
            id: 'med_folic_ananya',
            patientId: 'patient_primary',
            name: 'Folic Acid',
            category: 'Vitamins',
            dosage: '400 mcg (1 tablet)',
            type: 'Tablet',
            frequency: 'Once daily',
            timings: ['08:30'],
            startDate: startPast,
            endDate: '',
            foodInstruction: 'After food',
            instructions: 'Daily antenatal neural-tube support.',
            prescriptionAttachment: null,
            pillsRemaining: 30,
            refillThreshold: 5,
            status: 'Active',
            notificationIds: [],
            createdAt: nowIso,
            updatedAt: nowIso,
          },
        ],
        vitals: [
          buildVital('vit_an_1', 'BP', 114, 72, 'Resting', 'Trimester 2 routine check', 1, true),
          buildVital('vit_an_2', 'WEIGHT', 62.4, null, '', 'Healthy steady gain', 1, true),
          buildVital('vit_an_3', 'HEART_RATE', 82, null, 'Resting', 'Normal pregnancy pulse', 2, true),
          buildVital('vit_an_4', 'SPO2', 99, null, 'Resting', 'Routine reading', 3, true),
          buildVital('vit_an_5', 'BP', 112, 70, 'Resting', 'Prior OB-GYN visit', 8, true),
          buildVital('vit_an_6', 'WEIGHT', 61.9, null, '', 'Last week weigh-in', 8, true),
          buildVital('vit_an_7', 'GLUCOSE', 94, null, 'Fasting', 'Pre-OGTT check', 5, true),
        ],
        pregnancyProfile: {
          id: 'preg_ananya',
          patientId: 'patient_primary',
          isActive: true,
          gestationalWeeksAtStart: 24,
          pregnancyStartedAt: nowIso,
          lmpDate: synced.lmpDate,
          eddDate: synced.eddDate,
          rhStatus: 'Negative',
          isHighRisk: false,
          updatedAt: nowIso,
        },
      };
    },
  },
  {
    id: 'arjun',
    shortLabel: 'Arjun • Male Gate Test',
    tagline: 'Proves pregnancy UI hidden & backend returns 403',
    fullName: 'Arjun Mehta',
    gender: 'Male',
    bloodGroup: 'A+',
    pregnancyActive: false,
    pregnancyWeek: null,
    rhStatus: 'Not sure',
    buildData: () => {
      const todayStr = toLocalDateString(new Date());
      const startPast = addDays(todayStr, -30);
      const nowIso = new Date().toISOString();
      return {
        profile: {
          id: 'patient_primary',
          fullName: 'Arjun Mehta',
          dateOfBirth: '1992-09-04',
          age: calculateAge('1992-09-04'),
          gender: 'Male',
          phone: '+1 (555) 703-4421',
          email: DEMO_CREDENTIALS.email,
          photoUri: null,
          bloodGroup: 'A+',
          height: '176',
          weight: '74',
          address: '15 Oakridge Lane, Springfield',
          emergencyContactName: 'Sneha Mehta',
          emergencyContactRelation: 'Sister',
          emergencyContactPhone: '+1 (555) 703-4422',
          allergies: 'Aspirin',
          conditions: 'Mild Asthma',
          emergencyInstructions: 'Carry rescue inhaler during outdoor runs or pollen alerts.',
          updatedAt: nowIso,
        },
        medicines: [
          {
            id: 'med_inhaler_arjun',
            patientId: 'patient_primary',
            name: 'Albuterol Inhaler',
            category: 'Respiratory',
            dosage: '90 mcg (2 puffs as needed)',
            type: 'Other',
            frequency: 'Once daily',
            timings: ['08:00'],
            startDate: startPast,
            endDate: '',
            foodInstruction: 'No instruction',
            instructions: 'Use before vigorous exercise if advised.',
            prescriptionAttachment: null,
            pillsRemaining: 22,
            refillThreshold: 5,
            status: 'Active',
            notificationIds: [],
            createdAt: nowIso,
            updatedAt: nowIso,
          },
        ],
        vitals: [
          buildVital('vit_ar_1', 'BP', 116, 74, 'Resting', 'Morning baseline', 1),
          buildVital('vit_ar_2', 'HEART_RATE', 64, null, 'Resting', 'Athletic resting pulse', 1),
          buildVital('vit_ar_3', 'SPO2', 99, null, 'Resting', 'Normal airway oxygenation', 1),
          buildVital('vit_ar_4', 'WEIGHT', 74.2, null, '', 'Morning weigh-in', 2),
          buildVital('vit_ar_5', 'GLUCOSE', 88, null, 'Fasting', 'Annual screen', 5),
        ],
        pregnancyProfile: null,
      };
    },
  },
];

export function getPersonaById(personaId) {
  return DEMO_PERSONAS.find((p) => p.id === personaId) || null;
}

export async function applyDemoPersona(personaId, { profileService, pregnancyService, refreshAll } = {}) {
  const persona = getPersonaById(personaId);
  if (!persona) throw new Error(`Unknown demo persona: ${personaId}`);
  const data = persona.buildData();

  if (isRemoteEnabled()) {
    // In REMOTE mode, safely update active patient gender/name/allergies/conditions metadata
    // so the live RBAC female-only gate (HTTP 403 for Arjun) can be demonstrated directly.
    if (profileService?.saveProfile) {
      await profileService.saveProfile(data.profile, { notifyChange: false });
    }
    if (persona.pregnancyActive && pregnancyService?.saveProfile) {
      await pregnancyService
        .saveProfile({
          isActive: true,
          currentWeek: persona.pregnancyWeek,
          rhStatus: persona.rhStatus,
          isHighRisk: false,
        })
        .catch(() => {});
    } else if (!persona.pregnancyActive && persona.gender === 'Female' && pregnancyService?.saveProfile) {
      await pregnancyService.saveProfile({ isActive: false }).catch(() => {});
    }
    await storageService.setItem(STORAGE_KEYS.PREGNANCY_PROFILE, data.pregnancyProfile);
    if (refreshAll) await refreshAll();
    return { mode: 'REMOTE', persona };
  }

  await storageService.setItem(STORAGE_KEYS.PROFILE, data.profile);
  await storageService.setItem(STORAGE_KEYS.MEDICINES, data.medicines);
  await storageService.setItem(STORAGE_KEYS.INTAKES, []);
  await storageService.setItem(STORAGE_KEYS.VITALS, data.vitals);
  await storageService.setItem(STORAGE_KEYS.PREGNANCY_PROFILE, data.pregnancyProfile);
  if (refreshAll) await refreshAll();
  return { mode: 'LOCAL', persona };
}
