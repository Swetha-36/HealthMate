import { test } from 'node:test';
import assert from 'node:assert/strict';
import { patientIntent, staffIntent, ordinal } from '../src/services/medminiIntent.js';

const data = {
  medicines: [
    { id: 'm1', name: 'Sample 10' },
    { id: 'm2', name: 'Sample 20' },
  ],
  documents: [
    { id: 'r1', title: 'CBC', uploadedAt: '2025-02-01' },
    { id: 'r2', title: 'Scan', uploadedAt: '2025-03-01' },
  ],
  appointments: [
    { id: 'a1', date: '2027-02-02', time: '12:00', doctorName: 'Dr Rao', status: 'Upcoming' },
  ],
  doctors: [{ id: 'd1', fullName: 'Dr Rao' }],
  members: [{ id: 'f1', relationship: 'Mother' }],
  pharmacyOrders: [{ id: 'o1', orderNumber: 'HM-218' }],
};
test('English, Telugu, Hindi and mixed navigation commands', () => {
  for (const [q, r] of [
    ['Hey Medmini, could you please take me to my appointments?', 'Appointments'],
    ['నా మందులు చూపించు', 'Medicines'],
    ['मेरी रिपोर्ट दिखा दो', 'HealthRecords'],
    ['బీపీ చూపించు', 'Vitals'],
    ['मेरा ब्लड शुगर दिखाओ', 'Vitals'],
    ['मेरी pharmacy खोलो', 'Pharmacy'],
    ['मुझे अस्पताल दिखाओ', 'NearbyHospitals'],
    ['నా అపాయింట్మెంట్లు చూపించు', 'Appointments'],
    ['show me my orders', 'Pharmacy'],
    ['ఐసీయూ ఫార్మసీ తెరువు', 'LifeStock'],
    ['visit summary', 'VisitSummary'],
    ['डॉक्टर चैट खोलो', 'Appointments'],
    ['నా కుటుంబం చూపించు', 'FamilyHub'],
  ])
    assert.equal(patientIntent(q, data)?.[0]?.route, r, q);
});
test('only scoped IDs reach the appropriate record parameter', () => {
  for (const [q, key, id] of [
    ['मेरी नवीनतम रिपोर्ट दिखाओ', 'previewId', 'r2'],
    ['నా తాజా రిపోర్ట్ చూపించు', 'previewId', 'r2'],
    ['open CBC report', 'previewId', 'r1'],
    ['मेरी अगली अपॉइंटमेंट दिखाओ', 'viewId', 'a1'],
    ['show my next appointment', 'viewId', 'a1'],
    ['show me my appointment with Dr Rao', 'viewId', 'a1'],
    ['book an appointment with Dr Rao', 'doctorId', 'd1'],
    ['అమ్మ ప్రొఫైల్ చూపించు', 'memberId', 'f1'],
    ['माँ की प्रोफ़ाइल खोलो', 'memberId', 'f1'],
    ['order HM 218', 'focusId', 'o1'],
    ['నా Sample 10 మందు చూపించు', 'medicineId', 'm1'],
  ])
    assert.equal(patientIntent(q, data, Date.parse('2026-01-01'))?.[0]?.params?.[key], id, q);
  assert.deepEqual(patientIntent('open report CBC', {}), []);
  assert.equal(patientIntent('open medicine Sample', data).length, 2);
  for (const q of ['second', 'दूसरा', 'రెండో', '२', '౨']) assert.equal(ordinal(q), 1);
});
test('no mutation, medical question, negation or unrestricted route', () => {
  for (const q of [
    'do not open my report',
    'मेरी दवा मत दिखाओ',
    'మందులు చూపించకు',
    'should I take medicines',
    'call an ambulance',
    'delete my appointment',
    'open Pharmacy and pay',
    'open DoctorDashboard',
    'start video consultation',
    'what is my blood pressure',
  ])
    assert.ok(!patientIntent(q, data)?.length, q);
});
test('staff tabs, assignments and portals require the mounted role or grant', () => {
  const h = 'hospital_admin',
    d = 'doctor',
    a = 'ambulance_staff';
  assert.equal(staffIntent('बेड दिखाओ', h, h, []).tab, 'beds');
  assert.equal(staffIntent('అందుబాటు చూపించు', d, d, []).tab, 'availability');
  assert.equal(staffIntent('open assignments', a, a, []).tab, 'assignments');
  assert.equal(
    staffIntent('show patient Priya', d, d, [{ id: 'a', patientName: 'Priya' }]).matches[0].id,
    'a'
  );
  assert.equal(staffIntent('beds', d, h, []), null);
  assert.equal(staffIntent('beds', 'patient', h, []), null);
  assert.equal(staffIntent('blood desk', h, h, []).route, undefined);
  assert.equal(staffIntent('blood desk', h, h, [], { desk: true }).route, 'BloodDesk');
  assert.equal(staffIntent('stock portal', h, h, [], { pharmacy: true }).route, 'StockPortal');
  assert.equal(staffIntent('show lot ABC', h, 'stock', []), null);
  assert.equal(staffIntent('show case 1', h, 'desk', []), null);
});
test('faculty and equipment searches stay in the requested list and preserve blood group signs', () => {
  const h = 'hospital_admin';
  const rows = [
    { id: '1', workspaceTab: 'sos', patientName: 'Rao' },
    { id: '2', workspaceTab: 'doctors', fullName: 'Rao' },
    { id: '3', workspaceTab: 'equipment', name: 'Scanner' },
  ];
  assert.deepEqual(staffIntent('doctor Rao', h, h, rows).matches, [rows[1]]);
  assert.deepEqual(staffIntent('equipment scanner', h, h, rows).matches, [rows[2]]);
  const cases = [
    { id: 'one', group: 'AB+' },
    { id: 'two', group: 'AB-' },
  ];
  assert.deepEqual(staffIntent('case AB-', h, 'desk', cases, { desk: true }).matches, [cases[1]]);
});
