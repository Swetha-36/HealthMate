/**
 * Dual-mode Doctor–Patient Clinical Chat service (REMOTE FastAPI + LOCAL AsyncStorage).
 * Includes structured clinical card payload builders, formatting, and optimistic reconciliation.
 */
import { API_ENDPOINTS, apiRequest, getAuthToken, isRemoteEnabled } from '../../services/apiClient';
import { STORAGE_KEYS, createEntityId, storageService } from '../../services/storageService';
import { formatVitalValue } from '../../utils/vitalsEngine';
import { isFemaleGender } from '../../utils/pregnancyEngine';

export const QUICK_SYMPTOMS_CHIPS = [
  'Mild headache since morning',
  'Elevated home blood pressure reading',
  'Missed evening dose — checking advice',
  'Mild dizziness after standing up',
  'Persistent dry cough (2 days)',
];

export const DOCTOR_QUICK_REPLIES = [
  'Please continue your current dosage and monitor BP twice daily.',
  'Let’s switch to video so I can review this with you.',
  'Please share your latest vitals card and any recent lab reports.',
  'Thank you for sharing—stay hydrated and rest. Contact Emergency SOS if symptoms worsen.',
];

export function formatDurationSeconds(seconds = 0) {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatMessageTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function formatDateDivider(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay = (a, b) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  if (sameDay(d, now)) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, yesterday)) return 'Yesterday';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function groupMessagesWithDates(messages = []) {
  const items = [];
  let lastDateKey = '';
  let prevMsg = null;

  for (const msg of messages) {
    const d = msg?.createdAt ? new Date(msg.createdAt) : new Date();
    const dateKey = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    if (dateKey !== lastDateKey) {
      lastDateKey = dateKey;
      prevMsg = null;
      items.push({ kind: 'date', id: `date_${dateKey}`, label: formatDateDivider(msg.createdAt) });
    }
    const prevTime = prevMsg?.createdAt ? new Date(prevMsg.createdAt).getTime() : 0;
    const currTime = msg?.createdAt ? new Date(msg.createdAt).getTime() : 0;
    const groupedWithPrev =
      Boolean(prevMsg) &&
      prevMsg.senderRole === msg.senderRole &&
      msg.senderRole !== 'system' &&
      currTime - prevTime < 120000;

    items.push({ kind: 'message', id: msg.id || msg.clientTempId, message: msg, groupedWithPrev });
    prevMsg = msg;
  }
  return items;
}

export function reconcileMessageList(current = [], incoming) {
  if (!incoming) return current;
  const idxById = incoming.id ? current.findIndex((m) => m.id === incoming.id) : -1;
  if (idxById >= 0) {
    const next = [...current];
    next[idxById] = { ...next[idxById], ...incoming, deliveryState: undefined };
    return next;
  }
  const idxByTemp = incoming.clientTempId
    ? current.findIndex((m) => m.clientTempId && m.clientTempId === incoming.clientTempId)
    : -1;
  if (idxByTemp >= 0) {
    const next = [...current];
    next[idxByTemp] = { ...next[idxByTemp], ...incoming, deliveryState: undefined };
    return next;
  }
  return [...current, incoming];
}

export function buildVitalsCardPayload(vitalsSnapshot) {
  const latest = vitalsSnapshot?.latestByMetric || {};
  const entries = [];
  if (latest.BP) {
    entries.push({
      metric: 'Blood Pressure',
      value: `${formatVitalValue(latest.BP)} mmHg`,
      statusLevel: latest.BP.statusLevel,
      statusLabel: latest.BP.statusLabel,
    });
  }
  if (latest.GLUCOSE) {
    entries.push({
      metric: 'Blood Sugar',
      value: `${formatVitalValue(latest.GLUCOSE)} mg/dL`,
      statusLevel: latest.GLUCOSE.statusLevel,
      statusLabel: latest.GLUCOSE.statusLabel,
    });
  }
  if (latest.HEART_RATE) {
    entries.push({
      metric: 'Heart Rate',
      value: `${formatVitalValue(latest.HEART_RATE)} bpm`,
      statusLevel: latest.HEART_RATE.statusLevel,
      statusLabel: latest.HEART_RATE.statusLabel,
    });
  }
  if (latest.SPO2) {
    entries.push({
      metric: 'SpO2',
      value: `${formatVitalValue(latest.SPO2)}%`,
      statusLevel: latest.SPO2.statusLevel,
      statusLabel: latest.SPO2.statusLabel,
    });
  }
  return {
    title: 'Latest Vitals Snapshot',
    capturedAt: new Date().toISOString(),
    entries,
  };
}

export function buildVisitBriefCardPayload(profile, medicines = [], vitalsSnapshot = null, pregnancyProfile = null) {
  const activeMeds = (medicines || []).filter((m) => m.status === 'Active');
  const latest = vitalsSnapshot?.latestByMetric || {};
  const showPregnancy = isFemaleGender(profile?.gender) && Boolean(pregnancyProfile?.isActive);
  return {
    title: 'Patient Visit Brief',
    patientName: profile?.fullName || 'Patient',
    bloodGroup: profile?.bloodGroup || 'N/A',
    allergies: profile?.allergies || 'None recorded',
    conditions: profile?.conditions || 'None recorded',
    activeMedicinesCount: activeMeds.length,
    medicinesPreview: activeMeds.slice(0, 4).map((m) => `${m.name} (${m.dosage})`),
    latestBp: latest.BP ? `${formatVitalValue(latest.BP)} mmHg` : null,
    latestGlucose: latest.GLUCOSE ? `${formatVitalValue(latest.GLUCOSE)} mg/dL` : null,
    pregnancyWeek: showPregnancy ? pregnancyProfile.currentWeek : null,
    trimesterLabel: showPregnancy ? pregnancyProfile.trimesterLabel : null,
    generatedAt: new Date().toISOString(),
  };
}

async function readLocalChatStore() {
  const raw = await storageService.getItem(STORAGE_KEYS.CONSULTATION_CHAT, {});
  return raw && typeof raw === 'object' ? raw : {};
}

export const telehealthChatService = {
  async getRtcConfig(appointmentId, appointment = null) {
    if (isRemoteEnabled() && getAuthToken()) {
      return apiRequest(API_ENDPOINTS.CONSULTATION_RTC_CONFIG(appointmentId));
    }
    return {
      appointmentId,
      sessionId: `vsess_local_${appointmentId}`,
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
      signalingPath: null,
      roomReference: appointment?.videoRoomId || `hm_local_${appointmentId}`,
      participantRole: 'patient',
      peerName: appointment?.doctorName || 'Doctor',
      appointmentStatus: appointment?.status || 'Upcoming',
      consultationType: appointment?.consultationType || 'Video',
      turnConfigured: false,
    };
  },

  async getMessages(appointmentId, { viewerRole = 'patient', appointment = null } = {}) {
    if (isRemoteEnabled() && getAuthToken()) {
      return apiRequest(`${API_ENDPOINTS.CONSULTATION_MESSAGES(appointmentId)}?limit=100`);
    }
    const store = await readLocalChatStore();
    const list = Array.isArray(store[appointmentId]) ? store[appointmentId] : [];
    const unreadCount = list.filter(
      (m) => m.senderRole !== viewerRole && m.senderRole !== 'system' && !m.readAt
    ).length;
    return {
      appointmentId,
      participantRole: viewerRole,
      peerName: viewerRole === 'doctor' ? appointment?.patientName || 'Patient' : appointment?.doctorName || 'Doctor',
      messages: list,
      unreadCount,
      peerOnline: false,
      peerInCall: false,
    };
  },

  async sendMessage(
    appointmentId,
    {
      messageType = 'text',
      body = '',
      payload = null,
      replyToMessageId = null,
      clientTempId = null,
      sessionId = null,
      senderRole = 'patient',
      senderName = 'Patient',
    }
  ) {
    const tempId = clientTempId || createEntityId('tmp');
    if (isRemoteEnabled() && getAuthToken()) {
      const res = await apiRequest(API_ENDPOINTS.CONSULTATION_MESSAGES(appointmentId), {
        method: 'POST',
        body: JSON.stringify({
          messageType,
          body,
          payload,
          replyToMessageId,
          clientTempId: tempId,
          sessionId,
        }),
      });
      return res?.message || res;
    }

    const nowIso = new Date().toISOString();
    const msg = {
      id: createEntityId('cmsg'),
      appointmentId,
      sessionId,
      senderUserId: `local_${senderRole}`,
      senderRole,
      senderName,
      messageType,
      body: String(body || '').trim(),
      payload,
      replyToMessageId,
      clientTempId: tempId,
      deliveredAt: nowIso,
      readAt: null,
      createdAt: nowIso,
    };
    const store = await readLocalChatStore();
    const existing = Array.isArray(store[appointmentId]) ? store[appointmentId] : [];
    store[appointmentId] = [...existing, msg];
    await storageService.setItem(STORAGE_KEYS.CONSULTATION_CHAT, store);
    return msg;
  },

  async markAsRead(appointmentId, { upToMessageId = null, readerRole = 'patient' } = {}) {
    if (isRemoteEnabled() && getAuthToken()) {
      return apiRequest(API_ENDPOINTS.CONSULTATION_READ(appointmentId), {
        method: 'POST',
        body: JSON.stringify({ upToMessageId }),
      });
    }
    const store = await readLocalChatStore();
    const list = Array.isArray(store[appointmentId]) ? store[appointmentId] : [];
    const nowIso = new Date().toISOString();
    const ids = [];
    const updated = list.map((m) => {
      if (m.senderRole !== readerRole && m.senderRole !== 'system' && !m.readAt) {
        ids.push(m.id);
        return { ...m, deliveredAt: m.deliveredAt || nowIso, readAt: nowIso };
      }
      return m;
    });
    if (ids.length > 0) {
      store[appointmentId] = updated;
      await storageService.setItem(STORAGE_KEYS.CONSULTATION_CHAT, store);
    }
    return { updatedCount: ids.length, readAt: nowIso, messageIds: ids };
  },

  async getUnreadSummary({ viewerRole = 'patient' } = {}) {
    if (isRemoteEnabled() && getAuthToken()) {
      return apiRequest(API_ENDPOINTS.CONSULTATION_UNREAD_SUMMARY);
    }
    const store = await readLocalChatStore();
    const byAppointment = {};
    let totalUnread = 0;
    Object.entries(store).forEach(([apptId, list]) => {
      if (!Array.isArray(list)) return;
      const count = list.filter(
        (m) => m.senderRole !== viewerRole && m.senderRole !== 'system' && !m.readAt
      ).length;
      if (count > 0) {
        byAppointment[apptId] = count;
        totalUnread += count;
      }
    });
    return { totalUnread, byAppointment };
  },

  async recordCallEvent(
    appointmentId,
    { eventType, durationSeconds = null, metadata = null, sessionId = null, senderRole = 'patient' }
  ) {
    if (isRemoteEnabled() && getAuthToken()) {
      return apiRequest(API_ENDPOINTS.CONSULTATION_CALL_EVENTS(appointmentId), {
        method: 'POST',
        body: JSON.stringify({
          eventType,
          durationSeconds,
          metadata,
          sessionId,
          appendSystemMessage: true,
        }),
      });
    }
    if (eventType === 'connected' || eventType === 'ended') {
      const text =
        eventType === 'connected'
          ? 'Video consultation connected'
          : durationSeconds
            ? `Video consultation ended • ${formatDurationSeconds(durationSeconds)}`
            : 'Video consultation ended';
      const sysMsg = await this.sendMessage(appointmentId, {
        messageType: 'call_event',
        body: text,
        payload: { eventType, durationSeconds },
        senderRole: 'system',
        senderName: 'MediConnect Telehealth',
        sessionId,
      });
      return { event: { eventType, durationSeconds }, systemMessage: sysMsg };
    }
    return { event: { eventType, durationSeconds, actorRole: senderRole }, systemMessage: null };
  },
};
