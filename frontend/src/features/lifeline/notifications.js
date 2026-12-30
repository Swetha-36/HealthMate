import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { useAppData } from '../../hooks/useAppData';
import { storageService } from '../../services/storageService';
import {
  createAlertDeduper,
  readExpoProjectId,
  resolveLifelineNotification,
} from './notificationHelpers';

export { createAlertDeduper, readExpoProjectId, resolveLifelineNotification };

const LIFELINE_CHANNEL_ID = 'lifeline-alerts';
const INSTALL_KEY = 'hm_lifeline_installation_id';

function randomInstallId() {
  const rand = Math.random().toString(36).slice(2, 14);
  return `ll_${Date.now().toString(36)}_${rand}`;
}

/**
 * Returns a persistent, non-PII random installation identifier for binding Expo push tokens.
 */
export async function getLifelineInstallationId() {
  try {
    const existing = await storageService.getItem(INSTALL_KEY, null);
    if (typeof existing === 'string' && existing.length >= 8 && existing.length <= 64) {
      return existing;
    }
    const fresh = randomInstallId().slice(0, 64);
    await storageService.setItem(INSTALL_KEY, fresh);
    return fresh;
  } catch {
    return randomInstallId().slice(0, 64);
  }
}

async function ensureLifelineChannel() {
  if (Platform.OS !== 'android') return;
  try {
    // Separate channel from 'mediconnect-reminders' so medicine alerts remain untouched
    await Notifications.setNotificationChannelAsync(LIFELINE_CHANNEL_ID, {
      name: 'Emergency Lifeline Alerts',
      importance: 7,
      lightColor: '#B42318',
      sound: 'default',
    });
  } catch {
    // Channel setup failures degrade gracefully to OS default
  }
}

/**
 * Safely acquire an Expo push token for Lifeline volunteer alerts.
 * Never throws, never fabricates a project ID, and degrades cleanly to in-app mode.
 */
export async function acquireLifelinePushToken() {
  if (Platform.OS === 'web') {
    return {
      ok: false,
      reason: 'Push notifications are unavailable on web browsers. In-app alerts remain active.',
    };
  }
  const projectId = readExpoProjectId(Constants);
  if (!projectId) {
    return {
      ok: false,
      reason: 'Expo EAS project ID is not configured in this build. Turn off push to use in-app alerts.',
    };
  }
  try {
    await ensureLifelineChannel();
    const current = await Notifications.getPermissionsAsync();
    let granted = current?.status === 'granted';
    if (!granted && current?.canAskAgain !== false) {
      const next = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowBadge: false, allowSound: true },
      });
      granted = next?.status === 'granted';
    }
    if (!granted) {
      return {
        ok: false,
        reason: 'Push permission declined. Turn off push to continue with in-app alerts.',
      };
    }
    const tokenObj = await Notifications.getExpoPushTokenAsync({ projectId });
    const token = tokenObj?.data;
    if (
      typeof token !== 'string' ||
      (!token.startsWith('ExponentPushToken[') && !token.startsWith('ExpoPushToken['))
    ) {
      return {
        ok: false,
        reason: 'Received an unexpected notification token format. Use in-app alerts instead.',
      };
    }
    return { ok: true, token };
  } catch {
    return {
      ok: false,
      reason: 'Could not reach the push notification service right now. Turn off push for in-app alerts.',
    };
  }
}

/**
 * Mounts beside MedicineReminderController without replacing the global notification handler.
 * Handles Lifeline notification taps on background resume and cold start with strict allowlisting.
 */
export function LifelineNotificationBridge({ navigationRef, ready }) {
  const { session } = useAppData();
  const deduperRef = useRef(createAlertDeduper(15000));
  const lastHandledIdRef = useRef(null);

  useEffect(() => {
    if (!session?.signedIn) {
      deduperRef.current.reset();
      lastHandledIdRef.current = null;
    }
  }, [session?.signedIn]);

  useEffect(() => {
    if (!ready || !session?.signedIn || session?.role !== 'patient') {
      return undefined;
    }

    const handleResponse = (response) => {
      const reqId = response?.notification?.request?.identifier || 'lifeline';
      const data = response?.notification?.request?.content?.data;
      const target = resolveLifelineNotification(data);
      if (!target) return;
      if (!navigationRef?.isReady?.()) return;
      if (lastHandledIdRef.current === reqId) return;
      if (!deduperRef.current.shouldProcess(`tap:${reqId}:${target.route}`)) return;

      lastHandledIdRef.current = reqId;
      const current = navigationRef.getCurrentRoute?.()?.name;
      if (current !== target.route) {
        navigationRef.navigate(target.route);
      }
    };

    if (Platform.OS !== 'web' && typeof Notifications.getLastNotificationResponseAsync === 'function') {
      Notifications.getLastNotificationResponseAsync()
        .then((response) => {
          if (response) handleResponse(response);
        })
        .catch(() => {});
    }

    const responseSub = Notifications.addNotificationResponseReceivedListener(handleResponse);
    return () => {
      responseSub.remove();
    };
  }, [navigationRef, ready, session?.signedIn, session?.role]);

  return null;
}
