import { createContext, useContext } from 'react';
import { daylight, night } from './palettes';
import { Platform } from 'react-native';
import { isVisualDepthEnabled } from './featureFlags';

/**
 * MediConnect Clinical Editorial + Modern Minimalism Design System
 */
export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

export const RADIUS = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  full: 999,
};

export const ICON_SIZES = {
  xs: 14,
  sm: 16,
  md: 20,
  lg: 22,
  xl: 26,
};

function buildTheme(COLORS, dark, largeText = false) {
  const scale = (value) => (largeText ? Math.round(value * 1.14) : value);
  const TYPOGRAPHY = {
    greeting: {
      fontSize: scale(22),
      fontWeight: '700',
      color: COLORS.textPrimary,
      letterSpacing: -0.3,
      lineHeight: scale(28),
    },
    h1: {
      fontSize: scale(20),
      fontWeight: '700',
      color: COLORS.textPrimary,
      letterSpacing: -0.2,
      lineHeight: scale(26),
    },
    h2: {
      fontSize: scale(17),
      fontWeight: '700',
      color: COLORS.textPrimary,
      letterSpacing: -0.1,
      lineHeight: scale(23),
    },
    h3: {
      fontSize: scale(15),
      fontWeight: '600',
      color: COLORS.textPrimary,
      lineHeight: scale(21),
    },
    bodyLarge: {
      fontSize: scale(16),
      fontWeight: '400',
      color: COLORS.textPrimary,
      lineHeight: scale(23),
    },
    body: {
      fontSize: scale(14),
      fontWeight: '400',
      color: COLORS.textSecondary,
      lineHeight: scale(20),
    },
    bodyMedium: {
      fontSize: scale(14),
      fontWeight: '600',
      color: COLORS.textPrimary,
      lineHeight: scale(20),
    },
    caption: {
      fontSize: scale(12),
      fontWeight: '500',
      color: COLORS.textMuted,
      lineHeight: scale(16),
    },
    overline: {
      fontSize: scale(11),
      fontWeight: '700',
      color: COLORS.textMuted,
      letterSpacing: 0.7,
      textTransform: 'uppercase',
      lineHeight: scale(15),
    },
    label: {
      fontSize: scale(13),
      fontWeight: '600',
      color: COLORS.textPrimary,
      lineHeight: scale(18),
    },
    metricValue: {
      fontSize: scale(20),
      fontWeight: '700',
      color: COLORS.textPrimary,
      fontVariant: ['tabular-nums'],
      lineHeight: scale(26),
    },
  };

  const SHADOWS = {
    none: {},
    subtle: Platform.select({
      ios: {
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: dark ? 0.066 : 0.04,
        shadowRadius: 4,
      },
      android: {
        elevation: 1,
      },
      default: {
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: dark ? 0.066 : 0.04,
        shadowRadius: 4,
      },
    }),
    card: Platform.select({
      ios: {
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: dark ? 0.083 : 0.05,
        shadowRadius: 8,
      },
      android: {
        elevation: 2,
      },
      default: {
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: dark ? 0.083 : 0.05,
        shadowRadius: 8,
      },
    }),
    elevated: Platform.select({
      ios: {
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: dark ? 0.148 : 0.09,
        shadowRadius: 16,
      },
      android: {
        elevation: 5,
      },
      default: {
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: dark ? 0.148 : 0.09,
        shadowRadius: 16,
      },
    }),
    cardLayered: Platform.select({
      ios: {
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: dark ? 0.148 : 0.09,
        shadowRadius: 10,
      },
      android: {
        elevation: 3,
      },
      default: {
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: dark ? 0.148 : 0.09,
        shadowRadius: 10,
      },
    }),
    tileRaised: Platform.select({
      ios: {
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: dark ? 0.132 : 0.08,
        shadowRadius: 7,
      },
      android: {
        elevation: 2,
      },
      default: {
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: dark ? 0.132 : 0.08,
        shadowRadius: 7,
      },
    }),
    button: Platform.select({
      ios: {
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: dark ? 0.231 : 0.14,
        shadowRadius: 6,
      },
      android: {
        elevation: 3,
      },
      default: {
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: dark ? 0.231 : 0.14,
        shadowRadius: 6,
      },
    }),
    overview: Platform.select({
      ios: {
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 5 },
        shadowOpacity: dark ? 0.297 : 0.18,
        shadowRadius: 12,
      },
      android: {
        elevation: 4,
      },
      default: {
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 5 },
        shadowOpacity: dark ? 0.297 : 0.18,
        shadowRadius: 12,
      },
    }),
    tabBar: Platform.select({
      ios: {
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 5 },
        shadowOpacity: dark ? 0.198 : 0.12,
        shadowRadius: 12,
      },
      android: {
        elevation: 6,
      },
      default: {
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 5 },
        shadowOpacity: dark ? 0.198 : 0.12,
        shadowRadius: 12,
      },
    }),
  };

  /**
   * Reusable layered surface recipes gated by VISUAL_DEPTH_ENABLED so disabling
   * depth cleanly restores flat baseline borders/shadows.
   * @param {boolean} [enabled]
   * @returns {Record<string, any>}
   */
  function getDepthStyles(enabled = isVisualDepthEnabled()) {
    if (!enabled) {
      return {
        card: {
          borderColor: COLORS.borderLight,
          ...SHADOWS.card,
        },
        cardSubtle: {
          borderColor: COLORS.borderLight,
          ...SHADOWS.subtle,
        },
        tileMint: {},
        tileDanger: {},
        btnPrimary: {},
        btnStructural: {},
        btnDanger: {},
        btnSoftMint: {},
        btnPressedFlat: {},
        overview: {
          borderColor: COLORS.navyPrimary,
          ...SHADOWS.card,
        },
        floatingTabBar: {
          backgroundColor: COLORS.surface,
          borderTopWidth: 1,
          borderTopColor: COLORS.borderLight,
        },
        tabPillActive: {
          backgroundColor: COLORS.primaryLight,
        },
      };
    }

    return {
      card: {
        borderWidth: 1,
        borderColor: COLORS.borderLight,
        borderTopColor: dark ? COLORS.border : COLORS.depthHighlight,
        borderBottomWidth: 2,
        borderBottomColor: COLORS.depthCardRim,
        ...SHADOWS.cardLayered,
      },
      cardSubtle: {
        borderWidth: 1,
        borderColor: COLORS.borderLight,
        borderTopColor: dark ? COLORS.border : COLORS.depthHighlight,
        borderBottomWidth: 1.5,
        borderBottomColor: COLORS.depthCardRim,
        ...SHADOWS.tileRaised,
      },
      tileMint: {
        borderTopWidth: 1,
        borderTopColor: COLORS.depthHighlight,
        borderLeftWidth: 1,
        borderLeftColor: COLORS.depthHighlight,
        borderRightWidth: 1,
        borderRightColor: COLORS.mintBorder,
        borderBottomWidth: 2.5,
        borderBottomColor: COLORS.depthMintRim,
        ...SHADOWS.tileRaised,
      },
      tileDanger: {
        borderTopWidth: 1,
        borderTopColor: COLORS.depthHighlight,
        borderLeftWidth: 1,
        borderLeftColor: COLORS.depthHighlight,
        borderRightWidth: 1,
        borderRightColor: COLORS.pinkBorder,
        borderBottomWidth: 2.5,
        borderBottomColor: COLORS.depthPinkRim,
        ...SHADOWS.tileRaised,
      },
      btnPrimary: {
        borderTopWidth: 1.5,
        borderTopColor: COLORS.depthHighlightSoft,
        borderBottomWidth: 3,
        borderBottomColor: COLORS.depthTealRim,
        ...SHADOWS.button,
      },
      btnStructural: {
        borderTopWidth: 1.5,
        borderTopColor: COLORS.depthHighlightSoft,
        borderBottomWidth: 3,
        borderBottomColor: COLORS.depthNavyRim,
        ...SHADOWS.button,
      },
      btnDanger: {
        borderTopWidth: 1.5,
        borderTopColor: COLORS.depthHighlightSoft,
        borderBottomWidth: 3,
        borderBottomColor: COLORS.depthDangerRim,
        ...SHADOWS.button,
      },
      btnSoftMint: {
        borderTopWidth: 1.25,
        borderTopColor: COLORS.depthHighlight,
        borderBottomWidth: 2.5,
        borderBottomColor: COLORS.depthMintRim,
        ...SHADOWS.tileRaised,
      },
      btnPressedFlat: {
        borderBottomWidth: 1.5,
        ...SHADOWS.subtle,
      },
      overview: {
        borderWidth: 1,
        borderColor: dark ? COLORS.border : COLORS.navySecondary,
        borderTopWidth: 1.5,
        borderTopColor: COLORS.depthHighlightSoft,
        borderBottomWidth: 3.5,
        borderBottomColor: COLORS.depthNavyRim,
        ...SHADOWS.overview,
      },
      floatingTabBar: {
        backgroundColor: COLORS.surfaceElevated,
        borderRadius: RADIUS.xl,
        borderWidth: 1,
        borderColor: dark ? COLORS.border : COLORS.surface,
        borderTopColor: dark ? COLORS.navyMuted : COLORS.surface,
        borderBottomWidth: 2.5,
        borderBottomColor: COLORS.depthCardRim,
        ...SHADOWS.tabBar,
      },
      tabPillActive: {
        backgroundColor: COLORS.primaryLight,
        borderTopWidth: 1,
        borderTopColor: COLORS.depthHighlight,
        borderBottomWidth: 2,
        borderBottomColor: COLORS.depthMintRim,
        ...SHADOWS.subtle,
      },
    };
  }

  const LAYER_STYLES = getDepthStyles();

  const ONBOARDING_COLORS = {
    teal: COLORS.primary,
    tealDark: COLORS.textPrimary,
    mint: COLORS.primaryLight,
    mintBorder: COLORS.mintBorder,
    lavender: COLORS.navySoft,
    lavenderText: COLORS.navySecondary,
    coralBg: COLORS.dangerBg,
    coralText: COLORS.danger,
    canvas: COLORS.background,
    surface: COLORS.surface,
    ink: COLORS.textPrimary,
    muted: COLORS.textSecondary,
    subtle: COLORS.textMuted,
    border: COLORS.border,
  };
  return { dark, largeText, COLORS, TYPOGRAPHY, SHADOWS, LAYER_STYLES, ONBOARDING_COLORS };
}

export const lightTheme = buildTheme(daylight, false, false);
export const darkTheme = buildTheme(night, true, false);
export const lightLargeTheme = buildTheme(daylight, false, true);
export const darkLargeTheme = buildTheme(night, true, true);
export const ThemeContext = createContext(lightTheme);
export function useAppTheme() {
  return useContext(ThemeContext);
}

// Compile each sheet once per (palette x text scale) variant. Switching changes references only.
/** @template T @param {(theme: typeof lightTheme) => T} build */
export function createThemedStyles(build) {
  const day = build(lightTheme);
  const evening = build(darkTheme);
  const dayLarge = build(lightLargeTheme);
  const eveningLarge = build(darkLargeTheme);
  return function useStyles() {
    const theme = useAppTheme();
    if (theme.dark) {
      return theme.largeText ? eveningLarge : evening;
    }
    return theme.largeText ? dayLarge : day;
  };
}

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const GENDERS = ['Female', 'Male', 'Other', 'Prefer not to say'];

export const MEDICINE_TYPES = ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Other'];

export const MEDICINE_CATEGORIES = [
  'Diabetes',
  'Blood Pressure',
  'Cholesterol',
  'Heart',
  'Vitamins',
  'Pain Relief',
  'Respiratory',
  'Thyroid',
  'Other',
];

export const MEDICINE_FREQUENCIES = ['Once daily', 'Twice daily', 'Three times daily', 'Custom'];

export const FOOD_INSTRUCTIONS = [
  'Before breakfast',
  'After breakfast',
  'Before lunch',
  'After lunch',
  'Before dinner',
  'After dinner',
  'With food',
  'Without food',
  'Before food',
  'After food',
  'No instruction',
];

export const DOCUMENT_CATEGORIES = [
  'Prescription',
  'Blood Test',
  'Scan Report',
  'Medical Certificate',
  'Other',
];

export const APPOINTMENT_STATUSES = ['Upcoming', 'Completed', 'Cancelled'];
