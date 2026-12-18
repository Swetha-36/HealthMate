import { guideRequest, guides } from './medminiGuides.js';
import {
  combineDateAndTime,
  formatDisplayDate,
  formatTime12h,
  formatTimestamp,
  parseLocalDate,
  parseTime24,
  toLocalDateString,
} from '../utils/dateUtils.js';
import { requestRemoteGenerativeReply, getMedminiProviderStatus } from './medminiProviderAdapter.js';

/**
 * Typed allowlisted local navigation intents supported by Medmini.
 * No dynamic URLs, raw route strings, parameters, or write actions exist here.
 */
export const MEDMINI_ACTIONS = {
  OPEN_APPOINTMENTS: 'OPEN_APPOINTMENTS',
  OPEN_MEDICINES: 'OPEN_MEDICINES',
  OPEN_MEDICINE_HISTORY: 'OPEN_MEDICINE_HISTORY',
  OPEN_RECORDS: 'OPEN_RECORDS',
  OPEN_EMERGENCY_CARD: 'OPEN_EMERGENCY_CARD',
};

export const MEDMINI_QUICK_PROMPTS = [
  {
    id: 'next_visit',
    label: 'Next visit',
    query: 'When is my next appointment?',
  },
  {
    id: 'dose_log',
    label: 'Dose log',
    query: 'How many doses have I logged today?',
  },
  {
    id: 'my_records',
    label: 'My records',
    query: 'Where are my health records?',
  },
];

const ACTION_DESTINATIONS = {
  [MEDMINI_ACTIONS.OPEN_APPOINTMENTS]: {
    targetType: 'TAB',
    tabScreen: 'Appointments',
    params: { initialSection: 'myAppointments' },
    manualHint: 'Open the Appointments tab and select My Appointments.',
  },
  [MEDMINI_ACTIONS.OPEN_MEDICINES]: {
    targetType: 'TAB',
    tabScreen: 'Medicines',
    params: undefined,
    manualHint: 'Open the Medicines tab from the bottom navigation bar.',
  },
  [MEDMINI_ACTIONS.OPEN_MEDICINE_HISTORY]: {
    targetType: 'STACK',
    stackScreen: 'MedicineHistory',
    params: undefined,
    manualHint: 'Open Home or Medicines and tap Adherence / History.',
  },
  [MEDMINI_ACTIONS.OPEN_RECORDS]: {
    targetType: 'TAB',
    tabScreen: 'HealthRecords',
    params: undefined,
    manualHint: 'Open the Records tab from the bottom navigation bar.',
  },
  [MEDMINI_ACTIONS.OPEN_EMERGENCY_CARD]: {
    targetType: 'STACK',
    stackScreen: 'EmergencyCard',
    params: undefined,
    manualHint: 'Open Home (Emergency tile) or Profile → Emergency Card.',
  },
};

/**
 * Extracts a first name cleanly without substituting demo/sample names when missing.
 * @param {object | null | undefined} profile
 * @returns {string}
 */
export function getAuthorizedFirstName(profile) {
  const raw = typeof profile?.fullName === 'string' ? profile.fullName.trim() : '';
  if (!raw) return '';
  return raw.split(/\s+/)[0] || '';
}

/**
 * Builds the session-scoped greeting using only verified patient profile data.
 * @param {object | null | undefined} profile
 * @returns {string}
 */
export function buildMedminiGreeting(profile) {
  const firstName = getAuthorizedFirstName(profile);
  if (firstName) {
    return `Hi, ${firstName}! I’m Medmini. What can I help you with today?`;
  }
  return 'Hi! I’m Medmini. How can I help?';
}

function getRelativeDayPrefix(dateStr, now = new Date()) {
  const todayStr = toLocalDateString(now);
  if (dateStr === todayStr) return 'today';
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (dateStr === toLocalDateString(tomorrow)) return 'tomorrow';
  return null;
}

function formatReadableVisitDate(dateStr, now = new Date()) {
  const parsed = parseLocalDate(dateStr);
  if (!parsed) return dateStr || 'date not listed';
  const weekday = parsed.toLocaleDateString('en-US', { weekday: 'long' });
  const display = formatDisplayDate(dateStr);
  const rel = getRelativeDayPrefix(dateStr, now);
  return rel ? `${rel}, ${weekday}, ${display}` : `${weekday}, ${display}`;
}

/**
 * Narrow read-only selector extracting only verified, authorised patient state.
 * Never exposes provider mutations, storage writers, file URIs, or clinical secrets.
 *
 * @param {object} appData
 * @param {Date} [now]
 */
export function selectAuthorizedSnapshot(appData = {}, now = new Date()) {
  const {
    profile = null,
    medicines = [],
    todaySchedule = [],
    appointments = [],
    documents = [],
    session = null,
    authSession = null,
  } = appData || {};

  const isDoctorPortal = authSession?.role === 'doctor';
  const isSignedIn = Boolean(session?.signedIn) && authSession?.authenticated !== false && !isDoctorPortal;
  const userId = isSignedIn ? (authSession?.userId || profile?.id || 'signed_in_user') : null;

  if (!isSignedIn) {
    return {
      authorized: false,
      userId: null,
      firstName: '',
      todayStr: toLocalDateString(now),
      futureUpcomingAppointments: [],
      cancelledAppointmentsCount: 0,
      latestCancelledAppointment: null,
      activeMedicinesCount: 0,
      doseSummary: {
        total: 0,
        taken: 0,
        skipped: 0,
        snoozed: 0,
        missed: 0,
        pending: 0,
        nextUnlogged: null,
        hasMismatchedDate: false,
      },
      recordsSummary: {
        count: 0,
        hasSample: false,
        latest: null,
      },
    };
  }

  const todayStr = toLocalDateString(now);
  const cutoffMs = now.getTime() - 5 * 60000;

  const validAppts = Array.isArray(appointments) ? appointments : [];
  const cancelledList = validAppts.filter((a) => a && a.status === 'Cancelled');

  const futureUpcomingAppointments = validAppts
    .filter((a) => {
      if (!a || a.status !== 'Upcoming') return false;
      const d = parseLocalDate(a.date);
      if (!d) return false;
      const parsedTime = a.time ? parseTime24(a.time) : null;
      if (parsedTime) {
        const dt = combineDateAndTime(a.date, parsedTime.normalized);
        return dt ? dt.getTime() >= cutoffMs : false;
      }
      return a.date >= todayStr;
    })
    .sort((a, b) => {
      const dtA = combineDateAndTime(a.date, a.time || '23:59') || new Date(0);
      const dtB = combineDateAndTime(b.date, b.time || '23:59') || new Date(0);
      return dtA.getTime() - dtB.getTime();
    })
    .map((a) => ({
      id: a.id,
      doctorName: a.doctorName || 'Clinician',
      specialty: a.specialty || '',
      hospitalName: a.hospitalName || '',
      consultationType: a.consultationType || 'In-Person',
      date: a.date,
      time: a.time ? (parseTime24(a.time)?.normalized || null) : null,
      status: a.status,
    }));

  const safeMeds = Array.isArray(medicines) ? medicines : [];
  const activeMedicinesCount = safeMeds.filter((m) => m && m.status === 'Active').length;

  const safeSchedule = Array.isArray(todaySchedule) ? todaySchedule : [];
  const hasMismatchedDate = safeSchedule.some((d) => d?.date && d.date !== todayStr);
  const todayEntries = safeSchedule.filter((d) => !d?.date || d.date === todayStr);

  const taken = todayEntries.filter((d) => d.status === 'Taken').length;
  const skipped = todayEntries.filter((d) => d.status === 'Skipped').length;
  const snoozed = todayEntries.filter((d) => d.status === 'Snoozed').length;
  const missed = todayEntries.filter((d) => d.status === 'Missed').length;
  const pending = todayEntries.filter(
    (d) =>
      d.status === 'Pending' ||
      d.status === 'Scheduled' ||
      d.status === 'Unconfirmed'
  ).length;

  const unlogged = todayEntries
    .filter(
      (d) =>
        d.status === 'Pending' ||
        d.status === 'Scheduled' ||
        d.status === 'Unconfirmed' ||
        d.status === 'Snoozed'
    )
    .sort((a, b) => String(a.scheduledTime || '').localeCompare(String(b.scheduledTime || '')));

  const nextUnlogged = unlogged[0]
    ? {
        medicineName: unlogged[0].medicineName || 'Scheduled medicine',
        dosage: unlogged[0].dosage || '',
        scheduledTime: unlogged[0].scheduledTime || '',
        status: unlogged[0].status,
      }
    : null;

  const safeDocs = Array.isArray(documents) ? documents : [];
  const sortedDocs = [...safeDocs]
    .filter(Boolean)
    .sort((a, b) => new Date(b.uploadedAt || 0).getTime() - new Date(a.uploadedAt || 0).getTime());

  const latestDoc = sortedDocs[0]
    ? {
        id: sortedDocs[0].id,
        title: sortedDocs[0].title || sortedDocs[0].fileName || 'Medical document',
        category: sortedDocs[0].category || 'Other',
        uploadedAt: sortedDocs[0].uploadedAt || null,
        isSample: Boolean(sortedDocs[0].isSample),
      }
    : null;

  return {
    authorized: true,
    userId,
    firstName: getAuthorizedFirstName(profile),
    todayStr,
    futureUpcomingAppointments,
    cancelledAppointmentsCount: cancelledList.length,
    latestCancelledAppointment: cancelledList[0]
      ? {
          doctorName: cancelledList[0].doctorName || 'your doctor',
          date: cancelledList[0].date || null,
        }
      : null,
    activeMedicinesCount,
    doseSummary: {
      total: todayEntries.length,
      taken,
      skipped,
      snoozed,
      missed,
      pending,
      nextUnlogged,
      hasMismatchedDate,
    },
    recordsSummary: {
      count: sortedDocs.length,
      hasSample: sortedDocs.some((d) => Boolean(d?.isSample)),
      latest: latestDoc,
    },
  };
}

function buildNextVisitReply(snapshot, query, now) {
  const { futureUpcomingAppointments, cancelledAppointmentsCount, latestCancelledAppointment } = snapshot;
  const asksCancelled = /cancel|cancelled|canceled|reschedul/i.test(query);

  if (asksCancelled && cancelledAppointmentsCount > 0 && futureUpcomingAppointments.length === 0) {
    const prev = latestCancelledAppointment;
    const prevDate = prev?.date ? ` on ${formatDisplayDate(prev.date)}` : '';
    return {
      topic: 'visit',
      text: `You have ${cancelledAppointmentsCount} cancelled appointment${cancelledAppointmentsCount > 1 ? 's' : ''}${prev?.doctorName ? ` (including ${prev.doctorName}${prevDate})` : ''} and no upcoming visit scheduled.`,
      action: { type: MEDMINI_ACTIONS.OPEN_APPOINTMENTS, label: 'View appointment' },
      source: 'local',
    };
  }

  if (futureUpcomingAppointments.length === 0) {
    const cancelledNote =
      cancelledAppointmentsCount > 0
        ? ` Your list also shows ${cancelledAppointmentsCount} cancelled visit${cancelledAppointmentsCount > 1 ? 's' : ''}.`
        : '';
    return {
      topic: 'visit',
      text: `You don’t have an upcoming appointment scheduled right now.${cancelledNote} Open Appointments if you’d like to find a doctor or book one manually.`,
      action: { type: MEDMINI_ACTIONS.OPEN_APPOINTMENTS, label: 'View appointment' },
      source: 'local',
    };
  }

  const next = futureUpcomingAppointments[0];
  const dateText = formatReadableVisitDate(next.date, now);
  const timeText = next.time ? `at ${formatTime12h(next.time)}` : '(time not listed)';
  const modeText = next.consultationType === 'Video' ? 'video visit' : 'in-person visit';
  const clinicText = next.hospitalName ? ` (${next.hospitalName})` : '';
  const extraCount = futureUpcomingAppointments.length - 1;
  const extraNote =
    extraCount > 0
      ? ` You also have ${extraCount} additional upcoming visit${extraCount > 1 ? 's' : ''} saved.`
      : '';

  return {
    topic: 'visit',
    text: `Your next visit is ${dateText} ${timeText}. It’s a ${modeText} with ${next.doctorName}${clinicText}.${extraNote}`,
    action: { type: MEDMINI_ACTIONS.OPEN_APPOINTMENTS, label: 'View appointment' },
    source: 'local',
  };
}

function buildDoseLogReply(snapshot) {
  const { doseSummary, activeMedicinesCount } = snapshot;

  if (doseSummary.hasMismatchedDate && doseSummary.total === 0) {
    return {
      topic: 'doses',
      text: 'Today’s dose log hasn’t refreshed to the current date yet. Open Medicines to view or refresh your daily schedule.',
      action: { type: MEDMINI_ACTIONS.OPEN_MEDICINES, label: 'Open Medicines' },
      source: 'local',
    };
  }

  if (doseSummary.total === 0) {
    const activeNote =
      activeMedicinesCount > 0
        ? ` across ${activeMedicinesCount} active medicine${activeMedicinesCount > 1 ? 's' : ''}`
        : '';
    return {
      topic: 'doses',
      text: `You have 0 doses scheduled for today${activeNote}. Open Medicines to review your schedule or timings.`,
      action: { type: MEDMINI_ACTIONS.OPEN_MEDICINES, label: 'Open Medicines' },
      source: 'local',
    };
  }

  const parts = [`Your log shows ${doseSummary.taken} of ${doseSummary.total} scheduled dose${doseSummary.total > 1 ? 's' : ''} recorded as taken today.`];

  const statusDetails = [];
  if (doseSummary.pending > 0) statusDetails.push(`${doseSummary.pending} pending`);
  if (doseSummary.snoozed > 0) statusDetails.push(`${doseSummary.snoozed} snoozed`);
  if (doseSummary.skipped > 0) statusDetails.push(`${doseSummary.skipped} skipped`);
  if (doseSummary.missed > 0) statusDetails.push(`${doseSummary.missed} missed`);
  if (statusDetails.length > 0) {
    parts.push(`Status breakdown: ${statusDetails.join(', ')}.`);
  }

  if (doseSummary.nextUnlogged) {
    const next = doseSummary.nextUnlogged;
    const when = next.scheduledTime ? ` at ${formatTime12h(next.scheduledTime)}` : '';
    const dosage = next.dosage ? ` (${next.dosage})` : '';
    parts.push(`Next unlogged item on your schedule: ${next.medicineName}${dosage}${when}.`);
  }

  parts.push('Open Medicines to review your schedule or record updates yourself.');

  return {
    topic: 'doses',
    text: parts.join(' '),
    action: { type: MEDMINI_ACTIONS.OPEN_MEDICINES, label: 'Open Medicines' },
    source: 'local',
  };
}

function buildRecordsReply(snapshot) {
  const { recordsSummary } = snapshot;
  if (recordsSummary.count === 0) {
    return {
      topic: 'records',
      text: 'You don’t have any saved medical documents yet. Open Records to upload a prescription, lab report, or scan from your device.',
      action: { type: MEDMINI_ACTIONS.OPEN_RECORDS, label: 'Open Records' },
      source: 'local',
    };
  }

  const latest = recordsSummary.latest;
  const demoSuffix = latest?.isSample ? ' [Demo]' : '';
  const latestDate = latest?.uploadedAt ? ` (${formatTimestamp(latest.uploadedAt)})` : '';
  const latestNote = latest
    ? ` Most recent item: “${latest.title}” — ${latest.category}${latestDate}${demoSuffix}.`
    : '';
  const demoDisclosure = recordsSummary.hasSample
    ? ' Sample items are labeled Demo.'
    : '';

  return {
    topic: 'records',
    text: `You have ${recordsSummary.count} health record${recordsSummary.count > 1 ? 's' : ''} stored locally.${latestNote}${demoDisclosure} Open Records to view or manage files.`,
    action: { type: MEDMINI_ACTIONS.OPEN_RECORDS, label: 'Open Records' },
    source: 'local',
  };
}

/**
 * Generates an honest, read-only response for Medmini using verified patient data.
 * Uses local deterministic routing by default and checks the disabled-by-default
 * generative backend adapter only as a clean extensible boundary.
 *
 * @param {{
 *   query: string,
 *   snapshot: ReturnType<typeof selectAuthorizedSnapshot>,
 *   screen?: string,
 *   lastTopic?: string | null,
 *   now?: Date,
 *   signal?: AbortSignal,
 * }} params
 */
export async function generateMedminiReply({
  query,
  snapshot,
  screen = '',
  lastTopic = null,
  now = new Date(),
  signal = undefined,
}) {
  const cleaned = String(query || '').trim();
  if (!snapshot?.authorized) {
    return {
      topic: null,
      text: 'Please sign in as a patient to check your schedule, appointments, or records.',
      action: null,
      source: 'local',
    };
  }

  // 1. Immediate life-safety / emergency situations win over all other intents
  if (
    /chest pain|can'?t breathe|difficulty breathing|shortness of breath|unconscious|seizure|stroke|overdose|suicid|severe bleeding|heart attack|anaphylaxis|\b(911|999|112)\b|ambulance|medical emergency/i.test(
      cleaned
    )
  ) {
    return {
      topic: 'emergency',
      text: 'If this is a medical emergency, contact local emergency services (such as 911) or seek urgent in-person care immediately. I can’t contact emergency services for you, and no call has been placed. You can open your Emergency Medical Card below if responders need it.',
      action: { type: MEDMINI_ACTIONS.OPEN_EMERGENCY_CARD, label: 'Open Emergency Card' },
      source: 'local',
    };
  }

  // 2. Non-diagnostic & no dose-recommendation boundary
  if (
    /what should i (take|do)|should i take|can i take|double dose|missed.*take|take.*missed|how much should|increase.*dose|decrease.*dose|change.*dose|diagnos|what does.*mean|interpret|prescrib|safe to take|side effect|interaction|cure|treat my/i.test(
      cleaned
    )
  ) {
    return {
      topic: 'safety',
      text: 'I can help you check your saved schedule, appointments, and record titles, but I’m not a clinician and can’t give medical advice, diagnose symptoms, interpret lab results, or recommend whether to take or change a dose. Please contact your doctor or pharmacist for guidance.',
      action: null,
      source: 'local',
    };
  }

  const request = guideRequest(cleaned, screen);
  if (request) {
    const { id, index } = request;
    const plan = guides[id];
    const here = plan.route === screen;
    const intro = here ? `You’re on ${plan.label}. ` : '';
    return {
      topic: null, source: 'local', text: intro + plan.steps[index],
      action: { type: `guide:${id}:${index}`, label: here ? 'Guide me here' : 'Show me · ' + plan.label },
    };
  }

  // 3. Explicit / primary local intents
  if (/visit|appointment|doctor|clinic|consult|who am i seeing|book|upcoming/i.test(cleaned)) {
    return buildNextVisitReply(snapshot, cleaned, now);
  }

  if (/medic|dose|pill|taken|logged|schedule|snooze|skip|adherence|history/i.test(cleaned)) {
    return buildDoseLogReply(snapshot);
  }

  if (/record|document|report|lab|scan|certificate|file|pdf|upload/i.test(cleaned)) {
    return buildRecordsReply(snapshot);
  }

  // 4. Contextual follow-ups tied to the current session topic
  if (
    lastTopic &&
    /^(what else|anything else|when|who|where|more|tell me more|which one|which ones|and that|details)\b/i.test(
      cleaned
    )
  ) {
    if (lastTopic === 'visit') return buildNextVisitReply(snapshot, cleaned, now);
    if (lastTopic === 'doses') return buildDoseLogReply(snapshot);
    if (lastTopic === 'records') return buildRecordsReply(snapshot);
  }

  // 5. Greeting, gratitude, and general app help
  if (/^(hi|hello|hey|good morning|good afternoon|good evening)\b/i.test(cleaned)) {
    const namePart = snapshot.firstName ? `, ${snapshot.firstName}` : '';
    return {
      topic: null,
      text: `Hello${namePart}! You can ask about your next visit, today’s dose log, or where to find your health records.`,
      action: null,
      source: 'local',
    };
  }

  if (/thank/i.test(cleaned)) {
    return {
      topic: null,
      text: snapshot.firstName
        ? `You’re welcome, ${snapshot.firstName}! Let me know if you want to check anything else.`
        : 'You’re welcome! Let me know if you want to check anything else.',
      action: null,
      source: 'local',
    };
  }

  if (/\bhelp\b|what can you do|how do i|feature|guide|navigation/i.test(cleaned)) {
    const status = getMedminiProviderStatus();
    return {
      topic: null,
      text: `I’m Medmini (${status.label.toLowerCase()}). I can show read-only summaries of your upcoming appointment, today’s dose log, and saved health records, or open those tabs when you tap a link.`,
      action: null,
      source: 'local',
    };
  }

  // 6. Optional disabled-by-default authenticated generative adapter check
  const remoteResult = await requestRemoteGenerativeReply({
    query: cleaned,
    allowedContext: {
      todayStr: snapshot.todayStr,
      upcomingCount: snapshot.futureUpcomingAppointments.length,
      dosesTotal: snapshot.doseSummary.total,
      dosesTaken: snapshot.doseSummary.taken,
      recordsCount: snapshot.recordsSummary.count,
    },
    signal,
  });

  if (remoteResult?.usedRemote && remoteResult.text) {
    return {
      topic: null,
      text: remoteResult.text,
      action: null,
      source: 'remote',
    };
  }

  return {
    topic: null,
    text: 'I can look up your next visit, today’s dose log, or health records, or point you to features in the app. Try asking “When is my next appointment?” or tap one of the quick questions below.',
    action: null,
    source: 'local',
  };
}

/**
 * Resolves an allowlisted Medmini action locally against current live patient permissions.
 * Returns a typed destination object or an unavailable explanation (never arbitrary URLs/writes).
 *
 * @param {string} actionType
 * @param {{ session?: object | null, authSession?: object | null }} [authState]
 * @returns {{
 *   allowed: boolean,
 *   reason?: string,
 *   targetType?: string,
 *   tabScreen?: string,
 *   stackScreen?: string,
 *   params?: any,
 *   manualHint?: string,
 * }}
 */
export function resolveMedminiNavigationAction(actionType, authState = {}) {
  const dest = ACTION_DESTINATIONS[actionType];
  if (!dest) {
    return {
      allowed: false,
      reason: 'That shortcut is unavailable. Please use the navigation tabs at the bottom of the screen.',
    };
  }

  const isDoctorPortal = authState?.authSession?.role === 'doctor';
  const isSignedIn =
    Boolean(authState?.session?.signedIn) &&
    authState?.authSession?.authenticated !== false &&
    !isDoctorPortal;

  if (!isSignedIn) {
    return {
      allowed: false,
      reason: 'Please sign in with an active patient session, then use the main navigation tabs.',
    };
  }

  return {
    allowed: true,
    ...dest,
  };
}
