import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';

export default function ChipSelector({
  label,
  required = false,
  options = [],
  selectedValue,
  onSelect,
  error,
  horizontal = false,
  style,
}) {
  const { LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();

  const content = options.map((opt) => {
    const val = typeof opt === 'string' ? opt : opt.value;
    const text = typeof opt === 'string' ? opt : opt.label;
    const isSelected = val === selectedValue;

    return (
      <TouchableOpacity
        key={val}
        activeOpacity={0.8}
        onPress={() => onSelect(val)}
        accessibilityRole="button"
        accessibilityState={{ selected: isSelected }}
        style={[
          styles.chip,
          isSelected ? styles.chipSelected : styles.chipDefault,
          depthEnabled && (isSelected ? LAYER_STYLES.btnPrimary : LAYER_STYLES.cardSubtle),
          horizontal && styles.chipHorizontal,
        ]}
      >
        <Text
          style={[
            styles.chipText,
            isSelected ? styles.chipTextSelected : styles.chipTextDefault,
          ]}
        >
          {text}
        </Text>
      </TouchableOpacity>
    );
  });

  return (
    <View style={[styles.wrapper, style]}>
      {label ? (
        <Text style={styles.label}>
          {label}
          {required ? <Text style={styles.required}> *</Text> : null}
        </Text>
      ) : null}

      {horizontal ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollRow}
        >
          {content}
        </ScrollView>
      ) : (
        <View style={styles.wrapRow}>{content}</View>
      )}

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  wrapper: {
    marginBottom: SPACING.lg,
  },
  label: {
    ...TYPOGRAPHY.label,
    marginBottom: 8,
  },
  required: {
    color: COLORS.danger,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  scrollRow: {
    flexDirection: 'row',
    paddingVertical: 2,
  },
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
  chipHorizontal: {
    marginRight: 8,
  },
  chipDefault: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
  },
  chipSelected: {
    backgroundColor: COLORS.primaryFill,
    borderColor: COLORS.primary,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  chipTextDefault: {
    color: COLORS.textSecondary,
  },
  chipTextSelected: {
    color: COLORS.textInverse,
  },
  errorText: {
    marginTop: 4,
    fontSize: 12,
    color: COLORS.danger,
    fontWeight: '500',
  },
}));
