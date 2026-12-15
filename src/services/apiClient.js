/**
 * Future Spring Boot REST API adapter layer.
 *
 * Currently DATA_SOURCE_MODE is set to 'LOCAL' so all services persist to AsyncStorage
 * and local device storage. When the Spring Boot + MySQL backend is ready, set
 * API_BASE_URL and switch DATA_SOURCE_MODE to 'REMOTE' (or implement hybrid sync)
 * without changing any UI screen components.
 */

export const DATA_SOURCE_MODE = 'LOCAL'; // 'LOCAL' | 'REMOTE'
export const API_BASE_URL = 'https://api.mediconnect.local/api/v1';

export const API_ENDPOINTS = {
  PROFILE: '/patients/me',
  MEDICINES: '/medicines',
  MEDICINE_INTAKES: '/medicine-intakes',
  DOCUMENTS: '/medical-documents',
  APPOINTMENTS: '/appointments',
  NOTIFICATIONS: '/notifications',
  EMERGENCY_CONSENT: '/emergency-card/consent',
};

let authToken = null;

export function setAuthToken(token) {
  authToken = token;
}

export function isRemoteEnabled() {
  return DATA_SOURCE_MODE === 'REMOTE';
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
