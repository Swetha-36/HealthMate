import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const memStore = new Map();
globalThis.__HM_TEST_STORE__ = memStore;

const hooks = registerHooks({
  resolve(name, context, next) {
    const stubs = {
      'react-native':
        'export const Platform = { OS: "android" }; export const Linking = { openURL: async () => true }; export const Vibration = { vibrate: () => {}, cancel: () => {} }; export const Alert = { alert: () => {} }; export const Dimensions = { get: () => ({ width: 390, height: 844 }) }; export const NativeModules = {};',
      '@react-native-async-storage/async-storage':
        'const s = globalThis.__HM_TEST_STORE__; export default { getItem: async (k) => (s.has(k) ? s.get(k) : null), setItem: async (k, v) => { s.set(k, String(v)); }, removeItem: async (k) => { s.delete(k); }, clear: async () => { s.clear(); } };',
      'expo-notifications':
        'export const setNotificationHandler = () => {}; export const getPermissionsAsync = async () => ({ status: "denied", canAskAgain: true }); export const requestPermissionsAsync = async () => ({ status: "denied", canAskAgain: false }); export const setNotificationChannelAsync = async () => {}; export const scheduleNotificationAsync = async () => "n1"; export const cancelScheduledNotificationAsync = async () => {};',
      'expo-location':
        'export const getForegroundPermissionsAsync = async () => ({ status: "denied" }); export const requestForegroundPermissionsAsync = async () => ({ status: "denied" }); export const getCurrentPositionAsync = async () => { throw new Error("GPS unavailable"); };',
      'expo-file-system': 'export const documentDirectory = "/tmp/"; export const getInfoAsync = async () => ({ exists: false }); export const Paths = { document: "/tmp" }; export class Directory { constructor(...p) { this.uri = p.join("/"); this.exists = true; } create() {} } export class File { constructor(...p) { this.uri = p.join("/"); this.exists = false; } copy() {} delete() {} }',
      'expo-document-picker': 'export const getDocumentAsync = async () => ({ canceled: true });',
      'expo-image-picker': 'export const launchImageLibraryAsync = async () => ({ canceled: true });',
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

after(() => {
  hooks?.deregister?.();
});

test('Healthcare ecosystem services, blood verification, caretaker workflow, ambulance gating & 5-role admin RBAC', async () => {
  memStore.clear();
  const { setRuntimeBackendConfig } = await import('../src/services/apiClient.js');
  setRuntimeBackendConfig({ enabled: false });

  const { ensureEcosystemSeeded } = await import('../src/services/ecosystemSeedService.js');
  const { healthcareServicesService, SERVICE_CATEGORIES } = await import(
    '../src/services/healthcareServicesService.js'
  );
  const { bloodBankService } = await import('../src/services/bloodBankService.js');
  const { caretakerService, CARETAKER_CATEGORIES } = await import(
    '../src/services/caretakerService.js'
  );
  const { ambulanceBookingService, providerAdminService, ADMIN_ROLE_PERMISSIONS } = await import(
    '../src/services/providerAdminService.js'
  );

  const seeded = await ensureEcosystemSeeded();
  assert.equal(seeded, true);
  assert.equal(SERVICE_CATEGORIES.length, 14);
  assert.equal(CARETAKER_CATEGORIES.filter((c) => c !== 'All').length, 10);

  // 1. Services & prescription gate
  const ivList = await healthcareServicesService.listServices({ category: 'IV Therapy' });
  assert.ok(ivList.length >= 1);
  assert.equal(ivList[0].requiresPrescription, true);
  await assert.rejects(
    healthcareServicesService.bookService({
      serviceId: ivList[0].id,
      scheduledDate: '2026-05-01',
      scheduledTime: '09:00 AM',
      serviceAddress: '420 Oak Ave',
    }),
    /prescription/i
  );
  const svcBook = await healthcareServicesService.bookService({
    serviceId: ivList[0].id,
    scheduledDate: '2026-05-01',
    scheduledTime: '09:00 AM',
    serviceAddress: '420 Oak Ave',
    prescriptionReference: 'RX-9901',
  });
  assert.equal(svcBook.status, 'Requested');

  // 2. Blood search sorting, verified-only inventory & requests
  const bloodRes = await bloodBankService.searchNearbyBlood({
    bloodGroup: 'O+',
    component: 'Packed Red Blood Cells',
    userCoordinates: { latitude: 39.8, longitude: -89.644 },
    radiusKm: 50,
  });
  assert.ok(bloodRes.facilities.length >= 1);
  assert.equal(bloodRes.facilities[0].primaryAvailabilityStatus, 'ConfirmedAvailable');
  assert.ok(bloodRes.clinicalNotice.includes('authorized blood bank'));

  await assert.rejects(
    bloodBankService.updateInventory('bb_heartcare', {
      bloodGroup: 'A-',
      component: 'Whole Blood',
      unitsAvailable: 5,
      availabilityStatus: 'ConfirmedAvailable',
    }),
    /verified blood banks/i
  );

  // Admin verifies bb_heartcare -> then inventory update succeeds
  await providerAdminService.verifyEntity('blood_bank', 'bb_heartcare', 'Verified');
  const updatedBank = await bloodBankService.updateInventory('bb_heartcare', {
    bloodGroup: 'A-',
    component: 'Whole Blood',
    unitsAvailable: 5,
    availabilityStatus: 'ConfirmedAvailable',
  });
  assert.ok(updatedBank.inventory.some((i) => i.bloodGroup === 'A-' && i.unitsAvailable === 5));

  const donor = await bloodBankService.registerDonor({
    displayName: 'Priya N.',
    bloodGroup: 'B+',
    city: 'Springfield',
    approximateArea: 'Eastgate Zone',
  });
  assert.equal(donor.hideExactAddress, true);
  assert.equal(donor.eligibilityStatus, 'PendingAssessment');

  // 3. Caretaker workflow + non-clinical boundary
  const caretakers = await caretakerService.searchCaretakers({ category: 'Elderly Caretakers' });
  assert.ok(caretakers.length >= 1);
  assert.equal(caretakers[0].isClinical, false);

  const cbk = await caretakerService.bookCaretaker({
    caretakerId: caretakers[0].id,
    category: 'Elderly Caretakers',
    arrangement: 'Daily',
    bookingDate: '2026-05-02',
    startTime: '08:00 AM',
    durationLabel: '8 hours',
    serviceAddress: '420 Oak Ave',
  });
  assert.equal(cbk.status, 'Requested');
  const accepted = await caretakerService.performBookingAction(cbk.id, 'accept');
  assert.equal(accepted.status, 'Accepted');
  const checkedIn = await caretakerService.performBookingAction(cbk.id, 'check-in');
  assert.ok(checkedIn.checkedInAt);
  const completed = await caretakerService.performBookingAction(cbk.id, 'check-out');
  assert.equal(completed.status, 'Completed');
  assert.ok(completed.checkedOutAt);

  // 4. Ambulance booking dispatch gating
  const ambBook = await ambulanceBookingService.createBooking({
    ambulanceType: 'ICU Ambulance',
    pickupAddress: '420 Oak Ave',
    destinationAddress: 'St. Jude Hospital',
    scheduledAt: '2026-05-02 10:00 AM',
    contactPhone: '+1-555-0001',
  });
  assert.equal(ambBook.status, 'Requested');
  assert.equal(ambBook.dispatchedConfirmed, false);
  const ambAccepted = await ambulanceBookingService.performAction(ambBook.id, 'accept');
  assert.equal(ambAccepted.status, 'Accepted');
  assert.equal(ambAccepted.dispatchedConfirmed, true);

  // 5. 5-Role Admin RBAC
  assert.equal(Object.keys(ADMIN_ROLE_PERMISSIONS).length, 5);
  const verAdminDash = await providerAdminService.getAdminDashboard({
    adminRole: 'VERIFICATION_ADMIN',
  });
  assert.ok(verAdminDash.verifications);
  assert.equal(verAdminDash.complaints.length, 0);
  const finAdminDash = await providerAdminService.getAdminDashboard({
    adminRole: 'FINANCE_ADMIN',
  });
  assert.equal(finAdminDash.verifications, null);
  assert.ok(finAdminDash.overview.totalRevenue >= 0);

  // 6. MedMini auth recovery: switching from doctor portal and signing back in restores patient authorization
  const { authSessionService } = await import('../src/services/authSessionService.js');
  const { profileService } = await import('../src/services/profileService.js');
  const { selectAuthorizedSnapshot } = await import('../src/services/medminiAssistantService.js');

  await authSessionService.setDoctorSession({ doctorId: 'doc_1', doctorName: 'Dr. Test' });
  const blockedSnap = selectAuthorizedSnapshot({
    session: { signedIn: true },
    authSession: await authSessionService.getSession(),
  });
  assert.equal(blockedSnap.authorized, false);

  const recoveredSession = await profileService.signIn({
    email: 'eleanor.vance@mediconnect.demo',
    password: 'DemoCare@2026',
  });
  const recoveredSnap = selectAuthorizedSnapshot({
    session: recoveredSession,
    authSession: await authSessionService.getSession(),
    profile: { id: 'patient_primary', fullName: 'Eleanor Vance' },
  });
  assert.equal(recoveredSnap.authorized, true);
});


test('Partial local seeding preserves edited records and isolates role routes', async () => {
  const { ensureEcosystemSeeded } = await import('../src/services/ecosystemSeedService.js');
  const { STORAGE_KEYS } = await import('../src/services/storageService.js');
  const { ecosystemRoute } = await import('../src/navigation/ecosystemRoutes.js');
  memStore.clear();
  memStore.set(STORAGE_KEYS.BLOOD_BANKS, '[]');
  memStore.set(STORAGE_KEYS.CARETAKERS, 'unreadable');
  assert.equal(await ensureEcosystemSeeded(), true);
  assert.equal(await ensureEcosystemSeeded(), false);
  assert.equal(memStore.get(STORAGE_KEYS.BLOOD_BANKS), '[]');
  assert.equal(memStore.get(STORAGE_KEYS.CARETAKERS), 'unreadable');
  assert.ok(memStore.has(STORAGE_KEYS.SERVICE_PROVIDERS));
  assert.equal(ecosystemRoute('NURSE'), 'ProviderDashboard');
  assert.equal(ecosystemRoute('blood_bank_staff'), 'BloodBankPortal');
  assert.equal(ecosystemRoute('finance_admin'), 'AdminDashboard');
  assert.equal(ecosystemRoute('patient'), undefined);
  assert.equal(ecosystemRoute('unknown'), undefined);
});
