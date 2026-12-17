import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Calendar, FilePlus2, Pill, ShieldAlert } from 'lucide-react-native';
import { COLORS, ICON_SIZES, RADIUS, SHADOWS, SPACING } from '../../constants/theme';

export default function QuickActionsRow({
  onAddMedicine,
  onUploadReport,
  onViewAppointments,
  onEmergencyCard,
}) {
  const actions = [
    {
      title: 'Add\nmedicine',
      icon: <Pill size={ICON_SIZES.md} color={COLORS.primary} />,
      bg: COLORS.primaryLight,
      onPress: onAddMedicine,
    },
    {
      title: 'Upload\nreport',
      icon: <FilePlus2 size={ICON_SIZES.md} color={COLORS.primary} />,
      bg: COLORS.primaryLight,
      onPress: onUploadReport,
    },
    {
      title: 'View\nappointments',
      icon: <Calendar size={ICON_SIZES.md} color={COLORS.primary} />,
      bg: COLORS.primaryLight,
      onPress: onViewAppointments,
    },
    {
      title: 'Emergency\ncard',
      icon: <ShieldAlert size={ICON_SIZES.md} color={COLORS.danger} />,
      bg: COLORS.dangerBg,
      textColor: COLORS.danger,
      onPress: onEmergencyCard,
    },
  ];

  return (
    <View style={styles.row}>
      {actions.map((item) => (
        <TouchableOpacity
          key={item.title}
          activeOpacity={0.8}
          onPress={item.onPress}
          accessibilityRole="button"
          accessibilityLabel={item.title.replace('\n', ' ')}
          style={styles.item}
        >
          <View style={[styles.iconBox, { backgroundColor: item.bg }]}>{item.icon}</View>
          <Text style={[styles.title, item.textColor && { color: item.textColor }]} numberOfLines={2}>
            {item.title}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  item: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    paddingVertical: SPACING.md,
    paddingHorizontal: 6,
    alignItems: 'center',
    minHeight: 88,
    ...SHADOWS.subtle,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs + 2,
  },
  title: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textPrimary,
    textAlign: 'center',
    lineHeight: 14,
  },
});
