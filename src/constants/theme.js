import { Platform } from 'react-native';

/**
 * MediConnect Clinical Editorial + Modern Minimalism Design System
 */
export const COLORS = {
  // Primary & Accent Brand Palette
  primary: '#245C4D',       // Forest green
  primaryDark: '#194237',
  primaryLight: '#E7EFEA',
  primarySoft: '#F1F6F3',

  secondary: '#A8C4B5',     // Muted sage
  secondaryDark: '#3E6E5D',
  secondaryLight: '#EDF3F0',

  // Surfaces
  background: '#F7F8F5',    // Warm off-white
  surface: '#FFFFFF',       // Pure white
  surfaceSubtle: '#F1F3EE', // Hairline inset surface
  surfaceMuted: '#EAECE7',

  // Typography
  textPrimary: '#202D29',   // Dark charcoal
  textSecondary: '#4F5C57',
  textMuted: '#78847F',     // Muted grey
  textInverse: '#FFFFFF',

  // Borders & Dividers
  border: '#DFE4DC',
  borderLight: '#ECEFE9',

  // Semantic Clinical Status Colors
  success: '#245C4D',
  successBg: '#E7EFEA',
  warning: '#D49B45',       // Soft warning amber
  warningText: '#946519',
  warningBg: '#FBF4E6',
  danger: '#C65C58',        // Critical red
  dangerBg: '#FAECEB',
  info: '#245C4D',
  infoBg: '#E7EFEA',
  neutral: '#78847F',
  neutralBg: '#EFF1ED',
};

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

export const TYPOGRAPHY = {
  greeting: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: -0.3,
    lineHeight: 28,
  },
  h1: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: -0.2,
    lineHeight: 26,
  },
  h2: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: -0.1,
    lineHeight: 23,
  },
  h3: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textPrimary,
    lineHeight: 21,
  },
  bodyLarge: {
    fontSize: 16,
    fontWeight: '400',
    color: COLORS.textPrimary,
    lineHeight: 23,
  },
  body: {
    fontSize: 14,
    fontWeight: '400',
    color: COLORS.textSecondary,
    lineHeight: 20,
  },
  bodyMedium: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
    lineHeight: 20,
  },
  caption: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textMuted,
    lineHeight: 16,
  },
  overline: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
    lineHeight: 18,
  },
  metricValue: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
  },
};

export const SHADOWS = {
  none: {},
  subtle: Platform.select({
    ios: {
      shadowColor: '#202D29',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.04,
      shadowRadius: 4,
    },
    android: {
      elevation: 1,
    },
    default: {
      shadowColor: '#202D29',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.04,
      shadowRadius: 4,
    },
  }),
  card: Platform.select({
    ios: {
      shadowColor: '#202D29',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
    },
    android: {
      elevation: 2,
    },
    default: {
      shadowColor: '#202D29',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
    },
  }),
  elevated: Platform.select({
    ios: {
      shadowColor: '#202D29',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.09,
      shadowRadius: 16,
    },
    android: {
      elevation: 5,
    },
    default: {
      shadowColor: '#202D29',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.09,
      shadowRadius: 16,
    },
  }),
};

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

export const MEDICINE_FREQUENCIES = [
  'Once daily',
  'Twice daily',
  'Three times daily',
  'Custom',
];

export const FOOD_INSTRUCTIONS = [
  'Before food',
  'After food',
  'With food',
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
