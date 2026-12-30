import { NativeModules, Platform } from 'react-native';
import * as Speech from 'expo-speech';
import { API_ENDPOINTS, getAuthToken, getEffectiveApiBaseUrl, isRemoteEnabled } from './apiClient.js';

const MAX_COMPOSER_CHARS = 400;
const MAX_TTS_CACHE_ENTRIES = 50;

let activeSpeechEpoch = 0;
let webUtteranceRef = null;
let webAudioRef = null;
let pendingStop = Promise.resolve();
let startTimer = null;

// Client-side audio URL cache so repeated tutorial steps play in 0 ms
const clientTtsAudioCache = new Map();

function clearStartTimer() {
  if (startTimer != null) clearTimeout(startTimer);
  startTimer = null;
}

function getWebSpeechRecognitionCtor() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') {
    return null;
  }
  const win = /** @type {any} */ (window);
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function getNativeSpeechRecognitionModule() {
  if (Platform.OS === 'web') return null;
  const g = /** @type {any} */ (globalThis);
  const candidate =
    g?.expo?.modules?.ExpoSpeechRecognition ||
    NativeModules?.ExpoSpeechRecognition ||
    null;
  if (
    candidate &&
    typeof candidate.start === 'function' &&
    typeof candidate.stop === 'function'
  ) {
    return candidate;
  }
  return null;
}

function storeAudioBlobUrl(key, url) {
  if (clientTtsAudioCache.has(key)) {
    clientTtsAudioCache.delete(key);
  } else if (clientTtsAudioCache.size >= MAX_TTS_CACHE_ENTRIES) {
    const oldestKey = clientTtsAudioCache.keys().next().value;
    if (oldestKey !== undefined) {
      const oldUrl = clientTtsAudioCache.get(oldestKey);
      if (oldUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        try {
          URL.revokeObjectURL(oldUrl);
        } catch {
          // ignore
        }
      }
      clientTtsAudioCache.delete(oldestKey);
    }
  }
  clientTtsAudioCache.set(key, url);
}

/**
 * Checks whether local text-to-speech playback is available on this runtime.
 */
export function isTextToSpeechSupported() {
  if (Platform.OS === 'web') {
    return (
      typeof window !== 'undefined' &&
      ('Audio' in window ||
        ('speechSynthesis' in window &&
          typeof /** @type {any} */ (window).SpeechSynthesisUtterance === 'function'))
    );
  }
  return typeof Speech?.speak === 'function';
}

/**
 * Unlocks Web Audio / speech playback after an explicit user tap gesture.
 */
export function unlockAudioPlayback() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    if (window.speechSynthesis && typeof window.speechSynthesis.resume === 'function') {
      window.speechSynthesis.resume();
    }
  } catch {
    // ignore browser restriction
  }
}

/**
 * Stops any ongoing spoken reply and invalidates stale playback callbacks.
 */
export function stopSpokenReply() {
  clearStartTimer();
  activeSpeechEpoch += 1;
  webUtteranceRef = null;
  if (webAudioRef) {
    try {
      webAudioRef.pause();
      webAudioRef.currentTime = 0;
    } catch {
      // ignore cleanup error
    }
    webAudioRef = null;
  }
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    } else if (typeof Speech?.stop === 'function') {
      pendingStop = Promise.resolve(Speech.stop()).catch(() => {});
    }
  } catch {
    // Ignore platform speech cleanup failures
  }
}

function speakLocalFallback(cleaned, requestedLang, epoch, callbacks) {
  const safeStart = () => {
    if (epoch !== activeSpeechEpoch) return;
    clearStartTimer();
    callbacks.onStart?.();
  };
  const finish = (message = '') => {
    if (epoch !== activeSpeechEpoch) return;
    clearStartTimer();
    activeSpeechEpoch += 1;
    webUtteranceRef = null;
    if (message) callbacks.onError?.(message);
    else callbacks.onDone?.();
  };
  const safeDone = () => finish();
  const safeErr = (msg) => finish(msg);

  startTimer = setTimeout(() => {
    if (epoch !== activeSpeechEpoch) return;
    stopSpokenReply();
    callbacks.onError?.('Speech did not start. Check your speech settings and retry.');
  }, 8000);

  try {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        safeErr('Speech playback is unavailable in this browser.');
        return epoch;
      }
      const Utterance = /** @type {any} */ (window).SpeechSynthesisUtterance;
      const u = new Utterance(cleaned);
      const preferredLang = requestedLang || 'en-IN';
      u.lang = preferredLang;
      const voices = window.speechSynthesis.getVoices?.() || [];
      const indianVoice =
        voices.find((v) => String(v.lang || '').toLowerCase() === preferredLang.toLowerCase()) ||
        voices.find((v) => String(v.lang || '').toLowerCase().startsWith('en-in'));
      if (indianVoice) u.voice = indianVoice;
      u.rate = 0.96;
      u.pitch = 1.02;
      u.onstart = safeStart;
      u.onend = safeDone;
      u.onerror = (ev) => {
        if (ev?.error === 'not-allowed') {
          clearStartTimer();
          activeSpeechEpoch += 1;
          callbacks.onAutoplayBlocked?.();
          return;
        }
        safeErr('Could not play spoken reply in this browser.');
      };
      webUtteranceRef = u;
      /** @type {any} */ (window).speechSynthesis.speak(u);
      return epoch;
    }

    // Wait for cancellation before starting a replacement utterance.
    pendingStop
      .then(() => {
        if (epoch !== activeSpeechEpoch) return;
        Speech.speak(cleaned, {
          language: requestedLang || 'en-US',
          rate: 0.96,
          pitch: 1.04,
          volume: 1,
          ...(Platform.OS === 'ios' ? { useApplicationAudioSession: false } : {}),
          onStart: safeStart,
          onDone: safeDone,
          onStopped: safeDone,
          onError: () => safeErr('Check your audio output and installed speech voices.'),
        });
      })
      .catch(() => safeErr('Speech output is unavailable right now.'));
    return epoch;
  } catch {
    safeErr('Speech output is unavailable right now.');
    return null;
  }
}

async function playWebAudioUrl(audioUrl, epoch, callbacks, fallbackFn) {
  if (epoch !== activeSpeechEpoch) return;
  try {
    const AudioCtor = /** @type {any} */ (window).Audio;
    const audio = new AudioCtor(audioUrl);
    webAudioRef = audio;
    audio.onplay = () => {
      if (epoch !== activeSpeechEpoch) return;
      clearStartTimer();
      callbacks.onStart?.();
    };
    audio.onended = () => {
      if (epoch !== activeSpeechEpoch) return;
      clearStartTimer();
      webAudioRef = null;
      activeSpeechEpoch += 1;
      callbacks.onDone?.();
    };
    audio.onerror = () => {
      if (epoch !== activeSpeechEpoch) return;
      webAudioRef = null;
      fallbackFn();
    };
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      await playPromise.catch((playErr) => {
        if (epoch !== activeSpeechEpoch) return;
        webAudioRef = null;
        if (playErr?.name === 'NotAllowedError') {
          clearStartTimer();
          activeSpeechEpoch += 1;
          callbacks.onAutoplayBlocked?.();
          return;
        }
        fallbackFn();
      });
    }
  } catch {
    if (epoch === activeSpeechEpoch) fallbackFn();
  }
}

async function tryRemoteNeuralTts(cleaned, language, epoch, callbacks) {
  if (
    Platform.OS !== 'web' ||
    !isRemoteEnabled() ||
    typeof fetch !== 'function' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return false;
  }

  const cacheKey = `${language.toLowerCase()}|${cleaned}`;
  const fallbackFn = () => speakLocalFallback(cleaned, language, epoch, callbacks);

  const cachedUrl = clientTtsAudioCache.get(cacheKey);
  if (cachedUrl) {
    await playWebAudioUrl(cachedUrl, epoch, callbacks, fallbackFn);
    return true;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 2500) : null;
  try {
    const token = getAuthToken();
    const res = await fetch(`${getEffectiveApiBaseUrl()}${API_ENDPOINTS.MEDMINI_TTS}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ text: cleaned.slice(0, 500), language }),
      ...(controller ? { signal: controller.signal } : {}),
    });
    if (epoch !== activeSpeechEpoch) return true;
    const contentType = String(res.headers?.get?.('content-type') || '').toLowerCase();
    if (!res.ok || !contentType.includes('audio/')) {
      return false;
    }
    const blob = await res.blob();
    if (epoch !== activeSpeechEpoch || !blob || blob.size === 0) return false;
    const objectUrl = URL.createObjectURL(blob);
    storeAudioBlobUrl(cacheKey, objectUrl);
    await playWebAudioUrl(objectUrl, epoch, callbacks, fallbackFn);
    return true;
  } catch {
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Speaks a reply aloud using ₹0-first backend neural TTS (Sarvam/Fish/edge-tts cached MP3)
 * on Web when REMOTE is enabled, falling back seamlessly to Expo Speech / Web SpeechSynthesis.
 *
 * @param {string} text
 * @param {{
 *   language?: string,
 *   onStart?: () => void,
 *   onDone?: () => void,
 *   onError?: (message: string) => void,
 *   onAutoplayBlocked?: () => void,
 * }} [callbacks]
 * @returns {number | null}
 */
export function speakReplyText(text, callbacks = {}) {
  const cleaned = String(text || '').trim();
  if (!cleaned || !isTextToSpeechSupported()) {
    return null;
  }

  const requestedLang =
    typeof callbacks.language === 'string' && callbacks.language.trim()
      ? callbacks.language.trim()
      : null;

  stopSpokenReply();
  const epoch = activeSpeechEpoch;

  // Keep synchronous native/LOCAL fast path untouched (also preserves medminiSpeech.test.mjs)
  if (Platform.OS !== 'web' || !isRemoteEnabled()) {
    return speakLocalFallback(cleaned, requestedLang, epoch, callbacks);
  }

  const lang = requestedLang || 'en-IN';
  tryRemoteNeuralTts(cleaned, lang, epoch, callbacks).then((handled) => {
    if (!handled && epoch === activeSpeechEpoch) {
      speakLocalFallback(cleaned, lang, epoch, callbacks);
    }
  });
  return epoch;
}

/**
 * Reports genuine runtime speech-to-text availability without fabricating
 * support in Expo Go or unsupported web browsers.
 */
export function getVoiceInputCapabilities() {
  const webCtor = getWebSpeechRecognitionCtor();
  if (Platform.OS === 'web') {
    if (webCtor) {
      return {
        available: true,
        engine: 'web_speech_api',
        mayTransmitAudio: true,
        disclosureText:
          'Your browser sends dictated audio to its configured speech recognition service to turn words into text. Clear navigation commands open screens automatically. Review other text before sending. HealthMate does not store audio.',
      };
    }
    return {
      available: false,
      engine: 'none',
      mayTransmitAudio: false,
      unavailableMessage:
        'In-app voice dictation is unavailable in this browser. Type your question or use your keyboard’s dictation key.',
    };
  }

  const nativeMod = getNativeSpeechRecognitionModule();
  if (nativeMod) {
    return {
      available: true,
      engine: 'native_speech_recognition',
      mayTransmitAudio: true,
      disclosureText:
        'Your device uses Apple/Google speech recognition to transcribe your voice into editable text. Clear navigation commands open screens automatically. Review other text before sending. HealthMate does not store audio.',
    };
  }

  return {
    available: false,
    engine: 'expo_go_or_unlinked',
    mayTransmitAudio: false,
    unavailableMessage:
      'In-app voice dictation requires a development build with expo-speech-recognition. Use your device keyboard’s microphone key or type your question.',
  };
}

/**
 * Combines preserved draft text with recognized speech text within composer limits.
 * @param {string} draftText
 * @param {string} recognizedText
 * @returns {string}
 */
export function combineDraftAndTranscript(draftText, recognizedText) {
  const base = String(draftText || '').trim();
  const next = String(recognizedText || '').trim();
  if (!base) return next.slice(0, MAX_COMPOSER_CHARS);
  if (!next) return base.slice(0, MAX_COMPOSER_CHARS);
  return `${base} ${next}`.trim().slice(0, MAX_COMPOSER_CHARS);
}

/**
 * Maps speech recognition error codes into clear, actionable recovery copy.
 * @param {string} code
 * @returns {string}
 */
export function mapSpeechErrorMessage(code) {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone or speech permission was denied. Enable access in settings or type your question instead.';
    case 'no-speech':
      return 'No speech was detected. Try again or type your question.';
    case 'network':
      return 'Voice dictation needs a connection on this browser/device right now. Type your question instead.';
    case 'audio-capture':
      return 'No microphone input was detected. Check your microphone or type your question.';
    case 'aborted':
      return 'Voice dictation cancelled.';
    default:
      return 'Voice input is unavailable right now. Use your keyboard’s dictation key or type your question.';
  }
}

/**
 * Starts a single speech recognition session after explicit user disclosure approval.
 * Automatically stops spoken TTS output first to prevent audio feedback loops.
 */
export async function startVoiceDictation(options = {}) {
  const {
    initialDraft = '',
    language = 'en-IN',
    onStart,
    onInterimText,
    onComplete,
    onError,
  } = options;

  stopSpokenReply();

  const caps = getVoiceInputCapabilities();
  if (!caps.available) {
    onError?.(caps.unavailableMessage);
    return null;
  }

  if (caps.engine === 'web_speech_api') {
    const Ctor = getWebSpeechRecognitionCtor();
    if (!Ctor) {
      onError?.(caps.unavailableMessage);
      return null;
    }

    const recognition = new Ctor();
    recognition.lang = language || 'en-IN';
    recognition.interimResults = true;
    recognition.continuous = false;

    let finished = false;
    let cancelled = false;
    let latestTranscript = '';
    let confirmed = false;

    const finalize = (feedback, errorCode = null) => {
      if (finished) return;
      finished = true;
      if (errorCode && errorCode !== 'aborted' && errorCode !== 'no-speech') {
        onError?.(mapSpeechErrorMessage(errorCode));
        return;
      }
      const hasResult = latestTranscript.trim().length > 0;
      const finalText = cancelled
        ? initialDraft
        : combineDraftAndTranscript(initialDraft, latestTranscript);
      onComplete?.({
        cancelled,
        hasResult,
        confirmed: confirmed && !errorCode && !cancelled,
        finalText,
        feedback,
      });
    };

    recognition.onresult = (event) => {
      if (finished || cancelled) return;
      const text = Array.from(event.results || [], (r) => r?.[0]?.transcript || '')
        .join(' ')
        .trim();
      confirmed = Array.from(event.results || []).every(r => r.isFinal === true);
      latestTranscript = text;
      if (text) {
        onInterimText?.(combineDraftAndTranscript(initialDraft, text));
      }
    };

    recognition.onerror = (event) => {
      const code = event?.error || 'unknown';
      finalize(mapSpeechErrorMessage(code), code);
    };

    recognition.onend = () => {
      if (cancelled) {
        finalize('Voice dictation cancelled.');
      } else if (latestTranscript.trim()) {
        finalize('Review your text below, then tap Send.');
      } else {
        finalize('No speech detected. Try again or type your question.');
      }
    };

    try {
      onStart?.();
      recognition.start();
    } catch {
      onError?.('Could not start voice dictation. Please type your question.');
      return null;
    }

    return {
      stop: () => {
        try {
          recognition.stop();
        } catch {
          finalize('Stopped dictation.');
        }
      },
      abort: () => {
        cancelled = true;
        try {
          recognition.abort();
        } catch {
          finalize('Voice dictation cancelled.');
        }
      },
    };
  }

  const nativeMod = getNativeSpeechRecognitionModule();
  if (nativeMod) {
    try {
      if (typeof nativeMod.requestPermissionsAsync === 'function') {
        const perm = await nativeMod.requestPermissionsAsync();
        if (!perm?.granted) {
          onError?.(mapSpeechErrorMessage('not-allowed'));
          return null;
        }
      }

      if (options.isCurrent && !options.isCurrent()) return null;
      let confirmed = false;
      let finished = false;
      let cancelled = false;
      let latestTranscript = '';
      const subs = [];

      const cleanup = () => {
        subs.forEach((s) => s?.remove?.());
        subs.length = 0;
      };

      const finishNative = (feedback, errorCode = null) => {
        if (finished) return;
        finished = true;
        cleanup();
        if (errorCode && errorCode !== 'aborted' && errorCode !== 'no-speech') {
          onError?.(mapSpeechErrorMessage(errorCode));
          return;
        }
        onComplete?.({
          cancelled,
          confirmed: confirmed && !errorCode && !cancelled,
          hasResult: Boolean(latestTranscript.trim()),
          finalText: cancelled
            ? initialDraft
            : combineDraftAndTranscript(initialDraft, latestTranscript),
          feedback,
        });
      };

      if (typeof nativeMod.addListener === 'function') {
        subs.push(
          nativeMod.addListener('result', (event) => {
            if (finished || cancelled) return;
            const text = event?.results?.[0]?.transcript || '';
            confirmed = event?.isFinal === true && Boolean(text);
            if (text) {
              latestTranscript = text;
              onInterimText?.(combineDraftAndTranscript(initialDraft, text));
            }
          }),
          nativeMod.addListener('error', (event) => {
            const code = event?.error || 'unknown';
            finishNative(mapSpeechErrorMessage(code), code);
          }),
          nativeMod.addListener('end', () => {
            if (cancelled) {
              finishNative('Voice dictation cancelled.');
            } else if (latestTranscript.trim()) {
              finishNative('Review your text below, then tap Send.');
            } else {
              finishNative('No speech detected. Try again or type your question.');
            }
          }),
        );
      }

      onStart?.();
      await nativeMod.start({
        lang: language || 'en-IN',
        interimResults: true,
        requiresOnDeviceRecognition: true,
        addsPunctuation: true,
      });

      return {
        stop: () => {
          try {
            nativeMod.stop();
          } catch {
            finishNative('Stopped dictation.');
          }
        },
        abort: () => {
          cancelled = true;
          try {
            if (typeof nativeMod.abort === 'function') nativeMod.abort();
            else nativeMod.stop();
          } catch {
            finishNative('Voice dictation cancelled.');
          }
        },
      };
    } catch {
      onError?.('Could not start voice dictation on this device. Use keyboard dictation or type.');
      return null;
    }
  }

  void webUtteranceRef;
  onError?.(caps.unavailableMessage);
  return null;
}
