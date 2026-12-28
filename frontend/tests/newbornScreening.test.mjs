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
        'export const Platform = { OS: "android" }; export const Dimensions = { get: () => ({ width: 390, height: 844 }) };',
      '@react-native-async-storage/async-storage':
        'const s = globalThis.__HM_NBS_STORE__; export default { getItem: async (k) => (s.has(k) ? s.get(k) : null), setItem: async (k, v) => { s.set(k, String(v)); }, removeItem: async (k) => { s.delete(k); }, clear: async () => { s.clear(); } };',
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
        return { url: pathToFileURL(`${candidate}.js`).href, shortCircuit: true };
      }
    }
    return next(name, context);
  },
});

globalThis.__HM_NBS_STORE__ = memStore;

const { setRuntimeBackendConfig } = await import('../src/services/apiClient.js');
const {
  NEWBORN_SCREENING_GROUPS,
  STOOL_COLOR_SWATCHES,
} = await import('../src/features/newbornScreening/newbornScreeningCatalog.js');
const {
  buildLocalInitialTestCodes,
  evaluateLocalScreeningResult,
  evaluateLocalStoolCheck,
  newbornScreeningService,
} = await import('../src/features/newbornScreening/newbornScreeningService.js');
const { findGuide, guides } = await import('../src/services/medminiGuides.js');

hooks.deregister();

test('NBS catalog covers all 7 clinical groups and 6 daylight stool swatches', () => {
  assert.equal(NEWBORN_SCREENING_GROUPS.length, 7);
  assert.equal(STOOL_COLOR_SWATCHES.length, 6);
  assert.equal(STOOL_COLOR_SWATCHES.filter((s) => s.isPaleWarning).length, 3);
  assert.equal(STOOL_COLOR_SWATCHES.filter((s) => !s.isPaleWarning).length, 3);
});

test('NBS local mode birth-clock, auto-flagging, G6PD, stool card, and MedMini guides', async () => {
  setRuntimeBackendConfig({ enabled: false });

  // Preterm + LBW auto-schedules ROP, hypoglycemia, sepsis
  const codes = buildLocalInitialTestCodes(32, 1600, ['breech']);
  assert.ok(codes.includes('rop_eye'));
  assert.ok(codes.includes('hypoglycemia_bg'));
  assert.ok(codes.includes('sepsis_panel'));

  // TSH 48 -> SCREEN_POSITIVE_PRIORITY + non-diagnosis disclaimer
  const tsh = evaluateLocalScreeningResult({
    testCode: 'dbs_core_ch_cah_g6pd',
    analyte: 'tsh',
    numericValue: 48,
    collectedAgeHours: 54,
  });
  assert.equal(tsh.status, 'SCREEN_POSITIVE_PRIORITY');
  assert.equal(tsh.recommendedSpecialist, 'Pediatric Endocrinologist');
  assert.ok(tsh.disclaimer.includes('not a final diagnosis'));

  // CCHD 86% -> EMERGENCY_RED_FLAG
  assert.equal(
    evaluateLocalScreeningResult({ testCode: 'cchd_pulse_ox', numericValue: 86 }).status,
    'EMERGENCY_RED_FLAG',
  );

  // CCHD hand–foot diff >3% (96% hand vs 91% foot) -> SCREEN_POSITIVE_PRIORITY
  const cchdDiff = evaluateLocalScreeningResult({
    testCode: 'cchd_pulse_ox',
    numericValue: 96,
    secondaryValue: 91,
  });
  assert.equal(cchdDiff.status, 'SCREEN_POSITIVE_PRIORITY');
  assert.ok(cchdDiff.flagReason.includes('5%'));

  // Early DBS <24h -> BORDERLINE_REPEAT
  assert.equal(
    evaluateLocalScreeningResult({ testCode: 'dbs_expanded_iem', collectedAgeHours: 14 }).status,
    'BORDERLINE_REPEAT',
  );

  // Stool swatch #2 Day 16 -> biliary atresia risk
  const stool = evaluateLocalStoolCheck({
    swatchNumber: 2,
    babyAgeDays: 16,
    jaundicePresent: true,
    darkUrine: false,
  });
  assert.equal(stool.flaggedBiliaryAtresiaRisk, true);
  assert.equal(stool.kasaiWindowRemainingDays, 44);

  // Full local persistence round-trip
  const created = await newbornScreeningService.createProfile({
    babyName: 'Baby Kabir',
    birthDatetime: '2026-12-12T08:00:00Z',
    gestationalWeeks: 33,
    birthWeightGrams: 1700,
    riskFlags: ['breech'],
  });
  assert.ok(created.records.some((r) => r.testCode === 'rop_eye'));

  // updateProfile links pediatrician & hospital
  const linked = await newbornScreeningService.updateProfile(created.id, {
    linkedPediatricianId: 'doc_helena_carter',
    linkedHospitalId: 'hosp_meadowbrook',
  });
  assert.equal(linked.linkedPediatricianId, 'doc_helena_carter');
  assert.equal(linked.linkedHospitalId, 'hosp_meadowbrook');

  // G6PD & SCID alerts
  const g6pdRes = await newbornScreeningService.submitResult(created.id, {
    testCode: 'dbs_core_ch_cah_g6pd',
    analyte: 'g6pd',
    symptomFlags: ['g6pd_low'],
  });
  assert.equal(g6pdRes.g6pdAlertActive, true);
  const scidRes = await newbornScreeningService.submitResult(created.id, {
    testCode: 'dbs_blood_immune',
    analyte: 'scid',
    symptomFlags: ['scid_low_trec'],
  });
  assert.equal(scidRes.scidAlertActive, true);

  // Emergency flag + stool alert sorted EMERGENCY_RED_FLAG first in listDoctorAlerts
  await newbornScreeningService.submitResult(created.id, {
    testCode: 'cchd_pulse_ox',
    numericValue: 86,
  });
  const stoolSaved = await newbornScreeningService.submitStoolCheck(created.id, {
    swatchNumber: 2,
    babyAgeDays: 16,
    jaundicePresent: true,
    darkUrine: true,
  });
  assert.equal(stoolSaved.flaggedBiliaryAtresiaRisk, true);

  const alerts = await newbornScreeningService.listDoctorAlerts('doc_helena_carter');
  assert.ok(alerts.length >= 4);
  assert.equal(alerts[0].status, 'EMERGENCY_RED_FLAG');
  assert.equal(alerts[0].scidAlertActive, true);
  assert.equal(alerts[0].g6pdAlertActive, true);
  assert.ok(alerts.some((a) => a.alertType === 'stool_check'));

  // MedMini guide intents route to NewbornScreening
  assert.ok(guides.NewbornScreening);
  assert.equal(findGuide('where is newborn screening', 'Home'), 'NewbornScreening');
  assert.equal(findGuide('how do I check pale stool', 'Home'), 'NewbornScreening');
  assert.equal(findGuide('open heel prick test', 'Home'), 'NewbornScreening');
  assert.equal(findGuide('where is cchd test', 'Home'), 'NewbornScreening');
});
