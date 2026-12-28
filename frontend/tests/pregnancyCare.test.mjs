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
        'export const Platform = { OS: "android" }; export const Linking = { openURL: async () => true }; export const Alert = { alert: () => {} }; export const Dimensions = { get: () => ({ width: 390, height: 844 }) }; export const NativeModules = {};',
      '@react-native-async-storage/async-storage':
        'const s = globalThis.__HM_PREG_STORE__; export default { getItem: async (k) => (s.has(k) ? s.get(k) : null), setItem: async (k, v) => { s.set(k, String(v)); }, removeItem: async (k) => { s.delete(k); }, clear: async () => { s.clear(); } };',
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

globalThis.__HM_PREG_STORE__ = memStore;

const {
  RED_FLAG_REASONS,
  WEEKLY_MILESTONES_42,
} = await import('../src/constants/pregnancyClinicalData.js');
const {
  buildWeekGuidance,
  computeLiveWeek,
  evaluatePregnancySymptoms,
  isFemaleGender,
  isMaleGender,
  syncPregnancyDates,
} = await import('../src/utils/pregnancyEngine.js');
const { pregnancyService } = await import('../src/services/pregnancyService.js');
const { setRuntimeBackendConfig } = await import('../src/services/apiClient.js');

hooks.deregister();

test('Gender gate strictly allows female profiles and blocks male/unset profiles', () => {
  assert.equal(isFemaleGender('Female'), true);
  assert.equal(isFemaleGender(' woman '), true);
  assert.equal(isFemaleGender('F'), true);
  assert.equal(isFemaleGender('Male'), false);
  assert.equal(isFemaleGender(''), false);
  assert.equal(isFemaleGender(null), false);
  assert.equal(isMaleGender('Male'), true);
  assert.equal(isMaleGender('m'), true);
  assert.equal(isMaleGender('Female'), false);
});

test('Naegele Rule sync, live week advancement, and all 42 weeks clinical milestones', () => {
  const today = new Date(Date.UTC(2026, 11, 26));
  const byWeek = syncPregnancyDates({ currentWeek: 20, today });
  assert.equal(byWeek.currentWeek, 20);
  assert.equal(byWeek.trimester, 2);

  const lmpMs = Date.parse(`${byWeek.lmpDate}T00:00:00Z`);
  const eddMs = Date.parse(`${byWeek.eddDate}T00:00:00Z`);
  assert.equal(Math.round((eddMs - lmpMs) / 86400000), 280);

  const byLmp = syncPregnancyDates({ lmpDate: byWeek.lmpDate, today });
  assert.equal(byLmp.currentWeek, 20);

  const byEdd = syncPregnancyDates({ eddDate: byWeek.eddDate, today });
  assert.equal(byEdd.currentWeek, 20);

  const advanced = computeLiveWeek(10, '2026-12-12T00:00:00Z', null, today);
  assert.equal(advanced.currentWeek, 12);

  // Every week 1..42 populated
  for (let w = 1; w <= 42; w += 1) {
    const entry = WEEKLY_MILESTONES_42[w];
    assert.ok(entry?.size && entry.size.length > 0, `Week ${w} missing size`);
    assert.ok(entry?.milestone && entry.milestone.length > 10, `Week ${w} missing milestone`);
    assert.ok(entry?.maternal && entry.maternal.length > 10, `Week ${w} missing maternal change`);
  }

  const g8 = buildWeekGuidance(8);
  assert.equal(g8.leftSideSleepActive, false);
  assert.equal(g8.kickCounterUnlocked, false);
  assert.equal(g8.childbirthReadinessUnlocked, false);

  const g28 = buildWeekGuidance(28, { rhStatus: 'Negative', isHighRisk: true });
  assert.equal(g28.leftSideSleepActive, true);
  assert.equal(g28.kickCounterUnlocked, true);
  assert.equal(g28.childbirthReadinessUnlocked, false);
  assert.ok(g28.highRiskReminder);
  assert.equal(g28.supplements.vaccinations.find((v) => v.code === 'anti_d').highlight, true);

  const g36 = buildWeekGuidance(36);
  assert.equal(g36.childbirthReadinessUnlocked, true);
});

test('Deterministic 3-tier symptom triage escalates GREEN, AMBER, and all RED signs accurately', () => {
  assert.equal(evaluatePregnancySymptoms(['mild_nausea', 'mild_fatigue'], 'Mild', 9).triageLevel, 'GREEN');
  assert.equal(evaluatePregnancySymptoms(['painful_urination'], 'Mild', 18).triageLevel, 'AMBER');
  assert.equal(evaluatePregnancySymptoms(['palms_soles_itching'], 'Mild', 29).triageLevel, 'AMBER');
  assert.equal(evaluatePregnancySymptoms(['mild_fatigue'], 'Severe', 14).triageLevel, 'AMBER');

  for (const code of Object.keys(RED_FLAG_REASONS)) {
    const out = evaluatePregnancySymptoms([code], 'Mild', 32);
    assert.equal(out.triageLevel, 'RED', `Expected RED for ${code}`);
    assert.ok(out.matchedFlags.includes(code));
  }
});

test('pregnancyService LOCAL AsyncStorage round-trip preserves history on deactivation', async () => {
  memStore.clear();
  setRuntimeBackendConfig({ enabled: false });

  const initial = await pregnancyService.getProfile();
  assert.equal(initial.isActive, false);

  const active = await pregnancyService.saveProfile({
    isActive: true,
    currentWeek: 20,
    rhStatus: 'Negative',
    isHighRisk: false,
  });
  assert.equal(active.isActive, true);
  assert.equal(active.currentWeek, 20);

  const updated = await pregnancyService.updateWeek(32);
  assert.equal(updated.currentWeek, 32);

  await pregnancyService.toggleSupplement({ date: '2026-12-26', supplementCode: 'iron_folate', taken: true });
  const supps = await pregnancyService.getSupplements('2026-12-26');
  assert.ok(supps.some((s) => s.supplementCode === 'iron_folate' && s.taken));

  await pregnancyService.toggleVisit({
    visitCode: 'visit_anomaly',
    completed: true,
    visitDate: '2026-11-20',
    notes: 'All clear',
  });
  const visits = await pregnancyService.getVisits();
  assert.ok(visits.some((v) => v.visitCode === 'visit_anomaly' && v.completed));

  const redLog = await pregnancyService.logSymptoms({
    gestationalWeek: 32,
    symptoms: ['severe_headache', 'vision_changes'],
    severity: 'Severe',
  });
  assert.equal(redLog.triageLevel, 'RED');

  await pregnancyService.saveKickSession({
    gestationalWeek: 32,
    kickCount: 10,
    durationSeconds: 1200,
  });
  const kicks = await pregnancyService.getKickSessions();
  assert.equal(kicks.length, 1);

  const deactivated = await pregnancyService.saveProfile({ isActive: false });
  assert.equal(deactivated.isActive, false);
  assert.equal((await pregnancyService.getVisits()).length, 1);
  assert.equal((await pregnancyService.getSymptoms()).length, 1);
  assert.equal((await pregnancyService.getKickSessions()).length, 1);
});
