import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  API_ENDPOINTS,
  DATA_SOURCE_MODE,
  apiRequest,
  getAuthToken,
  isRemoteEnabled,
  setRuntimeBackendConfig,
} from '../services/apiClient';
import * as Notifications from 'expo-notifications';
import { ensureDoctorCatalogSeeded, ensureSeedData, resetDemoData } from '../services/seedService';
import { profileService } from '../services/profileService';
import { medicineService } from '../services/medicineService';
import { documentService } from '../services/documentService';
import { appointmentService } from '../services/appointmentService';
import { doctorService } from '../services/doctorService';
import { hospitalService } from '../services/hospitalService';
import { ensureEcosystemSeeded } from '../services/ecosystemSeedService';
import { authSessionService } from '../services/authSessionService';
import { notificationService } from '../services/notificationService';
import { familyService } from '../services/familyService';
import { pregnancyService } from '../services/pregnancyService';
import { vitalsService } from '../services/vitalsService';
import { isActiveOrder, pharmacyService } from '../features/pharmacy/pharmacyService';
import { homeCareService, isLiveBannerBooking } from '../features/homeCare/homeCareService';
import { diagnosticsService, isActiveLabBooking } from '../features/diagnostics/diagnosticsService';
import { recoveryService } from '../features/recovery/recoveryService';
import { isFemaleGender } from '../utils/pregnancyEngine';
import { toLocalDateString } from '../utils/dateUtils';
import { STORAGE_KEYS, storageService } from '../services/storageService';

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

const EMPTY_VITALS = {
  readings: [],
  latestByMetric: {},
  summary: {
    totalReadings: 0,
    redAlerts: 0,
    amberAlerts: 0,
    counts: { BP: 0, GLUCOSE: 0, HEART_RATE: 0, WEIGHT: 0, SPO2: 0 },
    weightDeltaKg: null,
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
  const [pregnancyProfile, setPregnancyProfile] = useState(null);
  const [vitalsSnapshot, setVitalsSnapshot] = useState(EMPTY_VITALS);
  const [pharmacyOrders, setPharmacyOrders] = useState([]);
  const [homeCareBookings, setHomeCareBookings] = useState([]);
  const [diagnosticBookings, setDiagnosticBookings] = useState([]);
  const [recoveryPlans, setRecoveryPlans] = useState([]);
  const [childcareEnabled, setChildcareEnabledState] = useState(false);
  const [childAgeBand, setChildAgeBandState] = useState('all');
  const [preferences, setPreferences] = useState({
    medicineReminders: true,
    appointmentReminders: true,
    missedDoseAlerts: true,
    recordUpdates: true,
    largeTextMode: false,
    appearanceMode: 'system',
    language: 'en',
  });
  const [notificationPermission, setNotificationPermission] = useState({
    granted: false,
    status: 'undetermined',
    canAskAgain: true,
  });

  const refreshAll = useCallback(async () => {
    try {
      setError(null);
      let prefetchedAuthSession = null;
      if (isRemoteEnabled()) {
        const current = await authSessionService.getSession();
        prefetchedAuthSession = current;
        if (!current.authenticated || current.role !== 'patient') {
          setAuthSession(current);
          setSession({ signedIn: current.authenticated, isDemo: Boolean(current.isDemo), role: current.role });
          setProfile(null);
          setEmergencySettings(null);
          setMedicines([]);
          setTodaySchedule([]);
          setDocuments([]);
          setAppointments([]);
          setNotifications([]);
          setFamilySnapshot(EMPTY_FAMILY);
          setPregnancyProfile(null);
          setVitalsSnapshot(EMPTY_VITALS);
          setPharmacyOrders([]);
          setHomeCareBookings([]);
          setDiagnosticBookings([]);
          setRecoveryPlans([]);
          setDoctors([]);
          setHospitals([]);
          if (current.authenticated && ['doctor', 'hospital_admin', 'ambulance_staff'].includes(current.role)) {
            const catalog = await doctorService.getDoctors();
            setDoctors(current.role === 'doctor' ? catalog.filter(d => d.id === current.doctorId) : catalog);
            setHospitals(await hospitalService.getHospitals());
          }
          return;
        }
      }
      if (!isRemoteEnabled()) await ensureEcosystemSeeded();
      const todayStr = toLocalDateString(new Date());
      await medicineService.reconcileMissedAndUnconfirmedAlerts().catch(() => {});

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
        loadedVitals,
        loadedPharmacyOrders,
        loadedHomeCareBookings,
        loadedDiagnosticBookings,
        loadedRecoveryPlans,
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
        prefetchedAuthSession ? Promise.resolve(prefetchedAuthSession) : authSessionService.getSession(),
        notificationService.getNotifications().catch(() => []),
        profileService.getAppPreferences(),
        profileService.getSession(),
        familyService.getFamilySnapshot({ dateStr: todayStr }).catch(() => EMPTY_FAMILY),
        vitalsService.getVitals({ days: 30 }).catch(() => EMPTY_VITALS),
        pharmacyService.getOrders('all').catch(() => []),
        homeCareService.getBookings('all').catch(() => []),
        diagnosticsService.getBookings('all').catch(() => []),
        recoveryService.getPlans().catch(() => []),
        notificationService.getPermissionStatus().catch(() => ({
          granted: false,
          status: 'unavailable',
          canAskAgain: false,
        })),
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
      setVitalsSnapshot(loadedVitals || EMPTY_VITALS);
      setPharmacyOrders(Array.isArray(loadedPharmacyOrders) ? loadedPharmacyOrders : []);
      setHomeCareBookings(Array.isArray(loadedHomeCareBookings) ? loadedHomeCareBookings : []);
      setDiagnosticBookings(Array.isArray(loadedDiagnosticBookings) ? loadedDiagnosticBookings : []);
      setRecoveryPlans(Array.isArray(loadedRecoveryPlans) ? loadedRecoveryPlans : []);
      setNotificationPermission(permStatus);
      if (isFemaleGender(loadedProfile?.gender)) {
        const loadedPreg = await pregnancyService.getProfile().catch(() => null);
        setPregnancyProfile(loadedPreg);
      } else {
        setPregnancyProfile(null);
      }
      if (isRemoteEnabled() && getAuthToken()) {
        const remoteCc = await apiRequest(API_ENDPOINTS.CHILDCARE_PREFERENCES).catch(() => null);
        if (remoteCc && typeof remoteCc.enabled === 'boolean') {
          setChildcareEnabledState(remoteCc.enabled);
          if (typeof remoteCc.ageBand === 'string' && remoteCc.ageBand) {
            setChildAgeBandState(remoteCc.ageBand);
          }
        }
      }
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
        const [savedChildcare, savedAgeBand] = await Promise.all([
          storageService.getItem(STORAGE_KEYS.CHILDCARE_MODE, false),
          storageService.getItem(STORAGE_KEYS.CHILDCARE_AGE_BAND, 'all'),
        ]);
        if (active) {
          setChildcareEnabledState(Boolean(savedChildcare));
          if (typeof savedAgeBand === 'string' && savedAgeBand) {
            setChildAgeBandState(savedAgeBand);
          }
        }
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

  const refreshPregnancyProfile = useCallback(async () => {
    if (!isFemaleGender(profile?.gender)) {
      setPregnancyProfile(null);
      return null;
    }
    const next = await pregnancyService.getProfile().catch(() => null);
    setPregnancyProfile(next);
    return next;
  }, [profile?.gender]);

  const refreshVitals = useCallback(async (opts = { days: 30 }) => {
    const next = await vitalsService.getVitals(opts).catch(() => EMPTY_VITALS);
    setVitalsSnapshot(next || EMPTY_VITALS);
    return next;
  }, []);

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
    setError(null);
    const nextSession = await profileService.signIn(credentials);
    setSession(nextSession);
    await refreshAll();
    return nextSession;
  }, [refreshAll]);

  const signInDemo = useCallback(async () => {
    setError(null);
    const nextSession = await profileService.signInDemo({ rememberMe: true });
    setSession(nextSession);
    await refreshAll();
    return nextSession;
  }, [refreshAll]);

  const enterOfflineDemo = useCallback(async () => {
    setError(null);
    setRuntimeBackendConfig({ enabled: false });
    await ensureSeedData();
    await ensureDoctorCatalogSeeded();
    const nextSession = await profileService.signInDemo({ rememberMe: true });
    setSession(nextSession);
    await refreshAll();
    return nextSession;
  }, [refreshAll]);

  const signOut = useCallback(async () => {
    const nextSession = await profileService.signOut();
    if (DATA_SOURCE_MODE === 'REMOTE' && !isRemoteEnabled()) {
      setRuntimeBackendConfig({ enabled: true });
    }
    setSession(nextSession);
    setAuthSession(null);
    setPharmacyOrders([]);
    setDiagnosticBookings([]);
    if (isRemoteEnabled()) await refreshAll();
    return nextSession;
  }, [refreshAll]);

  const restoreDemoData = useCallback(async () => {
    await resetDemoData();
    await refreshAll();
  }, [refreshAll]);

  const setChildcareMode = useCallback((nextEnabled) => {
    const resolved = Boolean(nextEnabled);
    setChildcareEnabledState(resolved);
    storageService.setItem(STORAGE_KEYS.CHILDCARE_MODE, resolved).catch(() => {});
    if (isRemoteEnabled() && getAuthToken()) {
      apiRequest(API_ENDPOINTS.CHILDCARE_PREFERENCES, {
        method: 'PUT',
        body: JSON.stringify({ enabled: resolved, ageBand: childAgeBand || 'all' }),
      }).catch(() => {});
    }
  }, [childAgeBand]);

  const toggleChildcareMode = useCallback(() => {
    setChildcareEnabledState((prev) => {
      const next = !prev;
      storageService.setItem(STORAGE_KEYS.CHILDCARE_MODE, next).catch(() => {});
      if (isRemoteEnabled() && getAuthToken()) {
        apiRequest(API_ENDPOINTS.CHILDCARE_PREFERENCES, {
          method: 'PUT',
          body: JSON.stringify({ enabled: next, ageBand: childAgeBand || 'all' }),
        }).catch(() => {});
      }
      return next;
    });
  }, [childAgeBand]);

  const setChildAgeBand = useCallback((band) => {
    const next = typeof band === 'string' && band ? band : 'all';
    setChildAgeBandState(next);
    storageService.setItem(STORAGE_KEYS.CHILDCARE_AGE_BAND, next).catch(() => {});
    if (isRemoteEnabled() && getAuthToken()) {
      apiRequest(API_ENDPOINTS.CHILDCARE_PREFERENCES, {
        method: 'PUT',
        body: JSON.stringify({ enabled: childcareEnabled, ageBand: next }),
      }).catch(() => {});
    }
  }, [childcareEnabled]);

  const unreadNotificationsCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const activePharmacyOrder = useMemo(
    () => pharmacyOrders.find(isActiveOrder) || null,
    [pharmacyOrders]
  );

  const refreshPharmacyOrders = useCallback(async () => {
    const list = await pharmacyService.getOrders('all').catch(() => []);
    setPharmacyOrders(Array.isArray(list) ? list : []);
    return list;
  }, []);

  const activeCareBooking = useMemo(
    () => homeCareBookings.find(isLiveBannerBooking) || null,
    [homeCareBookings]
  );

  const refreshHomeCareBookings = useCallback(async () => {
    const list = await homeCareService.getBookings('all').catch(() => []);
    setHomeCareBookings(Array.isArray(list) ? list : []);
    return list;
  }, []);

  const activeLabBooking = useMemo(
    () => diagnosticBookings.find(isActiveLabBooking) || null,
    [diagnosticBookings]
  );

  const refreshDiagnosticBookings = useCallback(async () => {
    const list = await diagnosticsService.getBookings('all').catch(() => []);
    setDiagnosticBookings(Array.isArray(list) ? list : []);
    return list;
  }, []);

  const activeRecoveryPlan = useMemo(
    () => recoveryPlans.find((p) => p.status !== 'completed') || recoveryPlans[0] || null,
    [recoveryPlans]
  );

  const refreshRecoveryPlans = useCallback(async () => {
    const list = await recoveryService.getPlans().catch(() => []);
    setRecoveryPlans(Array.isArray(list) ? list : []);
    return list;
  }, []);

  const value = useMemo(() => ({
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
    signInDemo,
    enterOfflineDemo,
    signOut,
    restoreDemoData,
    pregnancyProfile,
    refreshPregnancyProfile,
    vitalsSnapshot,
    refreshVitals,
    pharmacyOrders,
    activePharmacyOrder,
    refreshPharmacyOrders,
    homeCareBookings,
    activeCareBooking,
    refreshHomeCareBookings,
    diagnosticBookings,
    activeLabBooking,
    refreshDiagnosticBookings,
    recoveryPlans,
    activeRecoveryPlan,
    refreshRecoveryPlans,
    childcareEnabled,
    childAgeBand,
    setChildcareMode,
    toggleChildcareMode,
    setChildAgeBand,
  }), [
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
    signInDemo,
    enterOfflineDemo,
    signOut,
    restoreDemoData,
    pregnancyProfile,
    refreshPregnancyProfile,
    vitalsSnapshot,
    refreshVitals,
    pharmacyOrders,
    activePharmacyOrder,
    refreshPharmacyOrders,
    homeCareBookings,
    activeCareBooking,
    refreshHomeCareBookings,
    diagnosticBookings,
    activeLabBooking,
    refreshDiagnosticBookings,
    recoveryPlans,
    activeRecoveryPlan,
    refreshRecoveryPlans,
    childcareEnabled,
    childAgeBand,
    setChildcareMode,
    toggleChildcareMode,
    setChildAgeBand,
  ]);

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) {
    throw new Error('useAppData must be used inside AppDataProvider');
  }
  return ctx;
}
