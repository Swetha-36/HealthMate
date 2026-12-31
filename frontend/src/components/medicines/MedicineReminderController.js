import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { useAppData } from '../../hooks/useAppData';
import { medicineReminderService } from '../../services/medicineReminderService';
import { toLocalDateString } from '../../utils/dateUtils';

/**
 * Listens for medicine reminder notifications (foreground, background tap, cold-start)
 * and evaluates due doses on foreground/clock resume or medicine list changes without altering existing screens.
 */
export default function MedicineReminderController({ navigationRef, ready }) {
  const { medicines } = useAppData();
  const isNavigatingRef = useRef(false);

  useEffect(() => {
    if (!ready) return undefined;

    const openReminderScreen = (params) => {
      if (!navigationRef?.isReady() || isNavigatingRef.current) return;
      const currentRoute = navigationRef.getCurrentRoute()?.name;
      if (currentRoute === 'MedicineReminder') return;

      isNavigatingRef.current = true;
      navigationRef.navigate('MedicineReminder', params);
      setTimeout(() => {
        isNavigatingRef.current = false;
      }, 1000);
    };

    let snoozeTimerId = null;

    const clearSnoozeTimer = () => {
      if (snoozeTimerId) {
        clearTimeout(snoozeTimerId);
        snoozeTimerId = null;
      }
    };

    const handleNotificationPayload = async (data) => {
      if (data?.type !== 'MEDICINE_REMINDER' || !data?.medicineId) return;
      const targetDate = data.date || toLocalDateString(new Date());
      try {
        const alreadyDone = await medicineReminderService.isDoseAlreadyTaken(
          data.medicineId,
          targetDate,
          data.scheduledTime
        );
        if (alreadyDone) return;
      } catch {
        // Proceed if lookup fails transiently
      }
      openReminderScreen({
        medicineId: data.medicineId,
        scheduledTime: data.scheduledTime,
        scheduledDate: targetDate,
        isSnooze: Boolean(data.isSnooze),
        isOverdue: Boolean(data.isOverdue),
      });
    };

    const armNextSnoozeTimer = async () => {
      clearSnoozeTimer();
      try {
        const delayMs = await medicineReminderService.getNextSnoozeDelayMs(new Date());
        if (delayMs !== null) {
          const onReminderScreen =
            navigationRef?.isReady() &&
            navigationRef.getCurrentRoute()?.name === 'MedicineReminder';
          const effectiveDelay = onReminderScreen ? Math.max(delayMs, 1500) : delayMs;
          snoozeTimerId = setTimeout(() => {
            snoozeTimerId = null;
            checkDueDose();
          }, effectiveDelay);
        }
      } catch {
        // Fallback polling interval covers transient failures
      }
    };

    // 1. Cold-start from terminated state via notification tap
    if (Platform.OS !== 'web' && typeof Notifications.getLastNotificationResponseAsync === 'function') {
      Notifications.getLastNotificationResponseAsync()
        .then((response) => {
          const data = response?.notification?.request?.content?.data;
          if (data) handleNotificationPayload(data);
        })
        .catch(() => {});
    }

    // 2. Notification received while app is in foreground
    const receiveSub = Notifications.addNotificationReceivedListener((notification) => {
      const data = notification?.request?.content?.data;
      handleNotificationPayload(data);
    });

    // 3. Notification tapped while app is in background
    const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response?.notification?.request?.content?.data;
      handleNotificationPayload(data);
    });

    // 4. Foreground / clock-change / snooze precision check
    const checkDueDose = async () => {
      try {
        const dueList = await medicineReminderService.findDueUntriggeredDoses(new Date());
        if (dueList.length > 0) {
          const first = dueList[0];
          openReminderScreen({
            medicineId: first.medicineId,
            scheduledTime: first.scheduledTime,
            scheduledDate: first.scheduledDate,
            isSnooze: Boolean(first.isSnooze),
            isOverdue: Boolean(first.isOverdue),
            snoozeCount: Number(first.snoozeCount || 0),
            queue: dueList.map((d) => ({
              medicineId: d.medicineId,
              scheduledTime: d.scheduledTime,
              scheduledDate: d.scheduledDate,
              isSnooze: Boolean(d.isSnooze),
              isOverdue: Boolean(d.isOverdue),
              snoozeCount: Number(d.snoozeCount || 0),
            })),
          });
        }
      } catch {
        // Ignore transient storage errors during bootstrap
      } finally {
        armNextSnoozeTimer();
      }
    };

    const unsubChanges = medicineReminderService.subscribeReminderChanges(() => {
      armNextSnoozeTimer();
    });

    checkDueDose();
    const intervalId = setInterval(checkDueDose, 15000);

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        checkDueDose();
      }
    });

    return () => {
      clearSnoozeTimer();
      unsubChanges();
      receiveSub.remove();
      responseSub.remove();
      clearInterval(intervalId);
      appStateSub.remove();
    };
  }, [navigationRef, ready, medicines]);

  return null;
}
