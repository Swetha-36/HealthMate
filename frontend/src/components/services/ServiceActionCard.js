import React from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { SERVICE_AVAILABILITY } from '../../constants/servicesConfig';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { usePressMotion } from '../../utils/motion';
import ServiceIcon from './ServiceIcon';

/**
 * Reusable layered service option card for dedicated service destination screens.
 * Clearly distinguishes available working features from future coming-soon items.
 */
export default function ServiceActionCard({ item, onPress }) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const reduceMotion = useReducedMotion();

  const isEmergency = item.tone === 'emergency';
  const isComingSoon = item.availability === SERVICE_AVAILABILITY.COMING_SOON;

  const { animatedStyle, onPressIn, onPressOut } = usePressMotion({
    reduceMotion,
    pressScale: 0.98,
    pressTranslateY: depthEnabled ? 1 : 0,
  });

  const iconColor = isEmergency ? COLORS.danger : COLORS.primary;

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        accessibilityRole="button"
        accessibilityLabel={`${item.title}. ${item.subtitle}${isComingSoon ? '. Coming soon' : ''}`}
        style={({ pressed }) => [
          styles.card,
          depthEnabled && LAYER_STYLES.card,
          pressed && styles.pressed,
        ]}
      >
        <View
          style={[
            styles.iconBox,
            isEmergency ? styles.iconEmergency : styles.iconMint,
            depthEnabled &&
              (isEmergency ? LAYER_STYLES.tileDanger : LAYER_STYLES.tileMint),
          ]}
        >
          <ServiceIcon name={item.icon} size={21} color={iconColor} strokeWidth={2} />
        </View>

        <View style={styles.body}>
          <Text style={[styles.title, isEmergency && styles.titleEmergency]}>
            {item.title}
          </Text>
          <Text style={styles.subtitle}>{item.subtitle}</Text>
        </View>

        {isComingSoon ? (
          <View style={styles.soonBadge}>
            <Text style={styles.soonText}>Soon</Text>
          </View>
        ) : (
          <ChevronRight
            size={18}
            color={isEmergency ? COLORS.danger : COLORS.textMuted}
            strokeWidth={2}
          />
        )}
      </Pressable>
    </Animated.View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      paddingHorizontal: SPACING.md,
      paddingVertical: SPACING.md,
      minHeight: 72,
      gap: 14,
    },
    pressed: {
      opacity: 0.94,
    },
    iconBox: {
      width: 46,
      height: 46,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    iconMint: {
      backgroundColor: COLORS.primaryLight,
    },
    iconEmergency: {
      backgroundColor: COLORS.dangerBg,
    },
    body: {
      flex: 1,
      minWidth: 0,
    },
    title: {
      fontSize: 15,
      fontWeight: '700',
      color: COLORS.textPrimary,
      lineHeight: 20,
    },
    titleEmergency: {
      color: COLORS.dangerText,
    },
    subtitle: {
      fontSize: 13,
      color: COLORS.textSecondary,
      lineHeight: 18,
      marginTop: 2,
    },
    soonBadge: {
      backgroundColor: COLORS.neutralBg,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: RADIUS.full,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    soonText: {
      fontSize: 11,
      fontWeight: '700',
      color: COLORS.neutralText,
    },
  }),
);
