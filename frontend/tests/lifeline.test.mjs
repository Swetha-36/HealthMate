import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate } from '../src/features/lifeline/simulation.js';
import {
  buildShiftConfirmPayload,
  classifyStockLot,
  computeDeskMetrics,
  computeStockCounts,
  defaultCooldownDate,
  formatDistance,
  getDonorRestStatus,
  isFreshTimestamp,
  isValidDistance,
  matchesStockTab,
  reconcileHoldConfirmation,
  timeAgo,
} from '../src/features/lifeline/helpers.js';
import {
  createAlertDeduper,
  readExpoProjectId,
  resolveLifelineNotification,
} from '../src/features/lifeline/notificationHelpers.js';

test('training requires bank review and separates arrival from donation',()=>{
 let db=null,sequence=0;
 const run=(path,p)=>{const {next,result}=simulate(db,path,p,()=>String(++sequence));db=next;return result};
 run('donor',{group:'A+',available:true});
 const {id}=run('cases',{units:1,group:'A+',proof:'photograph'});
 assert.equal(db.alerts.length,0);
 assert.equal(JSON.stringify(db).includes('photograph'),false);
 const change=(action,extra={})=>run('cases/'+id,{action,...extra});
 change('verify');change('accept');
 const pass=db.alerts[0].token;
 change('scan',{token:pass});
 assert.equal(db.cases[0].filled,0);
 assert.throws(()=>change('scan',{token:pass}));
 change('donated',{token:db.cases[0].checks[0],units:1});
 assert.equal(db.cases[0].state,'FULFILLED');
 assert.equal(db.alerts.length,0);
});
test('training prevents double reservation and restores stock after release',()=>{
 let n=0;const key=()=>String(++n);
 const db=simulate(null,'stock',{name:'Training',count:1},key).next;
 const p={id:db.items[0].id,version:1,units:1};
 const hold=simulate(db,'holds',p,key).result;
 assert.throws(()=>simulate(db,'holds',p,key));
 simulate(db,'holds/'+hold.id+'/release',{},key);
 assert.equal(db.items[0].available,1);
});

test('simulation parity: accept token, default 90/14d cooldown, radar anonymization, handoverCode & bridges', () => {
  let db = null;
  let seq = 0;
  const run = (path, p) => {
    const { next, result } = simulate(db, path, p, () => String(++seq).padStart(4, '0'));
    db = next;
    return result;
  };
  run('donor', { group: 'O+', available: true, lat: 17.0, lon: 78.0 });
  const { id: sdpId } = run('cases', {
    units: 1,
    group: 'O+',
    product: 'SDP',
    ward: 'ICU-9',
    owner: 'user_secret',
    member: 'mem_secret',
    proof: 'photo',
  });
  run('cases/' + sdpId, { action: 'verify' });

  // 0 accepted donors -> bridge/requester fails
  assert.throws(() => run('bridge/requester/' + sdpId, {}));

  // Radar contains only anonymized keys (no ward, owner, member)
  const board = run('board');
  assert.equal(board.masked, true);
  assert.equal(board.radar.length, 1);
  assert.deepEqual(Object.keys(board.radar[0]).sort(), [
    'bank',
    'critical',
    'distance',
    'group',
    'id',
    'product',
    'remaining',
  ]);
  assert.equal('ward' in board.radar[0], false);
  assert.equal('owner' in board.radar[0], false);
  assert.equal('member' in board.radar[0], false);

  // accept returns token directly
  const accepted = run('cases/' + sdpId, { action: 'accept' });
  assert.ok(accepted.token);
  assert.equal(db.cases[0].donors.length, 1);
  assert.equal(db.cases[0].donors[0].alias, 'Donor #1');

  // bridge/requester succeeds after donor accepts
  assert.deepEqual(run('bridge/requester/' + sdpId, {}), { ok: true });

  // donated without until auto-sets +14d for SDP
  run('cases/' + sdpId, { action: 'scan', token: accepted.token });
  run('cases/' + sdpId, { action: 'donated', token: db.cases[0].checks[0], units: 1 });
  const sdpDays = Math.round((Date.parse(db.donor.until + 'T00:00:00Z') - Date.parse(db.donor.last + 'T00:00:00Z')) / 86400000);
  assert.equal(sdpDays, 14);

  // donated without until auto-sets +90d for PRBC
  run('donor', { group: 'O+', available: true, lat: 17.0, lon: 78.0 });
  const { id: prbcId } = run('cases', { units: 1, group: 'O+', product: 'PRBC', proof: 'photo' });
  run('cases/' + prbcId, { action: 'verify' });
  const prbcAcc = run('cases/' + prbcId, { action: 'accept' });
  run('cases/' + prbcId, { action: 'scan', token: prbcAcc.token });
  const prbcCase = db.cases.find((c) => c.id === prbcId);
  run('cases/' + prbcId, { action: 'donated', token: prbcCase.checks[0], units: 1 });
  const prbcDays = Math.round((Date.parse(db.donor.until + 'T00:00:00Z') - Date.parse(db.donor.last + 'T00:00:00Z')) / 86400000);
  assert.equal(prbcDays, 90);

  // transport + bridge/ambulance + beds handoverCode
  assert.throws(() => run('bridge/ambulance', { receipt: 'x'.repeat(32) }));
  const ride = run('transport', { fleet: 'ALS' });
  assert.equal(ride.masked, true);
  assert.deepEqual(run('bridge/ambulance', { receipt: 'x'.repeat(32) }), { ok: true });
  const bed = run('beds/' + ride.id, {});
  assert.match(bed.handoverCode, /^ER-HOLD-[A-F0-9]{4}$/);
  assert.equal(run('track', { receipt: 'x'.repeat(32) }).handoverCode, bed.handoverCode);
});

test('helpers: timeAgo, distance null-safety, and freshness cutoffs', () => {
  const now = Date.parse('2026-12-29T12:00:00Z');
  assert.equal(timeAgo(null, now), 'Unknown');
  assert.equal(timeAgo('not-a-date', now), 'Unknown');
  assert.equal(timeAgo('2026-12-29T11:59:30Z', now), 'Just now');
  assert.equal(timeAgo('2026-12-29T11:48:00Z', now), '12 min ago');
  assert.equal(timeAgo('2026-12-29T09:00:00Z', now), '3 hrs ago');
  assert.ok(timeAgo('2026-12-29T12:15:00Z', now).startsWith('Scheduled · '));
  assert.notEqual(timeAgo('2026-12-27T12:00:00Z', now), 'Just now');

  assert.equal(isValidDistance(0), true);
  assert.equal(formatDistance(0), '0 km');
  assert.equal(formatDistance(2.34), '2.3 km');
  assert.equal(isValidDistance(null), false);
  assert.equal(formatDistance(null), null);
  assert.equal(formatDistance(undefined), null);
  assert.equal(formatDistance(-1), null);
  assert.equal(formatDistance(NaN), null);

  assert.equal(isFreshTimestamp('2026-12-29T11:59:00Z', 120000, now), true);
  assert.equal(isFreshTimestamp('2026-12-29T11:57:00Z', 120000, now), false);
  assert.equal(isFreshTimestamp(null, 120000, now), false);
});

test('helpers: stock predicate consistency, shift payload, donor cooldowns, desk KPIs & hold reconciliation', () => {
  const lots = [
    { id: 'a', count: 5, available: 5, version: 1, blocked: false }, // in
    { id: 'b', count: 5, available: 3, version: 2, blocked: false }, // low due to hold
    { id: 'c', count: 1, available: 1, version: 1, blocked: false }, // low
    { id: 'd', count: 2, available: 0, version: 4, blocked: false }, // out (all held)
    { id: 'e', count: 6, available: 0, version: 3, blocked: true }, // blocked
  ];
  assert.equal(classifyStockLot(lots[0]), 'in');
  assert.equal(classifyStockLot(lots[1]), 'low');
  assert.equal(classifyStockLot(lots[2]), 'low');
  assert.equal(classifyStockLot(lots[3]), 'out');
  assert.equal(classifyStockLot(lots[4]), 'blocked');

  const counts = computeStockCounts(lots);
  assert.deepEqual(counts, {
    All: 5,
    'In stock': 1,
    'Low stock': 2,
    'Out of stock': 1,
    blocked: 1,
  });
  assert.equal(lots.filter((l) => matchesStockTab(l, 'All')).length, 5);
  assert.equal(lots.filter((l) => matchesStockTab(l, 'In stock')).length, 1);
  assert.equal(lots.filter((l) => matchesStockTab(l, 'Low stock')).length, 2);
  assert.equal(lots.filter((l) => matchesStockTab(l, 'Out of stock')).length, 1);
  assert.equal(computeStockCounts(null), null);

  const shiftPayload = buildShiftConfirmPayload(lots, {
    b: { id: 'b', version: 2, count: 8 },
  });
  assert.equal(shiftPayload.length, 4); // blocked lot 'e' excluded
  assert.equal(shiftPayload.some((x) => x.id === 'e'), false);
  assert.deepEqual(shiftPayload.find((x) => x.id === 'b'), { id: 'b', version: 2, count: 8 });

  const now = Date.parse('2026-12-29T12:00:00Z');
  assert.equal(defaultCooldownDate('SDP', now), '2027-01-12');
  assert.equal(defaultCooldownDate('PRBC', now), '2027-03-29');
  assert.equal(getDonorRestStatus('2026-12-25', now).blocked, true); // 4 days ago
  assert.equal(getDonorRestStatus('2026-12-30', now).isFuture, true);
  assert.equal(getDonorRestStatus('2026-12-01', now).blocked, false); // 28 days ago
  assert.equal(getDonorRestStatus('2026-12-01', now).warning, true);
  assert.equal(getDonorRestStatus('2026-08-01', now).warning, false);

  // Desk metrics exclude external transfers and distinguish failed fetch (null) from zero
  assert.equal(computeDeskMetrics(null), null);
  assert.deepEqual(
    computeDeskMetrics([
      { state: 'VERIFIED', external: false },
      { state: 'VERIFIED', external: true },
      { state: 'PENDING', external: false },
      { state: 'FULFILLED', external: false },
      { state: 'PENDING', external: true },
    ]),
    { activeSos: 1, pendingReviews: 1, fulfilled: 1 },
  );

  // Hold confirmation reconciles against refreshed holds list
  const pending = { id: 'hold_1', expires: '2026-12-29T12:10:00Z', units: 2, lotName: 'Meropenem' };
  const unreconciled = reconcileHoldConfirmation(pending, []);
  assert.equal(unreconciled.reconciled, false);
  assert.equal(unreconciled.units, 2);
  const reconciled = reconcileHoldConfirmation(pending, [
    { id: 'hold_1', expires: '2026-12-29T12:10:05Z', units: 2 },
  ]);
  assert.equal(reconciled.reconciled, true);
  assert.equal(reconciled.expires, '2026-12-29T12:10:05Z');
});

test('notificationHelpers: strict allowlisting, medicine coexistence, deduper & projectId check', () => {
  // Only explicit Lifeline screen payloads route to Lifeline
  assert.deepEqual(resolveLifelineNotification({ screen: 'Lifeline' }), { route: 'Lifeline' });
  assert.deepEqual(resolveLifelineNotification({ screen: ' Lifeline ' }), { route: 'Lifeline' });

  // Medicine & appointment reminders must never be hijacked by Lifeline bridge
  assert.equal(
    resolveLifelineNotification({ type: 'MEDICINE_REMINDER', screen: 'Lifeline', medicineId: 'm1' }),
    null,
  );
  assert.equal(resolveLifelineNotification({ type: 'APPOINTMENT_REMINDER', screen: 'Lifeline' }), null);

  // Unknown/malformed/missing payloads rejected
  assert.equal(resolveLifelineNotification(null), null);
  assert.equal(resolveLifelineNotification(undefined), null);
  assert.equal(resolveLifelineNotification({ screen: 'BloodDesk' }), null);
  assert.equal(resolveLifelineNotification({ screen: 'https://evil.example' }), null);
  assert.equal(resolveLifelineNotification({}), null);

  // Alert deduper suppresses rapid duplicate push+poll triggers, resets cleanly on logout
  const deduper = createAlertDeduper(15000);
  assert.equal(deduper.shouldProcess('tap:r1:Lifeline', 1000), true);
  assert.equal(deduper.shouldProcess('tap:r1:Lifeline', 5000), false);
  assert.equal(deduper.shouldProcess('tap:r1:Lifeline', 17000), true);
  assert.equal(deduper.shouldProcess('', 20000), false);
  deduper.reset();
  assert.equal(deduper.shouldProcess('tap:r1:Lifeline', 18000), true);

  // Expo projectId helper reads config without fabricating values
  assert.equal(readExpoProjectId({}), null);
  assert.equal(readExpoProjectId({ expoConfig: { extra: { eas: { projectId: '  ' } } } }), null);
  assert.equal(
    readExpoProjectId({ expoConfig: { extra: { eas: { projectId: 'proj-abc-123' } } } }),
    'proj-abc-123',
  );
  assert.equal(readExpoProjectId({ easConfig: { projectId: 'eas-xyz' } }), 'eas-xyz');
});
