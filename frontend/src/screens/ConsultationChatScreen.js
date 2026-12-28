import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Video } from 'lucide-react-native';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../constants/theme';
import { useAppData } from '../hooks/useAppData';
import { appointmentService } from '../services/appointmentService';
import { createEntityId } from '../services/storageService';
import { isRemoteEnabled } from '../services/apiClient';
import {
  reconcileMessageList,
  telehealthChatService,
} from '../features/telehealth/telehealthChatService';
import { createConsultationSignalingClient } from '../features/telehealth/telehealthSignalingService';
import TelehealthChatPanel from '../features/telehealth/TelehealthChatPanel';
import DoctorAvatar from '../components/appointments/DoctorAvatar';

export default function ConsultationChatScreen({ navigation, route }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const { appointmentId, role = 'patient' } = route?.params || {};
  const { appointments, profile } = useAppData();

  const [appointment, setAppointment] = useState(
    () => appointments.find((a) => a.id === appointmentId) || null
  );
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [peerOnline, setPeerOnline] = useState(false);
  const [peerInCall, setPeerInCall] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  const [peerName, setPeerName] = useState(
    role === 'doctor' ? 'Patient' : 'Doctor'
  );

  const sigRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
    let active = true;
    async function load() {
      let target = appointments.find((a) => a.id === appointmentId) || null;
      if (!target) {
        const all = await appointmentService.getAppointments().catch(() => []);
        target = all.find((a) => a.id === appointmentId) || null;
      }
      if (!active) return;
      setAppointment(target);
      const res = await telehealthChatService.getMessages(appointmentId, {
        viewerRole: role,
        appointment: target,
      });
      if (!active) return;
      setMessages(res?.messages || []);
      setPeerName(
        res?.peerName ||
          (role === 'doctor' ? target?.patientName || 'Patient' : target?.doctorName || 'Doctor')
      );
      setPeerOnline(Boolean(res?.peerOnline));
      setPeerInCall(Boolean(res?.peerInCall));
      setLoading(false);
      await telehealthChatService.markAsRead(appointmentId, { readerRole: role }).catch(() => {});
    }
    load().catch(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [appointmentId, appointments, role]);

  useEffect(() => {
    if (!appointmentId || !isRemoteEnabled()) return undefined;
    const client = createConsultationSignalingClient(appointmentId);
    sigRef.current = client;

    client.on('room.state', (state) => {
      setPeerOnline(Boolean(state.peerOnline));
      setPeerInCall(Boolean(state.peerInCall));
      if (state.peerName) setPeerName(state.peerName);
    });
    client.on('presence.update', (state) => {
      if (state.role !== role) {
        setPeerOnline(Boolean(state.peerOnline));
        setPeerInCall(Boolean(state.peerInCall));
      }
    });
    client.on('chat.typing', (data) => {
      if (data.role === role) return;
      setPeerTyping(Boolean(data.isTyping));
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      if (data.isTyping) {
        typingTimeoutRef.current = setTimeout(() => setPeerTyping(false), 4500);
      }
    });
    client.on('chat.message', (msg) => {
      setMessages((prev) => reconcileMessageList(prev, msg));
      if (msg.senderRole !== role && msg.senderRole !== 'system') {
        telehealthChatService
          .markAsRead(appointmentId, { upToMessageId: msg.id, readerRole: role })
          .catch(() => {});
      }
    });
    client.on('chat.read', (evt) => {
      const ids = new Set(evt.messageIds || []);
      if (ids.size === 0) return;
      setMessages((prev) =>
        prev.map((m) => (ids.has(m.id) ? { ...m, readAt: evt.readAt } : m))
      );
    });

    client.connect();
    return () => {
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      client.disconnect();
      sigRef.current = null;
    };
  }, [appointmentId, role]);

  const handleSendMessage = async ({ messageType, body, payload, replyToMessageId }) => {
    const tempId = createEntityId('tmp');
    const actorName =
      role === 'doctor' ? appointment?.doctorName || 'Doctor' : profile?.fullName || 'Patient';
    const optimistic = {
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
    };
    setMessages((prev) => [...prev, optimistic]);
    const saved = await telehealthChatService.sendMessage(appointmentId, {
      messageType,
      body,
      payload,
      replyToMessageId,
      clientTempId: tempId,
      senderRole: role,
      senderName: actorName,
    });
    setMessages((prev) => reconcileMessageList(prev, saved));
  };

  const handleSimulateDoctorReply = async () => {
    setPeerTyping(true);
    setTimeout(async () => {
      setPeerTyping(false);
      // Mark patient's prior messages read for realistic double-tick transition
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
        body: 'Thanks for sharing your update. Your trend looks steady—let me send a follow-up note.',
        senderRole: role === 'doctor' ? 'patient' : 'doctor',
        senderName: peerName,
      });
      setMessages((prev) => reconcileMessageList(prev, reply));
      if (role !== 'doctor') {
        const note = await telehealthChatService.sendMessage(appointmentId, {
          messageType: 'clinical_note',
          body: 'Continue current dosage, stay hydrated, and track morning BP for 7 days. Contact Emergency SOS if severe symptoms develop.',
          payload: {
            title: 'Doctor Follow-Up Note',
            followUpDate: 'Next 7 days',
          },
          senderRole: 'doctor',
          senderName: peerName,
        });
        setMessages((prev) => reconcileMessageList(prev, note));
      }
    }, 1500);
  };

  const statusText = peerTyping
    ? 'Typing...'
    : peerInCall
      ? 'In video call'
      : peerOnline
        ? 'Online'
        : appointment?.specialty || (role === 'doctor' ? 'Patient' : 'Consultation Chat');

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <ArrowLeft size={20} color={COLORS.textPrimary} />
        </TouchableOpacity>

        <View style={styles.avatarWrap}>
          <DoctorAvatar
            doctorId={appointment?.doctorId}
            name={peerName}
            photoUrl={role === 'patient' ? appointment?.doctorPhotoUrl : null}
            size={40}
          />
          {peerOnline || peerInCall ? <View style={styles.onlineDot} /> : null}
        </View>

        <View style={styles.headerMeta}>
          <Text style={styles.headerName} numberOfLines={1}>
            {peerName}
          </Text>
          <Text
            style={[
              styles.headerSub,
              (peerTyping || peerOnline || peerInCall) && { color: COLORS.primary, fontWeight: '600' },
            ]}
            numberOfLines={1}
          >
            {statusText}
          </Text>
        </View>

        <TouchableOpacity
          onPress={() =>
            navigation.navigate('VideoConsultation', {
              appointmentId,
              role,
            })
          }
          style={styles.videoBtn}
          accessibilityRole="button"
          accessibilityLabel="Start video consultation"
        >
          <Video size={17} color={COLORS.textInverse} />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TelehealthChatPanel
          navigation={navigation}
          messages={messages}
          selfRole={role}
          peerName={peerName}
          peerTyping={peerTyping}
          loading={loading}
          showDemoSimulator={!peerOnline}
          onSendMessage={handleSendMessage}
          onTypingChange={(isTyping) => sigRef.current?.send('chat.typing', { isTyping })}
          onSimulateDoctorReply={handleSimulateDoctorReply}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: COLORS.surface,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingHorizontal: SPACING.md,
      paddingVertical: 10,
      backgroundColor: COLORS.surface,
      borderBottomWidth: 1,
      borderBottomColor: COLORS.borderLight,
    },
    backBtn: {
      width: 38,
      height: 38,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.background,
      alignItems: 'center',
      justifyContent: 'center',
    },
    avatarWrap: {
      position: 'relative',
    },
    onlineDot: {
      position: 'absolute',
      right: 0,
      bottom: 0,
      width: 11,
      height: 11,
      borderRadius: 6,
      backgroundColor: COLORS.tealProgress,
      borderWidth: 2,
      borderColor: COLORS.surface,
    },
    headerMeta: {
      flex: 1,
      minWidth: 0,
    },
    headerName: {
      ...TYPOGRAPHY.h3,
      fontSize: 15.5,
    },
    headerSub: {
      ...TYPOGRAPHY.caption,
      marginTop: 1,
    },
    videoBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: COLORS.primaryFill,
      alignItems: 'center',
      justifyContent: 'center',
    },
  })
);
