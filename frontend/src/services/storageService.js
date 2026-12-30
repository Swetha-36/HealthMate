import AsyncStorage from '@react-native-async-storage/async-storage';

export const STORAGE_KEYS = {
  ADMIN_ANNOUNCEMENTS: '@healthmate/eco/admin_announcements_v1',
  ADMIN_COMPLAINTS: '@healthmate/eco/admin_complaints_v1',
  AMBULANCE_BOOKINGS: '@healthmate/eco/ambulance_bookings_v1',
  BLOOD_BANKS: '@healthmate/eco/blood_banks_v1',
  BLOOD_DONORS: '@healthmate/eco/blood_donors_v1',
  BLOOD_REQUESTS: '@healthmate/eco/blood_requests_v1',
  CARETAKERS: '@healthmate/eco/caretakers_v1',
  CARETAKER_BOOKINGS: '@healthmate/eco/caretaker_bookings_v1',
  ECOSYSTEM_SEEDED: '@healthmate/eco/ecosystem_seeded_v1',
  HEALTHCARE_SERVICES: '@healthmate/eco/healthcare_services_v1',
  SERVICE_BOOKINGS: '@healthmate/eco/service_bookings_v1',
  SERVICE_PROVIDERS: '@healthmate/eco/service_providers_v1',

  INITIALIZED: '@mediconnect/initialized_v1',
  DOCTORS_SEEDED: '@mediconnect/doctors_seeded_v1',
  PROFILE: '@mediconnect/profile_v1',
  MEDICINES: '@mediconnect/medicines_v1',
  INTAKES: '@mediconnect/intakes_v1',
  DOCUMENTS: '@mediconnect/documents_v1',
  APPOINTMENTS: '@mediconnect/appointments_v1',
  DOCTORS: '@mediconnect/doctors_v1',
  HOSPITALS: '@mediconnect/hospitals_v1',
  RECENT_SEARCHES: '@mediconnect/recent_searches_v1',
  VIDEO_SESSIONS: '@mediconnect/video_sessions_v1',
  PAYMENTS: '@mediconnect/payments_v1',
  AUTH_SESSION: '@mediconnect/auth_session_v1',
  NOTIFICATIONS: '@mediconnect/notifications_v1',
  EMERGENCY_CARD: '@mediconnect/emergency_card_v1',
  PREFERENCES: '@mediconnect/preferences_v1',
  SESSION: '@mediconnect/session_v1',
  MEDICINE_REMINDERS: '@mediconnect/medicine_reminders_v1',
  MEDICINE_REMINDER_SETTINGS: '@mediconnect/medicine_reminder_settings_v1',
  FAMILY: '@mediconnect/family_v1',
  FAMILY_MEMBERS: '@mediconnect/family_members_v1',
  PATIENT_PROFILES: '@mediconnect/patient_profiles_v1',
  FAMILY_PERMISSIONS: '@mediconnect/family_permissions_v1',
  HAS_COMPLETED_ONBOARDING: '@mediconnect/has_completed_onboarding_v1',
  EMERGENCY_REQUESTS: '@mediconnect/emergency_requests_v1',
  AMBULANCES: '@mediconnect/ambulances_v1',
  AMBULANCE_ASSIGNMENTS: '@mediconnect/ambulance_assignments_v1',
  LAST_KNOWN_LOCATION: '@mediconnect/last_known_location_v1',
  BACKEND_AUTH_TOKEN: '@mediconnect/backend_auth_token_v1',
  CHILDCARE_MODE: '@mediconnect/childcare_mode_v1',
  CHILDCARE_AGE_BAND: '@mediconnect/childcare_age_band_v1',
  CHILDCARE_APPOINTMENTS: '@mediconnect/childcare_appointments_v1',
  CHILDCARE_VACCINE_REVIEWED: '@mediconnect/childcare_vaccine_reviewed_v1',
  NEWBORN_PROFILES: '@mediconnect/newborn_profiles_v1',
  NEWBORN_REMINDERS: '@mediconnect/newborn_reminders_v1',
  NEWBORN_DISCHARGE_CHECKLIST: '@mediconnect/newborn_discharge_checklist_v1',
  PREGNANCY_PROFILE: '@mediconnect/pregnancy_profile_v1',
  PREGNANCY_VISITS: '@mediconnect/pregnancy_visits_v1',
  PREGNANCY_SUPPLEMENTS: '@mediconnect/pregnancy_supplements_v1',
  PREGNANCY_SYMPTOMS: '@mediconnect/pregnancy_symptoms_v1',
  PREGNANCY_KICKS: '@mediconnect/pregnancy_kicks_v1',
  VITALS: '@mediconnect/vitals_v1',
  CONSULTATION_CHAT: '@mediconnect/consultation_chat_v1',
  PHARMACY_ORDERS: '@mediconnect/pharmacy_orders_v1',
  HOME_CARE_BOOKINGS: '@mediconnect/home_care_bookings_v1',
  DIAGNOSTICS_BOOKINGS: '@mediconnect/diagnostics_bookings_v1',
  RECOVERY_PLANS: '@mediconnect/recovery_plans_v1',
  OPD_QUEUES: '@mediconnect/opd_queues_v1',
};

export const storageService = {
  async hasItem(key) {
    return (await AsyncStorage.getItem(key)) !== null;
  },

  async getItem(key, fallback = null) {
    try {
      const raw = await AsyncStorage.getItem(key);
      if (raw === null || raw === undefined) return fallback;
      return JSON.parse(raw);
    } catch (error) {
      console.warn(`Storage read error for ${key}:`, error);
      return fallback;
    }
  },

  async setItem(key, value) {
    try {
      await AsyncStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      console.error(`Storage write error for ${key}:`, error);
      throw error;
    }
  },

  async removeItem(key) {
    try {
      await AsyncStorage.removeItem(key);
      return true;
    } catch (error) {
      console.error(`Storage remove error for ${key}:`, error);
      throw error;
    }
  },

  async clearAll() {
    try {
      const keys = Object.values(STORAGE_KEYS);
      await AsyncStorage.multiRemove(keys);
      return true;
    } catch (error) {
      console.error('Storage clear error:', error);
      throw error;
    }
  },
};

export function createEntityId(prefix = 'mc') {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}
