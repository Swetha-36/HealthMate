import React from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { usePressMotion } from '../../utils/motion';
import ServiceIcon from './ServiceIcon';

/**
 * Direct-navigation sidebar row (68-80dp height, 48x48dp raised icon container).
 * No accordions or dropdowns.
 */
export default function ServiceDrawerRow({ item, onPress, disabled = false }) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const depthEnabled = isVisualDepthEnabled();

  const isEmergency = item.category === 'emergency';
  const isAssistant = item.category === 'assistant';

  const { animatedStyle, onPressIn, onPressOut } = usePressMotion({
    reduceMotion,
    disabled,
    pressScale: 0.975,
    pressTranslateY: depthEnabled ? 1 : 0,
  });

  const iconColor = isEmergency ? COLORS.danger : COLORS.primary;

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${item.title}. ${item.subtitle}`}
        style={({ pressed }) => [
          styles.row,
          isEmergency && styles.emergencyRow,
          pressed && (isEmergency ? styles.emergencyRowPressed : styles.rowPressed),
        ]}
      >
        <View
          style={[
            styles.iconBox,
            isEmergency ? styles.iconBoxEmergency : styles.iconBoxMint,
            depthEnabled &&
              (isEmergency ? LAYER_STYLES.tileDanger : LAYER_STYLES.tileMint),
          ]}
        >
          <ServiceIcon
            name={item.icon}
            size={isAssistant ? 26 : 22}
            color={iconColor}
            strokeWidth={2}
          />
        </View>

        <View style={styles.textWrap}>
          <Text
            style={[styles.title, isEmergency && styles.titleEmergency]}
            numberOfLines={1}
          >
            {item.title}
          </Text>
          <Text style={styles.subtitle} numberOfLines={2}>
            {item.subtitle}
          </Text>
        </View>

        <ChevronRight
          size={18}
          color={isEmergency ? COLORS.danger : COLORS.textMuted}
          strokeWidth={2}
        />
      </Pressable>
    </Animated.View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 72,
      paddingHorizontal: SPACING.md,
      paddingVertical: 10,
      borderRadius: RADIUS.lg,
      gap: 14,
      backgroundColor: 'transparent',
    },
    rowPressed: {
      backgroundColor: COLORS.primarySoft,
    },
    emergencyRow: {
      backgroundColor: COLORS.pinkLight,
    },
    emergencyRowPressed: {
      backgroundColor: COLORS.dangerBg,
    },
    iconBox: {
      width: 48,
      height: 48,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    iconBoxMint: {
      backgroundColor: COLORS.primaryLight,
    },
    iconBoxEmergency: {
      backgroundColor: COLORS.dangerBg,
    },
    textWrap: {
      flex: 1,
      minWidth: 0,
    },
    title: {
      fontSize: 16,
      fontWeight: '700',
      color: COLORS.textPrimary,
      lineHeight: 21,
    },
    titleEmergency: {
      color: COLORS.dangerText,
    },
    subtitle: {
      fontSize: 13,
      fontWeight: '400',
      color: COLORS.textSecondary,
      lineHeight: 18,
      marginTop: 2,
    },
  }),
);
