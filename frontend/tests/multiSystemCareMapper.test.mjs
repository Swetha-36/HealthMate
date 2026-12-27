import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MEDICAL_SYSTEMS_CATALOG,
  MULTI_SYSTEM_DOCTORS_FALLBACK,
  MULTI_SYSTEM_HOSPITALS_FALLBACK,
  GUIDED_CARE_GOALS,
  DEMO_DOCTOR_LOGINS,
  detectEmergencyRedFlag,
  formatConsultFee,
  getAllSystemRoles,
  getRolesForSystem,
  getFallbackDoctorById,
  getFallbackHospitalById,
  searchCareDirectoryLocal,
} from '../src/features/medicalSystems/medicalSystemsCatalog.js';
import {
  SERVICE_CATEGORIES,
  filterServiceCategories,
  findDirectServiceShortcut,
} from '../src/constants/servicesConfig.js';

test('8-system medical taxonomy & statutory councils are complete with 34 nested roles', () => {
  const keys = MEDICAL_SYSTEMS_CATALOG.map((s) => s.key);
  assert.deepEqual(keys, [
    'allopathy',
    'ayurveda',
    'homeopathy',
    'unani',
    'siddha',
    'naturopathy',
    'dental',
    'physiotherapy',
  ]);
  const allRoles = getAllSystemRoles();
  assert.equal(allRoles.length, 34);
  assert.equal(getRolesForSystem('ayurveda').length, 5);
  assert.equal(getRolesForSystem('dental').length, 5);
  assert.equal(getRolesForSystem('physiotherapy').length, 4);

  const councilsByKey = Object.fromEntries(
    MEDICAL_SYSTEMS_CATALOG.map((s) => [s.key, s.councilName])
  );
  assert.match(councilsByKey.allopathy, /NMC/);
  assert.match(councilsByKey.ayurveda, /NCISM/);
  assert.match(councilsByKey.homeopathy, /NCH/);
  assert.match(councilsByKey.unani, /NCISM/);
  assert.match(councilsByKey.siddha, /NCISM/);
  assert.match(councilsByKey.dental, /DCI/);
  assert.match(councilsByKey.physiotherapy, /NCAHP/);
  assert.equal(GUIDED_CARE_GOALS.length, 8);
  assert.equal(DEMO_DOCTOR_LOGINS.length, 8);
});

test('non-Allopathy systems carry respectful scope & Emergency SOS disclaimers', () => {
  for (const sys of MEDICAL_SYSTEMS_CATALOG) {
    if (sys.key === 'allopathy') {
      assert.equal(sys.emergencyCapable, true);
    } else {
      assert.equal(sys.emergencyCapable, false);
      assert.match(sys.scopeDisclaimer, /Emergency SOS/i);
      assert.match(sys.scopeDisclaimer, /Allopathy ER/i);
    }
  }
});

test('symptom-to-system mapping resolves specialized Indian care paths cleanly', () => {
  const cases = [
    ['panchakarma', 'ayurveda'],
    ['root canal', 'dental'],
    ['slip disc', 'physiotherapy'],
    ['cupping', 'unani'],
    ['varmam', 'siddha'],
    ['insomnia', 'naturopathy'],
    ['eczema', 'homeopathy'],
  ];

  for (const [query, expectedSystem] of cases) {
    const res = searchCareDirectoryLocal({ q: query });
    assert.equal(res.emergencyAlert.triggered, false);
    assert.ok(
      res.matchedSystems.some((s) => s.key === expectedSystem) ||
        res.doctors.some((d) => d.medicalSystemKey === expectedSystem),
      `Expected "${query}" to surface system "${expectedSystem}"`
    );
    assert.ok(res.doctors.length > 0, `Expected doctors for "${query}"`);
    assert.ok(res.nearestHospitals.length > 0, `Expected hospitals for "${query}"`);
  }
});

test('cascading role filter supports full role_key and short suffix', () => {
  const full = searchCareDirectoryLocal({ system: 'dental', role: 'dental_endodontist' });
  const short = searchCareDirectoryLocal({ system: 'dental', role: 'endodontist' });
  assert.equal(full.doctors.length, 1);
  assert.equal(full.doctors[0].id, 'doc_den_arjun');
  assert.deepEqual(
    short.doctors.map((d) => d.id),
    full.doctors.map((d) => d.id)
  );
});

test('emergency red-flag keywords trigger Vital Pink alert & Allopathy-only ER hospitals', () => {
  for (const kw of ['chest pain', 'stroke', 'severe bleeding', 'shortness of breath']) {
    const alert = detectEmergencyRedFlag(kw);
    assert.equal(alert.triggered, true, `Expected red flag for "${kw}"`);
    assert.equal(alert.recommendedAction, 'EmergencySos');

    const res = searchCareDirectoryLocal({ q: kw });
    assert.equal(res.emergencyAlert.triggered, true);
    assert.ok(res.nearestHospitals.length > 0);
    for (const h of res.nearestHospitals) {
      assert.equal(h.emergencyAvailable, true);
      assert.ok(h.supportedSystems.includes('allopathy'));
    }
  }
});

test('combined toggles filter by availability, video mode, language, integrated hospitals, and sort', () => {
  const res = searchCareDirectoryLocal({
    availableToday: true,
    consultationMode: 'video',
    language: 'Telugu',
    integratedOnly: true,
    sort: 'nearest',
  });
  assert.ok(res.doctors.length > 0);
  for (const d of res.doctors) {
    assert.notEqual(d.currentStatus, 'Off Duty');
    assert.ok(d.consultationTypes.includes('Video'));
    assert.ok(d.languages.includes('Telugu'));
  }
  for (const h of res.nearestHospitals) {
    assert.ok(h.supportedSystems.length >= 2);
  }
  for (let i = 1; i < res.nearestHospitals.length; i += 1) {
    assert.ok(
      (res.nearestHospitals[i - 1].distanceKm ?? 0) <= (res.nearestHospitals[i].distanceKm ?? 0)
    );
  }
});

test('currency formatting and fallback profile/hospital hydration work offline', () => {
  assert.equal(formatConsultFee(750, 'INR'), '₹750');
  assert.equal(formatConsultFee(120, 'USD'), '$120');
  assert.equal(MULTI_SYSTEM_DOCTORS_FALLBACK.length, 16);
  assert.equal(MULTI_SYSTEM_HOSPITALS_FALLBACK.length, 4);

  const ayuDoc = getFallbackDoctorById('doc_ayu_raghavendra');
  assert.ok(ayuDoc);
  assert.equal(ayuDoc.medicalSystemKey, 'ayurveda');
  assert.ok(Array.isArray(ayuDoc.slotTemplate) && ayuDoc.slotTemplate.length > 0);

  const integrated = getFallbackHospitalById('hosp_apollo_jubilee_integrated');
  assert.ok(integrated);
  assert.ok(integrated.supportedSystems.includes('dental'));
  assert.ok(integrated.doctors.length >= 5);
});

test('servicesConfig routes multi-system keywords directly to filtered Appointments discovery', () => {
  const medicalCare = SERVICE_CATEGORIES.find((c) => c.id === 'medical-care');
  const expectedShortcuts = [
    ['ayurveda', 'ayurveda'],
    ['panchakarma', 'ayurveda'],
    ['homeopathy', 'homeopathy'],
    ['unani', 'unani'],
    ['siddha', 'siddha'],
    ['naturopathy', 'naturopathy'],
    ['dental', 'dental'],
    ['root canal', 'dental'],
    ['physiotherapy', 'physiotherapy'],
    ['slip disc', 'physiotherapy'],
  ];

  for (const [term, sysKey] of expectedShortcuts) {
    assert.ok(
      filterServiceCategories(term).some((c) => c.id === 'medical-care'),
      `Expected "${term}" to match Medical Care`
    );
    const shortcut = findDirectServiceShortcut(term, medicalCare);
    assert.equal(shortcut?.route, 'Appointments');
    assert.equal(shortcut?.params?.medicalSystemKey, sysKey);
  }
});
