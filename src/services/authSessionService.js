import { API_ENDPOINTS, apiRequest, isRemoteEnabled, setAuthToken } from './apiClient';
import { STORAGE_KEYS, storageService } from './storageService';

const DEFAULT_SESSION = {
  authenticated: true,
  role: 'patient', // 'patient' | 'doctor'
  userId: 'patient_primary',
  displayName: 'Eleanor Vance',
  doctorId: null,
  authMode: 'LOCAL_DEMO',
  updatedAt: new Date().toISOString(),
};

export const authSessionService = {
  async getSession() {
    if (isRemoteEnabled()) {
      return apiRequest(API_ENDPOINTS.AUTH_SESSION);
    }
    const existing = await storageService.getItem(STORAGE_KEYS.AUTH_SESSION, null);
    if (existing && existing.userId) {
      return existing;
    }
    await storageService.setItem(STORAGE_KEYS.AUTH_SESSION, DEFAULT_SESSION);
    return DEFAULT_SESSION;
  },

  async setPatientSession({ userId = 'patient_primary', displayName = 'Patient', token = null } = {}) {
    if (token) setAuthToken(token);
    const session = {
      authenticated: true,
      role: 'patient',
      userId,
      displayName,
      doctorId: null,
      authMode: isRemoteEnabled() ? 'REMOTE_BEARER' : 'LOCAL_DEMO',
      updatedAt: new Date().toISOString(),
    };
    await storageService.setItem(STORAGE_KEYS.AUTH_SESSION, session);
    return session;
  },

  async setDoctorSession({ doctorId, doctorName, token = null }) {
    if (!doctorId) {
      throw new Error('Doctor ID is required to authorize doctor portal access.');
    }
    if (token) setAuthToken(token);
    const session = {
      authenticated: true,
      role: 'doctor',
      userId: doctorId,
      displayName: doctorName || 'Clinician',
      doctorId,
      authMode: isRemoteEnabled() ? 'REMOTE_BEARER' : 'LOCAL_DEMO',
      updatedAt: new Date().toISOString(),
    };
    await storageService.setItem(STORAGE_KEYS.AUTH_SESSION, session);
    return session;
  },

  async requireAuthorizedRole(requiredRole) {
    const session = await this.getSession();
    if (!session?.authenticated) {
      const err = new Error('Authentication required.');
      err.code = 'UNAUTHENTICATED';
      throw err;
    }
    if (requiredRole && session.role !== requiredRole) {
      const err = new Error(`Access denied. ${requiredRole} authorization required.`);
      err.code = 'FORBIDDEN';
      throw err;
    }
    return session;
  },

  async canAccessAppointment(appointment) {
    if (!appointment) return false;
    const session = await this.getSession();
    if (!session?.authenticated) return false;
    if (session.role === 'doctor') {
      return appointment.doctorId === session.doctorId;
    }
    return !appointment.patientId || appointment.patientId === session.userId;
  },
};
