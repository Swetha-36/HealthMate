import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Search } from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';

/**
 * Helpful empty state shown inside ServicesDrawer when search yields no matches.
 */
export default function ServiceEmptyState({ query, onClear }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();

  return (
    <View style={styles.wrap} accessibilityLiveRegion="polite">
      <View style={styles.iconCircle}>
        <Search size={24} color={COLORS.primary} strokeWidth={2} />
      </View>
      <Text style={styles.title}>No matching services</Text>
      <Text style={styles.body}>
        No healthcare services match &ldquo;{query}&rdquo;. Try searching for doctor, nurse,
        medicine, blood test, family, ambulance, or AI.
      </Text>
      <TouchableOpacity
        onPress={onClear}
        accessibilityRole="button"
        accessibilityLabel="Clear search and show all services"
        style={styles.resetBtn}
      >
        <Text style={styles.resetText}>Show all services</Text>
      </TouchableOpacity>
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    wrap: {
      alignItems: 'center',
      paddingVertical: SPACING.xxl,
      paddingHorizontal: SPACING.lg,
    },
    iconCircle: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: COLORS.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: SPACING.md,
    },
    title: {
      fontSize: 16,
      fontWeight: '700',
      color: COLORS.textPrimary,
      textAlign: 'center',
    },
    body: {
      fontSize: 13,
      lineHeight: 19,
      color: COLORS.textSecondary,
      textAlign: 'center',
      marginTop: 6,
      marginBottom: SPACING.lg,
    },
    resetBtn: {
      minHeight: 44,
      paddingHorizontal: SPACING.lg,
      borderRadius: RADIUS.full,
      backgroundColor: COLORS.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    resetText: {
      fontSize: 13,
      fontWeight: '700',
      color: COLORS.primary,
    },
  }),
);
