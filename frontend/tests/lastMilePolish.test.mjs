import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const memStore = new Map();
const speechCalls = [];
const hooks = registerHooks({
  resolve(name, context, next) {
    const stubs = {
      'react-native':
        'export const Platform = { OS: "android", select: (o) => o.android ?? o.default }; export const Linking = { openURL: async () => true }; export const Alert = { alert: () => {} }; export const Dimensions = { get: () => ({ width: 390, height: 844 }) }; export const NativeModules = {};',
      'expo-speech':
        'export const stop = async () => {}; export const speak = (text, opts) => { globalThis.__HM_SPEECH_CALLS__.push({ text, opts }); };',
      '@react-native-async-storage/async-storage':
        'const s = globalThis.__HM_LM_STORE__; export default { getItem: async (k) => (s.has(k) ? s.get(k) : null), setItem: async (k, v) => { s.set(k, String(v)); }, removeItem: async (k) => { s.delete(k); }, clear: async () => { s.clear(); } };',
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

globalThis.__HM_LM_STORE__ = memStore;
globalThis.__HM_SPEECH_CALLS__ = speechCalls;

const { getRefillStatus, normalizeStockCount, normalizeThreshold } = await import('../src/utils/refillUtils.js');
const { SUPPORTED_LOCALES, TRANSLATIONS, getLocaleMeta, getLocalizedGreeting, translate } = await import('../src/constants/i18n.js');
const { DEMO_PERSONAS, getPersonaById } = await import('../src/constants/demoPersonas.js');
const { isFemaleGender } = await import('../src/utils/pregnancyEngine.js');
const { speakReplyText } = await import('../src/services/medminiSpeechService.js');

hooks.deregister();

test('refillUtils classifies NONE, OK, LOW, OUT and computes daysLeft', () => {
  assert.equal(getRefillStatus({ pillsRemaining: null }).level, 'NONE');
  assert.equal(getRefillStatus({ pillsRemaining: null }).tracked, false);
  assert.equal(getRefillStatus({ pillsRemaining: 0, timings: ['08:00'] }).level, 'OUT');
  assert.match(getRefillStatus({ pillsRemaining: 0 }).label, /Out of stock/i);

  const low = getRefillStatus({ pillsRemaining: 4, refillThreshold: 5, timings: ['08:00', '20:00'] });
  assert.equal(low.tracked, true);
  assert.equal(low.level, 'LOW');
  assert.equal(low.daysLeft, 2);
  assert.equal(low.label, 'Refill soon • 4 left');

  const ok = getRefillStatus({ pillsRemaining: 28, refillThreshold: 5, timings: ['09:00'] });
  assert.equal(ok.level, 'OK');
  assert.equal(ok.daysLeft, 28);
  assert.equal(ok.label, '28 left');

  assert.equal(normalizeStockCount(''), null);
  assert.equal(normalizeStockCount(12.9), 12);
  assert.equal(normalizeStockCount(-3), 0);
  assert.equal(normalizeThreshold(0, 5), 5);
});

test('i18n provides full en/hi/te key parity and safe English fallback', () => {
  assert.deepEqual(SUPPORTED_LOCALES.map((l) => l.code), ['en', 'hi', 'te']);
  const enKeys = Object.keys(TRANSLATIONS.en).sort();
  assert.deepEqual(Object.keys(TRANSLATIONS.hi).sort(), enKeys);
  assert.deepEqual(Object.keys(TRANSLATIONS.te).sort(), enKeys);

  assert.equal(translate('hi', 'tab.home'), 'होम');
  assert.equal(translate('te', 'tab.home'), 'హోమ్');
  assert.equal(translate('hi', 'missing.key', 'Fallback'), 'Fallback');
  assert.equal(translate('en', 'missing.key'), 'missing.key');
  assert.equal(getLocaleMeta('hi').speechLang, 'hi-IN');
  assert.equal(getLocaleMeta('te').speechLang, 'te-IN');
  assert.equal(getLocalizedGreeting('en', new Date('2026-12-26T09:00:00')), 'Good morning');
  assert.equal(getLocalizedGreeting('hi', new Date('2026-12-26T14:00:00')), 'नमस्कार');
  assert.equal(getLocalizedGreeting('te', new Date('2026-12-26T19:00:00')), 'శుభ సాయంత్రం');
});

test('demoPersonas defines valid Eleanor, Ananya (Week 24 Rh-), and Arjun (Male Gate Test)', () => {
  assert.equal(DEMO_PERSONAS.length, 3);

  const eleanor = getPersonaById('eleanor').buildData();
  assert.equal(isFemaleGender(eleanor.profile.gender), true);
  assert.equal(eleanor.pregnancyProfile.isActive, false);
  assert.ok(eleanor.medicines.some((m) => getRefillStatus(m).level === 'LOW'));

  const ananya = getPersonaById('ananya').buildData();
  assert.equal(isFemaleGender(ananya.profile.gender), true);
  assert.equal(ananya.pregnancyProfile.isActive, true);
  assert.equal(ananya.pregnancyProfile.gestationalWeeksAtStart, 24);
  assert.equal(ananya.pregnancyProfile.rhStatus, 'Negative');
  assert.equal(ananya.profile.bloodGroup, 'B-');

  const arjun = getPersonaById('arjun').buildData();
  assert.equal(isFemaleGender(arjun.profile.gender), false);
  assert.equal(arjun.pregnancyProfile, null);
});

test('medminiSpeechService forwards optional language code to expo-speech', async () => {
  speechCalls.length = 0;
  speakReplyText('నమస్కారం', { language: 'te-IN' });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(speechCalls.length, 1);
  assert.equal(speechCalls[0].opts.language, 'te-IN');
});
