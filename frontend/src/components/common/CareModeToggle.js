import React from 'react';
import { StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { ArrowRight, Baby, HeartPulse, Stethoscope } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';

/**
 * Top header switcher allowing parents to seamlessly toggle between
 * Personal (Adult) Care and Childcare (Ages 0–14y) with zero delay.
 */
export default function CareModeToggle({
  childcareEnabled,
  onSelectMode,
  onPressFindDoctor,
  compact = false,
  style,
}) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const { width, fontScale } = useWindowDimensions();
  const narrow = compact || width / fontScale < 395;
  const depthEnabled = isVisualDepthEnabled();

  return (
    <View style={[styles.wrap, narrow && styles.wrapStack, style]}>
      <View style={[styles.track, depthEnabled && LAYER_STYLES.cardSubtle]}>
        <TouchableOpacity
          onPress={() => onSelectMode(false)}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityState={{ selected: !childcareEnabled }}
          accessibilityLabel="Switch to Personal Care mode"
          style={[
            styles.option,
            !childcareEnabled && styles.optionActivePersonal,
            !childcareEnabled && depthEnabled && LAYER_STYLES.btnStructural,
          ]}
        >
          <HeartPulse
            size={15}
            color={!childcareEnabled ? COLORS.textInverse : COLORS.textSecondary}
          />
          <Text
            style={[styles.optionText, !childcareEnabled && styles.optionTextActive]}
            numberOfLines={1}
          >
            Personal Care
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => onSelectMode(true)}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityState={{ selected: childcareEnabled }}
          accessibilityLabel="Switch to Childcare mode for ages 0 to 14 years"
          style={[
            styles.option,
            childcareEnabled && styles.optionActiveChildcare,
            childcareEnabled && depthEnabled && LAYER_STYLES.btnPrimary,
          ]}
        >
          <Baby
            size={15}
            color={childcareEnabled ? COLORS.textInverse : COLORS.primary}
          />
          <Text
            style={[
              styles.optionText,
              !childcareEnabled && styles.optionTextTeal,
              childcareEnabled && styles.optionTextActive,
            ]}
            numberOfLines={1}
          >
            Childcare (0–14y)
          </Text>
        </TouchableOpacity>
      </View>

      {childcareEnabled && onPressFindDoctor ? (
        <TouchableOpacity
          onPress={onPressFindDoctor}
          activeOpacity={0.85}
          accessibilityRole="button"
          accessibilityLabel="Find pediatric doctor immediately"
          style={[styles.doctorCta, depthEnabled && LAYER_STYLES.btnSoftMint]}
        >
          <Stethoscope size={14} color={COLORS.primary} />
          <Text style={styles.doctorCtaText} numberOfLines={1}>
            Doctors
          </Text>
          <ArrowRight size={13} color={COLORS.primary} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    wrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.sm,
      width: '100%',
      maxWidth: 1160,
      alignSelf: 'center',
    },
    wrapStack: {
      flexWrap: 'wrap',
    },
    track: {
      flex: 1,
      minWidth: 220,
      flexDirection: 'row',
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.full,
      padding: 4,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      gap: 4,
    },
    option: {
      flex: 1,
      minHeight: 38,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: SPACING.sm + 2,
      paddingVertical: 7,
      borderRadius: RADIUS.full,
    },
    optionActivePersonal: {
      backgroundColor: COLORS.navyPrimary,
    },
    optionActiveChildcare: {
      backgroundColor: COLORS.primaryFill,
    },
    optionText: {
      fontSize: 12.5,
      fontWeight: '700',
      color: COLORS.textSecondary,
    },
    optionTextTeal: {
      color: COLORS.primary,
    },
    optionTextActive: {
      color: COLORS.textInverse,
    },
    doctorCta: {
      minHeight: 40,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
      paddingHorizontal: SPACING.md,
      paddingVertical: 8,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.primaryLight,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
    },
    doctorCtaText: {
      fontSize: 12.5,
      fontWeight: '700',
      color: COLORS.primary,
    },
  }),
);
