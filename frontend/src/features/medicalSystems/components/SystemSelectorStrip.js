import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  Activity,
  Droplets,
  Flower2,
  LayoutGrid,
  Leaf,
  Smile,
  Sparkles,
  Stethoscope,
  Sun,
} from 'lucide-react-native';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../../constants/theme';
import { MEDICAL_SYSTEMS_CATALOG } from '../medicalSystemsCatalog';

export function getSystemIconComponent(keyOrName) {
  switch (String(keyOrName || '').toLowerCase()) {
    case 'allopathy':
    case 'stethoscope':
      return Stethoscope;
    case 'ayurveda':
    case 'leaf':
      return Leaf;
    case 'homeopathy':
    case 'droplets':
      return Droplets;
    case 'unani':
    case 'flower2':
      return Flower2;
    case 'siddha':
    case 'sparkles':
      return Sparkles;
    case 'naturopathy':
    case 'sun':
      return Sun;
    case 'dental':
    case 'smile':
      return Smile;
    case 'physiotherapy':
    case 'activity':
      return Activity;
    default:
      return LayoutGrid;
  }
}

export default function SystemSelectorStrip({
  systems = MEDICAL_SYSTEMS_CATALOG,
  selectedSystem = 'all',
  onSelect,
  showAll = true,
  countsBySystem = null,
  style,
}) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();

  const items = showAll
    ? [
        { key: 'all', shortLabel: 'All', icon: 'LayoutGrid' },
        ...systems,
      ]
    : systems;

  const totalCount =
    countsBySystem && typeof countsBySystem.all === 'number'
      ? countsBySystem.all
      : systems.reduce((sum, s) => sum + (Number(s.doctorCount) || 0), 0);

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.scrollContent, style]}
      keyboardShouldPersistTaps="handled"
    >
      {items.map((sys) => {
        const key = sys.key || 'all';
        const active = String(selectedSystem || 'all').toLowerCase() === key.toLowerCase();
        const IconComp = getSystemIconComponent(sys.key === 'all' ? 'all' : sys.icon || sys.key);
        const count =
          key === 'all'
            ? totalCount
            : countsBySystem && typeof countsBySystem[key] === 'number'
              ? countsBySystem[key]
              : typeof sys.doctorCount === 'number'
                ? sys.doctorCount
                : null;

        return (
          <TouchableOpacity
            key={key}
            onPress={() => onSelect?.(key)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`Filter by ${sys.name || sys.shortLabel}`}
            style={[styles.pill, active && styles.pillActive]}
          >
            <IconComp
              size={14}
              color={active ? COLORS.tealOnDark : COLORS.primary}
            />
            <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
              {sys.shortLabel || sys.name}
            </Text>
            {count != null && count > 0 ? (
              <View style={[styles.countBadge, active && styles.countBadgeActive]}>
                <Text style={[styles.countText, active && styles.countTextActive]}>
                  {count}
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    scrollContent: {
      paddingVertical: 4,
      gap: SPACING.sm,
      alignItems: 'center',
    },
    pill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: 38,
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    pillActive: {
      backgroundColor: COLORS.navyPrimary,
      borderColor: COLORS.navyPrimary,
    },
    label: {
      fontSize: 12.5,
      fontWeight: '600',
      color: COLORS.textPrimary,
    },
    labelActive: {
      color: COLORS.textOnDark,
      fontWeight: '700',
    },
    countBadge: {
      backgroundColor: COLORS.primarySoft,
      borderRadius: RADIUS.full,
      paddingHorizontal: 6,
      paddingVertical: 1,
      minWidth: 20,
      alignItems: 'center',
    },
    countBadgeActive: {
      backgroundColor: COLORS.navyMuted,
    },
    countText: {
      fontSize: 10.5,
      fontWeight: '700',
      color: COLORS.secondaryDark,
      fontVariant: ['tabular-nums'],
    },
    countTextActive: {
      color: COLORS.tealOnDark,
    },
  })
);
