import { useAppData } from '../hooks/useAppData';
import { patientIntent, ordinal } from '../services/medminiIntent';
import { newbornScreeningService } from '../features/newbornScreening/newbornScreeningService';
import { life } from '../features/lifeline/service';
import { isActiveOrder } from '../features/pharmacy/pharmacyService';
import { isActiveCareBooking } from '../features/homeCare/homeCareService';
import { isFemaleGender } from '../utils/pregnancyEngine';
import { navigateMedmini, navigationScreens } from '../services/medminiNavigation';
import { guides, patientTabs } from '../services/medminiGuides';
import { SPOTLIGHT_TOURS } from '../components/medmini/SpotlightRegistry';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Keyboard, Platform } from 'react-native';
import {
  buildMedminiGreeting,
  generateMedminiReply,
  resolveMedminiNavigationAction,
  selectAuthorizedSnapshot,
} from '../services/medminiAssistantService';
import { getMedminiStatusLabel, MEDMINI_STATES } from '../services/medminiStateMachine';
import {
  getVoiceInputCapabilities,
  isTextToSpeechSupported,
  speakReplyText,
  startVoiceDictation,
  stopSpokenReply,
} from '../services/medminiSpeechService';
import { useHasActiveOverlayBlocker } from '../utils/launcherVisibility';
import { useLanguage } from './LanguageContext';

const MedminiContext = createContext(null);

function makeMessageId(prefix = 'msg') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Isolated state manager for Medmini chat, animations, speech I/O, and
 * lifecycle safety rules. Kept strictly outside AppDataProvider.
 *
 * @param {{
 *   children: any,
 *   readOnlyData: object,
 *   navigation: any,
 *   screen: string,
 * }} props
 */
export function MedminiProvider({ children, readOnlyData, navigation, screen }) {
  const data = useAppData();
  const [choices,setChoices] = useState([]);
  const [voiceOverride,setVoiceOverride] = useState('');
  const patientScreenActive = (Object.hasOwn(guides, screen) || navigationScreens.has(screen)) &&
    [readOnlyData?.session?.role, readOnlyData?.authSession?.role].every(role => !role || role.toLowerCase() === 'patient');
  const [guide, setGuide] = useState(null);
  const endGuide = useCallback(() => setGuide(null), []);
  const [previousScreen, setPreviousScreen] = useState(screen);
  if (previousScreen !== screen) {
    setPreviousScreen(screen);
    setChoices([]);
    if (guide && guide.route !== screen) setGuide(null);
  }

  const snapshot = useMemo(() => selectAuthorizedSnapshot(readOnlyData), [readOnlyData]);
  const userSessionKey = snapshot.authorized
    ? [
        snapshot.userId || 'patient',
        readOnlyData?.session?.email || '',
        readOnlyData?.session?.signedInAt || '',
      ].join(':')
    : 'NONE';
  const hasBlockingOverlay = useHasActiveOverlayBlocker();

  const [chatOpen, setChatOpen] = useState(false);
  const [spotlightTour, setSpotlightTour] = useState(null);
  const [pose, setPose] = useState(MEDMINI_STATES.IDLE);
  const [statusNote, setStatusNote] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');

  const [busy, setBusy] = useState(false);
  const [readAloudEnabled, setReadAloudEnabled] = useState(false);
  const readAloudRef = useRef(false);
  const [feedback, setFeedback] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [disclosureVisible, setDisclosureVisible] = useState(false);
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  const requestEpochRef = useRef(0);
  const pendingTimerRef = useRef(null);
  const abortControllerRef = useRef(null);
  const dictationRef = useRef(null);
  const preDictationDraftRef = useRef('');
  const disclosureAcceptedRef = useRef(false);
  const greetedSessionKeyRef = useRef(null);
  const lastTopicRef = useRef(null);
  const previousSessionKeyRef = useRef(userSessionKey);

  const voiceCaps = useMemo(() => getVoiceInputCapabilities(), []);
  const ttsSupported = useMemo(() => isTextToSpeechSupported(), []);

  const stopAllAudioAndWork = useCallback(() => {
    setChoices([]);
    requestEpochRef.current += 1;
    if (pendingTimerRef.current) {
      pendingTimerRef.current();
      pendingTimerRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (dictationRef.current) {
      try {
        dictationRef.current.abort();
      } catch {
        // Ignore cleanup failure
      }
      dictationRef.current = null;
    }
    stopSpokenReply();
    setMessages((prev) =>
      prev.some((m) => m.status === 'pending')
        ? prev.map((m) =>
            m.status === 'pending' ? { ...m, status: 'cancelled', text: 'Response cancelled.' } : m,
          )
        : prev,
    );
    setBusy(false);
    setIsListening(false);
    setDisclosureVisible(false);
  }, []);

  // Track keyboard state so launcher hides and character stage collapses smoothly
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, () => setKeyboardVisible(true));
    const hideSub = Keyboard.addListener(hideEvent, () => setKeyboardVisible(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  // Clear in-memory conversation, audio, and timers on logout, patient switch, or doctor session
  useEffect(() => {
    if (previousSessionKeyRef.current !== userSessionKey) {
      previousSessionKeyRef.current = userSessionKey;
      stopAllAudioAndWork();
      setChatOpen(false);
      setGuide(null);
      setMessages([]);
      setDraft('');
      setFeedback('');
      setStatusNote(null);
      setPose(MEDMINI_STATES.IDLE);
      readAloudRef.current = false;
      setReadAloudEnabled(false);
      greetedSessionKeyRef.current = null;
      lastTopicRef.current = null;
    }
  }, [stopAllAudioAndWork, userSessionKey]);

  // Leaving the patient workspace cancels the session's active work, including pending replies.
  useEffect(() => {
    if (!patientScreenActive) return;
    return () => {
      stopAllAudioAndWork();
      setChatOpen(false);
      setSpotlightTour(null);
      setGuide(null);
      setPose(MEDMINI_STATES.IDLE);
      setStatusNote(null);
      setFeedback('');
    };
  }, [patientScreenActive, stopAllAudioAndWork]);

  // Stop listening/speaking and cancel timers on app backgrounding
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        stopAllAudioAndWork();
        setPose(MEDMINI_STATES.IDLE);
        setStatusNote(null);
      }
    });
    return () => {
      sub.remove();
    };
  }, [stopAllAudioAndWork]);

  const { speechLang } = useLanguage();
  const voiceLanguage = voiceOverride || speechLang || 'en-IN';
  const speakIfEnabled = useCallback(
    (text) => {
      if (!readAloudRef.current || !ttsSupported || !text) return;
      speakReplyText(text, {
        language: speechLang,
        onStart: () => {
          setPose(MEDMINI_STATES.SPEAKING);
          setStatusNote(null);
        },
        onDone: () => {
          setPose(MEDMINI_STATES.ACKNOWLEDGING);
          setStatusNote(null);
        },
        onError: (errMsg) => {
          setPose(MEDMINI_STATES.IDLE);
          setStatusNote(null);
          setFeedback(errMsg);
        },
      });
    },
    [ttsSupported, speechLang],
  );

  const openChat = useCallback(() => {
    if (chatOpen || !snapshot.authorized || !patientScreenActive || hasBlockingOverlay) {
      return;
    }
    setChatOpen(true);
    setFeedback('');
    setStatusNote(null);

    const isNewSessionGreeting = greetedSessionKeyRef.current !== userSessionKey;
    if (messages.length === 0) {
      const greetingText = buildMedminiGreeting(readOnlyData?.profile);
      setMessages([
        {
          id: makeMessageId('med'),
          role: 'assistant',
          text: greetingText,
          action: null,
          source: 'local',
        },
      ]);
      if (isNewSessionGreeting) {
        greetedSessionKeyRef.current = userSessionKey;
        setPose(MEDMINI_STATES.GREETING);
      } else {
        setPose(MEDMINI_STATES.IDLE);
      }
      return;
    }

    if (busy) {
      setPose(MEDMINI_STATES.THINKING);
    } else if (isNewSessionGreeting) {
      greetedSessionKeyRef.current = userSessionKey;
      setPose(MEDMINI_STATES.GREETING);
    } else {
      setPose(MEDMINI_STATES.IDLE);
    }
  }, [
    busy,
    chatOpen,
    hasBlockingOverlay,
    patientScreenActive,
    messages.length,
    readOnlyData?.profile,
    snapshot.authorized,
    userSessionKey,
  ]);

  const closeChat = useCallback(() => {
    stopAllAudioAndWork();
    setChatOpen(false);
    setPose(MEDMINI_STATES.IDLE);
    setStatusNote(null);
    setFeedback('');
  }, [stopAllAudioAndWork]);

  const clearHistory = useCallback(() => {
    stopAllAudioAndWork();
    setGuide(null);
    lastTopicRef.current = null;
    setFeedback('');
    setStatusNote(null);
    setPose(MEDMINI_STATES.IDLE);
    const greetingText = buildMedminiGreeting(readOnlyData?.profile);
    setMessages([
      {
        id: makeMessageId('med'),
        role: 'assistant',
        text: greetingText,
        action: null,
        source: 'local',
      },
    ]);
  }, [readOnlyData?.profile, stopAllAudioAndWork]);

  const handlePoseComplete = useCallback((completedPose) => {
    setPose((current) => (current === completedPose ? MEDMINI_STATES.IDLE : current));
  }, []);

  // Settle one-shot poses safely even when hero sprite playback is suppressed
  // (collapsed hero on small screens/keyboard/disclosure or reduced motion).
  useEffect(() => {
    if (pose !== MEDMINI_STATES.GREETING && pose !== MEDMINI_STATES.ACKNOWLEDGING) {
      return undefined;
    }
    const timeoutMs = pose === MEDMINI_STATES.GREETING ? 2700 : 1900;
    const settledPose = pose;
    const timer = setTimeout(() => {
      setPose((current) => (current === settledPose ? MEDMINI_STATES.IDLE : current));
    }, timeoutMs);
    return () => clearTimeout(timer);
  }, [pose]);

  const cancelPendingRequest = useCallback(() => {
    if (!busy) return;
    requestEpochRef.current += 1;
    if (pendingTimerRef.current) {
      pendingTimerRef.current();
      pendingTimerRef.current = null;
    }
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setBusy(false);
    setPose(MEDMINI_STATES.ERROR);
    setStatusNote('Cancelled');
    setFeedback('Request cancelled.');
    setMessages((prev) =>
      prev.map((m) =>
        m.status === 'pending'
          ? {
              ...m,
              status: 'cancelled',
              text: 'Response cancelled.',
            }
          : m,
      ),
    );
  }, [busy]);

  const openDestination = useCallback((input, selected) => {
    const epoch = ++requestEpochRef.current;
    const current = () => epoch === requestEpochRef.current && snapshot.authorized &&
      patientScreenActive && !hasBlockingOverlay && navigation?.getCurrentRoute?.()?.name === screen;
    if (!current()) return false;
    const position = ordinal(input);
    if (choices.length && position >= 0 && !selected) {
      selected = choices[position];
      if (!selected) { setIsListening(false); setPose(MEDMINI_STATES.IDLE); setDraft(''); setFeedback('Choose a listed number.'); return true; }
    }
    const text = selected?.input || input;
    const scoped = {...data, members:data.familySnapshot?.members};
    const out = patientIntent(text, scoped);
    if (!out) {setChoices([]);return false;}
    setChoices([]);
    setDraft('');
    setIsListening(false);
    setPose(MEDMINI_STATES.IDLE);
    const present = (results,rows) => {
      if (!current()) return;
      const matches = selected ? results.filter(r=>r.key===selected.key && r.id===selected.id) : results;
      if (!matches.length) { setFeedback('No matching record available in this profile.'); return; }
      if (matches.length>1) {
        setChoices(matches.map(m=>({...m,input:text})));
        setFeedback('Tap a match or say its number.');
        return;
      }
      const target = {...matches[0]};
      if (target.route === 'PregnancyCareHub' && !isFemaleGender(readOnlyData?.profile?.gender)) {
        setFeedback('Pregnancy care is unavailable for this profile.');
        return;
      }
      const row = rows[target.key]?.find(r=>r.id===target.id);
      if (target.key==='pharmacyOrders') target.params.initialTab=isActiveOrder(row)?'active':'history';
      if (target.key==='homeCareBookings') target.params.initialTab=isActiveCareBooking(row)?'live':'past';
      if (target.key==='diagnosticBookings') target.params.initialTab='track';
      if (!navigateMedmini(navigation,target,patientTabs)) {setFeedback('Destination unavailable.');return;}
      Keyboard.dismiss();
      setGuide(null);
      setSpotlightTour(null);
      closeChat();
    };
    if (out.load==='board') {
      setFeedback('Checking workspace access…');
      life('board').then(board=>{
        if(!current())return;
        if(!board?.[out.grant]){setFeedback('Workspace unavailable for this account.');return;}
        navigation.navigate(out.grant==='desk'?'BloodDesk':'StockPortal');
        closeChat();
      }).catch(()=>{if(current())setFeedback('Could not verify workspace access.');});
    } else if (out.load) {
      setFeedback('Looking up available records…');
      const lookup = out.load==='babies' ? newbornScreeningService.listProfiles()
        : life('board').then(board=>(board.cases||[]).filter(c=>!c.external));
      lookup.then(items=>{
        const rows={...scoped,[out.load]:items};
        present(patientIntent(text,rows),rows);
      }).catch(()=>{if(current())setFeedback('Could not load records. Please try again.');});
    } else present(out,scoped);
    return true;
  }, [choices, data, closeChat, hasBlockingOverlay, navigation, patientScreenActive, readOnlyData?.profile?.gender, screen, snapshot.authorized]);

  const sendMessage = useCallback(
    async (rawText) => {
      const cleaned = String(rawText || '').trim();
      if (!cleaned || busy || isListening || !snapshot.authorized) {
        return;
      }

      if (openDestination(cleaned)) return;
      stopSpokenReply();
      setFeedback('');
      setDisclosureVisible(false);
      setStatusNote(null);

      const userMsgId = makeMessageId('usr');
      const pendingMsgId = makeMessageId('med_pending');

      setDraft((current) => (current.trim() === cleaned ? '' : current));

      setMessages((prev) => [
        ...prev,
        { id: userMsgId, role: 'user', text: cleaned },
        { id: pendingMsgId, role: 'assistant', text: 'Thinking…', status: 'pending' },
      ]);

      setBusy(true);
      setPose(MEDMINI_STATES.THINKING);

      const epoch = requestEpochRef.current + 1;
      requestEpochRef.current = epoch;
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      abortControllerRef.current = controller;

      try {
        const result = await generateMedminiReply({
          query: cleaned,
          screen,
          snapshot,
          lastTopic: lastTopicRef.current,
          signal: controller?.signal,
        });

        if (requestEpochRef.current !== epoch) return;
        // Short natural beat (no long scripted waits) so Thinking pose isn't skipped or stuck
        await new Promise((resolve) => {
          const timer = setTimeout(() => {
            pendingTimerRef.current = null;
            resolve(undefined);
          }, 180);
          pendingTimerRef.current = () => {
            clearTimeout(timer);
            resolve(undefined);
          };
        });

        if (requestEpochRef.current !== epoch) {
          return;
        }

        if (result?.topic) {
          lastTopicRef.current = result.topic;
        }

        setMessages((prev) =>
          prev.map((m) =>
            m.id === pendingMsgId
              ? {
                  id: pendingMsgId,
                  role: 'assistant',
                  text: result.text,
                  action: result.action || null,
                  source: result.source || 'local',
                  status: 'complete',
                }
              : m,
          ),
        );
        setBusy(false);
        abortControllerRef.current = null;

        if (readAloudRef.current && ttsSupported) {
          speakIfEnabled(result.text);
        } else {
          setPose(MEDMINI_STATES.ACKNOWLEDGING);
        }
      } catch {
        if (requestEpochRef.current !== epoch) return;
        setBusy(false);
        abortControllerRef.current = null;
        setPose(MEDMINI_STATES.ERROR);
        setStatusNote('Ready');
        setMessages((prev) =>
          prev.map((m) =>
            m.id === pendingMsgId
              ? {
                  id: pendingMsgId,
                  role: 'assistant',
                  text: 'Unable to check that right now. Please try again.',
                  status: 'error',
                  retryQuery: cleaned,
                }
              : m,
          ),
        );
      }
    },
    [busy, screen, isListening, snapshot, speakIfEnabled, ttsSupported, openDestination],
  );

  const retryMessage = useCallback(
    (msg) => {
      if (!msg?.retryQuery || busy || isListening) return;
      setMessages((prev) => prev.filter((item) => item.id !== msg.id));
      sendMessage(msg.retryQuery);
    },
    [busy, isListening, sendMessage],
  );

  const openChatWithPrompt = useCallback(
    (rawText) => {
      const cleaned = String(rawText || '').trim();
      if (!snapshot.authorized || !patientScreenActive || hasBlockingOverlay) {
        return;
      }
      if (!chatOpen) {
        setChatOpen(true);
        setFeedback('');
        setStatusNote(null);
        if (messages.length === 0) {
          const greetingText = buildMedminiGreeting(readOnlyData?.profile);
          setMessages([
            {
              id: makeMessageId('med'),
              role: 'assistant',
              text: greetingText,
              action: null,
              source: 'local',
            },
          ]);
          greetedSessionKeyRef.current = userSessionKey;
        }
      }
      if (cleaned) {
        sendMessage(cleaned);
      }
    },
    [
      chatOpen,
      hasBlockingOverlay,
      messages.length,
      patientScreenActive,
      readOnlyData?.profile,
      sendMessage,
      snapshot.authorized,
      userSessionKey,
    ],
  );

  const toggleReadAloud = useCallback(() => {
    if (!ttsSupported) {
      setFeedback('Speech playback is unavailable on this device or browser.');
      return;
    }

    // The latest preference also applies to replies already being generated.
    const next = !readAloudRef.current;
    readAloudRef.current = next;
    setReadAloudEnabled(next);
    if (!next) {
      stopSpokenReply();
      if (!isListening) setFeedback('');
      if (!busy && !isListening) setPose(MEDMINI_STATES.IDLE);
      return;
    }
    if (busy || isListening || disclosureVisible) return;
    setFeedback(
      Platform.OS === 'ios' ? 'No sound? Turn off Silent Mode and check the audio output.' : '',
    );
    const latest = [...messages]
      .reverse()
      .find((m) => m.role === 'assistant' && (!m.status || m.status === 'complete'));
    if (latest?.text) speakIfEnabled(latest.text);
  }, [busy, disclosureVisible, isListening, messages, speakIfEnabled, ttsSupported]);

  // Resolve against the latest authorized rows even if a refresh finished mid-speech.
  const destinationRef = useRef(openDestination);
  useEffect(()=>{ destinationRef.current = openDestination; }, [openDestination]);

  const beginDictation = useCallback(async () => {
    if (busy || isListening) return;
    setDisclosureVisible(false);
    stopSpokenReply();
    const epoch = ++requestEpochRef.current;
    preDictationDraftRef.current = draft;

    setIsListening(true);
    const sessionCtrl = await startVoiceDictation({
      initialDraft: draft,
      language: voiceLanguage,
      isCurrent: () => epoch === requestEpochRef.current,
      onStart: () => {
        if (epoch !== requestEpochRef.current) return;
        setIsListening(true);
        setPose(MEDMINI_STATES.LISTENING);
        setStatusNote(null);
        setFeedback('Listening… Tap Microphone to stop or Cancel.');
      },
      onInterimText: (combined) => {
        if (epoch !== requestEpochRef.current) return;
        setDraft(combined);
      },
      onComplete: ({ cancelled, finalText, confirmed, feedback: completionMsg }) => {
        if (epoch !== requestEpochRef.current) return;
        dictationRef.current = null;
        if (confirmed && !cancelled && !draft.trim() && destinationRef.current(finalText)) return;
        setIsListening(false);
        setDraft(cancelled ? preDictationDraftRef.current : finalText);
        setPose(MEDMINI_STATES.IDLE);
        setStatusNote(null);
        setFeedback(completionMsg || '');
      },
      onError: (errMsg) => {
        if (epoch !== requestEpochRef.current) return;
        dictationRef.current = null;
        setIsListening(false);
        setPose(MEDMINI_STATES.ERROR);
        setStatusNote('Voice off');
        setFeedback(errMsg);
      },
    });

    if (epoch !== requestEpochRef.current) { sessionCtrl?.abort(); return; }
    if (sessionCtrl) {
      dictationRef.current = sessionCtrl;
    }
  }, [busy, draft, isListening, voiceLanguage]);

  const handleMicPress = useCallback(() => {
    if (busy) return;
    if (isListening) {
      dictationRef.current?.stop();
      return;
    }
    if (!voiceCaps.available) {
      setFeedback(voiceCaps.unavailableMessage);
      return;
    }
    if (!disclosureAcceptedRef.current) {
      stopSpokenReply();
      setPose(MEDMINI_STATES.IDLE);
      Keyboard.dismiss();
      setDisclosureVisible(true);
      return;
    }
    beginDictation();
  }, [beginDictation, busy, isListening, voiceCaps]);

  const confirmDisclosureAndListen = useCallback(() => {
    disclosureAcceptedRef.current = true;
    beginDictation();
  }, [beginDictation]);

  const cancelDictation = useCallback(() => {
    requestEpochRef.current++;
    setDraft(preDictationDraftRef.current);
    setDisclosureVisible(false);
    if (dictationRef.current) {
      dictationRef.current.abort();
      dictationRef.current = null;
    }
    setIsListening(false);
    setPose(MEDMINI_STATES.IDLE);
    setStatusNote(null);
    setFeedback('Voice dictation cancelled.');
  }, []);

  const startGuide = useCallback(
    (id, index = 0) => {
      if (
        !snapshot.authorized ||
        !patientScreenActive ||
        hasBlockingOverlay ||
        !navigation.isReady() ||
        !Object.hasOwn(guides, id)
      )
        return;
      const plan = guides[id];
      if (!Number.isInteger(index) || index < 0 || index >= plan.steps.length) return;
      const { route, section } = plan;
      if (
        ['DoctorProfile', 'MedicineDetails', 'FamilyMemberDetail', 'BookAppointment'].includes(
          route,
        ) &&
        route !== screen
      ) {
        setFeedback('Open the matching profile or entry first, then ask for help here.');
        return;
      }
      const editing =
        route === screen &&
        navigation.getCurrentRoute()?.params?.medicineId &&
        route === 'AddMedicine';
      const steps = editing
        ? plan.steps.map((t) => t.replace('Save Medicine', 'Update Medicine'))
        : plan.steps;
      closeChat();
      setGuide({ ...plan, steps, index });
      if (patientTabs.includes(route)) {
        if (route !== screen || section)
          navigation.navigate('MainTabs', {
            screen: route,
            params: section ? { initialSection: section } : undefined,
          });
      } else if (route !== screen) navigation.navigate(route);
    },
    [snapshot.authorized, patientScreenActive, hasBlockingOverlay, navigation, screen, closeChat],
  );
  const moveGuide = useCallback(
    (delta) =>
      setGuide((current) => {
        if (!current) return null;
        const index = Math.max(0, current.index + delta);
        return index >= current.steps.length ? null : { ...current, index };
      }),
    [],
  );

  const closeSpotlightTour = useCallback(() => {
    stopSpokenReply();
    setSpotlightTour(null);
  }, []);

  const startSpotlightTour = useCallback(
    (tourId, index = 0) => {
      const targetId = tourId && Object.hasOwn(SPOTLIGHT_TOURS, tourId) ? tourId : null;
      if (!targetId || !snapshot.authorized || !patientScreenActive) return;
      const tourDef = SPOTLIGHT_TOURS[targetId];
      const clampedIndex = Math.max(0, Math.min(index, tourDef.steps.length - 1));
      stopAllAudioAndWork();
      setChatOpen(false);
      setGuide(null);
      if (targetId !== screen && navigation?.navigate) {
        if (patientTabs.includes(targetId)) {
          navigation.navigate('MainTabs', { screen: targetId });
        } else {
          navigation.navigate(targetId);
        }
        setTimeout(() => {
          setSpotlightTour({ tourId: targetId, index: clampedIndex });
        }, 320);
        return;
      }
      setSpotlightTour({ tourId: targetId, index: clampedIndex });
    },
    [navigation, patientScreenActive, screen, snapshot.authorized, stopAllAudioAndWork],
  );

  const nextSpotlightStep = useCallback(() => {
    setSpotlightTour((current) => {
      if (!current) return null;
      const tourDef = SPOTLIGHT_TOURS[current.tourId];
      if (!tourDef || current.index + 1 >= tourDef.steps.length) return null;
      return { ...current, index: current.index + 1 };
    });
  }, []);

  const prevSpotlightStep = useCallback(() => {
    setSpotlightTour((current) => {
      if (!current) return null;
      return { ...current, index: Math.max(0, current.index - 1) };
    });
  }, []);

  const handleActionTap = useCallback(
    (actionType) => {
      if (!snapshot.authorized || !patientScreenActive || hasBlockingOverlay) return;
      if (typeof actionType === 'string' && actionType.startsWith('guide:')) {
        const [, id, step] = actionType.split(':');
        if (Object.hasOwn(SPOTLIGHT_TOURS, id)) {
          startSpotlightTour(id, Number(step) || 0);
          return;
        }
        startGuide(id, Number(step));
        return;
      }
      const resolution = resolveMedminiNavigationAction(actionType, {
        session: readOnlyData?.session,
        authSession: readOnlyData?.authSession,
      });

      if (!resolution.allowed) {
        setFeedback(resolution.reason);
        setMessages((prev) => [
          ...prev,
          {
            id: makeMessageId('med_info'),
            role: 'assistant',
            text: resolution.reason,
            action: null,
            source: 'local',
          },
        ]);
        return;
      }

      closeChat();
      try {
        if (resolution.targetType === 'TAB' && navigation?.navigate) {
          navigation.navigate('MainTabs', {
            screen: resolution.tabScreen,
            params: resolution.params,
          });
        } else if (resolution.targetType === 'STACK' && navigation?.navigate) {
          navigation.navigate(resolution.stackScreen, resolution.params);
        }
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: makeMessageId('med_nav_fallback'),
            role: 'assistant',
            text: `Couldn’t open that view automatically. ${resolution.manualHint}`,
            action: null,
            source: 'local',
          },
        ]);
      }
    },
    [
      closeChat,
      navigation,
      readOnlyData?.authSession,
      readOnlyData?.session,
      snapshot.authorized,
      patientScreenActive,
      hasBlockingOverlay,
      startGuide,
      startSpotlightTour,
    ],
  );

  const launcherVisible = Boolean(
    snapshot.authorized &&
    patientScreenActive &&
    !chatOpen &&
    !hasBlockingOverlay &&
    !keyboardVisible,
  );

  const value = {
    guide,
    spotlightTour,
    startSpotlightTour,
    nextSpotlightStep,
    prevSpotlightStep,
    closeSpotlightTour,
    screen,
    startGuide,
    moveGuide,
    endGuide,
    pinReply: () => {
      const last = messages[messages.length - 1];
      if (
        !snapshot.authorized ||
        !patientScreenActive ||
        last?.role !== 'assistant' ||
        last.status !== 'complete'
      )
        return;
      closeChat();
      setGuide({ pinned: true, route: screen, label: 'Medmini', steps: [last.text], index: 0 });
    },
    chatOpen,
    launcherVisible,
    pose,
    statusLabel: getMedminiStatusLabel(pose, statusNote),
    messages,
    draft,
    setDraft,
    busy,
    isListening,
    readAloudEnabled,
    ttsSupported,
    voiceCaps, choices, chooseDestination:item=>openDestination(item.input,item), voiceLanguage, setVoiceOverride,
    disclosureVisible,
    feedback,
    keyboardVisible,
    authorized: snapshot.authorized,
    openChat,
    openChatWithPrompt,
    closeChat,
    clearHistory,
    sendMessage,
    retryMessage,
    cancelPendingRequest,
    handlePoseComplete,
    toggleReadAloud,
    handleMicPress,
    confirmDisclosureAndListen,
    cancelDictation,
    dismissDisclosure: () => setDisclosureVisible(false),
    handleActionTap,
  };

  return (
    <MedminiContext.Provider value={value}>
      <GuideContext.Provider value={guide}>{children}</GuideContext.Provider>
    </MedminiContext.Provider>
  );
}

export function useMedmini() {
  const ctx = useContext(MedminiContext);
  if (!ctx) {
    throw new Error('useMedmini must be used within MedminiProvider');
  }
  return ctx;
}

export function useOptionalMedmini() {
  return useContext(MedminiContext);
}

export const GuideContext = createContext(null);
