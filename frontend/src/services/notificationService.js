import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import {
  API_ENDPOINTS,
  apiRequest,
  getAuthToken,
  isRemoteEnabled,
} from './apiClient';
import { createEntityId, STORAGE_KEYS, storageService } from './storageService';
import {
  addDays,
  combineDateAndTime,
  formatTime12h,
  parseTime24,
  toLocalDateString,
} from '../utils/dateUtils';

const CHANNEL_ID = 'mediconnect-reminders';

const VIBRATION_MAP = {
  gentle: [0, 250, 400, 250],
  standard: [0, 500, 500, 500],
  heartbeat: [0, 200, 150, 350, 600],
  strong: [0, 700, 300, 700],
};

async function getMedicineReminderPrefs() {
  const saved = await storageService.getItem(STORAGE_KEYS.MEDICINE_REMINDER_SETTINGS, null);
  return {
    soundEnabled: saved?.soundEnabled ?? true,
    vibrationEnabled: saved?.vibrationEnabled ?? true,
    vibrationPattern: saved?.vibrationPattern || 'standard',
  };
}

// Configure SDK 58 foreground notification presentation
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export const notificationService = {
  async initializeChannel() {
    if (Platform.OS === 'android') {
      try {
        const prefs = await getMedicineReminderPrefs();
        // AndroidImportance.MAX === 7 in expo-notifications SDK 58
        await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
          name: 'Medicine & Appointment Reminders',
          importance: 7,
          vibrationPattern: prefs.vibrationEnabled
            ? VIBRATION_MAP[prefs.vibrationPattern] || VIBRATION_MAP.standard
            : [0],
          lightColor: '#087F73',
          sound: prefs.soundEnabled ? 'default' : null,
        });
      } catch (error) {
        console.warn('Could not configure Android notification channel:', error);
      }
    }
  },

  async getPermissionStatus() {
    try {
      const { status, canAskAgain } = await Notifications.getPermissionsAsync();
      return {
        granted: status === 'granted',
        status,
        canAskAgain: Boolean(canAskAgain),
      };
    } catch (error) {
      console.warn('Failed to get notification permission status:', error);
      return { granted: false, status: 'unavailable', canAskAgain: false };
    }
  },

  async requestPermissions() {
    try {
      await this.initializeChannel();
      const current = await Notifications.getPermissionsAsync();
      if (current.status === 'granted') {
        return { granted: true, status: 'granted', canAskAgain: true };
      }
      const { status, canAskAgain } = await Notifications.requestPermissionsAsync({
        ios: {
          allowAlert: true,
          allowBadge: false,
          allowSound: true,
        },
      });
      return {
        granted: status === 'granted',
        status,
        canAskAgain: Boolean(canAskAgain),
      };
    } catch (error) {
      console.warn('Failed to request notification permissions:', error);
      return { granted: false, status: 'error', canAskAgain: false };
    }
  },

  async scheduleMedicineReminders(medicine) {
    const result = await this.scheduleMedicineRemindersDetailed(medicine);
    return result.notificationIds;
  },

  async scheduleMedicineRemindersDetailed(medicine) {
    if (!medicine || medicine.status !== 'Active') {
      return {
        notificationIds: [],
        scheduledCount: 0,
        permissionGranted: true,
        reason: 'Medicine is not active.',
      };
    }

    if (Platform.OS === 'web') {
      return {
        notificationIds: [],
        scheduledCount: 0,
        permissionGranted: false,
        platformUnsupported: true,
        reason: 'System push scheduling is not supported on web browsers; in-app foreground reminders remain active.',
      };
    }

    let permission = await this.getPermissionStatus();
    if (!permission.granted && permission.canAskAgain) {
      permission = await this.requestPermissions();
    }

    if (!permission.granted) {
      return {
        notificationIds: [],
        scheduledCount: 0,
        permissionGranted: false,
        reason: 'Notification permission is denied. Enable notifications in device Settings to receive medicine alerts.',
      };
    }

    await this.initializeChannel();
    const prefs = await getMedicineReminderPrefs();

    const todayStr = toLocalDateString(new Date());
    const startDate = medicine.startDate ? medicine.startDate.trim() : todayStr;
    const endDate = medicine.endDate ? medicine.endDate.trim() : '';

    if (endDate && endDate < todayStr) {
      return {
        notificationIds: [],
        scheduledCount: 0,
        permissionGranted: true,
        reason: 'Medicine end date is in the past; no future reminders scheduled.',
      };
    }

    const photoUri =
      medicine.photoUri ||
      medicine.photoUrl ||
      medicine.imageUri ||
      (medicine.prescriptionAttachment?.uri &&
      (!medicine.prescriptionAttachment.mimeType ||
        medicine.prescriptionAttachment.mimeType.startsWith('image/'))
        ? medicine.prescriptionAttachment.uri
        : null);

    const buildContent = (normalizedTime, dateStr = null) => {
      const extraNote = (medicine.instructions || medicine.notes || '').trim();
      const lines = [
        medicine.name,
        `Dosage: ${medicine.dosage}`,
        `Time: ${formatTime12h(normalizedTime)}`,
      ];
      if (medicine.foodInstruction && medicine.foodInstruction !== 'No instruction') {
        lines.push(`Meal Instruction: ${medicine.foodInstruction}`);
      }
      if (extraNote) {
        lines.push(`Notes: ${extraNote}`);
      }
      lines.push('Tap to mark Taken or Snooze.');

      const content = {
        title: 'Time for your medicine! 💊',
        body: lines.join('\n'),
        sound: prefs.soundEnabled ? 'default' : undefined,
        data: {
          type: 'MEDICINE_REMINDER',
          medicineId: medicine.id,
          medicineName: medicine.name,
          dosage: medicine.dosage,
          foodInstruction: medicine.foodInstruction || 'No instruction',
          instructions: extraNote,
          medicinePhotoUrl: photoUri,
          scheduledTime: normalizedTime,
          ...(dateStr ? { date: dateStr } : {}),
        },
      };

      if (Platform.OS === 'ios' && photoUri && photoUri.startsWith('file://')) {
        content.attachments = [{ identifier: 'medicine-photo', url: photoUri }];
      }
      return content;
    };

    const scheduledIds = [];
    const errors = [];
    const now = new Date();

    // If startDate is today or earlier and no endDate is set, use stable DAILY triggers
    const useDailyTriggers = startDate <= todayStr && !endDate;

    if (useDailyTriggers) {
      for (const timeStr of medicine.timings || []) {
        const parsed = parseTime24(timeStr);
        if (!parsed) continue;
        const stableId = `med_notif__${medicine.id}__${parsed.normalized}`;
        try {
          await Notifications.cancelScheduledNotificationAsync(stableId).catch(() => {});
          const identifier = await Notifications.scheduleNotificationAsync({
            identifier: stableId,
            content: buildContent(parsed.normalized),
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DAILY,
              hour: parsed.hour,
              minute: parsed.minute,
              channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
            },
          });
          scheduledIds.push(identifier);
        } catch (error) {
          console.warn(`Failed to schedule daily reminder for ${medicine.name} at ${timeStr}:`, error);
          errors.push(error.message);
        }
      }
    } else {
      // Bounded date range: schedule DATE triggers for up to 14 days from effective start, skipping past times
      const windowStart = startDate > todayStr ? startDate : todayStr;
      const maxWindowEnd = addDays(windowStart, 13);
      const effectiveEnd = endDate && endDate < maxWindowEnd ? endDate : maxWindowEnd;

      for (let offset = 0; offset < 14; offset += 1) {
        const dateStr = addDays(windowStart, offset);
        if (dateStr > effectiveEnd) break;

        for (const timeStr of medicine.timings || []) {
          const parsed = parseTime24(timeStr);
          if (!parsed) continue;
          const fireDate = combineDateAndTime(dateStr, parsed.normalized);
          if (!fireDate || fireDate <= now) continue;

          const stableId = `med_notif__${medicine.id}__${dateStr}__${parsed.normalized}`;
          try {
            await Notifications.cancelScheduledNotificationAsync(stableId).catch(() => {});
            const identifier = await Notifications.scheduleNotificationAsync({
              identifier: stableId,
              content: buildContent(parsed.normalized, dateStr),
              trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: fireDate,
                channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
              },
            });
            scheduledIds.push(identifier);
          } catch (error) {
            console.warn(`Failed to schedule reminder for ${medicine.name} on ${dateStr} ${timeStr}:`, error);
            errors.push(error.message);
          }
        }
      }
    }

    return {
      notificationIds: scheduledIds,
      scheduledCount: scheduledIds.length,
      permissionGranted: true,
      errors,
      reason:
        scheduledIds.length > 0
          ? `${scheduledIds.length} reminder${scheduledIds.length === 1 ? '' : 's'} scheduled.`
          : errors.length > 0
            ? errors[0]
            : 'No upcoming future doses within the scheduling window.',
    };
  },

  async cancelMedicineNotifications(medicineId, knownIds = []) {
    await this.cancelScheduledNotifications(knownIds);

    if (Platform.OS === 'web' || !medicineId) return;
    try {
      const allScheduled = await Notifications.getAllScheduledNotificationsAsync();
      const matchingIds = (allScheduled || [])
        .filter((item) => {
          const id = item?.identifier || '';
          const dataMedId = item?.content?.data?.medicineId;
          return (
            dataMedId === medicineId ||
            id.startsWith(`med_notif__${medicineId}__`)
          );
        })
        .map((item) => item.identifier)
        .filter(Boolean);

      if (matchingIds.length > 0) {
        await this.cancelScheduledNotifications(matchingIds);
      }
    } catch (error) {
      console.warn(`Failed to sweep scheduled notifications for ${medicineId}:`, error);
    }
  },

  async cancelScheduledNotifications(notificationIds = []) {
    if (!Array.isArray(notificationIds) || notificationIds.length === 0) return;
    await Promise.all(
      notificationIds.map(async (id) => {
        if (!id) return;
        try {
          await Notifications.cancelScheduledNotificationAsync(id);
        } catch (error) {
          console.warn(`Failed to cancel notification ${id}:`, error);
        }
      })
    );
  },

  async cancelSnoozeNotification(dose) {
    if (Platform.OS === 'web' || !dose?.medicineId) return;
    const stableSnoozeId = `med_snooze__${dose.medicineId}__${dose.date || ''}__${dose.scheduledTime || ''}`;
    try {
      await Notifications.cancelScheduledNotificationAsync(stableSnoozeId).catch(() => {});
    } catch {
      // Ignore if notification does not exist
    }
  },

  async scheduleSnoozeReminder(dose, delayMinutes = 15) {
    const mins = Math.max(
      0,
      Number.isFinite(Number(delayMinutes)) ? Math.round(Number(delayMinutes)) : 15
    );
    const label = mins === 0 ? 'immediately' : `in ${mins} minute${mins === 1 ? '' : 's'}`;
    const foodLine =
      dose.foodInstruction && dose.foodInstruction !== 'No instruction'
        ? ` • ${dose.foodInstruction}`
        : '';
    const extraNote = (dose.instructions || dose.notes || '').trim();
    const bodyLines = [
      `${dose.medicineName} — ${dose.dosage}`,
      `Scheduled: ${formatTime12h(dose.scheduledTime)}${foodLine}`,
    ];
    if (extraNote) bodyLines.push(extraNote);
    bodyLines.push(`Snoozed reminder (${label}). Tap to mark Taken or Snooze again.`);

    const snoozeId = await this.addNotification({
      type: 'MEDICINE_REMINDER',
      title: `Snoozed Reminder: ${dose.medicineName}`,
      body: bodyLines.join('\n'),
      relatedId: dose.medicineId,
      meta: {
        date: dose.date,
        scheduledTime: dose.scheduledTime,
        snoozedMinutes: mins,
        foodInstruction: dose.foodInstruction || 'No instruction',
        instructions: extraNote,
      },
    });

    if (Platform.OS === 'web') {
      return { scheduledOsNotificationId: null, permissionGranted: true, snoozeId };
    }

    const permission = await this.getPermissionStatus();
    if (!permission.granted) {
      return { scheduledOsNotificationId: null, permissionGranted: false, snoozeId };
    }

    const stableSnoozeId = `med_snooze__${dose.medicineId}__${dose.date || ''}__${dose.scheduledTime || ''}`;
    try {
      await this.initializeChannel();
      await Notifications.cancelScheduledNotificationAsync(stableSnoozeId).catch(() => {});
      const osId = await Notifications.scheduleNotificationAsync({
        identifier: stableSnoozeId,
        content: {
          title: `Reminder: ${dose.medicineName} 💊`,
          body: bodyLines.join('\n'),
          sound: 'default',
          data: {
            type: 'MEDICINE_REMINDER',
            medicineId: dose.medicineId,
            medicineName: dose.medicineName,
            dosage: dose.dosage,
            foodInstruction: dose.foodInstruction || 'No instruction',
            instructions: extraNote,
            medicinePhotoUrl: dose.medicinePhotoUrl || null,
            date: dose.date,
            scheduledTime: dose.scheduledTime,
            isSnooze: true,
            snoozeMinutes: mins,
          },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: mins === 0 ? 2 : Math.round(mins * 60),
          channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
        },
      });
      return { scheduledOsNotificationId: osId, permissionGranted: true, snoozeId };
    } catch (error) {
      console.warn('Failed to schedule snooze notification:', error);
      return { scheduledOsNotificationId: null, permissionGranted: true, snoozeId };
    }
  },

  async scheduleAppointmentReminder(appointment) {
    const permission = await this.getPermissionStatus();
    if (!permission.granted || appointment.status !== 'Upcoming') return null;

    const apptDateTime = combineDateAndTime(appointment.date, appointment.time);
    if (!apptDateTime) return null;

    // Schedule 2 hours before appointment if that time is still in the future
    const reminderDate = new Date(apptDateTime.getTime() - 2 * 60 * 60 * 1000);
    if (reminderDate <= new Date()) {
      return null;
    }

    try {
      await this.initializeChannel();
      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: `Upcoming Appointment: ${appointment.doctorName}`,
          body: `${appointment.hospitalName} at ${appointment.time} (${appointment.reason})`,
          sound: 'default',
          data: {
            type: 'APPOINTMENT_REMINDER',
            appointmentId: appointment.id,
          },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: reminderDate,
          channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
        },
      });
      return id;
    } catch (error) {
      console.warn('Failed to schedule appointment reminder:', error);
      return null;
    }
  },

  // --- In-app Notification Center storage ---

  async getNotifications() {
    if (isRemoteEnabled() && getAuthToken()) {
      const res = await apiRequest(API_ENDPOINTS.NOTIFICATIONS);
      return Array.isArray(res) ? res : res?.notifications || [];
    }
    const list = await storageService.getItem(STORAGE_KEYS.NOTIFICATIONS, []);
    return Array.isArray(list)
      ? [...list].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      : [];
  },

  async addNotification({ type, title, body, relatedId = null, meta = null, dedupeKey = null }) {
    const list = await this.getNotifications();
    if (dedupeKey && list.some((n) => n.dedupeKey === dedupeKey)) {
      return null;
    }

    const item = {
      id: createEntityId('notif'),
      type: type || 'SYSTEM', // 'MEDICINE_REMINDER' | 'MISSED_DOSE' | 'APPOINTMENT_REMINDER' | 'PROFILE'
      title,
      body,
      relatedId,
      meta,
      dedupeKey,
      read: false,
      createdAt: new Date().toISOString(),
    };

    const updated = [item, ...list].slice(0, 120);
    await storageService.setItem(STORAGE_KEYS.NOTIFICATIONS, updated);
    return item;
  },

  async markAsRead(notificationId) {
    if (isRemoteEnabled() && getAuthToken()) {
      await apiRequest(API_ENDPOINTS.NOTIFICATIONS_READ(notificationId), { method: 'PUT' });
      return this.getNotifications();
    }
    const list = await this.getNotifications();
    const updated = list.map((n) => (n.id === notificationId ? { ...n, read: true } : n));
    await storageService.setItem(STORAGE_KEYS.NOTIFICATIONS, updated);
    return updated;
  },

  async markAllAsRead() {
    if (isRemoteEnabled() && getAuthToken()) {
      await apiRequest(API_ENDPOINTS.NOTIFICATIONS_READ_ALL, { method: 'POST' });
      return this.getNotifications();
    }
    const list = await this.getNotifications();
    const updated = list.map((n) => ({ ...n, read: true }));
    await storageService.setItem(STORAGE_KEYS.NOTIFICATIONS, updated);
    return updated;
  },

  async clearReadNotifications() {
    const list = await this.getNotifications();
    const updated = list.filter((n) => !n.read);
    await storageService.setItem(STORAGE_KEYS.NOTIFICATIONS, updated);
    return updated;
  },
};
