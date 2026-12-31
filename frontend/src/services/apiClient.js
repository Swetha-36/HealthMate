/**
 * Backend REST API adapter layer & external service integration status.
 *
 * Currently DATA_SOURCE_MODE is set to 'LOCAL' so all services persist to AsyncStorage
 * and local device storage. When the backend REST API (Spring Boot / Node / etc.) and
 * WebRTC video signaling server are ready, set API_BASE_URL, configure VIDEO_PROVIDER_CONFIG,
 * and switch DATA_SOURCE_MODE to 'REMOTE' without changing UI screen components.
 */

export const DATA_SOURCE_MODE =
  typeof process !== 'undefined' && process.env.EXPO_PUBLIC_DATA_SOURCE_MODE === 'REMOTE'
    ? 'REMOTE'
    : 'LOCAL'; // 'LOCAL' | 'REMOTE'
export const API_BASE_URL =
  (typeof process !== 'undefined' && process.env.EXPO_PUBLIC_API_BASE_URL) ||
  'http://localhost:8000/api/v1';

let runtimeApiBaseUrl = API_BASE_URL;
let runtimeRemoteMode = DATA_SOURCE_MODE === 'REMOTE';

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
  SERVICES: '/services',
  SERVICE_BOOKINGS: '/services/bookings',
  SERVICE_BOOKING_CANCEL: id => `/services/bookings/${encodeURIComponent(id)}/cancel`,
  SERVICE_REVIEWS: id => `/services/${encodeURIComponent(id)}/reviews`,
  CARETAKERS: '/caretakers',
  CARETAKER_BOOKINGS: '/caretakers/bookings',
  CARETAKER_BOOKING_ACTION: (id, action) => `/caretakers/bookings/${encodeURIComponent(id)}/${encodeURIComponent(action)}`,
  CARETAKER_BOOKING_FEEDBACK: id => `/caretakers/bookings/${encodeURIComponent(id)}/feedback`,
  BLOOD_SEARCH: '/blood/search',
  BLOOD_BANKS: '/blood/banks',
  BLOOD_BANK_INVENTORY: id => `/blood/banks/${encodeURIComponent(id)}/inventory`,
  BLOOD_DONORS: '/blood/donors',
  BLOOD_REQUESTS: '/blood/requests',
  BLOOD_REQUEST_STATUS: id => `/blood/requests/${encodeURIComponent(id)}/status`,
  AMBULANCE_BOOKINGS: '/ambulance-bookings',
  AMBULANCE_BOOKING_ACTION: (id, action) => `/ambulance-bookings/${encodeURIComponent(id)}/${encodeURIComponent(action)}`,
  PROVIDER_PORTAL_ME: '/providers/portal/me',
  PROVIDER_BOOKING_ACTION: (id, action) => `/providers/bookings/${encodeURIComponent(id)}/${encodeURIComponent(action)}`,
  ADMIN_OVERVIEW: '/admin/overview',
  ADMIN_VERIFICATIONS: '/admin/verifications',
  ADMIN_PAYMENTS: '/admin/payments',
  ADMIN_COMPLAINTS: '/admin/complaints',
  ADMIN_VERIFY: (type, id) => `/admin/verify/${encodeURIComponent(type)}/${encodeURIComponent(id)}`,
  ADMIN_ANNOUNCEMENTS: '/admin/announcements',
  PROFILE: '/patients/me',
  MEDICINES: '/medicines',
  MEDICINE_DETAIL: (id) => `/medicines/${id}`,
  MEDICINE_DISCONTINUE: (id) => `/medicines/${id}/discontinue`,
  MEDICINE_REFILL: (id) => `/medicines/${encodeURIComponent(id)}/refill`,
  MEDICINE_DOSES: (id) => `/medicines/${id}/doses`,
  MEDICINE_ADHERENCE: '/medicines/adherence',
  MEDICINE_INTAKES: '/medicines/adherence',
  DOCUMENTS: '/medical-documents',
  DOCUMENT_UPLOAD: '/medical-documents/upload',
  DOCUMENT_DETAIL: (id) => `/medical-documents/${id}`,
  DOCUMENT_DOWNLOAD: (id) => `/medical-documents/${id}/download`,
  APPOINTMENTS: '/appointments',
  APPOINTMENT_RESCHEDULE: (id) => `/appointments/${id}/reschedule`,
  APPOINTMENT_CANCEL: (id) => `/appointments/${id}/cancel`,
  APPOINTMENT_COMPLETE: (id) => `/appointments/${id}/complete`,
  DOCTORS: '/doctors',
  DOCTOR_SEARCH: '/doctors/search',
  DOCTOR_DETAIL: (id) => `/doctors/${id}`,
  DOCTOR_AVAILABILITY: (id) => `/doctors/${id}/availability`,
  HOSPITALS: '/hospitals',
  SPECIALIZATIONS: '/specializations',
  PAYMENTS: '/payments',
  VIDEO_SESSIONS: '/video-consultations',
  VIDEO_SESSION_END: (id) => `/video-consultations/${id}/end`,
  VIDEO_SESSION_BY_APPT: (appointmentId) => `/video-consultations/appointment/${appointmentId}`,
  DOCTOR_PORTAL_APPOINTMENTS: (doctorId) => `/doctor-portal/${doctorId}/appointments`,
  DOCTOR_PORTAL_PATIENT: (doctorId, patientId) => `/doctor-portal/${doctorId}/patients/${patientId}`,
  AUTH_SESSION: '/auth/session',
  NOTIFICATIONS: '/notifications',
  NOTIFICATIONS_READ: (id) => `/notifications/${id}/read`,
  NOTIFICATIONS_READ_ALL: '/notifications/read-all',
  NOTIFICATIONS_PREFERENCES: '/notifications/preferences',
  EMERGENCY_CONSENT: '/patients/me/emergency-consent',
  FAMILY: '/family',
  FAMILY_MEMBERS: '/family/members',
  FAMILY_MEMBER_DETAIL: (id) => `/family/members/${id}`,
  FAMILY_PERMISSIONS: (id) => `/family/permissions/${id}`,
  FAMILY_ALERTS: '/family/alerts',
  PATIENT_PROFILES: '/patients',
  PATIENT_PROFILE_BY_ID: (id) => `/patients/${id}`,
  PATIENT_ACCESS_PERMISSIONS: (patientId) => `/patients/${patientId}/access-permissions`,
  HEALTH: '/health',
  EVENTS: '/events',
  AUTH_LOGIN: '/auth/login',
  AUTH_DEMO_LOGIN: '/auth/demo-login',
  AUTH_REGISTER: '/auth/register',
  AUTH_ME: '/auth/me',
  AUTH_LOGOUT: '/auth/logout',
  AUTH_PASSWORD_RESET_REQUEST: '/auth/password-reset/request',
  AUTH_PASSWORD_RESET_CONFIRM: '/auth/password-reset/confirm',
  HOSPITALS_NEARBY: '/hospitals/nearby',
  HOSPITAL_DETAIL: (id) => `/hospitals/${id}`,
  HOSPITAL_PHOTOS: (id) => `/hospitals/${id}/photos`,
  HOSPITAL_PHOTO_DELETE: (id, photoId) => `/hospitals/${id}/photos/${photoId}`,
  HOSPITAL_FACILITIES: (id) => `/hospitals/${id}/facilities`,
  HOSPITAL_EQUIPMENT: (id) => `/hospitals/${id}/equipment`,
  HOSPITAL_EQUIPMENT_DETAIL: (id, eqId) => `/hospitals/${id}/equipment/${eqId}`,
  HOSPITAL_BEDS: (id) => `/hospitals/${id}/beds`,
  HOSPITAL_DOCTORS: (id) => `/hospitals/${id}/doctors`,
  HOSPITAL_DOCTOR_DETAIL: (id, doctorId) => `/hospitals/${id}/doctors/${doctorId}`,
  DOCTOR_PORTAL_EMERGENCY_NOTIFICATIONS: (doctorId) =>
    `/doctor-portal/${doctorId}/emergency-notifications`,
  EMERGENCY_REQUESTS: '/emergency',
  EMERGENCY_REQUEST_BY_ID: (id) => `/emergency/${id}`,
  EMERGENCY_REQUEST_ACCEPT: (id) => `/emergency/${id}/accept`,
  EMERGENCY_REQUEST_REJECT: (id) => `/emergency/${id}/reject`,
  EMERGENCY_REQUEST_ESCALATE: (id) => `/emergency/${id}/escalate`,
  EMERGENCY_REQUEST_READINESS: (id) => `/emergency/${id}/readiness`,
  EMERGENCY_REQUEST_QR_ACCESS: (id) => `/emergency/${id}/qr-access`,
  EMERGENCY_REQUEST_TRACKING: (id) => `/emergency/${id}/tracking`,
  EMERGENCY_REQUEST_CANCEL: (id) => `/emergency/${id}/cancel`,
  EMERGENCY_REQUEST_AUDIT: (id) => `/emergency/${id}/audit`,
  AMBULANCES: '/ambulances',
  AMBULANCE_BY_ID: (id) => `/ambulances/${id}`,
  AMBULANCE_LOCATION: (id) => `/ambulances/${id}/location`,
  AMBULANCE_ASSIGNMENTS: '/ambulances/assignments',
  AMBULANCE_ASSIGNMENT_ACTION: (id, action) => `/ambulances/assignments/${id}/${action}`,
  MAPS_STATUS: '/maps/status',
  MAPS_NEARBY_PLACES: '/maps/nearby-places',
  MAPS_PLACE_DETAILS: (placeId) => `/maps/place-details/${encodeURIComponent(placeId)}`,
  MAPS_COMPUTE_ROUTE: '/maps/compute-route',
  MAPS_GEOCODE: '/maps/geocode',
  MAPS_RESOLVE_HOSPITAL: '/maps/resolve-hospital',
  PREGNANCY_PROFILE: '/pregnancy/profile',
  PREGNANCY_WEEK: '/pregnancy/week',
  PREGNANCY_GUIDANCE: '/pregnancy/guidance',
  PREGNANCY_VISITS: '/pregnancy/visits',
  PREGNANCY_VISITS_TOGGLE: '/pregnancy/visits/toggle',
  PREGNANCY_SUPPLEMENTS: '/pregnancy/supplements',
  PREGNANCY_SUPPLEMENTS_TOGGLE: '/pregnancy/supplements/toggle',
  PREGNANCY_SYMPTOMS: '/pregnancy/symptoms',
  PREGNANCY_KICKS: '/pregnancy/kicks',
  TAXONOMY_DOMAINS: '/taxonomy/domains',
  TAXONOMY_SPECIALTIES: '/taxonomy/specialties',
  CHILDCARE_PREFERENCES: '/childcare/preferences',
  CHILDCARE_SPECIALTIES: '/childcare/specialties',
  CHILDCARE_PROBLEMS: '/childcare/problems',
  CHILDCARE_OTC_MEDICATIONS: '/childcare/otc-medications',
  CHILDCARE_VACCINES: '/childcare/vaccines',
  CHILDCARE_VACCINE_REVIEWS: '/childcare/vaccine-reviews',
  CHILDCARE_VACCINE_REVIEWS_TOGGLE: '/childcare/vaccine-reviews/toggle',
  CHILDCARE_HOSPITALS: '/childcare/hospitals',
  CHILDCARE_DOCTORS: '/childcare/doctors',
  CHILDCARE_DOCTOR_DETAIL: (id) => `/childcare/doctors/${encodeURIComponent(id)}`,
  CHILDCARE_DOCTOR_AVAILABILITY: (id) => `/childcare/doctors/${encodeURIComponent(id)}/availability`,
  CHILDCARE_APPOINTMENTS: '/childcare/appointments',
  CHILDCARE_APPOINTMENT_RESCHEDULE: (id) => `/childcare/appointments/${encodeURIComponent(id)}/reschedule`,
  CHILDCARE_APPOINTMENT_CANCEL: (id) => `/childcare/appointments/${encodeURIComponent(id)}/cancel`,
  SERVICES_CATEGORIES: '/services/categories',
  SERVICES_CATEGORY_DETAIL: (slug) => `/services/categories/${encodeURIComponent(slug)}`,
  SERVICES_SEARCH: '/services/search',
  SERVICES_INQUIRIES: '/services/inquiries',
  RECENT_SEARCHES: '/patients/me/recent-searches',
  RECENT_SEARCH_ITEM: (term) => `/patients/me/recent-searches/${encodeURIComponent(term)}`,
  MEDICINE_REMINDER_SETTINGS: '/medicines/reminder-settings',
  MEDMINI_STATUS: '/medmini/status',
  MEDMINI_KB_INDEX: '/medmini/kb-index',
  MEDMINI_CHAT: '/medmini/chat',
  MEDMINI_TTS: '/medmini/tts',
  VITALS: '/vitals',
  VITAL_DETAIL: (id) => `/vitals/${encodeURIComponent(id)}`,
  CONSULTATION_UNREAD_SUMMARY: '/consultations/unread-summary',
  CONSULTATION_RTC_CONFIG: (appointmentId) => `/consultations/${encodeURIComponent(appointmentId)}/rtc-config`,
  CONSULTATION_MESSAGES: (appointmentId) => `/consultations/${encodeURIComponent(appointmentId)}/messages`,
  CONSULTATION_READ: (appointmentId) => `/consultations/${encodeURIComponent(appointmentId)}/messages/read`,
  CONSULTATION_CALL_EVENTS: (appointmentId) => `/consultations/${encodeURIComponent(appointmentId)}/call-events`,
  PHARMACY_REFILL_SUGGESTIONS: '/pharmacy/refill-suggestions',
  PHARMACY_PARTNERS: '/pharmacy/partners',
  PHARMACY_ORDERS: '/pharmacy/orders',
  PHARMACY_ORDER_DETAIL: (id) => `/pharmacy/orders/${encodeURIComponent(id)}`,
  PHARMACY_ORDER_ADVANCE: (id) => `/pharmacy/orders/${encodeURIComponent(id)}/advance-status`,
  PHARMACY_ORDER_CANCEL: (id) => `/pharmacy/orders/${encodeURIComponent(id)}/cancel`,
  PHARMACY_CONFIRM_RECEIPT: (id) => `/pharmacy/orders/${encodeURIComponent(id)}/confirm-receipt`,
  PHARMACY_STAFF_QUEUE: '/pharmacy/staff/queue',
  PHARMACY_STAFF_DETAIL: (id) => `/pharmacy/staff/orders/${encodeURIComponent(id)}`,
  PHARMACY_STAFF_INVENTORY: '/pharmacy/staff/inventory',
  PHARMACY_VERIFY: (id) => `/pharmacy/orders/${encodeURIComponent(id)}/verify`,
  PHARMACY_REJECT: (id) => `/pharmacy/orders/${encodeURIComponent(id)}/reject`,
  PHARMACY_PACK: (id) => `/pharmacy/orders/${encodeURIComponent(id)}/pack`,
  PHARMACY_DISPATCH: (id) => `/pharmacy/orders/${encodeURIComponent(id)}/dispatch`,
  PHARMACY_DELIVER: (id) => `/pharmacy/orders/${encodeURIComponent(id)}/deliver`,
  HOME_CARE_PROVIDERS: '/home-care/providers',
  HOME_CARE_BOOKINGS: '/home-care/bookings',
  HOME_CARE_BOOKING_DETAIL: (id) => `/home-care/bookings/${encodeURIComponent(id)}`,
  HOME_CARE_BOOKING_LOGS: (id) => `/home-care/bookings/${encodeURIComponent(id)}/logs`,
  HOME_CARE_REQUEST_REPLACEMENT: (id) => `/home-care/bookings/${encodeURIComponent(id)}/request-replacement`,
  HOME_CARE_CANCEL: (id) => `/home-care/bookings/${encodeURIComponent(id)}/cancel`,
  DIAGNOSTICS_LABS: '/diagnostics/labs',
  DIAGNOSTICS_BOOKINGS: '/diagnostics/bookings',
  DIAGNOSTICS_DETAIL: (id) => `/diagnostics/bookings/${encodeURIComponent(id)}`,
  DIAGNOSTICS_ADVANCE: (id) => `/diagnostics/bookings/${encodeURIComponent(id)}/advance-status`,
  DIAGNOSTICS_CANCEL: (id) => `/diagnostics/bookings/${encodeURIComponent(id)}/cancel`,
  DIAGNOSTICS_STAFF_QUEUE: '/diagnostics/staff/queue',
  DIAGNOSTICS_STAFF_DETAIL: (id) => `/diagnostics/staff/bookings/${encodeURIComponent(id)}`,
  DIAGNOSTICS_ACCEPT_ASSIGN: (id) => `/diagnostics/bookings/${encodeURIComponent(id)}/accept-assign`,
  DIAGNOSTICS_REJECT: (id) => `/diagnostics/bookings/${encodeURIComponent(id)}/reject`,
  DIAGNOSTICS_COLLECT: (id) => `/diagnostics/bookings/${encodeURIComponent(id)}/collect-sample`,
  DIAGNOSTICS_REJECT_SAMPLE: (id) => `/diagnostics/bookings/${encodeURIComponent(id)}/reject-sample`,
  DIAGNOSTICS_PROCESS: (id) => `/diagnostics/bookings/${encodeURIComponent(id)}/start-processing`,
  DIAGNOSTICS_RELEASE: (id) => `/diagnostics/bookings/${encodeURIComponent(id)}/release-report`,
  DIAGNOSTICS_CORRECT: (id) => `/diagnostics/bookings/${encodeURIComponent(id)}/correct-report`,
  ADMIN_FACILITY_ASSIGNMENTS: '/admin/facility-assignments',
  RECOVERY_PLANS: '/recovery-plans',
  RECOVERY_ITEM_TOGGLE: (planId, itemId) =>
    `/recovery-plans/${encodeURIComponent(planId)}/items/${encodeURIComponent(itemId)}`,
  OPD_QUEUE_APPT: (appointmentId) =>
    `/opd-queue/appointment/${encodeURIComponent(appointmentId)}`,
  OPD_QUEUE_ADVANCE: (appointmentId) =>
    `/opd-queue/appointment/${encodeURIComponent(appointmentId)}/advance`,
  MEDICAL_SYSTEMS: '/medical-systems',
  MEDICAL_SYSTEM_DETAIL: (systemKey) =>
    `/medical-systems/${encodeURIComponent(systemKey)}`,
  CARE_DIRECTORY_SEARCH: '/search/care-directory',
  NEWBORN_SCREENING_CATALOG: '/newborn-screening/catalog',
  NEWBORN_SCREENING_PROVIDERS: '/newborn-screening/providers',
  NEWBORN_SCREENING_PROFILES: '/newborn-screening/profiles',
  NEWBORN_SCREENING_PROFILE_UPDATE: (profileId) =>
    `/newborn-screening/profiles/${encodeURIComponent(profileId)}`,
  NEWBORN_SCREENING_DOCTOR_ALERTS: '/newborn-screening/doctor-alerts',
  NEWBORN_SCREENING_RESULTS: (profileId) =>
    `/newborn-screening/profiles/${encodeURIComponent(profileId)}/results`,
  NEWBORN_SCREENING_STOOL_CHECKS: (profileId) =>
    `/newborn-screening/profiles/${encodeURIComponent(profileId)}/stool-checks`,
};

let authToken = null;
let sessionEpoch = 0;
let refreshCredential = null;
let refreshAt = Infinity;
let renewing = null;

async function renewIfDue() {
  if (!refreshCredential || Date.now() < refreshAt) return;
  if (!renewing) {
    const epoch = sessionEpoch;
    const credential = refreshCredential;
    renewing = (async () => {
      const result = await performJsonFetch(getEffectiveApiBaseUrl() + '/auth/refresh', {
        method: 'POST', body: JSON.stringify({ refreshToken: credential }),
      });
      if (epoch !== sessionEpoch) throw new Error('Session changed');
      authToken = result.token;
      refreshCredential = result.refreshToken;
      refreshAt = Date.now() + (result.expiresIn - 60) * 1000;
    })().catch(error => {
      if (epoch === sessionEpoch && error.statusCode === 401) {
        setAuthToken(null);
        onUnauthorizedCallback?.();
      }
      throw error;
    }).finally(() => { if (sessionEpoch === epoch) renewing = null; });
  }
  await renewing;
}
let onUnauthorizedCallback = null;

const PUBLIC_CATALOG_TTL_MS = 60_000;
const PUBLIC_CATALOG_MAX_ENTRIES = 50;
const PUBLIC_CATALOG_PREFIXES = [
  '/medical-systems',
  '/medmini/kb-index',
  '/taxonomy/',
  '/services/categories',
  '/childcare/specialties',
  '/childcare/problems',
  '/childcare/otc-medications',
  '/childcare/vaccines',
  '/newborn-screening/catalog',
];

const inFlightGetRequests = new Map();
const publicCatalogCache = new Map();

function isPublicCatalogUrl(url) {
  let pathname = '';
  try {
    pathname = new URL(url, 'http://localhost').pathname;
  } catch {
    pathname = String(url || '').split('?')[0];
  }
  const apiIdx = pathname.indexOf('/api/v1/');
  const relative = apiIdx >= 0 ? pathname.slice(apiIdx + '/api/v1'.length) : pathname;
  return PUBLIC_CATALOG_PREFIXES.some((prefix) =>
    prefix.endsWith('/')
      ? relative.startsWith(prefix)
      : relative === prefix || relative.startsWith(`${prefix}/`)
  );
}

function cloneJsonValue(value) {
  if (value === null || typeof value !== 'object') return value;
  if (typeof structuredClone === 'function') {
    try {
      return structuredClone(value);
    } catch {
      // fall back to JSON clone
    }
  }
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
}

function setPublicCatalogEntry(key, entry) {
  if (publicCatalogCache.has(key)) {
    publicCatalogCache.delete(key);
  } else if (publicCatalogCache.size >= PUBLIC_CATALOG_MAX_ENTRIES) {
    const oldestKey = publicCatalogCache.keys().next().value;
    if (oldestKey !== undefined) {
      publicCatalogCache.delete(oldestKey);
    }
  }
  publicCatalogCache.set(key, entry);
}

export function clearApiClientCache() {
  publicCatalogCache.clear();
  inFlightGetRequests.clear();
}

export function setAuthToken(token, session = {}) {
  sessionEpoch += 1;
  clearApiClientCache();
  renewing = null;
  refreshCredential = session.refreshToken || null;
  refreshAt = refreshCredential ? Date.now() + (session.expiresIn - 60) * 1000 : Infinity;
  authToken = token;
  if (!token) {
    clearApiClientCache();
  }
}

export function setUnauthorizedHandler(handler) {
  onUnauthorizedCallback = typeof handler === 'function' ? handler : null;
}

export function getAuthToken() {
  return authToken;
}

export function setRuntimeBackendConfig({ baseUrl, enabled } = {}) {
  if (typeof baseUrl === 'string' && baseUrl.trim()) {
    const next = baseUrl.trim().replace(/\/+$/, '');
    const testing = typeof process !== 'undefined' && process.env.NODE_TEST_CONTEXT;
    if (next !== API_BASE_URL && !(testing && /^http:\/\/127\.0\.0\.1:\d+\/api\/v1$/.test(next))) {
      throw new Error('Use the configured HealthMate API address.');
    }
    runtimeApiBaseUrl = next;
  }
  if (typeof enabled === 'boolean') {
    runtimeRemoteMode = enabled;
  }
}

export function getEffectiveApiBaseUrl() {
  return runtimeApiBaseUrl || API_BASE_URL;
}

export function getWebSocketUrl(wsPath) {
  const base = getEffectiveApiBaseUrl().replace(/\/api\/v1\/?$/, '');
  const wsBase = base.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
  const cleanPath = wsPath.startsWith('/') ? wsPath : `/${wsPath}`;
  return wsBase + cleanPath;
}

export function isRemoteEnabled() {
  return runtimeRemoteMode;
}

export function getBackendIntegrationStatus() {
  return {
    dataSourceMode: isRemoteEnabled() ? 'REMOTE' : 'LOCAL',
    apiBaseUrl: getEffectiveApiBaseUrl(),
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

async function performJsonFetch(url, options = {}, timeoutMs = 8000) {
  const { bypassCache = false, timeoutMs: _ignoredTimeout, ...fetchOptions } = options || {};
  const method = String(fetchOptions.method || 'GET').toUpperCase();
  const isGet = method === 'GET';
  const epoch = sessionEpoch;
  if (authToken && !url.includes('/auth/refresh') && !url.endsWith('/auth/login') && !url.endsWith('/health')) {
    await renewIfDue();
    if (epoch !== sessionEpoch) throw new Error('Session changed');
  }
  const authenticated =
    authToken &&
    !(isGet && isPublicCatalogUrl(url)) &&
    !url.endsWith('/auth/refresh') &&
    ![
      API_ENDPOINTS.HEALTH,
      API_ENDPOINTS.AUTH_LOGIN,
      API_ENDPOINTS.AUTH_DEMO_LOGIN,
      API_ENDPOINTS.AUTH_REGISTER,
    ].some((path) => url.endsWith(path))
      ? authToken
      : null;

  const isPublic = isGet && !authenticated && isPublicCatalogUrl(url);
  const cachedEntry = isPublic && !bypassCache ? publicCatalogCache.get(url) : null;
  if (cachedEntry && Date.now() - cachedEntry.storedAt < PUBLIC_CATALOG_TTL_MS) {
    return cloneJsonValue(cachedEntry.data);
  }

  const dedupKey = `${epoch}|${url}|${authenticated ? 'auth' : 'anon'}`;
  if (isGet && !bypassCache && inFlightGetRequests.has(dedupKey)) {
    return inFlightGetRequests.get(dedupKey).then(cloneJsonValue);
  }

  const execute = async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const isFormData = typeof FormData !== 'undefined' && fetchOptions.body instanceof FormData;
      const headers = {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...(authenticated ? { Authorization: `Bearer ${authenticated}` } : {}),
        ...(isPublic && !bypassCache && cachedEntry?.etag
          ? { 'If-None-Match': cachedEntry.etag }
          : {}),
        ...(fetchOptions.headers || {}),
      };

      let response;
      try {
        response = await fetch(url, {
          ...fetchOptions,
          method,
          headers,
          ...(controller ? { signal: controller.signal } : {}),
        });
      } catch (fetchErr) {
        if (fetchErr?.name === 'AbortError') {
          throw Object.assign(
            new Error(
              `Request timed out connecting to the HealthMate server (${getEffectiveApiBaseUrl()}).`
            ),
            { isNetworkError: true }
          );
        }
        throw Object.assign(
          new Error(
            `Could not connect to the HealthMate server (${getEffectiveApiBaseUrl()}). Make sure the backend is running, or start the app in LOCAL mode.`
          ),
          { isNetworkError: true, cause: fetchErr }
        );
      }

      if (authenticated && epoch !== sessionEpoch) throw new Error('Session changed');
      if (response.status === 304 && isPublic && cachedEntry) {
        const refreshed = {
          data: cachedEntry.data,
          etag: cachedEntry.etag,
          storedAt: Date.now(),
        };
        setPublicCatalogEntry(url, refreshed);
        return cloneJsonValue(refreshed.data);
      }

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        let parsedMsg = errorText;
        try {
          const parsed = JSON.parse(errorText);
          if (parsed?.error) {
            parsedMsg = parsed.error;
          } else if (parsed?.detail) {
            parsedMsg = typeof parsed.detail === 'string' ? parsed.detail : JSON.stringify(parsed.detail);
          }
        } catch {
          // plain text error
        }
        if (response.status === 401 && authenticated && authenticated === authToken) {
          setAuthToken(null);
          if (onUnauthorizedCallback) {
            Promise.resolve().then(() => onUnauthorizedCallback()).catch(() => {});
          }
        }
        const err = new Error(parsedMsg || `API ${response.status}: ${response.statusText}`);
        err.statusCode = response.status;
        throw err;
      }

      if (response.status === 204) return null;
      const data = await response.json();
      if (isPublic && response.status === 200) {
        const etag = response.headers?.get?.('etag') || response.headers?.get?.('ETag') || null;
        setPublicCatalogEntry(url, {
          data: cloneJsonValue(data),
          etag,
          storedAt: Date.now(),
        });
      }
      return data;
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  if (!isGet || bypassCache) {
    return execute();
  }

  let requestPromise;
  requestPromise = execute().finally(() => {
    if (inFlightGetRequests.get(dedupKey) === requestPromise) {
      inFlightGetRequests.delete(dedupKey);
    }
  });
  inFlightGetRequests.set(dedupKey, requestPromise);
  return requestPromise.then(cloneJsonValue);
}

export async function checkBackendHealth(baseUrl = getEffectiveApiBaseUrl()) {
  try {
    const res = await performJsonFetch(`${baseUrl}${API_ENDPOINTS.HEALTH}`, { method: 'GET' }, 15000);
    return { reachable: Boolean(res?.status === 'ok'), info: res };
  } catch (err) {
    return { reachable: false, error: err.message || 'Backend unreachable' };
  }
}

export async function backendRequest(endpoint, options = {}) {
  return performJsonFetch(`${getEffectiveApiBaseUrl()}${endpoint}`, options, options.timeoutMs || 15000);
}

export async function apiRequest(endpoint, options = {}) {
  if (!isRemoteEnabled()) {
    throw new Error('Remote API mode is disabled; using local storage service.');
  }
  return performJsonFetch(`${getEffectiveApiBaseUrl()}${endpoint}`, options, options.timeoutMs || 15000);
}

export function createUuid() {
  if (typeof globalThis !== 'undefined' && typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function buildMutationHeaders({ tenantId = null, idempotencyKey = null, correlationId = null } = {}) {
  const headers = {
    'Idempotency-Key': idempotencyKey || createUuid(),
    'X-Correlation-Id': correlationId || createUuid(),
  };
  if (tenantId) {
    headers['X-Tenant-Id'] = tenantId;
  }
  return headers;
}

export async function apiDownloadAuthorized(endpoint) {
  if (!isRemoteEnabled()) {
    throw new Error('Remote API mode is disabled.');
  }
  const epoch = sessionEpoch;
  if (authToken) {
    await renewIfDue();
    if (epoch !== sessionEpoch) throw new Error('Session changed');
  }
  if (!authToken) {
    const err = new Error('Authentication required.');
    err.statusCode = 401;
    throw err;
  }
  const response = await fetch(`${getEffectiveApiBaseUrl()}${endpoint}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${authToken}` },
  });
  if (!response.ok) {
    const txt = await response.text().catch(() => '');
    const err = new Error(txt || `Download failed (${response.status})`);
    err.statusCode = response.status;
    throw err;
  }
  const contentType = response.headers?.get?.('content-type') || 'application/octet-stream';
  const disposition = response.headers?.get?.('content-disposition') || '';
  const match = disposition.match(/filename="?([^";]+)"?/i);
  const fileName = match ? match[1] : 'report';
  const blob = typeof response.blob === 'function' ? await response.blob() : null;
  return { blob, contentType, fileName };
}
