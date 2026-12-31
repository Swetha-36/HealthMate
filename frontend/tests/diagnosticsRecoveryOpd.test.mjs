import assert from 'node:assert/strict';
import module from 'node:module';
import test from 'node:test';

const memStore = new Map();
const asyncStorageStub = `
  const store = globalThis.__HM_DIAG_TEST_STORE__;
  export default {
    async getItem(k) { return store.has(k) ? store.get(k) : null; },
    async setItem(k, v) { store.set(k, v); },
    async removeItem(k) { store.delete(k); },
    async multiRemove(keys) { keys.forEach((k) => store.delete(k)); },
  };
`;
globalThis.__HM_DIAG_TEST_STORE__ = memStore;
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

const { DIAGNOSTIC_LABS, HOME_COLLECTION_TESTS, buildPlainLanguageLabExplanation } = await import(
  '../src/features/diagnostics/diagnosticsCatalog.js'
);
const { diagnosticsService } = await import('../src/features/diagnostics/diagnosticsService.js');
const { recoveryService } = await import('../src/features/recovery/recoveryService.js');
const { computeQueueMetrics, opdQueueService } = await import('../src/features/opdQueue/opdQueueService.js');
const { STORAGE_KEYS, storageService } = await import('../src/services/storageService.js');
const { MEDMINI_ACTIONS, generateMedminiReply, selectAuthorizedSnapshot } = await import(
  '../src/services/medminiAssistantService.js'
);

test('diagnosticsService LOCAL round-trip syncs report to Health Records once and explains safely', async () => {
  memStore.clear();
  const created = await diagnosticsService.createBooking({
    patientName: 'Eleanor Vance',
    labId: DIAGNOSTIC_LABS[0].id,
    bookingType: 'home_collection',
    scheduledDate: '2026-12-27',
    slotTime: '07:30 AM',
    tests: [HOME_COLLECTION_TESTS[0], HOME_COLLECTION_TESTS[2]],
  });
  let curr = created;
  for (let i = 0; i < 4; i += 1) {
    curr = await diagnosticsService.advanceStatus(created.id);
  }
  assert.equal(curr.status, 'report_ready');
  assert.equal(curr.reportSynced, true);
  assert.ok(curr.reportRecordId);

  await diagnosticsService.advanceStatus(created.id);
  const docs = await storageService.getItem(STORAGE_KEYS.DOCUMENTS, []);
  assert.equal(docs.length, 1);
  assert.equal(docs[0].category, 'Lab Report');

  const explanation = buildPlainLanguageLabExplanation(curr.reportSummary);
  assert.match(explanation, /HbA1c/);
  assert.match(explanation, /Educational summary only/i);
});

test('recoveryService and opdQueueService LOCAL workflows update progress and departure ETAs', async () => {
  memStore.clear();
  const plan = await recoveryService.createPlan({
    patientName: 'Dad',
    templateKey: 'post_surgery',
    title: 'Knee Replacement Recovery',
    dischargeDate: '2026-12-26',
  });
  assert.equal(plan.completedCount, 0);
  const updated = await recoveryService.toggleItem(plan.id, plan.checklist[0].id, true);
  assert.equal(updated.completedCount, 1);
  assert.ok(updated.completionPercent > 0);

  const appt = { id: 'appt_q1', doctorName: 'Dr. Ananya Rao', hospitalName: 'Apollo Jubilee' };
  const q0 = await opdQueueService.getQueue(appt);
  assert.equal(q0.tokensAhead, 6);
  const q1 = await opdQueueService.advanceQueue(appt);
  assert.equal(q1.currentToken, 19);
  assert.equal(q1.tokensAhead, 5);
  const turn = computeQueueMetrics({ ...q1, currentToken: 24, patientToken: 24 });
  assert.equal(turn.queueStatus, 'your_turn');
});

test('Medmini routes diagnostics, lab explanation, recovery checklist, and OPD queue intents safely', async () => {
  const snapshot = selectAuthorizedSnapshot({
    session: { signedIn: true },
    authSession: { authenticated: true, role: 'patient', userId: 'u1' },
    profile: { fullName: 'Eleanor Vance' },
    diagnosticBookings: [
      {
        bookingCode: 'HM-LAB-5190',
        labName: 'Vijaya Diagnostic Centre',
        status: 'report_ready',
        reportSummary: [{ name: 'HbA1c', value: '6.1', unit: '%', refRange: '< 5.7', flag: 'borderline' }],
      },
    ],
    activeRecoveryPlan: {
      title: 'Cardiac Discharge Care',
      status: 'active',
      completedCount: 2,
      totalCount: 6,
      checklist: [{ title: 'Order discharge meds', completed: false }],
    },
  });

  const labReply = await generateMedminiReply({ query: 'book my blood test', snapshot });
  assert.equal(labReply.action?.type, MEDMINI_ACTIONS.OPEN_DIAGNOSTICS);

  const expReply = await generateMedminiReply({ query: 'explain my lab report', snapshot });
  assert.match(expReply.text, /Educational summary only/i);
  assert.match(expReply.text, /HbA1c/);

  const recReply = await generateMedminiReply({ query: 'what is pending after discharge', snapshot });
  assert.equal(recReply.action?.type, MEDMINI_ACTIONS.OPEN_RECOVERY_AT_HOME);
  assert.match(recReply.text, /Order discharge meds/);

  const opdReply = await generateMedminiReply({ query: 'what is my opd token', snapshot });
  assert.equal(opdReply.action?.type, MEDMINI_ACTIONS.OPEN_OPD_QUEUE);
});

test('diagnosticsService cancelBooking enforces status guard and Medmini selects requested bookingCode', async () => {
  memStore.clear();
  const b1 = await diagnosticsService.createBooking({
    patientName: 'Eleanor Vance',
    labId: DIAGNOSTIC_LABS[0].id,
    bookingType: 'home_collection',
    scheduledDate: '2026-12-28',
    slotTime: '08:30 AM',
    tests: [HOME_COLLECTION_TESTS[0]],
  });
  const cancelled = await diagnosticsService.cancelBooking(b1.id);
  assert.equal(cancelled.status, 'cancelled');

  const b2 = await diagnosticsService.createBooking({
    patientName: 'Eleanor Vance',
    labId: DIAGNOSTIC_LABS[0].id,
    bookingType: 'home_collection',
    scheduledDate: '2026-12-28',
    slotTime: '10:00 AM',
    tests: [HOME_COLLECTION_TESTS[0]],
  });
  await diagnosticsService.advanceStatus(b2.id); // technician_assigned
  await diagnosticsService.advanceStatus(b2.id); // sample_collected
  await assert.rejects(() => diagnosticsService.cancelBooking(b2.id), /cannot be cancelled/i);

  const snapshot = selectAuthorizedSnapshot({
    session: { signedIn: true },
    authSession: { authenticated: true, role: 'patient', userId: 'u1' },
    profile: { fullName: 'Eleanor Vance' },
    diagnosticBookings: [
      {
        bookingCode: 'HM-LAB-2002',
        labName: 'Lab Two',
        status: 'report_ready',
        reportSummary: [{ name: 'TSH', value: '2.1', unit: 'mIU/L', refRange: '0.4-4.0', flag: 'normal' }],
      },
      {
        bookingCode: 'HM-LAB-1001',
        labName: 'Lab One',
        status: 'report_ready',
        reportSummary: [{ name: 'HbA1c', value: '6.3', unit: '%', refRange: '< 5.7', flag: 'borderline' }],
      },
    ],
  });
  const targeted = await generateMedminiReply({ query: 'Explain my lab report HM-LAB-1001', snapshot });
  assert.match(targeted.text, /HM-LAB-1001/);
  assert.match(targeted.text, /HbA1c/);
});

test('diagnosticsService REMOTE mode never falls back locally and blocks patient self-advance', async () => {
  const { setRuntimeBackendConfig, setAuthToken } = await import('../src/services/apiClient.js');
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error('offline');
  };
  setRuntimeBackendConfig({ enabled: true });
  setAuthToken('fake-tok');
  try {
    await assert.rejects(() => diagnosticsService.getLabs(), /Could not connect|offline|timeout/i);
    await assert.rejects(() => diagnosticsService.advanceStatus('diag_any'), /cannot advance/i);
  } finally {
    globalThis.fetch = origFetch;
    setAuthToken(null);
    setRuntimeBackendConfig({ enabled: false });
  }
});
