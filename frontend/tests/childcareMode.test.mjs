import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const memStore = new Map();
const hooks = registerHooks({
  resolve(name, context, next) {
    const stubs = {
      'react-native':
        'export const Platform = { OS: "android" }; export const Linking = { openURL: async () => true }; export const Vibration = { vibrate: () => {}, cancel: () => {} }; export const Alert = { alert: () => {} }; export const Dimensions = { get: () => ({ width: 390, height: 844 }) }; export const NativeModules = {};',
      '@react-native-async-storage/async-storage':
        'const s = globalThis.__HM_CC_STORE__; export default { getItem: async (k) => (s.has(k) ? s.get(k) : null), setItem: async (k, v) => { s.set(k, String(v)); }, removeItem: async (k) => { s.delete(k); }, clear: async () => { s.clear(); } };',
      'expo-notifications':
        'export const setNotificationHandler = () => {}; export const getPermissionsAsync = async () => ({ status: "denied", canAskAgain: true }); export const requestPermissionsAsync = async () => ({ status: "denied", canAskAgain: false }); export const setNotificationChannelAsync = async () => {}; export const scheduleNotificationAsync = async () => "n1"; export const cancelScheduledNotificationAsync = async () => {};',
      'expo-location':
        'export const getForegroundPermissionsAsync = async () => ({ status: "denied" }); export const requestForegroundPermissionsAsync = async () => ({ status: "denied" }); export const getCurrentPositionAsync = async () => { throw new Error("GPS unavailable"); };',
    };
    if (stubs[name]) {
      return {
        url: 'data:text/javascript,' + encodeURIComponent(stubs[name]),
        shortCircuit: true,
      };
    }
    if (name.startsWith('.') && context?.parentURL?.startsWith('file:')) {
      const candidate = path.resolve(path.dirname(fileURLToPath(context.parentURL)), name);
      if (!fs.existsSync(candidate) && fs.existsSync(`${candidate}.js`)) {
        return {
          url: pathToFileURL(`${candidate}.js`).href,
          shortCircuit: true,
        };
      }
    }
    return next(name, context);
  },
});

globalThis.__HM_CC_STORE__ = memStore;

const {
  ADULT_MEDICAL_DOMAINS,
  PEDIATRIC_DOMAINS,
  PEDIATRIC_TAXONOMY,
  findPediatricTaxonomyEntry,
  matchAdultDomainForSpecialization,
} = await import('../src/constants/medicalTaxonomy.js');
const {
  CHILDCARE_AGE_BANDS,
  CHILDCARE_OTC_MEDICATIONS,
  CHILDHOOD_VACCINES_0_TO_3,
  PEDIATRIC_PROBLEMS,
  PEDIATRIC_SPECIALTIES,
  VACCINE_AGE_MILESTONES,
  filterChildhoodVaccines,
  filterPediatricOtcMeds,
} = await import('../src/constants/childcareData.js');
const { doctorService } = await import('../src/services/doctorService.js');
const { hospitalService } = await import('../src/services/hospitalService.js');
const { appointmentService } = await import('../src/services/appointmentService.js');
const { authSessionService } = await import('../src/services/authSessionService.js');
const { STORAGE_KEYS, storageService } = await import('../src/services/storageService.js');
const { setRuntimeBackendConfig } = await import('../src/services/apiClient.js');

hooks.deregister();

test('3-tier pediatric taxonomy, all 39 specialties, domains, and subTag triage work accurately', async () => {
  setRuntimeBackendConfig({ enabled: false });

  // 1. Hierarchical 3-tier Pediatric Taxonomy structure (5 Domains, 39 Specialties)
  assert.equal(PEDIATRIC_DOMAINS.length, 5);
  assert.equal(PEDIATRIC_TAXONOMY.length, 39);
  assert.equal(PEDIATRIC_SPECIALTIES.length, 39);

  const doctors = await doctorService.getPediatricDoctors();
  assert.ok(doctors.length >= 39);

  const domainIdSet = new Set(PEDIATRIC_DOMAINS.map((d) => d.id));
  for (const spec of PEDIATRIC_SPECIALTIES) {
    assert.ok(domainIdSet.has(spec.domainId), `Unknown domainId on ${spec.specialization}`);
    assert.ok(spec.subTags?.length >= 2, `Missing subTags on ${spec.specialization}`);
    const match = doctors.find((d) => d.specialization === spec.specialization);
    assert.ok(match, `Missing pediatric doctor for specialty "${spec.specialization}"`);
    assert.equal(match.category, 'Pediatrics');
    assert.equal(match.domainId, spec.domainId);
    assert.ok(findPediatricTaxonomyEntry(spec.specialization));
  }

  // Every navigable child problem must resolve to a canonical specialty and bookable doctor
  const specSet = new Set(PEDIATRIC_SPECIALTIES.map((s) => s.specialization));
  for (const prob of PEDIATRIC_PROBLEMS) {
    assert.ok(
      specSet.has(prob.specialization),
      `Problem "${prob.title}" points to non-canonical specialty "${prob.specialization}"`,
    );
  }

  assert.deepEqual(
    CHILDCARE_AGE_BANDS.map((b) => b.key),
    ['all', '0-1y', '1-3y', '3-6y', '6-14y'],
  );

  // Domain-level metadata & filtering
  const pedMeta = await doctorService.getPediatricFilterMetadata();
  assert.equal(pedMeta.domains.length, 5);
  assert.equal(pedMeta.specializations.length, 39);
  for (const dom of PEDIATRIC_DOMAINS) {
    const domDoctors = await doctorService.searchPediatricDoctors({ domainId: dom.id });
    assert.ok(domDoctors.length > 0, `No pediatric doctors returned for domain "${dom.id}"`);
    assert.ok(domDoctors.every((d) => d.domainId === dom.id));
  }

  // Layman symptom & subTags triage search across pediatric super-specialties
  const holeMatches = await doctorService.searchPediatricDoctors({ query: 'hole in heart' });
  assert.ok(holeMatches.some((d) => d.specialization === 'Pediatric Cardiology'));

  const blueBabyMatches = await doctorService.searchPediatricDoctors({ query: 'blue baby' });
  assert.ok(blueBabyMatches.some((d) => d.specialization === 'Pediatric Cardiology'));

  const entMatches = await doctorService.searchPediatricDoctors({ query: 'ear pain' });
  assert.ok(entMatches.some((d) => d.specialization === 'Pediatric Otolaryngology (ENT)'));

  const newbornMatches = await doctorService.searchPediatricDoctors({ ageBand: '0-1y', query: 'jaundice' });
  assert.ok(newbornMatches.some((d) => d.specialization === 'Neonatology & Perinatology'));

  const autismMatches = await doctorService.searchPediatricDoctors({ query: 'autism' });
  assert.ok(autismMatches.some((d) => d.specialization === 'Developmental-Behavioral Pediatrics'));

  const cleftMatches = await doctorService.searchPediatricDoctors({ query: 'cleft lip' });
  assert.ok(cleftMatches.some((d) => d.specialization === 'Pediatric Plastic & Craniofacial Surgery'));

  const diabetesMatches = await doctorService.searchPediatricDoctors({ query: 'type 1 diabetes' });
  assert.ok(diabetesMatches.some((d) => d.specialization === 'Pediatric Endocrinology & Diabetes'));

  const clubfootMatches = await doctorService.searchPediatricDoctors({ query: 'clubfoot' });
  assert.ok(clubfootMatches.some((d) => d.specialization === 'Pediatric Orthopedic Surgery'));

  const holeSuggestions = await doctorService.getPediatricSearchSuggestions('hole in');
  assert.ok(holeSuggestions.some((s) => s.label === 'hole in heart' && s.category === 'Symptom / Triage'));

  // Doctor profile + slot computation works for pediatric doctors even when REMOTE mode is enabled
  setRuntimeBackendConfig({ enabled: true });
  const doc = await doctorService.getDoctorById('doc_ped_aarav_mehta');
  assert.equal(doc?.specialization, 'General Pediatrics');
  assert.equal(doc?.domainId, 'primary_age');
  const slots = await doctorService.getAvailableSlotsForDoctor('doc_ped_aarav_mehta', '2027-03-10', 'In-Person');
  assert.ok(Array.isArray(slots) && slots.length > 0);
  setRuntimeBackendConfig({ enabled: false });
});

test('Adult & universal 7 medical domains classify specializations and enrich subTag search', async () => {
  memStore.clear();
  setRuntimeBackendConfig({ enabled: false });

  assert.equal(ADULT_MEDICAL_DOMAINS.length, 7);
  assert.equal(matchAdultDomainForSpecialization('General Physician').id, 'internal_medicine');
  assert.equal(matchAdultDomainForSpecialization('Orthopedic Surgery').id, 'surgical_specialties');
  assert.equal(matchAdultDomainForSpecialization('Obstetrics & Gynecology').id, 'womens_health');
  assert.equal(matchAdultDomainForSpecialization('Neurologist').id, 'neuro_mental_health');
  assert.equal(matchAdultDomainForSpecialization('Dermatologist').id, 'sensory_skin_oral');
  assert.equal(matchAdultDomainForSpecialization('Radiology').id, 'diagnostic_support');
  assert.equal(matchAdultDomainForSpecialization('Emergency Medicine').id, 'acute_cross_cutting');

  await storageService.setItem(STORAGE_KEYS.DOCTORS, [
    {
      id: 'doc_adult_cardio_test',
      fullName: 'Dr. Test Cardio',
      specialization: 'Cardiologist',
      hospitalName: 'Heart Institute',
      city: 'Austin',
      area: 'Downtown',
      consultationTypes: ['In-Person', 'Video'],
      inPersonFee: 90,
      videoFee: 70,
      rating: 4.9,
      experienceYears: 14,
      availableDays: [0, 1, 2, 3, 4, 5, 6],
      availableSlots: ['09:00', '10:00'],
    },
    {
      id: 'doc_adult_neuro_test',
      fullName: 'Dr. Test Neuro',
      specialization: 'Neurologist',
      hospitalName: 'Neuro Center',
      city: 'Austin',
      area: 'Midtown',
      consultationTypes: ['In-Person', 'Video'],
      inPersonFee: 110,
      videoFee: 85,
      rating: 4.8,
      experienceYears: 12,
      availableDays: [0, 1, 2, 3, 4, 5, 6],
      availableSlots: ['11:00', '14:00'],
    },
  ]);

  const meta = await doctorService.getFilterMetadata();
  assert.equal(meta.domains.length, 7);

  const neuroOnly = await doctorService.searchDoctors({ domainId: 'neuro_mental_health' });
  assert.equal(neuroOnly.length, 1);
  assert.equal(neuroOnly[0].id, 'doc_adult_neuro_test');
  assert.equal(neuroOnly[0].domain, 'Neurosciences & Mental Health');

  const migraineMatches = await doctorService.searchDoctors({ query: 'migraine' });
  assert.ok(migraineMatches.some((d) => d.id === 'doc_adult_neuro_test'));

  const adultSuggestions = await doctorService.getSearchSuggestions('IVF');
  assert.ok(adultSuggestions.some((s) => s.category === 'Subspecialty'));
});

test('Pediatric hospitals resolve with NICU, PICU, and Pediatric ER metadata', async () => {
  const hospitals = await hospitalService.searchPediatricHospitals({ facilityCode: 'nicu' });
  assert.ok(hospitals.length >= 2);
  const first = await hospitalService.getHospitalById(hospitals[0].id);
  assert.equal(first?.isChildcare, true);
  assert.ok(first?.doctors?.length >= 1);
});

test('No-prescription OTC emergency medications and 0-3y vaccination guide enforce safety & coverage', () => {
  const specNames = new Set(PEDIATRIC_SPECIALTIES.map((s) => s.specialization));
  for (const med of CHILDCARE_OTC_MEDICATIONS) {
    assert.equal(med.prescriptionRequired, false);
    assert.ok(med.ageRule && med.ageRule.length > 5);
    assert.ok(med.avoidWhen && med.avoidWhen.length > 10);
    assert.ok(specNames.has(med.recommendedSpecialty), `Unknown specialty on OTC med ${med.id}`);
  }
  assert.ok(filterPediatricOtcMeds(CHILDCARE_OTC_MEDICATIONS, { category: 'Fever & Pain' }).length >= 2);
  assert.ok(filterPediatricOtcMeds(CHILDCARE_OTC_MEDICATIONS, { query: 'saline' }).length >= 1);

  const milestoneKeys = VACCINE_AGE_MILESTONES.map((m) => m.key).filter((k) => k !== 'all');
  for (const key of milestoneKeys) {
    assert.ok(
      CHILDHOOD_VACCINES_0_TO_3.some((v) => v.milestoneKey === key),
      `Missing 0-3y vaccine coverage for milestone "${key}"`,
    );
  }
  for (const vac of CHILDHOOD_VACCINES_0_TO_3) {
    assert.ok(Array.isArray(vac.diseasesPrevented) && vac.diseasesPrevented.length >= 1);
    assert.ok(vac.whyRequired && vac.whyRequired.length > 20);
  }
  assert.ok(filterChildhoodVaccines(CHILDHOOD_VACCINES_0_TO_3, { query: 'Polio' }).length >= 3);
  assert.ok(filterChildhoodVaccines(CHILDHOOD_VACCINES_0_TO_3, { query: 'Measles' }).length >= 2);
  assert.ok(filterChildhoodVaccines(CHILDHOOD_VACCINES_0_TO_3, { query: 'Tuberculosis' }).length >= 1);
});

test('Pediatric appointments book, reschedule, and cancel cleanly in local mode', async () => {
  memStore.clear();
  setRuntimeBackendConfig({ enabled: false });
  await authSessionService.setPatientSession({ userId: 'patient_primary', displayName: 'Eleanor Vance' });

  const doc = await doctorService.getDoctorById('doc_ped_aarav_mehta');
  const booked = await appointmentService.bookAppointment({
    doctorId: doc.id,
    doctorName: doc.fullName,
    specialty: doc.specialization,
    hospitalId: doc.hospitalId,
    hospitalName: doc.hospitalName,
    hospitalAddress: doc.hospitalAddress,
    consultationType: 'In-Person',
    date: '2027-03-10',
    time: '09:30',
    reason: 'Child fever & 9-month vaccination review',
    fee: doc.inPersonFee,
    currency: doc.currency,
  });
  assert.equal(booked.status, 'Upcoming');
  assert.equal(booked.doctorId, 'doc_ped_aarav_mehta');

  const rescheduled = await appointmentService.rescheduleAppointment(booked.id, {
    date: '2027-03-11',
    time: '10:30',
  });
  assert.equal(rescheduled.date, '2027-03-11');

  const cancelled = await appointmentService.cancelAppointment(booked.id, 'Rescheduled privately');
  assert.equal(cancelled.status, 'Cancelled');
});
