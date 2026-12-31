import {
  API_ENDPOINTS,
  apiDownloadAuthorized,
  apiRequest,
  buildMutationHeaders,
  isRemoteEnabled,
} from '../../services/apiClient.js';
import { createEntityId, STORAGE_KEYS, storageService } from '../../services/storageService.js';
import {
  buildBiomarkersForTests,
  DIAGNOSTIC_LABS,
  DIAGNOSTIC_STATUS_SEQUENCE,
} from './diagnosticsCatalog.js';

export function isLocalDiagnosticsSimulationAllowed() {
  return !isRemoteEnabled();
}

export function isActiveLabBooking(booking) {
  return Boolean(
    booking &&
      booking.status !== 'report_ready' &&
      booking.status !== 'cancelled' &&
      booking.status !== 'rejected'
  );
}

function normalizeDownloadEndpoint(downloadPath) {
  if (!downloadPath) return '';
  return String(downloadPath).replace(/^\/api\/v1/, '');
}

export const diagnosticsService = {
  async getLabs({ bookingType = '', query = '' } = {}) {
    if (isRemoteEnabled()) {
      const qs = new URLSearchParams();
      if (bookingType) qs.set('booking_type', bookingType);
      if (query) qs.set('query', query);
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      // Never silently fall back to local catalogs when REMOTE mode is active.
      const res = await apiRequest(`${API_ENDPOINTS.DIAGNOSTICS_LABS}${suffix}`);
      return Array.isArray(res?.labs) ? res.labs : [];
    }
    const q = String(query || '').trim().toLowerCase();
    return DIAGNOSTIC_LABS.filter((lab) => {
      if (bookingType === 'home_collection' && !lab.supportsHomeCollection) return false;
      if (bookingType === 'centre_scan' && !lab.supportsImagingScans) return false;
      if (q && !lab.name.toLowerCase().includes(q) && !lab.area.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    }).sort((a, b) => a.distanceKm - b.distanceKm);
  },

  async getBookings(statusFilter = 'all') {
    if (isRemoteEnabled()) {
      const qs = statusFilter !== 'all' ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const res = await apiRequest(`${API_ENDPOINTS.DIAGNOSTICS_BOOKINGS}${qs}`);
      return Array.isArray(res?.bookings) ? res.bookings : [];
    }
    const stored = await storageService.getItem(STORAGE_KEYS.DIAGNOSTICS_BOOKINGS, []);
    const list = Array.isArray(stored) ? stored : [];
    const filtered = statusFilter === 'active' ? list.filter(isActiveLabBooking) : list;
    return filtered.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  },

  async getBookingDetail(bookingId) {
    if (isRemoteEnabled()) {
      return apiRequest(API_ENDPOINTS.DIAGNOSTICS_DETAIL(bookingId));
    }
    const stored = await storageService.getItem(STORAGE_KEYS.DIAGNOSTICS_BOOKINGS, []);
    const found = (Array.isArray(stored) ? stored : []).find((b) => b.id === bookingId);
    if (!found) throw new Error('Diagnostic booking not found.');
    return found;
  },

  async downloadReport(downloadPath) {
    if (!isRemoteEnabled()) {
      throw new Error('Verified file download is only available when connected to the HealthMate server.');
    }
    return apiDownloadAuthorized(normalizeDownloadEndpoint(downloadPath));
  },

  async createBooking(payload) {
    const tests = Array.isArray(payload?.tests) ? payload.tests : [];
    if (tests.length === 0) throw new Error('Select at least one test or scan.');
    if (isRemoteEnabled()) {
      return apiRequest(API_ENDPOINTS.DIAGNOSTICS_BOOKINGS, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    const lab = DIAGNOSTIC_LABS.find((l) => l.id === payload.labId) || DIAGNOSTIC_LABS[0];
    const subtotal = tests.reduce((s, t) => s + Number(t.priceInr || 0), 0);
    const fee = payload.bookingType === 'home_collection' ? lab.homeCollectionFeeInr : 0;
    const totalInr = Math.round(subtotal + fee);
    const nowIso = new Date().toISOString();
    const booking = {
      id: createEntityId('diag'),
      bookingCode: `HM-LAB-${Math.floor(1000 + Math.random() * 9000)}`,
      familyMemberId: payload.familyMemberId || null,
      patientName: String(payload.patientName || 'Patient').trim(),
      labId: lab.id,
      labName: lab.name,
      labNabl: lab.nablCertNumber,
      bookingType: payload.bookingType || 'home_collection',
      tests,
      orderedByDoctor: payload.orderedByDoctor || '',
      linkedAppointmentId: payload.linkedAppointmentId || null,
      scheduledDate: payload.scheduledDate,
      slotTime: payload.slotTime || '07:30 AM',
      collectionAddress: payload.collectionAddress || '',
      technicianName: null,
      technicianPhone: null,
      verificationOtp: String(Math.floor(1000 + Math.random() * 9000)),
      status: 'booked',
      version: 1,
      nextOwner: `${lab.name} (LOCAL simulation)`,
      totalInr,
      sourceVerified: false,
      legacyUnverified: false,
      currentReportVersion: 0,
      reportRecordId: null,
      reportSummary: [],
      reportSynced: false,
      reportVersions: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const existing = await storageService.getItem(STORAGE_KEYS.DIAGNOSTICS_BOOKINGS, []);
    await storageService.setItem(STORAGE_KEYS.DIAGNOSTICS_BOOKINGS, [
      booking,
      ...(Array.isArray(existing) ? existing : []),
    ]);
    return booking;
  },

  async advanceStatus(bookingId) {
    if (isRemoteEnabled()) {
      throw new Error(
        'Patients cannot advance lab booking status. Authorized lab staff must record progress.'
      );
    }
    const stored = await storageService.getItem(STORAGE_KEYS.DIAGNOSTICS_BOOKINGS, []);
    const list = Array.isArray(stored) ? stored : [];
    const idx = list.findIndex((b) => b.id === bookingId);
    if (idx === -1) throw new Error('Diagnostic booking not found.');
    const current = list[idx];
    if (current.status === 'report_ready' || current.status === 'cancelled') {
      return current;
    }
    const stepIdx = Math.max(0, DIAGNOSTIC_STATUS_SEQUENCE.indexOf(current.status));
    const nextStatus =
      DIAGNOSTIC_STATUS_SEQUENCE[Math.min(stepIdx + 1, DIAGNOSTIC_STATUS_SEQUENCE.length - 1)];
    const nowIso = new Date().toISOString();
    const updated = { ...current, status: nextStatus, updatedAt: nowIso };

    if (nextStatus === 'report_ready' && !updated.reportSynced) {
      const markers = buildBiomarkersForTests(updated.tests || []);
      const docId = createEntityId('doc');
      const markerText = markers.map((m) => `${m.name}: ${m.value} ${m.unit} (${m.flag})`).join('; ');
      const doc = {
        id: docId,
        title: `Lab Report · ${updated.bookingCode}`,
        category: 'Lab Report',
        notes: `Tests: ${(updated.tests || []).map((t) => t.name).join(', ')}. Results: ${markerText}. Educational summary only — please review results with your doctor.`,
        doctorName: updated.orderedByDoctor || updated.labName,
        hospitalName: `${updated.labName} (${updated.labNabl || 'NABL'})`,
        fileName: `${updated.bookingCode}_report.txt`,
        mimeType: 'text/plain',
        fileSize: markerText.length + 140,
        localUri: null,
        isSample: false,
        syncStatus: 'LOCAL_ONLY',
        uploadedAt: nowIso,
      };
      const docs = await storageService.getItem(STORAGE_KEYS.DOCUMENTS, []);
      await storageService.setItem(STORAGE_KEYS.DOCUMENTS, [doc, ...(Array.isArray(docs) ? docs : [])]);
      updated.reportSummary = markers;
      updated.reportSynced = true;
      updated.reportRecordId = docId;
    }

    list[idx] = updated;
    await storageService.setItem(STORAGE_KEYS.DIAGNOSTICS_BOOKINGS, list);
    return updated;
  },

  async cancelBooking(bookingId) {
    if (isRemoteEnabled()) {
      return apiRequest(API_ENDPOINTS.DIAGNOSTICS_CANCEL(bookingId), {
        method: 'POST',
      });
    }
    const stored = await storageService.getItem(STORAGE_KEYS.DIAGNOSTICS_BOOKINGS, []);
    const list = Array.isArray(stored) ? stored : [];
    const idx = list.findIndex((b) => b.id === bookingId);
    if (idx === -1) throw new Error('Diagnostic booking not found.');
    const current = list[idx];
    if (current.status !== 'booked' && current.status !== 'technician_assigned') {
      throw new Error(`Booking cannot be cancelled once it is ${String(current.status).replace(/_/g, ' ')}.`);
    }
    const updated = {
      ...current,
      status: 'cancelled',
      updatedAt: new Date().toISOString(),
    };
    list[idx] = updated;
    await storageService.setItem(STORAGE_KEYS.DIAGNOSTICS_BOOKINGS, list);
    return updated;
  },

  async getStaffQueue(statusFilter = 'all') {
    const qs = statusFilter && statusFilter !== 'all' ? `?status=${encodeURIComponent(statusFilter)}` : '';
    return apiRequest(`${API_ENDPOINTS.DIAGNOSTICS_STAFF_QUEUE}${qs}`);
  },

  async getStaffBookingDetail(bookingId) {
    return apiRequest(API_ENDPOINTS.DIAGNOSTICS_STAFF_DETAIL(bookingId));
  },

  async staffAcceptAssign(bookingId, payload, { tenantId, idempotencyKey } = {}) {
    return apiRequest(API_ENDPOINTS.DIAGNOSTICS_ACCEPT_ASSIGN(bookingId), {
      method: 'POST',
      headers: buildMutationHeaders({ tenantId, idempotencyKey }),
      body: JSON.stringify(payload),
    });
  },

  async staffRejectBooking(bookingId, payload, { tenantId, idempotencyKey } = {}) {
    return apiRequest(API_ENDPOINTS.DIAGNOSTICS_REJECT(bookingId), {
      method: 'POST',
      headers: buildMutationHeaders({ tenantId, idempotencyKey }),
      body: JSON.stringify(payload),
    });
  },

  async staffCollectSample(bookingId, payload, { tenantId, idempotencyKey } = {}) {
    return apiRequest(API_ENDPOINTS.DIAGNOSTICS_COLLECT(bookingId), {
      method: 'POST',
      headers: buildMutationHeaders({ tenantId, idempotencyKey }),
      body: JSON.stringify(payload),
    });
  },

  async staffRejectSample(bookingId, payload, { tenantId, idempotencyKey } = {}) {
    return apiRequest(API_ENDPOINTS.DIAGNOSTICS_REJECT_SAMPLE(bookingId), {
      method: 'POST',
      headers: buildMutationHeaders({ tenantId, idempotencyKey }),
      body: JSON.stringify(payload),
    });
  },

  async staffStartProcessing(bookingId, payload, { tenantId, idempotencyKey } = {}) {
    return apiRequest(API_ENDPOINTS.DIAGNOSTICS_PROCESS(bookingId), {
      method: 'POST',
      headers: buildMutationHeaders({ tenantId, idempotencyKey }),
      body: JSON.stringify(payload),
    });
  },

  async staffReleaseReport(bookingId, formData, { tenantId, idempotencyKey, isCorrection = false } = {}) {
    const endpoint = isCorrection
      ? API_ENDPOINTS.DIAGNOSTICS_CORRECT(bookingId)
      : API_ENDPOINTS.DIAGNOSTICS_RELEASE(bookingId);
    return apiRequest(endpoint, {
      method: 'POST',
      headers: buildMutationHeaders({ tenantId, idempotencyKey }),
      body: formData,
      timeoutMs: 30000,
    });
  },
};
