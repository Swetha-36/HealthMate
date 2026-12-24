import {
  API_ENDPOINTS,
  backendRequest,
  checkBackendHealth,
  getAuthToken,
  getEffectiveApiBaseUrl,
  getWebSocketUrl,
} from './apiClient';
import { createEntityId, STORAGE_KEYS, storageService } from './storageService';
import { profileService } from './profileService';
import { hospitalService } from './hospitalService';
import { notificationService } from './notificationService';

export const SOS_STATUS_ORDER = [
  'SOS_TRIGGERED',
  'HOSPITAL_NOTIFIED',
  'HOSPITAL_ACCEPTED',
  'AMBULANCE_ASSIGNED',
  'AMBULANCE_EN_ROUTE',
  'PATIENT_ARRIVED',
];

export const SOS_STATUS_LABELS = {
  SOS_TRIGGERED: 'SOS Triggered',
  HOSPITAL_NOTIFIED: 'Hospital Notified',
  HOSPITAL_ACCEPTED: 'Hospital Accepted',
  AMBULANCE_ASSIGNED: 'Ambulance Assigned',
  AMBULANCE_EN_ROUTE: 'Ambulance En Route',
  PATIENT_ARRIVED: 'Patient Arrived',
  HOSPITAL_REJECTED: 'Hospital Declined',
  CANCELLED: 'Cancelled',
  BACKEND_UNAVAILABLE: 'Pending Dispatch (Offline)',
};

export const EMERGENCY_TYPES = [
  'Cardiac / Chest Pain',
  'Breathing Difficulty',
  'Severe Fall / Trauma',
  'Diabetic Emergency',
  'Allergic Reaction',
  'Neurological / Stroke',
  'Other Urgent Care',
];

export async function buildConsentEmergencyPayload(profile, emergencySettings) {
  const settings = emergencySettings || (await profileService.getEmergencyCardSettings());
  if (!settings?.consentGranted || !profile) {
    return {
      consentGranted: false,
      emergencyQrToken: null,
      consentMedical: null,
    };
  }

  return {
    consentGranted: true,
    emergencyQrToken: settings.accessToken || `MC-EMG-${Date.now().toString().slice(-6)}`,
    consentMedical: {
      patientFirstName: (profile.fullName || 'Patient').split(' ')[0],
      bloodGroup: profile.bloodGroup || 'Unknown',
      ...(settings.includeAllergiesAndConditions
        ? {
            allergies: profile.allergies || 'None',
            conditions: profile.conditions || 'None',
          }
        : {}),
      ...(settings.includeEmergencyContact
        ? {
            emergencyContact: `${profile.emergencyContactName || ''} ${profile.emergencyContactPhone || ''}`.trim(),
          }
        : {}),
      ...(settings.includeInstructions && profile.emergencyInstructions
        ? { emergencyInstructions: profile.emergencyInstructions }
        : {}),
      fullRecordsAccess: 'REQUIRES_AUTHORIZED_PROVIDER_AUTH',
    },
  };
}

export const emergencySosService = {
  /**
   * Triggers SOS cleanly:
   * - Never fabricates HOSPITAL_NOTIFIED or AMBULANCE_ASSIGNED if backend is unreachable/unauthenticated.
   * - Identifies eligible nearby emergency hospitals with available beds for honest fallback.
   */
  async triggerSos({
    profile,
    emergencySettings,
    coordinates,
    locationText = '',
    emergencyType = 'Urgent Medical Emergency',
    preferredHospitalId = null,
  }) {
    if (
      !coordinates ||
      typeof coordinates.latitude !== 'number' ||
      typeof coordinates.longitude !== 'number'
    ) {
      throw new Error('GPS coordinates or a selected location are required before triggering SOS.');
    }

    const consentBundle = await buildConsentEmergencyPayload(profile, emergencySettings);
    const nearbyCandidates = await hospitalService.searchHospitals({
      userCoordinates: coordinates,
      emergencyOnly: true,
      openOnly: true,
      minAvailableBeds: 1,
    });

    const health = await checkBackendHealth();
    const token = getAuthToken();

    if (health.reachable && token) {
      const response = await backendRequest(API_ENDPOINTS.EMERGENCY_REQUESTS, {
        method: 'POST',
        body: JSON.stringify({
          patientName: profile?.fullName || 'Patient',
          patientLocationText: locationText,
          latitude: coordinates.latitude,
          longitude: coordinates.longitude,
          emergencyType,
          preferredHospitalId: preferredHospitalId || nearbyCandidates[0]?.id || null,
          emergencyQrToken: consentBundle.emergencyQrToken,
          consentMedical: consentBundle.consentMedical,
        }),
      });

      const created = {
        ...response.emergencyRequest,
        backendConfirmed: true,
        nearbyCandidates: nearbyCandidates.slice(0, 3),
      };
      await this.saveLocalHistoryRecord(created);
      await notificationService.addNotification({
        type: 'MISSED_DOSE',
        title: 'Emergency SOS Sent',
        body: created.assignedHospital
          ? `${created.assignedHospital.name} was notified by backend dispatch.`
          : 'SOS logged with emergency dispatch backend.',
        relatedId: created.id,
      });
      return created;
    }

    // Backend unreachable or no authenticated backend session — NEVER claim hospital notified!
    const now = new Date().toISOString();
    const localOfflineRecord = {
      id: createEntityId('sos_local'),
      patientId: profile?.id || 'patient_primary',
      patientName: profile?.fullName || 'Patient',
      patientLocationText: locationText,
      coordinates,
      emergencyType,
      emergencyQrToken: consentBundle.emergencyQrToken,
      qrActive: consentBundle.consentGranted,
      consentAuthorizedMedical: consentBundle.consentMedical,
      assignedHospitalId: null,
      assignedHospital: null,
      assignedAmbulanceId: null,
      assignedAmbulance: null,
      status: 'SOS_TRIGGERED',
      backendConfirmed: false,
      offlineReason: !health.reachable
        ? `Dispatch backend at ${getEffectiveApiBaseUrl()} is unreachable.`
        : 'Sign in with a verified Patient backend session to confirm live hospital dispatch.',
      nearbyCandidates: nearbyCandidates.slice(0, 3),
      createdAt: now,
      updatedAt: now,
    };

    await this.saveLocalHistoryRecord(localOfflineRecord);
    return localOfflineRecord;
  },

  async saveLocalHistoryRecord(record) {
    const existing = await storageService.getItem(STORAGE_KEYS.EMERGENCY_REQUESTS, []);
    const list = Array.isArray(existing) ? existing : [];
    const next = [record, ...list.filter((r) => r.id !== record.id)].slice(0, 20);
    await storageService.setItem(STORAGE_KEYS.EMERGENCY_REQUESTS, next);
    return record;
  },

  async getEmergencyRequests() {
    const health = await checkBackendHealth();
    const token = getAuthToken();
    if (health.reachable && token) {
      const res = await backendRequest(API_ENDPOINTS.EMERGENCY_REQUESTS);
      return (res?.emergencyRequests || []).map((r) => ({ ...r, backendConfirmed: true }));
    }
    const local = await storageService.getItem(STORAGE_KEYS.EMERGENCY_REQUESTS, []);
    return Array.isArray(local) ? local : [];
  },

  async getEmergencyRequestById(requestId) {
    const health = await checkBackendHealth();
    const token = getAuthToken();
    if (health.reachable && token && !String(requestId).startsWith('sos_local_')) {
      const res = await backendRequest(API_ENDPOINTS.EMERGENCY_REQUEST_BY_ID(requestId));
      return res?.emergencyRequest ? { ...res.emergencyRequest, backendConfirmed: true } : null;
    }
    const local = await storageService.getItem(STORAGE_KEYS.EMERGENCY_REQUESTS, []);
    return (Array.isArray(local) ? local : []).find((r) => r.id === requestId) || null;
  },

  async getLiveTracking(requestId) {
    const token = getAuthToken();
    if (!token || String(requestId).startsWith('sos_local_')) {
      return null;
    }
    const res = await backendRequest(API_ENDPOINTS.EMERGENCY_REQUEST_TRACKING(requestId));
    return res?.tracking || null;
  },

  async cancelSos(requestId) {
    const token = getAuthToken();
    if (token && !String(requestId).startsWith('sos_local_')) {
      const res = await backendRequest(API_ENDPOINTS.EMERGENCY_REQUEST_CANCEL(requestId), {
        method: 'POST',
      });
      return res.emergencyRequest;
    }
    const local = await storageService.getItem(STORAGE_KEYS.EMERGENCY_REQUESTS, []);
    const updated = (Array.isArray(local) ? local : []).map((r) =>
      r.id === requestId ? { ...r, status: 'CANCELLED', updatedAt: new Date().toISOString() } : r
    );
    await storageService.setItem(STORAGE_KEYS.EMERGENCY_REQUESTS, updated);
    return updated.find((r) => r.id === requestId) || null;
  },

  // --- Hospital Admin Actions (Requires HOSPITAL_ADMIN backend authorization) ---
  async acceptEmergencyRequest(requestId, { ambulanceId = null, readinessNotes = '' } = {}) {
    const res = await backendRequest(API_ENDPOINTS.EMERGENCY_REQUEST_ACCEPT(requestId), {
      method: 'POST',
      body: JSON.stringify({ ambulanceId, readinessNotes }),
    });
    return res.emergencyRequest;
  },

  async rejectEmergencyRequest(requestId, reason) {
    if (!reason || !String(reason).trim()) {
      throw new Error('Please enter a reason for declining this emergency request.');
    }
    const res = await backendRequest(API_ENDPOINTS.EMERGENCY_REQUEST_REJECT(requestId), {
      method: 'POST',
      body: JSON.stringify({ reason: String(reason).trim() }),
    });
    return res.emergencyRequest;
  },

  async updateReadinessOrArrival(requestId, { readinessNotes, confirmArrival = false }) {
    const res = await backendRequest(API_ENDPOINTS.EMERGENCY_REQUEST_READINESS(requestId), {
      method: 'PUT',
      body: JSON.stringify({ readinessNotes, confirmArrival }),
    });
    return res.emergencyRequest;
  },

  async openConsentQrSummary(requestId, token) {
    const res = await backendRequest(API_ENDPOINTS.EMERGENCY_REQUEST_QR_ACCESS(requestId), {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
    return res.emergencyQrSummary;
  },

  async escalateSos(requestId) {
    const res = await backendRequest(API_ENDPOINTS.EMERGENCY_REQUEST_ESCALATE(requestId), {
      method: 'POST',
    });
    return res.emergencyRequest;
  },

  /**
   * Opens an authenticated FastAPI WebSocket subscription for live SOS & ambulance tracking
   * with automatic reconnection backoff cleanly paired with REST fallback.
   */
  subscribeEmergencyLiveUpdates(requestId, { onMessage, onStatus } = {}) {
    const token = getAuthToken();
    if (
      !token ||
      !requestId ||
      String(requestId).startsWith('sos_local_') ||
      typeof WebSocket === 'undefined'
    ) {
      return { close: () => {} };
    }

    let closed = false;
    let socket = null;
    let pingTimer = null;
    let retryTimer = null;
    let attempt = 0;

    const connect = () => {
      if (closed) return;
      try {
        const wsUrl = getWebSocketUrl(`/ws/emergency/${encodeURIComponent(requestId)}`);
        socket = new WebSocket(wsUrl, ['healthmate', token]);
        socket.onopen = () => {
          attempt = 0;
          if (onStatus) onStatus('connected');
          pingTimer = setInterval(() => {
            if (socket && socket.readyState === WebSocket.OPEN) {
              socket.send('ping');
            }
          }, 20000);
        };
        socket.onmessage = (evt) => {
          try {
            const parsed = JSON.parse(evt.data);
            if (onMessage) onMessage(parsed);
          } catch {
            // ignore non-JSON frame
          }
        };
        socket.onerror = () => {
          if (onStatus) onStatus('error');
        };
        socket.onclose = () => {
          if (pingTimer) clearInterval(pingTimer);
          pingTimer = null;
          if (!closed) {
            if (onStatus) onStatus('reconnecting');
            const delay = Math.min(15000, 1500 * 2 ** attempt);
            attempt += 1;
            retryTimer = setTimeout(connect, delay);
          }
        };
      } catch {
        if (onStatus) onStatus('error');
      }
    };

    connect();

    return {
      close: () => {
        closed = true;
        if (pingTimer) clearInterval(pingTimer);
        if (retryTimer) clearTimeout(retryTimer);
        if (socket) {
          try {
            socket.close();
          } catch {
            // ignore
          }
        }
      },
    };
  },
};
