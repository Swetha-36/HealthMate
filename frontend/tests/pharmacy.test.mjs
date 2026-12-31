import assert from 'node:assert/strict';
import module from 'node:module';
import test from 'node:test';

const memStore = new Map();
const asyncStorageStub = `
  const store = globalThis.__HM_PHARMACY_TEST_STORE__;
  export default {
    async getItem(k) { return store.has(k) ? store.get(k) : null; },
    async setItem(k, v) { store.set(k, v); },
    async removeItem(k) { store.delete(k); },
    async multiRemove(keys) { keys.forEach((k) => store.delete(k)); },
  };
`;
globalThis.__HM_PHARMACY_TEST_STORE__ = memStore;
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

const {
  PARTNER_PHARMACIES,
  buildRefillSuggestionsLocal,
  computeCartTotals,
  formatInr,
} = await import('../src/features/pharmacy/pharmacyCatalog.js');
const { isActiveOrder, pharmacyService } = await import('../src/features/pharmacy/pharmacyService.js');
const { STORAGE_KEYS, storageService } = await import('../src/services/storageService.js');
const {
  MEDMINI_ACTIONS,
  generateMedminiReply,
  resolveMedminiNavigationAction,
  selectAuthorizedSnapshot,
} = await import('../src/services/medminiAssistantService.js');

test('pharmacyCatalog computes INR totals, free delivery threshold, and recurring discount', () => {
  const partner = PARTNER_PHARMACIES[0];
  const smallTotals = computeCartTotals({
    items: [{ medicineName: 'Dolo 650', packQuantity: 1, unitPriceInr: 34 }],
    partner,
    isRecurring: false,
  });
  assert.equal(smallTotals.deliveryFeeInr, partner.deliveryFeeInr);
  assert.equal(smallTotals.discountInr, 0);

  const bigRecurring = computeCartTotals({
    items: [{ medicineName: 'Atorvastatin', packQuantity: 5, unitPriceInr: 145 }],
    partner,
    isRecurring: true,
  });
  assert.equal(bigRecurring.deliveryFeeInr, 0);
  assert.ok(bigRecurring.discountInr > 0);
  assert.equal(formatInr(500), '₹500');
});

test('pharmacyService LOCAL round-trip enforces Rx gate, advances, auto-restocks once, and saves invoice', async () => {
  memStore.clear();
  await storageService.setItem(STORAGE_KEYS.MEDICINES, [
    {
      id: 'med_met_1',
      name: 'Metformin HCl',
      dosage: '500mg',
      status: 'Active',
      timings: ['08:00', '20:00'],
      pillsRemaining: 4,
      refillThreshold: 5,
    },
  ]);

  const sugg = buildRefillSuggestionsLocal(
    await storageService.getItem(STORAGE_KEYS.MEDICINES, []),
    null
  );
  assert.equal(sugg.totalLowStock, 1);
  assert.equal(sugg.items[0].critical, true);
  assert.equal(sugg.items[0].estimatedDaysLeft, 2);

  // Rx without proof throws
  await assert.rejects(
    () =>
      pharmacyService.createOrder({
        recipientName: 'Eleanor Vance',
        deliveryCity: 'Hyderabad',
        deliveryAddress: 'Road 36, Jubilee Hills',
        recipientPhone: '+91 98480 00101',
        pharmacyId: PARTNER_PHARMACIES[0].id,
        items: [{ medicineId: 'med_met_1', medicineName: 'Metformin HCl', rxRequired: true, packQuantity: 2, unitsPerPack: 15 }],
      }),
    /Prescription verification required/
  );

  // Place valid order
  const order = await pharmacyService.createOrder({
    recipientName: 'Eleanor Vance',
    deliveryCity: 'Hyderabad',
    deliveryAddress: 'Road 36, Jubilee Hills',
    recipientPhone: '+91 98480 00101',
    pharmacyId: PARTNER_PHARMACIES[0].id,
    pharmacistCallbackRequested: true,
    paymentMethod: 'upi',
    items: [{ medicineId: 'med_met_1', medicineName: 'Metformin HCl', rxRequired: true, packQuantity: 2, unitsPerPack: 15 }],
  });
  assert.equal(isActiveOrder(order), true);
  assert.equal(order.status, 'placed');

  // Step to delivered
  let current = order;
  for (let i = 0; i < 4; i += 1) {
    current = await pharmacyService.advanceOrderStatus(order.id);
  }
  assert.equal(current.status, 'delivered');
  assert.equal(isActiveOrder(current), false);
  assert.equal(current.restockedMedicines[0].pillsRemaining, 34);
  assert.ok(current.invoiceRecordId);

  // Double advance does not double-restock
  await pharmacyService.advanceOrderStatus(order.id);
  const medsAfter = await storageService.getItem(STORAGE_KEYS.MEDICINES, []);
  assert.equal(medsAfter[0].pillsRemaining, 34);

  const docsAfter = await storageService.getItem(STORAGE_KEYS.DOCUMENTS, []);
  assert.equal(docsAfter.length, 1);
  assert.equal(docsAfter[0].category, 'Billing & Invoice');
});

test('Medmini handles refill and delivery tracking intents with explicit user confirmation CTA', async () => {
  const snapshot = selectAuthorizedSnapshot({
    session: { signedIn: true },
    authSession: { authenticated: true, role: 'patient', userId: 'u1' },
    profile: { fullName: 'Eleanor Vance' },
    medicines: [
      { id: 'm1', name: 'Metformin HCl', status: 'Active', pillsRemaining: 3, refillThreshold: 5 },
    ],
    activePharmacyOrder: {
      orderNumber: 'HM-RX-8421',
      status: 'out_for_delivery',
      etaMinutes: 18,
      recipientName: 'Eleanor Vance',
      pharmacyName: 'Apollo Pharmacy — Jubilee Hills',
    },
  });

  const refillReply = await generateMedminiReply({
    query: 'order dad’s medicines refill',
    snapshot,
  });
  assert.equal(refillReply.action?.type, MEDMINI_ACTIONS.OPEN_PHARMACY_REFILL);
  assert.match(refillReply.text, /won’t place an order/i);
  assert.match(refillReply.text, /Metformin HCl/);

  const trackReply = await generateMedminiReply({
    query: 'where is my medicine delivery',
    snapshot,
  });
  assert.equal(trackReply.action?.type, MEDMINI_ACTIONS.OPEN_PHARMACY_TRACKING);
  assert.match(trackReply.text, /HM-RX-8421/);
  assert.match(trackReply.text, /18 minutes/);

  const resolved = resolveMedminiNavigationAction(MEDMINI_ACTIONS.OPEN_PHARMACY_REFILL, {
    session: { signedIn: true },
    authSession: { authenticated: true, role: 'patient' },
  });
  assert.equal(resolved.allowed, true);
  assert.equal(resolved.stackScreen, 'Pharmacy');
});

test('pharmacyService REMOTE mode never falls back locally and blocks patient self-advance', async () => {
  const { setRuntimeBackendConfig, setAuthToken } = await import('../src/services/apiClient.js');
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error('offline');
  };
  setRuntimeBackendConfig({ enabled: true });
  setAuthToken('fake-tok');
  try {
    await assert.rejects(() => pharmacyService.getPartnerPharmacies(), /Could not connect|offline|timeout/i);
    await assert.rejects(() => pharmacyService.getRefillSuggestions([]), /Could not connect|offline|timeout/i);
    await assert.rejects(() => pharmacyService.advanceOrderStatus('rxord_any'), /cannot advance/i);
  } finally {
    globalThis.fetch = origFetch;
    setAuthToken(null);
    setRuntimeBackendConfig({ enabled: false });
  }
});
