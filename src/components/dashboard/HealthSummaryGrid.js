import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CheckCircle2, Clock, Pill, CalendarClock } from 'lucide-react-native';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../../constants/theme';

export default function HealthSummaryGrid({
  activeMedicinesCount,
  scheduledTodayCount,
  takenTodayCount,
  pendingTodayCount,
}) {
  const items = [
    {
      label: 'Active Medicines',
      value: activeMedicinesCount,
      icon: <Pill size={18} color={COLORS.primary} />,
      bg: COLORS.primaryLight,
      valueColor: COLORS.primary,
    },
    {
      label: "Today's Doses",
      value: scheduledTodayCount,
      icon: <CalendarClock size={18} color={COLORS.secondaryDark} />,
      bg: COLORS.secondaryLight,
      valueColor: COLORS.secondaryDark,
    },
    {
      label: 'Medicines Taken',
      value: takenTodayCount,
      icon: <CheckCircle2 size={18} color={COLORS.success} />,
      bg: COLORS.successBg,
      valueColor: COLORS.success,
    },
    {
      label: 'Pending Doses',
      value: pendingTodayCount,
      icon: <Clock size={18} color={COLORS.warning} />,
      bg: COLORS.warningBg,
      valueColor: COLORS.warning,
    },
  ];

  return (
    <View style={styles.grid}>
      {items.map((item) => (
        <View key={item.label} style={styles.card}>
          <View style={styles.topRow}>
            <View style={[styles.iconBox, { backgroundColor: item.bg }]}>{item.icon}</View>
            <Text style={[styles.value, { color: item.valueColor }]}>{item.value}</Text>
          </View>
          <Text style={styles.label}>{item.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  card: {
    width: '48%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: SPACING.md,
    ...SHADOWS.card,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.sm,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    fontSize: 22,
    fontWeight: '700',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
});
