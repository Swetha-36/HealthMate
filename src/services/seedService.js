import { STORAGE_KEYS, storageService } from './storageService';
import { addDays, calculateAge, toLocalDateString } from '../utils/dateUtils';
import { notificationService } from './notificationService';
import { DEMO_CREDENTIALS } from '../constants/demoData';

/**
 * Seeds realistic sample patient data on first launch only.
 * Includes an elderly patient profile, multi-dose chronic care medicines,
 * realistic 14-day intake history, appointments, sample documents, and notifications.
 */
export async function ensureSeedData() {
  const initialized = await storageService.getItem(STORAGE_KEYS.INITIALIZED, false);
  if (initialized) return false;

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
          // Create realistic occasional skipped or missed doses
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

  // If current local time is after 08:00, mark morning Metformin 08:00 as Taken so today's summary shows progress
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
      id: 'appt_1',
      doctorName: 'Dr. Helena Carter',
      specialty: 'Internal Medicine & Diabetes',
      hospitalName: 'St. Jude Medical Center',
      date: addDays(todayStr, 3),
      time: '10:30',
      reason: 'Quarterly HbA1c & blood pressure follow-up',
      notes: 'Bring recent fasting blood sugar log and current prescription.',
      status: 'Upcoming',
      notificationId: null,
      createdAt: today.toISOString(),
      updatedAt: today.toISOString(),
    },
    {
      id: 'appt_2',
      doctorName: 'Dr. Marcus Patel',
      specialty: 'Cardiology',
      hospitalName: 'HeartCare Clinic Downtown',
      date: addDays(todayStr, 11),
      time: '15:00',
      reason: 'Annual ECG and lipid profile review',
      notes: 'Fast 10 hours prior if lab draw is scheduled.',
      status: 'Upcoming',
      notificationId: null,
      createdAt: today.toISOString(),
      updatedAt: today.toISOString(),
    },
    {
      id: 'appt_3',
      doctorName: 'Dr. Helena Carter',
      specialty: 'Internal Medicine',
      hospitalName: 'St. Jude Medical Center',
      date: addDays(todayStr, -18),
      time: '11:00',
      reason: 'Medication dosage review',
      notes: 'Continued Metformin 500 mg twice daily.',
      status: 'Completed',
      notificationId: null,
      createdAt: today.toISOString(),
      updatedAt: today.toISOString(),
    },
    {
      id: 'appt_4',
      doctorName: 'Dr. Clara Gomez',
      specialty: 'Ophthalmology',
      hospitalName: 'ClearView Eye Institute',
      date: addDays(todayStr, -5),
      time: '14:00',
      reason: 'Diabetic eye screening',
      notes: 'Rescheduled due to family travel.',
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
  await storageService.setItem(STORAGE_KEYS.INITIALIZED, true);

  // Schedule local reminders if permission already granted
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
  await storageService.removeItem(STORAGE_KEYS.INITIALIZED);
  await ensureSeedData();
  return true;
}
