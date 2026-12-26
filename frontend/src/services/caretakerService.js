import { API_ENDPOINTS, apiRequest, isRemoteEnabled } from './apiClient';
import { createEntityId, STORAGE_KEYS, storageService } from './storageService';
import { calculateDistanceKm } from './doctorService';
import { notificationService } from './notificationService';

export const CARETAKER_CATEGORIES = [
  'All',
  'Elderly Caretakers',
  'General Patient Caretakers',
  'Bedridden Patient Care',
  'Post-Surgery Assistance',
  'Personal Care Attendants',
  'Disability Assistance',
  'Night-Shift Caretakers',
  'Full-Time Caretakers',
  'Part-Time Caretakers',
  'Long-Term Patient Care',
];

export const CARETAKER_ARRANGEMENTS = ['Hourly', 'Daily', 'Night-Shift', 'Monthly'];

export const caretakerService = {
  async searchCaretakers({ category = 'All', query = '', userCoordinates = null } = {}) {
    if (isRemoteEnabled()) {
      const params = new URLSearchParams();
      if (category && category !== 'All') params.set('category', category);
      if (query) params.set('q', query);
      if (userCoordinates) {
        params.set('lat', String(userCoordinates.latitude));
        params.set('lng', String(userCoordinates.longitude));
      }
      const res = await apiRequest(`${API_ENDPOINTS.CARETAKERS}?${params.toString()}`);
      return res?.caretakers || [];
    }

    const list = await storageService.getItem(STORAGE_KEYS.CARETAKERS, []);
    const catLow = String(category || '').trim().toLowerCase();
    const qLow = String(query || '').trim().toLowerCase();

    const filtered = (Array.isArray(list) ? list : [])
      .map((c) => ({
        ...c,
        distanceKm: userCoordinates
          ? calculateDistanceKm(userCoordinates, c.coordinates)
          : null,
      }))
      .filter((c) => {
        if (catLow && catLow !== 'all') {
          if (!(c.categories || []).some((item) => item.toLowerCase().includes(catLow))) {
            return false;
          }
        }
        if (qLow) {
          const hay = `${c.fullName} ${c.qualifications} ${c.serviceArea} ${(c.categories || []).join(' ')}`.toLowerCase();
          if (!hay.includes(qLow)) return false;
        }
        return true;
      });

    if (userCoordinates) {
      filtered.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
    }
    return filtered;
  },

  async listBookings() {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.CARETAKER_BOOKINGS);
      return res?.bookings || [];
    }
    const list = await storageService.getItem(STORAGE_KEYS.CARETAKER_BOOKINGS, []);
    return Array.isArray(list) ? list : [];
  },

  async bookCaretaker(input) {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.CARETAKER_BOOKINGS, {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return res?.booking;
    }

    const caretakers = await storageService.getItem(STORAGE_KEYS.CARETAKERS, []);
    const c = caretakers.find((item) => item.id === input.caretakerId);
    if (!c) throw new Error('Caretaker not found.');

    const rateMap = {
      Hourly: c.pricing?.hourly || 350,
      Daily: c.pricing?.daily || 1700,
      'Night-Shift': c.pricing?.nightShift || 1500,
      Monthly: c.pricing?.monthly || 32000,
    };
    const price = Number(rateMap[input.arrangement] ?? c.pricing?.daily ?? 1700);
    const id = createEntityId('cbk');
    const code = `CTK-${new Date().getFullYear().toString().slice(-2)}-${Math.floor(1000 + Math.random() * 9000)}`;
    const nowIso = new Date().toISOString();

    const booking = {
      id,
      bookingCode: code,
      caretakerId: c.id,
      caretakerName: c.fullName,
      patientId: input.patientId || 'patient_primary',
      patientName: input.patientName || 'Patient',
      category: input.category,
      arrangement: input.arrangement || 'Daily',
      bookingDate: input.bookingDate,
      startTime: input.startTime,
      durationLabel: input.durationLabel || '8 hours',
      serviceAddress: input.serviceAddress,
      careInstructions: input.careInstructions || '',
      price,
      status: 'Requested',
      checkedInAt: null,
      checkedOutAt: null,
      feedbackRating: null,
      feedbackComment: '',
      createdAt: nowIso,
    };

    const existing = await this.listBookings();
    await storageService.setItem(STORAGE_KEYS.CARETAKER_BOOKINGS, [booking, ...existing]);

    await notificationService.addNotification({
      type: 'CARETAKER_BOOKING',
      title: `Caretaker Request Sent: ${c.fullName}`,
      body: `${booking.category} (${booking.arrangement}) on ${booking.bookingDate} (${code}).`,
      relatedId: id,
    });
    return booking;
  },

  async performBookingAction(bookingId, action) {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.CARETAKER_BOOKING_ACTION(bookingId, action), {
        method: 'POST',
      });
      return res?.booking;
    }

    const statusMap = {
      accept: 'Accepted',
      decline: 'Declined',
      'check-in': 'CheckedIn',
      'check-out': 'Completed',
      cancel: 'Cancelled',
    };
    const nextStatus = statusMap[action];
    if (!nextStatus) throw new Error('Invalid caretaker action.');

    const nowIso = new Date().toISOString();
    const existing = await this.listBookings();
    const updated = existing.map((b) => {
      if (b.id !== bookingId) return b;
      return {
        ...b,
        status: nextStatus,
        ...(action === 'check-in' ? { checkedInAt: nowIso } : {}),
        ...(action === 'check-out' ? { checkedOutAt: nowIso } : {}),
      };
    });
    await storageService.setItem(STORAGE_KEYS.CARETAKER_BOOKINGS, updated);
    const target = updated.find((b) => b.id === bookingId);
    if (target) {
      await notificationService.addNotification({
        type: 'CARETAKER_BOOKING',
        title: `Caretaker Booking ${nextStatus}`,
        body: `${target.caretakerName || 'Caretaker'} booking ${target.bookingCode} is now ${nextStatus}.`,
        relatedId: bookingId,
      });
    }
    return target;
  },

  async submitFeedback(bookingId, { rating, comment }) {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.CARETAKER_BOOKING_FEEDBACK(bookingId), {
        method: 'POST',
        body: JSON.stringify({ rating, comment }),
      });
      return res?.booking;
    }
    const existing = await this.listBookings();
    const updated = existing.map((b) =>
      b.id === bookingId ? { ...b, feedbackRating: rating, feedbackComment: comment } : b
    );
    await storageService.setItem(STORAGE_KEYS.CARETAKER_BOOKINGS, updated);
    return updated.find((b) => b.id === bookingId);
  },

  async toggleCaretakerAvailability(caretakerId, available) {
    const list = await storageService.getItem(STORAGE_KEYS.CARETAKERS, []);
    const updated = list.map((c) => (c.id === caretakerId ? { ...c, available } : c));
    await storageService.setItem(STORAGE_KEYS.CARETAKERS, updated);
    return updated.find((c) => c.id === caretakerId);
  },
};
