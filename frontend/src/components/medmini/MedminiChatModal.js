import { LanguageBar, Choices } from './VoiceTools';
import CareSurface from '../common/CareSurface';
import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Compass,
  HeartPulse,
  MessageCircle,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { useMedmini } from '../../contexts/MedminiContext';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { MEDMINI_QUICK_PROMPTS } from '../../services/medminiAssistantService';
import { MOTION, usePressMotion } from '../../utils/motion';
import { guides } from '../../services/medminiGuides';
import { MEDMINI_STATES } from '../../services/medminiStateMachine';
import { SPOTLIGHT_TOURS } from './SpotlightRegistry';
import MedminiSprite, { STATIC_PORTRAIT } from './MedminiSprite';
import MedminiVoiceWave from './MedminiVoiceWave';

/** @param {{ key?: string, msg: any, livePose: string, depthEnabled: boolean, onCancelPending: () => void, onActionTap: (type: string) => void, onRetry: (msg: any) => void }} props */
function MessageBubble({ msg, livePose, depthEnabled, onCancelPending, onActionTap, onRetry }) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const isUser = msg.role === 'user';
  const isPending = msg.status === 'pending';
  const isError = msg.status === 'error';

  if (isUser) {
    return (
      <View style={[styles.userBubble, depthEnabled ? LAYER_STYLES.btnStructural : null]}>
        <Text selectable style={styles.userText}>
          {msg.text}
        </Text>
      </View>
    );
  }

  const animated =
    livePose === MEDMINI_STATES.SPEAKING || (isPending && livePose === MEDMINI_STATES.THINKING);
  return (
    <View style={styles.assistantRow}>
      <View
        style={styles.avatar}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {animated ? (
          <ActivePortrait pose={livePose} />
        ) : (
          <Image
            source={STATIC_PORTRAIT}
            accessible={false}
            style={{ width: 32, height: 36 }}
            resizeMode="contain"
            fadeDuration={0}
          />
        )}
      </View>
      <View style={[styles.assistantBubble, depthEnabled ? LAYER_STYLES.card : null]}>
        <View pointerEvents="none" style={styles.tail} />
        <View style={styles.bubbleHeaderRow}>
          <Text style={styles.authorLabel}>Medmini</Text>
          {isPending ? (
            <TouchableOpacity
              onPress={onCancelPending}
              accessibilityRole="button"
              accessibilityLabel="Cancel pending response"
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Text style={styles.cancelInlineText}>Cancel</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <Text selectable style={styles.assistantText}>
          {msg.text}
        </Text>

        {msg.action ? (
          <TouchableOpacity
            onPress={() => onActionTap(msg.action.type)}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={msg.action.label}
            style={[styles.actionButton, depthEnabled ? LAYER_STYLES.btnPrimary : null]}
          >
            <Text style={styles.actionButtonText}>{msg.action.label}</Text>
          </TouchableOpacity>
        ) : null}

        {isError && msg.retryQuery ? (
          <TouchableOpacity
            onPress={() => onRetry(msg)}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="Retry question"
            style={[styles.retryButton, depthEnabled ? LAYER_STYLES.btnSoftMint : null]}
          >
            <RotateCcw size={14} color={COLORS.primary} />
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}

const Reply = React.memo(MessageBubble);
function ActivePortrait({ pose }) {
  const reduce = useReducedMotion();
  const [pulse] = React.useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: pose === MEDMINI_STATES.THINKING ? 1250 : 780,
        easing: Easing.linear,
        isInteraction: false,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => {
      loop.stop();
      pulse.setValue(0);
    };
  }, [pose, pulse, reduce]);
  return (
    <Animated.Image
      source={STATIC_PORTRAIT}
      resizeMode="contain"
      fadeDuration={0}
      style={{
        width: 32,
        height: 36,
        transform: [
          { translateY: pulse.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -3, 0] }) },
          {
            rotate: pulse.interpolate({
              inputRange: [0, 0.5, 1],
              outputRange: ['0deg', pose === MEDMINI_STATES.THINKING ? '8deg' : '-4deg', '0deg'],
            }),
          },
        ],
      }}
    />
  );
}

/** @param {{ label: string, disabled: boolean, onPress: () => void, depthEnabled: boolean, reduceMotion: boolean, key?: string }} props */
function SuggestionChip({ label, disabled, onPress, depthEnabled, reduceMotion }) {
  const { LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const { animatedStyle, onPressIn, onPressOut } = usePressMotion({
    reduceMotion,
    disabled,
    pressScale: 0.96,
    pressTranslateY: depthEnabled ? 1.5 : 0,
  });

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`Ask ${label}`}
        style={({ pressed }) => [
          styles.suggestChip,
          depthEnabled && LAYER_STYLES.btnSoftMint,
          pressed && !disabled && styles.suggestChipPressed,
          disabled && styles.suggestChipDisabled,
        ]}
      >
        <Text
          style={[styles.suggestChipText, disabled && styles.suggestChipTextDisabled]}
          numberOfLines={1}
        >
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

/**
 * Dedicated full-screen Medmini chat modal with keyboard-safe composer,
 * collapsible character stage, read-aloud toggle, and voice dictation flow.
 */
export default function MedminiChatModal() {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const {
    screen,
    pinReply,
    chatOpen,
    pose,
    statusLabel,
    messages,
    draft,
    setDraft,
    busy,
    isListening,
    readAloudEnabled,
    ttsSupported,
    voiceCaps, choices, chooseDestination, voiceLanguage, setVoiceOverride,
    disclosureVisible,
    feedback,
    keyboardVisible,
    openChat: _unusedOpen,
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
    dismissDisclosure,
    handleActionTap,
    startSpotlightTour,
  } = useMedmini();
  void _unusedOpen;
  const hasSpotlightTour = Boolean(SPOTLIGHT_TOURS[screen]);
  const voiceWaveActive = pose === MEDMINI_STATES.SPEAKING || isListening;

  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const depthEnabled = isVisualDepthEnabled();

  const scrollRef = useRef(null);
  const nearBottomRef = useRef(true);
  const scrollFrame = useRef(null);
  const [entryAnim] = React.useState(() => new Animated.Value(0));

  const isCompactScreen = height < 620;
  const collapseHero = keyboardVisible || isCompactScreen || disclosureVisible;
  const spriteWidth = width < 365 ? 58 : 76;
  const stageHeight = width < 365 ? 94 : 112;

  // Web Escape closes Medmini chat first
  useEffect(() => {
    if (!chatOpen || Platform.OS !== 'web' || typeof window === 'undefined') {
      return undefined;
    }
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        closeChat();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [chatOpen, closeChat]);

  // Smooth entry motion within 240-320 ms budget when reduced motion is off
  useEffect(() => {
    if (!chatOpen) {
      entryAnim.setValue(0);
      return;
    }
    if (reduceMotion) {
      entryAnim.setValue(1);
      return;
    }
    entryAnim.setValue(0);
    const transition = Animated.timing(entryAnim, {
      toValue: 1,
      duration: MOTION.chatEntryMs,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    transition.start();
    return () => transition.stop();
  }, [chatOpen, entryAnim, reduceMotion]);

  // A pending bubble can grow into a long answer without changing the message count.
  const followLatest = React.useCallback(() => {
    if (!nearBottomRef.current || scrollFrame.current != null) return;
    scrollFrame.current = requestAnimationFrame(() => {
      scrollFrame.current = null;
      if (nearBottomRef.current) scrollRef.current?.scrollToEnd({ animated: false });
    });
  }, []);

  useEffect(() => {
    if (chatOpen) {
      nearBottomRef.current = true;
      followLatest();
    }
    return () => {
      if (scrollFrame.current != null) cancelAnimationFrame(scrollFrame.current);
      scrollFrame.current = null;
    };
  }, [chatOpen, followLatest]);

  const submit = (text) => {
    nearBottomRef.current = true;
    sendMessage(text);
    followLatest();
  };

  const handleLogScroll = (event) => {
    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
    const distanceFromBottom = contentSize.height - (contentOffset.y + layoutMeasurement.height);
    nearBottomRef.current = distanceFromBottom < 72;
  };

  const canSend = Boolean(draft.trim()) && !busy && !isListening;

  const entryContainerStyle = reduceMotion
    ? styles.container
    : [
        styles.container,
        {
          opacity: entryAnim.interpolate({
            inputRange: [0, 1],
            outputRange: [0.35, 1],
          }),
          transform: [
            {
              translateY: entryAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [18, 0],
              }),
            },
          ],
        },
      ];

  return (
    <Modal
      visible={chatOpen}
      animationType="none"
      presentationStyle="fullScreen"
      onRequestClose={closeChat}
    >
      <SafeAreaProvider>
        <KeyboardAvoidingView
          style={styles.flexOne}
          enabled={Platform.OS === 'ios'}
          behavior="padding"
        >
          <SafeAreaView
            style={styles.safeArea}
            edges={keyboardVisible ? ['top'] : ['top', 'bottom']}
          >
            <Animated.View style={entryContainerStyle}>
              {/* Header */}
              <View style={styles.header}>
                <TouchableOpacity
                  onPress={closeChat}
                  accessibilityRole="button"
                  accessibilityLabel="Back"
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  style={[styles.headerBtn, depthEnabled && LAYER_STYLES.tileMint]}
                >
                  <ArrowLeft size={ICON_SIZES.md} color={COLORS.primary} />
                </TouchableOpacity>

                <View style={styles.headerTitleWrap}>
                  <View style={styles.titleLine}>
                    <Text style={styles.headerTitle} numberOfLines={1}>
                      Medmini
                    </Text>
                    {collapseHero ? (
                      <>
                        <View style={styles.compactStatusPill}>
                          <Text style={styles.compactStatusText} numberOfLines={1}>
                            {statusLabel}
                          </Text>
                        </View>
                        <MedminiVoiceWave active={voiceWaveActive} tone="light" />
                      </>
                    ) : null}
                  </View>
                  <Text style={styles.headerSub} numberOfLines={1}>
                    {guides[screen]?.label || 'Read-only assistant'}
                  </Text>
                </View>

                <View style={styles.headerRight}>
                  {hasSpotlightTour ? (
                    <TouchableOpacity
                      onPress={() => startSpotlightTour(screen, 0)}
                      accessibilityRole="button"
                      accessibilityLabel="Replay interactive tour"
                      hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                      style={[styles.headerBtn, depthEnabled && LAYER_STYLES.tileMint]}
                    >
                      <Compass size={ICON_SIZES.sm + 2} color={COLORS.primary} />
                    </TouchableOpacity>
                  ) : null}
                  {messages.length > 1 ? (
                    <TouchableOpacity
                      onPress={clearHistory}
                      accessibilityRole="button"
                      accessibilityLabel="Clear conversation"
                      hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                      style={[styles.headerBtn, depthEnabled && LAYER_STYLES.cardSubtle]}
                    >
                      <Trash2 size={ICON_SIZES.sm + 2} color={COLORS.textSecondary} />
                    </TouchableOpacity>
                  ) : null}

                  <TouchableOpacity
                    onPress={toggleReadAloud}
                    accessibilityRole="button"
                    accessibilityLabel={
                      ttsSupported ? 'Read replies aloud' : 'Read replies aloud unavailable'
                    }
                    accessibilityState={{ checked: readAloudEnabled }}
                    hitSlop={{ top: 6, bottom: 6, left: 4, right: 6 }}
                    style={[
                      styles.headerBtn,
                      depthEnabled && LAYER_STYLES.tileMint,
                      readAloudEnabled && styles.headerBtnActive,
                      readAloudEnabled && depthEnabled && LAYER_STYLES.btnPrimary,
                    ]}
                  >
                    {readAloudEnabled ? (
                      <Volume2 size={ICON_SIZES.md} color={COLORS.textInverse} />
                    ) : (
                      <VolumeX size={ICON_SIZES.md} color={COLORS.primary} />
                    )}
                  </TouchableOpacity>
                </View>
              </View>

              {/* Mint Character Stage (collapses on short screens or open keyboard) */}
              {!collapseHero ? (
                <View
                  style={[
                    styles.heroStage,
                    { height: stageHeight },
                    depthEnabled && LAYER_STYLES.overview,
                  ]}
                >
                  <CareSurface variant="assistant" radius={RADIUS.xl} />
                  <View
                    pointerEvents="none"
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    style={styles.heroOrbit}
                  />

                  <View
                    pointerEvents="none"
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    style={[styles.floatBadgeLeft, depthEnabled && LAYER_STYLES.cardSubtle]}
                  >
                    <HeartPulse size={20} color={COLORS.primary} />
                  </View>

                  <View
                    pointerEvents="none"
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    style={[styles.floatBadgeRight, depthEnabled && LAYER_STYLES.btnPrimary]}
                  >
                    <MessageCircle size={20} color={COLORS.textInverse} />
                  </View>

                  <MedminiSprite
                    pose={pose}
                    width={spriteWidth}
                    active={chatOpen && !collapseHero}
                    onPoseComplete={handlePoseComplete}
                  />

                  <View style={[styles.statePill, depthEnabled && LAYER_STYLES.cardSubtle]}>
                    <Text style={styles.statePillText}>{statusLabel}</Text>
                    <MedminiVoiceWave active={voiceWaveActive} tone="light" />
                  </View>
                </View>
              ) : null}

              {/* Conversation History */}
              <ScrollView
                ref={scrollRef}
                style={styles.logScroll}
                contentContainerStyle={styles.logContent}
                onScroll={handleLogScroll}
                onLayout={followLatest}
                onContentSizeChange={followLatest}
                contentInsetAdjustmentBehavior="never"
                scrollEventThrottle={32}
                keyboardShouldPersistTaps="handled"
                accessibilityLabel="Conversation with Medmini"
              >
                {messages.map((msg, index) => (
                  <Reply
                    key={msg.id}
                    msg={msg}
                    livePose={
                      chatOpen && index === messages.length - 1 ? pose : MEDMINI_STATES.IDLE
                    }
                    depthEnabled={depthEnabled}
                    onCancelPending={cancelPendingRequest}
                    onActionTap={handleActionTap}
                    onRetry={retryMessage}
                  />
                ))}
              </ScrollView>

              {/* Quick Contextual Question Suggestions */}
              {!keyboardVisible && !disclosureVisible ? (
                <ScrollView
                  horizontal
                  style={styles.suggestionStrip}
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.suggestRow}
                  keyboardShouldPersistTaps="handled"
                >
                  <SuggestionChip
                    label="Guide me"
                    disabled={busy || isListening}
                    onPress={() => submit('Guide me')}
                    depthEnabled={depthEnabled}
                    reduceMotion={reduceMotion}
                  />
                  {messages.length > 1 && messages[messages.length - 1].status === 'complete' && (
                    <SuggestionChip
                      label="Keep on screen"
                      disabled={busy || isListening}
                      onPress={pinReply}
                      depthEnabled={depthEnabled}
                      reduceMotion={reduceMotion}
                    />
                  )}
                  {MEDMINI_QUICK_PROMPTS.map((item) => (
                    <SuggestionChip
                      key={item.id}
                      label={item.label}
                      disabled={busy || isListening}
                      onPress={() => submit(item.query)}
                      depthEnabled={depthEnabled}
                      reduceMotion={reduceMotion}
                    />
                  ))}
                </ScrollView>
              ) : null}

              {/* First-use voice disclosure card before requesting microphone permission */}
              {disclosureVisible ? (
                <View
                  style={[styles.disclosureCard, depthEnabled && LAYER_STYLES.card]}
                  accessibilityLiveRegion="polite"
                >
                  <View style={styles.disclosureTop}>
                    <Text style={styles.disclosureTitle}>Voice dictation</Text>
                    <TouchableOpacity
                      onPress={dismissDisclosure}
                      accessibilityRole="button"
                      accessibilityLabel="Dismiss voice disclosure"
                    >
                      <X size={16} color={COLORS.textMuted} />
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.disclosureBody}>{voiceCaps.disclosureText}</Text>
                  <View style={styles.disclosureActions}>
                    <TouchableOpacity
                      onPress={dismissDisclosure}
                      style={[styles.disclosureCancel, depthEnabled && LAYER_STYLES.cardSubtle]}
                      accessibilityRole="button"
                    >
                      <Text style={styles.disclosureCancelText}>Not now</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={confirmDisclosureAndListen}
                      style={[styles.disclosureContinue, depthEnabled && LAYER_STYLES.btnPrimary]}
                      accessibilityRole="button"
                    >
                      <Text style={styles.disclosureContinueText}>Allow & Dictate</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : null}

              {!isListening&&<Choices items={choices} choose={chooseDestination}/>}
              <LanguageBar value={voiceLanguage} onChange={setVoiceOverride} disabled={isListening}/>
              {/* Bottom Composer Dock */}
              <View style={[styles.composerDock, depthEnabled && LAYER_STYLES.card]}>
                {feedback || isListening ? (
                  <View style={styles.feedbackRow} accessibilityLiveRegion="polite">
                    <Text style={styles.feedbackText} numberOfLines={2}>
                      {feedback}
                    </Text>
                    {isListening ? (
                      <TouchableOpacity
                        onPress={cancelDictation}
                        accessibilityRole="button"
                        accessibilityLabel="Cancel voice dictation"
                        style={styles.cancelDictationBtn}
                      >
                        <Text style={styles.cancelDictationText}>Cancel</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ) : null}

                <View style={styles.inputRow}>
                  <TouchableOpacity
                    onPress={handleMicPress}
                    disabled={busy}
                    accessibilityRole="button"
                    accessibilityLabel={isListening ? 'Stop listening' : 'Dictate question'}
                    accessibilityState={{ checked: isListening, disabled: busy }}
                    style={[
                      styles.micBtn,
                      depthEnabled && LAYER_STYLES.tileMint,
                      isListening && styles.micBtnListening,
                      isListening && depthEnabled && LAYER_STYLES.btnDanger,
                      busy && styles.btnDisabled,
                    ]}
                  >
                    {isListening ? (
                      <MicOff size={ICON_SIZES.md} color={COLORS.textInverse} />
                    ) : (
                      <Mic
                        size={ICON_SIZES.md}
                        color={busy ? COLORS.disabledText : COLORS.primary}
                      />
                    )}
                  </TouchableOpacity>

                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    placeholder="Try “Open pharmacy”…"
                    placeholderTextColor={COLORS.textMuted}
                    selectionColor={COLORS.primary}
                    cursorColor={COLORS.primary}
                    multiline
                    maxLength={400}
                    returnKeyType="send"
                    submitBehavior="submit"
                    blurOnSubmit={Platform.OS === 'web'}
                    textAlignVertical="center"
                    onSubmitEditing={() => {
                      if (canSend) submit(draft);
                    }}
                    accessibilityLabel="Message Medmini"
                    style={styles.composerInput}
                  />

                  <TouchableOpacity
                    onPress={() => submit(draft)}
                    disabled={!canSend}
                    accessibilityRole="button"
                    accessibilityLabel="Send message"
                    accessibilityState={{ disabled: !canSend }}
                    style={[
                      styles.sendBtn,
                      canSend
                        ? [styles.sendBtnEnabled, depthEnabled && LAYER_STYLES.btnPrimary]
                        : styles.sendBtnDisabled,
                    ]}
                  >
                    <Send
                      size={ICON_SIZES.sm + 3}
                      color={canSend ? COLORS.textInverse : COLORS.disabledText}
                    />
                  </TouchableOpacity>
                </View>

                <Text style={styles.privacyNotice}>
                  Read-only local schedule & records · Session chat is not saved
                </Text>
              </View>
            </Animated.View>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </SafeAreaProvider>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ COLORS }) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  flexOne: {
    flex: 1,
  },
  container: {
    flex: 1,
    alignSelf: 'center',
    maxWidth: 720,
    width: '100%',
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  headerBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBtnActive: {
    backgroundColor: COLORS.primaryFill,
  },
  headerTitleWrap: {
    flex: 1,
    minWidth: 0,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  headerTitle: {
    flexShrink: 1,
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: -0.3,
  },
  compactStatusPill: {
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  compactStatusText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primary,
  },
  headerSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heroStage: {
    marginHorizontal: SPACING.lg,
    marginTop: SPACING.md,
    marginBottom: SPACING.sm,
    borderRadius: RADIUS.xl,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  heroOrbit: {
    position: 'absolute',
    width: '68%',
    height: '78%',
    borderRadius: 999,
    borderWidth: 2,
    borderColor: COLORS.stageMintRing,
    transform: [{ rotate: '-16deg' }],
  },
  floatBadgeLeft: {
    position: 'absolute',
    left: '10%',
    top: '28%',
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: COLORS.stageMintGlow,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-13deg' }],
  },
  floatBadgeRight: {
    position: 'absolute',
    right: '10%',
    top: '46%',
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: COLORS.primaryFill,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '14deg' }],
  },
  statePill: {
    position: 'absolute',
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  statePillText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  logScroll: {
    minHeight: 0,
    flex: 1,
  },
  logContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.md,
    gap: 12,
  },
  assistantRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    maxWidth: '100%',
    alignSelf: 'flex-start',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.mintBorder,
    borderWidth: 1,
  },
  tail: {
    position: 'absolute',
    left: -4,
    top: 15,
    width: 10,
    height: 10,
    backgroundColor: COLORS.surface,
    transform: [{ rotate: '45deg' }],
  },
  assistantBubble: {
    flexShrink: 1,
    minWidth: 0,
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    borderTopLeftRadius: 10,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  userBubble: {
    alignSelf: 'flex-end',
    maxWidth: '88%',
    backgroundColor: COLORS.navyPrimary,
    borderRadius: 18,
    borderBottomRightRadius: 4,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
  },
  bubbleHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 4,
  },
  authorLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  cancelInlineText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.danger,
  },
  assistantText: {
    fontSize: 15,
    lineHeight: 22,
    color: COLORS.textPrimary,
  },
  userText: {
    fontSize: 15,
    lineHeight: 22,
    color: COLORS.textInverse,
    fontWeight: '500',
  },
  actionButton: {
    marginTop: 10,
    backgroundColor: COLORS.primaryFill,
    borderRadius: RADIUS.md,
    minHeight: 44,
    paddingHorizontal: SPACING.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonText: {
    color: COLORS.textInverse,
    fontSize: 14,
    fontWeight: '700',
  },
  retryButton: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.md,
    minHeight: 42,
    paddingHorizontal: SPACING.md,
  },
  retryButtonText: {
    color: COLORS.primary,
    fontSize: 13,
    fontWeight: '700',
  },
  suggestionStrip: {
    flexGrow: 0,
    flexShrink: 0,
  },
  suggestRow: {
    flexDirection: 'row',
    paddingHorizontal: SPACING.lg,
    paddingVertical: 8,
    gap: 8,
    alignItems: 'center',
  },
  suggestChip: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: 15,
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestChipPressed: {
    opacity: 0.9,
  },
  suggestChipDisabled: {
    opacity: 0.5,
  },
  suggestChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  suggestChipTextDisabled: {
    color: COLORS.textMuted,
  },
  disclosureCard: {
    marginHorizontal: SPACING.md,
    marginBottom: 8,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
  },
  disclosureTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  disclosureTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  disclosureBody: {
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.textSecondary,
    marginBottom: 10,
  },
  disclosureActions: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'flex-end',
  },
  disclosureCancel: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disclosureCancelText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  disclosureContinue: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disclosureContinueText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
  composerDock: {
    marginHorizontal: 10,
    marginBottom: 10,
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    padding: 8,
  },
  feedbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  feedbackText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  cancelDictationBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.dangerBg,
  },
  cancelDictationText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.danger,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  micBtn: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micBtnListening: {
    backgroundColor: COLORS.dangerFill,
  },
  btnDisabled: {
    opacity: 0.55,
  },
  composerInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 96,
    backgroundColor: COLORS.depthInputWell,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 15,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    lineHeight: 20,
    color: COLORS.textPrimary,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnEnabled: {
    backgroundColor: COLORS.primaryFill,
  },
  sendBtnDisabled: {
    backgroundColor: COLORS.disabledBg,
  },
  privacyNotice: {
    marginTop: 8,
    textAlign: 'center',
    fontSize: 11,
    color: COLORS.textMuted,
  },
}));
