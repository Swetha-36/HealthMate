import { Platform } from 'react-native';

export const COLORS = {
  // Core Healthcare Palette
  primary: '#246B8A',
  primaryDark: '#1A5068',
  primaryLight: '#E6F1F5',
  primarySoft: '#F0F7FA',

  secondary: '#39A99A',
  secondaryDark: '#2A8579',
  secondaryLight: '#E7F6F4',

  // Surfaces
  background: '#F4F8FA',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF3F6',

  // Typography
  textPrimary: '#162A35',
  textSecondary: '#4B616E',
  textMuted: '#788C97',
  textInverse: '#FFFFFF',

  // Borders & Dividers
  border: '#DCE6EC',
  borderLight: '#EBF1F5',

  // Clinical Status Colors
  success: '#268466',
  successBg: '#E6F4EF',
  warning: '#C57B14',
  warningBg: '#FDF3E1',
  danger: '#C44545',
  dangerBg: '#FCEAEA',
  info: '#246B8A',
  infoBg: '#E6F1F5',
  neutral: '#5A6E7A',
  neutralBg: '#EEF3F6',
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
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 999,
};

export const TYPOGRAPHY = {
  hero: {
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: -0.3,
  },
  h1: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: -0.2,
  },
  h2: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  h3: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  bodyLarge: {
    fontSize: 16,
    fontWeight: '400',
    color: COLORS.textPrimary,
    lineHeight: 22,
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
  },
  caption: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textMuted,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
};

export const SHADOWS = {
  card: Platform.select({
    ios: {
      shadowColor: '#162A35',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.06,
      shadowRadius: 8,
    },
    android: {
      elevation: 2,
    },
    default: {
      shadowColor: '#162A35',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.06,
      shadowRadius: 8,
    },
  }),
  elevated: Platform.select({
    ios: {
      shadowColor: '#162A35',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.1,
      shadowRadius: 12,
    },
    android: {
      elevation: 4,
    },
    default: {
      shadowColor: '#162A35',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.1,
      shadowRadius: 12,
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
  'Medical Certificate',
  'Scan Report',
  'Other',
];

export const APPOINTMENT_STATUSES = ['Upcoming', 'Completed', 'Cancelled'];
