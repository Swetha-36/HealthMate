import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Only substitute the native bridge. Exercise the actual service and timers.
const hooks = registerHooks({
  resolve(name, context, next) {
    const stub = {
      'react-native': 'export const NativeModules={}, Platform={OS:"ios"}',
      'expo-speech': 'export const calls=[];export const stop=async()=>{};export const speak=(text,opts)=>calls.push({text,opts})',
    }[name];
    return stub ? { url: 'data:text/javascript,' + encodeURIComponent(stub), shortCircuit: true }
      : next(name, context);
  },
});
const { speakReplyText, stopSpokenReply, startVoiceDictation } = await import('../src/services/medminiSpeechService.js');
const { calls } = await import('expo-speech');
const { Platform } = await import('react-native');
hooks.deregister();

for (const os of ['ios', 'android']) {
  test(os + ' only speaks the latest reply and ignores stale events', async () => {
    Platform.OS = os;
    calls.length = 0;
    const events = [];
    const callbacks = {
      onStart: () => events.push('start'),
      onDone: () => events.push('done'),
      onError: () => events.push('error'),
    };
    speakReplyText('old', callbacks);
    speakReplyText('current', callbacks);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(calls.map(c => c.text), ['current']);
    const { opts } = calls[0];
    assert.equal(opts.volume, 1);
    assert.equal(opts.useApplicationAudioSession, os === 'ios' ? false : undefined);
    assert.deepEqual(events, []);
    opts.onStart();
    stopSpokenReply();
    opts.onDone();
    opts.onError();
    assert.deepEqual(events, ['start']);
    speakReplyText('retry', callbacks);
    await new Promise(resolve => setImmediate(resolve));
    calls[1].opts.onError();
    calls[1].opts.onDone();
    assert.deepEqual(events, ['start', 'error']);
  });
}

test('an unresponsive speech engine times out and cannot start late', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let error;
  speakReplyText('hello', { onError: msg => { error = msg; }, onStart: () => assert.fail() });
  await new Promise(resolve => setImmediate(resolve));
  t.mock.timers.tick(8000);
  assert.match(error, /did not start/);
  calls.at(-1).opts.onStart();
});

test('dictation distinguishes final commands from partial speech and cancellation', async () => {
  const original = globalThis.expo;
  const listeners = new Map();
  const mock = {
    start() {}, stop() {}, abort() { listeners.get('end')(); },
    addListener(type, handler) {
      listeners.set(type,handler);
      return {remove:()=>listeners.delete(type)};
    },
    requestPermissionsAsync:async()=>({granted:true}),
  };
  try {
    Platform.OS = 'android';
    globalThis.expo = {modules:{ExpoSpeechRecognition:mock}};
    for (const [isFinal,cancel] of [[true,false],[false,false],[true,true]]) {
      let result;
      const session = await startVoiceDictation({onComplete: value=>{result=value;}});
      listeners.get('result')({isFinal,results:[{transcript:'open vitals'}]});
      if (cancel) session.abort();
      else listeners.get('end')();
      assert.equal(result.confirmed,isFinal && !cancel);
      assert.equal(listeners.size,0);
    }
  } finally { globalThis.expo = original; }
});
