import CareSurface from './CareSurface';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { ArrowLeft } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';

export default function AppHeader({
  title,
  subtitle,
  onBack,
  rightAction,
  overline,
  surface = '',
}) {
  const { COLORS, LAYER_STYLES, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();

  const { width, fontScale } = useWindowDimensions();
  const compact = Boolean(rightAction) && width / fontScale < 375;
  return (
    <View style={[styles.container, !!surface && styles.surface, compact && styles.compact]}>
      {surface ? <CareSurface variant={surface} radius={19} /> : null}
      <View style={[styles.leftRow, compact && styles.full]}>
        {onBack ? (
          <TouchableOpacity
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={[styles.backBtn, depthEnabled && LAYER_STYLES.tileMint, depthEnabled && styles.backBtnDepth]}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <ArrowLeft size={ICON_SIZES.md} color={COLORS.textPrimary} />
          </TouchableOpacity>
        ) : null}
        <View style={styles.textWrap}>
          {overline ? <Text style={styles.overline}>{overline}</Text> : null}
          <Text style={[TYPOGRAPHY.h1, !!surface && styles.title]} accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.subtitle, !!surface && styles.light]}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      {rightAction ? <View style={compact ? styles.rightBelow : styles.rightWrap}>{rightAction}</View> : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  surface: {
    marginHorizontal: SPACING.lg, marginTop: SPACING.md, marginBottom: 6,
    backgroundColor: COLORS.navyPrimary, borderRadius: 19,
    borderBottomColor: COLORS.overviewPlateTeal, borderBottomWidth: 3,
    paddingVertical: 16,
  },
  compact: { flexDirection: 'column', alignItems: 'flex-start', gap: 8 },
  full: { flex: 0, flexBasis: 'auto', width: '100%' },
  rightBelow: { alignSelf: 'flex-end' },
  title: { color: COLORS.textOnDark, letterSpacing: -.6, fontSize: 22, lineHeight: 27 },
  light: { color: COLORS.textMutedOnDark, fontSize: 13, lineHeight: 18 },
  leftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    marginRight: SPACING.md,
  },
  backBtnDepth: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.surface,
  },
  textWrap: {
    flex: 1,
  },
  overline: {
    ...TYPOGRAPHY.overline,
    marginBottom: 2,
  },
  subtitle: {
    ...TYPOGRAPHY.caption,
    marginTop: 2,
  },
  rightWrap: {
    marginLeft: SPACING.md,
  },
}));
