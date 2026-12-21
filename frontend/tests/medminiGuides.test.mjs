import test from 'node:test';
import assert from 'node:assert/strict';
import { findGuide, guides } from '../src/services/medminiGuides.js';
import {
  generateMedminiReply,
  selectAuthorizedSnapshot,
} from '../src/services/medminiAssistantService.js';

const snapshot = selectAuthorizedSnapshot({
  session: { signedIn: true },
  profile: { id: 'sample' },
});
const reply = (query) => generateMedminiReply({ snapshot, query, screen: 'AddMedicine' });
test('UI guidance recognises navigation and preserves safety priority', async () => {
  for (const query of [
    'How do I add a medicine?',
    'add medicine',
    'I want to add a medication',
    'where am I?',
  ]) {
    assert.equal((await reply(query)).action.type, 'guide:AddMedicine:0');
  }
  assert.equal((await reply('help me add a medicine for chest pain')).topic, 'emergency');
  assert.equal((await reply('Should I take a new medication?')).topic, 'safety');
  assert.equal(
    (await generateMedminiReply({ snapshot: { authorized: false }, query: 'add medicine' })).action,
    null,
  );
  assert.equal(findGuide("don't add medicine", 'Home'), null);
  assert.equal(findGuide('open DoctorDashboard', 'Home'), null);
});
test('routes and instructions are local, scoped and do not override existing lookups', () => {
  for (const [query, id] of [
    ['how do I upload a report', 'HealthRecords'],
    ['book a visit', 'Appointments'],
    ['edit profile', 'EditProfile'],
    ['open reminder settings', 'MedicineReminderSettings'],
    ['show me my appointments', 'visits'],
    ['where is family hub', 'FamilyHub'],
    ['open my emergency card', 'EmergencyCard'],
    ['guide me', 'MedicineDetails'],
    ['when is my next appointment', null],
    ['where are my health records', null],
    ['how many doses have I logged today', null],
  ])
    assert.equal(findGuide(query, 'MedicineDetails'), id, query);
  for (const plan of Object.values(guides)) {
    assert.ok(plan.steps.length);
    assert.ok(
      !['DoctorDashboard', 'Login', 'VideoConsultation', 'MedicineReminder'].includes(plan.route),
    );
  }
});

test('in-form questions jump to the requested section', async () => {
  for (const [q, target] of [
    ['Where do I set the time?', 'AddMedicine:1'],
    ['How can I attach my prescription?', 'AddMedicine:2'],
    ['Where is the save button?', 'AddMedicine:3'],
    ['Where can I change my emergency contact?', 'EditProfile:2'],
  ])
    assert.equal((await reply(q)).action.type, 'guide:' + target);
});
