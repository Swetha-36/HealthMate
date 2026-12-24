import { API_ENDPOINTS, apiRequest, getAuthToken, isRemoteEnabled } from './apiClient';
import { createEntityId, STORAGE_KEYS, storageService } from './storageService';
import { medicineService } from './medicineService';
import { notificationService } from './notificationService';
import {
  addDays,
  calculateAge,
  formatTime12h,
  toLocalDateString,
} from '../utils/dateUtils';
import { validateFamilyMemberForm } from '../utils/validators';
import { DEMO_PROFILE_TEMPLATE } from '../constants/demoData';

const FAMILY_ID = 'fam_vance';
const PRIMARY_PATIENT_ID = 'patient_primary';

export const FAMILY_RELATIONSHIPS = [
  'Self',
  'Spouse',
  'Mother',
  'Father',
  'Son',
  'Daughter',
  'Sibling',
  'Other',
];

export const FAMILY_ROLES = ['Admin', 'Caregiver', 'Member', 'Dependent'];

export const PERMISSION_SCOPES = [
  {
    key: 'viewProfile',
    label: 'View Personal & Vital Profile',
    description: 'Allows viewing age, blood group, contact details, and basic vitals.',
    sensitive: false,
  },
  {
    key: 'viewEmergencyCard',
    label: 'View Emergency Card & Allergies',
    description: 'Allows viewing blood group, critical allergies, and emergency contact.',
    sensitive: false,
  },
  {
    key: 'viewMedicines',
    label: 'View Medicine Schedule & Adherence',
    description: 'Allows seeing active prescriptions, daily doses, and intake history.',
    sensitive: true,
  },
  {
    key: 'manageMedicines',
    label: 'Manage Medicines & Log Doses',
    description: 'Allows adding/editing medicines and marking doses Taken, Skipped, or Snoozed.',
    sensitive: true,
  },
  {
    key: 'viewAlerts',
    label: 'Receive Missed & Due Dose Alerts',
    description: 'Surfaces overdue and due medication reminders in Family Health Alerts.',
    sensitive: true,
  },
  {
    key: 'viewMedicalRecords',
    label: 'Access Clinical Records & Documents',
    description: 'Allows viewing lab reports, scans, and clinical attachments when shared.',
    sensitive: true,
  },
];

export function canAccessScope(permission, scope) {
  if (!permission) return false;
  if (permission.patientId === PRIMARY_PATIENT_ID && scope === 'viewProfile') return true;
  if (!permission.consentGranted) return false;
  return Boolean(permission[scope]);
}

function normalizeDisplayStatus(rawStatus) {
  if (rawStatus === 'Scheduled') return 'Upcoming';
  return rawStatus || 'Upcoming';
}

function sanitizeProfilePayload(input, existingId = null) {
  return {
    id: existingId || input.id || createEntityId('patient'),
    fullName: input.fullName.trim(),
    dateOfBirth: input.dateOfBirth.trim(),
    age: calculateAge(input.dateOfBirth.trim()),
    gender: input.gender,
    phone: input.phone.trim(),
    email: (input.email || '').trim(),
    photoUri: input.photoUri || null,
    bloodGroup: input.bloodGroup,
    height: input.height ? String(input.height).trim() : '',
    weight: input.weight ? String(input.weight).trim() : '',
    address: (input.address || '').trim(),
    emergencyContactName: input.emergencyContactName.trim(),
    emergencyContactRelation: (input.emergencyContactRelation || '').trim(),
    emergencyContactPhone: input.emergencyContactPhone.trim(),
    allergies: (input.allergies || '').trim(),
    conditions: (input.conditions || '').trim(),
    emergencyInstructions: (input.emergencyInstructions || '').trim(),
    updatedAt: new Date().toISOString(),
  };
}

function buildDefaultPermissions({
  patientId,
  grantedToPatientId = PRIMARY_PATIENT_ID,
  overrides = {},
}) {
  const now = new Date().toISOString();
  return {
    id: createEntityId('perm'),
    patientId,
    grantedToPatientId,
    consentGranted: overrides.consentGranted !== undefined ? Boolean(overrides.consentGranted) : true,
    viewProfile: overrides.viewProfile !== undefined ? Boolean(overrides.viewProfile) : true,
    viewEmergencyCard:
      overrides.viewEmergencyCard !== undefined ? Boolean(overrides.viewEmergencyCard) : true,
    viewMedicines: overrides.viewMedicines !== undefined ? Boolean(overrides.viewMedicines) : false,
    manageMedicines:
      overrides.manageMedicines !== undefined ? Boolean(overrides.manageMedicines) : false,
    viewAlerts: overrides.viewAlerts !== undefined ? Boolean(overrides.viewAlerts) : false,
    viewMedicalRecords:
      overrides.viewMedicalRecords !== undefined ? Boolean(overrides.viewMedicalRecords) : false,
    lastReviewedAt: now,
    updatedAt: now,
  };
}

async function seedFamilyIfNeeded() {
  const existingFamily = await storageService.getItem(STORAGE_KEYS.FAMILY, null);
  const existingMembers = await storageService.getItem(STORAGE_KEYS.FAMILY_MEMBERS, null);
  if (existingFamily && Array.isArray(existingMembers) && existingMembers.length > 0) {
    return false;
  }

  const now = new Date();
  const todayStr = toLocalDateString(now);
  const yesterdayStr = addDays(todayStr, -1);
  const startPast = addDays(todayStr, -14);

  const primaryProfile =
    (await storageService.getItem(STORAGE_KEYS.PROFILE, null)) || {
      id: PRIMARY_PATIENT_ID,
      ...DEMO_PROFILE_TEMPLATE,
      age: calculateAge(DEMO_PROFILE_TEMPLATE.dateOfBirth),
      photoUri: null,
      updatedAt: now.toISOString(),
    };

  const family = {
    id: FAMILY_ID,
    name: 'Vance Family Care Circle',
    adminPatientId: PRIMARY_PATIENT_ID,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };

  const secondaryProfiles = [
    {
      id: 'patient_arthur',
      fullName: 'Arthur Vance',
      dateOfBirth: '1955-09-21',
      age: calculateAge('1955-09-21'),
      gender: 'Male',
      phone: '+1 (555) 392-4813',
      email: 'arthur.vance@mediconnect.demo',
      photoUri: null,
      bloodGroup: 'A+',
      height: '175',
      weight: '76',
      address: '418 Maplewood Terrace, Apt 3B, Springfield',
      emergencyContactName: 'Eleanor Vance',
      emergencyContactRelation: 'Spouse',
      emergencyContactPhone: '+1 (555) 392-4812',
      allergies: 'Aspirin, Shellfish',
      conditions: 'Hypertension, Mild Osteoarthritis',
      emergencyInstructions:
        'Check morning blood pressure before physical activity. Contact Dr. Marcus Patel if systolic exceeds 160.',
      updatedAt: now.toISOString(),
    },
    {
      id: 'patient_david',
      fullName: 'David Vance',
      dateOfBirth: '1985-06-14',
      age: calculateAge('1985-06-14'),
      gender: 'Male',
      phone: '+1 (555) 234-8910',
      email: 'david.vance@mediconnect.demo',
      photoUri: null,
      bloodGroup: 'O+',
      height: '179',
      weight: '79',
      address: '92 Oakridge Court, Springfield',
      emergencyContactName: 'Eleanor Vance',
      emergencyContactRelation: 'Mother',
      emergencyContactPhone: '+1 (555) 392-4812',
      allergies: 'Pollen, Dust Mites',
      conditions: 'Seasonal Allergic Rhinitis',
      emergencyInstructions: 'Carries rescue antihistamine during spring allergy season.',
      updatedAt: now.toISOString(),
    },
    {
      id: 'patient_maya',
      fullName: 'Maya Vance',
      dateOfBirth: '1990-11-03',
      age: calculateAge('1990-11-03'),
      gender: 'Female',
      phone: '+1 (555) 618-7740',
      email: 'maya.vance@mediconnect.demo',
      photoUri: null,
      bloodGroup: 'B+',
      height: '165',
      weight: '59',
      address: '215 Cedar Lane, Midtown',
      emergencyContactName: 'David Vance',
      emergencyContactRelation: 'Brother',
      emergencyContactPhone: '+1 (555) 234-8910',
      allergies: 'Latex',
      conditions: 'Mild Exercise-Induced Asthma',
      emergencyInstructions: 'Keep albuterol inhaler accessible during intense workouts.',
      updatedAt: now.toISOString(),
    },
  ];

  const familyMembers = [
    {
      id: 'fm_eleanor',
      familyId: FAMILY_ID,
      patientId: primaryProfile.id || PRIMARY_PATIENT_ID,
      relationship: 'Self',
      role: 'Admin',
      status: 'Active',
      addedByPatientId: PRIMARY_PATIENT_ID,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
    {
      id: 'fm_arthur',
      familyId: FAMILY_ID,
      patientId: 'patient_arthur',
      relationship: 'Spouse',
      role: 'Dependent',
      status: 'Active',
      addedByPatientId: PRIMARY_PATIENT_ID,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
    {
      id: 'fm_david',
      familyId: FAMILY_ID,
      patientId: 'patient_david',
      relationship: 'Son',
      role: 'Caregiver',
      status: 'Active',
      addedByPatientId: PRIMARY_PATIENT_ID,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
    {
      id: 'fm_maya',
      familyId: FAMILY_ID,
      patientId: 'patient_maya',
      relationship: 'Daughter',
      role: 'Member',
      status: 'Active',
      addedByPatientId: PRIMARY_PATIENT_ID,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
  ];

  const permissions = [
    buildDefaultPermissions({
      patientId: PRIMARY_PATIENT_ID,
      overrides: {
        consentGranted: true,
        viewProfile: true,
        viewEmergencyCard: true,
        viewMedicines: true,
        manageMedicines: true,
        viewAlerts: true,
        viewMedicalRecords: true,
      },
    }),
    buildDefaultPermissions({
      patientId: 'patient_arthur',
      overrides: {
        consentGranted: true,
        viewProfile: true,
        viewEmergencyCard: true,
        viewMedicines: true,
        manageMedicines: true,
        viewAlerts: true,
        viewMedicalRecords: true,
      },
    }),
    buildDefaultPermissions({
      patientId: 'patient_david',
      overrides: {
        consentGranted: true,
        viewProfile: true,
        viewEmergencyCard: true,
        viewMedicines: true,
        manageMedicines: false,
        viewAlerts: true,
        viewMedicalRecords: false,
      },
    }),
    // Maya keeps sensitive clinical data private even from the Family Admin by default
    buildDefaultPermissions({
      patientId: 'patient_maya',
      overrides: {
        consentGranted: true,
        viewProfile: true,
        viewEmergencyCard: true,
        viewMedicines: false,
        manageMedicines: false,
        viewAlerts: false,
        viewMedicalRecords: false,
      },
    }),
  ];

  // Seed separate patient-scoped medicines if none exist for family secondary profiles yet
  const existingMeds = await medicineService.getAllMedicines();
  const hasSecondaryMeds = existingMeds.some(
    (m) => m.patientId && m.patientId !== PRIMARY_PATIENT_ID
  );

  if (!hasSecondaryMeds) {
    const familySampleMedicines = [
      {
        id: 'med_arthur_losartan',
        patientId: 'patient_arthur',
        name: 'Losartan Potassium',
        category: 'Blood Pressure',
        dosage: '50 mg (1 tablet)',
        type: 'Tablet',
        frequency: 'Once daily',
        timings: ['08:00'],
        startDate: startPast,
        endDate: '',
        foodInstruction: 'After food',
        instructions: 'Take each morning after breakfast with water.',
        prescriptionAttachment: null,
        status: 'Active',
        notificationIds: [],
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
      {
        id: 'med_arthur_glucosamine',
        patientId: 'patient_arthur',
        name: 'Glucosamine Chondroitin',
        category: 'Other',
        dosage: '750 mg (1 tablet)',
        type: 'Tablet',
        frequency: 'Twice daily',
        timings: ['09:00', '20:30'],
        startDate: startPast,
        endDate: '',
        foodInstruction: 'With food',
        instructions: 'Take with meals to support knee joint comfort.',
        prescriptionAttachment: null,
        status: 'Active',
        notificationIds: [],
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
      {
        id: 'med_david_cetirizine',
        patientId: 'patient_david',
        name: 'Cetirizine HCl',
        category: 'Other',
        dosage: '10 mg (1 tablet)',
        type: 'Tablet',
        frequency: 'Once daily',
        timings: ['21:00'],
        startDate: startPast,
        endDate: '',
        foodInstruction: 'No instruction',
        instructions: 'Take in the evening if seasonal allergies flare.',
        prescriptionAttachment: null,
        status: 'Active',
        notificationIds: [],
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
      {
        id: 'med_maya_budesonide',
        patientId: 'patient_maya',
        name: 'Budesonide Inhaler',
        category: 'Respiratory',
        dosage: '200 mcg (1 puff)',
        type: 'Other',
        frequency: 'Once daily',
        timings: ['07:30'],
        startDate: startPast,
        endDate: '',
        foodInstruction: 'No instruction',
        instructions: 'Private patient medication. Rinse mouth after inhalation.',
        prescriptionAttachment: null,
        status: 'Active',
        notificationIds: [],
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
    ];

    const existingIntakes = await medicineService.getIntakeRecords();
    const familySampleIntakes = [
      {
        id: 'intake_arthur_taken_today',
        patientId: 'patient_arthur',
        medicineId: 'med_arthur_losartan',
        medicineName: 'Losartan Potassium',
        dosage: '50 mg (1 tablet)',
        date: todayStr,
        scheduledTime: '08:00',
        status: 'Taken',
        note: 'Confirmed with Eleanor',
        actionAt: now.toISOString(),
        snoozedUntil: null,
      },
      {
        id: 'intake_arthur_snoozed_today',
        patientId: 'patient_arthur',
        medicineId: 'med_arthur_glucosamine',
        medicineName: 'Glucosamine Chondroitin',
        dosage: '750 mg (1 tablet)',
        date: todayStr,
        scheduledTime: '09:00',
        status: 'Unconfirmed',
        note: 'Snoozed for 30 min',
        actionAt: now.toISOString(),
        snoozedUntil: '10:30',
      },
      {
        id: 'intake_david_skipped_yest',
        patientId: 'patient_david',
        medicineId: 'med_david_cetirizine',
        medicineName: 'Cetirizine HCl',
        dosage: '10 mg (1 tablet)',
        date: yesterdayStr,
        scheduledTime: '21:00',
        status: 'Skipped',
        note: 'No allergy symptoms yesterday evening',
        actionAt: now.toISOString(),
        snoozedUntil: null,
      },
    ];

    await storageService.setItem(STORAGE_KEYS.MEDICINES, [
      ...existingMeds,
      ...familySampleMedicines,
    ]);
    await storageService.setItem(STORAGE_KEYS.INTAKES, [
      ...existingIntakes,
      ...familySampleIntakes,
    ]);
  }

  await storageService.setItem(STORAGE_KEYS.FAMILY, family);
  await storageService.setItem(STORAGE_KEYS.FAMILY_MEMBERS, familyMembers);
  await storageService.setItem(STORAGE_KEYS.PATIENT_PROFILES, secondaryProfiles);
  await storageService.setItem(STORAGE_KEYS.FAMILY_PERMISSIONS, permissions);
  return true;
}

function remoteProfiles(permissions) {
  return Object.values(permissions).map(m => ({
    id: m.patientId, fullName: m.memberName,
    ...(m.consentGranted && m.viewProfile ? {
      phone: m.phone, dateOfBirth: m.dateOfBirth, age: calculateAge(m.dateOfBirth),
      bloodGroup: m.bloodGroup, emergencyContactPhone: m.emergencyContact,
    } : {}),
  }));
}

export const familyService = {
  async ensureInitialized() {
    if (isRemoteEnabled()) return false;
    return seedFamilyIfNeeded();
  },

  async getAllPatientProfiles() {
    if (isRemoteEnabled()) {
      const own = await apiRequest(API_ENDPOINTS.PROFILE);
      const permissions = await this.getPermissionsMap();
      return [own, ...remoteProfiles(permissions)];
    }
    await seedFamilyIfNeeded();
    const [primary, secondary] = await Promise.all([
      storageService.getItem(STORAGE_KEYS.PROFILE, null),
      storageService.getItem(STORAGE_KEYS.PATIENT_PROFILES, []),
    ]);

    const list = [];
    if (primary) {
      list.push({
        ...primary,
        id: primary.id || PRIMARY_PATIENT_ID,
        age: calculateAge(primary.dateOfBirth),
      });
    }
    if (Array.isArray(secondary)) {
      secondary.forEach((p) => {
        if (p && p.id !== PRIMARY_PATIENT_ID) {
          list.push({
            ...p,
            age: calculateAge(p.dateOfBirth),
          });
        }
      });
    }
    return list;
  },

  async getPermissionsMap() {
    if (isRemoteEnabled() && getAuthToken()) {
      const res = await apiRequest(API_ENDPOINTS.FAMILY_MEMBERS);
      const list = Array.isArray(res) ? res : res?.members || [];
      const map = {};
      list.forEach((m) => {
        if (m?.patientId) {
          map[m.patientId] = {
            ...m,
            consentGranted: m.invitationStatus === 'Active',
            viewProfile: Boolean(m.canViewProfile),
            viewEmergencyCard: Boolean(m.canViewProfile),
            viewMedicines: Boolean(m.canViewMedicines),
            manageMedicines: Boolean(m.canManageMedicines),
            viewAlerts: Boolean(m.canReceiveMissedDoseAlerts),
            viewMedicalRecords: Boolean(m.canViewRecords),
          };
        }
      });
      return map;
    }
    await seedFamilyIfNeeded();
    const list = await storageService.getItem(STORAGE_KEYS.FAMILY_PERMISSIONS, []);
    const map = {};
    if (Array.isArray(list)) {
      list.forEach((perm) => {
        if (perm?.patientId) map[perm.patientId] = perm;
      });
    }
    return map;
  },

  async getFamilySnapshot({ dateStr = toLocalDateString(new Date()) } = {}) {
    const yesterdayStr = addDays(dateStr, -1);
    const remote = isRemoteEnabled();
    if (!remote) await seedFamilyIfNeeded();
    const grants = remote ? await this.getPermissionsMap() : null;
    const [family, members, profiles, permissionsMap] = remote ? [
      { name: 'Family Care Circle' }, Object.values(grants), remoteProfiles(grants), grants,
    ] : await Promise.all([
      storageService.getItem(STORAGE_KEYS.FAMILY, {
        id: FAMILY_ID,
        name: 'Family Care Circle',
        adminPatientId: PRIMARY_PATIENT_ID,
      }),
      storageService.getItem(STORAGE_KEYS.FAMILY_MEMBERS, []),
      this.getAllPatientProfiles(),
      this.getPermissionsMap(),
    ]);

    const profileMap = new Map(profiles.map((p) => [p.id, p]));
    const enrichedMembers = [];
    const combinedSchedule = [];
    const missedSchedule = [];
    const familyAlerts = [];

    let totalScheduledToday = 0;
    let totalTakenToday = 0;
    let totalPendingToday = 0;
    let totalMissedAlerts = 0;
    let restrictedMembersCount = 0;

    for (const member of Array.isArray(members) ? members : []) {
      const patientId = member.patientId;
      const rawProfile = profileMap.get(patientId) || null;
      const permissions =
        permissionsMap[patientId] ||
        buildDefaultPermissions({ patientId });

      const canProfile = canAccessScope(permissions, 'viewProfile');
      const canEmergency = canAccessScope(permissions, 'viewEmergencyCard');
      const canViewMeds = canAccessScope(permissions, 'viewMedicines');
      const canManageMeds = canAccessScope(permissions, 'manageMedicines');
      const canAlerts = canAccessScope(permissions, 'viewAlerts');
      const canRecords = canAccessScope(permissions, 'viewMedicalRecords');

      if (!canViewMeds || !canAlerts || !canRecords) {
        restrictedMembersCount += 1;
      }

      // Redact private profile attributes unless explicit permission exists
      const scopedProfile = rawProfile
        ? {
            id: rawProfile.id,
            fullName: rawProfile.fullName,
            photoUri: rawProfile.photoUri || null,
            age: canProfile ? rawProfile.age : null,
            gender: canProfile ? rawProfile.gender : null,
            dateOfBirth: canProfile ? rawProfile.dateOfBirth : null,
            phone: canProfile ? rawProfile.phone : null,
            email: canProfile ? rawProfile.email : null,
            address: canProfile ? rawProfile.address : null,
            height: canProfile ? rawProfile.height : '',
            weight: canProfile ? rawProfile.weight : '',
            bloodGroup: canEmergency ? rawProfile.bloodGroup : null,
            allergies: canEmergency ? rawProfile.allergies : null,
            conditions: canEmergency ? rawProfile.conditions : null,
            emergencyContactName: canEmergency ? rawProfile.emergencyContactName : null,
            emergencyContactRelation: canEmergency ? rawProfile.emergencyContactRelation : null,
            emergencyContactPhone: canEmergency ? rawProfile.emergencyContactPhone : null,
            emergencyInstructions: canEmergency ? rawProfile.emergencyInstructions : null,
          }
        : null;

      let activeMedicines = [];
      let memberSchedule = [];
      let yesterdaySchedule = [];
      let adherence = null;

      if (canViewMeds) {
        const [meds, schedToday, schedYesterday, adherenceReport] = await Promise.all([
          medicineService.getMedicines({ patientId }),
          medicineService.getScheduleForDate(dateStr, { patientId }),
          medicineService.getScheduleForDate(yesterdayStr, { patientId }),
          medicineService.getAdherenceReport('weekly', { patientId }),
        ]);

        activeMedicines = meds.filter((m) => m.status === 'Active');
        memberSchedule = schedToday.map((d) => ({
          ...d,
          displayStatus: normalizeDisplayStatus(d.status),
          patientName: rawProfile?.fullName || 'Member',
          relationship: member.relationship,
          canManage: canManageMeds,
        }));
        yesterdaySchedule = schedYesterday.map((d) => ({
          ...d,
          displayStatus: normalizeDisplayStatus(d.status),
          patientName: rawProfile?.fullName || 'Member',
          relationship: member.relationship,
          canManage: canManageMeds,
        }));
        adherence = adherenceReport.summary;

        totalScheduledToday += memberSchedule.length;
        memberSchedule.forEach((dose) => {
          if (dose.displayStatus === 'Taken') totalTakenToday += 1;
          else if (
            dose.displayStatus === 'Pending' ||
            dose.displayStatus === 'Snoozed' ||
            dose.displayStatus === 'Unconfirmed'
          ) {
            totalPendingToday += 1;
          }
          combinedSchedule.push(dose);
        });
        yesterdaySchedule.forEach((dose) => {
          if (dose.displayStatus === 'Missed') {
            missedSchedule.push(dose);
          }
        });
      }

      // Compute Member Alerts only when viewAlerts + viewMedicines are granted
      const memberAlerts = [];
      if (canAlerts && canViewMeds) {
        yesterdaySchedule.forEach((dose) => {
          if (dose.displayStatus === 'Missed') {
            totalMissedAlerts += 1;
            memberAlerts.push({
              id: `alert_missed_${dose.doseKey}`,
              severity: 'critical',
              type: 'MISSED',
              patientId,
              patientName: rawProfile?.fullName || 'Member',
              relationship: member.relationship,
              title: `Missed dose: ${dose.medicineName}`,
              message: `${dose.dosage} scheduled yesterday at ${formatTime12h(dose.scheduledTime)} was not confirmed.`,
              dose,
              canManage: canManageMeds,
            });
          }
        });

        memberSchedule.forEach((dose) => {
          if (dose.displayStatus === 'Pending' || dose.displayStatus === 'Unconfirmed') {
            memberAlerts.push({
              id: `alert_due_${dose.doseKey}`,
              severity: 'warning',
              type: 'DUE',
              patientId,
              patientName: rawProfile?.fullName || 'Member',
              relationship: member.relationship,
              title: `Dose pending: ${dose.medicineName}`,
              message: `${dose.dosage} due at ${formatTime12h(dose.scheduledTime)} (${dose.foodInstruction || 'No instruction'}).`,
              dose,
              canManage: canManageMeds,
            });
          } else if (dose.displayStatus === 'Snoozed') {
            memberAlerts.push({
              id: `alert_snooze_${dose.doseKey}`,
              severity: 'info',
              type: 'SNOOZED',
              patientId,
              patientName: rawProfile?.fullName || 'Member',
              relationship: member.relationship,
              title: `Snoozed dose: ${dose.medicineName}`,
              message: `Reminder snoozed until ${formatTime12h(dose.snoozedUntil || dose.scheduledTime)} for ${rawProfile?.fullName || 'member'}.`,
              dose,
              canManage: canManageMeds,
            });
          }
        });
      }

      familyAlerts.push(...memberAlerts);

      const grantedScopesCount = PERMISSION_SCOPES.filter((s) =>
        canAccessScope(permissions, s.key)
      ).length;

      enrichedMembers.push({
        ...member,
        profile: scopedProfile,
        permissions,
        accessFlags: {
          viewProfile: canProfile,
          viewEmergencyCard: canEmergency,
          viewMedicines: canViewMeds,
          manageMedicines: canManageMeds,
          viewAlerts: canAlerts,
          viewMedicalRecords: canRecords,
          grantedScopesCount,
          totalScopesCount: PERMISSION_SCOPES.length,
        },
        activeMedicines,
        todaySchedule: memberSchedule,
        yesterdayMissedCount: yesterdaySchedule.filter((d) => d.displayStatus === 'Missed').length,
        adherence,
        alerts: memberAlerts,
      });
    }

    combinedSchedule.sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime));
    familyAlerts.sort((a, b) => {
      const rank = { critical: 0, warning: 1, info: 2 };
      return (rank[a.severity] ?? 3) - (rank[b.severity] ?? 3);
    });

    return {
      family,
      members: enrichedMembers,
      schedule: combinedSchedule,
      missedSchedule,
      alerts: familyAlerts,
      summary: {
        memberCount: enrichedMembers.length,
        scheduledToday: totalScheduledToday,
        takenToday: totalTakenToday,
        pendingToday: totalPendingToday,
        missedAlertsCount: totalMissedAlerts,
        alertsCount: familyAlerts.length,
        restrictedMembersCount,
        adherencePct:
          totalScheduledToday > 0 ? Math.round((totalTakenToday / totalScheduledToday) * 100) : 0,
      },
    };
  },

  async addFamilyMember(input, initialPermissions = {}) {
    const validation = validateFamilyMemberForm(input);
    if (!validation.isValid) {
      const err = new Error('Please check the highlighted form fields.');
      err.validationErrors = validation.errors;
      throw err;
    }

    if (isRemoteEnabled() && getAuthToken()) {
      const roleUpper = String(input.role || 'CAREGIVER').toUpperCase();
      const roleLabel = ['ADMIN', 'CAREGIVER', 'MEMBER'].includes(roleUpper) ? roleUpper : 'CAREGIVER';
      const res = await apiRequest(API_ENDPOINTS.FAMILY_MEMBERS, {
        method: 'POST',
        body: JSON.stringify({
          memberName: input.fullName.trim(),
          relationship: input.relationship.trim(),
          phone: input.phone || '',
          email: input.email || undefined,
          dateOfBirth: input.dateOfBirth || undefined,
          bloodGroup: input.bloodGroup || undefined,
          emergencyContact: input.emergencyContactPhone || undefined,
          roleLabel,
          canViewProfile: initialPermissions.viewProfile !== undefined ? Boolean(initialPermissions.viewProfile) : true,
          canViewMedicines: Boolean(initialPermissions.viewMedicines),
          canManageMedicines: Boolean(initialPermissions.manageMedicines),
          canViewRecords: Boolean(initialPermissions.viewMedicalRecords),
          canManageAppointments: Boolean(initialPermissions.manageMedicines),
          canReceiveMissedDoseAlerts: Boolean(initialPermissions.viewAlerts),
        }),
      });
      return { member: res?.member || res };
    }

    await seedFamilyIfNeeded();

    const profiles = await storageService.getItem(STORAGE_KEYS.PATIENT_PROFILES, []);
    const members = await storageService.getItem(STORAGE_KEYS.FAMILY_MEMBERS, []);
    const perms = await storageService.getItem(STORAGE_KEYS.FAMILY_PERMISSIONS, []);

    const patientProfile = sanitizeProfilePayload(input);
    const memberRecord = {
      id: createEntityId('fm'),
      familyId: FAMILY_ID,
      patientId: patientProfile.id,
      relationship: input.relationship.trim(),
      role: input.role,
      status: 'Active',
      addedByPatientId: PRIMARY_PATIENT_ID,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Explicit permissions only: Family Admins never automatically receive medical record access
    const permissionRecord = buildDefaultPermissions({
      patientId: patientProfile.id,
      overrides: {
        consentGranted:
          initialPermissions.consentGranted !== undefined
            ? Boolean(initialPermissions.consentGranted)
            : true,
        viewProfile:
          initialPermissions.viewProfile !== undefined
            ? Boolean(initialPermissions.viewProfile)
            : true,
        viewEmergencyCard:
          initialPermissions.viewEmergencyCard !== undefined
            ? Boolean(initialPermissions.viewEmergencyCard)
            : true,
        viewMedicines: Boolean(initialPermissions.viewMedicines),
        manageMedicines: Boolean(initialPermissions.manageMedicines),
        viewAlerts: Boolean(initialPermissions.viewAlerts),
        viewMedicalRecords: Boolean(initialPermissions.viewMedicalRecords),
      },
    });

    await Promise.all([
      storageService.setItem(STORAGE_KEYS.PATIENT_PROFILES, [...profiles, patientProfile]),
      storageService.setItem(STORAGE_KEYS.FAMILY_MEMBERS, [...members, memberRecord]),
      storageService.setItem(STORAGE_KEYS.FAMILY_PERMISSIONS, [...perms, permissionRecord]),
    ]);

    await notificationService.addNotification({
      type: 'PROFILE',
      title: 'Family Member Added',
      body: `${patientProfile.fullName} (${memberRecord.relationship}) joined your Family Hub with explicit consent settings.`,
      relatedId: memberRecord.id,
    });

    return { member: memberRecord, profile: patientProfile, permissions: permissionRecord };
  },

  async updateFamilyMember(memberId, input) {
    const validation = validateFamilyMemberForm(input);
    if (!validation.isValid) {
      const err = new Error('Please check the highlighted form fields.');
      err.validationErrors = validation.errors;
      throw err;
    }

    await seedFamilyIfNeeded();
    const members = await storageService.getItem(STORAGE_KEYS.FAMILY_MEMBERS, []);
    const targetMember = members.find((m) => m.id === memberId);
    if (!targetMember) {
      throw new Error('Family member not found.');
    }

    const sanitized = sanitizeProfilePayload(input, targetMember.patientId);

    if (targetMember.patientId === PRIMARY_PATIENT_ID) {
      await storageService.setItem(STORAGE_KEYS.PROFILE, sanitized);
    } else {
      const profiles = await storageService.getItem(STORAGE_KEYS.PATIENT_PROFILES, []);
      const idx = profiles.findIndex((p) => p.id === targetMember.patientId);
      const nextProfiles =
        idx >= 0
          ? profiles.map((p) => (p.id === targetMember.patientId ? sanitized : p))
          : [...profiles, sanitized];
      await storageService.setItem(STORAGE_KEYS.PATIENT_PROFILES, nextProfiles);
    }

    const nextMembers = members.map((m) =>
      m.id === memberId
        ? {
            ...m,
            relationship:
              targetMember.patientId === PRIMARY_PATIENT_ID ? 'Self' : input.relationship.trim(),
            role: targetMember.patientId === PRIMARY_PATIENT_ID ? 'Admin' : input.role,
            updatedAt: new Date().toISOString(),
          }
        : m
    );
    await storageService.setItem(STORAGE_KEYS.FAMILY_MEMBERS, nextMembers);

    return sanitized;
  },

  async updateMemberPermissions(patientId, patch) {
    if (isRemoteEnabled() && getAuthToken()) {
      const map = await this.getPermissionsMap();
      const current = map[patientId];
      if (!current?.id) {
        throw new Error('Family permission record not found.');
      }
      const res = await apiRequest(API_ENDPOINTS.FAMILY_PERMISSIONS(current.id), {
        method: 'PUT',
        body: JSON.stringify({
          canViewProfile: patch.viewProfile,
          canViewMedicines: patch.viewMedicines,
          canManageMedicines: patch.manageMedicines,
          canViewRecords: patch.viewMedicalRecords,
          canReceiveMissedDoseAlerts: patch.viewAlerts,
        }),
      });
      return res?.member || res;
    }
    await seedFamilyIfNeeded();
    const perms = await storageService.getItem(STORAGE_KEYS.FAMILY_PERMISSIONS, []);
    const existing = perms.find((p) => p.patientId === patientId);
    const now = new Date().toISOString();

    let nextPerm;
    if (existing) {
      nextPerm = {
        ...existing,
        ...patch,
        // Enforce dependent rules cleanly: managing medicines implies viewing medicines
        viewMedicines:
          patch.manageMedicines === true ? true : patch.viewMedicines ?? existing.viewMedicines,
        manageMedicines:
          patch.viewMedicines === false
            ? false
            : patch.manageMedicines ?? existing.manageMedicines,
        lastReviewedAt: now,
        updatedAt: now,
      };
    } else {
      nextPerm = buildDefaultPermissions({ patientId, overrides: patch });
    }

    const nextList = existing
      ? perms.map((p) => (p.patientId === patientId ? nextPerm : p))
      : [...perms, nextPerm];

    await storageService.setItem(STORAGE_KEYS.FAMILY_PERMISSIONS, nextList);
    return nextPerm;
  },

  async removeFamilyMember(memberId) {
    if (isRemoteEnabled() && getAuthToken()) {
      await apiRequest(API_ENDPOINTS.FAMILY_MEMBER_DETAIL(memberId), { method: 'DELETE' });
      return true;
    }
    await seedFamilyIfNeeded();
    const members = await storageService.getItem(STORAGE_KEYS.FAMILY_MEMBERS, []);
    const target = members.find((m) => m.id === memberId);
    if (!target) {
      throw new Error('Family member not found.');
    }
    if (target.patientId === PRIMARY_PATIENT_ID) {
      throw new Error('The primary patient account cannot be removed from Family Hub.');
    }

    const [profiles, perms, allMeds, allIntakes] = await Promise.all([
      storageService.getItem(STORAGE_KEYS.PATIENT_PROFILES, []),
      storageService.getItem(STORAGE_KEYS.FAMILY_PERMISSIONS, []),
      medicineService.getAllMedicines(),
      medicineService.getIntakeRecords(),
    ]);

    const memberMeds = allMeds.filter((m) => m.patientId === target.patientId);
    for (const med of memberMeds) {
      await notificationService.cancelScheduledNotifications(med.notificationIds);
    }

    await Promise.all([
      storageService.setItem(
        STORAGE_KEYS.FAMILY_MEMBERS,
        members.filter((m) => m.id !== memberId)
      ),
      storageService.setItem(
        STORAGE_KEYS.PATIENT_PROFILES,
        profiles.filter((p) => p.id !== target.patientId)
      ),
      storageService.setItem(
        STORAGE_KEYS.FAMILY_PERMISSIONS,
        perms.filter((p) => p.patientId !== target.patientId)
      ),
      storageService.setItem(
        STORAGE_KEYS.MEDICINES,
        allMeds.filter((m) => m.patientId !== target.patientId)
      ),
      storageService.setItem(
        STORAGE_KEYS.INTAKES,
        allIntakes.filter((i) => i.patientId !== target.patientId)
      ),
    ]);

    return true;
  },

  async recordFamilyDoseAction({ dose, action, delayMinutes = 15 }) {
    if (!dose?.patientId) {
      throw new Error('Dose patient reference is missing.');
    }
    const permissionsMap = await this.getPermissionsMap();
    const perm = permissionsMap[dose.patientId];
    if (!canAccessScope(perm, 'manageMedicines')) {
      throw new Error(
        'Access denied: you do not have permission to manage doses for this patient.'
      );
    }

    if (action === 'Taken' || action === 'Skipped') {
      return medicineService.recordDoseStatus({
        patientId: dose.patientId,
        medicineId: dose.medicineId,
        medicineName: dose.medicineName,
        dosage: dose.dosage,
        date: dose.date,
        scheduledTime: dose.scheduledTime,
        status: action,
      });
    }

    if (action === 'Snooze') {
      return medicineService.snoozeDose(dose, delayMinutes);
    }

    throw new Error(`Unsupported dose action: ${action}`);
  },
};
