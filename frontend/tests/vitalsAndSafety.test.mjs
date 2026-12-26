import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const memStore = new Map();
const hooks = registerHooks({
  resolve(name, context, next) {
    const stubs = {
      'react-native':
        'export const Platform = { OS: "android", select: (o) => o.android ?? o.default }; export const Linking = { openURL: async () => true }; export const Alert = { alert: () => {} }; export const Dimensions = { get: () => ({ width: 390, height: 844 }) }; export const NativeModules = {};',
      '@react-native-async-storage/async-storage':
        'const s = globalThis.__HM_VITALS_STORE__; export default { getItem: async (k) => (s.has(k) ? s.get(k) : null), setItem: async (k, v) => { s.set(k, String(v)); }, removeItem: async (k) => { s.delete(k); }, clear: async () => { s.clear(); } };',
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

globalThis.__HM_VITALS_STORE__ = memStore;

const {
  PREGNANCY_BP_WARNING,
  classifyVital,
  computeVitalsSummary,
  validateVitalInput,
} = await import('../src/utils/vitalsEngine.js');
const { vitalsService } = await import('../src/services/vitalsService.js');
const { setRuntimeBackendConfig } = await import('../src/services/apiClient.js');
const { evaluateMedicationSafety } = await import('../src/utils/drugSafetyEngine.js');
const {
  darkLargeTheme,
  darkTheme,
  lightLargeTheme,
  lightTheme,
} = await import('../src/constants/theme.js');

hooks.deregister();

test('vitalsEngine classifies all 5 metrics, boundaries, and pregnancy BP preeclampsia alert', () => {
  assert.equal(classifyVital({ metricType: 'BP', valuePrimary: 118, valueSecondary: 76 }).statusLevel, 'GREEN');
  assert.equal(classifyVital({ metricType: 'BP', valuePrimary: 124, valueSecondary: 78 }).statusLevel, 'AMBER');
  assert.equal(classifyVital({ metricType: 'BP', valuePrimary: 135, valueSecondary: 78 }).statusLevel, 'AMBER');
  assert.equal(classifyVital({ metricType: 'BP', valuePrimary: 142, valueSecondary: 92 }).statusLevel, 'RED');
  assert.equal(
    classifyVital({ metricType: 'BP', valuePrimary: 142, valueSecondary: 92, isPregnant: true }).pregnancyWarning,
    PREGNANCY_BP_WARNING
  );
  assert.equal(classifyVital({ metricType: 'BP', valuePrimary: 185, valueSecondary: 122 }).statusLabel, 'Crisis');

  assert.equal(classifyVital({ metricType: 'GLUCOSE', valuePrimary: 64, context: 'Fasting' }).statusLevel, 'RED');
  assert.equal(classifyVital({ metricType: 'GLUCOSE', valuePrimary: 95, context: 'Fasting' }).statusLevel, 'GREEN');
  assert.equal(classifyVital({ metricType: 'GLUCOSE', valuePrimary: 110, context: 'Fasting' }).statusLevel, 'AMBER');
  assert.equal(classifyVital({ metricType: 'GLUCOSE', valuePrimary: 130, context: 'Fasting' }).statusLevel, 'RED');
  assert.equal(classifyVital({ metricType: 'GLUCOSE', valuePrimary: 132, context: 'Post-Meal' }).statusLevel, 'GREEN');
  assert.equal(classifyVital({ metricType: 'GLUCOSE', valuePrimary: 180, context: 'Post-Meal' }).statusLevel, 'AMBER');
  assert.equal(classifyVital({ metricType: 'GLUCOSE', valuePrimary: 210, context: 'Random' }).statusLevel, 'RED');

  assert.equal(classifyVital({ metricType: 'HEART_RATE', valuePrimary: 72 }).statusLevel, 'GREEN');
  assert.equal(classifyVital({ metricType: 'HEART_RATE', valuePrimary: 55 }).statusLevel, 'AMBER');
  assert.equal(classifyVital({ metricType: 'HEART_RATE', valuePrimary: 46 }).statusLevel, 'RED');

  assert.equal(classifyVital({ metricType: 'SPO2', valuePrimary: 98 }).statusLevel, 'GREEN');
  assert.equal(classifyVital({ metricType: 'SPO2', valuePrimary: 93 }).statusLevel, 'AMBER');
  assert.equal(classifyVital({ metricType: 'SPO2', valuePrimary: 90 }).statusLevel, 'RED');

  assert.equal(classifyVital({ metricType: 'WEIGHT', valuePrimary: 66.4 }).statusLevel, 'INFO');

  assert.match(validateVitalInput({ metricType: 'BP', valuePrimary: 110, valueSecondary: 120 }), /lower than/i);
  assert.equal(validateVitalInput({ metricType: 'BP', valuePrimary: 118, valueSecondary: 76 }), null);

  const summary = computeVitalsSummary([
    { metricType: 'WEIGHT', valuePrimary: 65.9, statusLevel: 'INFO' },
    { metricType: 'WEIGHT', valuePrimary: 66.4, statusLevel: 'INFO' },
  ]);
  assert.equal(summary.summary.weightDeltaKg, -0.5);
});

test('vitalsService seeds 14-day demo data and supports LOCAL CRUD round-trip', async () => {
  setRuntimeBackendConfig({ enabled: false });
  memStore.clear();

  const initial = await vitalsService.getVitals({ days: 30 });
  assert.ok(initial.readings.length >= 10);
  assert.ok(initial.latestByMetric.BP);
  assert.ok(initial.latestByMetric.GLUCOSE);

  const created = await vitalsService.logVital({
    metricType: 'BP',
    valuePrimary: 146,
    valueSecondary: 94,
    isPregnant: true,
    notes: 'Test reading',
  });
  assert.equal(created.alert.statusLevel, 'RED');
  assert.equal(created.alert.pregnancyWarning, PREGNANCY_BP_WARNING);

  const afterDel = await vitalsService.deleteVital(created.reading.id);
  assert.equal(afterDel.deleted, true);
});

test('drugSafetyEngine detects allergies, sulfa cross-check, pregnancy contraindications, and spacing rules', () => {
  // Penicillin allergy -> Amoxicillin RED
  const penAlert = evaluateMedicationSafety({
    candidateName: 'Amoxicillin 500 mg',
    allergiesText: 'Penicillin, Sulfa drugs',
  });
  assert.equal(penAlert.level, 'RED');
  assert.ok(penAlert.alerts.some((a) => a.code === 'allergy_penicillins'));

  // Sulfa cross-check -> Glimepiride AMBER
  const sulfaCross = evaluateMedicationSafety({
    candidateName: 'Glimepiride 2 mg',
    allergiesText: 'Sulfa drugs',
  });
  assert.equal(sulfaCross.level, 'AMBER');
  assert.ok(sulfaCross.alerts.some((a) => a.code === 'cross_sulfonamides'));

  // NSAID + Pregnancy -> RED
  const pregNsaid = evaluateMedicationSafety({
    candidateName: 'Ibuprofen 400 mg',
    isPregnant: true,
  });
  assert.equal(pregNsaid.level, 'RED');
  assert.ok(pregNsaid.alerts.some((a) => a.code.startsWith('preg_contra_')));

  // Iron + Calcium within 2h -> AMBER; separated by 4h -> SAFE
  const ironClose = evaluateMedicationSafety({
    candidateName: 'Ferrous Sulfate (Iron)',
    candidateTimings: ['13:00'],
    activeMedicines: [{ id: 'm1', name: 'Calcium Citrate + D3', status: 'Active', timings: ['14:00'] }],
  });
  assert.equal(ironClose.level, 'AMBER');
  assert.ok(ironClose.alerts.some((a) => a.code === 'iron_calcium_gap'));

  const ironApart = evaluateMedicationSafety({
    candidateName: 'Ferrous Sulfate (Iron)',
    candidateTimings: ['13:00'],
    activeMedicines: [{ id: 'm1', name: 'Calcium Citrate + D3', status: 'Active', timings: ['20:30'] }],
  });
  assert.equal(ironApart.level, 'SAFE');

  // NSAID + Lisinopril -> AMBER
  const aceNsaid = evaluateMedicationSafety({
    candidateName: 'Ibuprofen 200 mg',
    activeMedicines: [{ id: 'm2', name: 'Lisinopril', status: 'Active', timings: ['08:30'] }],
  });
  assert.equal(aceNsaid.level, 'AMBER');
  assert.ok(aceNsaid.alerts.some((a) => a.code === 'nsaid_ace_arb'));

  // Anticoagulant + NSAID -> RED
  const bleed = evaluateMedicationSafety({
    candidateName: 'Ibuprofen 400 mg',
    activeMedicines: [{ id: 'm3', name: 'Warfarin 5 mg', status: 'Active', timings: ['18:00'] }],
  });
  assert.equal(bleed.level, 'RED');
  assert.ok(bleed.alerts.some((a) => a.code === 'anticoag_nsaid_bleed'));

  // Thyroid + Calcium within 4h -> AMBER
  const thyroidGap = evaluateMedicationSafety({
    candidateName: 'Calcium 500 mg',
    candidateTimings: ['09:00'],
    activeMedicines: [{ id: 'm4', name: 'Levothyroxine 50 mcg', category: 'Thyroid', status: 'Active', timings: ['07:00'] }],
  });
  assert.equal(thyroidGap.level, 'AMBER');
  assert.ok(thyroidGap.alerts.some((a) => a.code === 'thyroid_mineral_gap'));

  // Safe medicine
  const safe = evaluateMedicationSafety({
    candidateName: 'Omega-3 Fish Oil',
    allergiesText: 'Penicillin, Sulfa drugs',
    activeMedicines: [{ id: 'm2', name: 'Lisinopril', status: 'Active', timings: ['08:30'] }],
  });
  assert.equal(safe.level, 'SAFE');
  assert.equal(safe.alerts.length, 0);
});

test('theme exports all 4 precompiled variants with ~1.14x large-text scaling', () => {
  assert.equal(lightTheme.dark, false);
  assert.equal(lightTheme.largeText, false);
  assert.equal(darkTheme.dark, true);
  assert.equal(darkTheme.largeText, false);
  assert.equal(lightLargeTheme.dark, false);
  assert.equal(lightLargeTheme.largeText, true);
  assert.equal(darkLargeTheme.dark, true);
  assert.equal(darkLargeTheme.largeText, true);

  assert.equal(lightLargeTheme.TYPOGRAPHY.body.fontSize, Math.round(lightTheme.TYPOGRAPHY.body.fontSize * 1.14));
  assert.equal(darkLargeTheme.TYPOGRAPHY.h1.fontSize, Math.round(darkTheme.TYPOGRAPHY.h1.fontSize * 1.14));
  assert.equal(lightLargeTheme.TYPOGRAPHY.metricValue.fontSize, Math.round(lightTheme.TYPOGRAPHY.metricValue.fontSize * 1.14));
  assert.equal(darkLargeTheme.COLORS.background, darkTheme.COLORS.background);
  assert.equal(lightLargeTheme.COLORS.background, lightTheme.COLORS.background);
});
