import React, { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, X } from 'lucide-react-native';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../constants/theme';
import { useToast } from '../../contexts/ToastContext';
import { useReducedMotion } from '../../hooks/useReducedMotion';

export default function ToastHost() {
  const { COLORS, SHADOWS } = useAppTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const { toast, dismissToast } = useToast();
  const [translateY] = useState(() => new Animated.Value(20));
  const [opacity] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!toast) return undefined;
    if (reduceMotion) {
      translateY.setValue(0);
      opacity.setValue(1);
      return undefined;
    }
    translateY.setValue(18);
    opacity.setValue(0);
    const anim = Animated.parallel([
      Animated.timing(translateY, {
        toValue: 0,
        duration: 210,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [toast, reduceMotion, translateY, opacity]);

  if (!toast) return null;

  const palette =
    toast.type === 'success'
      ? {
          bg: COLORS.surface,
          border: COLORS.primary,
          well: COLORS.primaryLight,
          iconColor: COLORS.primary,
          titleColor: COLORS.textPrimary,
          bodyColor: COLORS.textSecondary,
          Icon: CheckCircle2,
        }
      : toast.type === 'warning'
        ? {
            bg: COLORS.warningBg,
            border: COLORS.warningBorder,
            well: COLORS.surface,
            iconColor: COLORS.warningText,
            titleColor: COLORS.warningText,
            bodyColor: COLORS.warningText,
            Icon: AlertTriangle,
          }
        : toast.type === 'danger'
          ? {
              bg: COLORS.dangerBg,
              border: COLORS.danger,
              well: COLORS.surface,
              iconColor: COLORS.danger,
              titleColor: COLORS.danger,
              bodyColor: COLORS.danger,
              Icon: ShieldAlert,
            }
          : {
              bg: COLORS.surface,
              border: COLORS.info,
              well: COLORS.infoBg,
              iconColor: COLORS.infoText,
              titleColor: COLORS.textPrimary,
              bodyColor: COLORS.textSecondary,
              Icon: Info,
            };

  return (
    <View
      pointerEvents="box-none"
      style={[styles.overlay, { bottom: Math.max(insets.bottom, 12) + 78 }]}
    >
      <Animated.View
        style={[
          styles.cardWrap,
          { opacity, transform: [{ translateY }] },
        ]}
      >
        <Pressable
          onPress={dismissToast}
          accessibilityRole="alert"
          accessibilityLiveRegion="polite"
          accessibilityLabel={`${toast.title || ''} ${toast.message || ''}. Tap to dismiss.`}
          style={[
            styles.card,
            SHADOWS.elevated,
            { backgroundColor: palette.bg, borderColor: palette.border },
          ]}
        >
          <View style={[styles.iconWell, { backgroundColor: palette.well }]}>
            <palette.Icon size={18} color={palette.iconColor} />
          </View>
          <View style={styles.copy}>
            {toast.title ? (
              <Text style={[styles.title, { color: palette.titleColor }]} numberOfLines={2}>
                {toast.title}
              </Text>
            ) : null}
            {toast.message ? (
              <Text style={[styles.message, { color: palette.bodyColor }]} numberOfLines={3}>
                {toast.message}
              </Text>
            ) : null}
          </View>
          <X size={16} color={palette.iconColor} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const useStyles = createThemedStyles(({ TYPOGRAPHY }) =>
  StyleSheet.create({
    overlay: {
      position: 'absolute',
      left: SPACING.lg,
      right: SPACING.lg,
      alignItems: 'center',
      zIndex: 9999,
    },
    cardWrap: {
      width: '100%',
      maxWidth: 460,
    },
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
      borderRadius: RADIUS.lg,
      borderWidth: 1.5,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.sm + 3,
    },
    iconWell: {
      width: 34,
      height: 34,
      borderRadius: RADIUS.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    copy: {
      flex: 1,
      minWidth: 0,
    },
    title: {
      ...TYPOGRAPHY.label,
      fontWeight: '700',
    },
    message: {
      ...TYPOGRAPHY.caption,
      marginTop: 1,
    },
  })
);
