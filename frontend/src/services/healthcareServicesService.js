import { API_ENDPOINTS, apiRequest, isRemoteEnabled } from './apiClient';
import { createEntityId, STORAGE_KEYS, storageService } from './storageService';
import { calculateDistanceKm } from './doctorService';
import { notificationService } from './notificationService';

export const SERVICE_CATEGORIES = [
  'IV Therapy',
  'Ambulance Services',
  'Blood Availability',
  'Home Caretaker',
  'Home Nursing',
  'Physiotherapy',
  'Laboratory & Diagnostics',
  'Pharmacy & Medicine Delivery',
  'Doctor Consultations & Home Visits',
  'Elderly Patient Care',
  'Medical Equipment Rental',
  'Mental Health',
  'Dental Care',
  'Eye Care',
];

export const healthcareServicesService = {
  async listServices({ category = 'All', query = '', userCoordinates = null } = {}) {
    if (isRemoteEnabled()) {
      const params = new URLSearchParams();
      if (category && category !== 'All') params.set('category', category);
      if (query) params.set('q', query);
      if (userCoordinates) {
        params.set('lat', String(userCoordinates.latitude));
        params.set('lng', String(userCoordinates.longitude));
      }
      const res = await apiRequest(`${API_ENDPOINTS.SERVICES}?${params.toString()}`);
      return res?.services || [];
    }

    const [services, providers] = await Promise.all([
      storageService.getItem(STORAGE_KEYS.HEALTHCARE_SERVICES, []),
      storageService.getItem(STORAGE_KEYS.SERVICE_PROVIDERS, []),
    ]);
    const provMap = new Map((providers || []).map((p) => [p.id, p]));
    const catLow = String(category || '').trim().toLowerCase();
    const qLow = String(query || '').trim().toLowerCase();

    const list = (services || [])
      .filter((s) => s.available !== false)
      .map((s) => {
        const prov = provMap.get(s.providerId) || null;
        const distKm =
          prov && userCoordinates
            ? calculateDistanceKm(userCoordinates, prov.coordinates)
            : null;
        return {
          ...s,
          provider: prov ? { ...prov, distanceKm: distKm } : null,
        };
      })
      .filter((s) => {
        if (catLow && catLow !== 'all' && !s.category.toLowerCase().includes(catLow)) {
          return false;
        }
        if (qLow) {
          const hay = `${s.name} ${s.category} ${s.description} ${s.provider?.displayName || ''} ${s.provider?.organizationName || ''}`.toLowerCase();
          if (!hay.includes(qLow)) return false;
        }
        return true;
      });

    if (userCoordinates) {
      list.sort(
        (a, b) => (a.provider?.distanceKm ?? 9999) - (b.provider?.distanceKm ?? 9999)
      );
    }
    return list;
  },

  async listBookings() {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.SERVICE_BOOKINGS);
      return res?.bookings || [];
    }
    const list = await storageService.getItem(STORAGE_KEYS.SERVICE_BOOKINGS, []);
    return Array.isArray(list) ? list : [];
  },

  async bookService(input) {
    if (!input.serviceId) throw new Error('Service selection is required.');
    if (!input.scheduledDate || !input.scheduledTime) {
      throw new Error('Date and time are required.');
    }

    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.SERVICE_BOOKINGS, {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return res?.booking;
    }

    const services = await storageService.getItem(STORAGE_KEYS.HEALTHCARE_SERVICES, []);
    const providers = await storageService.getItem(STORAGE_KEYS.SERVICE_PROVIDERS, []);
    const srv = services.find((s) => s.id === input.serviceId);
    if (!srv) throw new Error('Selected service was not found.');

    if (srv.requiresPrescription && !String(input.prescriptionReference || '').trim()) {
      throw new Error('A prescription reference or document note is required for this clinical service.');
    }

    const prov = providers.find((p) => p.id === srv.providerId);
    const id = createEntityId('sbk');
    const code = `SVC-${new Date().getFullYear().toString().slice(-2)}-${Math.floor(1000 + Math.random() * 9000)}`;
    const nowIso = new Date().toISOString();

    const booking = {
      id,
      bookingCode: code,
      serviceId: srv.id,
      serviceName: srv.name,
      providerId: srv.providerId,
      providerName: prov?.displayName || 'Healthcare Provider',
      patientId: input.patientId || 'patient_primary',
      patientName: input.patientName || 'Patient',
      familyMemberId: input.familyMemberId || null,
      category: srv.category,
      scheduledDate: input.scheduledDate,
      scheduledTime: input.scheduledTime,
      durationLabel: input.durationLabel || '1 session',
      serviceAddress: input.serviceAddress || '',
      prescriptionReference: input.prescriptionReference || null,
      clinicalNotes: input.clinicalNotes || null,
      amount: srv.price,
      paymentStatus: input.paymentMethod === 'Pay Online (Demo)' ? 'Paid' : 'Pending',
      status: 'Requested',
      createdAt: nowIso,
    };

    const existing = await this.listBookings();
    await storageService.setItem(STORAGE_KEYS.SERVICE_BOOKINGS, [booking, ...existing]);

    await notificationService.addNotification({
      type: 'SERVICE_BOOKING',
      title: `Service Requested: ${srv.name}`,
      body: `${srv.category} on ${booking.scheduledDate} at ${booking.scheduledTime} (${code}).`,
      relatedId: id,
    });

    return booking;
  },

  async cancelBooking(bookingId) {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.SERVICE_BOOKING_CANCEL(bookingId), {
        method: 'POST',
      });
      return res?.booking;
    }
    const existing = await this.listBookings();
    const updated = existing.map((b) =>
      b.id === bookingId ? { ...b, status: 'Cancelled' } : b
    );
    await storageService.setItem(STORAGE_KEYS.SERVICE_BOOKINGS, updated);
    return updated.find((b) => b.id === bookingId);
  },

  async addReview(serviceId, { rating, comment }) {
    if (isRemoteEnabled()) {
      return apiRequest(API_ENDPOINTS.SERVICE_REVIEWS(serviceId), {
        method: 'POST',
        body: JSON.stringify({ rating, comment }),
      });
    }
    const services = await storageService.getItem(STORAGE_KEYS.HEALTHCARE_SERVICES, []);
    const next = services.map((s) => {
      if (s.id !== serviceId) return s;
      const total = (s.reviewCount || 0) + 1;
      const avg = Math.round((((s.rating || 4.8) * (s.reviewCount || 0) + rating) / total) * 100) / 100;
      return { ...s, rating: avg, reviewCount: total };
    });
    await storageService.setItem(STORAGE_KEYS.HEALTHCARE_SERVICES, next);
    return next.find((s) => s.id === serviceId);
  },
};
