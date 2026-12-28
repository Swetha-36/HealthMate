import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { STORAGE_KEYS, storageService } from '../../services/storageService.js';
import {
  G6PD_SAFETY_NOTE,
  NBS_DISCHARGE_CHECKLIST_ITEMS,
  NBS_RISK_FLAGS,
  SCID_SAFETY_NOTE,
} from './newbornScreeningCatalog.js';

const NBS_CHANNEL_ID = 'mediconnect-reminders';

const RISK_LABEL_MAP = Object.fromEntries(NBS_RISK_FLAGS.map((r) => [r.key, r.label]));

function allLinkedNormal(recordsByCode, codes) {
  const present = codes.filter((c) => recordsByCode.has(c));
  if (present.length === 0) return false;
  return present.every((c) => recordsByCode.get(c)?.status === 'NORMAL');
}

/**
 * Pure birth-clock reminder generator (safe for Node unit tests).
 * Generates only future reminders for screening windows not already NORMAL.
 */
export function buildBirthClockReminders(profile, nowInput = new Date()) {
  if (!profile?.birthDatetime) return [];
  const birthDate = new Date(profile.birthDatetime);
  const nowDate = nowInput instanceof Date ? nowInput : new Date(nowInput);
  if (Number.isNaN(birthDate.getTime()) || Number.isNaN(nowDate.getTime())) return [];

  const babyName = String(profile.babyName || 'Baby').trim() || 'Baby';
  const records = Array.isArray(profile.records) ? profile.records : [];
  const recordsByCode = new Map(records.map((r) => [r.testCode, r]));
  const profileId = profile.id || 'nbs';

  const windows = [
    {
      key: 'hour_24',
      offsetHours: 24,
      windowBucket: '24–48h',
      title: `24h Birth-Clock Check: ${babyName}`,
      body: `${babyName} is 24h old — ask hospital for CCHD pulse oximetry, OAE hearing & jaundice check.`,
      skip: allLinkedNormal(recordsByCode, ['cchd_pulse_ox', 'oae_hearing', 'tsb_direct_bilirubin']),
    },
    {
      key: 'hour_48_dbs',
      offsetHours: 48,
      windowBucket: '48–72h DBS',
      title: `48h Heel-Prick DBS Window: ${babyName}`,
      body: `${babyName} is 48h old — ideal Heel-Prick DBS window is open now (or book Home DBS kit).`,
      skip: allLinkedNormal(recordsByCode, [
        'dbs_core_ch_cah_g6pd',
        'dbs_expanded_iem',
        'dbs_blood_immune',
      ]),
    },
    {
      key: 'day_14_stool',
      offsetHours: 14 * 24,
      windowBucket: 'Day 14',
      title: `Day 14 Stool & Jaundice Check: ${babyName}`,
      body: `Day 14 Check for ${babyName}: Compare diaper stool in daylight on the 6-Swatch Stool Card.`,
      skip: allLinkedNormal(recordsByCode, ['biliary_atresia_screen']),
    },
  ];

  if (recordsByCode.has('rop_eye')) {
    windows.push({
      key: 'day_21_rop',
      offsetHours: 21 * 24,
      windowBucket: '3–4w ROP',
      title: `3-Week Preterm Eye Check: ${babyName}`,
      body: `3-Week Preterm Eye Check: Schedule ${babyName}'s ROP retinal exam this week.`,
      skip: allLinkedNormal(recordsByCode, ['rop_eye']),
    });
  }

  windows.push({
    key: 'day_42_ddh',
    offsetHours: 42 * 24,
    windowBucket: '6–8w DDH',
    title: `6-Week Hip Checkup: ${babyName}`,
    body: `6-Week Checkup for ${babyName}: Confirm hip check (or hip ultrasound if breech).`,
    skip: allLinkedNormal(recordsByCode, ['ddh_hip']),
  });

  const reminders = [];
  for (const w of windows) {
    if (w.skip) continue;
    const fireDate = new Date(birthDate.getTime() + w.offsetHours * 3600 * 1000);
    if (fireDate.getTime() <= nowDate.getTime()) continue;
    reminders.push({
      id: `nbs_rem__${profileId}__${w.key}`,
      key: w.key,
      windowBucket: w.windowBucket,
      title: w.title,
      body: w.body,
      date: fireDate,
      scheduledFor: fireDate.toISOString(),
    });
  }
  return reminders;
}

/**
 * Pure helper combining auto-ticked record status (NORMAL / BOOKED) with manual parent overrides.
 */
export function computeDischargeChecklistState(profile, manualOverrides = {}) {
  const records = Array.isArray(profile?.records) ? profile.records : [];
  const recordsByCode = new Map(records.map((r) => [r.testCode, r]));
  const overrides = manualOverrides && typeof manualOverrides === 'object' ? manualOverrides : {};

  const items = NBS_DISCHARGE_CHECKLIST_ITEMS.map((item) => {
    const autoDone = item.linkedTestCodes.some((code) => {
      const st = recordsByCode.get(code)?.status;
      return st === 'NORMAL' || st === 'BOOKED';
    });
    const hasManual = Object.prototype.hasOwnProperty.call(overrides, item.key);
    const checked = hasManual ? Boolean(overrides[item.key]) : autoDone;
    return {
      ...item,
      autoDone,
      checked,
    };
  });

  const completedCount = items.filter((item) => item.checked).length;
  return {
    items,
    completedCount,
    totalCount: items.length,
  };
}

function formatAgeText(birthDatetime, nowInput = new Date()) {
  const birth = new Date(birthDatetime);
  const now = nowInput instanceof Date ? nowInput : new Date(nowInput);
  if (Number.isNaN(birth.getTime()) || Number.isNaN(now.getTime())) return 'Age unavailable';
  const hours = Math.max(0, Math.floor((now.getTime() - birth.getTime()) / 3600000));
  if (hours < 72) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

/**
 * Pure plain-text formatter for WhatsApp / printing / pediatrician handoff.
 */
export function formatNbsShareSummary(profile, dischargeChecklist = null, nowInput = new Date()) {
  if (!profile) return '';
  const babyName = String(profile.babyName || 'Baby').trim() || 'Baby';
  const ageText = formatAgeText(profile.birthDatetime, nowInput);
  const riskLabels = (profile.riskFlags || []).map(
    (rf) => RISK_LABEL_MAP[rf] || String(rf).replace(/_/g, ' '),
  );

  let completedCount = 0;
  let totalCount = NBS_DISCHARGE_CHECKLIST_ITEMS.length;
  if (
    dischargeChecklist &&
    typeof dischargeChecklist.completedCount === 'number' &&
    typeof dischargeChecklist.totalCount === 'number'
  ) {
    completedCount = dischargeChecklist.completedCount;
    totalCount = dischargeChecklist.totalCount;
  } else {
    const computed = computeDischargeChecklistState(profile, dischargeChecklist || {});
    completedCount = computed.completedCount;
    totalCount = computed.totalCount;
  }

  const records = Array.isArray(profile.records) ? profile.records : [];
  const flagged = records.filter(
    (r) =>
      r.status === 'EMERGENCY_RED_FLAG' ||
      r.status === 'SCREEN_POSITIVE_PRIORITY' ||
      r.status === 'BORDERLINE_REPEAT',
  );
  const normal = records.filter((r) => r.status === 'NORMAL');
  const pendingCount = records.length - flagged.length - normal.length;

  const lines = [
    `Newborn Screening Summary — ${babyName}`,
    `Age: ${ageText} | Gestation: ${profile.gestationalWeeks}w | Birth Weight: ${profile.birthWeightGrams} g`,
    `Risk Flags: ${riskLabels.length > 0 ? riskLabels.join(', ') : 'None noted'}`,
    `Hospital Discharge Readiness: ${completedCount}/${totalCount} completed`,
  ];

  const safetyAlerts = [];
  if (profile.g6pdAlertActive) {
    safetyAlerts.push(`- G6PD Alert ACTIVE: ${profile.g6pdSafetyNote || G6PD_SAFETY_NOTE}`);
  }
  if (profile.scidAlertActive) {
    safetyAlerts.push(
      `- SCID Hold Live Vaccines ACTIVE: ${profile.scidSafetyNote || SCID_SAFETY_NOTE}`,
    );
  }
  if (safetyAlerts.length > 0) {
    lines.push('', 'Safety Alerts:', ...safetyAlerts);
  }

  lines.push('', `Flagged / Priority Screens (${flagged.length}):`);
  if (flagged.length === 0) {
    lines.push('- None flagged');
  } else {
    for (const r of flagged) {
      const details = [
        r.confirmatoryTest ? `Confirm: ${r.confirmatoryTest}` : null,
        r.recommendedSpecialist ? `Specialist: ${r.recommendedSpecialist}` : null,
      ]
        .filter(Boolean)
        .join(' | ');
      lines.push(`- ${r.title}: ${r.status}${details ? ` (${details})` : ''}`);
    }
  }

  lines.push('', `Completed Normal Screens (${normal.length}):`);
  if (normal.length === 0) {
    lines.push(`- None yet (${pendingCount} pending/booked)`);
  } else {
    for (const r of normal) {
      lines.push(`- ${r.title}: NORMAL`);
    }
    if (pendingCount > 0) {
      lines.push(`- Remaining pending/booked: ${pendingCount}`);
    }
  }

  const latestStool = Array.isArray(profile.stoolChecks) ? profile.stoolChecks[0] : null;
  if (latestStool) {
    const stoolStatus = latestStool.flaggedBiliaryAtresiaRisk
      ? 'Pale stool warning — urgent Direct Bilirubin advised'
      : 'Healthy color';
    lines.push(
      '',
      `Latest Stool Color Card Check: #${latestStool.swatchNumber} ${latestStool.swatchLabel || ''} (Day ${latestStool.babyAgeDays}) — ${stoolStatus}`,
    );
  }

  lines.push(
    '',
    'Preliminary screening flag — not a final diagnosis. Confirm all results with a licensed pediatrician or neonatologist. For acute danger signs, seek 24/7 Allopathy ER / NICU care immediately.',
  );

  return lines.join('\n');
}

async function readReminderMap() {
  const saved = await storageService.getItem(STORAGE_KEYS.NEWBORN_REMINDERS, {});
  return saved && typeof saved === 'object' ? saved : {};
}

async function writeReminderMap(map) {
  await storageService.setItem(STORAGE_KEYS.NEWBORN_REMINDERS, map);
  return map;
}

export async function getReminderState(profileId) {
  if (!profileId) return { enabled: false, count: 0, notificationIds: [], reminders: [] };
  const map = await readReminderMap();
  return map[profileId] || { enabled: false, count: 0, notificationIds: [], reminders: [] };
}

export async function cancelBirthClockReminders(profileId) {
  if (!profileId) return { enabled: false, count: 0, notificationIds: [], reminders: [] };
  const map = await readReminderMap();
  const prev = map[profileId];

  if (Platform.OS !== 'web' && Array.isArray(prev?.notificationIds)) {
    await Promise.all(
      prev.notificationIds.map(async (id) => {
        if (!id) return;
        try {
          await Notifications.cancelScheduledNotificationAsync(id);
        } catch {
          // Ignore already-fired or unavailable notification IDs
        }
      }),
    );
  }

  const nextState = {
    enabled: false,
    count: 0,
    notificationIds: [],
    reminders: [],
    updatedAt: new Date().toISOString(),
  };
  map[profileId] = nextState;
  await writeReminderMap(map);
  return nextState;
}

export async function scheduleBirthClockReminders(
  profile,
  { requestPermissionIfNeeded = true } = {},
) {
  if (!profile?.id) {
    return { enabled: false, count: 0, notificationIds: [], reminders: [], permissionGranted: false };
  }

  const upcoming = buildBirthClockReminders(profile);
  const serializedReminders = upcoming.map((r) => ({
    id: r.id,
    key: r.key,
    windowBucket: r.windowBucket,
    title: r.title,
    body: r.body,
    scheduledFor: r.scheduledFor,
  }));

  if (Platform.OS === 'web') {
    const map = await readReminderMap();
    const state = {
      enabled: true,
      count: upcoming.length,
      notificationIds: [],
      reminders: serializedReminders,
      permissionGranted: true,
      permissionStatus: 'web_local',
      platformFallback: true,
      updatedAt: new Date().toISOString(),
    };
    map[profile.id] = state;
    await writeReminderMap(map);
    return state;
  }

  let permissionStatus = 'undetermined';
  let granted = false;
  try {
    const current = await Notifications.getPermissionsAsync();
    permissionStatus = current?.status || 'undetermined';
    granted = permissionStatus === 'granted';
    if (!granted && requestPermissionIfNeeded && current?.canAskAgain !== false) {
      const requested = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowBadge: false, allowSound: true },
      });
      permissionStatus = requested?.status || permissionStatus;
      granted = permissionStatus === 'granted';
    }
  } catch {
    granted = false;
    permissionStatus = 'unavailable';
  }

  if (!granted) {
    return {
      enabled: false,
      count: 0,
      notificationIds: [],
      reminders: serializedReminders,
      permissionGranted: false,
      permissionStatus,
      updatedAt: new Date().toISOString(),
    };
  }

  await cancelBirthClockReminders(profile.id);

  if (Platform.OS === 'android') {
    try {
      await Notifications.setNotificationChannelAsync(NBS_CHANNEL_ID, {
        name: 'Medicine & Appointment Reminders',
        importance: 7,
        lightColor: '#087F73',
        sound: 'default',
      });
    } catch {
      // Safe no-op if channel API unavailable
    }
  }

  const triggerType = Notifications.SchedulableTriggerInputTypes?.DATE || 'date';
  const scheduledIds = [];
  for (const item of upcoming) {
    try {
      const id = await Notifications.scheduleNotificationAsync({
        identifier: item.id,
        content: {
          title: item.title,
          body: item.body,
          sound: 'default',
          data: {
            type: 'NEWBORN_SCREENING_REMINDER',
            profileId: profile.id,
            reminderKey: item.key,
          },
        },
        trigger: {
          type: triggerType,
          date: item.date,
          ...(Platform.OS === 'android' ? { channelId: NBS_CHANNEL_ID } : {}),
        },
      });
      if (id) scheduledIds.push(id);
    } catch {
      // Continue scheduling remaining birth-clock windows
    }
  }

  const map = await readReminderMap();
  const nextState = {
    enabled: true,
    count: scheduledIds.length || upcoming.length,
    notificationIds: scheduledIds,
    reminders: serializedReminders,
    permissionGranted: true,
    permissionStatus,
    updatedAt: new Date().toISOString(),
  };
  map[profile.id] = nextState;
  await writeReminderMap(map);
  return nextState;
}

export async function getDischargeChecklistOverrides(profileId) {
  if (!profileId) return {};
  const map = await storageService.getItem(STORAGE_KEYS.NEWBORN_DISCHARGE_CHECKLIST, {});
  const entry = map && typeof map === 'object' ? map[profileId] : null;
  return entry && typeof entry === 'object' ? entry : {};
}

export async function saveDischargeChecklistOverrides(profileId, overrides) {
  if (!profileId) return {};
  const existing = await storageService.getItem(STORAGE_KEYS.NEWBORN_DISCHARGE_CHECKLIST, {});
  const nextMap = existing && typeof existing === 'object' ? { ...existing } : {};
  nextMap[profileId] = { ...(overrides || {}) };
  await storageService.setItem(STORAGE_KEYS.NEWBORN_DISCHARGE_CHECKLIST, nextMap);
  return nextMap[profileId];
}
