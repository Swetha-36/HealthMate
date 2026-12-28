import React from 'react';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { Animated, Easing, Platform, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Calendar, FileText, Home, Pill, User } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { useLanguage } from '../../contexts/LanguageContext';

const TAB_CONFIG = {
  Home: { label: 'Home', labelKey: 'tab.home', Icon: Home },
  Medicines: { label: 'Medicines', labelKey: 'tab.medicines', Icon: Pill },
  HealthRecords: { label: 'Records', labelKey: 'tab.records', Icon: FileText },
  Appointments: { label: 'Appointments', labelKey: 'tab.appointments', Icon: Calendar },
  Profile: { label: 'Profile', labelKey: 'tab.profile', Icon: User },
};

// Keep the touch target fixed while the selected icon settles into its mint well.
function TabPill({ active, reduce, style, children }) {
  const [progress] = React.useState(() => new Animated.Value(1));
  const lastActive = React.useRef(active);
  React.useEffect(() => {
    const entered = active && !lastActive.current;
    lastActive.current = active;
    if (reduce || !entered) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const motion = Animated.timing(progress, {
      toValue: 1,
      duration: 185,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
      isInteraction: false,
    });
    motion.start();
    return () => motion.stop();
  }, [active, reduce, progress]);
  return (
    <Animated.View style={[style, {
      transform: [
        { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [2, 0] }) },
        { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
      ],
    }]}>
      {children}
    </Animated.View>
  );
}

export default function BottomNavigation({
  state,
  descriptors,
  navigation,
  assistant = null,
}) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const { t } = useLanguage();
  const { width, fontScale } = useWindowDimensions();
  const compactLabels = width / fontScale < 460;
  const veryNarrow = width < 360;
  const reduce = useReducedMotion();
  const insets = useSafeAreaInsets();
  const depthEnabled = isVisualDepthEnabled();
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'android' ? 10 : 8);
  const [barHeight, setBarHeight] = React.useState(70 + bottomInset);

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
        <TabPill active={isFocused} reduce={reduce}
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
        </TabPill>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
          maxFontSizeMultiplier={1.2}
          style={[
            styles.label,
            isFocused ? styles.labelActive : styles.labelInactive,
          ]}
        >
          {route.name === 'Appointments' && compactLabels
            ? t('tab.visits', 'Visits')
            : config.labelKey
              ? t(config.labelKey, config.label)
              : config.label}
        </Text>
      </TouchableOpacity>
    );
  });

  const assistantOverlay = assistant ? (
    <View
      pointerEvents="box-none"
      style={[styles.assistantFloatWrap, { bottom: barHeight + 12 }]}
    >
      {assistant}
    </View>
  ) : null;

  if (!depthEnabled) {
    return (
      <View style={styles.rootWrap}>
        {assistantOverlay}
        <View
          onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)}
          style={[styles.bar, { paddingBottom: bottomInset }]}
        >
          {tabItems}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.rootWrap}>
      {assistantOverlay}
      <View
        onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)}
        style={[
          styles.floatingOuter,
          veryNarrow && styles.floatingOuterNarrow,
          { paddingBottom: Math.max(bottomInset, 10) },
        ]}
      >
        <View
          style={[
            styles.floatingBar,
            LAYER_STYLES.floatingTabBar,
            veryNarrow && styles.floatingBarNarrow,
          ]}
        >
          {tabItems}
        </View>
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) => StyleSheet.create({
  rootWrap: {
    position: 'relative',
    backgroundColor: COLORS.background,
    width: '100%',
  },
  assistantFloatWrap: {
    position: 'absolute',
    right: 14,
    zIndex: 20,
    alignItems: 'flex-end',
  },
  bar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    paddingTop: SPACING.sm,
    paddingHorizontal: SPACING.xs,
    width: '100%',
  },
  floatingOuter: {
    backgroundColor: COLORS.background,
    paddingHorizontal: 10,
    paddingTop: 4,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 1080,
  },
  floatingOuterNarrow: {
    paddingHorizontal: 6,
  },
  floatingBar: {
    width: '100%',
    flexDirection: 'row',
    paddingVertical: SPACING.xs + 2,
    paddingHorizontal: SPACING.xs,
  },
  floatingBarNarrow: {
    paddingHorizontal: 4,
  },
  wideTab: { flex: 1.06 },
  wideTabNarrow: { flex: 1.22 },
  medicineTab: { flex: 1.28 },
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
}));
