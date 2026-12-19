import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { RADIUS, SPACING, createThemedStyles } from '../../constants/theme';
import { useReducedMotion } from '../../hooks/useReducedMotion';

export default function SkeletonLoader({ rows = 3 }) {
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const [opacity] = useState(() => new Animated.Value(0.5));

  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.9,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.45,
          duration: 700,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity, reduceMotion]);

  return (
    <View style={styles.container}>
      {Array.from({ length: rows }).map((_, i) => (
        <Animated.View key={i} style={[styles.card, { opacity }]}>
          <View style={styles.lineShort} />
          <View style={styles.lineLong} />
          <View style={styles.lineMed} />
        </Animated.View>
      ))}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) => StyleSheet.create({
  container: {
    gap: SPACING.md,
    width: '100%',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.lg,
    gap: 10,
  },
  lineShort: {
    width: '40%',
    height: 12,
    borderRadius: RADIUS.xs,
    backgroundColor: COLORS.surfaceMuted,
  },
  lineLong: {
    width: '85%',
    height: 16,
    borderRadius: RADIUS.xs,
    backgroundColor: COLORS.surfaceMuted,
  },
  lineMed: {
    width: '60%',
    height: 12,
    borderRadius: RADIUS.xs,
    backgroundColor: COLORS.surfaceMuted,
  },
}));
