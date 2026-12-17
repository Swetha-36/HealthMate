/**
 * Backend REST API adapter layer & external service integration status.
 *
 * Currently DATA_SOURCE_MODE is set to 'LOCAL' so all services persist to AsyncStorage
 * and local device storage. When the backend REST API (Spring Boot / Node / etc.) and
 * WebRTC video signaling server are ready, set API_BASE_URL, configure VIDEO_PROVIDER_CONFIG,
 * and switch DATA_SOURCE_MODE to 'REMOTE' without changing UI screen components.
 */

export const DATA_SOURCE_MODE = 'LOCAL'; // 'LOCAL' | 'REMOTE'
export const API_BASE_URL = 'https://api.mediconnect.local/api/v1';

export const VIDEO_PROVIDER_CONFIG = {
  configured: false,
  providerName: null, // e.g. 'LiveKit' | 'Daily' | 'Twilio' | 'WebRTC-SFU'
  signalingUrl: null,
  iceServersConfigured: false,
};

export const PAYMENT_GATEWAY_CONFIG = {
  configured: false,
  providerName: null, // e.g. 'Stripe' | 'Razorpay'
};

export const API_ENDPOINTS = {
  PROFILE: '/patients/me',
  MEDICINES: '/medicines',
  MEDICINE_INTAKES: '/medicine-intakes',
  DOCUMENTS: '/medical-documents',
  APPOINTMENTS: '/appointments',
  APPOINTMENT_RESCHEDULE: (id) => `/appointments/${id}/reschedule`,
  APPOINTMENT_CANCEL: (id) => `/appointments/${id}/cancel`,
  DOCTORS: '/doctors',
  DOCTOR_SEARCH: '/doctors/search',
  DOCTOR_DETAIL: (id) => `/doctors/${id}`,
  DOCTOR_AVAILABILITY: (id) => `/doctors/${id}/availability`,
  HOSPITALS: '/hospitals',
  SPECIALIZATIONS: '/specializations',
  PAYMENTS: '/payments',
  VIDEO_SESSIONS: '/video-consultations',
  VIDEO_SESSION_BY_APPT: (appointmentId) => `/video-consultations/appointment/${appointmentId}`,
  DOCTOR_PORTAL_APPOINTMENTS: (doctorId) => `/doctor-portal/${doctorId}/appointments`,
  AUTH_SESSION: '/auth/session',
  NOTIFICATIONS: '/notifications',
  EMERGENCY_CONSENT: '/emergency-card/consent',
  FAMILY: '/family',
  FAMILY_MEMBERS: '/family/members',
  FAMILY_MEMBER_DETAIL: (id) => `/family/members/${id}`,
  PATIENT_PROFILES: '/patients',
  PATIENT_PROFILE_BY_ID: (id) => `/patients/${id}`,
  PATIENT_ACCESS_PERMISSIONS: (patientId) => `/patients/${patientId}/access-permissions`,
};

let authToken = null;

export function setAuthToken(token) {
  authToken = token;
}

export function getAuthToken() {
  return authToken;
}

export function isRemoteEnabled() {
  return DATA_SOURCE_MODE === 'REMOTE';
}

export function getBackendIntegrationStatus() {
  return {
    dataSourceMode: DATA_SOURCE_MODE,
    backendApiConfigured: isRemoteEnabled(),
    videoCallingConfigured: Boolean(
      VIDEO_PROVIDER_CONFIG.configured && VIDEO_PROVIDER_CONFIG.signalingUrl
    ),
    paymentGatewayConfigured: Boolean(PAYMENT_GATEWAY_CONFIG.configured),
    authConfigured: isRemoteEnabled() && Boolean(authToken),
    missingIntegrations: [
      !isRemoteEnabled() ? 'REST API / Database backend (DATA_SOURCE_MODE is LOCAL)' : null,
      !VIDEO_PROVIDER_CONFIG.configured
        ? 'Real-time WebRTC / Video SDK provider (LiveKit, Daily, or Twilio token endpoint)'
        : null,
      !PAYMENT_GATEWAY_CONFIG.configured
        ? 'Payment gateway checkout & webhook verification (Stripe / Razorpay)'
        : null,
    ].filter(Boolean),
  };
}

export async function apiRequest(endpoint, options = {}) {
  if (!isRemoteEnabled()) {
    throw new Error('Remote API mode is disabled; using local storage service.');
  }

  const headers = {
    'Content-Type': 'application/json',
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...(options.headers || {}),
  };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    throw new Error(`API ${response.status}: ${errorText || response.statusText}`);
  }

  if (response.status === 204) return null;
  return response.json();
}
