import React from 'react';
import {
  Animated,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ArrowRight } from 'lucide-react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { usePressMotion } from '../../utils/motion';
import CareSurface from '../common/CareSurface';

const MEDICAL_CARE_ART = require('../../../assets/images/doctors/female-doctor-3d.png');

/**
 * Cohesive vector illustrations rendered over the navy hero wave card.
 * Keeps crisp DPI scaling and full dark/light theme harmony without heavy assets.
 */
function ServiceHeroArtwork({ illustration }) {
  if (illustration === 'medical-care') {
    return (
      <Image
        source={MEDICAL_CARE_ART}
        style={stylesStatic.photo}
        resizeMode="contain"
        accessible={false}
      />
    );
  }

  return (
    <Svg width={96} height={96} viewBox="0 0 96 96" accessible={false}>
      {illustration === 'home-healthcare' ? (
        <>
          <Circle cx={48} cy={48} r={42} fill="#1E4A63" opacity={0.65} />
          <Path d="M22 46 L48 24 L74 46" fill="none" stroke="#96E4D6" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
          <Rect x={30} y={44} width={36} height={28} rx={7} fill="#DFF6F1" />
          <Rect x={44} y={50} width={8} height={16} rx={3} fill="#006E66" />
          <Rect x={40} y={54} width={16} height={8} rx={3} fill="#006E66" />
        </>
      ) : illustration === 'pharmacy' ? (
        <>
          <Circle cx={48} cy={48} r={42} fill="#1E4A63" opacity={0.65} />
          <Rect x={26} y={24} width={28} height={8} rx={4} fill="#55E2C8" />
          <Rect x={23} y={32} width={34} height={40} rx={10} fill="#DFF6F1" />
          <Rect x={29} y={44} width={22} height={16} rx={5} fill="#006E66" />
          <Rect x={52} y={52} width={24} height={12} rx={6} fill="#55E2C8" transform="rotate(-30 64 58)" />
        </>
      ) : illustration === 'diagnostics' ? (
        <>
          <Circle cx={48} cy={48} r={42} fill="#1E4A63" opacity={0.65} />
          <Rect x={38} y={22} width={14} height={30} rx={5} fill="#DFF6F1" transform="rotate(-18 45 37)" />
          <Path d="M52 38 A18 18 0 0 1 56 66" fill="none" stroke="#55E2C8" strokeWidth={6} strokeLinecap="round" />
          <Rect x={26} y={66} width={44} height={8} rx={4} fill="#DFF6F1" />
          <Circle cx={48} cy={52} r={5} fill="#006E66" />
        </>
      ) : illustration === 'family-care' ? (
        <>
          <Circle cx={48} cy={48} r={42} fill="#1E4A63" opacity={0.65} />
          <Circle cx={38} cy={36} r={10} fill="#DFF6F1" />
          <Circle cx={58} cy={40} r={8} fill="#55E2C8" />
          <Path d="M22 68 C22 54 54 54 54 68 Z" fill="#DFF6F1" />
          <Path d="M48 68 C48 56 72 56 72 68 Z" fill="#55E2C8" />
        </>
      ) : (
        <>
          <Circle cx={48} cy={48} r={42} fill="#591C32" opacity={0.7} />
          <Path d="M48 20 L70 30 V48 C70 62 60 72 48 77 C36 72 26 62 26 48 V30 Z" fill="#FFEDF1" />
          <Rect x={44} y={36} width={8} height={24} rx={3} fill="#B31340" />
          <Rect x={36} y={44} width={24} height={8} rx={3} fill="#B31340" />
        </>
      )}
    </Svg>
  );
}

/**
 * Signature layered navy wave hero card reused across all dedicated service pages.
 */
export default function ServiceHeroCard({
  eyebrow,
  title,
  subtitle,
  actionLabel,
  onActionPress,
  illustration = 'medical-care',
  tone = 'navy',
}) {
  const { COLORS, SHADOWS } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const reduceMotion = useReducedMotion();
  const { animatedStyle, onPressIn, onPressOut } = usePressMotion({
    reduceMotion,
    pressScale: 0.97,
    pressTranslateY: depthEnabled ? 1.5 : 0,
  });

  const isEmergency = tone === 'emergency';

  return (
    <View style={styles.stack}>
      {depthEnabled && !isEmergency ? (
        <>
          <View style={[styles.plate, styles.plateLow]} />
          <View style={styles.plate} />
        </>
      ) : null}

      <View
        style={[
          styles.card,
          isEmergency && styles.cardEmergency,
          depthEnabled && SHADOWS.card,
        ]}
      >
        {!isEmergency ? <CareSurface variant={illustration} radius={24} /> : null}

        <View style={styles.row}>
          <View style={styles.copy}>
            {eyebrow ? (
              <Text style={[styles.eyebrow, isEmergency && styles.eyebrowEmergency]}>
                {eyebrow}
              </Text>
            ) : null}
            <Text style={styles.title} accessibilityRole="header">
              {title}
            </Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}

            {actionLabel && onActionPress ? (
              <Animated.View style={animatedStyle}>
                <Pressable
                  onPress={onActionPress}
                  onPressIn={onPressIn}
                  onPressOut={onPressOut}
                  accessibilityRole="button"
                  accessibilityLabel={actionLabel}
                  style={({ pressed }) => [
                    styles.cta,
                    isEmergency && styles.ctaEmergency,
                    pressed && styles.ctaPressed,
                  ]}
                >
                  <Text
                    style={[styles.ctaText, isEmergency && styles.ctaTextEmergency]}
                  >
                    {actionLabel}
                  </Text>
                  <ArrowRight
                    size={16}
                    color={isEmergency ? COLORS.danger : COLORS.reviewInk}
                    strokeWidth={2.4}
                  />
                </Pressable>
              </Animated.View>
            ) : null}
          </View>

          <View style={styles.artWrap} pointerEvents="none">
            <ServiceHeroArtwork illustration={illustration} />
          </View>
        </View>
      </View>
    </View>
  );
}

const stylesStatic = StyleSheet.create({
  photo: {
    width: 96,
    height: 108,
  },
});

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    stack: {
      marginBottom: SPACING.xl,
    },
    plate: {
      position: 'absolute',
      top: 20,
      bottom: -6,
      left: '4%',
      right: '4%',
      borderRadius: 23,
      backgroundColor: COLORS.overviewPlateTeal,
    },
    plateLow: {
      bottom: -12,
      left: '8%',
      right: '8%',
      backgroundColor: COLORS.overviewPlateMint,
    },
    card: {
      backgroundColor: COLORS.navyPrimary,
      borderRadius: 24,
      padding: SPACING.lg,
      overflow: 'hidden',
    },
    cardEmergency: {
      backgroundColor: COLORS.dangerFill,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SPACING.md,
    },
    copy: {
      flex: 1,
      minWidth: 0,
    },
    eyebrow: {
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.8,
      textTransform: 'uppercase',
      color: COLORS.tealOnDark,
      marginBottom: 6,
    },
    eyebrowEmergency: {
      color: '#FFD7E0',
    },
    title: {
      fontSize: 22,
      fontWeight: '700',
      color: COLORS.textOnDark,
      letterSpacing: -0.4,
      lineHeight: 27,
    },
    subtitle: {
      fontSize: 13,
      lineHeight: 19,
      color: COLORS.textMutedOnDark,
      marginTop: 6,
    },
    cta: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 44,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: RADIUS.md,
      backgroundColor: COLORS.reviewFill,
      borderBottomWidth: 3,
      borderBottomColor: COLORS.selectedRim,
      marginTop: SPACING.md,
    },
    ctaEmergency: {
      backgroundColor: '#FFFFFF',
      borderBottomColor: COLORS.pinkBorder,
    },
    ctaPressed: {
      opacity: 0.92,
    },
    ctaText: {
      fontSize: 14,
      fontWeight: '700',
      color: COLORS.reviewInk,
    },
    ctaTextEmergency: {
      color: COLORS.danger,
    },
    artWrap: {
      width: 96,
      height: 100,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
  }),
);
