import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ShieldCheck } from 'lucide-react-native';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../../constants/theme';
import { getRolesForSystem, getSystemMeta } from '../medicalSystemsCatalog';

export default function RoleSubChipsBar({
  systemKey,
  selectedRole = 'all',
  onSelectRole,
  rolesOverride = null,
  style,
}) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();

  const normalizedKey = String(systemKey || '').toLowerCase();
  if (!normalizedKey || normalizedKey === 'all') {
    return null;
  }

  const systemMeta = getSystemMeta(normalizedKey);
  const roles =
    Array.isArray(rolesOverride) && rolesOverride.length > 0
      ? rolesOverride
      : getRolesForSystem(normalizedKey);

  if (!roles.length) {
    return null;
  }

  return (
    <View style={[styles.wrap, style]}>
      <View style={styles.metaRow}>
        <ShieldCheck size={12} color={COLORS.primary} />
        <Text style={styles.metaText} numberOfLines={1}>
          {systemMeta.degrees} · {systemMeta.councilName}
        </Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
        keyboardShouldPersistTaps="handled"
      >
        <TouchableOpacity
          onPress={() => onSelectRole?.('all')}
          accessibilityRole="button"
          accessibilityState={{ selected: selectedRole === 'all' }}
          style={[styles.chip, selectedRole === 'all' && styles.chipActive]}
        >
          <Text style={[styles.chipText, selectedRole === 'all' && styles.chipTextActive]}>
            All {systemMeta.shortLabel}
          </Text>
        </TouchableOpacity>

        {roles.map((role) => {
          const roleKey = role.roleKey;
          const active = String(selectedRole || 'all').toLowerCase() === String(roleKey).toLowerCase();
          return (
            <TouchableOpacity
              key={roleKey}
              onPress={() => onSelectRole?.(active ? 'all' : roleKey)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {role.shortTitle || role.title}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    wrap: {
      gap: 6,
      marginTop: SPACING.xs,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    metaText: {
      fontSize: 11.5,
      fontWeight: '600',
      color: COLORS.textSecondary,
      flexShrink: 1,
    },
    chipsRow: {
      gap: 7,
      paddingVertical: 2,
      alignItems: 'center',
    },
    chip: {
      minHeight: 44,
      paddingHorizontal: 13,
      paddingVertical: 8,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.primarySoft,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      justifyContent: 'center',
    },
    chipActive: {
      backgroundColor: COLORS.primaryFill,
      borderColor: COLORS.primaryFill,
    },
    chipText: {
      fontSize: 12,
      fontWeight: '600',
      color: COLORS.secondaryDark,
    },
    chipTextActive: {
      color: COLORS.textInverse,
      fontWeight: '700',
    },
  })
);
