import React from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { usePressMotion } from '../../utils/motion';

export default function Card({
  children,
  style,
  onPress,
  variant = 'default',
  padding = SPACING.lg,
}) {
  const { LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const reduceMotion = useReducedMotion();
  const { animatedStyle, onPressIn, onPressOut } = usePressMotion({
    reduceMotion,
    disabled: !onPress,
    pressScale: 0.988,
    pressTranslateY: depthEnabled ? 1 : 0,
  });

  const cardStyle = [
    styles.base,
    depthEnabled && LAYER_STYLES.card,
    variant === 'tinted' && styles.tinted,
    variant === 'tinted' && depthEnabled && styles.tintedDepth,
    variant === 'outlined' && styles.outlined,
    { padding },
    style,
  ];

  if (onPress) {
    return (
      <Animated.View style={animatedStyle}>
        <Pressable
          onPress={onPress}
          onPressIn={onPressIn}
          onPressOut={onPressOut}
          style={({ pressed }) => [
            cardStyle,
            pressed && depthEnabled && styles.pressed,
          ]}
        >
          {children}
        </Pressable>
      </Animated.View>
    );
  }

  return <View style={cardStyle}>{children}</View>;
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS }) => StyleSheet.create({
  base: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    ...SHADOWS.card,
  },
  tinted: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primaryLight,
  },
  tintedDepth: {
    borderColor: COLORS.mintBorder,
    borderBottomWidth: 2,
    borderBottomColor: COLORS.depthMintRim,
  },
  outlined: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
  },
  pressed: {
    opacity: 0.95,
  },
}));
