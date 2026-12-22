import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SERVICE_AVAILABILITY,
  SERVICE_CATEGORIES,
  SERVICE_PAGE_ITEMS,
  SERVICE_ROUTE_NAMES,
  filterServiceCategories,
  findDirectServiceShortcut,
} from '../src/constants/servicesConfig.js';
import { findGuide, guides } from '../src/services/medminiGuides.js';

test('sidebar defines all seven ordered primary healthcare categories', () => {
  assert.deepEqual(
    SERVICE_CATEGORIES.map((c) => c.title),
    [
      'Medical Care',
      'Home Healthcare',
      'Pharmacy',
      'Diagnostics',
      'Family Care',
      'Emergency',
      'Medmini AI',
    ],
  );
  assert.equal(SERVICE_CATEGORIES.find((c) => c.id === 'medmini-ai')?.action, 'OPEN_MEDMINI');
  assert.equal(SERVICE_CATEGORIES.find((c) => c.id === 'emergency')?.category, 'emergency');
});

test('local service search matches all required keywords case-insensitively', () => {
  const expected = [
    ['Doctor', 'medical-care'],
    ['Hospital', 'medical-care'],
    ['Video consultation', 'medical-care'],
    ['Nurse', 'home-healthcare'],
    ['Caretaker', 'home-healthcare'],
    ['Physiotherapy', 'home-healthcare'],
    ['Wheelchair', 'home-healthcare'],
    ['Medicine', 'pharmacy'],
    ['Refill', 'pharmacy'],
    ['Blood test', 'diagnostics'],
    ['Scan', 'diagnostics'],
    ['Parents', 'family-care'],
    ['Ambulance', 'emergency'],
    ['Medical ID', 'emergency'],
    ['AI', 'medmini-ai'],
  ];

  for (const [query, expectedId] of expected) {
    const matches = filterServiceCategories(query);
    assert.ok(
      matches.some((item) => item.id === expectedId),
      `Expected "${query}" to match category "${expectedId}"`,
    );
  }

  assert.equal(filterServiceCategories('zzzz-nonexistent').length, 0);
  assert.equal(filterServiceCategories('   ').length, 7);

  const medical = SERVICE_CATEGORIES.find((c) => c.id === 'medical-care');
  assert.equal(findDirectServiceShortcut('hospital', medical)?.route, 'NearbyHospitals');
  const emergency = SERVICE_CATEGORIES.find((c) => c.id === 'emergency');
  assert.equal(findDirectServiceShortcut('medical id', emergency)?.route, 'EmergencyCard');
});

test('every service route defines page items and separates coming-soon items honestly', () => {
  for (const routeName of Object.values(SERVICE_ROUTE_NAMES)) {
    const items = SERVICE_PAGE_ITEMS[routeName];
    assert.ok(Array.isArray(items) && items.length > 0, `Missing items for ${routeName}`);
    for (const item of items) {
      if (item.availability === SERVICE_AVAILABILITY.COMING_SOON) {
        assert.ok(
          typeof item.detail === 'string' && item.detail.length > 10,
          `Coming-soon item ${item.id} must explain unavailable status`,
        );
      } else {
        assert.ok(item.route && item.targetType, `Available item ${item.id} must define route`);
      }
    }
  }
});

test('Medmini guides cover all six new service destinations without breaking existing lookups', () => {
  for (const routeName of Object.values(SERVICE_ROUTE_NAMES)) {
    assert.ok(Object.hasOwn(guides, routeName), `Missing guide entry for ${routeName}`);
  }

  assert.equal(findGuide('I need a nurse', 'Home'), 'HomeHealthcare');
  assert.equal(findGuide('book a blood test', 'Home'), 'Diagnostics');
  assert.equal(findGuide('order medicines', 'Home'), 'Pharmacy');
  assert.equal(findGuide('show emergency services', 'Home'), 'EmergencyServices');
  assert.equal(findGuide('where are my health records?', 'Home'), null);
});
