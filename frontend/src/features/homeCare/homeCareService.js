import { API_ENDPOINTS, apiRequest, getAuthToken, isRemoteEnabled } from '../../services/apiClient.js';
import { createEntityId, STORAGE_KEYS, storageService } from '../../services/storageService.js';
import {
  CARE_PROVIDERS_CATALOG,
  computeHomeCareEstimate,
  getNextCareSimulationStep,
} from './careProvidersCatalog.js';

function canUseRemote() {
  return isRemoteEnabled() && Boolean(getAuthToken());
}

export function isActiveCareBooking(booking) {
  return Boolean(
    booking && booking.status !== 'completed' && booking.status !== 'cancelled'
  );
}

export function isLiveBannerBooking(booking) {
  return Boolean(
    booking && (booking.status === 'en_route' || booking.status === 'in_progress')
  );
}

export const homeCareService = {
  async getProviders({ category = 'all', language = 'Any', gender = 'any', area = '', query = '' } = {}) {
    if (canUseRemote()) {
      try {
        const qs = new URLSearchParams();
        if (category && category !== 'all') qs.set('category', category);
        if (language && language !== 'Any') qs.set('language', language);
        if (gender && gender !== 'any') qs.set('gender', gender);
        if (area) qs.set('area', area);
        if (query) qs.set('query', query);
        const suffix = qs.toString() ? `?${qs.toString()}` : '';
        const res = await apiRequest(`${API_ENDPOINTS.HOME_CARE_PROVIDERS}${suffix}`);
        if (Array.isArray(res?.providers)) {
          return res.providers;
        }
      } catch {
        // Fallback gracefully to verified catalog snapshot
      }
    }

    const q = String(query || '').trim().toLowerCase();
    const areaQ = String(area || '').trim().toLowerCase();
    return CARE_PROVIDERS_CATALOG.filter((p) => {
      if (category && category !== 'all' && p.category !== category) return false;
      if (gender && gender !== 'any' && p.gender !== gender) return false;
      if (
        language &&
        language !== 'Any' &&
        !p.languages.some((l) => l.toLowerCase() === language.toLowerCase())
      ) {
        return false;
      }
      if (areaQ && !p.serviceAreas.some((a) => a.toLowerCase().includes(areaQ))) {
        return false;
      }
      if (q) {
        const hay = [
          p.fullName,
          p.qualification,
          p.agencyName,
          p.category,
          ...(p.specializations || []),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => b.rating - a.rating || a.shiftRateInr - b.shiftRateInr);
  },

  async getBookings(statusFilter = 'all') {
    if (canUseRemote()) {
      const qs = statusFilter && statusFilter !== 'all' ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const res = await apiRequest(`${API_ENDPOINTS.HOME_CARE_BOOKINGS}${qs}`);
      return Array.isArray(res?.bookings) ? res.bookings : [];
    }
    const stored = await storageService.getItem(STORAGE_KEYS.HOME_CARE_BOOKINGS, []);
    const list = Array.isArray(stored) ? stored : [];
    const filtered = statusFilter === 'active' ? list.filter(isActiveCareBooking) : list;
    return filtered.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  },

  async createBooking(payload) {
    if (!payload?.providerId) throw new Error('Select a verified professional first.');
    if (!payload?.serviceAddress || String(payload.serviceAddress).trim().length < 5) {
      throw new Error('Enter a valid home or pickup address.');
    }

    if (canUseRemote()) {
      return apiRequest(API_ENDPOINTS.HOME_CARE_BOOKINGS, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    const provider =
      CARE_PROVIDERS_CATALOG.find((p) => p.id === payload.providerId) ||
      CARE_PROVIDERS_CATALOG[0];
    const { totalInr, durationLabel } = computeHomeCareEstimate(
      provider,
      payload.bookingMode || 'shift_12h',
      payload.hoursCount || 2
    );
    const nowIso = new Date().toISOString();
    const bookingCode = `HM-HC-${Math.floor(1000 + Math.random() * 9000)}`;
    const arrivalOtp = String(Math.floor(1000 + Math.random() * 9000));

    const firstLog = {
      id: createEntityId('hclog'),
      eventType: 'note',
      title: 'Booking confirmed — Verified professional assigned',
      detail: `${provider.fullName} (${provider.agencyName}). Share Arrival Safety OTP ${arrivalOtp} on arrival.`,
      statusBadge: 'info',
      loggedBy: 'HealthMate Dispatch',
      loggedAt: nowIso,
    };

    const booking = {
      id: createEntityId('hc'),
      bookingCode,
      familyMemberId: payload.familyMemberId || null,
      patientName: String(payload.patientName || 'Patient').trim(),
      linkedAppointmentId: payload.linkedAppointmentId || null,
      providerId: provider.id,
      providerName: provider.fullName,
      category: provider.category,
      clinicalTier: provider.clinicalTier,
      scopeNotice: provider.scopeNotice,
      providerMeta: {
        agencyName: provider.agencyName,
        qualification: provider.qualification,
        govIdVerified: provider.govIdVerified,
        backgroundCheckStatus: provider.backgroundCheckStatus,
        replacementPolicy: provider.replacementPolicy,
        languages: provider.languages,
      },
      bookingMode: payload.bookingMode || 'shift_12h',
      scheduledDate: payload.scheduledDate,
      startTime: payload.startTime || '08:00',
      durationLabel,
      serviceAddress: String(payload.serviceAddress).trim(),
      hospitalName: payload.hospitalName || null,
      careInstructions: payload.careInstructions || '',
      consentFamilyUpdates: payload.consentFamilyUpdates !== false,
      arrivalOtp,
      status: 'confirmed',
      totalInr,
      createdAt: nowIso,
      updatedAt: nowIso,
      checkedInAt: null,
      checkedOutAt: null,
      latestLog: firstLog,
      careLogs: [firstLog],
    };

    const stored = await storageService.getItem(STORAGE_KEYS.HOME_CARE_BOOKINGS, []);
    await storageService.setItem(STORAGE_KEYS.HOME_CARE_BOOKINGS, [
      booking,
      ...(Array.isArray(stored) ? stored : []),
    ]);
    return booking;
  },

  async appendLog(bookingId, logPayload) {
    if (canUseRemote()) {
      return apiRequest(API_ENDPOINTS.HOME_CARE_BOOKING_LOGS(bookingId), {
        method: 'POST',
        body: JSON.stringify(logPayload),
      });
    }

    const stored = await storageService.getItem(STORAGE_KEYS.HOME_CARE_BOOKINGS, []);
    const list = Array.isArray(stored) ? stored : [];
    const idx = list.findIndex((b) => b.id === bookingId);
    if (idx === -1) throw new Error('Home care booking not found.');

    const current = list[idx];
    const nowIso = new Date().toISOString();
    let nextStatus = current.status;
    let checkedInAt = current.checkedInAt;
    let checkedOutAt = current.checkedOutAt;

    if (logPayload.transitionStatus) {
      if (logPayload.transitionStatus === 'in_progress') {
        if (
          logPayload.arrivalOtp !== undefined &&
          String(logPayload.arrivalOtp).trim() !== String(current.arrivalOtp)
        ) {
          throw new Error('Invalid 4-digit Arrival Safety OTP.');
        }
        checkedInAt = checkedInAt || nowIso;
      } else if (logPayload.transitionStatus === 'completed') {
        checkedOutAt = nowIso;
      }
      nextStatus = logPayload.transitionStatus;
    }

    const newLog = {
      id: createEntityId('hclog'),
      bookingId: current.id,
      eventType: logPayload.eventType || 'note',
      title: String(logPayload.title || '').trim(),
      detail: logPayload.detail || '',
      statusBadge: logPayload.statusBadge || 'completed',
      loggedBy: logPayload.eventType === 'note' ? 'Family' : current.providerName,
      loggedAt: nowIso,
    };
    const careLogs = [...(current.careLogs || []), newLog];
    const updated = {
      ...current,
      status: nextStatus,
      checkedInAt,
      checkedOutAt,
      updatedAt: nowIso,
      latestLog: newLog,
      careLogs,
    };
    list[idx] = updated;
    await storageService.setItem(STORAGE_KEYS.HOME_CARE_BOOKINGS, list);
    return updated;
  },

  async simulateNextCareMilestone(booking) {
    const step = getNextCareSimulationStep(booking);
    return this.appendLog(booking.id, step);
  },

  async requestReplacement(bookingId, { reason, urgency = 'standard' }) {
    if (canUseRemote()) {
      return apiRequest(API_ENDPOINTS.HOME_CARE_REQUEST_REPLACEMENT(bookingId), {
        method: 'POST',
        body: JSON.stringify({ reason, urgency }),
      });
    }
    const stored = await storageService.getItem(STORAGE_KEYS.HOME_CARE_BOOKINGS, []);
    const list = Array.isArray(stored) ? stored : [];
    const idx = list.findIndex((b) => b.id === bookingId);
    if (idx === -1) throw new Error('Home care booking not found.');

    const current = list[idx];
    const nowIso = new Date().toISOString();
    const escLog = {
      id: createEntityId('hclog'),
      bookingId: current.id,
      eventType: 'escalation',
      title: `Safeguarding / Replacement Requested (${urgency})`,
      detail: String(reason || '').trim(),
      statusBadge: 'attention',
      loggedBy: 'Family',
      loggedAt: nowIso,
    };
    const updated = {
      ...current,
      status: 'replacement_requested',
      updatedAt: nowIso,
      latestLog: escLog,
      careLogs: [...(current.careLogs || []), escLog],
    };
    list[idx] = updated;
    await storageService.setItem(STORAGE_KEYS.HOME_CARE_BOOKINGS, list);
    return updated;
  },

  async cancelBooking(bookingId) {
    if (canUseRemote()) {
      return apiRequest(API_ENDPOINTS.HOME_CARE_CANCEL(bookingId), {
        method: 'POST',
      });
    }
    const stored = await storageService.getItem(STORAGE_KEYS.HOME_CARE_BOOKINGS, []);
    const list = Array.isArray(stored) ? stored : [];
    const idx = list.findIndex((b) => b.id === bookingId);
    if (idx === -1) throw new Error('Home care booking not found.');
    const nowIso = new Date().toISOString();
    const updated = { ...list[idx], status: 'cancelled', updatedAt: nowIso };
    list[idx] = updated;
    await storageService.setItem(STORAGE_KEYS.HOME_CARE_BOOKINGS, list);
    return updated;
  },
};
