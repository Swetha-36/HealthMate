import React from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Calendar, FileText, Home, Pill, User } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { COLORS, ICON_SIZES, LAYER_STYLES, RADIUS, SPACING } from '../../constants/theme';

const TAB_CONFIG = {
  Home: { label: 'Home', Icon: Home },
  Medicines: { label: 'Medicines', Icon: Pill },
  HealthRecords: { label: 'Records', Icon: FileText },
  Appointments: { label: 'Appointments', Icon: Calendar },
  Profile: { label: 'Profile', Icon: User },
};

export default function BottomNavigation({
  state,
  descriptors,
  navigation,
  assistant = null,
}) {
  const { width, fontScale } = useWindowDimensions();
  const compactLabels = width / fontScale < 460;
  const veryNarrow = width < 360;
  const insets = useSafeAreaInsets();
  const depthEnabled = isVisualDepthEnabled();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 10 : 8);

  const tabItems = state.routes.map((route, index) => {
    const { options } = descriptors[route.key];
    const isFocused = state.index === index;
    const config = TAB_CONFIG[route.name] || {
      label: options.tabBarLabel || route.name,
      Icon: Home,
    };
    const IconComponent = config.Icon;

    const onPress = () => {
      const event = navigation.emit({
        type: 'tabPress',
        target: route.key,
        canPreventDefault: true,
      });
      if (!isFocused && !event.defaultPrevented) {
        navigation.navigate(route.name);
      }
    };

    const onLongPress = () => {
      navigation.emit({
        type: 'tabLongPress',
        target: route.key,
      });
    };

    return (
      <TouchableOpacity
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: isFocused }}
        aria-selected={isFocused}
        accessibilityLabel={options.tabBarAccessibilityLabel || config.label}
        onPress={onPress}
        onLongPress={onLongPress}
        activeOpacity={0.75}
        style={[
          styles.tabItem,
          route.name === 'Appointments' && (veryNarrow ? styles.wideTabNarrow : styles.wideTab),
          route.name === 'Medicines' && (veryNarrow ? styles.medicineTabNarrow : styles.medicineTab),
        ]}
      >
        <View
          style={[
            styles.iconPill,
            isFocused && styles.iconPillActive,
            isFocused && depthEnabled && LAYER_STYLES.tabPillActive,
          ]}
        >
          <IconComponent
            size={ICON_SIZES.md}
            strokeWidth={isFocused ? 2.25 : 1.75}
            color={isFocused ? COLORS.primary : COLORS.textSecondary}
          />
        </View>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.72}
          maxFontSizeMultiplier={1.2}
          style={[
            styles.label,
            compactLabels && { fontSize: veryNarrow ? 9.5 : 10 },
            isFocused ? styles.labelActive : styles.labelInactive,
          ]}
        >
          {config.label}
        </Text>
      </TouchableOpacity>
    );
  });

  if (!depthEnabled) {
    return (
      <View
        style={[styles.bar, { paddingBottom: bottomInset }]}
      >
        {tabItems}
        {assistant}
      </View>
    );
  }

  return (
    <View
      style={[
        styles.floatingOuter,
        veryNarrow && { paddingHorizontal: 6 },
        { paddingBottom: Math.max(bottomInset, 10) },
      ]}
    >
      <View
        style={[
          styles.floatingBar,
          LAYER_STYLES.floatingTabBar,
          veryNarrow && { paddingHorizontal: 4 },
        ]}
      >
        {tabItems}
      </View>
      {assistant}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    paddingTop: SPACING.sm,
    paddingHorizontal: SPACING.xs,
  },
  floatingOuter: {
    backgroundColor: COLORS.background,
    flexDirection: 'row',
    paddingHorizontal: 6,
    paddingTop: 4,
  },
  floatingBar: {
    flex: 1,
    flexDirection: 'row',
    paddingVertical: SPACING.xs + 2,
    paddingHorizontal: SPACING.xs,
  },
  wideTab: { flex: 1.38 },
  wideTabNarrow: { flex: 1.22 },
  medicineTab: { flex: 1.16 },
  medicineTabNarrow: { flex: 1.08 },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
  },
  iconPill: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    marginBottom: 3,
  },
  iconPillActive: {
    backgroundColor: COLORS.primaryLight,
  },
  label: {
    textAlign: 'center',
    fontSize: 11,
    letterSpacing: 0.1,
  },
  labelActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  labelInactive: {
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
});
