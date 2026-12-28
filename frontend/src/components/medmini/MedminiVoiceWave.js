import React, { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { RADIUS, createThemedStyles, useAppTheme } from '../../constants/theme';
import { useReducedMotion } from '../../hooks/useReducedMotion';

const BAR_CONFIG = [
  { key: 'b1', duration: 520, minScale: 0.35, maxScale: 0.85, delay: 0 },
  { key: 'b2', duration: 440, minScale: 0.45, maxScale: 1.0, delay: 90 },
  { key: 'b3', duration: 500, minScale: 0.3, maxScale: 0.95, delay: 160 },
  { key: 'b4', duration: 460, minScale: 0.4, maxScale: 0.9, delay: 70 },
  { key: 'b5', duration: 560, minScale: 0.35, maxScale: 0.78, delay: 140 },
];

/**
 * Sleek 5-bar animated mint-teal equalizer that dances while MedMini speaks
 * or listens, collapsing cleanly when idle and honoring reduced motion.
 */
export default function MedminiVoiceWave({ active = false, tone = 'dark', style }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const [bars] = useState(() => BAR_CONFIG.map((cfg) => new Animated.Value(cfg.minScale)));

  useEffect(() => {
    if (!active) {
      bars.forEach((val, idx) => val.setValue(BAR_CONFIG[idx].minScale));
      return undefined;
    }
    if (reduceMotion) {
      bars.forEach((val, idx) => val.setValue(idx % 2 === 0 ? 0.65 : 0.9));
      return undefined;
    }

    const loops = bars.map((val, idx) => {
      const cfg = BAR_CONFIG[idx];
      return Animated.loop(
        Animated.sequence([
          Animated.delay(cfg.delay),
          Animated.timing(val, {
            toValue: cfg.maxScale,
            duration: cfg.duration,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
            isInteraction: false,
          }),
          Animated.timing(val, {
            toValue: cfg.minScale,
            duration: cfg.duration,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
            isInteraction: false,
          }),
        ]),
      );
    });
    loops.forEach((loop) => loop.start());
    return () => {
      loops.forEach((loop) => loop.stop());
    };
  }, [active, bars, reduceMotion]);

  if (!active) {
    return null;
  }

  const barColor = tone === 'dark' ? COLORS.tealProgress : COLORS.primary;

  return (
    <View
      style={[
        styles.pill,
        tone === 'dark' ? styles.pillDark : styles.pillLight,
        style,
      ]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {BAR_CONFIG.map((cfg, idx) => (
        <Animated.View
          key={cfg.key}
          style={[
            styles.bar,
            { backgroundColor: barColor, transform: [{ scaleY: bars[idx] }] },
          ]}
        />
      ))}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 3,
      height: 22,
      paddingHorizontal: 8,
      borderRadius: RADIUS.full,
    },
    pillDark: {
      backgroundColor: COLORS.navyMuted,
    },
    pillLight: {
      backgroundColor: COLORS.primarySoft,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
    },
    bar: {
      width: 3,
      height: 14,
      borderRadius: 2,
    },
  }),
);
