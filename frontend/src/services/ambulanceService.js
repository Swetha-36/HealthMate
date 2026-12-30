import {
  API_ENDPOINTS,
  backendRequest,
  checkBackendHealth,
  getAuthToken,
} from './apiClient';
import { createEntityId, STORAGE_KEYS, storageService } from './storageService';
import { authSessionService } from './authSessionService';

export const AMBULANCE_CATEGORIES = [
  'Basic Life Support',
  'Advanced Life Support',
  'ICU Mobile Unit',
  'Patient Transport',
  'NICU/PICU',
];

export const AMBULANCE_STATUSES = ['Available', 'Dispatched', 'On Trip', 'Offline'];

export const ambulanceService = {
  async getAmbulances() {
    const health = await checkBackendHealth();
    const token = getAuthToken();
    if (health.reachable && token) {
      const res = await backendRequest(API_ENDPOINTS.AMBULANCES);
      return res?.ambulances || [];
    }
    const local = await storageService.getItem(STORAGE_KEYS.AMBULANCES, []);
    return Array.isArray(local) ? local : [];
  },

  async registerAmbulance(input) {
    await authSessionService.requireAuthorizedRole(['ambulance_staff', 'hospital_admin']);
    const vehicleNumber = String(input.vehicleNumber || '').trim().toUpperCase();
    const driverName = String(input.driverName || '').trim();
    const driverPhone = String(input.driverPhone || '').trim();

    if (!vehicleNumber || !driverName || !driverPhone) {
      throw new Error('Vehicle registration number, driver name, and contact number are required.');
    }

    const health = await checkBackendHealth();
    const token = getAuthToken();
    if (health.reachable && token) {
      return backendRequest(API_ENDPOINTS.AMBULANCES, {
        method: 'POST',
        body: JSON.stringify({ ...input, vehicleNumber, driverName, driverPhone }),
      });
    }

    const list = await storageService.getItem(STORAGE_KEYS.AMBULANCES, []);
    const created = {
      id: createEntityId('amb'),
      hospitalId: input.hospitalId || null,
      vehicleNumber,
      driverName,
      driverPhone,
      category: AMBULANCE_CATEGORIES.includes(input.category)
        ? input.category
        : 'Basic Life Support',
      availabilityStatus: 'Available',
      coordinates: input.coordinates || null,
      lastLocationAt: input.coordinates ? new Date().toISOString() : null,
      updatedAt: new Date().toISOString(),
    };
    await storageService.setItem(STORAGE_KEYS.AMBULANCES, [
      created,
      ...(Array.isArray(list) ? list : []),
    ]);
    return created;
  },

  async updateAmbulance(ambulanceId, patch) {
    await authSessionService.requireAuthorizedRole(['ambulance_staff', 'hospital_admin']);
    const health = await checkBackendHealth();
    const token = getAuthToken();
    if (health.reachable && token) {
      return backendRequest(API_ENDPOINTS.AMBULANCE_BY_ID(ambulanceId), {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
    }
    const list = await storageService.getItem(STORAGE_KEYS.AMBULANCES, []);
    const updated = (Array.isArray(list) ? list : []).map((a) =>
      a.id === ambulanceId ? { ...a, ...patch, updatedAt: new Date().toISOString() } : a
    );
    await storageService.setItem(STORAGE_KEYS.AMBULANCES, updated);
    return updated.find((a) => a.id === ambulanceId) || null;
  },

  async getAssignments() {
    const health = await checkBackendHealth();
    const token = getAuthToken();
    if (health.reachable && token) {
      const res = await backendRequest(API_ENDPOINTS.AMBULANCE_ASSIGNMENTS);
      return res?.assignments || [];
    }
    const local = await storageService.getItem(STORAGE_KEYS.AMBULANCE_ASSIGNMENTS, []);
    return Array.isArray(local) ? local : [];
  },

  async respondToAssignment(assignmentId, action, reason = '') {
    await authSessionService.requireAuthorizedRole('ambulance_staff');
    return backendRequest(API_ENDPOINTS.AMBULANCE_ASSIGNMENT_ACTION(assignmentId, action), {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  async updateTripStatus(assignmentId, status) {
    await authSessionService.requireAuthorizedRole('ambulance_staff');
    return backendRequest(API_ENDPOINTS.AMBULANCE_ASSIGNMENT_ACTION(assignmentId, 'status'), {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
  },

  /**
   * Pushes authentic GPS coordinates from the device (never simulated movement).
   */
  async pushLocationUpdate(ambulanceId, { latitude, longitude, speedKmh = null, heading = null }) {
    await authSessionService.requireAuthorizedRole('ambulance_staff');
    if (
      typeof latitude !== 'number' ||
      typeof longitude !== 'number' ||
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      throw new Error('Valid GPS coordinates are required.');
    }

    const health = await checkBackendHealth();
    const token = getAuthToken();
    if (health.reachable && token) {
      return backendRequest(API_ENDPOINTS.AMBULANCE_LOCATION(ambulanceId), {
        method: 'POST',
        body: JSON.stringify({ latitude, longitude, speedKmh, heading }),
      });
    }

    // Local persistence fallback when backend is offline
    const list = await storageService.getItem(STORAGE_KEYS.AMBULANCES, []);
    const now = new Date().toISOString();
    const updated = (Array.isArray(list) ? list : []).map((a) =>
      a.id === ambulanceId
        ? { ...a, coordinates: { latitude, longitude }, lastLocationAt: now, updatedAt: now }
        : a
    );
    await storageService.setItem(STORAGE_KEYS.AMBULANCES, updated);
    return { ok: true, localOnly: true, recordedAt: now };
  },
};
