import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { FilePlus2, Pill, ShieldAlert, UserRound } from 'lucide-react-native';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../../constants/theme';

export default function QuickActionsRow({
  onAddMedicine,
  onUploadReport,
  onViewProfile,
  onEmergencyCard,
}) {
  const actions = [
    {
      title: 'Add Medicine',
      icon: <Pill size={20} color={COLORS.primary} />,
      bg: COLORS.primaryLight,
      onPress: onAddMedicine,
    },
    {
      title: 'Upload Report',
      icon: <FilePlus2 size={20} color={COLORS.secondaryDark} />,
      bg: COLORS.secondaryLight,
      onPress: onUploadReport,
    },
    {
      title: 'Medical Profile',
      icon: <UserRound size={20} color={COLORS.primary} />,
      bg: COLORS.primarySoft,
      onPress: onViewProfile,
    },
    {
      title: 'Emergency Card',
      icon: <ShieldAlert size={20} color={COLORS.danger} />,
      bg: COLORS.dangerBg,
      onPress: onEmergencyCard,
    },
  ];

  return (
    <View style={styles.grid}>
      {actions.map((item) => (
        <TouchableOpacity
          key={item.title}
          activeOpacity={0.8}
          onPress={item.onPress}
          accessibilityRole="button"
          style={styles.card}
        >
          <View style={[styles.iconBox, { backgroundColor: item.bg }]}>{item.icon}</View>
          <Text style={styles.title} numberOfLines={2}>
            {item.title}
          </Text>
        </TouchableOpacity>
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
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    ...SHADOWS.card,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.sm,
  },
  title: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
});
