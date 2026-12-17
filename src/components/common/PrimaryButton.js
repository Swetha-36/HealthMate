import React from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, RADIUS, SPACING } from '../../constants/theme';
import { useReducedMotion } from '../../hooks/useReducedMotion';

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
          danger ? styles.danger : structural ? styles.structural : styles.primary,
          pressed &&
            !isDisabled &&
            (danger
              ? styles.dangerPressed
              : structural
                ? styles.structuralPressed
                : styles.primaryPressed),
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
  primary: {
    backgroundColor: COLORS.primary,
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
    backgroundColor: COLORS.danger,
  },
  dangerPressed: {
    backgroundColor: COLORS.pinkPressed,
  },
  disabled: {
    backgroundColor: COLORS.disabledBg,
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
});
