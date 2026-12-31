import { Platform, Vibration } from 'react-native';
import { createEntityId, STORAGE_KEYS, storageService } from './storageService';
import { medicineService } from './medicineService';
import { notificationService } from './notificationService';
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

export const SNOOZE_INTERVALS = [0, 5, 10, 15, 30, 60];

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
const changeListeners = new Set();

function emitReminderChange() {
  changeListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // Never allow one subscriber failure to break others
    }
  });
}

export function getMealInstructionMeta(instruction = '') {
  const raw = String(instruction || '').trim();
  if (!raw || raw.toLowerCase() === 'no instruction') return null;

  const lower = raw.toLowerCase();
  if (lower.includes('breakfast')) return { iconKey: 'sunrise', label: raw };
  if (lower.includes('lunch')) return { iconKey: 'sun', label: raw };
  if (lower.includes('dinner')) return { iconKey: 'moon', label: raw };
  if (lower.includes('without food')) return { iconKey: 'utensilsCrossed', label: raw };
  if (lower.includes('with food')) return { iconKey: 'utensils', label: raw };
  return { iconKey: 'clock', label: raw };
}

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
  if (medicine.medicinePhotoUrl) return medicine.medicinePhotoUrl;
  if (medicine.imageUri) return medicine.imageUri;
  const att = medicine.prescriptionAttachment;
  if (att?.uri && (!att.mimeType || att.mimeType.startsWith('image/'))) {
    return att.uri;
  }
  return null;
}

export const medicineReminderService = {
  subscribeReminderChanges(listener) {
    if (typeof listener !== 'function') return () => {};
    changeListeners.add(listener);
    return () => {
      changeListeners.delete(listener);
    };
  },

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
    emitReminderChange();
    return next;
  },

  async getReminders() {
    const list = await storageService.getItem(STORAGE_KEYS.MEDICINE_REMINDERS, []);
    return Array.isArray(list) ? list : [];
  },

  async isDoseAlreadyTaken(medicineId, date, scheduledTime) {
    if (!medicineId || !date || !scheduledTime) return false;
    const dedupeKey = `med_rem__${medicineId}__${date}__${scheduledTime}`;
    const reminders = await this.getReminders();
    const found = reminders.find((r) => r.dedupeKey === dedupeKey);
    if (found?.status === 'Taken' || found?.status === 'Skipped') return true;

    try {
      const schedule = await medicineService.getScheduleForDate(date);
      const slot = schedule.find(
        (d) => d.medicineId === medicineId && d.scheduledTime === scheduledTime
      );
      return slot?.status === 'Taken' || slot?.status === 'Skipped';
    } catch {
      return false;
    }
  },

  async getNextSnoozeDelayMs(now = new Date()) {
    const todayStr = toLocalDateString(now);
    const nowMs = now.getTime();
    const reminders = await this.getReminders();
    let minDelay = null;

    for (const r of reminders) {
      if (r.status !== 'Snoozed' || !r.snoozedUntilAt) continue;
      if (r.scheduledDate && r.scheduledDate !== todayStr) continue;
      const targetMs = new Date(r.snoozedUntilAt).getTime();
      if (!Number.isFinite(targetMs)) continue;
      const delay = Math.max(250, targetMs - nowMs);
      if (minDelay === null || delay < minDelay) {
        minDelay = delay;
      }
    }

    return minDelay;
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
      instructions: (medicine.instructions || medicine.notes || '').trim(),
      scheduledDate: date,
      scheduledTime,
      status: 'Pending', // 'Pending' | 'Taken' | 'Skipped' | 'Snoozed' | 'Dismissed'
      skipReason: '',
      actionAt: null,
      takenAt: null,
      snoozeMinutes: null,
      snoozeCount: 0,
      snoozedUntilAt: null,
      scheduledOsNotificationId: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const updated = [record, ...existing].slice(0, 200);
    await storageService.setItem(STORAGE_KEYS.MEDICINE_REMINDERS, updated);
    return record;
  },

  async updateReminderStatus(dedupeKey, patch = {}) {
    const existing = await this.getReminders();
    const nowIso = new Date().toISOString();
    const {
      status,
      skipReason,
      takenAt,
      snoozeMinutes,
      snoozeCount,
      snoozedUntilAt,
      scheduledOsNotificationId,
      isSnooze,
      isOverdue,
    } = patch;

    let updatedRecord = null;
    const updated = existing.map((r) => {
      if (r.dedupeKey !== dedupeKey) return r;
      updatedRecord = {
        ...r,
        ...(status !== undefined ? { status } : {}),
        ...(skipReason !== undefined ? { skipReason } : {}),
        ...(takenAt !== undefined ? { takenAt } : {}),
        ...(snoozeMinutes !== undefined ? { snoozeMinutes } : {}),
        ...(snoozeCount !== undefined ? { snoozeCount } : {}),
        ...(snoozedUntilAt !== undefined ? { snoozedUntilAt } : {}),
        ...(scheduledOsNotificationId !== undefined ? { scheduledOsNotificationId } : {}),
        ...(isSnooze !== undefined ? { isSnooze } : {}),
        ...(isOverdue !== undefined ? { isOverdue } : {}),
        actionAt: nowIso,
        updatedAt: nowIso,
      };
      return updatedRecord;
    });
    await storageService.setItem(STORAGE_KEYS.MEDICINE_REMINDERS, updated);
    emitReminderChange();
    return updatedRecord;
  },

  /**
   * Keeps historical Taken/Skipped records intact while updating or pruning
   * Pending/Snoozed/Dismissed reminders when a medicine is edited.
   */
  async syncMedicineRemindersOnUpdate(medicine) {
    if (!medicine?.id) return;
    const existing = await this.getReminders();
    const validTimings = new Set(medicine.timings || []);
    const photoUrl = getMedicinePhotoUri(medicine);
    const quantity =
      medicine.quantity || extractTabletQuantity(medicine.dosage, medicine.type);
    const nowIso = new Date().toISOString();

    const next = existing.filter((r) => {
      if (r.medicineId !== medicine.id) return true;
      if (r.status === 'Taken' || r.status === 'Skipped') return true;
      if (medicine.status !== 'Active') return false;
      if (!validTimings.has(r.scheduledTime)) return false;
      if (medicine.startDate && r.scheduledDate < medicine.startDate) return false;
      if (medicine.endDate && r.scheduledDate > medicine.endDate) return false;
      return true;
    }).map((r) => {
      if (r.medicineId !== medicine.id || r.status === 'Taken' || r.status === 'Skipped') {
        return r;
      }
      return {
        ...r,
        medicineName: medicine.name,
        medicinePhotoUrl: photoUrl,
        medicineType: medicine.type || 'Tablet',
        dosage: medicine.dosage,
        quantity,
        foodInstruction: medicine.foodInstruction || 'No instruction',
        instructions: (medicine.instructions || medicine.notes || '').trim(),
        updatedAt: nowIso,
      };
    });

    await storageService.setItem(STORAGE_KEYS.MEDICINE_REMINDERS, next);
    emitReminderChange();
  },

  async removePendingRemindersForMedicine(medicineId) {
    if (!medicineId) return;
    const existing = await this.getReminders();
    const next = existing.filter(
      (r) =>
        r.medicineId !== medicineId ||
        r.status === 'Taken' ||
        r.status === 'Skipped'
    );
    await storageService.setItem(STORAGE_KEYS.MEDICINE_REMINDERS, next);
    emitReminderChange();
  },

  async markReminderTaken(reminder) {
    const nowIso = new Date().toISOString();
    await notificationService.cancelSnoozeNotification({
      medicineId: reminder.medicineId,
      date: reminder.scheduledDate,
      scheduledTime: reminder.scheduledTime,
    });
    await medicineService.recordDoseStatus({
      medicineId: reminder.medicineId,
      medicineName: reminder.medicineName,
      dosage: reminder.dosage,
      date: reminder.scheduledDate,
      scheduledTime: reminder.scheduledTime,
      status: 'Taken',
    });
    return this.updateReminderStatus(reminder.dedupeKey, {
      status: 'Taken',
      takenAt: nowIso,
      snoozeMinutes: null,
      snoozedUntilAt: null,
      scheduledOsNotificationId: null,
      isSnooze: false,
      isOverdue: false,
    });
  },

  async markReminderSkipped(reminder, skipReason = '') {
    await notificationService.cancelSnoozeNotification({
      medicineId: reminder.medicineId,
      date: reminder.scheduledDate,
      scheduledTime: reminder.scheduledTime,
    });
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
      snoozeMinutes: null,
      snoozedUntilAt: null,
      scheduledOsNotificationId: null,
    });
  },

  async snoozeReminder(reminder, delayMinutes) {
    const settings = await this.getSettings();
    const rawMinutes =
      delayMinutes !== undefined && delayMinutes !== null
        ? Number(delayMinutes)
        : Number(settings.snoozeMinutes ?? 15);
    const minutes = Number.isFinite(rawMinutes) ? Math.max(0, Math.round(rawMinutes)) : 15;

    const existingList = await this.getReminders();
    const current = existingList.find((r) => r.dedupeKey === reminder.dedupeKey);
    const nextCount = (current?.snoozeCount ?? reminder.snoozeCount ?? 0) + 1;

    await notificationService.cancelSnoozeNotification({
      medicineId: reminder.medicineId,
      date: reminder.scheduledDate,
      scheduledTime: reminder.scheduledTime,
    });

    const dosePayload = {
      medicineId: reminder.medicineId,
      medicineName: reminder.medicineName,
      dosage: reminder.dosage,
      foodInstruction: reminder.foodInstruction || 'No instruction',
      instructions: (reminder.instructions || reminder.notes || '').trim(),
      medicinePhotoUrl: reminder.medicinePhotoUrl || null,
      date: reminder.scheduledDate,
      scheduledTime: reminder.scheduledTime,
    };

    const result = await medicineService.snoozeDose(dosePayload, minutes);
    const snoozedUntilAt =
      result?.record?.snoozedUntilAt ||
      new Date(Date.now() + (minutes === 0 ? 1500 : minutes * 60 * 1000)).toISOString();
    const scheduledOsNotificationId = result?.reminderResult?.scheduledOsNotificationId || null;

    return this.updateReminderStatus(reminder.dedupeKey, {
      status: 'Snoozed',
      skipReason: minutes === 0 ? 'Snoozed (Immediate)' : `Snoozed ${minutes} min`,
      snoozeMinutes: minutes,
      snoozeCount: nextCount,
      snoozedUntilAt,
      scheduledOsNotificationId,
      isSnooze: true,
    });
  },

  /**
   * Dismisses the reminder UI without marking the medication as taken.
   * Preserves the dose's Pending status in medicineService.
   */
  async dismissReminder(reminder) {
    if (!reminder?.dedupeKey) return null;
    return this.updateReminderStatus(reminder.dedupeKey, {
      status: 'Dismissed',
    });
  },

  /**
   * Triggers distinct tactile haptic feedback when the user selects an action.
   */
  triggerActionHaptic(action) {
    if (Platform.OS === 'web') return;
    try {
      if (action === 'TAKEN') {
        Vibration.vibrate([0, 60, 50, 110]);
      } else if (action === 'SKIP') {
        Vibration.vibrate([0, 90, 40, 90]);
      } else if (action === 'LATER' || action === 'SNOOZE') {
        Vibration.vibrate(70);
      } else {
        Vibration.vibrate(40);
      }
    } catch {
      // Ignore if device haptic motor is unavailable
    }
  },

  /**
   * Finds all due doses for today (overdue up to 180 min) and snoozed doses whose
   * snoozedUntilAt has elapsed. Skips Taken/Skipped doses forever so they never repeat.
   */
  async findDueUntriggeredDoses(now = new Date()) {
    const settings = await this.getSettings();
    if (!settings.fullScreenInForeground) return [];

    const todayStr = toLocalDateString(now);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const nowMs = now.getTime();

    const [schedule, reminders, medicines] = await Promise.all([
      medicineService.getScheduleForDate(todayStr),
      this.getReminders(),
      medicineService.getMedicines(),
    ]);

    const reminderByKey = new Map(reminders.map((r) => [r.dedupeKey, r]));
    const medMap = new Map(medicines.map((m) => [m.id, m]));
    const dueList = [];

    for (const dose of schedule) {
      if (dose.status === 'Taken' || dose.status === 'Skipped') continue;
      const parsed = parseTime24(dose.scheduledTime);
      if (!parsed) continue;
      const slotMinutes = parsed.hour * 60 + parsed.minute;
      const diff = nowMinutes - slotMinutes;
      const dedupeKey = `med_rem__${dose.medicineId}__${dose.date}__${dose.scheduledTime}`;
      const existingReminder = reminderByKey.get(dedupeKey);
      const med = medMap.get(dose.medicineId);

      if (existingReminder) {
        if (existingReminder.status === 'Taken' || existingReminder.status === 'Skipped') {
          continue;
        }
        if (existingReminder.status === 'Snoozed' && existingReminder.snoozedUntilAt) {
          const snoozeTargetMs = new Date(existingReminder.snoozedUntilAt).getTime();
          if (Number.isFinite(snoozeTargetMs) && nowMs >= snoozeTargetMs) {
            dueList.push({
              ...existingReminder,
              medicineName: med?.name || existingReminder.medicineName,
              dosage: med?.dosage || existingReminder.dosage,
              foodInstruction: med?.foodInstruction || existingReminder.foodInstruction,
              instructions: (
                med?.instructions ||
                med?.notes ||
                existingReminder.instructions ||
                ''
              ).trim(),
              medicinePhotoUrl: getMedicinePhotoUri(med) || existingReminder.medicinePhotoUrl,
              isSnooze: true,
              isOverdue: diff > 15,
            });
          }
        }
        continue;
      }

      if (diff >= 0 && diff <= 180 && med) {
        const created = await this.createOrGetReminder({
          medicine: med,
          date: dose.date,
          scheduledTime: dose.scheduledTime,
        });
        if (created) {
          dueList.push({
            ...created,
            isSnooze: false,
            isOverdue: diff > 15,
          });
        }
      }
    }

    return dueList;
  },

  async findDueUntriggeredDose(now = new Date()) {
    const list = await this.findDueUntriggeredDoses(now);
    return list[0] || null;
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
