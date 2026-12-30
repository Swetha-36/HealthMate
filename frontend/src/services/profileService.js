import {
  API_ENDPOINTS,
  apiRequest,
  getAuthToken,
  isRemoteEnabled,
} from './apiClient';
import { STORAGE_KEYS, storageService } from './storageService';
import { calculateAge } from '../utils/dateUtils';
import { validateProfileForm } from '../utils/validators';
import { notificationService } from './notificationService';
import { authSessionService } from './authSessionService';
import { DEMO_CREDENTIALS } from '../constants/demoData';

export const profileService = {
  async getProfile() {
    if (isRemoteEnabled()) {
      return apiRequest(API_ENDPOINTS.PROFILE);
    }
    const profile = await storageService.getItem(STORAGE_KEYS.PROFILE, null);
    if (!profile) return null;
    return {
      ...profile,
      age: calculateAge(profile.dateOfBirth),
    };
  },

  async saveProfile(profileInput, { notifyChange = true } = {}) {
    const validation = validateProfileForm(profileInput);
    if (!validation.isValid) {
      const err = new Error('Validation failed');
      err.validationErrors = validation.errors;
      throw err;
    }

    const sanitized = {
      id: profileInput.id || 'patient_primary',
      fullName: profileInput.fullName.trim(),
      dateOfBirth: profileInput.dateOfBirth.trim(),
      age: calculateAge(profileInput.dateOfBirth.trim()),
      gender: profileInput.gender,
      phone: profileInput.phone.trim(),
      email: (profileInput.email || '').trim(),
      photoUri: profileInput.photoUri || null,
      bloodGroup: profileInput.bloodGroup,
      height: profileInput.height ? String(profileInput.height).trim() : '',
      weight: profileInput.weight ? String(profileInput.weight).trim() : '',
      address: (profileInput.address || '').trim(),
      emergencyContactName: profileInput.emergencyContactName.trim(),
      emergencyContactRelation: (profileInput.emergencyContactRelation || '').trim(),
      emergencyContactPhone: profileInput.emergencyContactPhone.trim(),
      allergies: (profileInput.allergies || '').trim(),
      conditions: (profileInput.conditions || '').trim(),
      emergencyInstructions: (profileInput.emergencyInstructions || '').trim(),
      updatedAt: new Date().toISOString(),
    };

    if (isRemoteEnabled()) {
      return apiRequest(API_ENDPOINTS.PROFILE, {
        method: 'PUT',
        body: JSON.stringify(sanitized),
      });
    }

    await storageService.setItem(STORAGE_KEYS.PROFILE, sanitized);

    if (notifyChange) {
      await notificationService.addNotification({
        type: 'PROFILE',
        title: 'Medical Profile Updated',
        body: 'Your patient health profile and emergency contact details were saved.',
        relatedId: sanitized.id,
      });
    }

    return sanitized;
  },

  async getEmergencyCardSettings() {
    if (isRemoteEnabled()) return apiRequest(API_ENDPOINTS.EMERGENCY_CONSENT);
    const existing = await storageService.getItem(STORAGE_KEYS.EMERGENCY_CARD, null);
    if (existing) return existing;
    const defaultSettings = {
      consentGranted: true,
      consentUpdatedAt: new Date().toISOString(),
      includeEmergencyContact: true,
      includeAllergiesAndConditions: true,
      includeInstructions: true,
      accessToken: `MC-EMG-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
    };
    await storageService.setItem(STORAGE_KEYS.EMERGENCY_CARD, defaultSettings);
    return defaultSettings;
  },

  async updateEmergencyCardSettings(patch) {
    const current = await this.getEmergencyCardSettings();
    let next = {
      ...current,
      ...patch,
      consentUpdatedAt: new Date().toISOString(),
    };
    if (isRemoteEnabled() && getAuthToken()) {
      const remote = await apiRequest(API_ENDPOINTS.EMERGENCY_CONSENT, {
        method: 'PUT',
        body: JSON.stringify({
          consentGranted: next.consentGranted,
          includeAllergiesAndConditions: next.includeAllergiesAndConditions,
          includeEmergencyContact: next.includeEmergencyContact,
          includeInstructions: next.includeInstructions,
          includeBloodGroup: patch.includeBloodGroup,
          medicineIds: patch.medicineIds,
          rotateToken: Boolean(patch?.rotateToken),
        }),
      });
      return remote;
    }
    await storageService.setItem(STORAGE_KEYS.EMERGENCY_CARD, next);
    return next;
  },

  async regenerateEmergencyToken() {
    if (isRemoteEnabled()) return this.updateEmergencyCardSettings({ rotateToken: true });
    const token = `MC-EMG-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    return this.updateEmergencyCardSettings({ accessToken: token });
  },

  async getAppPreferences() {
    const defaults = {
      medicineReminders: true,
      appointmentReminders: true,
      missedDoseAlerts: true,
      recordUpdates: true,
      largeTextMode: false,
      appearanceMode: 'system',
      language: 'en',
    };
    const existing = await storageService.getItem(STORAGE_KEYS.PREFERENCES, null);
    if (existing) return { ...defaults, ...existing };
    await storageService.setItem(STORAGE_KEYS.PREFERENCES, defaults);
    return defaults;
  },

  async updateAppPreferences(patch) {
    const current = await this.getAppPreferences();
    const next = { ...current, ...patch };
    await storageService.setItem(STORAGE_KEYS.PREFERENCES, next);
    return next;
  },

  async getSession() {
    const existing = await storageService.getItem(STORAGE_KEYS.SESSION, null);
    if (existing) return existing;
    const defaultSession = {
      signedIn: false,
      isDemo: true,
      email: DEMO_CREDENTIALS.email,
      rememberMe: true,
    };
    await storageService.setItem(STORAGE_KEYS.SESSION, defaultSession);
    return defaultSession;
  },

  async signIn({ email, password, rememberMe = true }) {
    const normalizedEmail = (email || '').trim().toLowerCase();
    const trimmedPass = (password || '').trim();

    if (!normalizedEmail || !trimmedPass) {
      throw new Error('Please enter both email and password.');
    }

    if (isRemoteEnabled()) {
      const remoteSession = await authSessionService.loginWithBackend({
        email: normalizedEmail,
        password: trimmedPass,
        expectedRole: 'PATIENT',
      });
      const session = {
        signedIn: true,
        isDemo: false,
        email: normalizedEmail,
        rememberMe,
        role: remoteSession.role,
        userId: remoteSession.userId,
        signedInAt: new Date().toISOString(),
      };
      await storageService.setItem(STORAGE_KEYS.SESSION, session);
      return session;
    }

    const isDemoMatch =
      normalizedEmail === DEMO_CREDENTIALS.email.toLowerCase() &&
      trimmedPass === DEMO_CREDENTIALS.password;

    if (!isDemoMatch && trimmedPass.length < 6) {
      throw new Error(
        `Invalid credentials. Use the demo credentials (${DEMO_CREDENTIALS.email} / ${DEMO_CREDENTIALS.password}) or a 6+ character password.`
      );
    }

    const session = {
      signedIn: true,
      isDemo: isDemoMatch,
      email: normalizedEmail,
      rememberMe,
      role: 'patient',
      userId: 'patient_primary',
      signedInAt: new Date().toISOString(),
    };
    await authSessionService.setPatientSession({
      userId: 'patient_primary',
      displayName: isDemoMatch ? DEMO_CREDENTIALS.patientName : normalizedEmail,
    });
    await storageService.setItem(STORAGE_KEYS.SESSION, session);
    return session;
  },

  async signInDemo({ rememberMe = true } = {}) {
    if (isRemoteEnabled()) {
      const remoteSession = await authSessionService.loginDemoWithBackend();
      const session = {
        signedIn: true,
        isDemo: true,
        email: remoteSession.email || DEMO_CREDENTIALS.email,
        rememberMe,
        role: remoteSession.role,
        userId: remoteSession.userId,
        signedInAt: new Date().toISOString(),
      };
      await storageService.setItem(STORAGE_KEYS.SESSION, session);
      return session;
    }

    const session = {
      signedIn: true,
      isDemo: true,
      email: DEMO_CREDENTIALS.email,
      rememberMe,
      role: 'patient',
      userId: 'patient_primary',
      signedInAt: new Date().toISOString(),
    };
    await authSessionService.setPatientSession({
      userId: 'patient_primary',
      displayName: DEMO_CREDENTIALS.patientName,
    });
    await storageService.setItem(STORAGE_KEYS.SESSION, session);
    return session;
  },

  async signOut() {
    if (isRemoteEnabled()) {
      await authSessionService.logoutFromBackend();
    } else {
      await storageService.removeItem(STORAGE_KEYS.AUTH_SESSION);
    }
    const next = {
      signedIn: false,
      isDemo: !isRemoteEnabled(),
      email: DEMO_CREDENTIALS.email,
      rememberMe: true,
      signedOutAt: new Date().toISOString(),
    };
    await storageService.setItem(STORAGE_KEYS.SESSION, next);
    return next;
  },
};
