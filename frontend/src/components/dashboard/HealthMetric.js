import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';

/**
 * Compact editorial metric cell used inside the Daily Health Overview strip.
 */
export default function HealthMetric({
  label,
  value,
  accentColor: accentColorOverride = undefined,
  labelColor: labelColorOverride = undefined,
  dividerColor: dividerColorOverride = undefined,
  showDivider = false,
}) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const accentColor = accentColorOverride ?? COLORS.textPrimary;
  const labelColor = labelColorOverride ?? COLORS.textMuted;
  const dividerColor = dividerColorOverride ?? COLORS.borderLight;
  const styles = useStyles();
  return (
    <View style={[styles.cell, showDivider && [styles.divider, { borderRightColor: dividerColor }]]}>
      <Text style={[TYPOGRAPHY.metricValue, { color: accentColor }]}>{value}</Text>
      <Text style={[styles.label, { color: labelColor }]} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) => StyleSheet.create({
  cell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: SPACING.xs,
    paddingHorizontal: 4,
  },
  divider: {
    borderRightWidth: 1,
    borderRightColor: COLORS.borderLight,
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 14,
  },
}));
