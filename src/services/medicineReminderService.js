import { Platform, Vibration } from 'react-native';
import { createEntityId, STORAGE_KEYS, storageService } from './storageService';
import { medicineService } from './medicineService';
import { profileService } from './profileService';
import { parseTime24, toLocalDateString } from '../utils/dateUtils';

export const REMINDER_TONES = [
  { value: 'gentle_chime', label: 'Gentle Chime', freq: 523.25 },
  { value: 'clinical_bell', label: 'Clinical Bell', freq: 659.25 },
  { value: 'urgent_pulse', label: 'Urgent Pulse', freq: 783.99 },
  { value: 'default', label: 'System Default', freq: 440 },
];

export const VIBRATION_PATTERNS = [
  { value: 'gentle', label: 'Gentle', pattern: [0, 250, 400, 250] },
  { value: 'standard', label: 'Standard (Call-Style)', pattern: [0, 500, 500, 500] },
  { value: 'heartbeat', label: 'Heartbeat', pattern: [0, 200, 150, 350, 600] },
  { value: 'strong', label: 'Strong Continuous', pattern: [0, 700, 300, 700] },
];

export const SNOOZE_INTERVALS = [5, 10, 15, 30, 60];

export const DEFAULT_REMINDER_SETTINGS = {
  soundEnabled: true,
  tone: 'gentle_chime',
  vibrationEnabled: true,
  vibrationPattern: 'standard',
  snoozeMinutes: 15,
  fullScreenInForeground: true,
  showTabletPhoto: true,
  showPrescriptionNotes: true,
};

let activeWebAudioCtx = null;
let activeWebToneInterval = null;

export function extractTabletQuantity(dosage = '', type = 'Tablet') {
  const match = /\(([^)]+)\)/.exec(String(dosage));
  if (match && match[1]) return match[1].trim();
  const numMatch = /(\d+(?:\.\d+)?\s*(?:tablet|tablets|capsule|capsules|ml|drops|puff|puffs|unit|units))/i.exec(
    String(dosage)
  );
  if (numMatch && numMatch[1]) return numMatch[1].trim();
  return `1 ${String(type || 'Dose').toLowerCase()}`;
}

export function getMedicinePhotoUri(medicine) {
  if (!medicine) return null;
  if (medicine.photoUri) return medicine.photoUri;
  if (medicine.photoUrl) return medicine.photoUrl;
  if (medicine.imageUri) return medicine.imageUri;
  const att = medicine.prescriptionAttachment;
  if (att?.uri && (!att.mimeType || att.mimeType.startsWith('image/'))) {
    return att.uri;
  }
  return null;
}

export const medicineReminderService = {
  async getSettings() {
    const saved = await storageService.getItem(
      STORAGE_KEYS.MEDICINE_REMINDER_SETTINGS,
      null
    );
    return { ...DEFAULT_REMINDER_SETTINGS, ...(saved || {}) };
  },

  async updateSettings(patch) {
    const current = await this.getSettings();
    const next = { ...current, ...patch };
    await storageService.setItem(STORAGE_KEYS.MEDICINE_REMINDER_SETTINGS, next);
    return next;
  },

  async getReminders() {
    const list = await storageService.getItem(STORAGE_KEYS.MEDICINE_REMINDERS, []);
    return Array.isArray(list) ? list : [];
  },

  async createOrGetReminder({ medicine, date, scheduledTime, patientId = null }) {
    if (!medicine || !date || !scheduledTime) return null;

    const dedupeKey = `med_rem__${medicine.id}__${date}__${scheduledTime}`;
    const existing = await this.getReminders();
    const found = existing.find((r) => r.dedupeKey === dedupeKey);
    if (found) return found;

    const resolvedPatientId =
      patientId || (await profileService.getProfile())?.id || 'patient_primary';

    const record = {
      id: createEntityId('mrem'),
      dedupeKey,
      patientId: resolvedPatientId,
      medicineId: medicine.id,
      medicineName: medicine.name,
      medicinePhotoUrl: getMedicinePhotoUri(medicine),
      medicineType: medicine.type || 'Tablet',
      dosage: medicine.dosage,
      quantity: medicine.quantity || extractTabletQuantity(medicine.dosage, medicine.type),
      foodInstruction: medicine.foodInstruction || 'No instruction',
      instructions: medicine.instructions || '',
      scheduledDate: date,
      scheduledTime,
      status: 'Pending', // 'Pending' | 'Taken' | 'Skipped' | 'Snoozed'
      skipReason: '',
      actionAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const updated = [record, ...existing].slice(0, 200);
    await storageService.setItem(STORAGE_KEYS.MEDICINE_REMINDERS, updated);
    return record;
  },

  async updateReminderStatus(dedupeKey, { status, skipReason = '' }) {
    const existing = await this.getReminders();
    const nowIso = new Date().toISOString();
    const updated = existing.map((r) =>
      r.dedupeKey === dedupeKey
        ? {
            ...r,
            status,
            skipReason: skipReason || r.skipReason || '',
            actionAt: nowIso,
            updatedAt: nowIso,
          }
        : r
    );
    await storageService.setItem(STORAGE_KEYS.MEDICINE_REMINDERS, updated);
    return updated.find((r) => r.dedupeKey === dedupeKey) || null;
  },

  async markReminderTaken(reminder) {
    await medicineService.recordDoseStatus({
      medicineId: reminder.medicineId,
      medicineName: reminder.medicineName,
      dosage: reminder.dosage,
      date: reminder.scheduledDate,
      scheduledTime: reminder.scheduledTime,
      status: 'Taken',
    });
    return this.updateReminderStatus(reminder.dedupeKey, { status: 'Taken' });
  },

  async markReminderSkipped(reminder, skipReason = '') {
    await medicineService.recordDoseStatus({
      medicineId: reminder.medicineId,
      medicineName: reminder.medicineName,
      dosage: reminder.dosage,
      date: reminder.scheduledDate,
      scheduledTime: reminder.scheduledTime,
      status: 'Skipped',
      note: skipReason,
    });
    return this.updateReminderStatus(reminder.dedupeKey, {
      status: 'Skipped',
      skipReason,
    });
  },

  async snoozeReminder(reminder, delayMinutes) {
    const settings = await this.getSettings();
    const minutes = delayMinutes || settings.snoozeMinutes || 15;
    await medicineService.snoozeDose(
      {
        medicineId: reminder.medicineId,
        medicineName: reminder.medicineName,
        dosage: reminder.dosage,
        date: reminder.scheduledDate,
        scheduledTime: reminder.scheduledTime,
      },
      minutes
    );
    return this.updateReminderStatus(reminder.dedupeKey, {
      status: 'Snoozed',
      skipReason: `Snoozed ${minutes} min`,
    });
  },

  /**
   * Finds any due dose for today (within -2 to +15 minutes of scheduled time)
   * that has not yet been triggered or answered. Prevents duplicate alerts.
   */
  async findDueUntriggeredDose(now = new Date()) {
    const settings = await this.getSettings();
    if (!settings.fullScreenInForeground) return null;

    const todayStr = toLocalDateString(now);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    const [schedule, reminders, medicines] = await Promise.all([
      medicineService.getScheduleForDate(todayStr),
      this.getReminders(),
      medicineService.getMedicines(),
    ]);

    const triggeredSet = new Set(reminders.map((r) => r.dedupeKey));
    const medMap = new Map(medicines.map((m) => [m.id, m]));

    for (const dose of schedule) {
      if (dose.status === 'Taken' || dose.status === 'Skipped') continue;
      const parsed = parseTime24(dose.scheduledTime);
      if (!parsed) continue;
      const slotMinutes = parsed.hour * 60 + parsed.minute;
      const diff = nowMinutes - slotMinutes;

      // Trigger if current local time is at or within 10 minutes after scheduled time
      if (diff >= 0 && diff <= 10) {
        const dedupeKey = `med_rem__${dose.medicineId}__${dose.date}__${dose.scheduledTime}`;
        if (!triggeredSet.has(dedupeKey)) {
          const med = medMap.get(dose.medicineId);
          if (med) {
            return this.createOrGetReminder({
              medicine: med,
              date: dose.date,
              scheduledTime: dose.scheduledTime,
            });
          }
        }
      }
    }

    return null;
  },

  startAlertFeedback(settings) {
    this.stopAlertFeedback();

    if (settings?.vibrationEnabled && Platform.OS !== 'web') {
      const preset =
        VIBRATION_PATTERNS.find((v) => v.value === settings.vibrationPattern) ||
        VIBRATION_PATTERNS[1];
      try {
        Vibration.vibrate(preset.pattern, true);
      } catch (err) {
        console.warn('Vibration unavailable:', err);
      }
    }

    if (settings?.soundEnabled && Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          activeWebAudioCtx = new AudioCtx();
          const toneMeta =
            REMINDER_TONES.find((t) => t.value === settings.tone) || REMINDER_TONES[0];
          const playChime = () => {
            if (!activeWebAudioCtx) return;
            const osc = activeWebAudioCtx.createOscillator();
            const gain = activeWebAudioCtx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(toneMeta.freq, activeWebAudioCtx.currentTime);
            gain.gain.setValueAtTime(0.001, activeWebAudioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.18, activeWebAudioCtx.currentTime + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.001, activeWebAudioCtx.currentTime + 0.7);
            osc.connect(gain);
            gain.connect(activeWebAudioCtx.destination);
            osc.start();
            osc.stop(activeWebAudioCtx.currentTime + 0.75);
          };
          playChime();
          activeWebToneInterval = setInterval(playChime, 2200);
        }
      } catch (err) {
        console.warn('Web audio chime unavailable:', err);
      }
    }
  },

  stopAlertFeedback() {
    try {
      if (Platform.OS !== 'web') {
        Vibration.cancel();
      }
    } catch (err) {
      console.warn('Could not cancel vibration:', err);
    }

    if (activeWebToneInterval) {
      clearInterval(activeWebToneInterval);
      activeWebToneInterval = null;
    }
    if (activeWebAudioCtx) {
      try {
        activeWebAudioCtx.close();
      } catch {
        // Ignore already-closed audio context
      }
      activeWebAudioCtx = null;
    }
  },
};
