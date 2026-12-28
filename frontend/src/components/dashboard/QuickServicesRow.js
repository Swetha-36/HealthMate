import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  ChevronRight,
  FlaskConical,
  HeartHandshake,
  HeartPulse,
  Pill,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../constants/theme';

export default function QuickServicesRow({
  hasLowStock = false,
  onOpenPharmacy,
  onOpenHomeCare,
  onOpenDiagnostics,
  onOpenRecovery,
  onOpenAll,
}) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();

  const items = [
    { key: 'pharmacy', label: 'Pharmacy', Icon: Pill, dot: hasLowStock, onPress: onOpenPharmacy },
    { key: 'homecare', label: 'Home Care', Icon: HeartHandshake, dot: false, onPress: onOpenHomeCare },
    { key: 'diagnostics', label: 'Diagnostics', Icon: FlaskConical, dot: false, onPress: onOpenDiagnostics },
    { key: 'recovery', label: 'Recovery', Icon: HeartPulse, dot: false, onPress: onOpenRecovery },
  ];

  return (
    <View style={styles.wrap}>
      <View style={styles.headerRow}>
        <Text style={styles.eyebrow}>HEALTHCARE SERVICES</Text>
        <TouchableOpacity
          onPress={onOpenAll}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.allBtn}
          accessibilityRole="button"
          accessibilityLabel="View all healthcare services"
        >
          <Text style={styles.allText}>All</Text>
          <ChevronRight size={13} color={COLORS.primary} />
        </TouchableOpacity>
      </View>

      <View style={styles.row}>
        {items.map((item) => {
          const IconComp = item.Icon;
          return (
            <TouchableOpacity
              key={item.key}
              activeOpacity={0.84}
              onPress={item.onPress}
              accessibilityRole="button"
              accessibilityLabel={`Open ${item.label}`}
              style={[styles.tile, depthEnabled && LAYER_STYLES.cardSubtle]}
            >
              <View style={styles.iconWell}>
                <IconComp size={18} color={COLORS.primary} />
                {item.dot ? <View style={styles.lowStockDot} /> : null}
              </View>
              <Text style={styles.label} numberOfLines={1}>
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    wrap: {
      marginTop: SPACING.xs,
      marginBottom: SPACING.md,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
      paddingHorizontal: 2,
    },
    eyebrow: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.6,
      color: COLORS.textSecondary,
    },
    allBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 1,
    },
    allText: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.primary,
    },
    row: {
      flexDirection: 'row',
      gap: 8,
    },
    tile: {
      flex: 1,
      alignItems: 'center',
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      paddingVertical: 10,
      paddingHorizontal: 4,
      gap: 6,
    },
    iconWell: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: COLORS.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
    },
    lowStockDot: {
      position: 'absolute',
      top: 2,
      right: 2,
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: COLORS.warning,
      borderWidth: 1.5,
      borderColor: COLORS.primaryLight,
    },
    label: {
      fontSize: 11.5,
      fontWeight: '700',
      color: COLORS.textPrimary,
    },
  })
);
