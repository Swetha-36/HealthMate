import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_ROOT = path.resolve(__dirname, '..');
const BACKEND_ROOT = path.resolve(FRONTEND_ROOT, '..', 'backend');

// Register minimal native module stubs + Metro-style extensionless .js resolution for Node ESM tests
const memStore = new Map();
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

globalThis.__HM_TEST_STORE__ = memStore;

const { setRuntimeBackendConfig, isRemoteEnabled, checkBackendHealth } = await import(
  '../src/services/apiClient.js'
);
const { ensureSeedData } = await import('../src/services/seedService.js');
const { authSessionService } = await import(
  '../src/services/authSessionService.js'
);
const { hospitalService } = await import('../src/services/hospitalService.js');
const { doctorService } = await import('../src/services/doctorService.js');
const { appointmentService } = await import(
  '../src/services/appointmentService.js'
);
const { emergencySosService } = await import(
  '../src/services/emergencySosService.js'
);
const { ambulanceService } = await import(
  '../src/services/ambulanceService.js'
);
const { profileService } = await import('../src/services/profileService.js');
const { medicineService } = await import('../src/services/medicineService.js');
const { documentService } = await import('../src/services/documentService.js');
const { familyService } = await import('../src/services/familyService.js');
const { videoConsultationService } = await import('../src/services/videoConsultationService.js');

hooks.deregister();

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

async function startPythonBackend() {
  const pyExe = path.join(BACKEND_ROOT, '.venv', ...(process.platform === 'win32' ? ['Scripts', 'python.exe'] : ['bin', 'python']));
  if (!fs.existsSync(pyExe)) {
    throw new Error(`Python venv executable not found at ${pyExe}`);
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hm-fe-be-e2e-'));
  const sqliteFile = path.join(tmpDir, 'e2e.sqlite');
  const port = await getFreePort();
  const env = {
    ...process.env,
    ENVIRONMENT: 'development',
    DATABASE_URL: `sqlite:///${sqliteFile.replace(/\\/g, '/')}`,
    HEALTHMATE_DEV_SEED_PASSWORD: 'DemoCare@2026',
  };

  // Run schema create + baseline seed synchronously first
  await new Promise((resolve, reject) => {
    const initProc = spawn(
      pyExe,
      [
        '-c',
        [
          'from app.db.base import Base; import app.models.domain; from app.db.session import engine, SessionLocal; from scripts.seed_and_migrate import seed_baseline_catalog;',
          'Base.metadata.create_all(bind=engine);',
          'db = SessionLocal(); seed_baseline_catalog(db); db.close();',
        ].join(' '),
      ],
      { cwd: BACKEND_ROOT, env, stdio: 'pipe' }
    );
    let stderr = '';
    initProc.stderr.on('data', (d) => { stderr += d.toString(); });
    initProc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`DB init exited ${code}: ${stderr}`));
    });
  });

  const proc = spawn(
    pyExe,
    ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', String(port)],
    { cwd: BACKEND_ROOT, env, stdio: 'pipe' }
  );

  const baseUrl = `http://127.0.0.1:${port}/api/v1`;
  const startedAt = Date.now();
  while (Date.now() - startedAt < 15000) {
    const health = await checkBackendHealth(baseUrl);
    if (health.reachable) break;
    await new Promise((r) => setTimeout(r, 250));
  }

  return {
    baseUrl,
    cleanup: async () => {
      proc.kill();
      await new Promise((r) => setTimeout(r, 300));
      fs.rmSync(tmpDir, { recursive: true, force: true });
    },
  };
}

test('Frontend works independently in LOCAL mode without backend', async () => {
  memStore.clear();
  setRuntimeBackendConfig({ baseUrl: 'http://127.0.0.1:1/api/v1', enabled: false });
  assert.equal(isRemoteEnabled(), false);

  await ensureSeedData();
  const hospitals = await hospitalService.searchHospitals({
    userCoordinates: { latitude: 39.7985, longitude: -89.6442 },
    emergencyOnly: true,
  });
  assert.ok(hospitals.length >= 2);
  assert.equal(hospitals[0].id, 'hosp_st_jude');

  const docs = await doctorService.getDoctors();
  assert.ok(docs.length >= 6);

  // Offline SOS must NEVER claim hospital notified
  const profile = await profileService.getProfile();
  const settings = await profileService.getEmergencyCardSettings();
  const offlineSos = await emergencySosService.triggerSos({
    profile,
    emergencySettings: settings,
    coordinates: { latitude: 39.7985, longitude: -89.6442 },
    emergencyType: 'Cardiac / Chest Pain',
  });
  assert.equal(offlineSos.backendConfirmed, false);
  assert.equal(offlineSos.status, 'SOS_TRIGGERED');
  assert.equal(offlineSos.assignedHospitalId, null);
});

test('Frontend connects to Python FastAPI backend in REMOTE mode end-to-end', async (t) => {
  memStore.clear();
  const server = await startPythonBackend();
  t.after(server.cleanup);

  setRuntimeBackendConfig({ baseUrl: server.baseUrl, enabled: true });
  assert.equal(isRemoteEnabled(), true);

  const health = await checkBackendHealth(server.baseUrl);
  assert.equal(health.reachable, true);
  assert.equal(health.info.backend, 'python-fastapi');

  // 1. Patient login & remote discovery + appointments
  const demoSession = await authSessionService.loginDemoWithBackend();
  assert.equal(demoSession.role, 'patient');
  assert.equal(demoSession.isDemo, true);
  assert.equal((await profileService.getProfile()).email, 'eleanor.vance@mediconnect.demo');
  await authSessionService.logoutFromBackend();

  const patSession = await authSessionService.loginWithBackend({
    email: 'eleanor.vance@mediconnect.demo',
    password: 'DemoCare@2026',
  });
  assert.equal(patSession.role, 'patient');

  const nearbyHospitals = await hospitalService.searchHospitals({
    userCoordinates: { latitude: 39.7985, longitude: -89.6442 },
    emergencyOnly: true,
  });
  assert.equal(nearbyHospitals[0].id, 'hosp_st_jude');

  const remoteDoctors = await doctorService.getDoctors();
  assert.ok(remoteDoctors.some((d) => d.id === 'doc_helena_carter'));

  const booked = await appointmentService.bookAppointment({
    doctorId: 'doc_helena_carter',
    doctorName: 'Dr. Helena Carter',
    hospitalId: 'hosp_st_jude',
    hospitalName: 'St. Jude Regional Medical Center',
    date: '2027-02-10',
    time: '13:00',
    consultationType: 'Video',
    reason: 'Cardiac review',
  });
  assert.equal(booked.status, 'Upcoming');

  // Verify doctor profile unwrap, search, slots, medicine CRUD/doses, docs, family permissions & video metadata
  const docDetail = await doctorService.getDoctorById('doc_helena_carter');
  assert.equal(docDetail.id, 'doc_helena_carter');
  const searchedDocs = await doctorService.searchDoctors({ query: 'Helena' });
  assert.ok(searchedDocs.some((d) => d.id === 'doc_helena_carter'));
  const slots = await doctorService.getAvailableSlotsForDoctor('doc_helena_carter', '2027-02-10', 'Video');
  assert.ok(Array.isArray(slots));

  const addedMed = await medicineService.addMedicine({
    name: 'Atorvastatin',
    category: 'Cholesterol',
    dosage: '20 mg',
    type: 'Tablet',
    frequency: 'Once daily',
    timings: ['21:00'],
    startDate: '2026-12-22',
    foodInstruction: 'After food',
  });
  assert.equal(addedMed.name, 'Atorvastatin');
  assert.ok((await medicineService.getMedicines()).some(m => m.id === addedMed.id));
  assert.equal(typeof (await profileService.getEmergencyCardSettings()).consentGranted, 'boolean');
  await familyService.getFamilySnapshot();
  await medicineService.recordDoseStatus({
    medicineId: addedMed.id,
    medicineName: addedMed.name,
    dosage: addedMed.dosage,
    date: '2026-12-22',
    scheduledTime: '21:00',
    status: 'Taken',
  });
  const remoteIntakes = await medicineService.getIntakeRecords();
  assert.ok(remoteIntakes.some((r) => r.medicineId === addedMed.id && r.status === 'Taken'));

  const addedDoc = await documentService.addDocument({
    title: 'ECG Report',
    category: 'Scan Reports',
    fileAsset: { uri: 'file:///tmp/ecg.pdf', name: 'ecg.pdf', mimeType: 'application/pdf', size: 1024 },
  });
  assert.equal(addedDoc.title, 'ECG Report');
  const remoteDocs = await documentService.getDocuments();
  assert.ok(remoteDocs.some((d) => d.id === addedDoc.id));

  const famAdded = await familyService.addFamilyMember(
    {
      fullName: 'Grace Vance',
      relationship: 'Mother',
      role: 'Caregiver',
      dateOfBirth: '1954-04-12',
      gender: 'Female',
      phone: '+1 (555) 111-2233',
      bloodGroup: 'A+',
      emergencyContactName: 'Eleanor Vance',
      emergencyContactPhone: '+1 (555) 392-4812',
    },
    { viewProfile: true, viewMedicines: true }
  );
  assert.equal(famAdded.member.memberName, 'Grace Vance');
  const snapshot = await familyService.getFamilySnapshot();
  assert.ok(snapshot.members.some(m => m.id === famAdded.member.id));
  const permMap = await familyService.getPermissionsMap();
  assert.equal(permMap[famAdded.member.patientId].viewMedicines, true);

  const vidSess = await videoConsultationService.getOrCreateSession({
    ...booked,
    patientId: patSession.userId,
  });
  assert.equal(vidSess.providerConfigured, false);
  const endedVid = await videoConsultationService.endSession(vidSess.id);
  assert.equal(endedVid.status, 'Ended');

  const rescheduled = await appointmentService.rescheduleAppointment(booked.id, {
    date: '2027-02-11',
    time: '13:00',
  });
  assert.equal(rescheduled.date, '2027-02-11');
  const cancelled = await appointmentService.cancelAppointment(booked.id, 'Testing remote cancel');
  assert.equal(cancelled.status, 'Cancelled');

  // 2. Patient triggers SOS against FastAPI backend
  const profile = await profileService.getProfile();
  const sos = await emergencySosService.triggerSos({
    profile,
    emergencySettings: {
      consentGranted: true,
      includeAllergiesAndConditions: true,
      includeEmergencyContact: true,
      includeInstructions: true,
      accessToken: 'MC-QR-TEST12',
    },
    coordinates: { latitude: 39.7985, longitude: -89.6442 },
    emergencyType: 'Cardiac / Chest Pain',
  });
  assert.equal(sos.backendConfirmed, true);
  assert.equal(sos.status, 'HOSPITAL_NOTIFIED');
  assert.equal(sos.assignedHospitalId, 'hosp_st_jude');

  // 3. Hospital Admin opens consent QR, accepts SOS & dispatches ambulance
  await authSessionService.loginWithBackend({
    email: 'admin@stjude.mediconnect.local',
    password: 'DemoCare@2026',
  });
  const qrSummary = await emergencySosService.openConsentQrSummary(sos.id, sos.emergencyQrToken);
  assert.equal(qrSummary.bloodGroup, 'O+');

  const accepted = await emergencySosService.acceptEmergencyRequest(sos.id, {
    ambulanceId: 'amb_1',
    readinessNotes: 'ER Trauma Bay 2 Ready',
  });
  assert.equal(accepted.status, 'AMBULANCE_ASSIGNED');

  // 4. Ambulance Crew accepts, goes En Route, pushes GPS, arrives
  await authSessionService.loginWithBackend({
    email: 'ambulance101@mediconnect.local',
    password: 'DemoCare@2026',
  });
  const assignments = await ambulanceService.getAssignments();
  const targetAssign = assignments.find((a) => a.emergencyRequestId === sos.id);
  assert.ok(targetAssign);

  await ambulanceService.respondToAssignment(targetAssign.id, 'accept');
  await ambulanceService.updateTripStatus(targetAssign.id, 'En Route');
  const locRes = await ambulanceService.pushLocationUpdate('amb_1', {
    latitude: 39.795,
    longitude: -89.646,
    speedKmh: 50,
  });
  assert.equal(locRes.ok, true);
  assert.ok(locRes.etaMinutes >= 1);

  const track = await emergencySosService.getLiveTracking(sos.id);
  assert.equal(track.status, 'AMBULANCE_EN_ROUTE');
  assert.equal(track.ambulance.coordinates.latitude, 39.795);

  // 5. Registering a brand-new remote patient stores active session state for onboarding completion
  const regSession = await authSessionService.registerWithBackend({
    fullName: 'New Patient',
    email: `patient_${Date.now()}@mediconnect.demo`,
    password: 'StrongPassword@2026',
    role: 'PATIENT',
  });
  assert.equal(regSession.authenticated, true);
  assert.equal(regSession.role, 'patient');
  const persistedSession = await profileService.getSession();
  assert.equal(persistedSession.signedIn, true);
  assert.equal(persistedSession.email, regSession.email);

  setRuntimeBackendConfig({ enabled: false });
});

test('Unreachable backend produces clear connection error instead of raw fetch failed', async () => {
  const closedPort = await getFreePort();
  setRuntimeBackendConfig({ baseUrl: `http://127.0.0.1:${closedPort}/api/v1`, enabled: true });
  await assert.rejects(
    () =>
      authSessionService.registerWithBackend({
        fullName: 'Offline Test',
        email: 'offline@example.com',
        password: 'Password@2026',
        role: 'PATIENT',
      }),
    (err) => {
      assert.equal(err.isNetworkError, true);
      assert.match(err.message, /Could not connect to the HealthMate server/i);
      return true;
    }
  );
  setRuntimeBackendConfig({ enabled: false });
});
