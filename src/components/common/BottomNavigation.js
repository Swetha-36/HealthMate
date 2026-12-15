import React from 'react';
import { Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Calendar, FileText, Home, Pill, User } from 'lucide-react-native';
import { COLORS, ICON_SIZES, RADIUS, SPACING } from '../../constants/theme';

const TAB_CONFIG = {
  Home: { label: 'Home', Icon: Home },
  Medicines: { label: 'Medicines', Icon: Pill },
  HealthRecords: { label: 'Records', Icon: FileText },
  Appointments: { label: 'Appointments', Icon: Calendar },
  Profile: { label: 'Profile', Icon: User },
};

export default function BottomNavigation({ state, descriptors, navigation }) {
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 10 : 8);

  return (
    <View style={[styles.bar, { paddingBottom: bottomInset }]}>
      {state.routes.map((route, index) => {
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
            accessibilityState={isFocused ? { selected: true } : {}}
            accessibilityLabel={options.tabBarAccessibilityLabel || config.label}
            onPress={onPress}
            onLongPress={onLongPress}
            activeOpacity={0.75}
            style={styles.tabItem}
          >
            <View
              style={[
                styles.iconPill,
                isFocused && styles.iconPillActive,
              ]}
            >
              <IconComponent
                size={ICON_SIZES.md}
                strokeWidth={isFocused ? 2.25 : 1.75}
                color={isFocused ? COLORS.primary : COLORS.textMuted}
              />
            </View>
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                isFocused ? styles.labelActive : styles.labelInactive,
              ]}
            >
              {config.label}
            </Text>
          </TouchableOpacity>
        );
      })}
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
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
  },
  iconPill: {
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    marginBottom: 3,
  },
  iconPillActive: {
    backgroundColor: COLORS.primaryLight,
  },
  label: {
    fontSize: 11,
    letterSpacing: 0.1,
  },
  labelActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  labelInactive: {
    color: COLORS.textMuted,
    fontWeight: '500',
  },
});
