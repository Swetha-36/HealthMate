import React from 'react';
import { Animated, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Calendar, FilePlus2, Pill, ShieldAlert } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { COLORS, ICON_SIZES, LAYER_STYLES, RADIUS, SHADOWS, SPACING } from '../../constants/theme';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { usePressMotion } from '../../utils/motion';

/** @param {{ key?: string, item: any, depthEnabled: boolean, reduceMotion: boolean, width: number }} props */
function QuickActionTile({ item, depthEnabled, reduceMotion, width }) {
  const { animatedStyle, onPressIn, onPressOut } = usePressMotion({
    reduceMotion,
    pressScale: 0.96,
    pressTranslateY: depthEnabled ? 2 : 0,
  });

  return (
    <Animated.View style={[styles.tileWrap, animatedStyle]}>
      <Pressable
        onPress={item.onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        accessibilityRole="button"
        accessibilityLabel={item.title.replace('\n', ' ')}
        style={({ pressed }) => [
          styles.item,
          width < 360 && styles.itemCompact,
          depthEnabled && LAYER_STYLES.cardSubtle,
          pressed && depthEnabled && styles.itemPressed,
        ]}
      >
        <View
          style={[
            styles.iconBox,
            { backgroundColor: item.bg },
            depthEnabled && (item.isDanger ? LAYER_STYLES.tileDanger : LAYER_STYLES.tileMint),
          ]}
        >
          {item.icon}
        </View>
        <Text
          style={[
            styles.title,
            width < 360 && styles.titleCompact,
            item.textColor && { color: item.textColor },
          ]}
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          maxFontSizeMultiplier={1.2}
        >
          {item.displayTitle || item.title}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

export default function QuickActionsRow({
  onAddMedicine,
  onUploadReport,
  onViewAppointments,
  onEmergencyCard,
}) {
  const depthEnabled = isVisualDepthEnabled();
  const reduceMotion = useReducedMotion();

  const { width, fontScale } = useWindowDimensions();
  const actions = [
    {
      title: 'Add\nmedicine',
      icon: <Pill size={ICON_SIZES.md} color={COLORS.primary} />,
      bg: COLORS.primaryLight,
      isDanger: false,
      onPress: onAddMedicine,
    },
    {
      title: 'Upload\nreport',
      icon: <FilePlus2 size={ICON_SIZES.md} color={COLORS.primary} />,
      bg: COLORS.primaryLight,
      isDanger: false,
      onPress: onUploadReport,
    },
    {
      title: 'View\nappointments',
      displayTitle: width / fontScale < 440 ? 'View\nvisits' : undefined,
      icon: <Calendar size={ICON_SIZES.md} color={COLORS.primary} />,
      bg: COLORS.primaryLight,
      isDanger: false,
      onPress: onViewAppointments,
    },
    {
      title: 'Emergency\ncard',
      icon: <ShieldAlert size={ICON_SIZES.md} color={COLORS.danger} />,
      bg: COLORS.dangerBg,
      textColor: COLORS.danger,
      isDanger: true,
      onPress: onEmergencyCard,
    },
  ];

  return (
    <View style={styles.row}>
      {actions.map((item) => (
        <QuickActionTile
          key={item.title}
          item={item}
          depthEnabled={depthEnabled}
          reduceMotion={reduceMotion}
          width={width}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  tileWrap: {
    flex: 1,
  },
  item: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    paddingVertical: SPACING.md,
    paddingHorizontal: 6,
    alignItems: 'center',
    minHeight: 88,
    ...SHADOWS.subtle,
  },
  itemPressed: {
    opacity: 0.94,
  },
  itemCompact: {
    paddingHorizontal: 3,
  },
  titleCompact: {
    fontSize: 10.5,
    lineHeight: 13,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs + 2,
  },
  title: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textPrimary,
    textAlign: 'center',
    lineHeight: 14,
  },
});
