import test from 'node:test';
import assert from 'node:assert/strict';
import { doseOverview } from '../src/utils/doseOverview.js';

const entries = Object.freeze(
  ['Taken', 'Unconfirmed', 'Pending', 'Scheduled', 'Snoozed', 'Skipped'].map((status, i) =>
    Object.freeze({ doseKey: String(i), status }),
  ),
);

test('overview handles an empty schedule and completed days', () => {
  assert.deepEqual(doseOverview([]), { selected: null, taken: 0, pending: 0, percent: 0 });
  assert.equal(doseOverview([entries[0]]).percent, 100);
  assert.equal(doseOverview([entries[5]]).selected.status, 'Skipped');
});

test('priority and counts follow the current schedule without changing it', () => {
  const result = doseOverview(entries);
  assert.equal(result.selected.status, 'Pending');
  assert.equal(result.pending, 3);
  assert.equal(result.taken, 1);
  assert.equal(result.percent, 17);
  assert.equal(doseOverview(entries, '4').selected.status, 'Snoozed');
  assert.equal(doseOverview(entries, 'old').selected.status, 'Pending');
  assert.equal(doseOverview([entries[1], entries[3]]).selected.status, 'Unconfirmed');
});
