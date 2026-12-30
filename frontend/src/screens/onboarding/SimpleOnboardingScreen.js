import {Entry} from '../../features/lifeline/Blood';
import React, { useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BarChart3, BellRing, Pill } from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { useAppData } from '../../hooks/useAppData';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { STORAGE_KEYS, storageService } from '../../services/storageService';
import PrimaryButton from '../../components/common/PrimaryButton';

const SLIDE_DEFINITIONS = [
  {
    key: 'schedule',
    title: 'Medicine & Schedule Management',
    description:
      'Easily add prescriptions, organize daily dosages, and manage before/after food instructions in one place.',
    Icon: Pill,
    tone: 'primary',
  },
  {
    key: 'reminders',
    title: 'Smart Timely Reminders',
    description:
      'Receive reliable on-device alerts at your scheduled times so you never miss a dose.',
    Icon: BellRing,
    tone: 'secondary',
  },
  {
    key: 'adherence',
    title: 'Adherence & Health Tracking',
    description:
      'Log taken or skipped doses, track your daily progress, and manage appointments and records.',
    Icon: BarChart3,
    tone: 'primary',
  },
];

export default function SimpleOnboardingScreen({ navigation }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const { session } = useAppData();
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();

  const slides = React.useMemo(
    () =>
      SLIDE_DEFINITIONS.map((slide) => ({
        ...slide,
        accentBg: slide.tone === 'secondary' ? COLORS.secondaryLight : COLORS.primaryLight,
        accentColor: slide.tone === 'secondary' ? COLORS.secondaryDark : COLORS.primary,
      })),
    [COLORS]
  );

  const listRef = useRef(null);
  const [scrollX] = useState(() => new Animated.Value(0));
  const [activeIndex, setActiveIndex] = useState(0);

  const isLastSlide = activeIndex === slides.length - 1;

  const completeOnboarding = async () => {
    await storageService.setItem(STORAGE_KEYS.HAS_COMPLETED_ONBOARDING, true);
    const nextRoute = session?.signedIn ? 'MainTabs' : 'FeaturesIntro';
    navigation.replace(nextRoute);
  };

  const handleNext = () => {
    if (isLastSlide) {
      completeOnboarding();
      return;
    }
    const nextIdx = activeIndex + 1;
    listRef.current?.scrollToIndex({ index: nextIdx, animated: !reduceMotion });
    setActiveIndex(nextIdx);
  };

  const handleMomentumEnd = (event) => {
    const offsetX = event.nativeEvent.contentOffset.x;
    const nextIdx = Math.round(offsetX / Math.max(width, 1));
    if (nextIdx >= 0 && nextIdx < slides.length) {
      setActiveIndex(nextIdx);
    }
  };

  const renderSlide = ({ item, index }) => {
    const Icon = item.Icon;
    const inputRange = [
      (index - 1) * width,
      index * width,
      (index + 1) * width,
    ];

    const opacity = reduceMotion
      ? 1
      : scrollX.interpolate({
          inputRange,
          outputRange: [0.35, 1, 0.35],
          extrapolate: 'clamp',
        });

    const scale = reduceMotion
      ? 1
      : scrollX.interpolate({
          inputRange,
          outputRange: [0.9, 1, 0.9],
          extrapolate: 'clamp',
        });

    const translateY = reduceMotion
      ? 0
      : scrollX.interpolate({
          inputRange,
          outputRange: [18, 0, 18],
          extrapolate: 'clamp',
        });

    return (
      <View style={[styles.slide, { width }]}>
        <Animated.View
          style={[
            styles.slideContent,
            { opacity, transform: [{ scale }, { translateY }] },
          ]}
        >
          <View style={[styles.iconCircle, { backgroundColor: item.accentBg }]}>
            <Icon size={56} color={item.accentColor} />
          </View>
          <Text style={styles.slideTitle}>{item.title}</Text>
          <Text style={styles.slideDescription}>{item.description}</Text>
        </Animated.View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <Entry navigation={navigation} guest />
      {/* Top Bar with Skip on Slides 1 & 2 */}
      <View style={styles.topBar}>
        <Text style={styles.brandLabel}>HealthMate</Text>
        {!isLastSlide ? (
          <TouchableOpacity
            onPress={completeOnboarding}
            accessibilityRole="button"
            accessibilityLabel="Skip onboarding"
            style={styles.skipBtn}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.skipText}>Skip</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.skipPlaceholder} />
        )}
      </View>

      {/* 3-Swipe Horizontal Pager */}
      <FlatList
        ref={listRef}
        data={slides}
        keyExtractor={(item) => item.key}
        renderItem={renderSlide}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        onMomentumScrollEnd={handleMomentumEnd}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { x: scrollX } } }],
          { useNativeDriver: false }
        )}
        scrollEventThrottle={16}
        getItemLayout={(_, index) => ({
          length: width,
          offset: width * index,
          index,
        })}
      />

      {/* Bottom Pagination Dots & Primary Button */}
      <View style={styles.footer}>
        <View style={styles.dotsRow}>
          {slides.map((slide, idx) => {
            const inputRange = [
              (idx - 1) * width,
              idx * width,
              (idx + 1) * width,
            ];
            const dotWidth = reduceMotion
              ? idx === activeIndex
                ? 24
                : 8
              : scrollX.interpolate({
                  inputRange,
                  outputRange: [8, 24, 8],
                  extrapolate: 'clamp',
                });
            const dotColor =
              idx === activeIndex ? COLORS.primary : COLORS.border;

            return (
              <Animated.View
                key={slide.key}
                style={[
                  styles.dot,
                  { width: dotWidth, backgroundColor: dotColor },
                ]}
              />
            );
          })}
        </View>

        <PrimaryButton
          title={isLastSlide ? 'Get Started' : 'Next'}
          onPress={handleNext}
          style={styles.ctaBtn}
        />
      </View>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS, TYPOGRAPHY }) => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  brandLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.primary,
  },
  skipBtn: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primaryLight,
  },
  skipText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  skipPlaceholder: {
    height: 30,
  },
  slide: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xxl,
  },
  slideContent: {
    alignItems: 'center',
    maxWidth: 360,
  },
  iconCircle: {
    width: 132,
    height: 132,
    borderRadius: 66,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xxl,
    ...SHADOWS.card,
  },
  slideTitle: {
    ...TYPOGRAPHY.h1,
    fontSize: 22,
    textAlign: 'center',
    marginBottom: SPACING.md,
  },
  slideDescription: {
    ...TYPOGRAPHY.bodyLarge,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
  },
  footer: {
    paddingHorizontal: SPACING.xxl,
    paddingBottom: SPACING.xxl,
    gap: SPACING.xl,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
  ctaBtn: {
    width: '100%',
  },
}));
