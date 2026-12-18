import React, { useEffect, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ChevronDown,
  Pill,
  QrCode,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { DASHBOARD_HERO_DOCTOR } from '../../utils/doctorMedia';
import DoctorAvatar from '../appointments/DoctorAvatar';

/**
 * Screen 1: Animated Welcome Splash hero.
 * A friendly doctor peeks out from the right edge with a spring bounce and waves,
 * followed by the speech bubble headline animating in.
 */
export function WelcomeSplashHero({ isActive, reduceMotion }) {
  const { ONBOARDING_COLORS } = useAppTheme();
  const styles = useStyles();
  const [peekX] = useState(() => new Animated.Value(reduceMotion ? 0 : 170));
  const [waveRot] = useState(() => new Animated.Value(0));
  const [bubbleOpacity] = useState(() => new Animated.Value(reduceMotion ? 1 : 0));
  const [bubbleLift] = useState(() => new Animated.Value(reduceMotion ? 0 : 12));

  useEffect(() => {
    if (!isActive) return undefined;

    if (reduceMotion) {
      peekX.setValue(0);
      waveRot.setValue(0);
      bubbleOpacity.setValue(1);
      bubbleLift.setValue(0);
      return undefined;
    }

    peekX.setValue(170);
    waveRot.setValue(0);
    bubbleOpacity.setValue(0);
    bubbleLift.setValue(12);

    const entrance = Animated.sequence([
      Animated.spring(peekX, {
        toValue: 0,
        tension: 52,
        friction: 7,
        useNativeDriver: false,
      }),
      Animated.parallel([
        Animated.timing(bubbleOpacity, {
          toValue: 1,
          duration: 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(bubbleLift, {
          toValue: 0,
          duration: 320,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
      ]),
    ]);

    const waveLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(waveRot, {
          toValue: 1,
          duration: 280,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
        Animated.timing(waveRot, {
          toValue: -1,
          duration: 280,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
        Animated.timing(waveRot, {
          toValue: 1,
          duration: 260,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
        Animated.timing(waveRot, {
          toValue: 0,
          duration: 260,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: false,
        }),
        Animated.delay(1400),
      ])
    );

    entrance.start(() => {
      waveLoop.start();
    });

    return () => {
      entrance.stop();
      waveLoop.stop();
    };
  }, [isActive, reduceMotion, peekX, waveRot, bubbleOpacity, bubbleLift]);

  const handAngle = waveRot.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-14deg', '18deg'],
  });

  return (
    <View style={styles.splashStage}>
      {/* Speech Bubble floating top-left */}
      <Animated.View
        style={[
          styles.speechBubble,
          {
            opacity: bubbleOpacity,
            transform: [{ translateY: bubbleLift }],
          },
        ]}
      >
        <View style={styles.speechBadgeRow}>
          <Sparkles size={13} color={ONBOARDING_COLORS.teal} />
          <Text style={styles.speechKicker}>ALL-IN-ONE CARE</Text>
        </View>
        <Text style={styles.speechTitle}>
          Welcome to HealthMate — Your complete healthcare companion.
        </Text>
        <View style={styles.speechTail} />
      </Animated.View>

      {/* Right-Edge Doctor Peek Character + Waving Hand */}
      <Animated.View
        style={[
          styles.peekWrapper,
          {
            transform: [{ translateX: peekX }],
          },
        ]}
      >
        <View style={styles.peekBackdropCircle} />
        <View style={styles.peekPillCard}>
          <View style={styles.peekAvatarFrame}>
            <Image
              source={DASHBOARD_HERO_DOCTOR}
              style={styles.peekDoctorImg}
              resizeMode="cover"
              accessibilityLabel="Smiling HealthMate doctor greeting you"
            />
          </View>
          <View style={styles.peekMeta}>
            <Text style={styles.peekRole}>Dr. Care Team</Text>
            <Text style={styles.peekStatus}>Always here for you</Text>
          </View>
        </View>

        {/* Waving Hand SVG */}
        <Animated.View
          style={[
            styles.waveHandWrap,
            {
              transform: [{ rotate: handAngle }],
            },
          ]}
        >
          <Svg width={38} height={38} viewBox="0 0 38 38">
            <Circle cx="19" cy="19" r="18" fill={ONBOARDING_COLORS.mint} stroke="#FFFFFF" strokeWidth="2" />
            <Path
              d="M14 20 V11.5 C14 10.6 15.4 10.6 15.4 11.5 V17.5 M16.6 17.5 V9.5 C16.6 8.5 18.2 8.5 18.2 9.5 V17.5 M19.4 17.5 V10 C19.4 9 21 9 21 10 V18 M22.2 18.5 V12.5 C22.2 11.6 23.8 11.6 23.8 12.5 V21.5 C23.8 25.5 21.2 28 17.6 28 C14.6 28 12.4 25.8 11.4 22.8 L10.3 19.6 C9.9 18.6 11.2 17.8 12 18.6 L14 20.5"
              fill="#F7C7A3"
              stroke={ONBOARDING_COLORS.teal}
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/**
 * Screen 2: Patient Module Digital ID & Emergency Card preview + Pillbox notification.
 */
export function PatientMockupCard() {
  const { ONBOARDING_COLORS } = useAppTheme();
  const styles = useStyles();
  return (
    <View style={styles.mockupCard}>
      <View style={styles.mockupTopRow}>
        <View style={styles.mintPill}>
          <ShieldCheck size={13} color={ONBOARDING_COLORS.teal} />
          <Text style={styles.mintPillText}>Digital Patient ID</Text>
        </View>
        <View style={styles.coralPill}>
          <Text style={styles.coralPillText}>Blood: O+</Text>
        </View>
      </View>

      <View style={styles.idBodyRow}>
        <View style={styles.idMeta}>
          <Text style={styles.mockupName}>Eleanor Vance</Text>
          <Text style={styles.mockupSub}>Emergency Card • ID #HM-8412</Text>
          <View style={styles.tagRow}>
            <View style={styles.softTag}>
              <Text style={styles.softTagText}>Penicillin Allergy</Text>
            </View>
            <View style={styles.softTag}>
              <Text style={styles.softTagText}>Diabetes</Text>
            </View>
          </View>
        </View>

        <View style={styles.qrTile}>
          <QrCode size={32} color={ONBOARDING_COLORS.teal} />
          <Text style={styles.qrLabel}>Scan ID</Text>
        </View>
      </View>

      <View style={styles.lavenderBanner}>
        <View style={styles.lavenderIcon}>
          <Pill size={16} color={ONBOARDING_COLORS.lavenderText} />
        </View>
        <View style={styles.bannerBody}>
          <Text style={styles.lavenderTitle}>Pillbox Notification</Text>
          <Text style={styles.lavenderSub}>Lisinopril 10 mg • Due at 8:00 AM</Text>
        </View>
        <View style={styles.tealMiniChip}>
          <Text style={styles.tealMiniText}>Take</Text>
        </View>
      </View>
    </View>
  );
}

/**
 * Screen 3: Family Vault dashboard snippet with switcher, Daily Check-in & Missed-Dose alert.
 */
export function FamilyVaultMockupCard() {
  const { ONBOARDING_COLORS } = useAppTheme();
  const styles = useStyles();
  return (
    <View style={styles.mockupCard}>
      <View style={styles.mockupTopRow}>
        <View style={styles.mintPill}>
          <Users size={13} color={ONBOARDING_COLORS.teal} />
          <Text style={styles.mintPillText}>Family Vault</Text>
        </View>
        <View style={styles.switcherChip}>
          <Text style={styles.switcherText}>Mom (Eleanor)</Text>
          <ChevronDown size={13} color={ONBOARDING_COLORS.ink} />
        </View>
      </View>

      <View style={styles.checkInRow}>
        <CheckCircle2 size={18} color={ONBOARDING_COLORS.teal} />
        <View style={styles.bannerBody}>
          <Text style={styles.checkInTitle}>Daily Check-in</Text>
          <Text style={styles.mockupSub}>3 of 4 morning doses confirmed</Text>
        </View>
        <Text style={styles.checkPct}>75%</Text>
      </View>

      <View style={styles.coralAlertBanner}>
        <View style={styles.coralIconBox}>
          <AlertTriangle size={16} color={ONBOARDING_COLORS.coralText} />
        </View>
        <View style={styles.bannerBody}>
          <Text style={styles.coralAlertTitle}>1 Missed-Dose Notification</Text>
          <Text style={styles.coralAlertSub}>Glimepiride 2 mg • Caretaker alerted</Text>
        </View>
        <BellRing size={15} color={ONBOARDING_COLORS.coralText} />
      </View>
    </View>
  );
}

/**
 * Screen 4: Hospital & Doctor Module card + QR Integration badge.
 */
export function DoctorConsultationMockupCard() {
  const { ONBOARDING_COLORS } = useAppTheme();
  const styles = useStyles();
  return (
    <View style={styles.mockupCard}>
      <View style={styles.mockupTopRow}>
        <View style={styles.mintPill}>
          <QrCode size={13} color={ONBOARDING_COLORS.teal} />
          <Text style={styles.mintPillText}>QR Integration</Text>
        </View>
        <View style={styles.verifiedPill}>
          <Text style={styles.verifiedText}>Verified Doctor</Text>
        </View>
      </View>

      <View style={styles.doctorRow}>
        <DoctorAvatar
          doctorId="doc_marcus_patel"
          name="Dr. Marcus Patel"
          size={50}
          borderColor={ONBOARDING_COLORS.mintBorder}
        />
        <View style={styles.bannerBody}>
          <Text style={styles.mockupName}>Dr. Marcus Patel</Text>
          <Text style={styles.mockupSub}>Cardiologist • HeartCare Clinic</Text>
          <Text style={styles.ratingLine}>4.8 ★ (312 reviews) • 19 yrs exp.</Text>
        </View>
      </View>

      <View style={styles.bookingRow}>
        <View style={styles.slotChip}>
          <Text style={styles.slotText}>Today • 10:30 AM</Text>
        </View>
        <View style={styles.tealActionPill}>
          <Text style={styles.tealActionText}>Book Consult</Text>
        </View>
      </View>
    </View>
  );
}

/**
 * Screen 5: Pharmacy Module card with Medicine search, categories, Rx Upload & Refill Reminder.
 */
export function PharmacyMockupCard() {
  const { COLORS, ONBOARDING_COLORS } = useAppTheme();
  const styles = useStyles();
  return (
    <View style={styles.mockupCard}>
      <View style={styles.mockupTopRow}>
        <View style={styles.lavenderPill}>
          <BellRing size={12} color={ONBOARDING_COLORS.lavenderText} />
          <Text style={styles.lavenderPillText}>Refill Reminder</Text>
        </View>
        <View style={styles.mintPill}>
          <Text style={styles.mintPillText}>In Stock</Text>
        </View>
      </View>

      <View style={styles.searchPreview}>
        <Search size={14} color={ONBOARDING_COLORS.subtle} />
        <Text style={styles.searchPlaceholder}>Search medicines, prescriptions...</Text>
      </View>

      <View style={styles.catRow}>
        {['Diabetes', 'Heart Care', 'Vitamins'].map((cat) => (
          <View key={cat} style={styles.catChip}>
            <Text style={styles.catText}>{cat}</Text>
          </View>
        ))}
      </View>

      <View style={styles.rxUploadRow}>
        <View style={styles.bannerBody}>
          <Text style={styles.mockupName}>Prescription Refill Ready</Text>
          <Text style={styles.mockupSub}>Lisinopril 10 mg • 30 tablets</Text>
        </View>
        <View style={styles.tealActionPill}>
          <Upload size={12} color={COLORS.textInverse} />
          <Text style={styles.tealActionText}>Upload Rx</Text>
        </View>
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS, ONBOARDING_COLORS }) => StyleSheet.create({
  splashStage: {
    width: '100%',
    minHeight: 224,
    justifyContent: 'space-between',
    paddingVertical: SPACING.xs,
    position: 'relative',
  },
  speechBubble: {
    backgroundColor: ONBOARDING_COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: ONBOARDING_COLORS.mintBorder,
    padding: SPACING.md + 2,
    marginRight: 28,
    position: 'relative',
    ...SHADOWS.card,
  },
  speechBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 4,
  },
  speechKicker: {
    fontSize: 10,
    fontWeight: '800',
    color: ONBOARDING_COLORS.teal,
    letterSpacing: 0.7,
  },
  speechTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: ONBOARDING_COLORS.ink,
    lineHeight: 22,
  },
  speechTail: {
    position: 'absolute',
    bottom: -7,
    right: 36,
    width: 14,
    height: 14,
    backgroundColor: ONBOARDING_COLORS.surface,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: ONBOARDING_COLORS.mintBorder,
    transform: [{ rotate: '45deg' }],
  },
  peekWrapper: {
    alignSelf: 'flex-end',
    marginTop: SPACING.md,
    marginRight: -18,
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  peekBackdropCircle: {
    position: 'absolute',
    right: 12,
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: ONBOARDING_COLORS.mint,
    opacity: 0.8,
  },
  peekPillCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ONBOARDING_COLORS.surface,
    borderTopLeftRadius: 999,
    borderBottomLeftRadius: 999,
    borderTopRightRadius: 16,
    borderBottomRightRadius: 16,
    paddingVertical: 8,
    paddingLeft: 8,
    paddingRight: 26,
    borderWidth: 1.5,
    borderColor: ONBOARDING_COLORS.mintBorder,
    ...SHADOWS.elevated,
  },
  peekAvatarFrame: {
    width: 78,
    height: 78,
    borderRadius: 39,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 2,
    borderColor: COLORS.mintBorder,
    overflow: 'hidden',
  },
  peekDoctorImg: {
    width: 74,
    height: 74,
    borderRadius: 37,
  },
  peekMeta: {
    paddingRight: 4,
  },
  peekRole: {
    fontSize: 14,
    fontWeight: '700',
    color: ONBOARDING_COLORS.ink,
  },
  peekStatus: {
    fontSize: 12,
    fontWeight: '600',
    color: ONBOARDING_COLORS.teal,
    marginTop: 2,
  },
  waveHandWrap: {
    position: 'absolute',
    left: -20,
    top: -10,
  },
  mockupCard: {
    width: '100%',
    backgroundColor: ONBOARDING_COLORS.surface,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: ONBOARDING_COLORS.border,
    padding: SPACING.md + 2,
    gap: SPACING.sm + 2,
    ...SHADOWS.card,
  },
  mockupTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  mintPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: ONBOARDING_COLORS.mint,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  mintPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: ONBOARDING_COLORS.teal,
  },
  coralPill: {
    backgroundColor: ONBOARDING_COLORS.coralBg,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  coralPillText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: ONBOARDING_COLORS.coralText,
  },
  lavenderPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: ONBOARDING_COLORS.lavender,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  lavenderPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: ONBOARDING_COLORS.lavenderText,
  },
  idBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  idMeta: {
    flex: 1,
  },
  mockupName: {
    fontSize: 15,
    fontWeight: '700',
    color: ONBOARDING_COLORS.ink,
  },
  mockupSub: {
    fontSize: 12,
    color: ONBOARDING_COLORS.muted,
    marginTop: 2,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  softTag: {
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.xs,
  },
  softTagText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: ONBOARDING_COLORS.muted,
  },
  qrTile: {
    width: 62,
    height: 62,
    borderRadius: 14,
    backgroundColor: ONBOARDING_COLORS.mint,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: ONBOARDING_COLORS.mintBorder,
  },
  qrLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    color: ONBOARDING_COLORS.teal,
    marginTop: 2,
  },
  lavenderBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ONBOARDING_COLORS.lavender,
    borderRadius: 14,
    padding: 10,
  },
  lavenderIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerBody: {
    flex: 1,
  },
  lavenderTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: ONBOARDING_COLORS.lavenderText,
  },
  lavenderSub: {
    fontSize: 11.5,
    color: COLORS.textPrimary,
    marginTop: 1,
  },
  tealMiniChip: {
    backgroundColor: COLORS.primaryFill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  tealMiniText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
  switcherChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: ONBOARDING_COLORS.border,
  },
  switcherText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: ONBOARDING_COLORS.ink,
  },
  checkInRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ONBOARDING_COLORS.mint,
    borderRadius: 14,
    padding: 10,
  },
  checkInTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: ONBOARDING_COLORS.tealDark,
  },
  checkPct: {
    fontSize: 14,
    fontWeight: '800',
    color: ONBOARDING_COLORS.teal,
  },
  coralAlertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ONBOARDING_COLORS.coralBg,
    borderRadius: 14,
    padding: 10,
  },
  coralIconBox: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coralAlertTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: ONBOARDING_COLORS.coralText,
  },
  coralAlertSub: {
    fontSize: 11,
    color: COLORS.danger,
    marginTop: 1,
  },
  verifiedPill: {
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  verifiedText: {
    fontSize: 11,
    fontWeight: '600',
    color: ONBOARDING_COLORS.muted,
  },
  doctorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  ratingLine: {
    fontSize: 11.5,
    fontWeight: '600',
    color: ONBOARDING_COLORS.teal,
    marginTop: 2,
  },
  bookingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderMuted,
  },
  slotChip: {
    backgroundColor: ONBOARDING_COLORS.mint,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  slotText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: ONBOARDING_COLORS.teal,
  },
  tealActionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryFill,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  tealActionText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
  searchPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.full,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  searchPlaceholder: {
    fontSize: 12,
    color: ONBOARDING_COLORS.subtle,
  },
  catRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  catChip: {
    backgroundColor: ONBOARDING_COLORS.mint,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  catText: {
    fontSize: 11,
    fontWeight: '600',
    color: ONBOARDING_COLORS.teal,
  },
  rxUploadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderMuted,
  },
}));
