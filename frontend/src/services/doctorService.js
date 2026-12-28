import { API_ENDPOINTS, apiRequest, getAuthToken, isRemoteEnabled } from './apiClient';
import { STORAGE_KEYS, storageService } from './storageService';
import { buildPediatricDoctors, buildPediatricHospitals } from '../constants/childcareData';
import {
  ADULT_MEDICAL_DOMAINS,
  PEDIATRIC_DOMAINS,
  matchAdultDomainForSpecialization,
} from '../constants/medicalTaxonomy';
import { getFallbackDoctorById } from '../features/medicalSystems/medicalSystemsCatalog';
import {
  addDays,
  combineDateAndTime,
  formatDisplayDate,
  formatTime12h,
  parseLocalDate,
  toLocalDateString,
} from '../utils/dateUtils';

const MAX_RECENT_SEARCHES = 8;

const ADULT_SPECIALTY_SUBTAGS = [
  { match: /cardiolog/i, tags: ['chest pain', 'palpitations', 'blood pressure', 'cholesterol', 'ECG', 'echo', 'heart'] },
  { match: /pulmon|respirat/i, tags: ['asthma', 'COPD', 'chronic cough', 'shortness of breath', 'sleep apnea', 'wheezing'] },
  { match: /endocrin|diabet/i, tags: ['diabetes', 'thyroid', 'PCOS', 'hormones', 'insulin', 'metabolism'] },
  { match: /orthoped/i, tags: ['knee pain', 'back pain', 'joint replacement', 'fracture', 'arthritis', 'sciatica', 'sports injury'] },
  { match: /neurolog/i, tags: ['migraine', 'severe headache', 'epilepsy', 'seizure', 'stroke', 'vertigo', 'nerve tingling'] },
  { match: /psychiatr|mental/i, tags: ['anxiety', 'depression', 'insomnia', 'stress', 'panic', 'memory care'] },
  { match: /dermat/i, tags: ['skin rash', 'eczema', 'psoriasis', 'acne', 'hair fall', 'fungal infection'] },
  { match: /ophthalm/i, tags: ['blurred vision', 'cataract', 'glaucoma', 'eye checkup', 'dry eyes'] },
  { match: /ent|otolaryng/i, tags: ['sinusitis', 'ear pain', 'hearing loss', 'tonsillitis', 'vertigo', 'snoring'] },
  { match: /dent/i, tags: ['toothache', 'root canal', 'braces', 'gum care', 'dental cleaning'] },
  { match: /gynecol|obstet|ob\/gyn/i, tags: ['pregnancy', 'maternity', 'PCOS', 'IVF', 'fertility', 'menopause'] },
  { match: /general|internal|family/i, tags: ['fever', 'fatigue', 'preventive checkup', 'diabetes', 'hypertension', 'infections'] },
];

function enrichAdultWithTaxonomy(doc) {
  if (!doc) return doc;
  const domainObj = matchAdultDomainForSpecialization(doc.specialization);
  const specText = String(doc.specialization || '');
  const matchedEntry = ADULT_SPECIALTY_SUBTAGS.find((entry) => entry.match.test(specText));
  const inheritedTags = matchedEntry ? matchedEntry.tags : (domainObj?.subTags || []);
  const subTags = Array.from(
    new Set([
      ...(Array.isArray(doc.subTags) ? doc.subTags : []),
      ...inheritedTags,
    ])
  );
  return {
    ...doc,
    category: doc.category || domainObj?.category || 'Internal Medicine',
    domainId: doc.domainId || domainObj?.id || 'internal_medicine',
    domain: doc.domain || domainObj?.label || 'Internal Medicine',
    specialty: doc.specialty || doc.specialization,
    subTags,
  };
}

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
    subTags: (doctor.subTags || []).map(normalizeText).join(' '),
    focus: `${normalizeText(doctor.clinicalFocus)} ${normalizeText(doctor.domain)} ${normalizeText(doctor.category)}`,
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
    if (fields.subTags.includes(token)) {
      totalScore += 6;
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
    if (fields.focus.includes(token)) {
      totalScore += 4;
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
      const list = Array.isArray(res) ? res : res?.doctors || [];
      return list.map(enrichAdultWithTaxonomy);
    }
    const list = await storageService.getItem(STORAGE_KEYS.DOCTORS, []);
    return Array.isArray(list) ? list.map(enrichAdultWithTaxonomy) : [];
  },

  async getHospitals() {
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.HOSPITALS);
      return Array.isArray(res) ? res : res?.hospitals || [];
    }
    const list = await storageService.getItem(STORAGE_KEYS.HOSPITALS, []);
    return Array.isArray(list) ? list : [];
  },

  async getPediatricDoctors() {
    const basePediatric = buildPediatricDoctors();
    if (!isRemoteEnabled()) return basePediatric;
    try {
      const pedRes = await apiRequest(API_ENDPOINTS.CHILDCARE_DOCTORS);
      const pedList = Array.isArray(pedRes?.doctors) ? pedRes.doctors : [];
      if (pedList.length > 0) {
        return pedList;
      }
    } catch {
      // Fallback cleanly to local catalog if endpoint/table not yet seeded
    }
    try {
      const res = await apiRequest(API_ENDPOINTS.DOCTORS);
      const remoteList = Array.isArray(res) ? res : res?.doctors || [];
      const remotePediatric = remoteList.filter((d) =>
        /pediat|neonat|child/i.test(`${d.specialization || ''} ${(d.subSpecialties || []).join(' ')}`)
      );
      const merged = [...basePediatric];
      remotePediatric.forEach((doc) => {
        if (!merged.some((p) => p.id === doc.id)) {
          merged.push({
            ...doc,
            isChildcare: true,
            category: doc.category || 'Pediatrics',
            domainId: doc.domainId || 'primary_age',
            domain: doc.domain || 'Primary & Age-Specific Pediatrics',
            subTags: Array.isArray(doc.subTags) ? doc.subTags : [],
            ageBands: doc.ageBands || ['0-1y', '1-3y', '3-6y', '6-14y'],
          });
        }
      });
      return merged;
    } catch {
      return basePediatric;
    }
  },

  async getPediatricHospitals() {
    if (isRemoteEnabled()) {
      try {
        const res = await apiRequest(API_ENDPOINTS.CHILDCARE_HOSPITALS);
        if (Array.isArray(res?.hospitals) && res.hospitals.length > 0) {
          return res.hospitals;
        }
      } catch {
        // Safe local fallback
      }
    }
    return buildPediatricHospitals();
  },

  async getDoctorById(doctorId) {
    if (!doctorId) return null;
    if (String(doctorId).startsWith('doc_ped_')) {
      const pedDoctors = await this.getPediatricDoctors();
      const pedMatch = pedDoctors.find((d) => d.id === doctorId);
      if (pedMatch) return pedMatch;
    }
    if (isRemoteEnabled()) {
      const res = await apiRequest(API_ENDPOINTS.DOCTOR_DETAIL(doctorId));
      const doc = res?.doctor || res || null;
      return doc ? enrichAdultWithTaxonomy(doc) : null;
    }
    const doctors = await this.getDoctors();
    return doctors.find((d) => d.id === doctorId) || getFallbackDoctorById(doctorId) || null;
  },

  async getAvailableSlotsForDoctor(doctorId, dateStr, consultationType = 'All') {
    if (isRemoteEnabled() && !String(doctorId || '').startsWith('doc_ped_')) {
      const qs = new URLSearchParams({ date: dateStr, consultationType }).toString();
      const res = await apiRequest(`${API_ENDPOINTS.DOCTOR_AVAILABILITY(doctorId)}?${qs}`);
      const rawList = Array.isArray(res?.slots)
        ? res.slots
        : Array.isArray(res?.availableSlots)
          ? res.availableSlots
          : Array.isArray(res)
            ? res
            : [];
      return rawList
        .map((entry) => {
          const time = typeof entry === 'string' ? entry : entry?.time;
          if (!time) return null;
          const booked = typeof entry === 'object' && Boolean(entry?.booked);
          const available =
            typeof entry === 'object'
              ? entry.available !== false && !booked
              : true;
          return {
            time,
            label: formatTime12h(time),
            available,
            booked,
          };
        })
        .filter(Boolean);
    }
    const [doctor, appointments, childcareAppointments] = await Promise.all([
      this.getDoctorById(doctorId),
      storageService.getItem(STORAGE_KEYS.APPOINTMENTS, []),
      storageService.getItem(STORAGE_KEYS.CHILDCARE_APPOINTMENTS, []),
    ]);
    if (!doctor) return [];
    const combinedAppts = [
      ...(Array.isArray(appointments) ? appointments : []),
      ...(Array.isArray(childcareAppointments) ? childcareAppointments : []),
    ];
    const bookedSet = buildBookedSet(combinedAppts);
    return computeSlotsForDate(doctor, dateStr, consultationType, bookedSet);
  },

  async searchPediatricDoctors({
    query = '',
    location = '',
    ageBand = 'all',
    domainId = 'All',
    consultationType = 'All',
    specialization = 'All',
    availability = 'Any',
    maxFee = null,
    minRating = null,
    maxDistanceKm = null,
    sortBy = 'relevance',
    userCoordinates = null,
  } = {}) {
    const [doctors, appointments, childcareAppointments] = await Promise.all([
      this.getPediatricDoctors(),
      storageService.getItem(STORAGE_KEYS.APPOINTMENTS, []),
      storageService.getItem(STORAGE_KEYS.CHILDCARE_APPOINTMENTS, []),
    ]);

    const bookedSet = buildBookedSet([
      ...(Array.isArray(appointments) ? appointments : []),
      ...(Array.isArray(childcareAppointments) ? childcareAppointments : []),
    ]);
    const queryTokens = normalizeText(query)
      .split(/\s+/)
      .filter((t) => t.length > 0);
    const locationFilter = normalizeText(location);

    const enriched = doctors
      .map((doc) => {
        if (ageBand && ageBand !== 'all') {
          const bands = Array.isArray(doc.ageBands) ? doc.ageBands : ['0-1y', '1-3y', '3-6y', '6-14y'];
          if (!bands.includes(ageBand)) return null;
        }

        if (domainId && domainId !== 'All' && doc.domainId !== domainId) {
          return null;
        }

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

  async getPediatricFilterMetadata() {
    const doctors = await this.getPediatricDoctors();
    const specializations = Array.from(
      new Set(doctors.map((d) => d.specialization).filter(Boolean))
    ).sort();
    const locations = Array.from(
      new Set(doctors.map((d) => d.area || d.city).filter(Boolean))
    ).sort();
    const domains = PEDIATRIC_DOMAINS.map((dom) => ({
      id: dom.id,
      label: dom.label,
      fullLabel: dom.fullLabel,
      shortDesc: dom.shortDesc,
      count: doctors.filter((d) => d.domainId === dom.id).length,
    }));
    return { specializations, locations, domains };
  },

  async getPediatricSearchSuggestions(query = '') {
    const q = normalizeText(query);
    const doctors = await this.getPediatricDoctors();
    const seen = new Set();
    const suggestions = [];

    const pushSuggestion = (label, category, searchValue) => {
      const key = `${category}|${normalizeText(label)}`;
      if (seen.has(key)) return;
      seen.add(key);
      suggestions.push({ label, category, searchValue: searchValue || label });
    };

    PEDIATRIC_DOMAINS.forEach((dom) => {
      if (!q || normalizeText(dom.label).includes(q) || normalizeText(dom.fullLabel).includes(q)) {
        pushSuggestion(dom.label, 'Pediatric Domain', dom.label);
      }
    });

    doctors.forEach((doc) => {
      if (!q || normalizeText(doc.fullName).includes(q)) {
        pushSuggestion(doc.fullName, 'Pediatric Doctor', doc.fullName);
      }
      if (!q || normalizeText(doc.specialization).includes(q)) {
        pushSuggestion(doc.specialization, 'Pediatric Field', doc.specialization);
      }
      (doc.subTags || []).forEach((tag) => {
        if (!q || normalizeText(tag).includes(q)) {
          pushSuggestion(tag, 'Symptom / Triage', tag);
        }
      });
      (doc.diseasesTreated || []).forEach((disease) => {
        if (!q || normalizeText(disease).includes(q)) {
          pushSuggestion(disease, 'Child Condition', disease);
        }
      });
      (doc.symptomsHandled || []).forEach((symptom) => {
        if (!q || normalizeText(symptom).includes(q)) {
          pushSuggestion(symptom, 'Child Symptom', symptom);
        }
      });
      if (!q || normalizeText(doc.hospitalName).includes(q)) {
        pushSuggestion(doc.hospitalName, 'Children’s Hospital', doc.hospitalName);
      }
    });

    return suggestions.slice(0, 12);
  },

  async searchDoctors({
    query = '',
    location = '',
    domainId = 'All',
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
      const list = (Array.isArray(res) ? res : res?.doctors || []).map(enrichAdultWithTaxonomy);
      return domainId && domainId !== 'All'
        ? list.filter((doc) => doc.domainId === domainId)
        : list;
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
        if (domainId && domainId !== 'All' && doc.domainId !== domainId) {
          return null;
        }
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

    ADULT_MEDICAL_DOMAINS.forEach((dom) => {
      if (!q || normalizeText(dom.label).includes(q)) {
        pushSuggestion(dom.label, 'Medical Domain', dom.label);
      }
      if (q) {
        dom.deepSubspecialties.forEach((sub) => {
          if (normalizeText(sub).includes(q)) {
            pushSuggestion(sub, 'Subspecialty', dom.label);
          }
        });
      }
    });

    doctors.forEach((doc) => {
      if (!q || normalizeText(doc.fullName).includes(q)) {
        pushSuggestion(doc.fullName, 'Doctor', doc.fullName);
      }
      if (!q || normalizeText(doc.specialization).includes(q)) {
        pushSuggestion(doc.specialization, 'Specialization', doc.specialization);
      }
      (doc.subTags || []).forEach((tag) => {
        if (!q || normalizeText(tag).includes(q)) {
          pushSuggestion(tag, 'Symptom / Triage', tag);
        }
      });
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

    return suggestions.slice(0, 12);
  },

  async getFilterMetadata() {
    const doctors = await this.getDoctors();
    const specializations = Array.from(
      new Set(doctors.map((d) => d.specialization).filter(Boolean))
    ).sort();
    const locations = Array.from(
      new Set(doctors.map((d) => d.area || d.city).filter(Boolean))
    ).sort();
    const domains = ADULT_MEDICAL_DOMAINS.map((dom) => ({
      id: dom.id,
      label: dom.label,
      fullLabel: dom.label,
      coreSpecialties: dom.coreSpecialties,
      deepSubspecialties: dom.deepSubspecialties,
      count: doctors.filter((d) => d.domainId === dom.id).length,
    }));
    return { specializations, locations, domains };
  },

  async getRecentSearches() {
    if (isRemoteEnabled() && getAuthToken()) {
      try {
        const res = await apiRequest(API_ENDPOINTS.RECENT_SEARCHES);
        return Array.isArray(res?.searches) ? res.searches : [];
      } catch {
        // Fallback to local
      }
    }
    const list = await storageService.getItem(STORAGE_KEYS.RECENT_SEARCHES, []);
    return Array.isArray(list) ? list : [];
  },

  async addRecentSearch(term) {
    const trimmed = String(term || '').trim();
    if (!trimmed) return this.getRecentSearches();
    if (isRemoteEnabled() && getAuthToken()) {
      try {
        const res = await apiRequest(API_ENDPOINTS.RECENT_SEARCHES, {
          method: 'POST',
          body: JSON.stringify({ query: trimmed, scope: 'doctors' }),
        });
        return Array.isArray(res?.searches) ? res.searches : [];
      } catch {
        // Fallback to local
      }
    }
    const existing = await this.getRecentSearches();
    const filtered = existing.filter((item) => item.toLowerCase() !== trimmed.toLowerCase());
    const next = [trimmed, ...filtered].slice(0, MAX_RECENT_SEARCHES);
    await storageService.setItem(STORAGE_KEYS.RECENT_SEARCHES, next);
    return next;
  },

  async removeRecentSearch(term) {
    if (isRemoteEnabled() && getAuthToken()) {
      try {
        const res = await apiRequest(API_ENDPOINTS.RECENT_SEARCH_ITEM(term), {
          method: 'DELETE',
        });
        return Array.isArray(res?.searches) ? res.searches : [];
      } catch {
        // Fallback to local
      }
    }
    const existing = await this.getRecentSearches();
    const next = existing.filter((item) => item !== term);
    await storageService.setItem(STORAGE_KEYS.RECENT_SEARCHES, next);
    return next;
  },

  async clearRecentSearches() {
    if (isRemoteEnabled() && getAuthToken()) {
      try {
        await apiRequest(API_ENDPOINTS.RECENT_SEARCHES, { method: 'DELETE' });
        return [];
      } catch {
        // Fallback to local
      }
    }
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
