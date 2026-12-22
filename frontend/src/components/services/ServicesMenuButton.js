import React from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';
import { Menu } from 'lucide-react-native';
import { RADIUS, useAppTheme, createThemedStyles } from '../../constants/theme';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { usePressMotion } from '../../utils/motion';

/**
 * Minimal hamburger trigger integrated into the existing homepage header.
 * Provides a 48x48dp accessible touch target with subtle tactile feedback.
 */
export default function ServicesMenuButton({ onPress }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const { animatedStyle, onPressIn, onPressOut } = usePressMotion({
    reduceMotion,
    pressScale: 0.92,
    pressTranslateY: 1,
  });

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        accessibilityRole="button"
        accessibilityLabel="Open services menu"
        accessibilityHint="Opens the healthcare services navigation sidebar"
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      >
        <Menu size={23} color={COLORS.textPrimary} strokeWidth={2.2} />
      </Pressable>
    </Animated.View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    button: {
      width: 48,
      height: 48,
      borderRadius: RADIUS.md,
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: -8,
    },
    pressed: {
      backgroundColor: COLORS.primaryLight,
    },
  }),
);
