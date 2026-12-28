import {
  API_ENDPOINTS,
  apiRequest,
  backendRequest,
  checkBackendHealth,
  isRemoteEnabled,
} from './apiClient';
import { createEntityId, STORAGE_KEYS, storageService } from './storageService';
import { authSessionService } from './authSessionService';
import { calculateDistanceKm, doctorService } from './doctorService';
import { buildPediatricHospitals } from '../constants/childcareData';
import {
  MULTI_SYSTEM_HOSPITALS_FALLBACK,
  getFallbackHospitalById,
} from '../features/medicalSystems/medicalSystemsCatalog';

export const DEFAULT_HOSPITAL_FACILITIES = [
  { code: 'emergency', label: 'Emergency Department' },
  { code: 'icu', label: 'ICU' },
  { code: 'wards', label: 'General Wards' },
  { code: 'ot', label: 'Operation Theatres' },
  { code: 'pharmacy', label: 'Pharmacy' },
  { code: 'lab', label: 'Laboratory' },
  { code: 'radiology', label: 'Radiology' },
  { code: 'ambulance', label: 'Ambulance Services' },
  { code: 'blood_bank', label: 'Blood Bank' },
];

export const BED_CATEGORIES = ['ICU', 'General', 'Emergency'];
export const EQUIPMENT_STATUSES = ['Operational', 'Maintenance', 'Unavailable'];

function normalizeFacilities(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    if (typeof item === 'string') {
      const code = item.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
      return { code, label: item, available: true, details: '' };
    }
    return {
      code: item.code || String(item.label || '').toLowerCase().replace(/[^a-z0-9]+/g, '_'),
      label: item.label || item.code,
      available: item.available !== false,
      details: item.details || '',
    };
  });
}

function normalizeBeds(rawBeds) {
  const byCategory = new Map();
  BED_CATEGORIES.forEach((cat) => {
    byCategory.set(cat, { category: cat, totalBeds: 0, occupiedBeds: 0, availableBeds: 0 });
  });
  if (Array.isArray(rawBeds)) {
    rawBeds.forEach((b) => {
      if (!BED_CATEGORIES.includes(b.category)) return;
      const total = Math.max(0, Math.floor(Number(b.totalBeds || 0)));
      const occupied = Math.min(total, Math.max(0, Math.floor(Number(b.occupiedBeds || 0))));
      byCategory.set(b.category, {
        ...b,
        category: b.category,
        totalBeds: total,
        occupiedBeds: occupied,
        availableBeds: total - occupied,
      });
    });
  }
  const list = Array.from(byCategory.values());
  const bedSummary = list.reduce(
    (acc, b) => {
      acc.totalBeds += b.totalBeds;
      acc.occupiedBeds += b.occupiedBeds;
      acc.availableBeds += b.availableBeds;
      if (b.category === 'ICU') acc.icuAvailable += b.availableBeds;
      if (b.category === 'General') acc.generalAvailable += b.availableBeds;
      if (b.category === 'Emergency') acc.emergencyAvailableBeds += b.availableBeds;
      return acc;
    },
    {
      totalBeds: 0,
      occupiedBeds: 0,
      availableBeds: 0,
      icuAvailable: 0,
      generalAvailable: 0,
      emergencyAvailableBeds: 0,
    }
  );
  return { beds: list, bedSummary };
}

function hydrateLocalHospital(hospital, doctors = [], userCoordinates = null) {
  if (!hospital) return null;
  const facilities = normalizeFacilities(hospital.facilities);
  const { beds, bedSummary } = normalizeBeds(hospital.beds);
  const equipment = Array.isArray(hospital.equipment) ? hospital.equipment : [];
  const photos = Array.isArray(hospital.photos) ? hospital.photos : [];

  const linkedDoctors = doctors.filter((d) => d.hospitalId === hospital.id);
  const distanceKm = userCoordinates
    ? calculateDistanceKm(userCoordinates, hospital.coordinates)
    : hospital.defaultDistanceKm ?? null;

  const hasEmergencyFacility =
    hospital.emergencyAvailable !== undefined
      ? Boolean(hospital.emergencyAvailable)
      : facilities.some(
          (f) => f.available && (f.code.includes('emergency') || f.label.toLowerCase().includes('emergency'))
        );

  return {
    ...hospital,
    pinCode: hospital.pinCode || '',
    operatingHours: hospital.operatingHours || 'Open 24 Hours',
    isOpen: hospital.isOpen !== false,
    emergencyAvailable: hasEmergencyFacility,
    photos,
    facilities,
    equipment,
    beds,
    bedSummary,
    doctors: linkedDoctors,
    totalDoctors: linkedDoctors.length,
    availableDoctorsCount: linkedDoctors.filter((d) => d.currentStatus !== 'Off Duty').length,
    emergencyDoctorsCount: linkedDoctors.filter((d) => Boolean(d.emergencyAvailable)).length,
    distanceKm,
  };
}

export const hospitalService = {
  async getHospitals({ userCoordinates = null } = {}) {
    if (isRemoteEnabled()) {
      const qs = userCoordinates
        ? `?lat=${userCoordinates.latitude}&lng=${userCoordinates.longitude}`
        : '';
      const res = await apiRequest(`${API_ENDPOINTS.HOSPITALS}${qs}`);
      return res?.hospitals || [];
    }

    const health = await checkBackendHealth();
    if (health.reachable && isRemoteEnabled()) {
      const res = await backendRequest(API_ENDPOINTS.HOSPITALS);
      return res?.hospitals || [];
    }

    const [hospitals, doctors] = await Promise.all([
      storageService.getItem(STORAGE_KEYS.HOSPITALS, []),
      doctorService.getDoctors(),
    ]);
    return (Array.isArray(hospitals) ? hospitals : []).map((h) =>
      hydrateLocalHospital(h, doctors, userCoordinates)
    );
  },

  async getHospitalById(hospitalId, { userCoordinates = null } = {}) {
    if (!hospitalId) return null;
    if (String(hospitalId).startsWith('hosp_ped_')) {
      const pediatric = await this.getPediatricHospitals({ userCoordinates });
      const pedMatch = pediatric.find((h) => h.id === hospitalId);
      if (pedMatch) return pedMatch;
    }
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.HOSPITAL_DETAIL(hospitalId));
      return res?.hospital || null;
    }
    const list = await this.getHospitals({ userCoordinates });
    return list.find((h) => h.id === hospitalId) || getFallbackHospitalById(hospitalId, userCoordinates) || null;
  },

  async getPediatricHospitals({ userCoordinates = null } = {}) {
    const [doctors, hospitals] = await Promise.all([
      doctorService.getPediatricDoctors(),
      doctorService.getPediatricHospitals().catch(() => buildPediatricHospitals()),
    ]);
    return hospitals.map((h) =>
      hydrateLocalHospital(h, doctors, userCoordinates)
    );
  },

  async searchPediatricHospitals({
    query = '',
    cityOrPin = '',
    userCoordinates = null,
    maxDistanceKm = null,
    emergencyOnly = false,
    openOnly = false,
    minAvailableBeds = 0,
    facilityCode = '',
    specialization = 'All',
  } = {}) {
    const q = String(query || '').trim().toLowerCase();
    const loc = String(cityOrPin || '').trim().toLowerCase();
    const fac = String(facilityCode || '').trim().toLowerCase();
    const spec = String(specialization || 'All').trim().toLowerCase();

    const all = await this.getPediatricHospitals({ userCoordinates });
    const filtered = all.filter((h) => {
      if (q) {
        const hay = [
          h.name,
          h.address,
          h.city,
          h.area,
          h.pinCode,
          h.description,
          ...h.facilities.filter((f) => f.available).map((f) => f.label),
          ...h.doctors.map((d) => `${d.fullName} ${d.specialization}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (loc) {
        const locHay = `${h.city || ''} ${h.area || ''} ${h.pinCode || ''} ${h.address || ''}`.toLowerCase();
        if (!locHay.includes(loc)) return false;
      }
      if (emergencyOnly && !h.emergencyAvailable) return false;
      if (openOnly && !h.isOpen) return false;
      if (minAvailableBeds > 0 && (h.bedSummary?.availableBeds || 0) < minAvailableBeds) return false;
      if (typeof maxDistanceKm === 'number' && maxDistanceKm > 0 && h.distanceKm !== null) {
        if (h.distanceKm > maxDistanceKm) return false;
      }
      if (fac && fac !== 'all') {
        const hasFac = h.facilities.some(
          (f) => f.available && (f.code.toLowerCase() === fac || f.label.toLowerCase().includes(fac))
        );
        if (!hasFac) return false;
      }
      if (spec && spec !== 'all') {
        const hasDoc = h.doctors.some((d) =>
          String(d.specialization || '').toLowerCase().includes(spec)
        );
        if (!hasDoc) return false;
      }
      return true;
    });

    filtered.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
    return filtered;
  },

  async searchHospitals({
    query = '',
    cityOrPin = '',
    userCoordinates = null,
    maxDistanceKm = null,
    emergencyOnly = false,
    openOnly = false,
    minAvailableBeds = 0,
    facilityCode = '',
    specialization = 'All',
    medicalSystem = 'all',
    integratedOnly = false,
  } = {}) {
    const q = String(query || '').trim().toLowerCase();
    const loc = String(cityOrPin || '').trim().toLowerCase();
    const fac = String(facilityCode || '').trim().toLowerCase();
    const spec = String(specialization || 'All').trim().toLowerCase();
    const sysFilter = String(medicalSystem || 'all').trim().toLowerCase();

    if (isRemoteEnabled() && userCoordinates) {
      const params = new URLSearchParams({
        lat: String(userCoordinates.latitude),
        lng: String(userCoordinates.longitude),
      });
      if (typeof maxDistanceKm === 'number' && maxDistanceKm > 0) {
        params.set('radiusKm', String(maxDistanceKm));
      }
      if (emergencyOnly) params.set('emergencyOnly', 'true');
      if (openOnly) params.set('openOnly', 'true');
      if (minAvailableBeds > 0) params.set('minBeds', String(minAvailableBeds));
      if (facilityCode && facilityCode !== 'all') params.set('facility', facilityCode);
      if (specialization && specialization !== 'All') params.set('specialization', specialization);
      if (sysFilter && sysFilter !== 'all') params.set('medical_system', sysFilter);
      const res = await apiRequest(`${API_ENDPOINTS.HOSPITALS_NEARBY}?${params.toString()}`);
      const remoteList = res?.hospitals || [];
      return remoteList.filter((h) => {
        const supported = Array.isArray(h.supportedSystems) && h.supportedSystems.length ? h.supportedSystems : ['allopathy'];
        if (integratedOnly && supported.length < 2) return false;
        if (sysFilter && sysFilter !== 'all' && !supported.includes(sysFilter)) return false;
        if (q) {
          const hay = `${h.name} ${h.address} ${h.city} ${h.pinCode || ''} ${h.facilityType || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (loc) {
          const locHay = `${h.city || ''} ${h.area || ''} ${h.pinCode || ''} ${h.address || ''}`.toLowerCase();
          if (!locHay.includes(loc)) return false;
        }
        return true;
      });
    }

    const baseList = await this.getHospitals({ userCoordinates });
    const seenIds = new Set(baseList.map((h) => h.id));
    const all = [
      ...baseList.map((h) => ({
        ...h,
        supportedSystems:
          Array.isArray(h.supportedSystems) && h.supportedSystems.length
            ? h.supportedSystems
            : ['allopathy'],
      })),
      ...MULTI_SYSTEM_HOSPITALS_FALLBACK.filter((h) => !seenIds.has(h.id)).map((h) =>
        getFallbackHospitalById(h.id, userCoordinates)
      ),
    ];

    const filtered = all.filter((h) => {
      const supported = Array.isArray(h.supportedSystems) && h.supportedSystems.length ? h.supportedSystems : ['allopathy'];
      if (sysFilter && sysFilter !== 'all' && !supported.includes(sysFilter)) return false;
      if (integratedOnly && supported.length < 2) return false;
      if (q) {
        const hay = [
          h.name,
          h.address,
          h.city,
          h.area,
          h.pinCode,
          h.facilityType || '',
          ...h.facilities.filter((f) => f.available).map((f) => f.label),
          ...h.doctors.map((d) => `${d.fullName} ${d.specialization}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (loc) {
        const locHay = `${h.city || ''} ${h.area || ''} ${h.pinCode || ''} ${h.address || ''}`.toLowerCase();
        if (!locHay.includes(loc)) return false;
      }

      if (emergencyOnly && !h.emergencyAvailable) return false;
      if (openOnly && !h.isOpen) return false;
      if (minAvailableBeds > 0 && (h.bedSummary?.availableBeds || 0) < minAvailableBeds) {
        return false;
      }

      if (typeof maxDistanceKm === 'number' && maxDistanceKm > 0 && h.distanceKm !== null) {
        if (h.distanceKm > maxDistanceKm) return false;
      }

      if (fac && fac !== 'all') {
        const hasFac = h.facilities.some(
          (f) => f.available && (f.code.toLowerCase() === fac || f.label.toLowerCase().includes(fac))
        );
        if (!hasFac) return false;
      }

      if (spec && spec !== 'all') {
        const hasDoc = h.doctors.some((d) =>
          String(d.specialization || '').toLowerCase().includes(spec)
        );
        if (!hasDoc) return false;
      }

      return true;
    });

    filtered.sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
    return filtered;
  },

  async saveHospitalProfile(hospitalId, input) {
    await authSessionService.requireAuthorizedRole('hospital_admin');

    const name = String(input.name || '').trim();
    const address = String(input.address || '').trim();
    const city = String(input.city || '').trim();
    const phone = String(input.phone || '').trim();
    const lat = Number(input.latitude);
    const lng = Number(input.longitude);

    if (!name || !address || !city || !phone) {
      throw new Error('Hospital name, address, city, and contact phone are required.');
    }
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      throw new Error('Valid GPS latitude (-90..90) and longitude (-180..180) are required.');
    }

    if (isRemoteEnabled()) {
      const endpoint = hospitalId ? API_ENDPOINTS.HOSPITAL_DETAIL(hospitalId) : API_ENDPOINTS.HOSPITALS;
      const res = await apiRequest(endpoint, {
        method: hospitalId ? 'PUT' : 'POST',
        body: JSON.stringify({ ...input, latitude: lat, longitude: lng }),
      });
      return res.hospital;
    }

    const hospitals = await storageService.getItem(STORAGE_KEYS.HOSPITALS, []);
    const now = new Date().toISOString();
    const list = Array.isArray(hospitals) ? hospitals : [];

    if (hospitalId && list.some((h) => h.id === hospitalId)) {
      const updated = list.map((h) =>
        h.id === hospitalId
          ? {
              ...h,
              name,
              logoUri: input.logoUri !== undefined ? input.logoUri : h.logoUri,
              address,
              city,
              area: String(input.area || '').trim(),
              pinCode: String(input.pinCode || '').trim(),
              coordinates: { latitude: lat, longitude: lng },
              phone,
              email: String(input.email || '').trim(),
              description: String(input.description || '').trim(),
              operatingHours: String(input.operatingHours || 'Open 24 Hours').trim(),
              isOpen: input.isOpen !== false,
              emergencyAvailable: input.emergencyAvailable !== false,
              updatedAt: now,
            }
          : h
      );
      await storageService.setItem(STORAGE_KEYS.HOSPITALS, updated);
      return this.getHospitalById(hospitalId);
    }

    const newId = createEntityId('hosp');
    const created = {
      id: newId,
      name,
      logoUri: input.logoUri || null,
      address,
      city,
      area: String(input.area || '').trim(),
      pinCode: String(input.pinCode || '').trim(),
      coordinates: { latitude: lat, longitude: lng },
      phone,
      email: String(input.email || '').trim(),
      description: String(input.description || '').trim(),
      operatingHours: String(input.operatingHours || 'Open 24 Hours').trim(),
      isOpen: input.isOpen !== false,
      emergencyAvailable: input.emergencyAvailable !== false,
      photos: [],
      facilities: DEFAULT_HOSPITAL_FACILITIES.map((f) => ({
        ...f,
        available: f.code === 'emergency' ? input.emergencyAvailable !== false : true,
        details: '',
      })),
      beds: BED_CATEGORIES.map((cat) => ({
        category: cat,
        totalBeds: 0,
        occupiedBeds: 0,
        availableBeds: 0,
      })),
      equipment: [],
      createdAt: now,
      updatedAt: now,
    };
    await storageService.setItem(STORAGE_KEYS.HOSPITALS, [created, ...list]);
    return this.getHospitalById(newId);
  },

  async addHospitalPhoto(hospitalId, { uri, caption = '' }) {
    await authSessionService.requireAuthorizedRole('hospital_admin');
    if (!uri) throw new Error('Photo URI is required.');

    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.HOSPITAL_PHOTOS(hospitalId), {
        method: 'POST',
        body: JSON.stringify({ uri, caption }),
      });
      return res.hospital;
    }

    const hospitals = await storageService.getItem(STORAGE_KEYS.HOSPITALS, []);
    const updated = hospitals.map((h) => {
      if (h.id !== hospitalId) return h;
      const photos = Array.isArray(h.photos) ? h.photos : [];
      return {
        ...h,
        photos: [...photos, { id: createEntityId('hph'), uri, caption }],
        updatedAt: new Date().toISOString(),
      };
    });
    await storageService.setItem(STORAGE_KEYS.HOSPITALS, updated);
    return this.getHospitalById(hospitalId);
  },

  async removeHospitalPhoto(hospitalId, photoId) {
    await authSessionService.requireAuthorizedRole('hospital_admin');
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.HOSPITAL_PHOTO_DELETE(hospitalId, photoId), {
        method: 'DELETE',
      });
      return res.hospital;
    }
    const hospitals = await storageService.getItem(STORAGE_KEYS.HOSPITALS, []);
    const updated = hospitals.map((h) =>
      h.id === hospitalId
        ? { ...h, photos: (h.photos || []).filter((p) => p.id !== photoId) }
        : h
    );
    await storageService.setItem(STORAGE_KEYS.HOSPITALS, updated);
    return this.getHospitalById(hospitalId);
  },

  async updateFacilities(hospitalId, facilitiesList) {
    await authSessionService.requireAuthorizedRole('hospital_admin');
    const normalized = normalizeFacilities(facilitiesList);

    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.HOSPITAL_FACILITIES(hospitalId), {
        method: 'PUT',
        body: JSON.stringify({ facilities: normalized }),
      });
      return res.hospital;
    }

    const emergencyFac = normalized.find((f) => f.code === 'emergency');
    const hospitals = await storageService.getItem(STORAGE_KEYS.HOSPITALS, []);
    const updated = hospitals.map((h) =>
      h.id === hospitalId
        ? {
            ...h,
            facilities: normalized,
            emergencyAvailable: emergencyFac ? emergencyFac.available : h.emergencyAvailable,
            updatedAt: new Date().toISOString(),
          }
        : h
    );
    await storageService.setItem(STORAGE_KEYS.HOSPITALS, updated);
    return this.getHospitalById(hospitalId);
  },

  async upsertEquipment(hospitalId, item) {
    await authSessionService.requireAuthorizedRole('hospital_admin');
    const name = String(item.name || '').trim();
    const category = String(item.category || '').trim();
    const total = Number(item.totalQuantity);
    const avail = Number(item.availableQuantity);
    const status = EQUIPMENT_STATUSES.includes(item.status) ? item.status : 'Operational';

    if (!name || !category) {
      throw new Error('Equipment name and category are required.');
    }
    if (!Number.isInteger(total) || total < 0) {
      throw new Error('Total quantity must be a whole number >= 0.');
    }
    if (!Number.isInteger(avail) || avail < 0 || avail > total) {
      throw new Error(`Available quantity must be between 0 and ${total}.`);
    }

    if (isRemoteEnabled()) {
      const endpoint = item.id
        ? API_ENDPOINTS.HOSPITAL_EQUIPMENT_DETAIL(hospitalId, item.id)
        : API_ENDPOINTS.HOSPITAL_EQUIPMENT(hospitalId);
      const res = await apiRequest(endpoint, {
        method: item.id ? 'PUT' : 'POST',
        body: JSON.stringify({ name, category, totalQuantity: total, availableQuantity: avail, status }),
      });
      return res.hospital;
    }

    const hospitals = await storageService.getItem(STORAGE_KEYS.HOSPITALS, []);
    const now = new Date().toISOString();
    const updated = hospitals.map((h) => {
      if (h.id !== hospitalId) return h;
      const list = Array.isArray(h.equipment) ? h.equipment : [];
      const eqRecord = {
        id: item.id || createEntityId('eq'),
        name,
        category,
        totalQuantity: total,
        availableQuantity: avail,
        status,
        updatedAt: now,
      };
      const exists = list.some((e) => e.id === eqRecord.id);
      return {
        ...h,
        equipment: exists ? list.map((e) => (e.id === eqRecord.id ? eqRecord : e)) : [eqRecord, ...list],
        updatedAt: now,
      };
    });
    await storageService.setItem(STORAGE_KEYS.HOSPITALS, updated);
    return this.getHospitalById(hospitalId);
  },

  async updateBeds(hospitalId, bedsInput) {
    await authSessionService.requireAuthorizedRole('hospital_admin');
    const list = Array.isArray(bedsInput) ? bedsInput : [bedsInput];

    const validated = list.map((b) => {
      if (!BED_CATEGORIES.includes(b.category)) {
        throw new Error(`Invalid bed category: ${b.category}`);
      }
      const total = Number(b.totalBeds);
      const occupied = Number(b.occupiedBeds);
      if (!Number.isInteger(total) || total < 0) {
        throw new Error(`${b.category} total beds must be an integer >= 0.`);
      }
      if (!Number.isInteger(occupied) || occupied < 0 || occupied > total) {
        throw new Error(`${b.category} occupied beds must be between 0 and total beds (${total}).`);
      }
      return {
        category: b.category,
        totalBeds: total,
        occupiedBeds: occupied,
        availableBeds: total - occupied,
        updatedAt: new Date().toISOString(),
      };
    });

    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.HOSPITAL_BEDS(hospitalId), {
        method: 'PUT',
        body: JSON.stringify({ beds: validated }),
      });
      return res.hospital;
    }

    const hospitals = await storageService.getItem(STORAGE_KEYS.HOSPITALS, []);
    const updated = hospitals.map((h) =>
      h.id === hospitalId ? { ...h, beds: validated, updatedAt: new Date().toISOString() } : h
    );
    await storageService.setItem(STORAGE_KEYS.HOSPITALS, updated);
    return this.getHospitalById(hospitalId);
  },

  /**
   * Connects/adds/updates a doctor on the hospital using the canonical doctor catalog (STORAGE_KEYS.DOCTORS).
   */
  async assignOrUpdateDoctor(hospitalId, input) {
    const session = await authSessionService.requireAuthorizedRole(['hospital_admin', 'doctor']);
    if (session.role === 'doctor' && input.doctorId && session.doctorId !== input.doctorId) {
      throw new Error('Doctors can only update their own availability.');
    }

    if (isRemoteEnabled()) {
      const endpoint = input.doctorId
        ? API_ENDPOINTS.HOSPITAL_DOCTOR_DETAIL(hospitalId, input.doctorId)
        : API_ENDPOINTS.HOSPITAL_DOCTORS(hospitalId);
      const res = await apiRequest(endpoint, {
        method: input.doctorId ? 'PUT' : 'POST',
        body: JSON.stringify(input),
      });
      return res.hospital;
    }

    const [hospitals, doctors] = await Promise.all([
      storageService.getItem(STORAGE_KEYS.HOSPITALS, []),
      doctorService.getDoctors(),
    ]);
    const hospital = (hospitals || []).find((h) => h.id === hospitalId);
    if (!hospital) throw new Error('Hospital not found.');

    const now = new Date().toISOString();
    let nextDoctors;

    if (input.doctorId && doctors.some((d) => d.id === input.doctorId)) {
      nextDoctors = doctors.map((d) =>
        d.id === input.doctorId
          ? {
              ...d,
              hospitalId,
              hospitalName: hospital.name,
              hospitalAddress: hospital.address,
              hospitalPhone: hospital.phone,
              coordinates: hospital.coordinates,
              emergencyAvailable:
                input.emergencyAvailable !== undefined
                  ? Boolean(input.emergencyAvailable)
                  : d.emergencyAvailable,
              consultationTimings: input.consultationTimings || d.consultationTimings || '09:00 AM - 05:00 PM',
              workingDays: Array.isArray(input.workingDays) ? input.workingDays : d.workingDays,
              currentStatus: input.currentStatus || d.currentStatus || 'Available',
              consultationTypes: Array.isArray(input.consultationTypes)
                ? input.consultationTypes
                : d.consultationTypes,
              updatedAt: now,
            }
          : d
      );
    } else {
      if (!input.fullName || !input.specialization) {
        throw new Error('Doctor name and specialization are required.');
      }
      const newDoc = {
        id: createEntityId('doc'),
        fullName: String(input.fullName).trim(),
        photoUrl: null,
        avatarTone: '#006E66',
        qualifications: String(input.qualifications || 'MD').trim(),
        experienceYears: Number(input.experienceYears || 6),
        specialization: String(input.specialization).trim(),
        subSpecialties: [],
        diseasesTreated: [],
        symptomsHandled: [],
        about: String(input.about || '').trim(),
        languages: ['English'],
        hospitalId,
        hospitalName: hospital.name,
        hospitalAddress: `${hospital.address}, ${hospital.city}`,
        hospitalPhone: hospital.phone,
        city: hospital.city,
        area: hospital.area || '',
        coordinates: hospital.coordinates,
        defaultDistanceKm: 2.0,
        inPersonFee: Number(input.inPersonFee || 90),
        videoFee: Number(input.videoFee || 70),
        currency: 'USD',
        rating: 4.8,
        reviewCount: 0,
        consultationTypes: Array.isArray(input.consultationTypes)
          ? input.consultationTypes
          : ['In-Person', 'Video'],
        workingDays: Array.isArray(input.workingDays) ? input.workingDays : [1, 2, 3, 4, 5],
        slotTemplate: ['09:00', '10:30', '14:00', '16:00'],
        videoSlotTemplate: ['09:30', '13:00', '17:00'],
        unavailableDates: [],
        consultationTimings: input.consultationTimings || '09:00 AM - 05:00 PM',
        emergencyAvailable: Boolean(input.emergencyAvailable),
        currentStatus: input.currentStatus || 'Available',
        reviews: [],
        updatedAt: now,
      };
      nextDoctors = [newDoc, ...doctors];
    }

    await storageService.setItem(STORAGE_KEYS.DOCTORS, nextDoctors);
    return this.getHospitalById(hospitalId);
  },

  /**
   * Queries external Google Places API (New) via Python FastAPI backend only.
   * Returned items are tagged `source: 'google_places'` and kept separate from verified HealthMate hospitals.
   */
  async searchGooglePlacesNearby({ latitude, longitude, radiusMeters = 5000, maxResults = 10 }) {
    return backendRequest(API_ENDPOINTS.MAPS_NEARBY_PLACES, {
      method: 'POST',
      body: JSON.stringify({ latitude, longitude, radiusMeters, maxResults }),
    });
  },

  async getGooglePlaceDetails(placeId) {
    return backendRequest(API_ENDPOINTS.MAPS_PLACE_DETAILS(placeId));
  },

  async computeGoogleRoute({
    originLatitude,
    originLongitude,
    destinationLatitude,
    destinationLongitude,
    travelMode = 'DRIVE',
  }) {
    return backendRequest(API_ENDPOINTS.MAPS_COMPUTE_ROUTE, {
      method: 'POST',
      body: JSON.stringify({
        originLatitude,
        originLongitude,
        destinationLatitude,
        destinationLongitude,
        travelMode,
      }),
    });
  },

  async resolveHospitalPlacePhoto({ name, latitude, longitude }) {
    return backendRequest(API_ENDPOINTS.MAPS_RESOLVE_HOSPITAL, {
      method: 'POST',
      body: JSON.stringify({ name, latitude, longitude }),
    });
  },
};
