import {Entry} from '../../features/lifeline/Blood';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Activity,
  ArrowRight,
  BellRing,
  Building2,
  CalendarCheck,
  ChevronRight,
  ClipboardList,
  FileHeart,
  FileText,
  HeartPulse,
  Hospital,
  PackageCheck,
  Pill,
  QrCode,
  Search,
  ShieldAlert,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import {
  DoctorConsultationMockupCard,
  FamilyVaultMockupCard,
  PatientMockupCard,
  PharmacyMockupCard,
  WelcomeSplashHero,
} from '../../components/onboarding/OnboardingMockups';

const SLIDES = [
  {
    key: 'welcome',
    moduleTag: 'Welcome',
    title: null,
    subtitle:
      'Swipe to explore how we connect patients, families, doctors, and pharmacies in one place.',
    points: [],
  },
  {
    key: 'patient',
    moduleTag: 'Patient Module',
    title: 'Your Health, Organized',
    subtitle: 'Everything a patient needs daily—from emergency IDs to medicine alerts.',
    points: [
      { icon: UserCheck, text: 'Patient Profile & Medical History', tone: 'mint' },
      { icon: FileHeart, text: 'Personal Health Records & Digital Patient ID Card', tone: 'mint' },
      { icon: ShieldAlert, text: 'Blood Information & Emergency Card (instant critical info access)', tone: 'coral' },
      { icon: BellRing, text: 'Pillbox Notifications & Medicine Reminders', tone: 'lavender' },
      { icon: CalendarCheck, text: 'Appointments & Service Booking', tone: 'mint' },
    ],
  },
  {
    key: 'family',
    moduleTag: 'Caretaker & Family',
    title: 'Care Together',
    subtitle: 'Stay connected with parents and loved ones without missing a dose.',
    points: [
      { icon: Users, text: 'Family Vault: Manage multiple family members & authorized medical records', tone: 'mint' },
      { icon: BellRing, text: 'Track Medicine Schedules & Receive Missed-Dose Notifications', tone: 'coral' },
      { icon: Activity, text: 'Manage Family Appointments & Monitor Health Activities', tone: 'lavender' },
    ],
  },
  {
    key: 'doctor',
    moduleTag: 'Hospital & Doctor',
    title: 'Seamless Consultations',
    subtitle: 'Connect with verified specialists and share records securely in seconds.',
    points: [
      { icon: Hospital, text: 'Verified Doctor Profiles & Hospital Information', tone: 'mint' },
      { icon: Building2, text: 'Doctor Appointment Booking & Service Booking', tone: 'mint' },
      { icon: FileText, text: 'Consultation History & Digital Prescriptions', tone: 'lavender' },
      { icon: QrCode, text: 'QR Integration: Let authorized doctors securely access patient records via QR scan', tone: 'mint' },
    ],
  },
  {
    key: 'pharmacy',
    moduleTag: 'Pharmacy Module',
    title: 'Medicines Delivered',
    subtitle: 'Order prescriptions, track refills, and browse verified pharmacy stock.',
    points: [
      { icon: Search, text: 'Medicine Search, Availability & Medicine Booking', tone: 'mint' },
      { icon: Upload, text: 'Easy Prescription Upload & Refill Reminders', tone: 'lavender' },
      { icon: PackageCheck, text: 'Real-Time Pharmacy Inventory Management', tone: 'mint' },
    ],
  },
];

const useGetToneColors = createThemedStyles(({ ONBOARDING_COLORS }) => function getToneColors(tone) {
  if (tone === 'coral') {
    return { bg: ONBOARDING_COLORS.coralBg, fg: ONBOARDING_COLORS.coralText };
  }
  if (tone === 'lavender') {
    return { bg: ONBOARDING_COLORS.lavender, fg: ONBOARDING_COLORS.lavenderText };
  }
  return { bg: ONBOARDING_COLORS.mint, fg: ONBOARDING_COLORS.teal };
});

function renderSlideMockup(key, isActive, reduceMotion) {
  switch (key) {
    case 'welcome':
      return <WelcomeSplashHero isActive={isActive} reduceMotion={reduceMotion} />;
    case 'patient':
      return <PatientMockupCard />;
    case 'family':
      return <FamilyVaultMockupCard />;
    case 'doctor':
      return <DoctorConsultationMockupCard />;
    case 'pharmacy':
      return <PharmacyMockupCard />;
    default:
      return null;
  }
}

function SlideContent({ item, slideWidth, isActive, reduceMotion }) {
  const { ONBOARDING_COLORS } = useAppTheme();
  const styles = useStyles();
  const getToneColors = useGetToneColors();
  const [cardAnim] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  const [pointAnims] = useState(() =>
    Array.from({ length: 5 }, () => new Animated.Value(reduceMotion ? 1 : 0))
  );
  const [nudgeX] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!isActive) return undefined;

    if (reduceMotion) {
      cardAnim.setValue(1);
      pointAnims.forEach((v) => v.setValue(1));
      return undefined;
    }

    cardAnim.setValue(0);
    pointAnims.forEach((v) => v.setValue(0));

    const itemAnimations = item.points.map((_, idx) =>
      Animated.timing(pointAnims[idx], {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      })
    );

    const sequence = Animated.sequence([
      Animated.timing(cardAnim, {
        toValue: 1,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.stagger(65, itemAnimations),
    ]);
    sequence.start();

    let nudgeLoop = null;
    if (item.key === 'welcome') {
      nudgeLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(nudgeX, {
            toValue: 6,
            duration: 550,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: false,
          }),
          Animated.timing(nudgeX, {
            toValue: 0,
            duration: 550,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: false,
          }),
        ])
      );
      nudgeLoop.start();
    }

    return () => {
      sequence.stop();
      if (nudgeLoop) nudgeLoop.stop();
    };
  }, [isActive, reduceMotion, item.key, item.points, cardAnim, pointAnims, nudgeX]);

  const cardTranslateY = cardAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [14, 0],
  });

  return (
    <ScrollView
      style={{ width: slideWidth }}
      contentContainerStyle={styles.slideScroll}
      showsVerticalScrollIndicator={false}
      nestedScrollEnabled
    >
      {item.key !== 'welcome' ? (
        <View style={styles.moduleHeader}>
          <View style={styles.moduleBadge}>
            <Text style={styles.moduleBadgeText}>{item.moduleTag}</Text>
          </View>
          <Text style={styles.slideTitle}>{item.title}</Text>
          <Text style={styles.slideSubtitle}>{item.subtitle}</Text>
        </View>
      ) : null}

      <Animated.View
        style={[
          styles.mockupWrap,
          item.key !== 'welcome' && {
            opacity: cardAnim,
            transform: [{ translateY: cardTranslateY }],
          },
        ]}
      >
        {renderSlideMockup(item.key, isActive, reduceMotion)}
      </Animated.View>

      {item.key === 'welcome' ? (
        <View style={styles.welcomeCopy}>
          <Text style={styles.welcomeSubtext}>{item.subtitle}</Text>
          <View style={styles.highlightsGrid}>
            {[
              { icon: Pill, label: 'Patients' },
              { icon: Users, label: 'Families' },
              { icon: ClipboardList, label: 'Doctors' },
              { icon: PackageCheck, label: 'Pharmacies' },
            ].map((pill) => {
              const Icon = pill.icon;
              return (
                <View key={pill.label} style={styles.ecosystemChip}>
                  <Icon size={14} color={ONBOARDING_COLORS.teal} />
                  <Text style={styles.ecosystemText}>{pill.label}</Text>
                </View>
              );
            })}
          </View>
          <View style={styles.swipeHintRow}>
            <Text style={styles.swipeHintText}>Swipe to explore</Text>
            <Animated.View style={{ transform: [{ translateX: nudgeX }] }}>
              <ChevronRight size={16} color={ONBOARDING_COLORS.teal} />
            </Animated.View>
          </View>
        </View>
      ) : (
        <View style={styles.pointsCard}>
          {item.points.map((pt, idx) => {
            const Icon = pt.icon;
            const palette = getToneColors(pt.tone);
            const animVal = pointAnims[idx] || cardAnim;
            const translateY = animVal.interpolate({
              inputRange: [0, 1],
              outputRange: [10, 0],
            });
            return (
              <Animated.View
                key={pt.text}
                style={[
                  styles.pointRow,
                  idx < item.points.length - 1 && styles.pointRowBorder,
                  {
                    opacity: animVal,
                    transform: [{ translateY }],
                  },
                ]}
              >
                <View style={[styles.pointIconBox, { backgroundColor: palette.bg }]}>
                  <Icon size={16} color={palette.fg} />
                </View>
                <Text style={styles.pointText}>{pt.text}</Text>
              </Animated.View>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

export default function FeaturesIntroScreen({ navigation }) {
  const { COLORS, ONBOARDING_COLORS } = useAppTheme();
  const styles = useStyles();
  const { width: windowWidth } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const isDesktopFrame = windowWidth >= 460;
  const frameWidth = useMemo(
    () => (isDesktopFrame ? Math.min(420, windowWidth - 32) : windowWidth),
    [isDesktopFrame, windowWidth]
  );

  const listRef = useRef(null);
  const [scrollX] = useState(() => new Animated.Value(0));
  const [index, setIndex] = useState(0);

  const isLast = index === SLIDES.length - 1;

  const scrollToSlide = (targetIdx) => {
    const clamped = Math.max(0, Math.min(SLIDES.length - 1, targetIdx));
    setIndex(clamped);
    listRef.current?.scrollToOffset({
      offset: clamped * frameWidth,
      animated: !reduceMotion,
    });
  };

  const handleScroll = Animated.event(
    [{ nativeEvent: { contentOffset: { x: scrollX } } }],
    {
      useNativeDriver: false,
      listener: (event) => {
        const offsetX = event?.nativeEvent?.contentOffset?.x ?? 0;
        const nextIdx = Math.round(offsetX / Math.max(1, frameWidth));
        if (nextIdx >= 0 && nextIdx < SLIDES.length) {
          setIndex((prev) => (prev === nextIdx ? prev : nextIdx));
        }
      },
    }
  );

  const handleScrollEnd = (event) => {
    const offsetX = event?.nativeEvent?.contentOffset?.x ?? 0;
    const nextIdx = Math.round(offsetX / Math.max(1, frameWidth));
    if (nextIdx >= 0 && nextIdx < SLIDES.length && nextIdx !== index) {
      setIndex(nextIdx);
    }
  };

  const goToLogin = () => navigation.navigate('Login');
  const goToGetStarted = () => navigation.navigate('SignUp');

  return (
    <SafeAreaView
      style={[styles.viewportBg, isDesktopFrame && styles.viewportDesktop]}
      edges={['top', 'bottom']}
    >
      <View
        style={[
          styles.frame,
          { width: frameWidth },
          isDesktopFrame && styles.frameDesktop,
        ]}
      >
        <Entry navigation={navigation} guest />
        {/* Top Brand Bar & Skip Action */}
        <View style={styles.topBar}>
          <View style={styles.brandRow}>
            <View style={styles.brandMark}>
              <HeartPulse size={17} color={COLORS.textInverse} />
            </View>
            <Text style={styles.brandText}>HealthMate</Text>
          </View>

          {!isLast ? (
            <TouchableOpacity
              onPress={goToLogin}
              accessibilityRole="button"
              accessibilityLabel="Skip onboarding to log in"
              style={styles.skipPill}
            >
              <Text style={styles.skipPillText}>Skip</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.stepPill}>
              <Text style={styles.stepPillText}>5 / 5</Text>
            </View>
          )}
        </View>

        {/* Horizontal Swipeable 5-Screen Carousel */}
        <FlatList
          ref={listRef}
          data={SLIDES}
          keyExtractor={(item) => item.key}
          horizontal
          pagingEnabled
          bounces={false}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={handleScroll}
          onMomentumScrollEnd={handleScrollEnd}
          onScrollEndDrag={handleScrollEnd}
          getItemLayout={(_, itemIndex) => ({
            length: frameWidth,
            offset: frameWidth * itemIndex,
            index: itemIndex,
          })}
          renderItem={({ item, index: itemIndex }) => (
            <SlideContent
              item={item}
              slideWidth={frameWidth}
              isActive={itemIndex === index}
              reduceMotion={reduceMotion}
            />
          )}
        />

        {/* Animated Clickable Pagination Dots */}
        <View style={styles.dotsRow}>
          {SLIDES.map((slide, dotIndex) => {
            const inputRange = [
              (dotIndex - 1) * frameWidth,
              dotIndex * frameWidth,
              (dotIndex + 1) * frameWidth,
            ];
            const dotWidth = scrollX.interpolate({
              inputRange,
              outputRange: [8, 26, 8],
              extrapolate: 'clamp',
            });
            const dotColor = scrollX.interpolate({
              inputRange,
              outputRange: [COLORS.switchInactiveTrack, ONBOARDING_COLORS.teal, COLORS.switchInactiveTrack],
              extrapolate: 'clamp',
            });

            return (
              <TouchableOpacity
                key={slide.key}
                onPress={() => scrollToSlide(dotIndex)}
                accessibilityRole="button"
                accessibilityLabel={`Go to onboarding screen ${dotIndex + 1} of ${SLIDES.length}`}
                hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
              >
                <Animated.View
                  style={[
                    styles.dot,
                    {
                      width: dotWidth,
                      backgroundColor: dotColor,
                    },
                  ]}
                />
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Bottom CTA Footer */}
        <View style={styles.footer}>
          {isLast ? (
            <View style={styles.finalCtaStack}>
              <TouchableOpacity
                activeOpacity={0.88}
                onPress={goToGetStarted}
                accessibilityRole="button"
                accessibilityLabel="Get Started"
                style={styles.getStartedBtn}
              >
                <Text style={styles.getStartedText}>Get Started</Text>
                <ArrowRight size={18} color={COLORS.textInverse} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={goToLogin}
                accessibilityRole="button"
                accessibilityLabel="Log In to existing account"
                style={styles.loginLinkBtn}
              >
                <Text style={styles.loginLinkMuted}>
                  Already have an account?{' '}
                  <Text style={styles.loginLinkStrong}>Log In</Text>
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.navFooterRow}>
              <TouchableOpacity
                onPress={goToLogin}
                accessibilityRole="button"
                style={styles.footerGhostBtn}
              >
                <Text style={styles.footerGhostText}>Log In</Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.88}
                onPress={() => scrollToSlide(index + 1)}
                accessibilityRole="button"
                accessibilityLabel="Next onboarding screen"
                style={styles.nextBtn}
              >
                <Text style={styles.nextBtnText}>Next</Text>
                <ArrowRight size={17} color={COLORS.textInverse} />
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS, ONBOARDING_COLORS }) => StyleSheet.create({
  viewportBg: {
    flex: 1,
    backgroundColor: ONBOARDING_COLORS.canvas,
  },
  viewportDesktop: {
    backgroundColor: COLORS.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: SPACING.md,
  },
  frame: {
    flex: 1,
    backgroundColor: ONBOARDING_COLORS.canvas,
  },
  frameDesktop: {
    maxHeight: 840,
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.elevated,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  brandMark: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.primaryFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandText: {
    fontSize: 18,
    fontWeight: '800',
    color: ONBOARDING_COLORS.teal,
    letterSpacing: -0.3,
  },
  skipPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: ONBOARDING_COLORS.mint,
  },
  skipPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: ONBOARDING_COLORS.teal,
  },
  stepPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: ONBOARDING_COLORS.mint,
  },
  stepPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: ONBOARDING_COLORS.teal,
  },
  slideScroll: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.md,
    gap: SPACING.md,
  },
  moduleHeader: {
    gap: 6,
  },
  moduleBadge: {
    alignSelf: 'flex-start',
    backgroundColor: ONBOARDING_COLORS.mint,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  moduleBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: ONBOARDING_COLORS.teal,
  },
  slideTitle: {
    fontSize: 23,
    fontWeight: '800',
    color: ONBOARDING_COLORS.ink,
    letterSpacing: -0.4,
    lineHeight: 28,
  },
  slideSubtitle: {
    fontSize: 13.5,
    color: ONBOARDING_COLORS.muted,
    lineHeight: 19,
  },
  mockupWrap: {
    width: '100%',
  },
  welcomeCopy: {
    backgroundColor: ONBOARDING_COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: ONBOARDING_COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.md,
    ...SHADOWS.card,
  },
  welcomeSubtext: {
    fontSize: 15,
    fontWeight: '500',
    color: ONBOARDING_COLORS.ink,
    lineHeight: 22,
  },
  highlightsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  ecosystemChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: ONBOARDING_COLORS.mint,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  ecosystemText: {
    fontSize: 12,
    fontWeight: '700',
    color: ONBOARDING_COLORS.teal,
  },
  swipeHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingTop: 2,
  },
  swipeHintText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: ONBOARDING_COLORS.teal,
  },
  pointsCard: {
    backgroundColor: ONBOARDING_COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: ONBOARDING_COLORS.border,
    paddingHorizontal: SPACING.md + 2,
    paddingVertical: SPACING.xs,
    ...SHADOWS.subtle,
  },
  pointRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
  },
  pointRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderMuted,
  },
  pointIconBox: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  pointText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '600',
    color: ONBOARDING_COLORS.ink,
    lineHeight: 18.5,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingVertical: SPACING.sm + 2,
  },
  dot: {
    height: 8,
    borderRadius: 4,
  },
  footer: {
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.lg,
    paddingTop: SPACING.xs,
  },
  navFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  footerGhostBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: ONBOARDING_COLORS.border,
    backgroundColor: ONBOARDING_COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerGhostText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: ONBOARDING_COLORS.muted,
  },
  nextBtn: {
    flex: 1.6,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: COLORS.primaryFill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...SHADOWS.card,
  },
  nextBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
  finalCtaStack: {
    gap: SPACING.sm,
    alignItems: 'center',
  },
  getStartedBtn: {
    width: '100%',
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: COLORS.primaryFill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...SHADOWS.card,
  },
  getStartedText: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textInverse,
  },
  loginLinkBtn: {
    paddingVertical: 6,
  },
  loginLinkMuted: {
    fontSize: 13.5,
    color: ONBOARDING_COLORS.muted,
  },
  loginLinkStrong: {
    fontWeight: '700',
    color: ONBOARDING_COLORS.teal,
  },
}));
