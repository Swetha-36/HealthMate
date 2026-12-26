import { API_ENDPOINTS, apiRequest, isRemoteEnabled } from './apiClient';
import { createEntityId, STORAGE_KEYS, storageService } from './storageService';
import { notificationService } from './notificationService';

export const ADMIN_ROLE_LABELS = {
  SUPER_ADMIN: 'Super Admin',
  OPERATIONS_ADMIN: 'Operations Admin',
  VERIFICATION_ADMIN: 'Verification Admin',
  FINANCE_ADMIN: 'Finance Admin',
  SUPPORT_ADMIN: 'Customer Support Admin',
};

export const ADMIN_ROLE_PERMISSIONS = {
  SUPER_ADMIN: ['overview', 'users', 'verifications', 'payments', 'complaints', 'announcements'],
  OPERATIONS_ADMIN: ['overview', 'users', 'verifications', 'complaints', 'announcements'],
  VERIFICATION_ADMIN: ['overview', 'verifications'],
  FINANCE_ADMIN: ['overview', 'payments'],
  SUPPORT_ADMIN: ['overview', 'users', 'complaints', 'announcements'],
};

export const SCHEDULED_AMBULANCE_TYPES = [
  'Basic Life Support',
  'Advanced Life Support',
  'ICU Ambulance',
  'Oxygen-Supported Ambulance',
  'Inter-Hospital Transfer',
  'Scheduled Patient Transport',
];

export const ambulanceBookingService = {
  async listBookings() {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.AMBULANCE_BOOKINGS);
      return res?.bookings || [];
    }
    const list = await storageService.getItem(STORAGE_KEYS.AMBULANCE_BOOKINGS, []);
    return Array.isArray(list) ? list : [];
  },

  async createBooking(input) {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.AMBULANCE_BOOKINGS, {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return res?.booking;
    }

    const feeMap = {
      'Basic Life Support': 1200,
      'Advanced Life Support': 2500,
      'ICU Ambulance': 4200,
      'Oxygen-Supported Ambulance': 1800,
      'Inter-Hospital Transfer': 3000,
      'Scheduled Patient Transport': 1100,
    };

    const id = createEntityId('abk');
    const code = `AMB-${new Date().getFullYear().toString().slice(-2)}-${Math.floor(1000 + Math.random() * 9000)}`;
    const booking = {
      id,
      bookingCode: code,
      ambulanceType: input.ambulanceType || 'Basic Life Support',
      pickupAddress: input.pickupAddress,
      destinationAddress: input.destinationAddress,
      scheduledAt: input.scheduledAt,
      contactPhone: input.contactPhone,
      notes: input.notes || '',
      estimatedFee: feeMap[input.ambulanceType] || 1500,
      status: 'Requested', // Never marked dispatched until provider accepts
      dispatchedConfirmed: false,
      createdAt: new Date().toISOString(),
    };

    const existing = await this.listBookings();
    await storageService.setItem(STORAGE_KEYS.AMBULANCE_BOOKINGS, [booking, ...existing]);

    await notificationService.addNotification({
      type: 'AMBULANCE_BOOKING',
      title: `Ambulance Request Sent (${code})`,
      body: 'Awaiting ambulance operator confirmation. For life-threatening emergencies, call local emergency services directly.',
      relatedId: id,
    });

    return booking;
  },

  async performAction(bookingId, action) {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.AMBULANCE_BOOKING_ACTION(bookingId, action), {
        method: 'POST',
      });
      return res?.booking;
    }

    const map = {
      accept: 'Accepted',
      reject: 'Rejected',
      'en-route': 'En Route',
      'picked-up': 'Picked Up',
      complete: 'Completed',
      cancel: 'Cancelled',
    };
    const nextStatus = map[action];
    if (!nextStatus) throw new Error('Invalid ambulance action.');

    const existing = await this.listBookings();
    const updated = existing.map((b) =>
      b.id === bookingId
        ? {
            ...b,
            status: nextStatus,
            dispatchedConfirmed: ['Accepted', 'En Route', 'Picked Up', 'Completed'].includes(nextStatus),
          }
        : b
    );
    await storageService.setItem(STORAGE_KEYS.AMBULANCE_BOOKINGS, updated);
    return updated.find((b) => b.id === bookingId);
  },
};

export const providerAdminService = {
  async getProviderDashboard(providerId = 'prv_iv_care') {
    if (isRemoteEnabled()) {
      return apiRequest(API_ENDPOINTS.PROVIDER_PORTAL_ME);
    }
    const [providers, services, bookings] = await Promise.all([
      storageService.getItem(STORAGE_KEYS.SERVICE_PROVIDERS, []),
      storageService.getItem(STORAGE_KEYS.HEALTHCARE_SERVICES, []),
      storageService.getItem(STORAGE_KEYS.SERVICE_BOOKINGS, []),
    ]);
    const prov = providers.find((p) => p.id === providerId) || providers[0] || null;
    const provServices = prov ? services.filter((s) => s.providerId === prov.id) : [];
    const provBookings = prov ? bookings.filter((b) => b.providerId === prov.id) : [];
    const totalEarnings = provBookings
      .filter((b) => b.status === 'Completed')
      .reduce((acc, b) => acc + Number(b.amount || 0), 0);

    return {
      providers,
      provider: prov,
      services: provServices,
      bookings: provBookings,
      totalEarnings,
    };
  },

  async updateProviderBookingStatus(bookingId, action) {
    if (isRemoteEnabled()) {
      return apiRequest(API_ENDPOINTS.PROVIDER_BOOKING_ACTION(bookingId, action), {
        method: 'POST',
      });
    }
    const map = { confirm: 'Confirmed', start: 'In Progress', complete: 'Completed', reject: 'Rejected' };
    const nextStatus = map[action];
    const bookings = await storageService.getItem(STORAGE_KEYS.SERVICE_BOOKINGS, []);
    const updated = bookings.map((b) =>
      b.id === bookingId ? { ...b, status: nextStatus } : b
    );
    await storageService.setItem(STORAGE_KEYS.SERVICE_BOOKINGS, updated);
    return updated.find((b) => b.id === bookingId);
  },

  async getAdminDashboard({ adminRole = 'SUPER_ADMIN' } = {}) {
    if (isRemoteEnabled()) {
      const perms = ADMIN_ROLE_PERMISSIONS[adminRole] || ['overview'];
      const overviewRes = await apiRequest(API_ENDPOINTS.ADMIN_OVERVIEW);
      const verifs = perms.includes('verifications')
        ? await apiRequest(API_ENDPOINTS.ADMIN_VERIFICATIONS).catch(() => null)
        : null;
      const payments = perms.includes('payments')
        ? await apiRequest(API_ENDPOINTS.ADMIN_PAYMENTS).catch(() => null)
        : null;
      const complaints = perms.includes('complaints')
        ? await apiRequest(API_ENDPOINTS.ADMIN_COMPLAINTS).catch(() => null)
        : null;
      return {
        adminRole,
        permissions: perms,
        overview: overviewRes?.overview || {},
        verifications: verifs,
        transactions: payments?.transactions || [],
        complaints: complaints?.complaints || [],
        announcements: [],
      };
    }

    const [
      doctors,
      hospitals,
      caretakers,
      providers,
      bloodBanks,
      donors,
      ambulances,
      appointments,
      serviceBookings,
      caretakerBookings,
      ambBookings,
      emergencies,
      bloodRequests,
      payments,
      complaints,
      announcements,
    ] = await Promise.all([
      storageService.getItem(STORAGE_KEYS.DOCTORS, []),
      storageService.getItem(STORAGE_KEYS.HOSPITALS, []),
      storageService.getItem(STORAGE_KEYS.CARETAKERS, []),
      storageService.getItem(STORAGE_KEYS.SERVICE_PROVIDERS, []),
      storageService.getItem(STORAGE_KEYS.BLOOD_BANKS, []),
      storageService.getItem(STORAGE_KEYS.BLOOD_DONORS, []),
      storageService.getItem(STORAGE_KEYS.AMBULANCES, []),
      storageService.getItem(STORAGE_KEYS.APPOINTMENTS, []),
      storageService.getItem(STORAGE_KEYS.SERVICE_BOOKINGS, []),
      storageService.getItem(STORAGE_KEYS.CARETAKER_BOOKINGS, []),
      storageService.getItem(STORAGE_KEYS.AMBULANCE_BOOKINGS, []),
      storageService.getItem(STORAGE_KEYS.EMERGENCY_REQUESTS, []),
      storageService.getItem(STORAGE_KEYS.BLOOD_REQUESTS, []),
      storageService.getItem(STORAGE_KEYS.PAYMENTS, []),
      storageService.getItem(STORAGE_KEYS.ADMIN_COMPLAINTS, []),
      storageService.getItem(STORAGE_KEYS.ADMIN_ANNOUNCEMENTS, []),
    ]);

    const perms = ADMIN_ROLE_PERMISSIONS[adminRole] || ['overview'];
    const totalRevenue = [...(payments || []), ...(serviceBookings || [])].reduce(
      (sum, item) => sum + Number(item.amount || 0),
      0
    );

    return {
      adminRole,
      permissions: perms,
      overview: {
        totalUsers: 1 + (doctors?.length || 0) + (caretakers?.length || 0) + (providers?.length || 0),
        activeUsers: 1 + (doctors?.length || 0) + (caretakers?.length || 0) + (providers?.length || 0),
        registeredDoctors: doctors?.length || 0,
        registeredHospitals: hospitals?.length || 0,
        registeredCaretakers: caretakers?.length || 0,
        registeredNurses: (providers || []).filter((p) => p.providerType === 'NURSE').length,
        registeredBloodBanks: bloodBanks?.length || 0,
        registeredDonors: donors?.length || 0,
        registeredAmbulances: ambulances?.length || 0,
        totalBookings:
          (appointments?.length || 0) +
          (serviceBookings?.length || 0) +
          (caretakerBookings?.length || 0) +
          (ambBookings?.length || 0),
        pendingBookings:
          (serviceBookings || []).filter((b) => b.status === 'Requested').length +
          (caretakerBookings || []).filter((b) => b.status === 'Requested').length +
          (ambBookings || []).filter((b) => b.status === 'Requested').length,
        activeEmergencies: (emergencies || []).filter(
          (e) => !['PATIENT_ARRIVED', 'CANCELLED'].includes(e.status)
        ).length,
        bloodRequests: bloodRequests?.length || 0,
        totalRevenue,
      },
      verifications: perms.includes('verifications')
        ? { bloodBanks, caretakers, providers, hospitals }
        : null,
      transactions: perms.includes('payments') ? payments || [] : [],
      complaints: perms.includes('complaints') ? complaints || [] : [],
      announcements: announcements || [],
    };
  },

  async verifyEntity(entityType, entityId, verificationStatus) {
    if (isRemoteEnabled()) {
      return apiRequest(API_ENDPOINTS.ADMIN_VERIFY(entityType, entityId), {
        method: 'PATCH',
        body: JSON.stringify({ verificationStatus }),
      });
    }
    const keyMap = {
      blood_bank: STORAGE_KEYS.BLOOD_BANKS,
      caretaker: STORAGE_KEYS.CARETAKERS,
      provider: STORAGE_KEYS.SERVICE_PROVIDERS,
    };
    const key = keyMap[entityType];
    if (!key) return null;
    const list = await storageService.getItem(key, []);
    const updated = list.map((item) => {
      if (item.id !== entityId) return item;
      return {
        ...item,
        verificationStatus,
        verified: verificationStatus === 'Verified',
        ...(entityType === 'caretaker' && verificationStatus === 'Verified'
          ? { identityVerified: true, backgroundVerified: true }
          : {}),
      };
    });
    await storageService.setItem(key, updated);
    return updated.find((i) => i.id === entityId);
  },

  async sendAnnouncement({ title, body, targetAudience = 'ALL' }) {
    if (isRemoteEnabled()) {
      return apiRequest(API_ENDPOINTS.ADMIN_ANNOUNCEMENTS, {
        method: 'POST',
        body: JSON.stringify({ title, body, targetAudience }),
      });
    }
    const existing = await storageService.getItem(STORAGE_KEYS.ADMIN_ANNOUNCEMENTS, []);
    const ann = {
      id: createEntityId('ann'),
      title: title.trim(),
      body: body.trim(),
      targetAudience,
      createdAt: new Date().toISOString(),
    };
    await storageService.setItem(STORAGE_KEYS.ADMIN_ANNOUNCEMENTS, [ann, ...(existing || [])]);
    await notificationService.addNotification({
      type: 'SYSTEM',
      title: `Announcement: ${ann.title}`,
      body: ann.body,
      relatedId: ann.id,
    });
    return ann;
  },
};
