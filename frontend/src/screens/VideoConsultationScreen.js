import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  ClipboardList,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  Signal,
  Sparkles,
  UserCheck,
  Video,
  VideoOff,
  WifiOff,
  X,
} from 'lucide-react-native';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { useToast } from '../contexts/ToastContext';
import { appointmentService } from '../services/appointmentService';
import { createEntityId } from '../services/storageService';
import { isRemoteEnabled } from '../services/apiClient';
import {
  buildVisitBriefCardPayload,
  formatDurationSeconds,
  reconcileMessageList,
  telehealthChatService,
} from '../features/telehealth/telehealthChatService';
import { createConsultationSignalingClient } from '../features/telehealth/telehealthSignalingService';
import { createTelehealthRtcController } from '../features/telehealth/telehealthRtcService';
import VideoStreamView from '../features/telehealth/VideoStreamView';
import TelehealthChatPanel from '../features/telehealth/TelehealthChatPanel';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';
import EmptyState from '../components/common/EmptyState';

export default function VideoConsultationScreen({ navigation, route }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const { showToast } = useToast();
  const { appointmentId, role = 'patient' } = route?.params || {};
  const { appointments, profile, medicines, vitalsSnapshot, pregnancyProfile, refreshAll } = useAppData();
  const { width } = useWindowDimensions();
  const isWide = width >= 960;

  const [appointment, setAppointment] = useState(
    () => appointments.find((a) => a.id === appointmentId) || null
  );
  const [rtcConfig, setRtcConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);
  const [stage, setStage] = useState('green_room'); // 'green_room' | 'in_call' | 'ended'
  const [chatOpen, setChatOpen] = useState(isWide);
  const [briefModalVisible, setBriefModalVisible] = useState(false);
  const [demoMenuOpen, setDemoMenuOpen] = useState(false);

  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [rtcConnState, setRtcConnState] = useState('new'); // 'new' | 'connecting' | 'connected' | 'disconnected' | 'failed'
  const [networkQuality, setNetworkQuality] = useState('Good');
  const [wsState, setWsState] = useState('idle');
  const [peerOnline, setPeerOnline] = useState(false);
  const [peerInCall, setPeerInCall] = useState(false);
  const [simulatedPeerJoined, setSimulatedPeerJoined] = useState(false);
  const [peerMicEnabled, setPeerMicEnabled] = useState(true);
  const [peerCamEnabled, setPeerCamEnabled] = useState(true);
  const [peerTyping, setPeerTyping] = useState(false);
  const [reconnectingBanner, setReconnectingBanner] = useState(false);

  const [messages, setMessages] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [endedAtLabel, setEndedAtLabel] = useState('');
  const [selfCornerTop, setSelfCornerTop] = useState(false);

  const rtcRef = useRef(null);
  const sigRef = useRef(null);
  const iceServersRef = useRef([]);
  const chatOpenRef = useRef(chatOpen);
  const stageRef = useRef(stage);
  const typingTimerRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    chatOpenRef.current = chatOpen;
  }, [chatOpen]);

  useEffect(() => {
    stageRef.current = stage;
  }, [stage]);

  // Boot RTC config, initial media preview, and chat history
  useEffect(() => {
    mountedRef.current = true;
    const rtc = createTelehealthRtcController({
      onLocalStream: (s) => {
        if (mountedRef.current) setLocalStream(s);
      },
      onRemoteStream: (s) => {
        if (mountedRef.current) setRemoteStream(s);
      },
      onIceCandidate: (candidate) => {
        sigRef.current?.send('rtc.ice_candidate', { candidate });
      },
      onConnectionState: (state) => {
        if (!mountedRef.current) return;
        setRtcConnState(state);
        if (state === 'connected') {
          setReconnectingBanner(false);
          telehealthChatService
            .recordCallEvent(appointmentId, { eventType: 'connected', senderRole: role })
            .then((res) => {
              if (res?.systemMessage && mountedRef.current) {
                setMessages((prev) => reconcileMessageList(prev, res.systemMessage));
              }
            })
            .catch(() => {});
        } else if (state === 'disconnected' || state === 'failed') {
          setReconnectingBanner(true);
        }
      },
      onNetworkQuality: (q) => {
        if (mountedRef.current) setNetworkQuality(q);
      },
      onError: (msg) => {
        if (mountedRef.current) {
          showToast({ type: 'warning', title: 'Media notice', message: msg });
        }
      },
    });
    rtcRef.current = rtc;

    async function bootstrap() {
      let target = appointments.find((a) => a.id === appointmentId) || null;
      if (!target) {
        const all = await appointmentService.getAppointments().catch(() => []);
        target = all.find((a) => a.id === appointmentId) || null;
      }
      if (!mountedRef.current) return;
      if (!target) {
        setAuthError('The requested video consultation appointment could not be found.');
        setLoading(false);
        return;
      }
      setAppointment(target);

      const [cfg, chatRes] = await Promise.all([
        telehealthChatService.getRtcConfig(appointmentId, target),
        telehealthChatService.getMessages(appointmentId, { viewerRole: role, appointment: target }),
      ]);
      if (!mountedRef.current) return;
      setRtcConfig(cfg);
      iceServersRef.current = cfg?.iceServers || [{ urls: 'stun:stun.l.google.com:19302' }];
      setMessages(chatRes?.messages || []);
      setUnreadCount(chatRes?.unreadCount || 0);
      setPeerOnline(Boolean(chatRes?.peerOnline));
      setPeerInCall(Boolean(chatRes?.peerInCall));

      await rtc.initLocalMedia({ video: true, audio: true });
      if (mountedRef.current) setLoading(false);
    }

    bootstrap().catch((err) => {
      if (mountedRef.current) {
        setAuthError(err.message || 'Unable to initialize video consultation.');
        setLoading(false);
      }
    });

    return () => {
      mountedRef.current = false;
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      rtc.cleanup();
      rtcRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointmentId, role]);

  // Connect WebSocket signaling room in REMOTE mode
  useEffect(() => {
    if (!appointmentId || !isRemoteEnabled()) return undefined;
    const sig = createConsultationSignalingClient(appointmentId);
    sigRef.current = sig;

    sig.on('connection.state', ({ state }) => {
      if (mountedRef.current) setWsState(state);
    });
    sig.on('auth.forbidden', () => {
      if (mountedRef.current) {
        setAuthError('You are not authorized to join this consultation room.');
      }
    });
    sig.on('room.state', (state) => {
      if (!mountedRef.current) return;
      setPeerOnline(Boolean(state.peerOnline));
      setPeerInCall(Boolean(state.peerInCall));
      if (stageRef.current === 'in_call') {
        sig.send('rtc.join', { audioEnabled: micEnabled, videoEnabled: cameraEnabled });
      }
    });
    sig.on('presence.update', (data) => {
      if (!mountedRef.current || data.role === role) return;
      setPeerOnline(Boolean(data.peerOnline));
      setPeerInCall(Boolean(data.peerInCall));
    });
    sig.on('rtc.peer_joined', async (data) => {
      if (!mountedRef.current) return;
      setPeerInCall(true);
      if (data.audioEnabled !== undefined) setPeerMicEnabled(Boolean(data.audioEnabled));
      if (data.videoEnabled !== undefined) setPeerCamEnabled(Boolean(data.videoEnabled));
      if (data.shouldCreateOffer && rtcRef.current) {
        rtcRef.current.createPeerConnection(iceServersRef.current);
        const offer = await rtcRef.current.createOffer().catch(() => null);
        if (offer) sig.send('rtc.offer', { sdp: offer });
      }
    });
    sig.on('rtc.offer', async (data) => {
      if (!rtcRef.current || !data?.sdp) return;
      rtcRef.current.createPeerConnection(iceServersRef.current);
      const answer = await rtcRef.current.handleOffer(data.sdp).catch(() => null);
      if (answer) sig.send('rtc.answer', { sdp: answer });
    });
    sig.on('rtc.answer', async (data) => {
      if (!rtcRef.current || !data?.sdp) return;
      await rtcRef.current.handleAnswer(data.sdp).catch(() => {});
    });
    sig.on('rtc.ice_candidate', async (data) => {
      if (!rtcRef.current || !data?.candidate) return;
      await rtcRef.current.addIceCandidate(data.candidate).catch(() => {});
    });
    sig.on('rtc.media_state', (data) => {
      if (!mountedRef.current || data.role === role) return;
      setPeerMicEnabled(Boolean(data.audioEnabled));
      setPeerCamEnabled(Boolean(data.videoEnabled));
    });
    sig.on('rtc.peer_left', () => {
      if (!mountedRef.current) return;
      setPeerInCall(false);
      setRemoteStream(null);
      setRtcConnState('new');
    });
    sig.on('chat.typing', (data) => {
      if (!mountedRef.current || data.role === role) return;
      setPeerTyping(Boolean(data.isTyping));
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      if (data.isTyping) {
        typingTimerRef.current = setTimeout(() => setPeerTyping(false), 4500);
      }
    });
    sig.on('chat.message', (msg) => {
      if (!mountedRef.current) return;
      setMessages((prev) => reconcileMessageList(prev, msg));
      if (msg.senderRole !== role && msg.senderRole !== 'system') {
        if (chatOpenRef.current) {
          telehealthChatService
            .markAsRead(appointmentId, { upToMessageId: msg.id, readerRole: role })
            .catch(() => {});
        } else {
          setUnreadCount((c) => c + 1);
        }
      }
    });
    sig.on('chat.read', (evt) => {
      const ids = new Set(evt.messageIds || []);
      if (ids.size === 0 || !mountedRef.current) return;
      setMessages((prev) =>
        prev.map((m) => (ids.has(m.id) ? { ...m, readAt: evt.readAt } : m))
      );
    });

    sig.connect();
    return () => {
      sig.disconnect();
      sigRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appointmentId, role]);

  // Call timer
  useEffect(() => {
    if (stage !== 'in_call') return undefined;
    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [stage]);

  const peerName =
    role === 'doctor'
      ? appointment?.patientName || 'Patient'
      : appointment?.doctorName || 'Doctor';

  const handleJoinCall = async () => {
    setStage('in_call');
    setElapsedSeconds(0);
    rtcRef.current?.createPeerConnection(iceServersRef.current);
    sigRef.current?.send('rtc.join', { audioEnabled: micEnabled, videoEnabled: cameraEnabled });
    const res = await telehealthChatService
      .recordCallEvent(appointmentId, {
        eventType: 'joined',
        sessionId: rtcConfig?.sessionId || null,
        senderRole: role,
      })
      .catch(() => null);
    if (res?.systemMessage) {
      setMessages((prev) => reconcileMessageList(prev, res.systemMessage));
    }
  };

  const handleToggleMic = () => {
    const next = !micEnabled;
    setMicEnabled(next);
    rtcRef.current?.toggleAudio(next);
    sigRef.current?.send('rtc.media_state', { audioEnabled: next, videoEnabled: cameraEnabled });
  };

  const handleToggleCamera = () => {
    const next = !cameraEnabled;
    setCameraEnabled(next);
    rtcRef.current?.toggleVideo(next);
    sigRef.current?.send('rtc.media_state', { audioEnabled: micEnabled, videoEnabled: next });
  };

  const handleFlipCamera = async () => {
    await rtcRef.current?.flipCamera();
  };

  const handleSendMessage = useCallback(
    async ({ messageType, body, payload, replyToMessageId }) => {
      const tempId = createEntityId('tmp');
      const actorName =
        role === 'doctor' ? appointment?.doctorName || 'Doctor' : profile?.fullName || 'Patient';
      setMessages((prev) => [
        ...prev,
        {
          id: tempId,
          clientTempId: tempId,
          appointmentId,
          senderRole: role,
          senderName: actorName,
          messageType,
          body,
          payload,
          replyToMessageId,
          deliveryState: 'sending',
          createdAt: new Date().toISOString(),
        },
      ]);
      const saved = await telehealthChatService.sendMessage(appointmentId, {
        messageType,
        body,
        payload,
        replyToMessageId,
        clientTempId: tempId,
        sessionId: rtcConfig?.sessionId || null,
        senderRole: role,
        senderName: actorName,
      });
      setMessages((prev) => reconcileMessageList(prev, saved));
    },
    [appointmentId, appointment?.doctorName, profile?.fullName, role, rtcConfig?.sessionId]
  );

  const handleShareBriefQuick = async () => {
    const payload = buildVisitBriefCardPayload(profile, medicines, vitalsSnapshot, pregnancyProfile);
    await handleSendMessage({
      messageType: 'visit_brief_card',
      body: 'Shared Patient Visit Brief',
      payload,
    });
    showToast({ type: 'success', title: 'Visit Brief shared', message: 'Sent into consultation chat.' });
  };

  const handleEndCall = async () => {
    sigRef.current?.send('rtc.leave', {});
    rtcRef.current?.cleanup();
    setEndedAtLabel(new Date().toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }));
    setStage('ended');
    const res = await telehealthChatService
      .recordCallEvent(appointmentId, {
        eventType: 'ended',
        durationSeconds: elapsedSeconds,
        sessionId: rtcConfig?.sessionId || null,
        senderRole: role,
      })
      .catch(() => null);
    if (res?.systemMessage) {
      setMessages((prev) => reconcileMessageList(prev, res.systemMessage));
    }
  };

  const handleDoctorCompleteWithNote = async () => {
    if (!appointment) return;
    await appointmentService.updateAppointmentStatus(appointment.id, 'Completed');
    await handleSendMessage({
      messageType: 'clinical_note',
      body: 'Consultation completed. Continue your current medications as discussed and follow up if any new symptoms arise.',
      payload: { title: 'Doctor Follow-Up Note', followUpDate: 'As scheduled' },
    });
    await refreshAll();
    showToast({ type: 'success', title: 'Visit completed', message: 'Follow-up note sent to patient.' });
    navigation.goBack();
  };

  const handleSimulatePeerJoin = () => {
    setDemoMenuOpen(false);
    setSimulatedPeerJoined(true);
    setPeerOnline(true);
    setPeerInCall(true);
    if (stage === 'green_room') {
      setStage('in_call');
      setElapsedSeconds(0);
    }
    showToast({ type: 'success', title: `${peerName} joined`, message: 'Simulated live peer active.' });
  };

  const handleSimulateDoctorReply = async () => {
    setDemoMenuOpen(false);
    setPeerTyping(true);
    setTimeout(async () => {
      setPeerTyping(false);
      const nowIso = new Date().toISOString();
      setMessages((prev) =>
        prev.map((m) =>
          m.senderRole === role && m.senderRole !== 'system'
            ? { ...m, deliveredAt: m.deliveredAt || nowIso, readAt: nowIso }
            : m
        )
      );
      const reply = await telehealthChatService.sendMessage(appointmentId, {
        messageType: 'text',
        body: 'I received your details—everything looks stable on review.',
        senderRole: role === 'doctor' ? 'patient' : 'doctor',
        senderName: peerName,
      });
      setMessages((prev) => reconcileMessageList(prev, reply));
      const note = await telehealthChatService.sendMessage(appointmentId, {
        messageType: 'clinical_note',
        body: 'Continue monitoring morning BP twice daily and upload next lab report prior to follow-up.',
        payload: { title: 'Doctor Follow-Up Note', followUpDate: 'Next 7 days' },
        senderRole: 'doctor',
        senderName: peerName,
      });
      setMessages((prev) => reconcileMessageList(prev, note));
      if (!chatOpenRef.current) setUnreadCount((c) => c + 1);
    }, 1500);
  };

  const handleSimulateReconnect = () => {
    setDemoMenuOpen(false);
    setReconnectingBanner(true);
    setNetworkQuality('Reconnecting');
    setTimeout(() => {
      if (!mountedRef.current) return;
      setReconnectingBanner(false);
      setNetworkQuality('HD');
      showToast({ type: 'success', title: 'Connection restored', message: 'Chat & call resumed smoothly.' });
    }, 2000);
  };

  const isRealRemotePeerConnected = isRemoteEnabled() && wsState === 'connected' && peerOnline && !simulatedPeerJoined;
  const isLiveP2pEncrypted = rtcConnState === 'connected' && Boolean(remoteStream);
  const securityLabel = isLiveP2pEncrypted ? 'Encrypted WebRTC (DTLS-SRTP)' : 'Secure In-App Session';

  if (loading) {
    return (
      <SafeAreaView style={styles.darkSafe} edges={['top', 'bottom']}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.tealProgress} />
          <Text style={styles.loadingText}>Preparing consultation suite...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (authError || !appointment) {
    return (
      <SafeAreaView style={styles.lightSafe} edges={['top', 'bottom']}>
        <View style={styles.center}>
          <EmptyState
            icon={<Lock size={24} color={COLORS.danger} />}
            title="Consultation Unavailable"
            message={authError || 'Could not load consultation room.'}
            actionTitle="Go Back"
            onAction={() => navigation.goBack()}
          />
        </View>
      </SafeAreaView>
    );
  }

  // Stage 1: Clinical Green Room
  if (stage === 'green_room') {
    return (
      <SafeAreaView style={styles.darkSafe} edges={['top', 'bottom']}>
        <View style={styles.greenHeader}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.glassIconBtn}>
            <ArrowLeft size={19} color={COLORS.textOnDark} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.greenTitle}>Clinical Green Room</Text>
            <Text style={styles.greenSub} numberOfLines={1}>
              {peerName} • {appointment.specialty || 'Video Consultation'}
            </Text>
          </View>
          {!isRealRemotePeerConnected ? (
            <TouchableOpacity
              onPress={() => setDemoMenuOpen((v) => !v)}
              style={styles.demoPillBtn}
              accessibilityRole="button"
            >
              <Sparkles size={12} color={COLORS.tealProgress} />
              <Text style={styles.demoPillText}>Demo</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <ScrollView contentContainerStyle={styles.greenBody}>
          <View style={styles.previewWrap}>
            <VideoStreamView
              stream={localStream}
              name={role === 'doctor' ? appointment.doctorName || 'Doctor' : profile?.fullName || 'You'}
              subtitle={cameraEnabled ? 'Preview ready' : 'Camera turned off'}
              isLocal
              mirror
              videoEnabled={cameraEnabled}
              audioEnabled={micEnabled}
              style={styles.previewBox}
            />
            <View style={styles.previewControlsOverlay}>
              <TouchableOpacity
                onPress={handleToggleMic}
                style={[styles.roundBtn, !micEnabled && styles.roundBtnDanger]}
                accessibilityLabel={micEnabled ? 'Mute mic' : 'Unmute mic'}
              >
                {micEnabled ? (
                  <Mic size={18} color={COLORS.textOnDark} />
                ) : (
                  <MicOff size={18} color={COLORS.textOnDark} />
                )}
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleToggleCamera}
                style={[styles.roundBtn, !cameraEnabled && styles.roundBtnDanger]}
                accessibilityLabel={cameraEnabled ? 'Turn camera off' : 'Turn camera on'}
              >
                {cameraEnabled ? (
                  <Video size={18} color={COLORS.textOnDark} />
                ) : (
                  <VideoOff size={18} color={COLORS.textOnDark} />
                )}
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleFlipCamera}
                style={styles.roundBtn}
                accessibilityLabel="Flip camera"
              >
                <RefreshCw size={17} color={COLORS.textOnDark} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.presenceStrip}>
            <View
              style={[
                styles.presenceDot,
                { backgroundColor: peerInCall || peerOnline ? COLORS.tealProgress : COLORS.warning },
              ]}
            />
            <Text style={styles.presenceText}>
              {peerInCall
                ? `${peerName} is waiting in the room`
                : peerOnline
                  ? `${peerName} is online in chat`
                  : role === 'doctor'
                    ? `Ready to start consultation for ${peerName}`
                    : `Waiting for ${peerName} to join`}
            </Text>
          </View>

          <View style={styles.greenActions}>
            <PrimaryButton
              title={role === 'doctor' ? 'Start & Admit Patient' : 'Join Video Consultation'}
              icon={<Video size={17} color={COLORS.textInverse} />}
              onPress={handleJoinCall}
            />
            <SecondaryButton
              title="Open Consultation Chat"
              variant="soft"
              icon={<MessageSquare size={16} color={COLORS.primary} />}
              onPress={() => navigation.navigate('ConsultationChat', { appointmentId, role })}
            />
          </View>

          <View style={styles.securityNote}>
            <Lock size={13} color={COLORS.tealOnDark} />
            <Text style={styles.securityNoteText}>
              {Platform.OS === 'web'
                ? 'Peer-to-peer WebRTC ready with graceful fallback if permissions are unavailable.'
                : 'Live stage + real-time encrypted signaling chat (native video streaming enabled in dev builds).'}
            </Text>
          </View>
        </ScrollView>

        {demoMenuOpen ? (
          <View style={styles.demoDropdown}>
            <TouchableOpacity style={styles.demoItem} onPress={handleSimulatePeerJoin}>
              <Text style={styles.demoItemText}>Simulate Peer Joining Call</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.demoItem} onPress={handleSimulateDoctorReply}>
              <Text style={styles.demoItemText}>Simulate Doctor Reply & Note</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </SafeAreaView>
    );
  }

  // Stage 3: Post-Call Summary
  if (stage === 'ended') {
    return (
      <SafeAreaView style={styles.lightSafe} edges={['top', 'bottom']}>
        <View style={styles.endedWrap}>
          <View style={styles.endedCard}>
            <View style={styles.endedIcon}>
              <UserCheck size={30} color={COLORS.primary} />
            </View>
            <Text style={styles.endedTitle}>Consultation Ended</Text>
            <Text style={styles.endedSub}>
              {peerName} • Ended at {endedAtLabel || 'just now'}
            </Text>
            <View style={styles.endedStat}>
              <Text style={styles.endedStatLabel}>TOTAL DURATION</Text>
              <Text style={styles.endedStatVal}>{formatDurationSeconds(elapsedSeconds)}</Text>
            </View>

            <View style={styles.endedActions}>
              {role === 'doctor' ? (
                <PrimaryButton
                  title="Mark Completed & Send Follow-Up Note"
                  onPress={handleDoctorCompleteWithNote}
                />
              ) : null}
              <SecondaryButton
                title="Open Chat Transcript & Prescriptions"
                variant="soft"
                icon={<MessageSquare size={16} color={COLORS.primary} />}
                onPress={() => navigation.navigate('ConsultationChat', { appointmentId, role })}
              />
              <SecondaryButton
                title="Return to Dashboard"
                onPress={() => navigation.goBack()}
              />
            </View>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // Stage 2: Active In-Call Workspace
  return (
    <SafeAreaView style={styles.darkSafe} edges={['top', 'bottom']}>
      <View style={[styles.workspace, isWide && styles.workspaceWide]}>
        {/* Video Stage (65% desktop, full mobile) */}
        <View style={styles.stagePane}>
          {/* Main remote feed (or avatar stage) */}
          <VideoStreamView
            stream={remoteStream}
            name={peerName}
            subtitle={
              peerInCall || simulatedPeerJoined
                ? isLiveP2pEncrypted
                  ? 'Connected live'
                  : 'In consultation session'
                : 'Waiting for peer to join...'
            }
            videoEnabled={peerCamEnabled}
            audioEnabled={peerMicEnabled}
            activePulse={peerInCall || simulatedPeerJoined}
            style={styles.remoteFull}
          />

          {/* Reconnecting banner */}
          {reconnectingBanner ? (
            <View style={styles.reconnectBanner}>
              <WifiOff size={14} color={COLORS.warningText} />
              <Text style={styles.reconnectText}>Reconnecting media — chat remains active</Text>
            </View>
          ) : null}

          {/* Peer muted indicator */}
          {(peerInCall || simulatedPeerJoined) && !peerMicEnabled ? (
            <View style={styles.peerMutedPill}>
              <MicOff size={13} color={COLORS.pinkOnDark} />
              <Text style={styles.peerMutedText}>{peerName}&apos;s microphone is muted</Text>
            </View>
          ) : null}

          {/* Floating Top Clinical HUD */}
          <View style={styles.topHud}>
            <View style={styles.hudLeft}>
              <View style={styles.hudTitleRow}>
                <Text style={styles.hudName} numberOfLines={1}>{peerName}</Text>
                <View style={styles.qualityPill}>
                  <Signal size={11} color={networkQuality === 'Weak' || networkQuality === 'Reconnecting' ? COLORS.warning : COLORS.tealProgress} />
                  <Text style={styles.qualityText}>{networkQuality}</Text>
                </View>
              </View>
              <Text style={styles.hudSub}>
                {appointment.specialty || (role === 'doctor' ? 'Patient' : 'Clinician')} • {securityLabel}
              </Text>
            </View>

            <View style={styles.hudRight}>
              <Text style={styles.hudTimer}>{formatDurationSeconds(elapsedSeconds)}</Text>
              <TouchableOpacity
                onPress={() => setBriefModalVisible(true)}
                style={styles.hudChip}
                accessibilityRole="button"
              >
                <ClipboardList size={12} color={COLORS.tealProgress} />
                <Text style={styles.hudChipText}>Brief</Text>
              </TouchableOpacity>
              {!isRealRemotePeerConnected ? (
                <TouchableOpacity
                  onPress={() => setDemoMenuOpen((v) => !v)}
                  style={styles.demoPillBtn}
                  accessibilityRole="button"
                >
                  <Sparkles size={12} color={COLORS.tealProgress} />
                  <Text style={styles.demoPillText}>Demo</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>

          {/* Floating Self-View Picture-in-Picture Card */}
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={() => setSelfCornerTop((t) => !t)}
            onLongPress={handleFlipCamera}
            style={[
              styles.selfPip,
              isWide ? styles.selfPipWide : styles.selfPipMobile,
              selfCornerTop ? styles.selfPipTop : styles.selfPipBottom,
            ]}
            accessibilityLabel="Self video preview. Tap to move corner."
          >
            <VideoStreamView
              stream={localStream}
              name="You"
              isLocal
              mirror
              compact
              videoEnabled={cameraEnabled}
              audioEnabled={micEnabled}
            />
          </TouchableOpacity>

          {/* Demo Simulator Dropdown (Strictly hidden when real remote peer connected) */}
          {demoMenuOpen && !isRealRemotePeerConnected ? (
            <View style={styles.demoDropdown}>
              <TouchableOpacity style={styles.demoItem} onPress={handleSimulatePeerJoin}>
                <Text style={styles.demoItemText}>Simulate Peer Joining Call</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.demoItem} onPress={handleSimulateDoctorReply}>
                <Text style={styles.demoItemText}>Simulate Doctor Reply & Clinical Note</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.demoItem} onPress={handleSimulateReconnect}>
                <Text style={styles.demoItemText}>Simulate Brief Reconnect</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {/* Floating Bottom Control Dock */}
          <View style={styles.dockOuter}>
            <View style={styles.dock}>
              <TouchableOpacity
                onPress={handleToggleMic}
                style={[styles.dockBtn, !micEnabled && styles.dockBtnOff]}
                accessibilityLabel={micEnabled ? 'Mute mic' : 'Unmute mic'}
              >
                {micEnabled ? (
                  <Mic size={19} color={COLORS.textOnDark} />
                ) : (
                  <MicOff size={19} color={COLORS.textOnDark} />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleToggleCamera}
                style={[styles.dockBtn, !cameraEnabled && styles.dockBtnOff]}
                accessibilityLabel={cameraEnabled ? 'Turn camera off' : 'Turn camera on'}
              >
                {cameraEnabled ? (
                  <Video size={19} color={COLORS.textOnDark} />
                ) : (
                  <VideoOff size={19} color={COLORS.textOnDark} />
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleFlipCamera}
                style={styles.dockBtn}
                accessibilityLabel="Flip camera"
              >
                <RefreshCw size={18} color={COLORS.textOnDark} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  const next = !chatOpen;
                  setChatOpen(next);
                  if (next) setUnreadCount(0);
                }}
                style={[styles.dockBtn, chatOpen && styles.dockBtnActive]}
                accessibilityLabel="Toggle consultation chat"
              >
                <MessageSquare size={18} color={chatOpen ? COLORS.navyDark : COLORS.textOnDark} />
                {unreadCount > 0 && !chatOpen ? (
                  <View style={styles.unreadBadge}>
                    <Text style={styles.unreadText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                  </View>
                ) : null}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleShareBriefQuick}
                style={styles.dockBtn}
                accessibilityLabel="Share Visit Brief into chat"
              >
                <ClipboardList size={18} color={COLORS.tealProgress} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleEndCall}
                style={[styles.dockBtn, styles.dockEndBtn]}
                accessibilityLabel="End call"
              >
                <PhoneOff size={19} color={COLORS.textInverse} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Desktop Split Clinical Chat Panel (35%) */}
        {isWide && chatOpen ? (
          <View style={styles.sideChat}>
            <View style={styles.sideChatHeader}>
              <Text style={styles.sideChatTitle}>Clinical Chat</Text>
              <TouchableOpacity onPress={() => setChatOpen(false)}>
                <X size={18} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>
            <TelehealthChatPanel
              navigation={navigation}
              messages={messages}
              selfRole={role}
              peerName={peerName}
              peerTyping={peerTyping}
              compact
              showDemoSimulator={!isRealRemotePeerConnected}
              onSendMessage={handleSendMessage}
              onTypingChange={(isTyping) => sigRef.current?.send('chat.typing', { isTyping })}
              onSimulateDoctorReply={handleSimulateDoctorReply}
            />
          </View>
        ) : null}
      </View>

      {/* Mobile Slide-Up In-Call Chat Sheet (72% height with mini remote preview) */}
      {!isWide ? (
        <Modal visible={chatOpen} transparent animationType="slide" onRequestClose={() => setChatOpen(false)}>
          <View style={styles.mobileChatBackdrop}>
            <View style={styles.mobileMiniRemote}>
              <VideoStreamView
                stream={remoteStream}
                name={peerName}
                compact
                videoEnabled={peerCamEnabled}
                audioEnabled={peerMicEnabled}
              />
            </View>
            <View style={styles.mobileChatSheet}>
              <View style={styles.sideChatHeader}>
                <Text style={styles.sideChatTitle}>Consultation Chat</Text>
                <TouchableOpacity onPress={() => setChatOpen(false)} style={styles.closeSheetBtn}>
                  <X size={18} color={COLORS.textPrimary} />
                </TouchableOpacity>
              </View>
              <TelehealthChatPanel
                navigation={navigation}
                messages={messages}
                selfRole={role}
                peerName={peerName}
                peerTyping={peerTyping}
                compact
                showDemoSimulator={!isRealRemotePeerConnected}
                onSendMessage={handleSendMessage}
                onTypingChange={(isTyping) => sigRef.current?.send('chat.typing', { isTyping })}
                onSimulateDoctorReply={handleSimulateDoctorReply}
              />
            </View>
          </View>
        </Modal>
      ) : null}

      {/* Quick In-Call Visit Brief Sheet */}
      <Modal
        visible={briefModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setBriefModalVisible(false)}
      >
        <View style={styles.briefBackdrop}>
          <View style={styles.briefCard}>
            <View style={styles.sideChatHeader}>
              <Text style={styles.sideChatTitle}>Patient Visit Brief</Text>
              <TouchableOpacity onPress={() => setBriefModalVisible(false)}>
                <X size={18} color={COLORS.textPrimary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.briefLine}>Patient: {profile?.fullName || appointment.patientName}</Text>
            <Text style={styles.briefLine}>Blood Group: {profile?.bloodGroup || 'N/A'}</Text>
            <Text style={styles.briefLine}>Allergies: {profile?.allergies || 'None recorded'}</Text>
            <Text style={styles.briefLine}>Conditions: {profile?.conditions || 'None recorded'}</Text>
            <PrimaryButton
              title="Send Brief to Chat"
              onPress={async () => {
                setBriefModalVisible(false);
                await handleShareBriefQuick();
              }}
              style={{ marginTop: 12 }}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) =>
  StyleSheet.create({
    darkSafe: {
      flex: 1,
      backgroundColor: COLORS.navyDark,
    },
    lightSafe: {
      flex: 1,
      backgroundColor: COLORS.background,
    },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: SPACING.xl,
    },
    loadingText: {
      marginTop: SPACING.md,
      color: COLORS.textMutedOnDark,
      fontSize: 13.5,
    },
    greenHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: SPACING.lg,
      paddingVertical: SPACING.md,
    },
    glassIconBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: COLORS.navyPrimary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    greenTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: COLORS.textOnDark,
    },
    greenSub: {
      fontSize: 12,
      color: COLORS.textMutedOnDark,
    },
    greenBody: {
      padding: SPACING.lg,
      maxWidth: 560,
      width: '100%',
      alignSelf: 'center',
      gap: SPACING.lg,
    },
    previewWrap: {
      height: 300,
      borderRadius: RADIUS.xl,
      overflow: 'hidden',
      position: 'relative',
      borderWidth: 1,
      borderColor: COLORS.navyMuted,
    },
    previewBox: {
      flex: 1,
    },
    previewControlsOverlay: {
      position: 'absolute',
      bottom: 14,
      alignSelf: 'center',
      flexDirection: 'row',
      gap: 12,
    },
    roundBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: COLORS.overlayNavyStrong,
      borderWidth: 1,
      borderColor: COLORS.navyMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    roundBtnDanger: {
      backgroundColor: COLORS.dangerFill,
      borderColor: COLORS.dangerFill,
    },
    presenceStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      backgroundColor: COLORS.navyPrimary,
      paddingVertical: 10,
      paddingHorizontal: 14,
      borderRadius: RADIUS.full,
    },
    presenceDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    presenceText: {
      fontSize: 12.5,
      fontWeight: '600',
      color: COLORS.textOnDark,
    },
    greenActions: {
      gap: SPACING.sm + 2,
    },
    securityNote: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 8,
    },
    securityNoteText: {
      fontSize: 11.5,
      color: COLORS.textMutedOnDark,
      textAlign: 'center',
      flexShrink: 1,
    },
    workspace: {
      flex: 1,
    },
    workspaceWide: {
      flexDirection: 'row',
    },
    stagePane: {
      flex: 1,
      position: 'relative',
      backgroundColor: COLORS.navyDark,
      padding: SPACING.sm,
    },
    remoteFull: {
      flex: 1,
    },
    topHud: {
      position: 'absolute',
      top: 16,
      left: 16,
      right: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      backgroundColor: COLORS.overlayNavyStrong,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.navyMuted,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    hudLeft: {
      flex: 1,
      minWidth: 0,
    },
    hudTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    hudName: {
      fontSize: 14,
      fontWeight: '700',
      color: COLORS.textOnDark,
      flexShrink: 1,
    },
    qualityPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: COLORS.navyPrimary,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: RADIUS.full,
    },
    qualityText: {
      fontSize: 10,
      fontWeight: '700',
      color: COLORS.tealOnDark,
    },
    hudSub: {
      fontSize: 10.5,
      color: COLORS.textMutedOnDark,
      marginTop: 1,
    },
    hudRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    hudTimer: {
      fontSize: 13,
      fontWeight: '700',
      color: COLORS.tealProgress,
      fontVariant: ['tabular-nums'],
    },
    hudChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: COLORS.navyPrimary,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: RADIUS.full,
    },
    hudChipText: {
      fontSize: 10.5,
      fontWeight: '700',
      color: COLORS.tealOnDark,
    },
    demoPillBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: COLORS.navyPrimary,
      borderWidth: 1,
      borderColor: COLORS.tealProgress,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: RADIUS.full,
    },
    demoPillText: {
      fontSize: 10.5,
      fontWeight: '700',
      color: COLORS.tealProgress,
    },
    demoDropdown: {
      position: 'absolute',
      top: 72,
      right: 16,
      backgroundColor: COLORS.navyPrimary,
      borderWidth: 1,
      borderColor: COLORS.tealProgress,
      borderRadius: RADIUS.md,
      padding: 6,
      zIndex: 40,
      gap: 4,
    },
    demoItem: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: RADIUS.sm,
      backgroundColor: COLORS.navyDark,
    },
    demoItemText: {
      color: COLORS.textOnDark,
      fontSize: 12,
      fontWeight: '600',
    },
    reconnectBanner: {
      position: 'absolute',
      top: 78,
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: COLORS.warningBg,
      borderRadius: RADIUS.full,
      paddingHorizontal: 12,
      paddingVertical: 5,
    },
    reconnectText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: COLORS.warningText,
    },
    peerMutedPill: {
      position: 'absolute',
      bottom: 92,
      alignSelf: 'center',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: COLORS.overlayNavyStrong,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: RADIUS.full,
    },
    peerMutedText: {
      fontSize: 11.5,
      color: COLORS.pinkOnDark,
      fontWeight: '600',
    },
    selfPip: {
      position: 'absolute',
      right: 18,
      borderRadius: RADIUS.md,
      borderWidth: 1.5,
      borderColor: COLORS.tealOnDark,
      overflow: 'hidden',
    },
    selfPipMobile: {
      width: 112,
      height: 152,
    },
    selfPipWide: {
      width: 168,
      height: 112,
    },
    selfPipTop: {
      top: 84,
    },
    selfPipBottom: {
      bottom: 88,
    },
    dockOuter: {
      position: 'absolute',
      bottom: 18,
      left: 12,
      right: 12,
      alignItems: 'center',
    },
    dock: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: COLORS.overlayNavyStrong,
      borderRadius: RADIUS.full,
      borderWidth: 1,
      borderColor: COLORS.navyMuted,
      paddingHorizontal: 10,
      paddingVertical: 8,
    },
    dockBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: COLORS.navyPrimary,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    dockBtnOff: {
      backgroundColor: COLORS.dangerFill,
    },
    dockBtnActive: {
      backgroundColor: COLORS.tealProgress,
    },
    dockEndBtn: {
      backgroundColor: COLORS.dangerFill,
    },
    unreadBadge: {
      position: 'absolute',
      top: -2,
      right: -2,
      minWidth: 18,
      height: 18,
      borderRadius: 9,
      backgroundColor: COLORS.pinkBrand,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 4,
    },
    unreadText: {
      fontSize: 10,
      fontWeight: '800',
      color: COLORS.textInverse,
    },
    sideChat: {
      width: '35%',
      maxWidth: 420,
      minWidth: 320,
      backgroundColor: COLORS.surface,
      borderLeftWidth: 1,
      borderLeftColor: COLORS.border,
    },
    sideChatHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: SPACING.md,
      paddingVertical: 11,
      backgroundColor: COLORS.surface,
      borderBottomWidth: 1,
      borderBottomColor: COLORS.borderLight,
    },
    sideChatTitle: {
      ...TYPOGRAPHY.h3,
    },
    closeSheetBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: COLORS.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    mobileChatBackdrop: {
      flex: 1,
      backgroundColor: COLORS.overlayNavyStrong,
      justifyContent: 'flex-end',
    },
    mobileMiniRemote: {
      position: 'absolute',
      top: 46,
      right: 16,
      width: 104,
      height: 128,
      borderRadius: RADIUS.md,
      borderWidth: 1.5,
      borderColor: COLORS.tealProgress,
      overflow: 'hidden',
      zIndex: 20,
    },
    mobileChatSheet: {
      height: '72%',
      backgroundColor: COLORS.surface,
      borderTopLeftRadius: RADIUS.xl,
      borderTopRightRadius: RADIUS.xl,
      overflow: 'hidden',
    },
    briefBackdrop: {
      flex: 1,
      backgroundColor: COLORS.overlayNavy,
      alignItems: 'center',
      justifyContent: 'center',
      padding: SPACING.lg,
    },
    briefCard: {
      width: '100%',
      maxWidth: 380,
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      padding: SPACING.lg,
      gap: 6,
    },
    briefLine: {
      ...TYPOGRAPHY.body,
      color: COLORS.textPrimary,
    },
    endedWrap: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: SPACING.xl,
    },
    endedCard: {
      width: '100%',
      maxWidth: 440,
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: SPACING.xl,
      alignItems: 'center',
      gap: SPACING.sm,
    },
    endedIcon: {
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: COLORS.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 4,
    },
    endedTitle: {
      ...TYPOGRAPHY.h1,
    },
    endedSub: {
      ...TYPOGRAPHY.body,
    },
    endedStat: {
      marginVertical: SPACING.md,
      backgroundColor: COLORS.primarySoft,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      paddingHorizontal: SPACING.xl,
      paddingVertical: SPACING.md,
      alignItems: 'center',
    },
    endedStatLabel: {
      fontSize: 10.5,
      fontWeight: '700',
      letterSpacing: 0.7,
      color: COLORS.successText,
    },
    endedStatVal: {
      fontSize: 28,
      fontWeight: '800',
      color: COLORS.navyPrimary,
      fontVariant: ['tabular-nums'],
      marginTop: 2,
    },
    endedActions: {
      width: '100%',
      gap: SPACING.sm,
    },
  })
);
