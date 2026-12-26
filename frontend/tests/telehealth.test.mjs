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
        'const s = globalThis.__HM_TH_STORE__; export default { getItem: async (k) => (s.has(k) ? s.get(k) : null), setItem: async (k, v) => { s.set(k, String(v)); }, removeItem: async (k) => { s.delete(k); }, clear: async () => { s.clear(); } };',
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

globalThis.__HM_TH_STORE__ = memStore;

const { classifyNetworkQuality, getRtcCapabilities } = await import('../src/features/telehealth/telehealthRtcService.js');
const {
  buildVisitBriefCardPayload,
  buildVitalsCardPayload,
  formatDurationSeconds,
  groupMessagesWithDates,
  reconcileMessageList,
  telehealthChatService,
} = await import('../src/features/telehealth/telehealthChatService.js');
const { setRuntimeBackendConfig } = await import('../src/services/apiClient.js');

hooks.deregister();

test('RTC capabilities and network quality classify accurately without crashing in Node/Expo Go', () => {
  assert.equal(getRtcCapabilities().mode, 'simulated_stage');
  assert.equal(classifyNetworkQuality({ rttMs: 65, packetLossPct: 0.2 }), 'HD');
  assert.equal(classifyNetworkQuality({ rttMs: 220, packetLossPct: 2.0 }), 'Good');
  assert.equal(classifyNetworkQuality({ rttMs: 490, packetLossPct: 6.0 }), 'Weak');
});

test('chat helpers format duration, group messages, and reconcile optimistic clientTempId', () => {
  assert.equal(formatDurationSeconds(0), '00:00');
  assert.equal(formatDurationSeconds(185), '03:05');
  assert.equal(formatDurationSeconds(3725), '1:02:05');

  const nowIso = '2026-12-26T10:00:00.000Z';
  const laterIso = '2026-12-26T10:00:30.000Z';
  const grouped = groupMessagesWithDates([
    { id: '1', senderRole: 'patient', body: 'Hi', createdAt: nowIso },
    { id: '2', senderRole: 'patient', body: 'How are you?', createdAt: laterIso },
  ]);
  assert.equal(grouped[0].kind, 'date');
  assert.equal(grouped[1].groupedWithPrev, false);
  assert.equal(grouped[2].groupedWithPrev, true);

  const reconciled = reconcileMessageList(
    [{ id: 'tmp_1', clientTempId: 'tmp_1', body: 'Hello', deliveryState: 'sending' }],
    { id: 'cmsg_99', clientTempId: 'tmp_1', body: 'Hello', deliveredAt: nowIso }
  );
  assert.equal(reconciled.length, 1);
  assert.equal(reconciled[0].id, 'cmsg_99');
  assert.equal(reconciled[0].deliveryState, undefined);
});

test('clinical card builders format vitals and visit brief with conditional pregnancy week', () => {
  const vitalsCard = buildVitalsCardPayload({
    latestByMetric: {
      BP: { metricType: 'BP', valuePrimary: 118, valueSecondary: 76, statusLevel: 'GREEN', statusLabel: 'Normal' },
      GLUCOSE: { metricType: 'GLUCOSE', valuePrimary: 104, statusLevel: 'AMBER', statusLabel: 'Borderline' },
    },
  });
  assert.equal(vitalsCard.entries.length, 2);
  assert.equal(vitalsCard.entries[0].value, '118/76 mmHg');

  const femaleBrief = buildVisitBriefCardPayload(
    { fullName: 'Ananya Rao', gender: 'Female', bloodGroup: 'B-', allergies: 'None' },
    [{ name: 'IFA', dosage: '60 mg', status: 'Active' }],
    null,
    { isActive: true, currentWeek: 24, trimesterLabel: 'Trimester 2' }
  );
  assert.equal(femaleBrief.pregnancyWeek, 24);

  const maleBrief = buildVisitBriefCardPayload(
    { fullName: 'Arjun Mehta', gender: 'Male', bloodGroup: 'A+' },
    [],
    null,
    { isActive: true, currentWeek: 24, trimesterLabel: 'Trimester 2' }
  );
  assert.equal(maleBrief.pregnancyWeek, null);
});

test('telehealthChatService LOCAL AsyncStorage round-trip supports send, unread, read, and call events', async () => {
  setRuntimeBackendConfig({ enabled: false });
  memStore.clear();

  const sent = await telehealthChatService.sendMessage('appt_1', {
    messageType: 'text',
    body: 'Checking morning blood pressure',
    senderRole: 'patient',
    senderName: 'Eleanor Vance',
  });
  assert.ok(sent.id);

  const docUnread = await telehealthChatService.getUnreadSummary({ viewerRole: 'doctor' });
  assert.equal(docUnread.totalUnread, 1);
  assert.equal(docUnread.byAppointment.appt_1, 1);

  const readRes = await telehealthChatService.markAsRead('appt_1', { readerRole: 'doctor' });
  assert.equal(readRes.updatedCount, 1);
  assert.equal((await telehealthChatService.getUnreadSummary({ viewerRole: 'doctor' })).totalUnread, 0);

  const evtRes = await telehealthChatService.recordCallEvent('appt_1', {
    eventType: 'ended',
    durationSeconds: 760,
  });
  assert.match(evtRes.systemMessage.body, /12:40/);
});
