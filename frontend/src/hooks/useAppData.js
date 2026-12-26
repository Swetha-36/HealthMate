import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isRemoteEnabled } from '../services/apiClient';
import * as Notifications from 'expo-notifications';
import { ensureDoctorCatalogSeeded, ensureSeedData, resetDemoData } from '../services/seedService';
import { profileService } from '../services/profileService';
import { medicineService } from '../services/medicineService';
import { documentService } from '../services/documentService';
import { appointmentService } from '../services/appointmentService';
import { doctorService } from '../services/doctorService';
import { hospitalService } from '../services/hospitalService';
import { authSessionService } from '../services/authSessionService';
import { notificationService } from '../services/notificationService';
import { familyService } from '../services/familyService';
import { toLocalDateString } from '../utils/dateUtils';

const EMPTY_FAMILY = {
    family: null,
    members: [],
    schedule: [],
    missedSchedule: [],
    alerts: [],
    summary: {
      memberCount: 0,
      scheduledToday: 0,
      takenToday: 0,
      pendingToday: 0,
      missedAlertsCount: 0,
      alertsCount: 0,
      restrictedMembersCount: 0,
      adherencePct: 0,
    },
  };

const AppDataContext = createContext(null);

export function AppDataProvider({ children }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [profile, setProfile] = useState(null);
  const [emergencySettings, setEmergencySettings] = useState(null);
  const [medicines, setMedicines] = useState([]);
  const [todaySchedule, setTodaySchedule] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [authSession, setAuthSession] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [familySnapshot, setFamilySnapshot] = useState(EMPTY_FAMILY);
  const [session, setSession] = useState(null);
  const [preferences, setPreferences] = useState({
    medicineReminders: true,
    appointmentReminders: true,
    missedDoseAlerts: true,
    recordUpdates: true,
    largeTextMode: false,
  });
  const [notificationPermission, setNotificationPermission] = useState({
    granted: false,
    status: 'undetermined',
    canAskAgain: true,
  });

  const refreshAll = useCallback(async () => {
    try {
      setError(null);
      if (isRemoteEnabled()) {
        const current = await authSessionService.getSession();
        if (!current.authenticated || current.role !== 'patient') {
          setAuthSession(current);
          setSession({ signedIn: current.authenticated, isDemo: false, role: current.role });
          setProfile(null);
          setEmergencySettings(null);
          setMedicines([]);
          setTodaySchedule([]);
          setDocuments([]);
          setAppointments([]);
          setNotifications([]);
          setFamilySnapshot(EMPTY_FAMILY);
          setDoctors([]);
          setHospitals([]);
          if (current.authenticated) {
            const catalog = await doctorService.getDoctors();
            setDoctors(current.role === 'doctor' ? catalog.filter(d => d.id === current.doctorId) : catalog);
            setHospitals(await hospitalService.getHospitals());
          }
          return;
        }
      }
      const todayStr = toLocalDateString(new Date());
      await medicineService.reconcileMissedAndUnconfirmedAlerts();

      const [
        loadedProfile,
        loadedEmergency,
        loadedMedicines,
        loadedTodaySchedule,
        loadedDocuments,
        loadedAppointments,
        loadedDoctors,
        loadedHospitals,
        loadedAuthSession,
        loadedNotifications,
        loadedPreferences,
        loadedSession,
        loadedFamily,
        permStatus,
      ] = await Promise.all([
        profileService.getProfile(),
        profileService.getEmergencyCardSettings(),
        medicineService.getMedicines(),
        medicineService.getScheduleForDate(todayStr),
        documentService.getDocuments(),
        appointmentService.getAppointments(),
        doctorService.getDoctors(),
        hospitalService.getHospitals(),
        authSessionService.getSession(),
        notificationService.getNotifications(),
        profileService.getAppPreferences(),
        profileService.getSession(),
        familyService.getFamilySnapshot({ dateStr: todayStr }),
        notificationService.getPermissionStatus(),
      ]);

      setProfile(loadedProfile);
      setEmergencySettings(loadedEmergency);
      setMedicines(loadedMedicines);
      setTodaySchedule(loadedTodaySchedule);
      setDocuments(loadedDocuments);
      setAppointments(appointmentService.sortAppointments(loadedAppointments));
      setDoctors(loadedDoctors);
      setHospitals(loadedHospitals);
      setAuthSession(loadedAuthSession);
      setNotifications(loadedNotifications);
      setPreferences(loadedPreferences);
      setSession(loadedSession);
      setFamilySnapshot(loadedFamily);
      setNotificationPermission(permStatus);
    } catch (err) {
      console.error('Failed to load app data:', err);
      setError(err.message || 'Unable to load health data.');
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      try {
        setLoading(true);
        if (isRemoteEnabled()) {
          await authSessionService.clearBackendToken();
          await refreshAll();
          return;
        }
        await ensureSeedData();
        await ensureDoctorCatalogSeeded();
        const perm = await notificationService.requestPermissions();
        if (active) setNotificationPermission(perm);

        if (perm.granted) {
          const meds = await medicineService.getMedicines();
          for (const med of meds) {
            if (med.status === 'Active' && (!med.notificationIds || med.notificationIds.length === 0)) {
              await medicineService.updateMedicine(med.id, med);
            }
          }
        }

        if (active) {
          await refreshAll();
        }
      } catch (err) {
        if (active) setError(err.message || 'Initialization failed.');
      } finally {
        if (active) setLoading(false);
      }
    }

    bootstrap();

    // Record received reminders as unconfirmed/unread without marking Taken
    const receiveSub = Notifications.addNotificationReceivedListener(async (notification) => {
      const content = notification?.request?.content;
      const data = content?.data || {};
      await notificationService.addNotification({
        type: data.type || 'MEDICINE_REMINDER',
        title: content?.title || 'Medicine Reminder',
        body: content?.body || 'Please confirm your scheduled dose.',
        relatedId: data.medicineId || data.appointmentId || null,
        meta: data,
      });
      if (active) {
        const updatedNotifs = await notificationService.getNotifications();
        setNotifications(updatedNotifs);
      }
    });

    const responseSub = Notifications.addNotificationResponseReceivedListener(async () => {
      if (active) {
        await refreshAll();
      }
    });

    return () => {
      active = false;
      receiveSub.remove();
      responseSub.remove();
    };
  }, [refreshAll]);

  const requestNotificationAccess = useCallback(async () => {
    const perm = await notificationService.requestPermissions();
    setNotificationPermission(perm);
    if (perm.granted) {
      const meds = await medicineService.getMedicines();
      for (const med of meds) {
        if (med.status === 'Active') {
          await medicineService.updateMedicine(med.id, med);
        }
      }
      await refreshAll();
    }
    return perm;
  }, [refreshAll]);

  const updatePreferences = useCallback(async (patch) => {
    const next = await profileService.updateAppPreferences(patch);
    setPreferences(next);
    return next;
  }, []);

  const signIn = useCallback(async (credentials) => {
    const nextSession = await profileService.signIn(credentials);
    setSession(nextSession);
    await refreshAll();
    return nextSession;
  }, [refreshAll]);

  const signOut = useCallback(async () => {
    const nextSession = await profileService.signOut();
    setSession(nextSession);
    if (isRemoteEnabled()) await refreshAll();
    return nextSession;
  }, [refreshAll]);

  const restoreDemoData = useCallback(async () => {
    await resetDemoData();
    await refreshAll();
  }, [refreshAll]);

  const unreadNotificationsCount = notifications.filter((n) => !n.read).length;

  const value = {
    loading,
    error,
    session,
    profile,
    emergencySettings,
    medicines,
    todaySchedule,
    documents,
    appointments,
    doctors,
    hospitals,
    authSession,
    notifications,
    familySnapshot,
    preferences,
    unreadNotificationsCount,
    notificationPermission,
    refreshAll,
    requestNotificationAccess,
    updatePreferences,
    signIn,
    signOut,
    restoreDemoData,
  };

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) {
    throw new Error('useAppData must be used inside AppDataProvider');
  }
  return ctx;
}
