import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, SPACING, TYPOGRAPHY } from '../../constants/theme';

/**
 * Compact editorial metric cell used inside the Daily Health Overview strip.
 */
export default function HealthMetric({
  label,
  value,
  accentColor = COLORS.textPrimary,
  labelColor = COLORS.textMuted,
  dividerColor = COLORS.borderLight,
  showDivider = false,
}) {
  return (
    <View style={[styles.cell, showDivider && [styles.divider, { borderRightColor: dividerColor }]]}>
      <Text style={[TYPOGRAPHY.metricValue, { color: accentColor }]}>{value}</Text>
      <Text style={[styles.label, { color: labelColor }]} numberOfLines={2}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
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
});
