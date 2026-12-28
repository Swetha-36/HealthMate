import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import {
  Activity,
  ArrowDown,
  Check,
  CheckCheck,
  ClipboardList,
  Clock,
  FileText,
  Image as ImageIcon,
  MessageSquare,
  Plus,
  Reply,
  Send,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Video,
  X,
} from 'lucide-react-native';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../constants/theme';
import { useAppData } from '../../hooks/useAppData';
import { useToast } from '../../contexts/ToastContext';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import {
  DOCTOR_QUICK_REPLIES,
  QUICK_SYMPTOMS_CHIPS,
  buildVisitBriefCardPayload,
  buildVitalsCardPayload,
  formatMessageTime,
  groupMessagesWithDates,
} from './telehealthChatService';

function TypingDots() {
  const { COLORS } = useAppTheme();
  const reducedMotion = useReducedMotion();
  const [d1] = useState(() => new Animated.Value(0.3));
  const [d2] = useState(() => new Animated.Value(0.3));
  const [d3] = useState(() => new Animated.Value(0.3));

  useEffect(() => {
    if (reducedMotion) {
      d1.setValue(0.9);
      d2.setValue(0.9);
      d3.setValue(0.9);
      return undefined;
    }
    const pulse = (val, delay) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(val, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(val, { toValue: 0.3, duration: 300, useNativeDriver: true }),
          Animated.delay(450 - delay),
        ])
      );
    const l1 = pulse(d1, 0);
    const l2 = pulse(d2, 150);
    const l3 = pulse(d3, 300);
    l1.start();
    l2.start();
    l3.start();
    return () => {
      l1.stop();
      l2.stop();
      l3.stop();
    };
  }, [d1, d2, d3, reducedMotion]);

  return (
    <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center', height: 14 }}>
      {[d1, d2, d3].map((v, i) => (
        <Animated.View
          key={i}
          style={{
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: COLORS.primary,
            opacity: v,
          }}
        />
      ))}
    </View>
  );
}

export default function TelehealthChatPanel({
  navigation,
  messages = [],
  selfRole = 'patient',
  peerName = 'Doctor',
  peerTyping = false,
  loading = false,
  unreadBelowCount = 0,
  showDemoSimulator = false,
  onSendMessage,
  onTypingChange,
  onSimulateDoctorReply,
  onPressEmergencySos,
  compact = false,
}) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const { showToast } = useToast();
  const { profile, medicines, vitalsSnapshot, pregnancyProfile } = useAppData();

  const listRef = useRef(null);
  const typingTimerRef = useRef(null);
  const lastTypingEmitRef = useRef(0);

  const [draft, setDraft] = useState('');
  const [trayOpen, setTrayOpen] = useState(false);
  const [traySubmode, setTraySubmode] = useState('menu'); // 'menu' | 'symptoms' | 'quick_replies' | 'doctor_note'
  const [noteDraft, setNoteDraft] = useState('');
  const [followUpDateDraft, setFollowUpDateDraft] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [previewImageUri, setPreviewImageUri] = useState(null);
  const [scrolledUp, setScrolledUp] = useState(false);
  const [highlightedId, setHighlightedId] = useState(null);

  const groupedItems = useMemo(() => groupMessagesWithDates(messages), [messages]);
  const msgById = useMemo(() => {
    const map = new Map();
    messages.forEach((m) => {
      if (m.id) map.set(m.id, m);
    });
    return map;
  }, [messages]);

  useEffect(() => {
    if (!scrolledUp && groupedItems.length > 0) {
      const t = setTimeout(() => {
        listRef.current?.scrollToEnd?.({ animated: true });
      }, 60);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [groupedItems.length, peerTyping, scrolledUp]);

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    };
  }, []);

  const handleChangeText = (text) => {
    setDraft(text);
    const now = Date.now();
    if (onTypingChange && text.trim().length > 0 && now - lastTypingEmitRef.current > 2000) {
      lastTypingEmitRef.current = now;
      onTypingChange(true);
    }
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      onTypingChange?.(false);
    }, 3500);
  };

  const handleSendText = async (overrideText = null) => {
    const text = String(overrideText ?? draft).trim();
    if (!text) return;
    setDraft('');
    setTrayOpen(false);
    setTraySubmode('menu');
    onTypingChange?.(false);
    const replyId = replyTo?.id || null;
    setReplyTo(null);
    await onSendMessage?.({
      messageType: 'text',
      body: text,
      replyToMessageId: replyId,
    });
  };

  const handleShareVitals = async () => {
    setTrayOpen(false);
    const payload = buildVitalsCardPayload(vitalsSnapshot);
    if (!payload.entries.length) {
      showToast({
        type: 'info',
        title: 'No vitals logged yet',
        message: 'Log a BP or glucose reading in Vitals & Trends first.',
      });
      return;
    }
    await onSendMessage?.({
      messageType: 'vitals_card',
      body: 'Shared latest vitals snapshot',
      payload,
    });
    showToast({ type: 'success', title: 'Vitals shared', message: 'Sent structured vitals card.' });
  };

  const handleShareVisitBrief = async () => {
    setTrayOpen(false);
    const payload = buildVisitBriefCardPayload(profile, medicines, vitalsSnapshot, pregnancyProfile);
    await onSendMessage?.({
      messageType: 'visit_brief_card',
      body: 'Shared Patient Visit Brief',
      payload,
    });
    showToast({ type: 'success', title: 'Visit Brief shared', message: 'Clinical snapshot sent to chat.' });
  };

  const handleSendDoctorNote = async () => {
    const body = noteDraft.trim();
    if (!body) return;
    setNoteDraft('');
    setFollowUpDateDraft('');
    setTrayOpen(false);
    setTraySubmode('menu');
    await onSendMessage?.({
      messageType: 'clinical_note',
      body,
      payload: {
        title: 'Doctor Follow-Up Note',
        followUpDate: followUpDateDraft.trim() || null,
        savedAt: new Date().toISOString(),
      },
    });
    showToast({ type: 'success', title: 'Follow-up note sent', message: 'Saved to consultation transcript.' });
  };

  const handlePickPhoto = async () => {
    setTrayOpen(false);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.7,
        base64: Platform.OS === 'web',
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const dataUri =
        Platform.OS === 'web' && asset.base64
          ? `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`
          : asset.uri;
      await onSendMessage?.({
        messageType: 'attachment',
        body: asset.fileName || (selfRole === 'doctor' ? 'Prescription Photo' : 'Shared Photo'),
        payload: {
          kind: 'image',
          uri: dataUri,
          fileName: asset.fileName || 'photo.jpg',
          mimeType: asset.mimeType || 'image/jpeg',
        },
      });
    } catch {
      showToast({ type: 'warning', title: 'Photo unavailable', message: 'Could not open image picker.' });
    }
  };

  const handlePickDocument = async () => {
    setTrayOpen(false);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      await onSendMessage?.({
        messageType: 'attachment',
        body: asset.name || 'Attached Document',
        payload: {
          kind: asset.mimeType?.startsWith('image/') ? 'image' : 'document',
          uri: asset.uri,
          fileName: asset.name || 'document.pdf',
          mimeType: asset.mimeType || 'application/pdf',
          size: asset.size || null,
        },
      });
    } catch {
      showToast({ type: 'warning', title: 'File unavailable', message: 'Could not pick document.' });
    }
  };

  const jumpToMessage = (targetId) => {
    const idx = groupedItems.findIndex((it) => it.kind === 'message' && it.message.id === targetId);
    if (idx < 0) return;
    try {
      listRef.current?.scrollToIndex?.({ index: idx, animated: true, viewPosition: 0.4 });
    } catch {
      // Fallback safely
    }
    setHighlightedId(targetId);
    setTimeout(() => setHighlightedId(null), 1200);
  };

  const renderTicks = (msg) => {
    if (msg.deliveryState === 'sending') {
      return <Clock size={12} color={COLORS.textMutedOnDark} />;
    }
    if (msg.readAt) {
      return <CheckCheck size={14} color={COLORS.tealProgress} />;
    }
    if (msg.deliveredAt) {
      return <CheckCheck size={14} color={COLORS.textMutedOnDark} />;
    }
    return <Check size={13} color={COLORS.textMutedOnDark} />;
  };

  const renderCardContent = (msg, isSelf) => {
    const p = msg.payload || {};
    if (msg.messageType === 'vitals_card') {
      const entries = Array.isArray(p.entries) ? p.entries : [];
      return (
        <View style={[styles.richCard, isSelf && styles.richCardOnDark]}>
          <View style={styles.richHeader}>
            <Activity size={14} color={isSelf ? COLORS.tealProgress : COLORS.primary} />
            <Text style={[styles.richTitle, isSelf && styles.richTitleOnDark]}>
              {p.title || 'Latest Vitals'}
            </Text>
          </View>
          {entries.map((entry, idx) => (
            <View key={idx} style={styles.richMetricRow}>
              <Text style={[styles.richMetricLabel, isSelf && styles.richSubOnDark]}>
                {entry.metric}
              </Text>
              <Text style={[styles.richMetricVal, isSelf && styles.richTitleOnDark]}>
                {entry.value}
              </Text>
            </View>
          ))}
        </View>
      );
    }

    if (msg.messageType === 'visit_brief_card') {
      return (
        <View style={[styles.richCard, isSelf && styles.richCardOnDark]}>
          <View style={styles.richHeader}>
            <ClipboardList size={14} color={isSelf ? COLORS.tealProgress : COLORS.primary} />
            <Text style={[styles.richTitle, isSelf && styles.richTitleOnDark]}>
              {p.title || 'Patient Visit Brief'}
            </Text>
          </View>
          <Text style={[styles.richLine, isSelf && styles.richSubOnDark]}>
            Blood Group: {p.bloodGroup || 'N/A'} • {p.activeMedicinesCount ?? 0} active meds
          </Text>
          <Text style={[styles.richLine, isSelf && styles.richSubOnDark]}>
            Allergies: {p.allergies || 'None recorded'}
          </Text>
          {p.latestBp || p.latestGlucose ? (
            <Text style={[styles.richLine, isSelf && styles.richSubOnDark]}>
              {[p.latestBp ? `BP ${p.latestBp}` : null, p.latestGlucose ? `Sugar ${p.latestGlucose}` : null]
                .filter(Boolean)
                .join(' • ')}
            </Text>
          ) : null}
          {p.pregnancyWeek ? (
            <Text style={[styles.richLine, isSelf && styles.richSubOnDark]}>
              Maternity: Week {p.pregnancyWeek} ({p.trimesterLabel})
            </Text>
          ) : null}
        </View>
      );
    }

    if (msg.messageType === 'clinical_note') {
      return (
        <View style={styles.doctorNoteCard}>
          <View style={styles.richHeader}>
            <Stethoscope size={14} color={COLORS.primary} />
            <Text style={styles.doctorNoteTitle}>{p.title || 'Doctor Follow-Up Note'}</Text>
          </View>
          <Text style={styles.doctorNoteBody}>{msg.body}</Text>
          <View style={styles.doctorNoteFooter}>
            <Text style={styles.savedChip}>Saved to Consultation</Text>
            {p.followUpDate ? (
              <Text style={styles.followUpChip}>Follow-up: {p.followUpDate}</Text>
            ) : null}
          </View>
        </View>
      );
    }

    if (msg.messageType === 'attachment') {
      const isImg = p.kind === 'image' && p.uri;
      return (
        <View style={styles.attachWrap}>
          {isImg ? (
            <TouchableOpacity
              activeOpacity={0.88}
              onPress={() => setPreviewImageUri(p.uri)}
              accessibilityRole="button"
              accessibilityLabel="Preview shared image"
            >
              <Image source={{ uri: p.uri }} style={styles.attachThumb} resizeMode="cover" />
            </TouchableOpacity>
          ) : (
            <View style={[styles.docChip, isSelf && styles.richCardOnDark]}>
              <FileText size={16} color={isSelf ? COLORS.tealProgress : COLORS.primary} />
              <Text
                style={[styles.docChipText, isSelf && styles.richTitleOnDark]}
                numberOfLines={1}
              >
                {p.fileName || msg.body || 'Document'}
              </Text>
            </View>
          )}
          {msg.body && !isImg ? null : (
            <Text style={[styles.msgText, isSelf && styles.msgTextSelf, { marginTop: 4 }]}>
              {p.fileName || msg.body}
            </Text>
          )}
        </View>
      );
    }

    return <Text style={[styles.msgText, isSelf && styles.msgTextSelf]}>{msg.body}</Text>;
  };

  const renderItem = ({ item }) => {
    if (item.kind === 'date') {
      return (
        <View style={styles.datePillWrap}>
          <View style={styles.datePill}>
            <Text style={styles.datePillText}>{item.label}</Text>
          </View>
        </View>
      );
    }

    const msg = item.message;
    if (msg.messageType === 'call_event' || msg.senderRole === 'system') {
      return (
        <View style={styles.systemPillWrap}>
          <View style={styles.systemPill}>
            <Video size={12} color={COLORS.primary} />
            <Text style={styles.systemPillText}>{msg.body}</Text>
            <Text style={styles.systemPillTime}>{formatMessageTime(msg.createdAt)}</Text>
          </View>
        </View>
      );
    }

    const isSelf = msg.senderRole === selfRole;
    const quoted = msg.replyToMessageId ? msgById.get(msg.replyToMessageId) : null;
    const isHighlighted = highlightedId === msg.id;

    return (
      <View
        style={[
          styles.bubbleRow,
          isSelf ? styles.bubbleRowSelf : styles.bubbleRowPeer,
          item.groupedWithPrev && { marginTop: 3 },
        ]}
      >
        <TouchableOpacity
          activeOpacity={0.9}
          onLongPress={() => setReplyTo(msg)}
          style={[
            styles.bubble,
            isSelf ? styles.bubbleSelf : styles.bubblePeer,
            item.groupedWithPrev && isSelf && styles.bubbleSelfGrouped,
            item.groupedWithPrev && !isSelf && styles.bubblePeerGrouped,
            msg.messageType === 'clinical_note' && styles.bubbleNoteOverride,
            isHighlighted && styles.bubbleHighlight,
          ]}
        >
          {!isSelf && !item.groupedWithPrev ? (
            <Text style={styles.senderLabel}>{msg.senderName}</Text>
          ) : null}

          {quoted ? (
            <TouchableOpacity
              onPress={() => jumpToMessage(quoted.id)}
              style={[styles.quoteBox, isSelf && styles.quoteBoxSelf]}
            >
              <Text style={[styles.quoteAuthor, isSelf && { color: COLORS.tealProgress }]}>
                {quoted.senderName}
              </Text>
              <Text
                style={[styles.quoteText, isSelf && { color: COLORS.textMutedOnDark }]}
                numberOfLines={1}
              >
                {quoted.body || quoted.messageType}
              </Text>
            </TouchableOpacity>
          ) : null}

          {renderCardContent(msg, isSelf)}

          <View style={styles.metaFooter}>
            <Text
              style={[
                styles.timeText,
                isSelf && msg.messageType !== 'clinical_note' && styles.timeTextSelf,
              ]}
            >
              {formatMessageTime(msg.createdAt)}
            </Text>
            {isSelf && msg.messageType !== 'clinical_note' ? renderTicks(msg) : null}
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setReplyTo(msg)}
          style={styles.replyIconBtn}
          accessibilityRole="button"
          accessibilityLabel="Reply to message"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Reply size={13} color={COLORS.textMuted} />
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.root}>
      {/* Slim Clinical Safety Strip */}
      <View style={styles.safetyStrip}>
        <ShieldAlert size={13} color={COLORS.primary} />
        <Text style={styles.safetyText} numberOfLines={2}>
          Private consultation chat. For emergencies, use{' '}
          <Text
            style={styles.safetyLink}
            onPress={() => {
              if (onPressEmergencySos) onPressEmergencySos();
              else navigation?.navigate?.('EmergencySos');
            }}
          >
            Emergency SOS
          </Text>
          .
        </Text>
        {showDemoSimulator && onSimulateDoctorReply ? (
          <TouchableOpacity
            onPress={onSimulateDoctorReply}
            style={styles.simChip}
            accessibilityRole="button"
          >
            <Sparkles size={11} color={COLORS.primary} />
            <Text style={styles.simChipText}>Simulate Reply</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="small" color={COLORS.primary} />
          <Text style={styles.loadingText}>Loading consultation messages...</Text>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={groupedItems}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={[styles.listContent, compact && { paddingHorizontal: 10 }]}
          showsVerticalScrollIndicator={false}
          onScrollToIndexFailed={() => {}}
          onScroll={(e) => {
            const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
            const distanceFromBottom =
              contentSize.height - (contentOffset.y + layoutMeasurement.height);
            setScrolledUp(distanceFromBottom > 120);
          }}
          scrollEventThrottle={100}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <MessageSquare size={28} color={COLORS.primary} />
              <Text style={styles.emptyTitle}>Start your private consultation chat</Text>
              <Text style={styles.emptySub}>
                Share vitals, your Visit Brief, or questions before or during video.
              </Text>
            </View>
          }
          ListFooterComponent={
            peerTyping ? (
              <View style={[styles.bubbleRow, styles.bubbleRowPeer]}>
                <View style={[styles.bubble, styles.bubblePeer, styles.typingBubble]}>
                  <TypingDots />
                  <Text style={styles.typingLabel}>{peerName} is typing...</Text>
                </View>
              </View>
            ) : null
          }
        />
      )}

      {/* Floating Jump-to-Bottom Pill */}
      {scrolledUp ? (
        <TouchableOpacity
          activeOpacity={0.86}
          onPress={() => {
            setScrolledUp(false);
            listRef.current?.scrollToEnd?.({ animated: true });
          }}
          style={styles.jumpPill}
          accessibilityRole="button"
        >
          <ArrowDown size={14} color={COLORS.textInverse} />
          <Text style={styles.jumpPillText}>
            {unreadBelowCount > 0 ? `${unreadBelowCount} new messages` : 'Latest'}
          </Text>
        </TouchableOpacity>
      ) : null}

      {/* Quoted Reply Banner */}
      {replyTo ? (
        <View style={styles.replyBanner}>
          <View style={styles.replyAccent} />
          <View style={{ flex: 1 }}>
            <Text style={styles.replyAuthor}>Replying to {replyTo.senderName}</Text>
            <Text style={styles.replyPreview} numberOfLines={1}>
              {replyTo.body || replyTo.messageType}
            </Text>
          </View>
          <TouchableOpacity onPress={() => setReplyTo(null)} accessibilityRole="button">
            <X size={16} color={COLORS.textMuted} />
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Clinical Quick-Share Tray */}
      {trayOpen ? (
        <View style={styles.tray}>
          {traySubmode === 'menu' ? (
            selfRole === 'doctor' ? (
              <View style={styles.trayGrid}>
                <TouchableOpacity style={styles.trayTile} onPress={() => setTraySubmode('doctor_note')}>
                  <Stethoscope size={18} color={COLORS.primary} />
                  <Text style={styles.trayTileText}>Follow-Up Note</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.trayTile} onPress={handlePickPhoto}>
                  <ImageIcon size={18} color={COLORS.primary} />
                  <Text style={styles.trayTileText}>Rx Photo</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.trayTile} onPress={() => setTraySubmode('quick_replies')}>
                  <Sparkles size={18} color={COLORS.primary} />
                  <Text style={styles.trayTileText}>Quick Replies</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.trayTile} onPress={handlePickDocument}>
                  <FileText size={18} color={COLORS.primary} />
                  <Text style={styles.trayTileText}>Attach PDF</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.trayGrid}>
                <TouchableOpacity style={styles.trayTile} onPress={handleShareVisitBrief}>
                  <ClipboardList size={18} color={COLORS.primary} />
                  <Text style={styles.trayTileText}>Visit Brief</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.trayTile} onPress={handleShareVitals}>
                  <Activity size={18} color={COLORS.primary} />
                  <Text style={styles.trayTileText}>Latest Vitals</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.trayTile} onPress={handlePickDocument}>
                  <FileText size={18} color={COLORS.primary} />
                  <Text style={styles.trayTileText}>Report / Photo</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.trayTile} onPress={() => setTraySubmode('symptoms')}>
                  <Sparkles size={18} color={COLORS.primary} />
                  <Text style={styles.trayTileText}>Quick Symptoms</Text>
                </TouchableOpacity>
              </View>
            )
          ) : traySubmode === 'symptoms' ? (
            <View>
              <View style={styles.traySubHeader}>
                <Text style={styles.traySubTitle}>Quick Symptoms</Text>
                <TouchableOpacity onPress={() => setTraySubmode('menu')}>
                  <Text style={styles.backLink}>Back</Text>
                </TouchableOpacity>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {QUICK_SYMPTOMS_CHIPS.map((chip) => (
                  <TouchableOpacity key={chip} style={styles.quickChip} onPress={() => handleSendText(chip)}>
                    <Text style={styles.quickChipText}>{chip}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          ) : traySubmode === 'quick_replies' ? (
            <View>
              <View style={styles.traySubHeader}>
                <Text style={styles.traySubTitle}>Clinical Quick Replies</Text>
                <TouchableOpacity onPress={() => setTraySubmode('menu')}>
                  <Text style={styles.backLink}>Back</Text>
                </TouchableOpacity>
              </View>
              <ScrollView style={{ maxHeight: 150 }} contentContainerStyle={{ gap: 6 }}>
                {DOCTOR_QUICK_REPLIES.map((line) => (
                  <TouchableOpacity key={line} style={styles.quickReplyRow} onPress={() => handleSendText(line)}>
                    <Text style={styles.quickChipText}>{line}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          ) : (
            <View style={{ gap: 8 }}>
              <View style={styles.traySubHeader}>
                <Text style={styles.traySubTitle}>Doctor Follow-Up Note</Text>
                <TouchableOpacity onPress={() => setTraySubmode('menu')}>
                  <Text style={styles.backLink}>Back</Text>
                </TouchableOpacity>
              </View>
              <TextInput
                value={noteDraft}
                onChangeText={setNoteDraft}
                placeholder="Instructions, dosage guidance, red-flag advice..."
                placeholderTextColor={COLORS.textMuted}
                multiline
                style={styles.noteInput}
              />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={followUpDateDraft}
                  onChangeText={setFollowUpDateDraft}
                  placeholder="Follow-up date (e.g. 2027-01-05)"
                  placeholderTextColor={COLORS.textMuted}
                  style={[styles.noteInput, { flex: 1, minHeight: 38 }]}
                />
                <TouchableOpacity style={styles.saveNoteBtn} onPress={handleSendDoctorNote}>
                  <Text style={styles.saveNoteBtnText}>Send Note</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      ) : null}

      {/* Composer */}
      <View style={styles.composerBar}>
        <TouchableOpacity
          onPress={() => {
            setTrayOpen((o) => !o);
            setTraySubmode('menu');
          }}
          accessibilityRole="button"
          accessibilityLabel="Open clinical share tray"
          style={[styles.plusBtn, trayOpen && styles.plusBtnActive]}
        >
          {trayOpen ? (
            <X size={18} color={COLORS.textInverse} />
          ) : (
            <Plus size={18} color={COLORS.primary} />
          )}
        </TouchableOpacity>

        <TextInput
          value={draft}
          onChangeText={handleChangeText}
          placeholder="Message securely..."
          placeholderTextColor={COLORS.textMuted}
          multiline
          maxLength={4000}
          style={styles.input}
          onSubmitEditing={() => {
            if (Platform.OS === 'web') handleSendText();
          }}
        />

        <TouchableOpacity
          onPress={() => handleSendText()}
          disabled={!draft.trim()}
          accessibilityRole="button"
          accessibilityLabel="Send message"
          style={[styles.sendBtn, !draft.trim() && styles.sendBtnDisabled]}
        >
          <Send size={17} color={COLORS.textInverse} />
        </TouchableOpacity>
      </View>

      {/* Fullscreen Image Attachment Modal */}
      <Modal
        visible={Boolean(previewImageUri)}
        transparent
        animationType="fade"
        onRequestClose={() => setPreviewImageUri(null)}
      >
        <View style={styles.imageModalBackdrop}>
          <TouchableOpacity
            onPress={() => setPreviewImageUri(null)}
            style={styles.imageModalClose}
          >
            <X size={22} color={COLORS.textOnDark} />
          </TouchableOpacity>
          {previewImageUri ? (
            <Image
              source={{ uri: previewImageUri }}
              style={styles.imageModalFull}
              resizeMode="contain"
            />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: COLORS.background,
    },
    safetyStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: COLORS.primarySoft,
      borderBottomWidth: 1,
      borderBottomColor: COLORS.mintBorder,
      paddingHorizontal: SPACING.md,
      paddingVertical: 7,
    },
    safetyText: {
      flex: 1,
      fontSize: 11,
      color: COLORS.textSecondary,
      lineHeight: 15,
    },
    safetyLink: {
      fontWeight: '700',
      color: COLORS.danger,
      textDecorationLine: 'underline',
    },
    simChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: RADIUS.full,
    },
    simChipText: {
      fontSize: 10.5,
      fontWeight: '700',
      color: COLORS.primary,
    },
    loadingWrap: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    loadingText: {
      ...TYPOGRAPHY.caption,
    },
    listContent: {
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.md,
      gap: 8,
    },
    datePillWrap: {
      alignItems: 'center',
      marginVertical: 6,
    },
    datePill: {
      backgroundColor: COLORS.surfaceMuted,
      paddingHorizontal: 12,
      paddingVertical: 4,
      borderRadius: RADIUS.full,
    },
    datePillText: {
      fontSize: 11,
      fontWeight: '600',
      color: COLORS.textSecondary,
    },
    systemPillWrap: {
      alignItems: 'center',
      marginVertical: 5,
    },
    systemPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: COLORS.primarySoft,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      paddingHorizontal: 12,
      paddingVertical: 5,
      borderRadius: RADIUS.full,
    },
    systemPillText: {
      fontSize: 11.5,
      fontWeight: '600',
      color: COLORS.successText,
    },
    systemPillTime: {
      fontSize: 10.5,
      color: COLORS.textMuted,
      fontVariant: ['tabular-nums'],
    },
    bubbleRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 4,
      marginTop: 4,
    },
    bubbleRowSelf: {
      justifyContent: 'flex-end',
      flexDirection: 'row-reverse',
    },
    bubbleRowPeer: {
      justifyContent: 'flex-start',
    },
    bubble: {
      maxWidth: '82%',
      borderRadius: 16,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    bubbleSelf: {
      backgroundColor: COLORS.primaryFill,
      borderBottomRightRadius: 4,
    },
    bubbleSelfGrouped: {
      borderTopRightRadius: 8,
      borderBottomRightRadius: 8,
    },
    bubblePeer: {
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      borderBottomLeftRadius: 4,
    },
    bubblePeerGrouped: {
      borderTopLeftRadius: 8,
      borderBottomLeftRadius: 8,
    },
    bubbleNoteOverride: {
      backgroundColor: COLORS.primarySoft,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      maxWidth: '90%',
    },
    bubbleHighlight: {
      borderWidth: 2,
      borderColor: COLORS.tealProgress,
    },
    senderLabel: {
      fontSize: 10.5,
      fontWeight: '700',
      color: COLORS.primary,
      marginBottom: 2,
    },
    quoteBox: {
      borderLeftWidth: 3,
      borderLeftColor: COLORS.primary,
      backgroundColor: COLORS.surfaceSubtle,
      borderRadius: 6,
      paddingHorizontal: 8,
      paddingVertical: 4,
      marginBottom: 5,
    },
    quoteBoxSelf: {
      backgroundColor: 'rgba(255,255,255,0.12)',
      borderLeftColor: COLORS.tealProgress,
    },
    quoteAuthor: {
      fontSize: 10.5,
      fontWeight: '700',
      color: COLORS.primary,
    },
    quoteText: {
      fontSize: 11.5,
      color: COLORS.textSecondary,
    },
    msgText: {
      ...TYPOGRAPHY.body,
      color: COLORS.textPrimary,
      lineHeight: 20,
    },
    msgTextSelf: {
      color: COLORS.textInverse,
    },
    metaFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: 4,
      marginTop: 3,
    },
    timeText: {
      fontSize: 10,
      color: COLORS.textMuted,
      fontVariant: ['tabular-nums'],
    },
    timeTextSelf: {
      color: COLORS.textMutedOnDark,
    },
    replyIconBtn: {
      padding: 4,
      opacity: 0.7,
    },
    richCard: {
      gap: 4,
      minWidth: 185,
    },
    richCardOnDark: {},
    richHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 2,
    },
    richTitle: {
      fontSize: 12.5,
      fontWeight: '700',
      color: COLORS.textPrimary,
    },
    richTitleOnDark: {
      color: COLORS.textInverse,
    },
    richSubOnDark: {
      color: COLORS.textMutedOnDark,
    },
    richMetricRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      gap: 12,
    },
    richMetricLabel: {
      fontSize: 11.5,
      color: COLORS.textSecondary,
    },
    richMetricVal: {
      fontSize: 11.5,
      fontWeight: '700',
      color: COLORS.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    richLine: {
      fontSize: 12,
      color: COLORS.textSecondary,
      lineHeight: 17,
    },
    doctorNoteCard: {
      gap: 5,
      minWidth: 210,
    },
    doctorNoteTitle: {
      fontSize: 12.5,
      fontWeight: '800',
      color: COLORS.navyPrimary,
    },
    doctorNoteBody: {
      fontSize: 13,
      color: COLORS.textPrimary,
      lineHeight: 19,
    },
    doctorNoteFooter: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
      marginTop: 2,
    },
    savedChip: {
      fontSize: 10,
      fontWeight: '700',
      color: COLORS.successText,
      backgroundColor: COLORS.primaryLight,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: RADIUS.full,
    },
    followUpChip: {
      fontSize: 10,
      fontWeight: '700',
      color: COLORS.navyPrimary,
      backgroundColor: COLORS.navySoft,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: RADIUS.full,
    },
    attachWrap: {
      gap: 4,
    },
    attachThumb: {
      width: 200,
      height: 140,
      borderRadius: RADIUS.md,
    },
    docChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingVertical: 4,
      maxWidth: 210,
    },
    docChipText: {
      fontSize: 12.5,
      fontWeight: '600',
      color: COLORS.textPrimary,
      flexShrink: 1,
    },
    typingBubble: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingVertical: 9,
    },
    typingLabel: {
      fontSize: 11.5,
      color: COLORS.textSecondary,
      fontStyle: 'italic',
    },
    emptyWrap: {
      alignItems: 'center',
      paddingVertical: 48,
      paddingHorizontal: 24,
      gap: 8,
    },
    emptyTitle: {
      ...TYPOGRAPHY.h3,
      textAlign: 'center',
    },
    emptySub: {
      ...TYPOGRAPHY.caption,
      textAlign: 'center',
    },
    jumpPill: {
      position: 'absolute',
      right: 16,
      bottom: 72,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: COLORS.navyPrimary,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: RADIUS.full,
    },
    jumpPillText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: COLORS.textOnDark,
    },
    replyBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: COLORS.surface,
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
      paddingHorizontal: SPACING.md,
      paddingVertical: 7,
    },
    replyAccent: {
      width: 3,
      height: 28,
      borderRadius: 2,
      backgroundColor: COLORS.primary,
    },
    replyAuthor: {
      fontSize: 11,
      fontWeight: '700',
      color: COLORS.primary,
    },
    replyPreview: {
      fontSize: 12,
      color: COLORS.textSecondary,
    },
    tray: {
      backgroundColor: COLORS.surface,
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
      padding: SPACING.md,
    },
    trayGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    },
    trayTile: {
      flexGrow: 1,
      flexBasis: '22%',
      minWidth: 74,
      alignItems: 'center',
      gap: 5,
      backgroundColor: COLORS.primarySoft,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      paddingVertical: 10,
      paddingHorizontal: 6,
    },
    trayTileText: {
      fontSize: 11,
      fontWeight: '700',
      color: COLORS.successText,
      textAlign: 'center',
    },
    traySubHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8,
    },
    traySubTitle: {
      ...TYPOGRAPHY.label,
      fontWeight: '700',
    },
    backLink: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.primary,
    },
    quickChip: {
      backgroundColor: COLORS.surfaceSubtle,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: RADIUS.full,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    quickChipText: {
      fontSize: 12,
      color: COLORS.textPrimary,
      fontWeight: '500',
    },
    quickReplyRow: {
      backgroundColor: COLORS.surfaceSubtle,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      borderRadius: RADIUS.md,
      paddingHorizontal: 10,
      paddingVertical: 8,
    },
    noteInput: {
      backgroundColor: COLORS.surfaceSubtle,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: RADIUS.md,
      paddingHorizontal: 10,
      paddingVertical: 8,
      fontSize: 13,
      color: COLORS.textPrimary,
      minHeight: 54,
    },
    saveNoteBtn: {
      backgroundColor: COLORS.primaryFill,
      borderRadius: RADIUS.md,
      paddingHorizontal: 14,
      justifyContent: 'center',
      alignItems: 'center',
    },
    saveNoteBtnText: {
      color: COLORS.textInverse,
      fontSize: 12.5,
      fontWeight: '700',
    },
    composerBar: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 8,
      backgroundColor: COLORS.surface,
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm,
    },
    plusBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: COLORS.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    plusBtnActive: {
      backgroundColor: COLORS.navyPrimary,
    },
    input: {
      flex: 1,
      maxHeight: 110,
      minHeight: 40,
      backgroundColor: COLORS.background,
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: 20,
      paddingHorizontal: 14,
      paddingVertical: Platform.OS === 'ios' ? 10 : 8,
      fontSize: 14,
      color: COLORS.textPrimary,
    },
    sendBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: COLORS.primaryFill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sendBtnDisabled: {
      opacity: 0.45,
    },
    imageModalBackdrop: {
      flex: 1,
      backgroundColor: COLORS.overlayNavyStrong,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 16,
    },
    imageModalClose: {
      position: 'absolute',
      top: 44,
      right: 20,
      zIndex: 10,
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: COLORS.navyPrimary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    imageModalFull: {
      width: '100%',
      height: '80%',
    },
  })
);
