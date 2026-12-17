import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ArrowLeft } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { COLORS, ICON_SIZES, LAYER_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../../constants/theme';

export default function AppHeader({
  title,
  subtitle,
  onBack,
  rightAction,
  overline,
}) {
  const depthEnabled = isVisualDepthEnabled();

  return (
    <View style={styles.container}>
      <View style={styles.leftRow}>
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
          <Text style={TYPOGRAPHY.h1} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      {rightAction ? <View style={styles.rightWrap}>{rightAction}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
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
});
