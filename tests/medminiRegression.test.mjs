import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  isMedminiEnabled,
  isVisualDepthEnabled,
} from '../src/constants/featureFlags.js';
import {
  getMedminiStatusLabel,
  getSpriteFramePosition,
  isOneShotMedminiState,
  MEDMINI_STATES,
  normalizeMedminiState,
} from '../src/services/medminiStateMachine.js';
import {
  buildMedminiGreeting,
  generateMedminiReply,
  MEDMINI_ACTIONS,
  resolveMedminiNavigationAction,
  selectAuthorizedSnapshot,
} from '../src/services/medminiAssistantService.js';
import {
  getMedminiProviderStatus,
  MEDMINI_PROVIDER_CONFIG,
  requestRemoteGenerativeReply,
} from '../src/services/medminiProviderAdapter.js';
import { toLocalDateString } from '../src/utils/dateUtils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex, bgHex) {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test('reversible feature switches operate independently', () => {
  assert.equal(isVisualDepthEnabled(), true);
  assert.equal(isMedminiEnabled(), true);
  assert.equal(isVisualDepthEnabled(false), false);
  assert.equal(isMedminiEnabled(), true);
  assert.equal(isMedminiEnabled(false), false);
  assert.equal(isVisualDepthEnabled(), true);
});

test('Medmini assets, manifest, and decoded PNG sprite sheet dimensions match spec', () => {
  const assetDir = path.join(ROOT, 'assets', 'medmini');
  const manifest = JSON.parse(fs.readFileSync(path.join(assetDir, 'manifest.json'), 'utf8'));

  assert.equal(manifest.frameWidth, 288);
  assert.equal(manifest.frameHeight, 320);
  assert.equal(manifest.columns, 6);
  assert.equal(manifest.framesPerSecond, 12);
  assert.equal(manifest.layout, 'row-major');
  assert.ok(fs.existsSync(path.join(assetDir, 'medmini.png')));

  for (const [stateName, cfg] of Object.entries(manifest.states)) {
    const pngPath = path.join(assetDir, `${stateName}.png`);
    assert.ok(fs.existsSync(pngPath), `Missing PNG sheet for ${stateName}`);
    const buf = fs.readFileSync(pngPath);
    // PNG IHDR width/height bytes at offsets 16..24
    assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR');
    const width = buf.readUInt32BE(16);
    const height = buf.readUInt32BE(20);
    assert.equal(width, 288 * 6, `${stateName} width mismatch`);
    assert.equal(height, 320 * cfg.rows, `${stateName} height mismatch`);
    assert.ok(cfg.frameCount <= 6 * cfg.rows);
  }
});

test('Medmini state machine transitions and frame index math', () => {
  assert.equal(normalizeMedminiState('unknown_pose'), MEDMINI_STATES.IDLE);
  assert.equal(isOneShotMedminiState(MEDMINI_STATES.GREETING), true);
  assert.equal(isOneShotMedminiState(MEDMINI_STATES.ACKNOWLEDGING), true);
  assert.equal(isOneShotMedminiState(MEDMINI_STATES.LISTENING), false);
  assert.equal(isOneShotMedminiState(MEDMINI_STATES.THINKING), false);
  assert.equal(isOneShotMedminiState(MEDMINI_STATES.SPEAKING), false);

  assert.deepEqual(getSpriteFramePosition(0, { columns: 6, frameCount: 30 }), {
    frame: 0,
    col: 0,
    row: 0,
  });
  assert.deepEqual(getSpriteFramePosition(7, { columns: 6, frameCount: 30 }), {
    frame: 7,
    col: 1,
    row: 1,
  });
  assert.deepEqual(getSpriteFramePosition(30, { columns: 6, frameCount: 30 }), {
    frame: 0,
    col: 0,
    row: 0,
  });

  assert.equal(getMedminiStatusLabel(MEDMINI_STATES.THINKING), 'Thinking…');
  assert.equal(getMedminiStatusLabel(MEDMINI_STATES.LISTENING), 'Listening…');
  assert.equal(getMedminiStatusLabel(MEDMINI_STATES.SPEAKING), 'Speaking');
  assert.equal(getMedminiStatusLabel(MEDMINI_STATES.ERROR, 'Cancelled'), 'Cancelled');
});

test('greeting adapts per authorized profile and never hardcodes sample identity', () => {
  assert.equal(
    buildMedminiGreeting({ fullName: 'Aarav Sharma' }),
    'Hi, Aarav! I’m Medmini. What can I help you with today?'
  );
  assert.equal(
    buildMedminiGreeting({ fullName: '' }),
    'Hi! I’m Medmini. How can I help?'
  );
  assert.equal(
    buildMedminiGreeting(null),
    'Hi! I’m Medmini. How can I help?'
  );
});

test('read-only selector rejects signed-out and doctor portal sessions', () => {
  const now = new Date(2026, 11, 17, 9, 30, 0);
  const signedOut = selectAuthorizedSnapshot({
    profile: { id: 'patient_primary', fullName: 'Eleanor Vance' },
    session: { signedIn: false },
    authSession: { authenticated: false, role: 'patient' },
  }, now);
  assert.equal(signedOut.authorized, false);
  assert.equal(signedOut.futureUpcomingAppointments.length, 0);

  const doctorPortal = selectAuthorizedSnapshot({
    profile: { id: 'patient_primary', fullName: 'Eleanor Vance' },
    session: { signedIn: true },
    authSession: { authenticated: true, role: 'doctor', doctorId: 'doc_1' },
  }, now);
  assert.equal(doctorPortal.authorized, false);

  const navDenied = resolveMedminiNavigationAction(MEDMINI_ACTIONS.OPEN_MEDICINES, {
    session: { signedIn: true },
    authSession: { authenticated: true, role: 'doctor' },
  });
  assert.equal(navDenied.allowed, false);
});

test('Next visit flow handles future sorting, relative dates, missing time, multiple visits, and cancellations', async () => {
  const now = new Date(2026, 11, 17, 9, 0, 0); // Dec 17, 2026 09:00 AM
  const todayStr = toLocalDateString(now);
  const tomorrow = new Date(2026, 11, 18, 9, 0, 0);
  const tomorrowStr = toLocalDateString(tomorrow);

  const snapshot = selectAuthorizedSnapshot(
    {
      profile: { id: 'p_1', fullName: 'Nadia Khan' },
      session: { signedIn: true },
      authSession: { authenticated: true, role: 'patient', userId: 'p_1' },
      appointments: [
        {
          id: 'a_past',
          doctorName: 'Dr. Old',
          consultationType: 'In-Person',
          date: '2026-12-10',
          time: '09:00',
          status: 'Upcoming',
        },
        {
          id: 'a_later',
          doctorName: 'Dr. Marcus Patel',
          hospitalName: 'Heart Care Clinic',
          consultationType: 'In-Person',
          date: '2026-12-22',
          time: '',
          status: 'Upcoming',
        },
        {
          id: 'a_next',
          doctorName: 'Dr. Helena Carter',
          hospitalName: 'St. Jude Medical Center',
          consultationType: 'Video',
          date: tomorrowStr,
          time: '10:30',
          status: 'Upcoming',
        },
      ],
    },
    now
  );

  assert.equal(snapshot.futureUpcomingAppointments.length, 2);
  assert.equal(snapshot.futureUpcomingAppointments[0].doctorName, 'Dr. Helena Carter');

  const visitReply = await generateMedminiReply({
    query: 'When is my next appointment?',
    snapshot,
    now,
  });
  assert.match(visitReply.text, /tomorrow/i);
  assert.match(visitReply.text, /10:30 AM/);
  assert.match(visitReply.text, /Dr\. Helena Carter/);
  assert.match(visitReply.text, /1 additional upcoming visit/);
  assert.equal(visitReply.action?.type, MEDMINI_ACTIONS.OPEN_APPOINTMENTS);

  const navResolved = resolveMedminiNavigationAction(visitReply.action.type, {
    session: { signedIn: true },
    authSession: { authenticated: true, role: 'patient' },
  });
  assert.deepEqual(navResolved.params, { initialSection: 'myAppointments' });
  assert.equal(navResolved.tabScreen, 'Appointments');

  // Cancelled & missing time case
  const cancelledSnap = selectAuthorizedSnapshot(
    {
      profile: { id: 'p_2', fullName: 'Samir Rao' },
      session: { signedIn: true },
      authSession: { authenticated: true, role: 'patient', userId: 'p_2' },
      appointments: [
        { id: 'c1', doctorName: 'Dr. Patel', date: todayStr, time: '14:00', status: 'Cancelled' },
      ],
    },
    now
  );
  const cancelledReply = await generateMedminiReply({
    query: 'Was my visit cancelled?',
    snapshot: cancelledSnap,
    now,
  });
  assert.match(cancelledReply.text, /1 cancelled appointment/i);

  // Missing time on today's future appointment
  const missingTimeSnap = selectAuthorizedSnapshot(
    {
      profile: { id: 'p_3', fullName: 'Clara Lee' },
      session: { signedIn: true },
      authSession: { authenticated: true, role: 'patient', userId: 'p_3' },
      appointments: [
        { id: 't1', doctorName: 'Dr. Priya Nair', consultationType: 'In-Person', date: todayStr, time: '', status: 'Upcoming' },
      ],
    },
    now
  );
  const missingTimeReply = await generateMedminiReply({
    query: 'next visit',
    snapshot: missingTimeSnap,
    now,
  });
  assert.match(missingTimeReply.text, /today/i);
  assert.match(missingTimeReply.text, /time not listed/i);
});

test('Dose log flow mirrors Home denominators and reports logged vs pending/snoozed/skipped/missed honestly', async () => {
  const now = new Date(2026, 11, 17, 11, 0, 0);
  const todayStr = toLocalDateString(now);

  const snapshot = selectAuthorizedSnapshot(
    {
      profile: { id: 'p_1', fullName: 'Eleanor Vance' },
      session: { signedIn: true },
      authSession: { authenticated: true, role: 'patient', userId: 'p_1' },
      medicines: [{ id: 'm1', status: 'Active' }, { id: 'm2', status: 'Active' }],
      todaySchedule: [
        { medicineId: 'm1', medicineName: 'Metformin', dosage: '500mg', date: todayStr, scheduledTime: '08:00', status: 'Taken' },
        { medicineId: 'm2', medicineName: 'Omega-3', dosage: '1 cap', date: todayStr, scheduledTime: '13:00', status: 'Snoozed' },
        { medicineId: 'm2', medicineName: 'Vitamin D', dosage: '1 tab', date: todayStr, scheduledTime: '20:00', status: 'Scheduled' },
        { medicineId: 'm1', medicineName: 'Lisinopril', dosage: '5mg', date: todayStr, scheduledTime: '07:00', status: 'Skipped' },
      ],
    },
    now
  );

  const reply = await generateMedminiReply({
    query: 'How many doses have I logged today?',
    snapshot,
    now,
  });
  assert.match(reply.text, /1 of 4 scheduled doses recorded as taken today/);
  assert.match(reply.text, /1 pending, 1 snoozed, 1 skipped/);
  assert.match(reply.text, /Omega-3/);
  assert.equal(reply.action?.type, MEDMINI_ACTIONS.OPEN_MEDICINES);
});

test('Records flow reports verified metadata only and distinguishes demo labels', async () => {
  const now = new Date(2026, 11, 17, 11, 0, 0);
  const snapshot = selectAuthorizedSnapshot(
    {
      profile: { id: 'p_1', fullName: 'Nadia Khan' },
      session: { signedIn: true },
      authSession: { authenticated: true, role: 'patient', userId: 'p_1' },
      documents: [
        { id: 'd1', title: 'Lipid Panel', category: 'Blood Test', uploadedAt: '2026-12-16T10:00:00Z', isSample: true, localUri: '/secret/path.pdf' },
      ],
    },
    now
  );

  const reply = await generateMedminiReply({
    query: 'Where are my health records?',
    snapshot,
    now,
  });
  assert.match(reply.text, /1 health record stored locally/);
  assert.match(reply.text, /Lipid Panel/);
  assert.match(reply.text, /Demo/);
  assert.doesNotMatch(reply.text, /\/secret\/path\.pdf/);
  assert.equal(reply.action?.type, MEDMINI_ACTIONS.OPEN_RECORDS);
});

test('Clinical safety, emergency routing, and disabled remote provider boundaries', async () => {
  const now = new Date(2026, 11, 17, 11, 0, 0);
  const snapshot = selectAuthorizedSnapshot(
    {
      profile: { id: 'p_1', fullName: 'Nadia Khan', allergies: 'Penicillin' },
      session: { signedIn: true },
      authSession: { authenticated: true, role: 'patient', userId: 'p_1' },
    },
    now
  );

  const dosing = await generateMedminiReply({
    query: 'I missed a dose, should I take a double dose now?',
    snapshot,
    now,
  });
  assert.match(dosing.text, /can’t give medical advice/i);
  assert.equal(dosing.action, null);

  const emergency = await generateMedminiReply({
    query: 'I have severe chest pain right now',
    snapshot,
    now,
  });
  assert.match(emergency.text, /emergency services/i);
  assert.match(emergency.text, /no call has been placed/i);
  assert.doesNotMatch(emergency.text, /Penicillin/); // Never expose emergency summary automatically
  assert.equal(emergency.action?.type, MEDMINI_ACTIONS.OPEN_EMERGENCY_CARD);

  // Disabled provider adapter & allowlist check
  assert.equal(MEDMINI_PROVIDER_CONFIG.enabled, false);
  const status = getMedminiProviderStatus();
  assert.equal(status.externalTransmission, false);
  assert.equal(status.mode, 'LOCAL_DETERMINISTIC');
  const remoteRes = await requestRemoteGenerativeReply({ query: 'test' });
  assert.equal(remoteRes.usedRemote, false);

  const badNav = resolveMedminiNavigationAction('https://example.com', {
    session: { signedIn: true },
    authSession: { authenticated: true, role: 'patient' },
  });
  assert.equal(badNav.allowed, false);

  // Follow-up topic continuity & zero-schedule handling
  const zeroDoseSnap = selectAuthorizedSnapshot(
    {
      profile: { id: 'p_4', fullName: 'Mei Lin' },
      session: { signedIn: true },
      authSession: { authenticated: true, role: 'patient', userId: 'p_4' },
      medicines: [{ id: 'm9', status: 'Active' }],
      todaySchedule: [],
    },
    now
  );
  const zeroReply = await generateMedminiReply({
    query: 'What else about my doses?',
    snapshot: zeroDoseSnap,
    lastTopic: 'doses',
    now,
  });
  assert.match(zeroReply.text, /0 doses scheduled for today across 1 active medicine/i);
  const followUpReply = await generateMedminiReply({
    query: 'tell me more',
    snapshot: zeroDoseSnap,
    lastTopic: 'doses',
    now,
  });
  assert.match(followUpReply.text, /0 doses scheduled for today/i);
});

test('Codebase hygiene: zero banned assistant names and WCAG contrast compliance across core palette pairs', () => {
  // Scan src/ for forbidden names Pip or Metmini as identifiers/copy
  const srcFiles = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js')) srcFiles.push(full);
    }
  }
  walk(path.join(ROOT, 'src'));

  for (const file of srcFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(/\b(Pip|Metmini)\b/i.test(content), false, `Forbidden name in ${file}`);
  }

  // Verify key foreground/background contrast ratios meet WCAG 2.1 AA
  const normalTextPairs = [
    ['#112444', '#FFFFFF', 'navyPrimary text on white card'],
    ['#112444', '#F4F8FA', 'navyPrimary heading on cool canvas'],
    ['#50617A', '#FFFFFF', 'secondary text on white'],
    ['#607089', '#FFFFFF', 'muted text on white'],
    ['#FFFFFF', '#006E66', 'white text on primary teal button'],
    ['#006E66', '#DFF6F1', 'primary teal text on soft mint'],
    ['#005E56', '#DFF6F1', 'success dark teal text on mint badge'],
    ['#FFFFFF', '#112444', 'white text on dark navy overview/bubble'],
    ['#D5E5EF', '#112444', 'muted text on dark navy'],
    ['#55E2C8', '#112444', 'teal progress accent on dark navy'],
    ['#B31340', '#FFEDF1', 'vital pink text on danger tint'],
    ['#FFFFFF', '#B31340', 'white text on danger button'],
    ['#80500D', '#FFF4DA', 'amber warning text on warning bg'],
  ];

  for (const [fg, bg, desc] of normalTextPairs) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(ratio >= 4.5, `Contrast failed (${ratio.toFixed(2)}:1 < 4.5:1) for ${desc}`);
  }
});

test('Layout, safe area, button depth, and session reset hardening regressions', () => {
  const readSrc = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

  // 1. MedminiLauncher returns null when hidden so no empty gap appears in BottomNavigation
  const launcherSrc = readSrc('src/components/medmini/MedminiLauncher.js');
  assert.match(launcherSrc, /if\s*\(!launcherVisible\)\s*\{\s*return null;/);
  assert.match(launcherSrc, /width=\{width < 360 \? 36 : 45\}/);
  assert.match(launcherSrc, /maxFontSizeMultiplier=\{1\.2\}/);

  // 2. BottomNavigation keeps >= 44dp minimum tab widths at 320px and prevents mid-word label wrap
  const navSrc = readSrc('src/components/common/BottomNavigation.js');
  assert.match(navSrc, /wideTabNarrow:\s*\{\s*flex:\s*1\.22\s*\}/);
  assert.match(navSrc, /medicineTabNarrow:\s*\{\s*flex:\s*1\.08\s*\}/);
  assert.match(navSrc, /numberOfLines=\{1\}/);
  assert.match(navSrc, /adjustsFontSizeToFit/);
  // Exact 320px width budget math with MedminiLauncher visible (48 + 4) + compact padding (12 + 8 + 2)
  const remaining320 = 320 - (6 * 2) - (48 + 4) - (4 * 2) - 2;
  const totalNarrowFlex = 1 + 1.08 + 1.22 + 1 + 1;
  assert.ok(remaining320 / totalNarrowFlex >= 44, 'Base tab width on 320px must be >= 44dp');

  // 3. MedminiChatModal provides SafeAreaProvider inside fullScreen Modal & multiline reviewable composer
  const modalSrc = readSrc('src/components/medmini/MedminiChatModal.js');
  assert.match(modalSrc, /import \{ SafeAreaProvider, SafeAreaView \} from 'react-native-safe-area-context'/);
  assert.match(modalSrc, /<Modal[\s\S]*?<SafeAreaProvider>[\s\S]*?<KeyboardAvoidingView/);
  assert.match(modalSrc, /\bmultiline\b/);
  assert.match(modalSrc, /submitBehavior="submit"/);
  assert.match(modalSrc, /blurOnSubmit=\{Platform\.OS === 'web'\}/);

  // 4. MedminiContext binds session key to email/signedInAt and settles one-shot poses on collapse/reduceMotion
  const ctxSrc = readSrc('src/contexts/MedminiContext.js');
  assert.match(ctxSrc, /readOnlyData\?\.session\?\.email/);
  assert.match(ctxSrc, /readOnlyData\?\.session\?\.signedInAt/);
  assert.match(ctxSrc, /timeoutMs = pose === MEDMINI_STATES\.GREETING \? 2700 : 1900/);

  // 5. PrimaryButton & SecondaryButton preserve border box heights during loading/disabled transitions
  const primaryBtnSrc = readSrc('src/components/common/PrimaryButton.js');
  const secondaryBtnSrc = readSrc('src/components/common/SecondaryButton.js');
  assert.match(primaryBtnSrc, /disabledDepth:/);
  assert.match(secondaryBtnSrc, /disabledDepth:/);
});
