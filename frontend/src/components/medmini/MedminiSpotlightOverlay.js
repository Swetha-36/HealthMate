import React, { useCallback, useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { ChevronLeft, Volume2, VolumeX } from 'lucide-react-native';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../constants/theme';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useLanguage } from '../../contexts/LanguageContext';
import { speakReplyText, stopSpokenReply, unlockAudioPlayback } from '../../services/medminiSpeechService';
import { MEDMINI_STATES } from '../../services/medminiStateMachine';
import { useSpotlightRegistry } from './SpotlightRegistry';
import MedminiSprite from './MedminiSprite';
import MedminiVoiceWave from './MedminiVoiceWave';

const PAD = 8;

/**
 * Swiggy/Zomato-grade interactive spotlight coachmark overlay.
 * Renders a 4-panel frosted Deep Navy scrim around the live measured target,
 * a pulsing luminous mint-teal ring, and an editorial floating MedMini card
 * with warm natural voice playback and autoplay-blocked recovery.
 */
export default function MedminiSpotlightOverlay({
  tour,
  stepIndex = 0,
  onNext,
  onBack,
  onSkip,
  onComplete,
  onTryIt,
}) {
  const { COLORS, SHADOWS } = useAppTheme();
  const styles = useStyles();
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const registry = useSpotlightRegistry();
  const { speechLang } = useLanguage();

  const [measured, setMeasured] = useState({ stepId: null, rect: null });
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const [ringPulse] = useState(() => new Animated.Value(0));
  const [cardAnim] = useState(() => new Animated.Value(0));

  const visible = Boolean(tour && Array.isArray(tour.steps) && tour.steps.length > 0);
  const step = visible ? tour.steps[Math.min(stepIndex, tour.steps.length - 1)] : null;
  const targetRect = step && measured.stepId === step.id ? measured.rect : null;
  const totalSteps = visible ? tour.steps.length : 0;
  const isLastStep = stepIndex >= totalSteps - 1;

  // Measure target rect (auto-scrolling off-screen targets into view) and re-measure on resize
  useEffect(() => {
    if (!visible || !step || !registry) {
      return undefined;
    }
    let active = true;
    registry
      .measureTarget(step.id, tour.id, { autoScroll: true, reduceMotion })
      .then((rect) => {
        if (active) setMeasured({ stepId: step.id, rect });
      })
      .catch(() => {
        if (active) setMeasured({ stepId: step.id, rect: null });
      });
    return () => {
      active = false;
    };
  }, [visible, step, tour?.id, registry, winWidth, winHeight, reduceMotion]);

  // Animate halo pulse & editorial card entrance
  useEffect(() => {
    if (!visible) return undefined;
    if (reduceMotion) {
      ringPulse.setValue(0);
      cardAnim.setValue(1);
      return undefined;
    }

    cardAnim.setValue(0);
    Animated.timing(cardAnim, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(ringPulse, {
          toValue: 1,
          duration: 1100,
          easing: Easing.out(Easing.sin),
          useNativeDriver: true,
          isInteraction: false,
        }),
        Animated.timing(ringPulse, {
          toValue: 0,
          duration: 1100,
          easing: Easing.in(Easing.sin),
          useNativeDriver: true,
          isInteraction: false,
        }),
      ]),
    );
    pulseLoop.start();
    return () => pulseLoop.stop();
  }, [visible, stepIndex, cardAnim, ringPulse, reduceMotion]);

  const speakStep = useCallback(
    (stepObj) => {
      if (!stepObj) return;
      const script = stepObj.voiceScript || `${stepObj.title}. ${stepObj.body}`;
      setAutoplayBlocked(false);
      speakReplyText(script, {
        language: speechLang || 'en-IN',
        onStart: () => {
          setIsSpeaking(true);
          setAutoplayBlocked(false);
        },
        onDone: () => setIsSpeaking(false),
        onError: () => setIsSpeaking(false),
        onAutoplayBlocked: () => {
          setIsSpeaking(false);
          setAutoplayBlocked(true);
        },
      });
    },
    [speechLang],
  );

  // Auto-speak active step when voice is enabled
  useEffect(() => {
    if (!visible || !step || !voiceEnabled) {
      stopSpokenReply();
      return undefined;
    }
    const timer = setTimeout(() => speakStep(step), 180);
    return () => {
      clearTimeout(timer);
      stopSpokenReply();
      setIsSpeaking(false);
    };
  }, [visible, step, voiceEnabled, speakStep]);

  const handleToggleVoice = () => {
    unlockAudioPlayback();
    if (voiceEnabled) {
      setVoiceEnabled(false);
      stopSpokenReply();
      setIsSpeaking(false);
      setAutoplayBlocked(false);
    } else {
      setVoiceEnabled(true);
      if (step) speakStep(step);
    }
  };

  const handleTapToHear = () => {
    unlockAudioPlayback();
    setAutoplayBlocked(false);
    setVoiceEnabled(true);
    if (step) speakStep(step);
  };

  const handleFinish = () => {
    stopSpokenReply();
    setIsSpeaking(false);
    onComplete?.();
  };

  const handleSkip = () => {
    stopSpokenReply();
    setIsSpeaking(false);
    onSkip?.();
  };

  if (!visible || !step) return null;

  // Compute safe padded cutout bounds
  const hasCutout = Boolean(targetRect && targetRect.width > 8 && targetRect.height > 8);
  const cutLeft = hasCutout ? Math.max(4, Math.floor(targetRect.x - PAD)) : 0;
  const cutTop = hasCutout ? Math.max(4, Math.floor(targetRect.y - PAD)) : 0;
  const cutWidth = hasCutout
    ? Math.min(winWidth - cutLeft - 4, Math.ceil(targetRect.width + PAD * 2))
    : 0;
  const cutHeight = hasCutout
    ? Math.min(winHeight - cutTop - 4, Math.ceil(targetRect.height + PAD * 2))
    : 0;
  const cutRight = cutLeft + cutWidth;
  const cutBottom = cutTop + cutHeight;

  // Position editorial card cleanly below or above the spotlight cutout
  const cardWidth = Math.min(winWidth - 28, 390);
  const cardLeft = hasCutout
    ? Math.max(14, Math.min(winWidth - cardWidth - 14, cutLeft + cutWidth / 2 - cardWidth / 2))
    : Math.max(14, (winWidth - cardWidth) / 2);

  const spaceBelow = hasCutout ? winHeight - cutBottom : winHeight;
  const showBelow = hasCutout ? spaceBelow >= 235 || cutTop < 220 : false;
  const cardPositionStyle = hasCutout
    ? showBelow
      ? { top: Math.min(cutBottom + 14, winHeight - 235), left: cardLeft, width: cardWidth }
      : { bottom: Math.max(18, winHeight - cutTop + 14), left: cardLeft, width: cardWidth }
    : { top: Math.max(96, winHeight * 0.28), left: cardLeft, width: cardWidth };

  const haloStyle = {
    opacity: ringPulse.interpolate({ inputRange: [0, 1], outputRange: [0.65, 0.14] }),
    transform: [
      { scale: ringPulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.045] }) },
    ],
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={handleSkip}
    >
      <View style={styles.root} pointerEvents="box-none">
        {/* 4-Panel Frosted Deep Navy Scrim around exact live UI cutout */}
        {hasCutout ? (
          <>
            <Pressable
              onPress={handleSkip}
              accessibilityLabel="Close tutorial backdrop"
              style={[styles.scrim, { top: 0, left: 0, right: 0, height: cutTop }]}
            />
            <Pressable
              onPress={handleSkip}
              style={[styles.scrim, { top: cutTop, left: 0, width: cutLeft, height: cutHeight }]}
            />
            <Pressable
              onPress={handleSkip}
              style={[styles.scrim, { top: cutTop, left: cutRight, right: 0, height: cutHeight }]}
            />
            <Pressable
              onPress={handleSkip}
              style={[styles.scrim, { top: cutBottom, left: 0, right: 0, bottom: 0 }]}
            />

            {/* Pulsing Luminous Mint-Teal Focus Ring */}
            {!reduceMotion ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.haloRing,
                  { top: cutTop - 4, left: cutLeft - 4, width: cutWidth + 8, height: cutHeight + 8 },
                  haloStyle,
                ]}
              />
            ) : null}
            <View
              pointerEvents="none"
              style={[
                styles.focusRing,
                { top: cutTop, left: cutLeft, width: cutWidth, height: cutHeight },
              ]}
            />
          </>
        ) : (
          <Pressable
            onPress={handleSkip}
            accessibilityLabel="Close tutorial backdrop"
            style={[styles.scrim, StyleSheet.absoluteFill]}
          />
        )}

        {/* Editorial Floating MedMini Coachmark Card */}
        <Animated.View
          accessibilityViewIsModal
          accessibilityLiveRegion="polite"
          style={[
            styles.card,
            SHADOWS.elevated,
            cardPositionStyle,
            !reduceMotion && {
              opacity: cardAnim,
              transform: [
                {
                  translateY: cardAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [showBelow ? 12 : -12, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <View style={styles.cardHeader}>
            <View style={styles.spriteWell}>
              <MedminiSprite
                pose={isSpeaking ? MEDMINI_STATES.SPEAKING : MEDMINI_STATES.GREETING}
                width={42}
                active={visible}
              />
            </View>
            <View style={styles.headerMeta}>
              <View style={styles.badgeRow}>
                <View style={styles.stepBadge}>
                  <Text style={styles.stepBadgeText}>
                    STEP {stepIndex + 1} OF {totalSteps}
                  </Text>
                </View>
                <MedminiVoiceWave active={isSpeaking} tone="dark" />
              </View>
              <Text style={styles.title} numberOfLines={2}>
                {step.title}
              </Text>
            </View>
            <TouchableOpacity
              onPress={handleToggleVoice}
              accessibilityRole="button"
              accessibilityLabel={voiceEnabled ? 'Mute tour voice' : 'Play tour voice'}
              style={[styles.voiceBtn, voiceEnabled && styles.voiceBtnActive]}
            >
              {voiceEnabled ? (
                <Volume2 size={18} color={COLORS.tealProgress} />
              ) : (
                <VolumeX size={18} color={COLORS.textMutedOnDark} />
              )}
            </TouchableOpacity>
          </View>

          <Text style={styles.body}>{step.body}</Text>

          {autoplayBlocked && Platform.OS === 'web' ? (
            <TouchableOpacity
              onPress={handleTapToHear}
              accessibilityRole="button"
              style={styles.autoplayChip}
            >
              <Volume2 size={14} color={COLORS.navyDark} />
              <Text style={styles.autoplayChipText}>Tap to hear MedMini</Text>
            </TouchableOpacity>
          ) : null}

          <View style={styles.footer}>
            <View style={styles.dotsRow}>
              {tour.steps.map((s, idx) => (
                <View
                  key={s.id}
                  style={[styles.dot, idx === stepIndex && styles.dotActive]}
                />
              ))}
            </View>

            <View style={styles.actionsRow}>
              <TouchableOpacity
                onPress={handleSkip}
                accessibilityRole="button"
                style={styles.skipBtn}
              >
                <Text style={styles.skipText}>Skip</Text>
              </TouchableOpacity>

              {stepIndex > 0 ? (
                <TouchableOpacity
                  onPress={() => {
                    unlockAudioPlayback();
                    onBack?.();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Previous step"
                  style={styles.backBtn}
                >
                  <ChevronLeft size={18} color={COLORS.textOnDark} />
                </TouchableOpacity>
              ) : null}

              {step.tryItAction && onTryIt ? (
                <TouchableOpacity
                  onPress={() => {
                    stopSpokenReply();
                    onTryIt(step.tryItAction);
                  }}
                  accessibilityRole="button"
                  style={styles.tryItBtn}
                >
                  <Text style={styles.tryItText}>Try It</Text>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity
                onPress={() => {
                  unlockAudioPlayback();
                  if (isLastStep) handleFinish();
                  else onNext?.();
                }}
                accessibilityRole="button"
                style={styles.nextBtn}
              >
                <Text style={styles.nextText}>{isLastStep ? 'Got It!' : 'Next'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    root: {
      flex: 1,
    },
    scrim: {
      position: 'absolute',
      backgroundColor: COLORS.overlayNavyStrong,
    },
    haloRing: {
      position: 'absolute',
      borderRadius: RADIUS.lg + 4,
      borderWidth: 3,
      borderColor: COLORS.tealProgress,
    },
    focusRing: {
      position: 'absolute',
      borderRadius: RADIUS.lg,
      borderWidth: 2.5,
      borderColor: COLORS.tealProgress,
    },
    card: {
      position: 'absolute',
      backgroundColor: COLORS.navyPrimary,
      borderRadius: RADIUS.xl,
      borderWidth: 1,
      borderColor: COLORS.navyMuted,
      padding: SPACING.md + 2,
      gap: SPACING.sm + 2,
    },
    cardHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm + 2,
    },
    spriteWell: {
      width: 48,
      height: 48,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.primaryLight,
      borderWidth: 2,
      borderColor: COLORS.tealProgress,
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    headerMeta: {
      flex: 1,
      minWidth: 0,
      gap: 3,
    },
    badgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      flexWrap: 'wrap',
    },
    stepBadge: {
      backgroundColor: COLORS.navyMuted,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: RADIUS.full,
    },
    stepBadgeText: {
      fontSize: 10.5,
      fontWeight: '700',
      letterSpacing: 0.6,
      color: COLORS.tealOnDark,
      fontVariant: ['tabular-nums'],
    },
    title: {
      fontSize: 16,
      fontWeight: '700',
      color: COLORS.textOnDark,
      lineHeight: 21,
    },
    voiceBtn: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.navyMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    voiceBtnActive: {
      borderWidth: 1,
      borderColor: COLORS.tealProgress,
    },
    body: {
      fontSize: 14,
      lineHeight: 20,
      color: COLORS.textMutedOnDark,
    },
    autoplayChip: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      gap: 6,
      minHeight: 38,
      paddingHorizontal: 12,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.tealProgress,
    },
    autoplayChipText: {
      fontSize: 12.5,
      fontWeight: '700',
      color: COLORS.navyDark,
    },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: SPACING.sm,
      marginTop: 2,
    },
    dotsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: COLORS.navyMuted,
    },
    dotActive: {
      width: 18,
      backgroundColor: COLORS.tealProgress,
    },
    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    skipBtn: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: 8,
    },
    skipText: {
      fontSize: 13,
      fontWeight: '600',
      color: COLORS.textMutedOnDark,
    },
    backBtn: {
      width: 44,
      height: 44,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.navyMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tryItBtn: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: 12,
      borderRadius: RADIUS.full,
      borderWidth: 1,
      borderColor: COLORS.tealProgress,
    },
    tryItText: {
      fontSize: 13,
      fontWeight: '700',
      color: COLORS.tealOnDark,
    },
    nextBtn: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: 16,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.primaryFill,
      borderWidth: 1,
      borderColor: COLORS.tealProgress,
    },
    nextText: {
      fontSize: 13.5,
      fontWeight: '700',
      color: COLORS.textInverse,
    },
  }),
);
