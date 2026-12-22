import { API_ENDPOINTS, apiRequest, isRemoteEnabled } from './apiClient';
import { STORAGE_KEYS, storageService } from './storageService';
import {
  addDays,
  combineDateAndTime,
  formatDisplayDate,
  formatTime12h,
  parseLocalDate,
  toLocalDateString,
} from '../utils/dateUtils';

const MAX_RECENT_SEARCHES = 8;

/**
 * Haversine distance between two { latitude, longitude } coordinates in km.
 */
export function calculateDistanceKm(fromCoords, toCoords) {
  if (
    !fromCoords ||
    !toCoords ||
    typeof fromCoords.latitude !== 'number' ||
    typeof fromCoords.longitude !== 'number' ||
    typeof toCoords.latitude !== 'number' ||
    typeof toCoords.longitude !== 'number'
  ) {
    return null;
  }

  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(toCoords.latitude - fromCoords.latitude);
  const dLon = toRad(toCoords.longitude - fromCoords.longitude);
  const lat1 = toRad(fromCoords.latitude);
  const lat2 = toRad(toCoords.latitude);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

function normalizeText(value) {
  return String(value || '').trim().toLowerCase();
}

function buildBookedSet(appointments = []) {
  const booked = new Set();
  appointments.forEach((appt) => {
    if (appt && appt.status !== 'Cancelled' && appt.doctorId && appt.date && appt.time) {
      booked.add(`${appt.doctorId}|${appt.date}|${appt.time}`);
    }
  });
  return booked;
}

function computeSlotsForDate(doctor, dateStr, consultationType, bookedSet) {
  const dateObj = parseLocalDate(dateStr);
  if (!dateObj || !doctor) return [];

  const todayStr = toLocalDateString(new Date());
  if (dateStr < todayStr) return [];

  const weekday = dateObj.getDay();
  const workingDays = Array.isArray(doctor.workingDays) ? doctor.workingDays : [1, 2, 3, 4, 5];
  if (!workingDays.includes(weekday)) return [];

  if (Array.isArray(doctor.unavailableDates) && doctor.unavailableDates.includes(dateStr)) {
    return [];
  }

  if (
    consultationType &&
    consultationType !== 'All' &&
    Array.isArray(doctor.consultationTypes) &&
    !doctor.consultationTypes.includes(consultationType)
  ) {
    return [];
  }

  const template =
    consultationType === 'Video' && Array.isArray(doctor.videoSlotTemplate)
      ? doctor.videoSlotTemplate
      : Array.isArray(doctor.slotTemplate)
        ? doctor.slotTemplate
        : ['09:30', '10:30', '11:30', '14:00', '15:30', '17:00'];

  const now = new Date();
  return template.map((timeStr) => {
    const slotDt = combineDateAndTime(dateStr, timeStr);
    const isPast = dateStr === todayStr && slotDt ? slotDt <= new Date(now.getTime() + 5 * 60000) : false;
    const isBooked = bookedSet.has(`${doctor.id}|${dateStr}|${timeStr}`);
    return {
      time: timeStr,
      label: formatTime12h(timeStr),
      available: !isPast && !isBooked,
      booked: isBooked,
      isPast,
      reason: isBooked ? 'Already booked' : isPast ? 'Time passed' : null,
    };
  });
}

function computeNextAvailable(doctor, consultationType, bookedSet) {
  const todayStr = toLocalDateString(new Date());
  const tomorrowStr = addDays(todayStr, 1);

  for (let offset = 0; offset < 14; offset += 1) {
    const dateStr = addDays(todayStr, offset);
    const slots = computeSlotsForDate(doctor, dateStr, consultationType, bookedSet);
    const firstOpen = slots.find((s) => s.available);
    if (firstOpen) {
      let dayLabel = formatDisplayDate(dateStr);
      let availabilityStatus = `Next: ${dayLabel}`;
      if (dateStr === todayStr) {
        dayLabel = 'Today';
        availabilityStatus = 'Available Today';
      } else if (dateStr === tomorrowStr) {
        dayLabel = 'Tomorrow';
        availabilityStatus = 'Available Tomorrow';
      }
      return {
        date: dateStr,
        time: firstOpen.time,
        label: `${dayLabel}, ${firstOpen.label}`,
        availabilityStatus,
        daysOffset: offset,
      };
    }
  }

  return {
    date: null,
    time: null,
    label: 'Check calendar',
    availabilityStatus: 'Limited Availability',
    daysOffset: 99,
  };
}

function scoreDoctorRelevance(doctor, queryTokens) {
  if (!queryTokens.length) return 1;

  const fields = {
    name: normalizeText(doctor.fullName),
    spec: normalizeText(doctor.specialization),
    subSpecs: (doctor.subSpecialties || []).map(normalizeText).join(' '),
    diseases: (doctor.diseasesTreated || []).map(normalizeText).join(' '),
    symptoms: (doctor.symptomsHandled || []).map(normalizeText).join(' '),
    hospital: normalizeText(doctor.hospitalName),
    location: `${normalizeText(doctor.city)} ${normalizeText(doctor.area)} ${normalizeText(doctor.hospitalAddress)}`,
  };

  let totalScore = 0;
  for (const token of queryTokens) {
    let tokenMatched = false;
    if (fields.name.includes(token)) {
      totalScore += 10;
      tokenMatched = true;
    }
    if (fields.spec.includes(token) || fields.subSpecs.includes(token)) {
      totalScore += 9;
      tokenMatched = true;
    }
    if (fields.diseases.includes(token)) {
      totalScore += 8;
      tokenMatched = true;
    }
    if (fields.symptoms.includes(token)) {
      totalScore += 7;
      tokenMatched = true;
    }
    if (fields.hospital.includes(token)) {
      totalScore += 6;
      tokenMatched = true;
    }
    if (fields.location.includes(token)) {
      totalScore += 5;
      tokenMatched = true;
    }
    if (!tokenMatched) {
      return 0;
    }
  }

  return totalScore;
}

export const doctorService = {
  async getDoctors() {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.DOCTORS);
      return Array.isArray(res) ? res : res?.doctors || [];
    }
    const list = await storageService.getItem(STORAGE_KEYS.DOCTORS, []);
    return Array.isArray(list) ? list : [];
  },

  async getHospitals() {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.HOSPITALS);
      return Array.isArray(res) ? res : res?.hospitals || [];
    }
    const list = await storageService.getItem(STORAGE_KEYS.HOSPITALS, []);
    return Array.isArray(list) ? list : [];
  },

  async getDoctorById(doctorId) {
    if (!doctorId) return null;
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.DOCTOR_DETAIL(doctorId));
      return res?.doctor || res || null;
    }
    const doctors = await this.getDoctors();
    return doctors.find((d) => d.id === doctorId) || null;
  },

  async getAvailableSlotsForDoctor(doctorId, dateStr, consultationType = 'All') {
    if (isRemoteEnabled()) {
      const qs = new URLSearchParams({ date: dateStr, consultationType }).toString();
      const res = await apiRequest(`${API_ENDPOINTS.DOCTOR_AVAILABILITY(doctorId)}?${qs}`);
      if (Array.isArray(res?.availableSlots)) {
        return res.availableSlots;
      }
      if (Array.isArray(res?.slots)) {
        return res.slots.filter((s) => s.available !== false).map((s) => s.time || s);
      }
      return Array.isArray(res) ? res : [];
    }
    const [doctor, appointments] = await Promise.all([
      this.getDoctorById(doctorId),
      storageService.getItem(STORAGE_KEYS.APPOINTMENTS, []),
    ]);
    if (!doctor) return [];
    const bookedSet = buildBookedSet(Array.isArray(appointments) ? appointments : []);
    return computeSlotsForDate(doctor, dateStr, consultationType, bookedSet);
  },

  async searchDoctors({
    query = '',
    location = '',
    consultationType = 'All',
    specialization = 'All',
    availability = 'Any',
    maxFee = null,
    minRating = null,
    maxDistanceKm = null,
    sortBy = 'relevance',
    userCoordinates = null,
  } = {}) {
    if (isRemoteEnabled()) {
      const params = new URLSearchParams();
      if (query) params.set('q', query);
      if (location) params.set('location', location);
      if (consultationType && consultationType !== 'All') params.set('consultationType', consultationType);
      if (specialization && specialization !== 'All') params.set('specialization', specialization);
      if (availability && availability !== 'Any') params.set('availability', availability);
      if (maxFee) params.set('maxFee', String(maxFee));
      if (minRating) params.set('minRating', String(minRating));
      if (maxDistanceKm) params.set('maxDistanceKm', String(maxDistanceKm));
      if (sortBy) params.set('sortBy', sortBy);
      const res = await apiRequest(`${API_ENDPOINTS.DOCTOR_SEARCH}?${params.toString()}`);
      return Array.isArray(res) ? res : res?.doctors || [];
    }

    const [doctors, appointments] = await Promise.all([
      this.getDoctors(),
      storageService.getItem(STORAGE_KEYS.APPOINTMENTS, []),
    ]);

    const bookedSet = buildBookedSet(Array.isArray(appointments) ? appointments : []);
    const queryTokens = normalizeText(query)
      .split(/\s+/)
      .filter((t) => t.length > 0);
    const locationFilter = normalizeText(location);

    const enriched = doctors
      .map((doc) => {
        const relevanceScore = scoreDoctorRelevance(doc, queryTokens);
        if (queryTokens.length > 0 && relevanceScore === 0) return null;

        if (
          consultationType !== 'All' &&
          (!Array.isArray(doc.consultationTypes) ||
            !doc.consultationTypes.includes(consultationType))
        ) {
          return null;
        }

        if (
          specialization !== 'All' &&
          normalizeText(doc.specialization) !== normalizeText(specialization)
        ) {
          return null;
        }

        if (locationFilter) {
          const locHaystack = `${normalizeText(doc.city)} ${normalizeText(doc.area)} ${normalizeText(doc.hospitalAddress)} ${normalizeText(doc.hospitalName)}`;
          if (!locHaystack.includes(locationFilter)) {
            return null;
          }
        }

        const effectiveFee =
          consultationType === 'Video'
            ? doc.videoFee ?? doc.inPersonFee
            : consultationType === 'In-Person'
              ? doc.inPersonFee
              : Math.min(doc.inPersonFee ?? 0, doc.videoFee ?? doc.inPersonFee ?? 0);

        if (typeof maxFee === 'number' && maxFee > 0 && effectiveFee > maxFee) {
          return null;
        }

        if (typeof minRating === 'number' && minRating > 0 && (doc.rating || 0) < minRating) {
          return null;
        }

        const distanceKm = userCoordinates
          ? calculateDistanceKm(userCoordinates, doc.coordinates)
          : doc.defaultDistanceKm ?? null;

        if (
          typeof maxDistanceKm === 'number' &&
          maxDistanceKm > 0 &&
          distanceKm !== null &&
          distanceKm > maxDistanceKm
        ) {
          return null;
        }

        const nextSlot = computeNextAvailable(doc, consultationType, bookedSet);

        if (availability === 'Today' && nextSlot.daysOffset !== 0) return null;
        if (availability === 'Tomorrow' && nextSlot.daysOffset > 1) return null;
        if (availability === 'This Week' && nextSlot.daysOffset > 6) return null;

        return {
          ...doc,
          effectiveFee,
          distanceKm,
          relevanceScore,
          nextSlot,
          availabilityStatus: nextSlot.availabilityStatus,
        };
      })
      .filter(Boolean);

    enriched.sort((a, b) => {
      switch (sortBy) {
        case 'rating':
          return (b.rating || 0) - (a.rating || 0) || (b.reviewCount || 0) - (a.reviewCount || 0);
        case 'experience':
          return (b.experienceYears || 0) - (a.experienceYears || 0);
        case 'fee_asc':
          return (a.effectiveFee || 0) - (b.effectiveFee || 0);
        case 'distance':
          return (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999);
        case 'availability':
          return (a.nextSlot?.daysOffset ?? 99) - (b.nextSlot?.daysOffset ?? 99);
        case 'relevance':
        default:
          return (
            (b.relevanceScore || 0) - (a.relevanceScore || 0) ||
            (b.rating || 0) - (a.rating || 0) ||
            (a.nextSlot?.daysOffset ?? 99) - (b.nextSlot?.daysOffset ?? 99)
          );
      }
    });

    return enriched;
  },

  async getSearchSuggestions(query = '') {
    const q = normalizeText(query);
    const doctors = await this.getDoctors();
    const seen = new Set();
    const suggestions = [];

    const pushSuggestion = (label, category, searchValue) => {
      const key = `${category}|${normalizeText(label)}`;
      if (seen.has(key)) return;
      seen.add(key);
      suggestions.push({ label, category, searchValue: searchValue || label });
    };

    doctors.forEach((doc) => {
      if (!q || normalizeText(doc.fullName).includes(q)) {
        pushSuggestion(doc.fullName, 'Doctor', doc.fullName);
      }
      if (!q || normalizeText(doc.specialization).includes(q)) {
        pushSuggestion(doc.specialization, 'Specialization', doc.specialization);
      }
      (doc.diseasesTreated || []).forEach((disease) => {
        if (!q || normalizeText(disease).includes(q)) {
          pushSuggestion(disease, 'Condition', disease);
        }
      });
      (doc.symptomsHandled || []).forEach((symptom) => {
        if (!q || normalizeText(symptom).includes(q)) {
          pushSuggestion(symptom, 'Symptom', symptom);
        }
      });
      if (!q || normalizeText(doc.hospitalName).includes(q)) {
        pushSuggestion(doc.hospitalName, 'Hospital', doc.hospitalName);
      }
      if (doc.area && (!q || normalizeText(doc.area).includes(q) || normalizeText(doc.city).includes(q))) {
        pushSuggestion(`${doc.area}, ${doc.city}`, 'Location', doc.area);
      }
    });

    return suggestions.slice(0, 10);
  },

  async getFilterMetadata() {
    const doctors = await this.getDoctors();
    const specializations = Array.from(
      new Set(doctors.map((d) => d.specialization).filter(Boolean))
    ).sort();
    const locations = Array.from(
      new Set(doctors.map((d) => d.area || d.city).filter(Boolean))
    ).sort();
    return { specializations, locations };
  },

  async getRecentSearches() {
    const list = await storageService.getItem(STORAGE_KEYS.RECENT_SEARCHES, []);
    return Array.isArray(list) ? list : [];
  },

  async addRecentSearch(term) {
    const trimmed = String(term || '').trim();
    if (!trimmed) return this.getRecentSearches();
    const existing = await this.getRecentSearches();
    const filtered = existing.filter((item) => item.toLowerCase() !== trimmed.toLowerCase());
    const next = [trimmed, ...filtered].slice(0, MAX_RECENT_SEARCHES);
    await storageService.setItem(STORAGE_KEYS.RECENT_SEARCHES, next);
    return next;
  },

  async removeRecentSearch(term) {
    const existing = await this.getRecentSearches();
    const next = existing.filter((item) => item !== term);
    await storageService.setItem(STORAGE_KEYS.RECENT_SEARCHES, next);
    return next;
  },

  async clearRecentSearches() {
    await storageService.setItem(STORAGE_KEYS.RECENT_SEARCHES, []);
    return [];
  },

  async updateDoctorAvailability(doctorId, patch) {
    if (isRemoteEnabled()) {
      return apiRequest(API_ENDPOINTS.DOCTOR_AVAILABILITY(doctorId), {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
    }
    const doctors = await this.getDoctors();
    const updated = doctors.map((doc) =>
      doc.id === doctorId
        ? {
            ...doc,
            ...patch,
            updatedAt: new Date().toISOString(),
          }
        : doc
    );
    await storageService.setItem(STORAGE_KEYS.DOCTORS, updated);
    return updated.find((d) => d.id === doctorId) || null;
  },
};
