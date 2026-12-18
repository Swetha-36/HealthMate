import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { Lock, ShieldCheck } from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';

export default function FamilyPermissionRow({
  scope,
  value,
  onValueChange,
  disabled = false,
  isLast = false,
}) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();
  const IconComp = value ? ShieldCheck : Lock;

  return (
    <View style={[styles.row, !isLast && styles.rowBorder]}>
      <View style={[styles.iconBox, value ? styles.iconBoxActive : styles.iconBoxMuted]}>
        <IconComp
          size={16}
          color={value ? COLORS.primary : COLORS.textMuted}
        />
      </View>

      <View style={styles.textCol}>
        <View style={styles.labelRow}>
          <Text style={styles.label}>{scope.label}</Text>
          {scope.sensitive ? (
            <View style={styles.sensitiveTag}>
              <Text style={styles.sensitiveText}>Sensitive</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.description}>{scope.description}</Text>
      </View>

      <Switch
        value={Boolean(value)}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ false: COLORS.switchInactiveTrack, true: COLORS.secondary }}
        thumbColor={COLORS.primary}
        accessibilityLabel={scope.label}
      />
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.md,
    gap: SPACING.md,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxActive: {
    backgroundColor: COLORS.primaryLight,
  },
  iconBoxMuted: {
    backgroundColor: COLORS.surfaceMuted,
  },
  textCol: {
    flex: 1,
    minWidth: 0,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  label: {
    ...TYPOGRAPHY.bodyMedium,
    fontSize: 13.5,
  },
  sensitiveTag: {
    backgroundColor: COLORS.navySoft,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: RADIUS.full,
  },
  sensitiveText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.navySecondary,
  },
  description: {
    ...TYPOGRAPHY.caption,
    marginTop: 2,
    lineHeight: 16,
  },
}));
