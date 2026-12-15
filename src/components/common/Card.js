import React from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../../constants/theme';

export default function Card({
  children,
  style,
  onPress,
  variant = 'default',
  padding = SPACING.lg,
}) {
  const cardStyle = [
    styles.base,
    variant === 'tinted' && styles.tinted,
    variant === 'outlined' && styles.outlined,
    { padding },
    style,
  ];

  if (onPress) {
    return (
      <TouchableOpacity
        activeOpacity={0.82}
        onPress={onPress}
        style={cardStyle}
      >
        {children}
      </TouchableOpacity>
    );
  }

  return <View style={cardStyle}>{children}</View>;
}

const styles = StyleSheet.create({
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
    elevation: 0,
    shadowOpacity: 0,
  },
  outlined: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    elevation: 0,
    shadowOpacity: 0,
  },
});
