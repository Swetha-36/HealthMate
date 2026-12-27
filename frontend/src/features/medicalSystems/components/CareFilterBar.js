import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ArrowUpDown, Globe, RotateCcw } from 'lucide-react-native';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../../constants/theme';
import { CARE_LANGUAGES_FILTER, CARE_SORT_OPTIONS } from '../medicalSystemsCatalog';

export default function CareFilterBar({
  filters,
  onChange,
  onReset,
  showIntegrated = true,
  style,
}) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();

  const {
    availableToday = false,
    videoOnly = false,
    nearestFirst = false,
    integratedOnly = false,
    language = 'Any',
    sort = 'relevance',
  } = filters || {};

  const hasAnyActive =
    availableToday ||
    videoOnly ||
    nearestFirst ||
    integratedOnly ||
    (language && language !== 'Any') ||
    (sort && sort !== 'relevance');

  const cycleLanguage = () => {
    const idx = CARE_LANGUAGES_FILTER.indexOf(language || 'Any');
    const next = CARE_LANGUAGES_FILTER[(idx + 1) % CARE_LANGUAGES_FILTER.length];
    onChange?.({ language: next });
  };

  const cycleSort = () => {
    const idx = CARE_SORT_OPTIONS.findIndex((opt) => opt.key === (sort || 'relevance'));
    const next = CARE_SORT_OPTIONS[(idx + 1) % CARE_SORT_OPTIONS.length];
    onChange?.({
      sort: next.key,
      nearestFirst: next.key === 'nearest' ? true : nearestFirst && next.key !== 'relevance',
    });
  };

  const currentSortLabel =
    CARE_SORT_OPTIONS.find((opt) => opt.key === sort)?.label || 'Relevance';

  return (
    <View style={[styles.wrap, style]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        keyboardShouldPersistTaps="handled"
      >
        <TouchableOpacity
          onPress={() => onChange?.({ availableToday: !availableToday })}
          accessibilityRole="button"
          accessibilityState={{ selected: availableToday }}
          style={[styles.chip, availableToday && styles.chipActive]}
        >
          <Text style={[styles.chipText, availableToday && styles.chipTextActive]}>
            Available Today
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => onChange?.({ videoOnly: !videoOnly })}
          accessibilityRole="button"
          accessibilityState={{ selected: videoOnly }}
          style={[styles.chip, videoOnly && styles.chipActive]}
        >
          <Text style={[styles.chipText, videoOnly && styles.chipTextActive]}>
            Video Consult
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => {
            const nextNearest = !nearestFirst;
            onChange?.({
              nearestFirst: nextNearest,
              sort: nextNearest ? 'nearest' : sort === 'nearest' ? 'relevance' : sort,
            });
          }}
          accessibilityRole="button"
          accessibilityState={{ selected: nearestFirst }}
          style={[styles.chip, nearestFirst && styles.chipActive]}
        >
          <Text style={[styles.chipText, nearestFirst && styles.chipTextActive]}>
            Nearest First
          </Text>
        </TouchableOpacity>

        {showIntegrated ? (
          <TouchableOpacity
            onPress={() => onChange?.({ integratedOnly: !integratedOnly })}
            accessibilityRole="button"
            accessibilityState={{ selected: integratedOnly }}
            style={[styles.chip, integratedOnly && styles.chipActive]}
          >
            <Text style={[styles.chipText, integratedOnly && styles.chipTextActive]}>
              Integrated Hospitals
            </Text>
          </TouchableOpacity>
        ) : null}

        <TouchableOpacity
          onPress={cycleLanguage}
          accessibilityRole="button"
          accessibilityLabel={`Language filter ${language}. Tap to cycle`}
          style={[styles.chip, language && language !== 'Any' && styles.chipActive]}
        >
          <Globe
            size={12}
            color={language && language !== 'Any' ? COLORS.textInverse : COLORS.primary}
          />
          <Text
            style={[
              styles.chipText,
              language && language !== 'Any' && styles.chipTextActive,
            ]}
          >
            {language && language !== 'Any' ? language : 'Language'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={cycleSort}
          accessibilityRole="button"
          accessibilityLabel={`Sort by ${currentSortLabel}. Tap to cycle`}
          style={[styles.chip, sort && sort !== 'relevance' && styles.chipSecondaryActive]}
        >
          <ArrowUpDown
            size={12}
            color={sort && sort !== 'relevance' ? COLORS.textOnDark : COLORS.primary}
          />
          <Text
            style={[
              styles.chipText,
              sort && sort !== 'relevance' && styles.chipSecondaryTextActive,
            ]}
          >
            {currentSortLabel}
          </Text>
        </TouchableOpacity>

        {hasAnyActive && onReset ? (
          <TouchableOpacity
            onPress={onReset}
            accessibilityRole="button"
            accessibilityLabel="Clear care filters"
            style={styles.clearChip}
          >
            <RotateCcw size={12} color={COLORS.danger} />
            <Text style={styles.clearText}>Clear</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    wrap: {
      marginTop: SPACING.xs,
    },
    row: {
      gap: 7,
      paddingVertical: 2,
      alignItems: 'center',
    },
    chip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      minHeight: 34,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.surface,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    chipActive: {
      backgroundColor: COLORS.primaryFill,
      borderColor: COLORS.primaryFill,
    },
    chipSecondaryActive: {
      backgroundColor: COLORS.navyPrimary,
      borderColor: COLORS.navyPrimary,
    },
    chipText: {
      fontSize: 12,
      fontWeight: '600',
      color: COLORS.textSecondary,
    },
    chipTextActive: {
      color: COLORS.textInverse,
      fontWeight: '700',
    },
    chipSecondaryTextActive: {
      color: COLORS.textOnDark,
      fontWeight: '700',
    },
    clearChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      minHeight: 34,
      paddingHorizontal: 10,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.dangerBg,
      borderWidth: 1,
      borderColor: COLORS.pinkBorder,
    },
    clearText: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.dangerText,
    },
  })
);
