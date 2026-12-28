import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

test('MedMini Phase 1 spotlight targets, voice wave, replay tour, and autoplay guards are wired cleanly', () => {
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

  // 1. Launcher retains lively floating aura, proactive nudge, and regression invariants
  const launcher = read('src/components/medmini/MedminiLauncher.js');
  assert.match(launcher, /auraRing/);
  assert.match(launcher, /nudgePill/);
  assert.match(launcher, /if\s*\(!launcherVisible\)\s*\{\s*return null;/);

  // 2. SpotlightRegistry defines Home (4 steps) & Appointments (3 steps) with auto-scroll & persistence key
  const registry = read('src/components/medmini/SpotlightRegistry.js');
  assert.match(registry, /@healthmate\/medmini_tours_seen_v1/);
  for (const id of [
    'home.caring_for',
    'home.dose_overview',
    'home.quick_services',
    'home.care_modules',
    'appointments.search',
    'appointments.systems',
    'appointments.results',
  ]) {
    assert.ok(registry.includes(`'${id}'`), `Missing spotlight step id ${id}`);
  }
  assert.match(registry, /registerScrollContainer/);

  // 3. MedminiSpotlightOverlay renders 4-panel scrim, pulsing ring, voice wave, and autoplay chip
  const overlay = read('src/components/medmini/MedminiSpotlightOverlay.js');
  assert.match(overlay, /MedminiVoiceWave/);
  assert.match(overlay, /Tap to hear MedMini/);
  assert.match(overlay, /Got It!/);

  // 4. HomeScreen & AppointmentsScreen mount all 7 SpotlightTargets
  const home = read('src/screens/HomeScreen.js');
  for (const id of ['home.caring_for', 'home.dose_overview', 'home.quick_services', 'home.care_modules']) {
    assert.ok(home.includes(`id="${id}"`), `HomeScreen missing SpotlightTarget ${id}`);
  }
  const appts = read('src/screens/AppointmentsScreen.js');
  for (const id of ['appointments.search', 'appointments.systems', 'appointments.results']) {
    assert.ok(appts.includes(`id="${id}"`), `AppointmentsScreen missing SpotlightTarget ${id}`);
  }

  // 5. Chat modal & ServicesDrawer expose Replay / Interactive Tour + VoiceWave
  const modal = read('src/components/medmini/MedminiChatModal.js');
  assert.match(modal, /MedminiVoiceWave/);
  assert.match(modal, /startSpotlightTour/);
  const drawer = read('src/components/services/ServicesDrawer.js');
  assert.match(drawer, /Interactive App Tour/);

  // 6. Zero banned assistant names or hardcoded hex colors in new MedMini components
  for (const rel of [
    'src/components/medmini/MedminiVoiceWave.js',
    'src/components/medmini/MedminiLauncher.js',
    'src/components/medmini/SpotlightRegistry.js',
    'src/components/medmini/MedminiSpotlightOverlay.js',
  ]) {
    const src = read(rel);
    assert.equal(/\b(Pip|Metmini)\b/i.test(src), false, `Forbidden name in ${rel}`);
    assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(src), false, `Hardcoded hex in ${rel}`);
  }
});
