import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const memStore = new Map();
const scheduledCalls = [];
const cancelledIds = [];

globalThis.__HM_TEST_STORE__ = memStore;
globalThis.__HM_NOTIF_SCHEDULED__ = scheduledCalls;
globalThis.__HM_NOTIF_CANCELLED__ = cancelledIds;

const hooks = registerHooks({
  resolve(name, context, next) {
    const stubs = {
      'react-native':
        'export const Platform = { OS: "android" }; export const Linking = { openURL: async () => true }; export const Vibration = { vibrate: () => {}, cancel: () => {} }; export const Alert = { alert: () => {} }; export const Dimensions = { get: () => ({ width: 390, height: 844 }) }; export const NativeModules = {};',
      '@react-native-async-storage/async-storage':
        'const s = globalThis.__HM_TEST_STORE__; export default { getItem: async (k) => (s.has(k) ? s.get(k) : null), setItem: async (k, v) => { s.set(k, String(v)); }, removeItem: async (k) => { s.delete(k); }, clear: async () => { s.clear(); } };',
      'expo-notifications':
        'export const AndroidImportance = { MAX: 5, HIGH: 4 }; export const AndroidNotificationVisibility = { PUBLIC: 1 }; export const SchedulableTriggerInputTypes = { TIME_INTERVAL: "timeInterval", CALENDAR: "calendar", DATE: "date" }; export const setNotificationHandler = () => {}; export const getPermissionsAsync = async () => ({ status: "granted", canAskAgain: true }); export const requestPermissionsAsync = async () => ({ status: "granted", canAskAgain: true }); export const setNotificationChannelAsync = async () => {}; export const scheduleNotificationAsync = async (req) => { globalThis.__HM_NOTIF_SCHEDULED__.push(req); return req.identifier || "n1"; }; export const cancelScheduledNotificationAsync = async (id) => { globalThis.__HM_NOTIF_CANCELLED__.push(id); }; export const getAllScheduledNotificationsAsync = async () => [];',
      'expo-file-system':
        'export const documentDirectory = "/tmp/"; export const getInfoAsync = async () => ({ exists: false }); export const Paths = { document: "/tmp" }; export class Directory { constructor(...p) { this.uri = p.join("/"); this.exists = true; } create() {} } export class File { constructor(...p) { this.uri = p.join("/"); this.exists = false; } copy() {} delete() {} }',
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

async function setupLocalMode() {
  memStore.clear();
  scheduledCalls.length = 0;
  cancelledIds.length = 0;
  const { setRuntimeBackendConfig } = await import('../src/services/apiClient.js');
  setRuntimeBackendConfig({ enabled: false });
  const { storageService, STORAGE_KEYS } = await import('../src/services/storageService.js');
  const { medicineReminderService, SNOOZE_INTERVALS, getMealInstructionMeta } = await import(
    '../src/services/medicineReminderService.js'
  );
  const { medicineService } = await import('../src/services/medicineService.js');
  const { toLocalDateString } = await import('../src/utils/dateUtils.js');
  return {
    storageService,
    STORAGE_KEYS,
    medicineReminderService,
    SNOOZE_INTERVALS,
    getMealInstructionMeta,
    medicineService,
    toLocalDateString,
  };
}

test('SNOOZE_INTERVALS and meal instruction icons cover all required options', async () => {
  const { SNOOZE_INTERVALS, getMealInstructionMeta } = await setupLocalMode();
  assert.deepEqual(SNOOZE_INTERVALS, [0, 5, 10, 15, 30, 60]);

  assert.equal(getMealInstructionMeta('Before breakfast').iconKey, 'sunrise');
  assert.equal(getMealInstructionMeta('After breakfast').iconKey, 'sunrise');
  assert.equal(getMealInstructionMeta('Before lunch').iconKey, 'sun');
  assert.equal(getMealInstructionMeta('After lunch').iconKey, 'sun');
  assert.equal(getMealInstructionMeta('Before dinner').iconKey, 'moon');
  assert.equal(getMealInstructionMeta('After dinner').iconKey, 'moon');
  assert.equal(getMealInstructionMeta('With food').iconKey, 'utensils');
  assert.equal(getMealInstructionMeta('Without food').iconKey, 'utensilsCrossed');
  assert.equal(getMealInstructionMeta('No instruction'), null);
});

test('createOrGetReminder preserves medication details and backend notes fallback', async () => {
  const { medicineReminderService, toLocalDateString } = await setupLocalMode();
  const today = toLocalDateString(new Date());

  const rec = await medicineReminderService.createOrGetReminder({
    medicine: {
      id: 'med_para',
      name: 'Paracetamol',
      dosage: '500 mg – 1 Tablet',
      type: 'Tablet',
      foodInstruction: 'After lunch',
      notes: 'Take with a full glass of water.',
    },
    date: today,
    scheduledTime: '13:00',
  });

  assert.equal(rec.medicineName, 'Paracetamol');
  assert.equal(rec.dosage, '500 mg – 1 Tablet');
  assert.equal(rec.foodInstruction, 'After lunch');
  assert.equal(rec.instructions, 'Take with a full glass of water.');
  assert.equal(rec.scheduledTime, '13:00');
  assert.equal(rec.snoozeCount, 0);
  assert.equal(rec.takenAt, null);
});

test('snoozing (0 min then 10 min) persists, increments snoozeCount, and re-triggers cleanly', async () => {
  const {
    storageService,
    STORAGE_KEYS,
    medicineReminderService,
    toLocalDateString,
  } = await setupLocalMode();

  const baseTime = new Date();
  baseTime.setHours(13, 5, 0, 0);
  const today = toLocalDateString(baseTime);

  await storageService.setItem(STORAGE_KEYS.MEDICINES, [
    {
      id: 'med_para',
      name: 'Paracetamol',
      dosage: '500 mg – 1 Tablet',
      type: 'Tablet',
      status: 'Active',
      frequency: 'Once Daily',
      timings: ['13:00'],
      startDate: today,
      endDate: null,
      foodInstruction: 'After lunch',
      instructions: 'Take with water.',
    },
  ]);

  let notified = 0;
  const unsub = medicineReminderService.subscribeReminderChanges(() => {
    notified += 1;
  });

  const due = await medicineReminderService.findDueUntriggeredDoses(baseTime);
  assert.equal(due.length, 1);
  assert.equal(due[0].isOverdue, false);

  // First snooze: 0 min (remind immediately)
  const snoozed0 = await medicineReminderService.snoozeReminder(due[0], 0);
  assert.equal(snoozed0.status, 'Snoozed');
  assert.equal(snoozed0.snoozeMinutes, 0);
  assert.equal(snoozed0.snoozeCount, 1);
  assert.ok(snoozed0.snoozedUntilAt);
  assert.ok(notified >= 1);

  const immediateReq = scheduledCalls.at(-1);
  assert.equal(immediateReq.content.data.isSnooze, true);
  assert.equal(immediateReq.content.data.snoozeMinutes, 0);
  assert.equal(immediateReq.content.data.foodInstruction, 'After lunch');
  assert.equal(immediateReq.content.data.instructions, 'Take with water.');
  assert.equal(immediateReq.trigger.seconds, 2);

  // Before target time passes -> does not re-trigger yet
  const tooEarly = new Date(new Date(snoozed0.snoozedUntilAt).getTime() - 100);
  assert.equal((await medicineReminderService.findDueUntriggeredDoses(tooEarly)).length, 0);

  // Once 0-min snooze elapses -> re-triggers with original details preserved
  const afterImmediate = new Date(new Date(snoozed0.snoozedUntilAt).getTime() + 50);
  const retriggered = await medicineReminderService.findDueUntriggeredDoses(afterImmediate);
  assert.equal(retriggered.length, 1);
  assert.equal(retriggered[0].isSnooze, true);
  assert.equal(retriggered[0].medicineName, 'Paracetamol');
  assert.equal(retriggered[0].instructions, 'Take with water.');

  // Second snooze: 10 min
  const snoozed10 = await medicineReminderService.snoozeReminder(retriggered[0], 10);
  assert.equal(snoozed10.status, 'Snoozed');
  assert.equal(snoozed10.snoozeMinutes, 10);
  assert.equal(snoozed10.snoozeCount, 2);
  assert.equal(scheduledCalls.at(-1).trigger.seconds, 600);
  assert.ok(cancelledIds.includes(`med_snooze__med_para__${today}__13:00`));

  // Simulate elapsed 10 min -> still re-triggers!
  const after10 = new Date(new Date(snoozed10.snoozedUntilAt).getTime() + 1000);
  const retriggered2 = await medicineReminderService.findDueUntriggeredDoses(after10);
  assert.equal(retriggered2.length, 1);
  assert.equal(retriggered2[0].snoozeCount, 2);

  unsub();
});

test('markReminderTaken records takenAt, cancels pending snooze, and suppresses repeats', async () => {
  const {
    storageService,
    STORAGE_KEYS,
    medicineReminderService,
    medicineService,
    toLocalDateString,
  } = await setupLocalMode();

  const overdueTime = new Date();
  overdueTime.setHours(14, 0, 0, 0); // 60 min after 13:00 -> overdue
  const today = toLocalDateString(overdueTime);

  await storageService.setItem(STORAGE_KEYS.MEDICINES, [
    {
      id: 'med_amox',
      name: 'Amoxicillin',
      dosage: '250 mg – 1 Capsule',
      type: 'Capsule',
      status: 'Active',
      frequency: 'Once Daily',
      timings: ['13:00'],
      startDate: today,
      endDate: null,
      foodInstruction: 'Before dinner',
      instructions: 'Complete full course.',
    },
  ]);

  const due = await medicineReminderService.findDueUntriggeredDoses(overdueTime);
  assert.equal(due.length, 1);
  assert.equal(due[0].isOverdue, true);

  await medicineReminderService.snoozeReminder(due[0], 15);
  cancelledIds.length = 0;

  const taken = await medicineReminderService.markReminderTaken(due[0]);
  assert.equal(taken.status, 'Taken');
  assert.ok(taken.takenAt);
  assert.equal(taken.snoozedUntilAt, null);
  assert.ok(cancelledIds.includes(`med_snooze__med_amox__${today}__13:00`));

  // Already-taken check returns true & future polls never re-trigger
  assert.equal(await medicineReminderService.isDoseAlreadyTaken('med_amox', today, '13:00'), true);
  const later = new Date(overdueTime.getTime() + 60 * 60 * 1000);
  assert.equal((await medicineReminderService.findDueUntriggeredDoses(later)).length, 0);

  const schedule = await medicineService.getScheduleForDate(today);
  const slot = schedule.find((s) => s.medicineId === 'med_amox');
  assert.equal(slot.status, 'Taken');
});
