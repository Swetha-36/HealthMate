import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  Calendar,
  ExternalLink,
  Lock,
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { appointmentService } from '../services/appointmentService';
import { videoConsultationService } from '../services/videoConsultationService';
import { formatDisplayDate, formatTime12h } from '../utils/dateUtils';
import AppHeader from '../components/common/AppHeader';
import DoctorAvatar from '../components/appointments/DoctorAvatar';
import PrimaryButton from '../components/common/PrimaryButton';
import SecondaryButton from '../components/common/SecondaryButton';
import EmptyState from '../components/common/EmptyState';

function formatElapsed(seconds) {
  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

const useGetStatusMeta = createThemedStyles(({ COLORS }) => function getStatusMeta(status, providerConfigured) {
  switch (status) {
    case 'connected_live':
      return { label: 'Connected (Encrypted)', bg: COLORS.successBg, text: COLORS.primary };
    case 'connected_preview':
      return {
        label: providerConfigured
          ? 'Connected'
          : 'Room Ready (Media Provider Not Configured)',
        bg: COLORS.warningBg,
        text: COLORS.warningText,
      };
    case 'connecting':
      return { label: 'Connecting...', bg: COLORS.secondaryLight, text: COLORS.secondaryDark };
    case 'reconnecting':
      return { label: 'Reconnecting...', bg: COLORS.warningBg, text: COLORS.warningText };
    case 'disconnected':
      return { label: 'Connection Dropped', bg: COLORS.dangerBg, text: COLORS.danger };
    case 'ended':
      return { label: 'Consultation Ended', bg: COLORS.neutralBg, text: COLORS.textSecondary };
    case 'waiting_room':
    default:
      return { label: 'Secure Waiting Room', bg: COLORS.primaryLight, text: COLORS.primary };
  }
});

export default function VideoConsultationScreen({ navigation, route }) {
  const { COLORS } = useAppTheme();
  const getStatusMeta = useGetStatusMeta();
  const styles = useStyles();
  const { appointmentId, role = 'patient' } = route.params || {};
  const { appointments, refreshAll } = useAppData();
  const { width } = useWindowDimensions();
  const isWide = width >= 768;

  const [appointment, setAppointment] = useState(null);
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const providerStatus = videoConsultationService.getProviderStatus();

  useEffect(() => {
    let active = true;
    async function load() {
      let target = appointments.find((a) => a.id === appointmentId);
      if (!target) {
        const all = await appointmentService.getAppointments();
        target = all.find((a) => a.id === appointmentId) || null;
      }
      if (!active) return;
      setAppointment(target);
      if (target) {
        const created = await videoConsultationService.getOrCreateSession(target);
        if (!active) return;
        setSession(created);
        setMicEnabled(created.micEnabled ?? true);
        setCameraEnabled(created.cameraEnabled ?? true);
        setSpeakerOn(created.speakerOn ?? true);
      }
      setAuthError(null);
      setLoading(false);
    }

    load().catch((err) => {
      if (active) {
        setAuthError(err.message || 'Unable to initialize video consultation.');
        setLoading(false);
      }
    });

    return () => {
      active = false;
    };
  }, [appointmentId, appointments]);

  useEffect(() => {
    const active =
      session?.connectionStatus === 'connected_live' ||
      session?.connectionStatus === 'connected_preview';
    if (!active) return undefined;
    const timer = setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [session?.connectionStatus]);

  const handleEnterRoom = async () => {
    if (!session) return;
    const updated = await videoConsultationService.joinSession(session.id, role);
    setSession(updated);
  };

  const handleToggleMic = async () => {
    const next = !micEnabled;
    setMicEnabled(next);
    if (session) {
      const updated = await videoConsultationService.updateSession(session.id, {
        micEnabled: next,
      });
      setSession(updated);
    }
  };

  const handleToggleCamera = async () => {
    const next = !cameraEnabled;
    setCameraEnabled(next);
    if (session) {
      const updated = await videoConsultationService.updateSession(session.id, {
        cameraEnabled: next,
      });
      setSession(updated);
    }
  };

  const handleToggleSpeaker = async () => {
    const next = !speakerOn;
    setSpeakerOn(next);
    if (session) {
      const updated = await videoConsultationService.updateSession(session.id, {
        speakerOn: next,
      });
      setSession(updated);
    }
  };

  const handleSimulateDrop = async () => {
    if (!session) return;
    const updated = await videoConsultationService.markDisconnected(session.id);
    setSession(updated);
  };

  const handleReconnect = async () => {
    if (!session) return;
    const updated = await videoConsultationService.simulateReconnect(session.id);
    setSession(updated);
  };

  const handleEndCall = async () => {
    if (!session) {
      navigation.goBack();
      return;
    }
    const updated = await videoConsultationService.endSession(session.id);
    setSession(updated);

    if (role === 'doctor' && appointment && appointment.status === 'Upcoming') {
      Alert.alert(
        'Consultation Ended',
        'Would you like to mark this appointment as Completed?',
        [
          { text: 'Keep Upcoming', style: 'cancel', onPress: () => navigation.goBack() },
          {
            text: 'Mark Completed',
            onPress: async () => {
              await appointmentService.updateAppointmentStatus(
                appointment.id,
                'Completed'
              );
              await refreshAll();
              navigation.goBack();
            },
          },
        ]
      );
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <AppHeader title="Video Consultation" onBack={() => navigation.goBack()} />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Preparing secure consultation room...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (authError || !appointment) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <AppHeader title="Video Consultation" onBack={() => navigation.goBack()} />
        <View style={styles.center}>
          <EmptyState
            icon={<Lock size={24} color={COLORS.danger} />}
            title="Consultation Unavailable"
            message={
              authError ||
              'The requested video consultation appointment could not be found.'
            }
            actionTitle="Go Back"
            onAction={() => navigation.goBack()}
          />
        </View>
      </SafeAreaView>
    );
  }

  const connStatus = session?.connectionStatus || 'waiting_room';
  const statusMeta = getStatusMeta(connStatus, providerStatus.isConfigured);
  const inWaitingRoom = connStatus === 'waiting_room';
  const isDisconnected = connStatus === 'disconnected';
  const isEnded = connStatus === 'ended';

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <AppHeader
        title="Video Consultation"
        subtitle={
          role === 'doctor'
            ? `Clinician View • Patient: ${appointment.patientName || 'Patient'}`
            : `${appointment.doctorName} • ${appointment.specialty}`
        }
        onBack={() => navigation.goBack()}
        rightAction={
          <View style={styles.encBadge}>
            <Lock size={12} color={COLORS.primary} />
            <Text style={styles.encText}>E2EE Ready</Text>
          </View>
        }
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          isWide && styles.contentWide,
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Honest Integration Status Notice when real WebRTC provider is not configured */}
        {!providerStatus.isConfigured ? (
          <View style={styles.integrationBanner}>
            <AlertTriangle size={18} color={COLORS.warningText} />
            <View style={styles.integrationBody}>
              <Text style={styles.integrationTitle}>
                Video Calling Backend Not Configured
              </Text>
              <Text style={styles.integrationText}>
                This screen provides the verified waiting room, session lifecycle, and audio/video control interface. Live encrypted audio/video streaming requires configuring a WebRTC/SFU provider (LiveKit, Daily, or Twilio) and backend room-token endpoint in{' '}
                <Text style={styles.monoInline}>apiClient.js</Text>.
              </Text>
            </View>
          </View>
        ) : null}

        {/* Status Bar + Call Timer */}
        <View style={styles.statusStrip}>
          <View style={[styles.statusPill, { backgroundColor: statusMeta.bg }]}>
            <View
              style={[styles.statusDot, { backgroundColor: statusMeta.text }]}
            />
            <Text style={[styles.statusPillText, { color: statusMeta.text }]}>
              {statusMeta.label}
            </Text>
          </View>
          <Text style={styles.timerText}>{formatElapsed(elapsedSeconds)}</Text>
        </View>

        {/* Main Video Stage / Waiting Room Card */}
        <View style={styles.stageCard}>
          <View style={styles.stageSurface}>
            {inWaitingRoom ? (
              <View style={styles.waitingBody}>
                {role === 'doctor' ? (
                  <View style={styles.waitingIcon}>
                    <ShieldCheck size={34} color={COLORS.primary} />
                  </View>
                ) : (
                  <DoctorAvatar
                    doctorId={appointment.doctorId}
                    name={appointment.doctorName}
                    photoUrl={appointment.doctorPhotoUrl}

                    size={68}

                    style={{ marginBottom: 4 }}
                  />
                )}
                <Text style={styles.waitingTitle}>
                  {role === 'doctor'
                    ? 'Ready to Admit Patient'
                    : 'You Are in the Secure Waiting Room'}
                </Text>
                <Text style={styles.waitingDesc}>
                  {role === 'doctor'
                    ? `Patient ${appointment.patientName || 'Patient'} can join once you start the consultation room.`
                    : `Your session with ${appointment.doctorName} will begin when both participants connect. Check your audio and camera controls below.`}
                </Text>

                <View style={styles.deviceCheckRow}>
                  <View style={styles.devicePill}>
                    {micEnabled ? (
                      <Mic size={14} color={COLORS.primary} />
                    ) : (
                      <MicOff size={14} color={COLORS.danger} />
                    )}
                    <Text style={styles.devicePillText}>
                      Mic: {micEnabled ? 'On' : 'Muted'}
                    </Text>
                  </View>
                  <View style={styles.devicePill}>
                    {cameraEnabled ? (
                      <Video size={14} color={COLORS.primary} />
                    ) : (
                      <VideoOff size={14} color={COLORS.danger} />
                    )}
                    <Text style={styles.devicePillText}>
                      Camera: {cameraEnabled ? 'On' : 'Off'}
                    </Text>
                  </View>
                </View>

                <PrimaryButton
                  title={
                    role === 'doctor'
                      ? 'Start Video Consultation'
                      : 'Join Consultation Room'
                  }
                  icon={<Video size={17} color={COLORS.textInverse} />}
                  onPress={handleEnterRoom}
                  style={styles.enterBtn}
                />
              </View>
            ) : isDisconnected ? (
              <View style={styles.waitingBody}>
                <View style={[styles.waitingIcon, { backgroundColor: COLORS.dangerBg }]}>
                  <AlertTriangle size={32} color={COLORS.danger} />
                </View>
                <Text style={styles.waitingTitle}>Connection Interrupted</Text>
                <Text style={styles.waitingDesc}>
                  Your consultation network connection dropped. Tap Reconnect to rejoin room {session?.roomId}.
                </Text>
                <PrimaryButton
                  title="Reconnect to Consultation"
                  icon={<RefreshCw size={16} color={COLORS.textInverse} />}
                  onPress={handleReconnect}
                  style={styles.enterBtn}
                />
              </View>
            ) : isEnded ? (
              <View style={styles.waitingBody}>
                <View style={styles.waitingIcon}>
                  <UserCheck size={32} color={COLORS.primary} />
                </View>
                <Text style={styles.waitingTitle}>Consultation Ended</Text>
                <Text style={styles.waitingDesc}>
                  Session duration: {formatElapsed(elapsedSeconds)}. Thank you for using MediConnect Telehealth.
                </Text>
                <SecondaryButton
                  title="Return to Appointments"
                  onPress={() => navigation.goBack()}
                  style={styles.enterBtn}
                />
              </View>
            ) : (
              <View style={styles.activeCallStage}>
                <View style={styles.remoteParticipantBox}>
                  {role === 'doctor' ? (
                    <View style={styles.participantCircle}>
                      <Video size={30} color={COLORS.textInverse} />
                    </View>
                  ) : (
                    <DoctorAvatar
                      doctorId={appointment.doctorId}
                      name={appointment.doctorName}
                      photoUrl={appointment.doctorPhotoUrl}

                      size={72}

                    />
                  )}
                  <Text style={styles.remoteName}>
                    {role === 'doctor'
                      ? appointment.patientName || 'Patient'
                      : appointment.doctorName}
                  </Text>
                  <Text style={styles.remoteSub}>
                    {providerStatus.isConfigured
                      ? 'Encrypted WebRTC media channel active'
                      : 'Local session active — live media requires WebRTC SDK & token server'}
                  </Text>

                  {session?.joinUrl ? (
                    <TouchableOpacity
                      onPress={() => Linking.openURL(session.joinUrl)}
                      style={styles.launchExternalBtn}
                    >
                      <ExternalLink size={14} color={COLORS.textInverse} />
                      <Text style={styles.launchExternalText}>
                        Open Configured Video Room
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                {/* Local Self-Preview Tile */}
                <View style={styles.localPreviewTile}>
                  {cameraEnabled ? (
                    <Video size={18} color={COLORS.textInverse} />
                  ) : (
                    <VideoOff size={18} color={COLORS.danger} />
                  )}
                  <Text style={styles.localPreviewLabel}>
                    You ({cameraEnabled ? 'Cam On' : 'Cam Off'})
                  </Text>
                </View>
              </View>
            )}
          </View>

          {/* Media Controls Bar */}
          {!isEnded ? (
            <View style={styles.controlsBar}>
              <TouchableOpacity
                onPress={handleToggleMic}
                accessibilityRole="button"
                accessibilityLabel={micEnabled ? 'Mute microphone' : 'Unmute microphone'}
                style={[
                  styles.controlBtn,
                  !micEnabled && styles.controlBtnOff,
                ]}
              >
                {micEnabled ? (
                  <Mic size={20} color={COLORS.textPrimary} />
                ) : (
                  <MicOff size={20} color={COLORS.danger} />
                )}
                <Text style={styles.controlLabel}>
                  {micEnabled ? 'Mute' : 'Muted'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleToggleCamera}
                accessibilityRole="button"
                accessibilityLabel={cameraEnabled ? 'Turn camera off' : 'Turn camera on'}
                style={[
                  styles.controlBtn,
                  !cameraEnabled && styles.controlBtnOff,
                ]}
              >
                {cameraEnabled ? (
                  <Video size={20} color={COLORS.textPrimary} />
                ) : (
                  <VideoOff size={20} color={COLORS.danger} />
                )}
                <Text style={styles.controlLabel}>
                  {cameraEnabled ? 'Camera' : 'Cam Off'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleToggleSpeaker}
                accessibilityRole="button"
                accessibilityLabel={speakerOn ? 'Mute speaker' : 'Turn speaker on'}
                style={[
                  styles.controlBtn,
                  !speakerOn && styles.controlBtnOff,
                ]}
              >
                {speakerOn ? (
                  <Volume2 size={20} color={COLORS.textPrimary} />
                ) : (
                  <VolumeX size={20} color={COLORS.danger} />
                )}
                <Text style={styles.controlLabel}>
                  {speakerOn ? 'Speaker' : 'Audio Off'}
                </Text>
              </TouchableOpacity>

              {!inWaitingRoom && !isDisconnected ? (
                <TouchableOpacity
                  onPress={handleSimulateDrop}
                  accessibilityRole="button"
                  accessibilityLabel="Test connection drop and reconnect"
                  style={styles.controlBtn}
                >
                  <RefreshCw size={18} color={COLORS.warningText} />
                  <Text style={styles.controlLabel}>Reconnect</Text>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity
                onPress={handleEndCall}
                accessibilityRole="button"
                accessibilityLabel="End video consultation"
                style={[styles.controlBtn, styles.endCallBtn]}
              >
                <PhoneOff size={20} color={COLORS.textInverse} />
                <Text style={styles.endCallLabel}>End</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        {/* Appointment Details Card Visible During Consultation */}
        <View style={styles.detailsCard}>
          <Text style={styles.detailsTitle}>Appointment Details</Text>
          <View style={styles.detailRow}>
            <Calendar size={15} color={COLORS.primary} />
            <Text style={styles.detailText}>
              {formatDisplayDate(appointment.date)} at {formatTime12h(appointment.time)}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <UserCheck size={15} color={COLORS.primary} />
            <Text style={styles.detailText}>
              {appointment.doctorName} ({appointment.specialty})
            </Text>
          </View>
          <View style={styles.detailRow}>
            <ShieldCheck size={15} color={COLORS.primary} />
            <Text style={styles.detailText}>
              Booking ID: {appointment.bookingCode || appointment.id} • Room:{' '}
              {session?.roomId}
            </Text>
          </View>
          {appointment.reason ? (
            <View style={styles.reasonBox}>
              <Text style={styles.reasonLabel}>Consultation Reason</Text>
              <Text style={styles.reasonValue}>{appointment.reason}</Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  scroll: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xxxl,
    gap: SPACING.md,
  },
  contentWide: {
    maxWidth: 820,
    width: '100%',
    alignSelf: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  loadingText: {
    ...TYPOGRAPHY.body,
    marginTop: SPACING.md,
  },
  encBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  encText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  integrationBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
  },
  integrationBody: {
    flex: 1,
  },
  integrationTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.warningText,
    marginBottom: 2,
  },
  integrationText: {
    fontSize: 12,
    color: COLORS.warningText,
    lineHeight: 17,
  },
  monoInline: {
    fontWeight: '700',
  },
  statusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  timerText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  stageCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    overflow: 'hidden',
    ...SHADOWS.card,
  },
  stageSurface: {
    minHeight: 300,
    backgroundColor: COLORS.primarySoft,
    padding: SPACING.xl,
    justifyContent: 'center',
  },
  waitingBody: {
    alignItems: 'center',
    gap: SPACING.sm,
  },
  waitingIcon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  waitingTitle: {
    ...TYPOGRAPHY.h2,
    textAlign: 'center',
  },
  waitingDesc: {
    ...TYPOGRAPHY.body,
    textAlign: 'center',
    maxWidth: 420,
  },
  deviceCheckRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: SPACING.sm,
  },
  devicePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
  },
  devicePillText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  enterBtn: {
    marginTop: SPACING.md,
    minWidth: 230,
  },
  activeCallStage: {
    minHeight: 260,
    backgroundColor: COLORS.navyDark,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  remoteParticipantBox: {
    alignItems: 'center',
    gap: 8,
  },
  participantCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.primaryFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  remoteName: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
  remoteSub: {
    fontSize: 12,
    color: COLORS.textMutedOnDark,
    textAlign: 'center',
    maxWidth: 320,
  },
  launchExternalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primaryFill,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.full,
    marginTop: 6,
  },
  launchExternalText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
  localPreviewTile: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    backgroundColor: 'rgba(12, 28, 55, 0.85)',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 4,
  },
  localPreviewLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
  controlsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.sm,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  controlBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 56,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
    gap: 4,
  },
  controlBtnOff: {
    backgroundColor: COLORS.dangerBg,
  },
  controlLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  endCallBtn: {
    backgroundColor: COLORS.dangerFill,
  },
  endCallLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
  detailsCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    gap: 10,
    ...SHADOWS.subtle,
  },
  detailsTitle: {
    ...TYPOGRAPHY.h3,
    marginBottom: 2,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailText: {
    fontSize: 13,
    color: COLORS.textPrimary,
    fontWeight: '500',
    flex: 1,
  },
  reasonBox: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginTop: 2,
  },
  reasonLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
  },
  reasonValue: {
    fontSize: 13,
    color: COLORS.textPrimary,
    marginTop: 2,
  },
}));
