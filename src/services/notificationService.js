import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { createEntityId, STORAGE_KEYS, storageService } from './storageService';
import { combineDateAndTime, parseTime24 } from '../utils/dateUtils';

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
          lightColor: '#245C4D',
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
    const permission = await this.getPermissionStatus();
    if (!permission.granted || medicine.status !== 'Active') {
      return [];
    }

    await this.initializeChannel();
    const prefs = await getMedicineReminderPrefs();
    const scheduledIds = [];

    for (const timeStr of medicine.timings || []) {
      const parsed = parseTime24(timeStr);
      if (!parsed) continue;
      try {
        const identifier = await Notifications.scheduleNotificationAsync({
          content: {
            title: `Medicine Reminder: ${medicine.name}`,
            body: `Take ${medicine.dosage}${
              medicine.foodInstruction && medicine.foodInstruction !== 'No instruction'
                ? ` • ${medicine.foodInstruction}`
                : ''
            }`,
            sound: prefs.soundEnabled ? 'default' : undefined,
            data: {
              type: 'MEDICINE_REMINDER',
              medicineId: medicine.id,
              medicineName: medicine.name,
              dosage: medicine.dosage,
              scheduledTime: parsed.normalized,
            },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour: parsed.hour,
            minute: parsed.minute,
            channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
          },
        });
        scheduledIds.push(identifier);
      } catch (error) {
        console.warn(`Failed to schedule reminder for ${medicine.name} at ${timeStr}:`, error);
      }
    }

    return scheduledIds;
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

  async scheduleSnoozeReminder(dose, delayMinutes = 15) {
    const permission = await this.getPermissionStatus();
    const snoozeId = await this.addNotification({
      type: 'MEDICINE_REMINDER',
      title: `Snoozed Reminder: ${dose.medicineName}`,
      body: `Reminder set for ${delayMinutes} minutes (${dose.dosage}). Tap when taken.`,
      relatedId: dose.medicineId,
      meta: {
        date: dose.date,
        scheduledTime: dose.scheduledTime,
        snoozedMinutes: delayMinutes,
      },
    });

    if (!permission.granted) {
      return { scheduledOsNotificationId: null, permissionGranted: false, snoozeId };
    }

    try {
      await this.initializeChannel();
      const osId = await Notifications.scheduleNotificationAsync({
        content: {
          title: `Reminder: ${dose.medicineName}`,
          body: `Time to take ${dose.dosage} (snoozed ${delayMinutes}m)`,
          sound: 'default',
          data: {
            type: 'MEDICINE_REMINDER',
            medicineId: dose.medicineId,
            medicineName: dose.medicineName,
            dosage: dose.dosage,
            scheduledTime: dose.scheduledTime,
            isSnooze: true,
          },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
          seconds: Math.max(60, Math.round(delayMinutes * 60)),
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
    const list = await this.getNotifications();
    const updated = list.map((n) => (n.id === notificationId ? { ...n, read: true } : n));
    await storageService.setItem(STORAGE_KEYS.NOTIFICATIONS, updated);
    return updated;
  },

  async markAllAsRead() {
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
