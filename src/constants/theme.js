import { Platform } from 'react-native';

/**
 * MediConnect Clinical Editorial + Modern Minimalism Design System
 */
export const COLORS = {
  // Primary Brand — Deep Navy
  navyPrimary: '#112444',
  navyDark: '#0C1C37',
  navySecondary: '#263F62',
  navyMuted: '#344967',
  navySoft: '#E8EEF5',

  // Primary Interaction — Deep Teal & Soft Mint
  primary: '#006E66',
  primaryDark: '#00564F',
  primaryPressed: '#005C55',
  primaryLight: '#DFF6F1',
  primarySoft: '#EFFAF7',

  secondary: '#00968A',
  secondaryDark: '#005E56',
  secondaryLight: '#EFFAF7',
  tealSecondary: '#00877D',
  tealProgress: '#55E2C8',
  tealOnDark: '#B9EAE4',
  mintSoft: '#F3FBF9',
  mintBorder: '#B9E4DC',

  // Emergency & Critical — Vital Pink
  pinkBrand: '#EA204E',
  pinkPressed: '#920F35',
  pinkLight: '#FFF5F7',
  pinkBorder: '#F5C9D4',
  pinkOnDark: '#FF809C',

  // Surfaces
  background: '#F4F8FA',
  surface: '#FFFFFF',
  surfaceSubtle: '#F8FAFC',
  surfaceMuted: '#EDF2F6',
  surfaceElevated: '#FFFFFF',
  surfaceDark: '#112444',

  // Typography
  textPrimary: '#112444',
  textSecondary: '#50617A',
  textMuted: '#607089',
  textInverse: '#FFFFFF',
  textLink: '#006E66',
  textSuccess: '#005E56',
  textDanger: '#B31340',
  textDisabled: '#8795A8',
  textOnDark: '#FFFFFF',
  textMutedOnDark: '#D5E5EF',

  // Borders & Dividers
  border: '#DCE8EB',
  borderLight: '#E6EEF2',
  borderMuted: '#EDF2F6',
  borderActive: '#006E66',
  borderFocus: '#006E66',
  borderDanger: '#B31340',
  controlBorder: '#74869A',

  // Semantic Clinical Status Colors
  success: '#006E66',
  successText: '#005E56',
  successBg: '#DFF6F1',
  warning: '#A46B16',
  warningText: '#80500D',
  warningBg: '#FFF4DA',
  warningBorder: '#E8CF9E',
  danger: '#B31340',
  dangerText: '#B31340',
  dangerBg: '#FFEDF1',
  info: '#263F62',
  infoText: '#263F62',
  infoBg: '#E8EEF5',
  neutral: '#607089',
  neutralText: '#50617A',
  neutralBg: '#EDF2F6',
  disabled: '#8795A8',
  disabledBg: '#E6ECF1',
  disabledText: '#8795A8',
  switchInactiveTrack: '#BCC9D4',

  // Modals & Overlays
  overlayNavy: 'rgba(17, 36, 68, 0.45)',
  overlayNavyStrong: 'rgba(12, 28, 55, 0.55)',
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
      shadowColor: '#112444',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.04,
      shadowRadius: 4,
    },
    android: {
      elevation: 1,
    },
    default: {
      shadowColor: '#112444',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.04,
      shadowRadius: 4,
    },
  }),
  card: Platform.select({
    ios: {
      shadowColor: '#112444',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
    },
    android: {
      elevation: 2,
    },
    default: {
      shadowColor: '#112444',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
    },
  }),
  elevated: Platform.select({
    ios: {
      shadowColor: '#112444',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.09,
      shadowRadius: 16,
    },
    android: {
      elevation: 5,
    },
    default: {
      shadowColor: '#112444',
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
