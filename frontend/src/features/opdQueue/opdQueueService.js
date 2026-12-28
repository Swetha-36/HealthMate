import { API_ENDPOINTS, apiRequest, getAuthToken, isRemoteEnabled } from '../../services/apiClient.js';
import { STORAGE_KEYS, storageService } from '../../services/storageService.js';

function canUseRemote() {
  return isRemoteEnabled() && Boolean(getAuthToken());
}

export function computeQueueMetrics(queue, nowDate = new Date()) {
  const patientToken = Number(queue?.patientToken ?? 24);
  const currentToken = Number(queue?.currentToken ?? 18);
  const avgMin = Number(queue?.avgMinutesPerPatient ?? 6);
  const travelMin = Number(queue?.hospitalTravelMinutes ?? 12);
  const tokensAhead = Math.max(0, patientToken - currentToken);
  const estimatedWaitMinutes = tokensAhead * avgMin;
  const leaveInMin = Math.max(0, estimatedWaitMinutes - travelMin - 10);
  const departTime = new Date(nowDate.getTime() + leaveInMin * 60000);
  const suggestedDepartureTime = departTime.toLocaleTimeString([], {
    hour: 'numeric',
    minute: '2-digit',
  });
  const queueStatus = currentToken >= patientToken ? 'your_turn' : queue?.queueStatus || 'live';
  return {
    ...queue,
    patientToken,
    currentToken,
    tokensAhead,
    avgMinutesPerPatient: avgMin,
    hospitalTravelMinutes: travelMin,
    estimatedWaitMinutes,
    suggestedDepartureTime,
    shouldLeaveNow: tokensAhead > 0 && leaveInMin <= 5,
    queueStatus,
  };
}

export const opdQueueService = {
  async getQueue(appointment) {
    if (!appointment?.id) return null;
    if (canUseRemote()) {
      try {
        return await apiRequest(API_ENDPOINTS.OPD_QUEUE_APPT(appointment.id));
      } catch {
        // Graceful fallback in offline mode
      }
    }
    const map = (await storageService.getItem(STORAGE_KEYS.OPD_QUEUES, {})) || {};
    const existing = map[appointment.id] || {
      appointmentId: appointment.id,
      doctorId: appointment.doctorId || null,
      doctorName: appointment.doctorName || 'Doctor',
      hospitalName: appointment.hospitalName || 'Hospital OPD',
      patientToken: 24,
      currentToken: 18,
      avgMinutesPerPatient: 6,
      hospitalTravelMinutes: 12,
      queueStatus: 'live',
      updatedAt: new Date().toISOString(),
    };
    return computeQueueMetrics(existing);
  },

  async advanceQueue(appointment) {
    if (!appointment?.id) return null;
    if (canUseRemote()) {
      return apiRequest(API_ENDPOINTS.OPD_QUEUE_ADVANCE(appointment.id), {
        method: 'POST',
      });
    }
    const map = (await storageService.getItem(STORAGE_KEYS.OPD_QUEUES, {})) || {};
    const current = map[appointment.id] || {
      appointmentId: appointment.id,
      doctorId: appointment.doctorId || null,
      doctorName: appointment.doctorName || 'Doctor',
      hospitalName: appointment.hospitalName || 'Hospital OPD',
      patientToken: 24,
      currentToken: 18,
      avgMinutesPerPatient: 6,
      hospitalTravelMinutes: 12,
      queueStatus: 'live',
    };
    const next = computeQueueMetrics({
      ...current,
      currentToken: Number(current.currentToken) + 1,
      updatedAt: new Date().toISOString(),
    });
    map[appointment.id] = next;
    await storageService.setItem(STORAGE_KEYS.OPD_QUEUES, map);
    return next;
  },
};
