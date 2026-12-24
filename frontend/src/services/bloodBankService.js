import { API_ENDPOINTS, apiRequest, isRemoteEnabled } from './apiClient';
import { createEntityId, STORAGE_KEYS, storageService } from './storageService';
import { calculateDistanceKm } from './doctorService';
import { notificationService } from './notificationService';

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
export const BLOOD_COMPONENTS = [
  'All',
  'Whole Blood',
  'Packed Red Blood Cells',
  'Platelets',
  'Plasma',
];
export const BLOOD_URGENCY_LEVELS = ['Routine', 'Urgent', 'Emergency'];

function effectiveInventoryStatus(item) {
  if (!item || Number(item.unitsAvailable || 0) <= 0) return 'Unavailable';
  const ts = item.lastVerifiedAt ? new Date(item.lastVerifiedAt).getTime() : 0;
  const ageHours = ts ? (Date.now() - ts) / 3600000 : 99;
  if (ageHours > 24 && item.availabilityStatus === 'ConfirmedAvailable') {
    return 'Outdated';
  }
  return item.availabilityStatus || 'RequiresConfirmation';
}

export const bloodBankService = {
  async searchNearbyBlood({
    bloodGroup = '',
    component = 'All',
    query = '',
    userCoordinates = null,
    radiusKm = 25,
    requiredUnits = 1,
  } = {}) {
    if (isRemoteEnabled()) {
      const params = new URLSearchParams();
      if (bloodGroup) params.set('bloodGroup', bloodGroup);
      if (component && component !== 'All') params.set('component', component);
      if (query) params.set('q', query);
      if (userCoordinates) {
        params.set('lat', String(userCoordinates.latitude));
        params.set('lng', String(userCoordinates.longitude));
      }
      if (radiusKm) params.set('radiusKm', String(radiusKm));
      if (requiredUnits) params.set('requiredUnits', String(requiredUnits));
      return apiRequest(`${API_ENDPOINTS.BLOOD_SEARCH}?${params.toString()}`);
    }

    const banks = await storageService.getItem(STORAGE_KEYS.BLOOD_BANKS, []);
    const bg = String(bloodGroup || '').trim().toUpperCase();
    const compLow = String(component || '').trim().toLowerCase();
    const qLow = String(query || '').trim().toLowerCase();

    const facilities = (banks || [])
      .map((bb) => {
        const distanceKm = userCoordinates
          ? calculateDistanceKm(userCoordinates, bb.coordinates)
          : null;
        if (radiusKm && distanceKm !== null && distanceKm > radiusKm) return null;
        if (qLow && !`${bb.name} ${bb.address} ${bb.city} ${bb.area || ''}`.toLowerCase().includes(qLow)) {
          return null;
        }

        const inventory = (bb.inventory || []).map((inv) => ({
          ...inv,
          availabilityStatus: effectiveInventoryStatus(inv),
        }));

        const matchedInventory = inventory.filter((inv) => {
          if (bg && inv.bloodGroup.toUpperCase() !== bg) return false;
          if (compLow && compLow !== 'all' && !inv.component.toLowerCase().includes(compLow)) {
            return false;
          }
          return true;
        });

        if ((bg || (compLow && compLow !== 'all')) && matchedInventory.length === 0) {
          return null;
        }

        let rank = 3;
        let primaryAvailabilityStatus = 'RequiresConfirmation';
        for (const item of matchedInventory.length ? matchedInventory : inventory) {
          const st = item.availabilityStatus;
          if (st === 'ConfirmedAvailable' && item.unitsAvailable >= requiredUnits) {
            rank = 0;
            primaryAvailabilityStatus = st;
            break;
          }
          if (st === 'RequiresConfirmation' && rank > 1) {
            rank = 1;
            primaryAvailabilityStatus = st;
          } else if (st === 'Outdated' && rank > 2) {
            rank = 2;
            primaryAvailabilityStatus = st;
          }
        }

        return {
          ...bb,
          distanceKm,
          inventory,
          matchedInventory,
          primaryAvailabilityStatus,
          _rank: rank,
        };
      })
      .filter(Boolean)
      .sort(
        (a, b) =>
          a._rank - b._rank ||
          Number(b.verified) - Number(a.verified) ||
          (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999)
      );

    return {
      facilities,
      clinicalNotice:
        'All blood availability and cross-match compatibility must be confirmed by an authorized blood bank before transfusion.',
    };
  },

  async listBloodBanks() {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.BLOOD_BANKS);
      return res?.bloodBanks || [];
    }
    const banks = await storageService.getItem(STORAGE_KEYS.BLOOD_BANKS, []);
    return Array.isArray(banks) ? banks : [];
  },

  async registerBloodBank(input) {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.BLOOD_BANKS, {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return res?.bloodBank;
    }
    const banks = await this.listBloodBanks();
    const bb = {
      id: createEntityId('bb'),
      name: input.name.trim(),
      licenseNumber: input.licenseNumber.trim(),
      verificationStatus: 'Pending',
      verified: false,
      address: input.address.trim(),
      city: input.city.trim(),
      area: (input.area || '').trim(),
      phone: input.phone.trim(),
      operatingHours: input.operatingHours || 'Open 24 Hours',
      coordinates: {
        latitude: Number(input.latitude || 39.8),
        longitude: Number(input.longitude || -89.64),
      },
      inventory: [],
    };
    await storageService.setItem(STORAGE_KEYS.BLOOD_BANKS, [bb, ...banks]);
    return bb;
  },

  async updateInventory(bloodBankId, { bloodGroup, component, unitsAvailable, availabilityStatus }) {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.BLOOD_BANK_INVENTORY(bloodBankId), {
        method: 'PUT',
        body: JSON.stringify({ bloodGroup, component, unitsAvailable, availabilityStatus }),
      });
      return res?.bloodBank;
    }

    const banks = await this.listBloodBanks();
    const target = banks.find((b) => b.id === bloodBankId);
    if (!target) throw new Error('Blood bank not found.');
    if (target.verificationStatus !== 'Verified') {
      throw new Error('Only verified blood banks may publish live inventory.');
    }

    const nowIso = new Date().toISOString();
    const effStatus = Number(unitsAvailable) <= 0 ? 'Unavailable' : availabilityStatus;
    const nextBanks = banks.map((b) => {
      if (b.id !== bloodBankId) return b;
      const existingInv = Array.isArray(b.inventory) ? [...b.inventory] : [];
      const idx = existingInv.findIndex(
        (i) => i.bloodGroup === bloodGroup && i.component === component
      );
      const item = {
        id: idx >= 0 ? existingInv[idx].id : createEntityId('binv'),
        bloodGroup,
        component,
        unitsAvailable: Number(unitsAvailable),
        availabilityStatus: effStatus,
        lastVerifiedAt: nowIso,
      };
      if (idx >= 0) existingInv[idx] = item;
      else existingInv.unshift(item);
      return { ...b, inventory: existingInv };
    });

    await storageService.setItem(STORAGE_KEYS.BLOOD_BANKS, nextBanks);
    return nextBanks.find((b) => b.id === bloodBankId);
  },

  async listBloodRequests() {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.BLOOD_REQUESTS);
      return res?.requests || [];
    }
    const list = await storageService.getItem(STORAGE_KEYS.BLOOD_REQUESTS, []);
    return Array.isArray(list) ? list : [];
  },

  async submitBloodRequest(input) {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.BLOOD_REQUESTS, {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return res?.request;
    }
    const existing = await this.listBloodRequests();
    const id = createEntityId('breq');
    const code = `BLD-${new Date().getFullYear().toString().slice(-2)}-${Math.floor(1000 + Math.random() * 9000)}`;
    const nowIso = new Date().toISOString();

    const req = {
      id,
      requestCode: code,
      patientName: input.patientName.trim(),
      bloodGroup: input.bloodGroup,
      component: input.component,
      quantityUnits: Number(input.quantityUnits || 1),
      hospitalName: input.hospitalName.trim(),
      locationText: input.locationText.trim(),
      urgency: input.urgency || 'Urgent',
      contactPhone: input.contactPhone.trim(),
      targetBloodBankId: input.targetBloodBankId || null,
      status: 'Pending',
      facilityResponseNote: '',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await storageService.setItem(STORAGE_KEYS.BLOOD_REQUESTS, [req, ...existing]);
    await notificationService.addNotification({
      type: 'BLOOD_REQUEST',
      title: `Blood Request Submitted (${req.bloodGroup})`,
      body: `${code} for ${req.quantityUnits} unit(s) of ${req.component} at ${req.hospitalName}.`,
      relatedId: id,
    });
    return req;
  },

  async updateBloodRequestStatus(requestId, { status, note = '' }) {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.BLOOD_REQUEST_STATUS(requestId), {
        method: 'PATCH',
        body: JSON.stringify({ status, note }),
      });
      return res?.request;
    }
    const existing = await this.listBloodRequests();
    const updated = existing.map((r) =>
      r.id === requestId
        ? {
            ...r,
            status,
            facilityResponseNote: note || r.facilityResponseNote,
            updatedAt: new Date().toISOString(),
          }
        : r
    );
    await storageService.setItem(STORAGE_KEYS.BLOOD_REQUESTS, updated);
    const target = updated.find((r) => r.id === requestId);
    if (target) {
      await notificationService.addNotification({
        type: 'BLOOD_REQUEST',
        title: `Blood Request ${target.requestCode}: ${status}`,
        body: note || `Status updated to ${status} for ${target.bloodGroup} (${target.component}).`,
        relatedId: requestId,
      });
    }
    return target;
  },

  async listDonors({ bloodGroup = '' } = {}) {
    if (isRemoteEnabled()) {
      const qs = bloodGroup ? `?bloodGroup=${encodeURIComponent(bloodGroup)}` : '';
      const res = await apiRequest(`${API_ENDPOINTS.BLOOD_DONORS}${qs}`);
      return res?.donors || [];
    }
    const list = await storageService.getItem(STORAGE_KEYS.BLOOD_DONORS, []);
    const bg = String(bloodGroup || '').trim().toUpperCase();
    return (Array.isArray(list) ? list : []).filter(
      (d) => d.available && d.allowDirectRequests && (!bg || d.bloodGroup === bg)
    );
  },

  async registerDonor(input) {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.BLOOD_DONORS, {
        method: 'POST',
        body: JSON.stringify(input),
      });
      return res?.donor;
    }
    const existing = await storageService.getItem(STORAGE_KEYS.BLOOD_DONORS, []);
    const donor = {
      id: createEntityId('dnr'),
      displayName: input.displayName?.trim() || 'Registered Donor',
      bloodGroup: input.bloodGroup,
      city: input.city?.trim() || 'Springfield',
      approximateArea: input.approximateArea?.trim() || 'City Center',
      available: input.available !== false,
      hideExactAddress: input.hideExactAddress !== false,
      allowDirectRequests: input.allowDirectRequests !== false,
      eligibilityStatus: 'PendingAssessment',
      donationCount: 0,
    };
    await storageService.setItem(STORAGE_KEYS.BLOOD_DONORS, [donor, ...(Array.isArray(existing) ? existing : [])]);
    return donor;
  },
};
