import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AlertTriangle, Package, Plus } from 'lucide-react-native';
import { RADIUS, createThemedStyles, useAppTheme } from '../../constants/theme';
import { getRefillStatus } from '../../utils/refillUtils';

export default function RefillBadge({
  medicine,
  onRefill = null,
  onOrderRefill = null,
  loading = false,
  compact = false,
}) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const info = getRefillStatus(medicine);

  if (!info.tracked) return null;

  const isOut = info.level === 'OUT';
  const isLow = info.level === 'LOW';
  const bg = isOut ? COLORS.dangerBg : isLow ? COLORS.warningBg : COLORS.surfaceMuted;
  const fg = isOut ? COLORS.danger : isLow ? COLORS.warningText : COLORS.textSecondary;
  const Icon = isOut || isLow ? AlertTriangle : Package;

  return (
    <View style={styles.wrap}>
      <View style={[styles.pill, compact && styles.pillCompact, { backgroundColor: bg }]}>
        <Icon size={compact ? 11 : 13} color={fg} />
        <Text style={[styles.pillText, compact && styles.pillTextCompact, { color: fg }]}>
          {info.label}
        </Text>
      </View>
      {onRefill ? (
        <TouchableOpacity
          activeOpacity={0.82}
          disabled={loading}
          onPress={onRefill}
          accessibilityRole="button"
          accessibilityLabel={`Refill ${medicine?.name || 'medicine'} by 30 doses`}
          style={[styles.refillBtn, compact && styles.refillBtnCompact]}
        >
          {loading ? (
            <ActivityIndicator size="small" color={COLORS.primary} />
          ) : (
            <>
              <Plus size={compact ? 11 : 12} color={COLORS.primary} />
              <Text style={[styles.refillText, compact && styles.refillTextCompact]}>
                +30 Refill
              </Text>
            </>
          )}
        </TouchableOpacity>
      ) : null}
      {onOrderRefill && (isLow || isOut) ? (
        <TouchableOpacity
          activeOpacity={0.82}
          onPress={onOrderRefill}
          accessibilityRole="button"
          accessibilityLabel={`Order refill for ${medicine?.name || 'medicine'}`}
          style={[styles.orderBtn, compact && styles.refillBtnCompact]}
        >
          <Text style={[styles.orderText, compact && styles.refillTextCompact]}>
            Order Refill
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    wrap: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: RADIUS.full,
    },
    pillCompact: {
      paddingHorizontal: 8,
      paddingVertical: 4,
      gap: 4,
    },
    pillText: {
      fontSize: 12,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    pillTextCompact: {
      fontSize: 11,
    },
    refillBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      backgroundColor: COLORS.primaryLight,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: RADIUS.full,
    },
    refillBtnCompact: {
      paddingHorizontal: 8,
      paddingVertical: 3.5,
    },
    refillText: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.primary,
    },
    refillTextCompact: {
      fontSize: 10.5,
    },
    orderBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: COLORS.navyPrimary,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: RADIUS.full,
    },
    orderText: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.textOnDark,
    },
  })
);
