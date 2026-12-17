import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { medicineReminderService } from '../../services/medicineReminderService';
import { toLocalDateString } from '../../utils/dateUtils';

/**
 * Listens for medicine reminder notifications (foreground, background tap, cold-start)
 * and evaluates due doses on foreground/clock resume without altering existing screens.
 */
export default function MedicineReminderController({ navigationRef, ready }) {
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

    const handleNotificationPayload = (data) => {
      if (data?.type === 'MEDICINE_REMINDER' && data?.medicineId) {
        openReminderScreen({
          medicineId: data.medicineId,
          scheduledTime: data.scheduledTime,
          scheduledDate: data.date || toLocalDateString(new Date()),
        });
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

    // 4. Foreground / clock-change due-dose check
    const checkDueDose = async () => {
      try {
        const due = await medicineReminderService.findDueUntriggeredDose(new Date());
        if (due) {
          openReminderScreen({
            medicineId: due.medicineId,
            scheduledTime: due.scheduledTime,
            scheduledDate: due.scheduledDate,
          });
        }
      } catch {
        // Ignore transient storage errors during bootstrap
      }
    };

    checkDueDose();
    const intervalId = setInterval(checkDueDose, 30000);

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        checkDueDose();
      }
    });

    return () => {
      receiveSub.remove();
      responseSub.remove();
      clearInterval(intervalId);
      appStateSub.remove();
    };
  }, [navigationRef, ready]);

  return null;
}
