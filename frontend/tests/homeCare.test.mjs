import assert from 'node:assert/strict';
import module from 'node:module';
import test from 'node:test';

const memStore = new Map();
const asyncStorageStub = `
  const store = globalThis.__HM_HOMECARE_TEST_STORE__;
  export default {
    async getItem(k) { return store.has(k) ? store.get(k) : null; },
    async setItem(k, v) { store.set(k, v); },
    async removeItem(k) { store.delete(k); },
    async multiRemove(keys) { keys.forEach((k) => store.delete(k)); },
  };
`;
globalThis.__HM_HOMECARE_TEST_STORE__ = memStore;
module.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@react-native-async-storage/async-storage') {
      return { url: 'data:text/javascript,' + encodeURIComponent(asyncStorageStub), shortCircuit: true };
    }
    if (specifier.startsWith('./') || specifier.startsWith('../')) {
      try {
        return nextResolve(specifier, context);
      } catch {
        return nextResolve(`${specifier}.js`, context);
      }
    }
    return nextResolve(specifier, context);
  },
});

const { CARE_PROVIDERS_CATALOG, computeHomeCareEstimate } = await import(
  '../src/features/homeCare/careProvidersCatalog.js'
);
const { homeCareService, isLiveBannerBooking } = await import(
  '../src/features/homeCare/homeCareService.js'
);
const {
  MEDMINI_ACTIONS,
  generateMedminiReply,
  selectAuthorizedSnapshot,
} = await import('../src/services/medminiAssistantService.js');

test('careProvidersCatalog separates clinical vs non-clinical scope and computes estimates', () => {
  assert.equal(CARE_PROVIDERS_CATALOG.length, 8);
  const caretaker = CARE_PROVIDERS_CATALOG.find((p) => p.category === 'elderly_caretaker');
  const nurse = CARE_PROVIDERS_CATALOG.find((p) => p.category === 'home_nurse');
  assert.equal(caretaker.clinicalTier, 'non_clinical');
  assert.match(caretaker.scopeNotice, /does not administer IV/i);
  assert.equal(nurse.clinicalTier, 'clinical');

  const pkg = computeHomeCareEstimate(nurse, 'package_5');
  assert.equal(pkg.durationLabel, '5-Session Care Package');
  assert.equal(pkg.totalInr, Math.round(nurse.hourlyRateInr * 5 * 0.9));
});

test('homeCareService LOCAL round-trip supports filters, OTP check, milestones, and replacement', async () => {
  memStore.clear();
  const filtered = await homeCareService.getProviders({
    category: 'hospital_companion',
    language: 'Telugu',
    gender: 'female',
  });
  assert.equal(filtered.length, 1);

  const created = await homeCareService.createBooking({
    patientName: 'Dad',
    linkedAppointmentId: 'appt_1',
    providerId: filtered[0].id,
    bookingMode: 'per_trip',
    scheduledDate: '2026-12-27',
    startTime: '09:00',
    serviceAddress: 'Jubilee Hills, Hyderabad',
    hospitalName: 'Apollo Gate 2',
  });
  assert.equal(created.status, 'confirmed');
  assert.equal(isLiveBannerBooking(created), false);

  // En route -> live banner turns on
  const enRoute = await homeCareService.simulateNextCareMilestone(created);
  assert.equal(enRoute.status, 'en_route');
  assert.equal(isLiveBannerBooking(enRoute), true);

  // Invalid OTP rejected
  await assert.rejects(
    () =>
      homeCareService.appendLog(created.id, {
        eventType: 'arrived',
        title: 'Arrived',
        transitionStatus: 'in_progress',
        arrivalOtp: created.arrivalOtp === '0000' ? '9999' : '0000',
      }),
    /Invalid 4-digit Arrival Safety OTP/
  );

  // Valid OTP milestone advances to in_progress
  const inProgress = await homeCareService.simulateNextCareMilestone(enRoute);
  assert.equal(inProgress.status, 'in_progress');
  assert.ok(inProgress.checkedInAt);

  // Replacement safeguarding request
  const replaced = await homeCareService.requestReplacement(created.id, {
    reason: 'Running late beyond 20 minutes',
    urgency: 'urgent',
  });
  assert.equal(replaced.status, 'replacement_requested');
  assert.ok(replaced.careLogs.some((l) => l.eventType === 'escalation'));
});

test('Medmini routes caretaker, companion, physio, and arrival-status queries with confirmation CTAs', async () => {
  const snapshot = selectAuthorizedSnapshot({
    session: { signedIn: true },
    authSession: { authenticated: true, role: 'patient', userId: 'u1' },
    profile: { fullName: 'Eleanor Vance' },
    activeCareBooking: {
      bookingCode: 'HM-HC-3912',
      providerName: 'Lakshmi Devi M.',
      patientName: 'Mom',
      category: 'elderly_caretaker',
      status: 'in_progress',
      latestLog: { title: 'Morning medicine reminder completed' },
    },
  });

  const ctReply = await generateMedminiReply({ query: 'find a caretaker for mom tomorrow', snapshot });
  assert.equal(ctReply.action?.type, MEDMINI_ACTIONS.OPEN_HOME_CARE_CARETAKER);

  const compReply = await generateMedminiReply({ query: 'book a hospital companion', snapshot });
  assert.equal(compReply.action?.type, MEDMINI_ACTIONS.OPEN_HOME_CARE_COMPANION);

  const physioReply = await generateMedminiReply({ query: 'book a physiotherapist for dad', snapshot });
  assert.equal(physioReply.action?.type, MEDMINI_ACTIONS.OPEN_HOME_CARE_PHYSIO);

  const arrReply = await generateMedminiReply({ query: 'when is the caretaker arriving', snapshot });
  assert.equal(arrReply.action?.type, MEDMINI_ACTIONS.OPEN_HOME_CARE_LOG);
  assert.match(arrReply.text, /Lakshmi Devi M\./);
});
