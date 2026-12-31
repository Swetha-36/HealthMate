import { ecosystemRoute } from '../navigation/ecosystemRoutes.js';
import {
  API_ENDPOINTS,
  apiRequest,
  backendRequest,
  getAuthToken,
  isRemoteEnabled,
  setAuthToken,
} from './apiClient';
import { STORAGE_KEYS, storageService } from './storageService';

const DEFAULT_SESSION = {
  authenticated: true,
  role: 'patient', // 'patient' | 'doctor' | 'hospital_admin' | 'ambulance_staff'
  userId: 'patient_primary',
  displayName: 'Eleanor Vance',
  doctorId: null,
  hospitalId: null,
  ambulanceId: null,
  authMode: 'LOCAL_DEMO',
  updatedAt: new Date().toISOString(),
};

function mapBackendRoleToClient(role) {
  switch (String(role || '').toUpperCase()) {
    case 'DOCTOR':
      return 'doctor';
    case 'HOSPITAL_ADMIN':
      return 'hospital_admin';
    case 'AMBULANCE_STAFF':
      return 'ambulance_staff';
    case 'PATIENT':
      return 'patient';
    default:
      if (ecosystemRoute(role)) return role.toLowerCase();
      throw new Error('Unrecognized account role.');
  }
}

export const authSessionService = {
  async getSession() {
    const storedToken = getAuthToken();
    if (isRemoteEnabled() && storedToken) {
      try {
        const res = await apiRequest(API_ENDPOINTS.AUTH_ME);
        if (res?.user) {
          return {
            authenticated: true,
            role: mapBackendRoleToClient(res.user.role),
            userId: res.user.linkedPatientId || res.user.id || res.user.sub,
            displayName: res.user.fullName,
            doctorId: res.user.linkedDoctorId || null,
            hospitalId: res.user.linkedHospitalId || null,
            ambulanceId: res.user.linkedAmbulanceId || null,
            providerId: res.user.linkedProviderId || null,
            bloodBankId: res.user.linkedBloodBankId || null,
            caretakerId: res.user.linkedCaretakerId || null,

            authMode: 'REMOTE_BEARER',
            updatedAt: new Date().toISOString(),
          };
        }
      } catch (err) {
        if (err?.statusCode === 401) {
          await this.clearBackendToken();
        }
      }
    }
    if (isRemoteEnabled()) return { authenticated: false, authMode: 'REMOTE_BEARER' };
    const existing = await storageService.getItem(STORAGE_KEYS.AUTH_SESSION, null);
    if (existing && existing.userId) {
      return existing;
    }
    await storageService.setItem(STORAGE_KEYS.AUTH_SESSION, DEFAULT_SESSION);
    return DEFAULT_SESSION;
  },

  async loginWithBackend({ email, password, expectedRole, otp }) {
    const data = await backendRequest(API_ENDPOINTS.AUTH_LOGIN, {
      method: 'POST',
      body: JSON.stringify({ email, password, otp: otp || undefined }),
    });
    if (expectedRole === 'ECOSYSTEM' ? !ecosystemRoute(data.user.role) : expectedRole && data.user.role !== expectedRole) {
      throw new Error(
        expectedRole === 'PATIENT'
          ? 'Patient sign-in accepts patient accounts only. Use Staff Portal for doctor, hospital, or ambulance accounts.'
          : 'Choose the correct account type.',
      );
    }
    setAuthToken(data.token, data);
    const session = {
      authenticated: true,
      role: mapBackendRoleToClient(data.user.role),
      userId: data.user.linkedPatientId || data.user.id,
      backendUserId: data.user.id,
      email: data.user.email,
      displayName: data.user.fullName,
      doctorId: data.user.linkedDoctorId || null,
      hospitalId: data.user.linkedHospitalId || null,
      ambulanceId: data.user.linkedAmbulanceId || null,
            providerId: data.user.linkedProviderId || null,
            bloodBankId: data.user.linkedBloodBankId || null,
            caretakerId: data.user.linkedCaretakerId || null,

      authMode: 'REMOTE_BEARER',
      updatedAt: new Date().toISOString(),
    };
    await storageService.setItem(STORAGE_KEYS.AUTH_SESSION, session);
    await storageService.setItem(STORAGE_KEYS.SESSION, {
      signedIn: true,
      isDemo: false,
      email: data.user.email,
      rememberMe: true,
      role: session.role,
      userId: session.userId,
      signedInAt: session.updatedAt,
    });
    return session;
  },

  async loginDemoWithBackend() {
    const data = await backendRequest(API_ENDPOINTS.AUTH_DEMO_LOGIN, {
      method: 'POST',
    });
    setAuthToken(data.token, data);
    const session = {
      authenticated: true,
      role: mapBackendRoleToClient(data.user.role),
      userId: data.user.linkedPatientId || data.user.id,
      backendUserId: data.user.id,
      email: data.user.email,
      displayName: data.user.fullName,
      doctorId: data.user.linkedDoctorId || null,
      hospitalId: data.user.linkedHospitalId || null,
      ambulanceId: data.user.linkedAmbulanceId || null,
            providerId: data.user.linkedProviderId || null,
            bloodBankId: data.user.linkedBloodBankId || null,
            caretakerId: data.user.linkedCaretakerId || null,

      authMode: 'REMOTE_BEARER',
      isDemo: true,
      updatedAt: new Date().toISOString(),
    };
    await storageService.setItem(STORAGE_KEYS.AUTH_SESSION, session);
    await storageService.setItem(STORAGE_KEYS.SESSION, {
      signedIn: true,
      isDemo: true,
      email: data.user.email,
      rememberMe: true,
      role: session.role,
      userId: session.userId,
      signedInAt: session.updatedAt,
    });
    return session;
  },

  async registerWithBackend(payload) {
    const data = await backendRequest(API_ENDPOINTS.AUTH_REGISTER, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setAuthToken(data.token, data);
    const session = {
      authenticated: true,
      role: mapBackendRoleToClient(data.user.role),
      userId: data.user.linkedPatientId || data.user.id,
      backendUserId: data.user.id,
      email: data.user.email,
      displayName: data.user.fullName,
      doctorId: data.user.linkedDoctorId || null,
      hospitalId: data.user.linkedHospitalId || null,
      ambulanceId: data.user.linkedAmbulanceId || null,
            providerId: data.user.linkedProviderId || null,
            bloodBankId: data.user.linkedBloodBankId || null,
            caretakerId: data.user.linkedCaretakerId || null,

      authMode: 'REMOTE_BEARER',
      updatedAt: new Date().toISOString(),
    };
    await storageService.setItem(STORAGE_KEYS.AUTH_SESSION, session);
    await storageService.setItem(STORAGE_KEYS.SESSION, {
      signedIn: true,
      isDemo: false,
      email: data.user.email,
      rememberMe: true,
      role: session.role,
      userId: session.userId,
      signedInAt: session.updatedAt,
    });
    return session;
  },

  async clearBackendToken() {
    setAuthToken(null);
    await storageService.removeItem(STORAGE_KEYS.BACKEND_AUTH_TOKEN);
  },

  async logoutFromBackend() {
    if (isRemoteEnabled() && getAuthToken()) {
      try {
        await backendRequest(API_ENDPOINTS.AUTH_LOGOUT, { method: 'POST' });
      } catch {
        // Proceed with local cleanup even if token already expired
      }
    }
    await this.clearBackendToken();
    await storageService.removeItem(STORAGE_KEYS.AUTH_SESSION);
  },

  async requestPasswordReset(email) {
    return backendRequest(API_ENDPOINTS.AUTH_PASSWORD_RESET_REQUEST, {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async confirmPasswordReset({ email, resetToken, newPassword }) {
    return backendRequest(API_ENDPOINTS.AUTH_PASSWORD_RESET_CONFIRM, {
      method: 'POST',
      body: JSON.stringify({ email, resetToken, newPassword }),
    });
  },

  async setPatientSession({ userId = 'patient_primary', displayName = 'Patient', token = null } = {}) {
    if (token) {
      setAuthToken(token);
    }
    const session = {
      authenticated: true,
      role: 'patient',
      userId,
      displayName,
      doctorId: null,
      hospitalId: null,
      ambulanceId: null,
      authMode: isRemoteEnabled() ? 'REMOTE_BEARER' : 'LOCAL_DEMO',
      updatedAt: new Date().toISOString(),
    };
    await storageService.setItem(STORAGE_KEYS.AUTH_SESSION, session);
    return session;
  },

  async setDoctorSession({ doctorId, doctorName, hospitalId = null, token = null }) {
    if (!doctorId) {
      throw new Error('Doctor ID is required to authorize doctor portal access.');
    }
    if (token) {
      setAuthToken(token);
    }
    const session = {
      authenticated: true,
      role: 'doctor',
      userId: doctorId,
      displayName: doctorName || 'Clinician',
      doctorId,
      hospitalId,
      ambulanceId: null,
      authMode: isRemoteEnabled() ? 'REMOTE_BEARER' : 'LOCAL_DEMO',
      updatedAt: new Date().toISOString(),
    };
    await storageService.setItem(STORAGE_KEYS.AUTH_SESSION, session);
    return session;
  },

  async setHospitalAdminSession({ hospitalId, hospitalName, userId = null, displayName = null, token = null }) {
    if (!hospitalId) {
      throw new Error('Hospital ID is required for Hospital Admin authorization.');
    }
    if (token) {
      setAuthToken(token);
    }
    const session = {
      authenticated: true,
      role: 'hospital_admin',
      userId: userId || `hosp_admin_${hospitalId}`,
      displayName: displayName || `${hospitalName || 'Hospital'} Admin`,
      doctorId: null,
      hospitalId,
      ambulanceId: null,
      authMode: token ? 'REMOTE_BEARER' : 'LOCAL_DEMO',
      updatedAt: new Date().toISOString(),
    };
    await storageService.setItem(STORAGE_KEYS.AUTH_SESSION, session);
    return session;
  },

  async setAmbulanceSession({ ambulanceId, vehicleNumber, hospitalId = null, userId = null, displayName = null, token = null }) {
    if (!ambulanceId) {
      throw new Error('Ambulance ID is required for Ambulance Staff authorization.');
    }
    if (token) {
      setAuthToken(token);
    }
    const session = {
      authenticated: true,
      role: 'ambulance_staff',
      userId: userId || `amb_staff_${ambulanceId}`,
      displayName: displayName || `${vehicleNumber || 'Ambulance'} Crew`,
      doctorId: null,
      hospitalId,
      ambulanceId,
      authMode: token ? 'REMOTE_BEARER' : 'LOCAL_DEMO',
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
    const allowed = Array.isArray(requiredRole) ? requiredRole : requiredRole ? [requiredRole] : [];
    if (allowed.length > 0 && !allowed.includes(session.role)) {
      const err = new Error(`Access denied. ${allowed.join(' or ')} authorization required.`);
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
    if (session.role === 'hospital_admin') {
      return appointment.hospitalId === session.hospitalId;
    }
    return !appointment.patientId || appointment.patientId === session.userId;
  },
};
