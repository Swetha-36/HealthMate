import {
  API_ENDPOINTS,
  VIDEO_PROVIDER_CONFIG,
  apiRequest,
  getAuthToken,
  isRemoteEnabled,
} from './apiClient';
import { STORAGE_KEYS, createEntityId, storageService } from './storageService';
import { authSessionService } from './authSessionService';

/**
 * Video Consultation session & provider lifecycle service.
 *
 * Designed for a privacy-conscious WebRTC / SFU provider (e.g., LiveKit, Daily, Twilio).
 * When VIDEO_PROVIDER_CONFIG.configured is false (local/demo mode), session state and
 * waiting-room presence persist locally, and the UI surfaces an explicit integration
 * notice instead of simulating a fake live video stream.
 */
export const videoConsultationService = {
  getProviderStatus() {
    return {
      isConfigured: Boolean(
        VIDEO_PROVIDER_CONFIG.configured && VIDEO_PROVIDER_CONFIG.signalingUrl
      ),
      providerName: VIDEO_PROVIDER_CONFIG.providerName,
      signalingUrl: VIDEO_PROVIDER_CONFIG.signalingUrl,
      iceServersConfigured: VIDEO_PROVIDER_CONFIG.iceServersConfigured,
      requiredIntegrationSteps: [
        'Configure a WebRTC/SFU provider (LiveKit, Daily, or Twilio Video) in VIDEO_PROVIDER_CONFIG.',
        'Implement backend token minting endpoint at /video-consultations/appointment/:id returning roomUrl and short-lived JWT.',
        'Install and wire a native/web WebRTC media client (e.g., @livekit/react-native or react-native-webrtc) in a development build.',
      ],
    };
  },

  async getAllSessions() {
    if (isRemoteEnabled() && getAuthToken()) {
      const res = await apiRequest(API_ENDPOINTS.VIDEO_SESSIONS);
      return Array.isArray(res) ? res : res?.sessions || [];
    }
    const list = await storageService.getItem(STORAGE_KEYS.VIDEO_SESSIONS, []);
    return Array.isArray(list) ? list : [];
  },

  async getOrCreateSession(appointment) {
    if (!appointment || appointment.consultationType !== 'Video') {
      throw new Error('Video consultation session is only available for Video appointments.');
    }

    const authorized = await authSessionService.canAccessAppointment(appointment);
    if (!authorized) {
      throw new Error('Unauthorized access to this video consultation session.');
    }

    if (isRemoteEnabled() && getAuthToken()) {
      const res = await apiRequest(API_ENDPOINTS.VIDEO_SESSIONS, {
        method: 'POST',
        body: JSON.stringify({ appointmentId: appointment.id }),
      });
      return res?.session || res;
    }

    const sessions = await this.getAllSessions();
    const existing = sessions.find((s) => s.appointmentId === appointment.id);
    if (existing) return existing;

    const now = new Date().toISOString();
    const session = {
      id: createEntityId('vsess'),
      appointmentId: appointment.id,
      bookingCode: appointment.bookingCode || appointment.id,
      roomId: appointment.videoRoomId || `mc-room-${appointment.id}`,
      doctorId: appointment.doctorId || null,
      doctorName: appointment.doctorName,
      patientId: appointment.patientId || 'patient_primary',
      connectionStatus: 'waiting_room', // 'waiting_room' | 'connecting' | 'connected_preview' | 'connected_live' | 'reconnecting' | 'disconnected' | 'ended'
      encryptionProtocol: 'DTLS-SRTP (E2EE ready when WebRTC provider configured)',
      providerConfigured: this.getProviderStatus().isConfigured,
      joinUrl: null,
      patientInWaitingRoom: false,
      doctorJoined: false,
      micEnabled: true,
      cameraEnabled: true,
      speakerOn: true,
      startedAt: null,
      endedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    await storageService.setItem(STORAGE_KEYS.VIDEO_SESSIONS, [session, ...sessions]);
    return session;
  },

  async updateSession(sessionId, patch) {
    const sessions = await this.getAllSessions();
    const next = sessions.map((s) =>
      s.id === sessionId
        ? {
            ...s,
            ...patch,
            updatedAt: new Date().toISOString(),
          }
        : s
    );
    await storageService.setItem(STORAGE_KEYS.VIDEO_SESSIONS, next);
    return next.find((s) => s.id === sessionId) || null;
  },

  async enterWaitingRoom(sessionId, role = 'patient') {
    const patch =
      role === 'doctor'
        ? { doctorJoined: true, connectionStatus: 'connecting' }
        : { patientInWaitingRoom: true, connectionStatus: 'waiting_room' };
    return this.updateSession(sessionId, patch);
  },

  async joinSession(sessionId, role = 'patient') {
    const providerStatus = this.getProviderStatus();
    const targetStatus = providerStatus.isConfigured ? 'connected_live' : 'connected_preview';
    const patch = {
      connectionStatus: targetStatus,
      startedAt: new Date().toISOString(),
      ...(role === 'doctor' ? { doctorJoined: true } : { patientInWaitingRoom: true }),
    };
    return this.updateSession(sessionId, patch);
  },

  async simulateReconnect(sessionId) {
    const providerStatus = this.getProviderStatus();
    await this.updateSession(sessionId, { connectionStatus: 'reconnecting' });
    return this.updateSession(sessionId, {
      connectionStatus: providerStatus.isConfigured ? 'connected_live' : 'connected_preview',
    });
  },

  async markDisconnected(sessionId) {
    return this.updateSession(sessionId, { connectionStatus: 'disconnected' });
  },

  async endSession(sessionId) {
    if (isRemoteEnabled() && getAuthToken()) {
      const res = await apiRequest(API_ENDPOINTS.VIDEO_SESSION_END(sessionId), {
        method: 'POST',
        body: JSON.stringify({}),
      });
      return res?.session || res;
    }
    return this.updateSession(sessionId, {
      connectionStatus: 'ended',
      endedAt: new Date().toISOString(),
    });
  },
};
