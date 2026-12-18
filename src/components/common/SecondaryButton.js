import React from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { usePressMotion } from '../../utils/motion';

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
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const depthEnabled = isVisualDepthEnabled();
  const isDisabled = disabled || loading;
  const { animatedStyle, onPressIn, onPressOut } = usePressMotion({
    reduceMotion,
    disabled: isDisabled,
    pressScale: 0.985,
    pressTranslateY: depthEnabled && variant !== 'ghost' ? 1.5 : 0,
  });

  const textColor = isDisabled
    ? COLORS.disabledText
    : variant === 'outlineDanger'
      ? COLORS.danger
      : COLORS.primary;

  const depthVariantStyle =
    variant === 'ghost' || !depthEnabled
      ? null
      : isDisabled
        ? styles.disabledDepth
        : variant === 'soft'
          ? LAYER_STYLES.btnSoftMint
          : variant === 'outlineDanger'
            ? styles.outlineDangerDepth
            : styles.outlineDepth;

  return (
    <Animated.View style={[animatedStyle, style]}>
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        disabled={isDisabled}
        accessibilityRole="button"
        accessibilityLabel={title}
        style={({ pressed }) => [
          styles.base,
          size === 'sm' ? styles.sm : styles.md,
          styles[variant] || styles.outline,
          depthVariantStyle,
          pressed && !isDisabled && styles.pressed,
          pressed && !isDisabled && depthEnabled && variant !== 'ghost' && styles.depthPressed,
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

const useStyles = createThemedStyles(({ COLORS, SHADOWS }) => StyleSheet.create({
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
  outlineDepth: {
    borderBottomWidth: 2.5,
    borderBottomColor: COLORS.depthMintRim,
    ...SHADOWS.subtle,
  },
  outlineDanger: {
    backgroundColor: COLORS.surface,
    borderWidth: 1.25,
    borderColor: COLORS.danger,
  },
  outlineDangerDepth: {
    borderBottomWidth: 2.5,
    borderBottomColor: COLORS.depthDangerRim,
    ...SHADOWS.subtle,
  },
  ghost: {
    backgroundColor: 'transparent',
  },
  pressed: {
    opacity: 0.9,
  },
  depthPressed: {
    ...SHADOWS.none,
  },
  disabled: {
    backgroundColor: COLORS.disabledBg,
    borderColor: COLORS.border,
  },
  disabledDepth: {
    borderTopWidth: 1.25,
    borderTopColor: COLORS.disabledBg,
    borderBottomWidth: 2.5,
    borderBottomColor: COLORS.disabledBg,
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
}));
