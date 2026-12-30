import React, { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Sparkles, X } from 'lucide-react-native';
import { RADIUS, createThemedStyles, useAppTheme } from '../../constants/theme';
import { useMedmini } from '../../contexts/MedminiContext';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import MedminiSprite from './MedminiSprite';

/**
 * Lively, breathing, aura-ringed MedMini launcher with tactile spring press
 * and a dismissible first-visit proactive tour nudge pill.
 */
export default function MedminiLauncher({ showNudge = false, nudgeLabel = 'Quick 20-sec tour?', onPressNudge, onDismissNudge }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const { launcherVisible, openChat, pose } = useMedmini();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();

  const [bobY] = useState(() => new Animated.Value(0));
  const [auraAnim] = useState(() => new Animated.Value(0));
  const [pressScale] = useState(() => new Animated.Value(1));
  const [nudgeOpacity] = useState(() => new Animated.Value(0));
  const [nudgeDismissed, setNudgeDismissed] = useState(false);
  const nudgeVisible = Boolean(showNudge && launcherVisible && !nudgeDismissed);

  // Auto-fading proactive nudge pill (6s lifespan)
  useEffect(() => {
    if (!nudgeVisible) {
      nudgeOpacity.setValue(0);
      return undefined;
    }
    if (reduceMotion) {
      nudgeOpacity.setValue(1);
    } else {
      Animated.timing(nudgeOpacity, {
        toValue: 1,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    }

    const hideTimer = setTimeout(() => {
      if (reduceMotion) {
        setNudgeDismissed(true);
        onDismissNudge?.();
        return;
      }
      Animated.timing(nudgeOpacity, {
        toValue: 0,
        duration: 260,
        useNativeDriver: true,
      }).start(() => {
        setNudgeDismissed(true);
        onDismissNudge?.();
      });
    }, 6000);

    return () => clearTimeout(hideTimer);
  }, [nudgeOpacity, nudgeVisible, onDismissNudge, reduceMotion]);

  // Gentle 3.2s breathing float + ambient mint-teal aura ring
  useEffect(() => {
    if (!launcherVisible || reduceMotion) {
      bobY.setValue(0);
      auraAnim.setValue(0);
      return undefined;
    }

    const floatLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(bobY, {
          toValue: -4,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
          isInteraction: false,
        }),
        Animated.timing(bobY, {
          toValue: 0,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
          isInteraction: false,
        }),
      ]),
    );

    const auraLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(auraAnim, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
          isInteraction: false,
        }),
        Animated.timing(auraAnim, {
          toValue: 0,
          duration: 1600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
          isInteraction: false,
        }),
      ]),
    );

    floatLoop.start();
    auraLoop.start();
    return () => {
      floatLoop.stop();
      auraLoop.stop();
    };
  }, [auraAnim, bobY, launcherVisible, reduceMotion]);

  if (!launcherVisible) {
    return null;
  }

  const handlePressIn = () => {
    if (reduceMotion) return;
    Animated.timing(pressScale, {
      toValue: 0.9,
      duration: 90,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    if (reduceMotion) return;
    Animated.sequence([
      Animated.spring(pressScale, {
        toValue: 1.06,
        friction: 5,
        tension: 260,
        useNativeDriver: true,
      }),
      Animated.spring(pressScale, {
        toValue: 1,
        friction: 6,
        tension: 220,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const auraStyle = {
    opacity: auraAnim.interpolate({ inputRange: [0, 1], outputRange: [0.16, 0.44] }),
    transform: [
      { scale: auraAnim.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.24] }) },
    ],
  };

  return (
    <View style={styles.container} pointerEvents="box-none">
      {nudgeVisible ? (
        <Animated.View style={[styles.nudgePill, { opacity: nudgeOpacity }]}>
          <Pressable
            onPress={() => {
              setNudgeDismissed(true);
              onPressNudge?.();
            }}
            accessibilityRole="button"
            accessibilityLabel={nudgeLabel}
            style={styles.nudgeTap}
          >
            <Sparkles size={13} color={COLORS.tealProgress} />
            <Text style={styles.nudgeText} numberOfLines={1}>
              {nudgeLabel}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => {
              setNudgeDismissed(true);
              onDismissNudge?.();
            }}
            accessibilityRole="button"
            accessibilityLabel="Dismiss tour tip"
            hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }}
            style={styles.nudgeClose}
          >
            <X size={13} color={COLORS.textMutedOnDark} />
          </Pressable>
        </Animated.View>
      ) : null}

      <Animated.View
        style={[
          styles.anchor,
          { transform: [{ scale: pressScale }] },
        ]}
      >
        <Pressable
          onPress={openChat}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          accessibilityRole="button"
          accessibilityLabel="Open chat with Medmini"
          accessibilityHint="Opens the read-only Medmini assistant conversation"
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
        >
          {!reduceMotion ? (
            <Animated.View pointerEvents="none" style={[styles.auraRing, auraStyle]} />
          ) : null}
          <View pointerEvents="none" style={styles.pedestal} />
          <Animated.View pointerEvents="none" style={{ transform: [{ translateY: bobY }] }}><MedminiSprite pose={pose} width={width < 360 ? 36 : 45} active /></Animated.View>
          <View pointerEvents="none" style={styles.labelPill}>
            <Text style={styles.labelText} numberOfLines={1} maxFontSizeMultiplier={1.2}>
              Medmini
            </Text>
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS }) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    nudgePill: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: COLORS.navyPrimary,
      borderWidth: 1,
      borderColor: COLORS.tealProgress,
      borderRadius: RADIUS.full,
      paddingLeft: 11,
      paddingRight: 8,
      minHeight: 38,
      gap: 6,
      ...SHADOWS.button,
    },
    nudgeTap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingVertical: 6,
    },
    nudgeText: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.textOnDark,
    },
    nudgeClose: {
      minWidth: 24,
      minHeight: 24,
      alignItems: 'center',
      justifyContent: 'center',
    },
    anchor: {
      alignSelf: 'flex-end',
      minWidth: 48,
    },
    button: {
      alignItems: 'center',
      minHeight: 54,
      justifyContent: 'center',
    },
    buttonPressed: { opacity: 0.94 },
    auraRing: {
      position: 'absolute',
      bottom: 8,
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: COLORS.tealProgress,
    },
    pedestal: {
      position: 'absolute',
      bottom: 10,
      width: 46,
      height: 46,
      borderRadius: 23,
      backgroundColor: COLORS.primaryLight,
      borderWidth: 2,
      borderColor: COLORS.surface,
      borderBottomWidth: 3,
      borderBottomColor: COLORS.depthMintBase,
      ...SHADOWS.cardLayered,
    },
    labelPill: {
      backgroundColor: COLORS.primaryFill,
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: RADIUS.full,
      borderBottomWidth: 2,
      borderBottomColor: COLORS.depthTealRim,
      ...SHADOWS.button,
    },
    labelText: {
      color: COLORS.textInverse,
      fontSize: 10,
      fontWeight: '700',
    },
  }),
);
