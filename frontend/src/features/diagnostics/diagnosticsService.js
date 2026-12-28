import { API_ENDPOINTS, apiRequest, getAuthToken, isRemoteEnabled } from '../../services/apiClient.js';
import { createEntityId, STORAGE_KEYS, storageService } from '../../services/storageService.js';
import {
  buildBiomarkersForTests,
  DIAGNOSTIC_LABS,
  DIAGNOSTIC_STATUS_SEQUENCE,
} from './diagnosticsCatalog.js';

function canUseRemote() {
  return isRemoteEnabled() && Boolean(getAuthToken());
}

export function isActiveLabBooking(booking) {
  return Boolean(booking && booking.status !== 'report_ready' && booking.status !== 'cancelled');
}

export const diagnosticsService = {
  async getLabs({ bookingType = '', query = '' } = {}) {
    if (canUseRemote()) {
      try {
        const qs = new URLSearchParams();
        if (bookingType) qs.set('booking_type', bookingType);
        if (query) qs.set('query', query);
        const suffix = qs.toString() ? `?${qs.toString()}` : '';
        const res = await apiRequest(`${API_ENDPOINTS.DIAGNOSTICS_LABS}${suffix}`);
        if (Array.isArray(res?.labs) && res.labs.length > 0) return res.labs;
      } catch {
        // Fallback to local NABL labs catalog
      }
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
    if (canUseRemote()) {
      const qs = statusFilter !== 'all' ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const res = await apiRequest(`${API_ENDPOINTS.DIAGNOSTICS_BOOKINGS}${qs}`);
      return Array.isArray(res?.bookings) ? res.bookings : [];
    }
    const stored = await storageService.getItem(STORAGE_KEYS.DIAGNOSTICS_BOOKINGS, []);
    const list = Array.isArray(stored) ? stored : [];
    const filtered = statusFilter === 'active' ? list.filter(isActiveLabBooking) : list;
    return filtered.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
  },

  async createBooking(payload) {
    const tests = Array.isArray(payload?.tests) ? payload.tests : [];
    if (tests.length === 0) throw new Error('Select at least one test or scan.');
    if (canUseRemote()) {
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
      technicianName:
        payload.bookingType === 'home_collection' ? 'Mahesh Varma (Phlebotomist)' : null,
      technicianPhone: payload.bookingType === 'home_collection' ? '+91 98480 61124' : null,
      verificationOtp: String(Math.floor(1000 + Math.random() * 9000)),
      status: 'booked',
      totalInr,
      reportRecordId: null,
      reportSummary: [],
      reportSynced: false,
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
    if (canUseRemote()) {
      return apiRequest(API_ENDPOINTS.DIAGNOSTICS_ADVANCE(bookingId), {
        method: 'POST',
      });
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
    if (canUseRemote()) {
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
};
