import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { useAppTheme } from '../../constants/theme';

function Backdrop() {
  const { COLORS } = useAppTheme();
  return (
    <>
      <Ellipse cx="120" cy="168" rx="78" ry="14" fill={COLORS.primaryLight} />
      <Circle cx="120" cy="96" r="78" fill={COLORS.primaryLight} />
      <Circle cx="120" cy="96" r="62" fill={COLORS.primarySoft} />
    </>
  );
}

function DoctorsArt() {
  const { COLORS } = useAppTheme();
  return (
    <>
      <Backdrop />
      <Circle cx="120" cy="78" r="18" fill={COLORS.primary} />
      <Path
        d="M86 132c6-22 20-32 34-32s28 10 34 32"
        stroke={COLORS.primary}
        strokeWidth="10"
        strokeLinecap="round"
        fill="none"
      />
      <Circle cx="168" cy="58" r="16" fill={COLORS.secondary} />
      <Path d="M168 50v16M160 58h16" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
      <Path
        d="M62 70l6 4 10-12"
        stroke={COLORS.secondaryDark}
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
      <Circle cx="70" cy="48" r="4" fill={COLORS.secondary} />
      <Circle cx="84" cy="42" r="4" fill={COLORS.secondary} />
      <Circle cx="98" cy="46" r="4" fill={COLORS.navySecondary} />
    </>
  );
}

function AppointmentsArt() {
  const { COLORS } = useAppTheme();
  return (
    <>
      <Backdrop />
      <Rect x="78" y="58" width="84" height="78" rx="14" fill={COLORS.surface} stroke={COLORS.primary} strokeWidth="3" />
      <Rect x="78" y="58" width="84" height="22" rx="10" fill={COLORS.primary} />
      <Circle cx="100" cy="62" r="4" fill={COLORS.secondaryLight} />
      <Circle cx="140" cy="62" r="4" fill={COLORS.secondaryLight} />
      <Rect x="94" y="92" width="16" height="12" rx="3" fill={COLORS.primaryLight} />
      <Rect x="116" y="92" width="16" height="12" rx="3" fill={COLORS.secondary} />
      <Rect x="138" y="92" width="12" height="12" rx="3" fill={COLORS.primaryLight} />
      <Path d="M96 118l8 8 16-18" stroke={COLORS.secondaryDark} strokeWidth="4" strokeLinecap="round" fill="none" />
    </>
  );
}

function RecordsArt() {
  const { COLORS } = useAppTheme();
  return (
    <>
      <Backdrop />
      <Rect x="86" y="70" width="78" height="64" rx="10" fill={COLORS.surface} stroke={COLORS.primary} strokeWidth="3" />
      <Path d="M98 88h40M98 102h28M98 116h34" stroke={COLORS.border} strokeWidth="4" strokeLinecap="round" />
      <Rect x="68" y="84" width="28" height="36" rx="6" fill={COLORS.secondary} />
      <Path d="M150 64c10 2 16 12 14 24-8 2-18-4-20-14 2-6 4-10 6-10z" fill={COLORS.secondary} />
      <Path d="M156 74c4 6 2 12-2 14" stroke={COLORS.primaryDark} strokeWidth="2" fill="none" />
    </>
  );
}

function RemindersArt() {
  const { COLORS } = useAppTheme();
  return (
    <>
      <Backdrop />
      <Path
        d="M120 52c18 0 30 14 30 32v16l10 12H80l10-12V84c0-18 12-32 30-32z"
        fill={COLORS.primary}
      />
      <Circle cx="120" cy="122" r="8" fill={COLORS.secondary} />
      <Rect x="112" y="46" width="16" height="8" rx="4" fill={COLORS.primaryDark} />
      <Rect x="154" y="96" width="36" height="16" rx="8" fill={COLORS.secondary} />
      <Rect x="164" y="88" width="16" height="16" rx="8" fill={COLORS.primary} />
    </>
  );
}

const ARTS = {
  doctors: DoctorsArt,
  appointments: AppointmentsArt,
  records: RecordsArt,
  reminders: RemindersArt,
};

export default function FeatureArt({ variant, size = 220 }) {
  const Art = ARTS[variant] || DoctorsArt;
  return (
    <View style={[styles.wrap, { width: size, height: size * 0.86 }]}>
      <Svg width={size} height={size * 0.86} viewBox="0 0 240 200">
        <Art />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
