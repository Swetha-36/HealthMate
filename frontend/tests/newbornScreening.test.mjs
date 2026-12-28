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
      'expo-notifications':
        'export const SchedulableTriggerInputTypes = { DATE: "date" }; export async function getPermissionsAsync() { return { status: "granted", canAskAgain: true }; } export async function requestPermissionsAsync() { return { status: "granted", canAskAgain: true }; } export async function setNotificationChannelAsync() {} export async function scheduleNotificationAsync(req) { return req.identifier || "mock_id"; } export async function cancelScheduledNotificationAsync() {}',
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
  NBS_DISCHARGE_CHECKLIST_ITEMS,
  NBS_RISK_FLAGS,
  NEWBORN_SCREENING_GROUPS,
  STOOL_COLOR_SWATCHES,
} = await import('../src/features/newbornScreening/newbornScreeningCatalog.js');
const {
  buildBirthClockReminders,
  computeDischargeChecklistState,
  formatNbsShareSummary,
} = await import('../src/features/newbornScreening/nbsReminderService.js');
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

test('NBS upgrades: ABO/Rh & NICU transfusion notes, birth-clock reminders, discharge gate & share summary', async () => {
  setRuntimeBackendConfig({ enabled: false });

  // Catalog includes the 2 new risk flags & 6 discharge gate items
  const riskKeys = NBS_RISK_FLAGS.map((r) => r.key);
  assert.ok(riskKeys.includes('maternal_abo_rh_mismatch'));
  assert.ok(riskKeys.includes('nicu_transfusion'));
  assert.equal(NBS_DISCHARGE_CHECKLIST_ITEMS.length, 6);

  // Local createProfile mirrors backend ABO/Rh & NICU transfusion summary notes
  const riskBaby = await newbornScreeningService.createProfile({
    babyName: 'Baby Tara',
    birthDatetime: '2026-12-27T08:00:00Z',
    gestationalWeeks: 38,
    birthWeightGrams: 2950,
    riskFlags: ['maternal_abo_rh_mismatch', 'nicu_transfusion'],
  });
  const byCode = Object.fromEntries(riskBaby.records.map((r) => [r.testCode, r]));
  assert.equal(
    byCode.tsb_direct_bilirubin.resultSummary,
    'Mother Rh-/O mismatch noted — prioritize Cord Blood Direct Coombs Test (DCT) and early <24h bilirubin check.',
  );
  assert.equal(
    byCode.dbs_blood_immune.resultSummary,
    'NICU transfusion noted — G6PD & Sickle Cell (HPLC) screens can be false-normal; schedule mandatory 90–120 day repeat.',
  );

  // buildBirthClockReminders skips past & NORMAL windows, includes ROP only when rop_eye present
  const fixedNow = new Date('2026-12-28T20:00:00Z'); // 36h after 2026-12-27T08:00:00Z
  const termReminders = buildBirthClockReminders(riskBaby, fixedNow);
  assert.equal(termReminders.some((r) => r.key === 'hour_24'), false); // past (24h < 36h)
  assert.equal(termReminders.some((r) => r.key === 'hour_48_dbs'), true);
  assert.equal(termReminders.some((r) => r.key === 'day_14_stool'), true);
  assert.equal(termReminders.some((r) => r.key === 'day_21_rop'), false); // term baby has no rop_eye
  assert.equal(termReminders.some((r) => r.key === 'day_42_ddh'), true);

  const pretermBaby = {
    id: 'nbs_preterm',
    babyName: 'Baby Neil',
    birthDatetime: '2026-12-28T10:00:00Z', // 10h old -> all future
    gestationalWeeks: 32,
    birthWeightGrams: 1650,
    riskFlags: ['preterm', 'lbw', 'maternal_abo_rh_mismatch'],
    g6pdAlertActive: true,
    scidAlertActive: true,
    records: [
      { testCode: 'cchd_pulse_ox', title: 'CCHD', status: 'NORMAL' },
      { testCode: 'oae_hearing', title: 'OAE', status: 'NORMAL' },
      { testCode: 'tsb_direct_bilirubin', title: 'Jaundice', status: 'NORMAL' },
      { testCode: 'rop_eye', title: 'ROP Retinal Screen', status: 'PENDING' },
      { testCode: 'ddh_hip', title: 'DDH Hip Check', status: 'PENDING' },
      {
        testCode: 'dbs_core_ch_cah_g6pd',
        title: 'Core DBS',
        status: 'SCREEN_POSITIVE_PRIORITY',
        confirmatoryTest: 'Venous TSH + FT4',
        recommendedSpecialist: 'Pediatric Endocrinologist',
      },
    ],
    stoolChecks: [
      {
        swatchNumber: 4,
        swatchLabel: 'Golden Mustard',
        babyAgeDays: 14,
        flaggedBiliaryAtresiaRisk: false,
      },
    ],
  };
  const pretermReminders = buildBirthClockReminders(pretermBaby, fixedNow);
  assert.equal(pretermReminders.some((r) => r.key === 'hour_24'), false); // all 24h checks NORMAL
  assert.equal(pretermReminders.some((r) => r.key === 'hour_48_dbs'), true);
  assert.equal(pretermReminders.some((r) => r.key === 'day_21_rop'), true); // ROP present

  // Discharge checklist auto-ticks NORMAL/BOOKED and honors manual overrides
  const autoChecklist = computeDischargeChecklistState(pretermBaby, {});
  assert.equal(autoChecklist.totalCount, 6);
  assert.equal(autoChecklist.completedCount, 3); // CCHD, OAE, Jaundice
  const manualChecklist = computeDischargeChecklistState(pretermBaby, {
    cchd_done: false,
    dbs_plan_done: true,
  });
  assert.equal(manualChecklist.completedCount, 3); // -1 manual uncheck, +1 manual check

  // formatNbsShareSummary includes G6PD/SCID alerts, discharge count, flagged/normal, stool & disclaimer
  const summary = formatNbsShareSummary(pretermBaby, manualChecklist, fixedNow);
  assert.ok(summary.includes('Baby Neil'));
  assert.ok(summary.includes('G6PD Alert ACTIVE'));
  assert.ok(summary.includes('SCID Hold Live Vaccines ACTIVE'));
  assert.ok(summary.includes('3/6 completed'));
  assert.ok(summary.includes('Venous TSH + FT4'));
  assert.ok(summary.includes('Golden Mustard'));
  assert.ok(summary.includes('not a final diagnosis'));
});
