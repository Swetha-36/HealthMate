import React from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { usePressMotion } from '../../utils/motion';

export default function PrimaryButton({
  title,
  onPress,
  loading = false,
  disabled = false,
  danger = false,
  structural = false,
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
    pressTranslateY: depthEnabled ? 1.5 : 0,
  });

  const depthStyle = !depthEnabled
    ? null
    : isDisabled
      ? styles.disabledDepth
      : danger
        ? LAYER_STYLES.btnDanger
        : structural
          ? LAYER_STYLES.btnStructural
          : LAYER_STYLES.btnPrimary;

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
          danger ? styles.danger : structural ? styles.structural : styles.primary,
          depthEnabled && depthStyle,
          pressed &&
            !isDisabled &&
            (danger
              ? styles.dangerPressed
              : structural
                ? styles.structuralPressed
                : styles.primaryPressed),
          pressed && !isDisabled && depthEnabled && styles.depthPressed,
          isDisabled && styles.disabled,
        ]}
      >
        {loading ? (
          <ActivityIndicator
            size="small"
            color={isDisabled ? COLORS.disabledText : COLORS.textInverse}
          />
        ) : (
          <View style={styles.content}>
            {icon ? <View style={styles.iconWrap}>{icon}</View> : null}
            <Text
              style={[
                styles.label,
                size === 'sm' && styles.labelSm,
                isDisabled && styles.labelDisabled,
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
  primary: {
    backgroundColor: COLORS.primaryFill,
  },
  primaryPressed: {
    backgroundColor: COLORS.primaryPressed,
  },
  structural: {
    backgroundColor: COLORS.navyPrimary,
  },
  structuralPressed: {
    backgroundColor: COLORS.navyDark,
  },
  danger: {
    backgroundColor: COLORS.dangerFill,
  },
  dangerPressed: {
    backgroundColor: COLORS.pinkPressed,
  },
  disabled: {
    backgroundColor: COLORS.disabledBg,
  },
  disabledDepth: {
    borderTopWidth: 1.5,
    borderTopColor: COLORS.disabledBg,
    borderBottomWidth: 3,
    borderBottomColor: COLORS.disabledBg,
  },
  depthPressed: {
    borderTopColor: 'transparent',
    ...SHADOWS.subtle,
  },
  labelDisabled: {
    color: COLORS.disabledText,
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
    color: COLORS.textInverse,
  },
  labelSm: {
    fontSize: 13,
  },
}));
