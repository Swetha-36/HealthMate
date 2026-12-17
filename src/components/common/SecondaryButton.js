import React from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../../constants/theme';
import { useReducedMotion } from '../../hooks/useReducedMotion';

export default function SecondaryButton({
  title,
  onPress,
  loading = false,
  disabled = false,
  variant = 'outline', // 'outline' | 'soft' | 'outlineDanger' | 'ghost'
  size = 'md',
  icon = null,
  style,
  textStyle,
}) {
  const reduceMotion = useReducedMotion();
  const [scale] = React.useState(() => new Animated.Value(1));
  const isDisabled = disabled || loading;

  const animateTo = (val) => {
    if (reduceMotion) return;
    Animated.spring(scale, {
      toValue: val,
      useNativeDriver: true,
      speed: 28,
      bounciness: 0,
    }).start();
  };

  const textColor = isDisabled
    ? COLORS.disabledText
    : variant === 'outlineDanger'
      ? COLORS.danger
      : COLORS.primary;

  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => animateTo(0.98)}
        onPressOut={() => animateTo(1)}
        disabled={isDisabled}
        accessibilityRole="button"
        accessibilityLabel={title}
        style={({ pressed }) => [
          styles.base,
          size === 'sm' ? styles.sm : styles.md,
          styles[variant] || styles.outline,
          pressed && !isDisabled && styles.pressed,
          isDisabled && styles.disabled,
        ]}
      >
        {loading ? (
          <ActivityIndicator size="small" color={textColor} />
        ) : (
          <View style={styles.content}>
            {icon ? <View style={styles.iconWrap}>{icon}</View> : null}
            <Text
              style={[
                styles.label,
                size === 'sm' && styles.labelSm,
                { color: textColor },
                textStyle,
              ]}
            >
              {title}
            </Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
  md: {
    minHeight: 50,
    paddingVertical: SPACING.md,
  },
  sm: {
    minHeight: 42,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  outline: {
    backgroundColor: COLORS.surface,
    borderWidth: 1.25,
    borderColor: COLORS.primary,
  },
  soft: {
    backgroundColor: COLORS.primaryLight,
  },
  outlineDanger: {
    backgroundColor: COLORS.surface,
    borderWidth: 1.25,
    borderColor: COLORS.danger,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    backgroundColor: COLORS.disabledBg,
    borderColor: COLORS.border,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrap: {
    marginRight: SPACING.sm,
  },
  label: {
    fontSize: 15,
    fontWeight: '600',
  },
  labelSm: {
    fontSize: 13,
  },
});
