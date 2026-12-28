import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ChevronRight, PackageCheck, Truck } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../../constants/featureFlags';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../../constants/theme';
import { PHARMACY_STATUS_SEQUENCE, PHARMACY_TIMELINE_LABELS } from '../pharmacyCatalog';

export default function ActiveDeliveryBanner({ order, onPress }) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();

  if (!order || order.status === 'delivered' || order.status === 'cancelled') {
    return null;
  }

  const idx = Math.max(0, PHARMACY_STATUS_SEQUENCE.indexOf(order.status));
  const pct = Math.round(((idx + 1) / PHARMACY_STATUS_SEQUENCE.length) * 100);
  const statusLabel = PHARMACY_TIMELINE_LABELS[order.status] || 'In Progress';
  const eta = Number(order.etaMinutes || 0);
  const Icon = order.status === 'out_for_delivery' ? Truck : PackageCheck;

  return (
    <TouchableOpacity
      activeOpacity={0.86}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Track active medicine delivery ${order.orderNumber}, ${statusLabel}, arriving in ${eta} minutes`}
      style={[styles.card, depthEnabled && LAYER_STYLES.card]}
    >
      <View style={styles.topRow}>
        <View style={styles.iconWell}>
          <Icon size={18} color={COLORS.navyDark} />
        </View>
        <View style={styles.meta}>
          <Text style={styles.eyebrow} numberOfLines={1}>
            MEDICINE DELIVERY • {order.orderNumber}
          </Text>
          <Text style={styles.title} numberOfLines={1}>
            {statusLabel}
            {eta > 0 ? ` · Arriving in ${eta} min` : ''}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            For {order.recipientName} · {order.pharmacyName}
          </Text>
        </View>
        <ChevronRight size={18} color={COLORS.tealOnDark} />
      </View>

      <View style={styles.track}>
        <View style={[styles.fill, { width: `${pct}%` }]} />
      </View>
    </TouchableOpacity>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    card: {
      backgroundColor: COLORS.navyPrimary,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.navySecondary,
      padding: SPACING.md + 2,
      marginBottom: SPACING.md,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    iconWell: {
      width: 40,
      height: 40,
      borderRadius: 12,
      backgroundColor: COLORS.tealProgress,
      alignItems: 'center',
      justifyContent: 'center',
    },
    meta: {
      flex: 1,
      minWidth: 0,
    },
    eyebrow: {
      fontSize: 10.5,
      fontWeight: '700',
      letterSpacing: 0.5,
      color: COLORS.tealOnDark,
      fontVariant: ['tabular-nums'],
    },
    title: {
      fontSize: 15,
      fontWeight: '700',
      color: COLORS.textOnDark,
      marginTop: 2,
      fontVariant: ['tabular-nums'],
    },
    sub: {
      fontSize: 12,
      color: COLORS.tealOnDark,
      marginTop: 2,
    },
    track: {
      height: 5,
      borderRadius: 99,
      backgroundColor: COLORS.navySecondary,
      marginTop: 12,
      overflow: 'hidden',
    },
    fill: {
      height: '100%',
      borderRadius: 99,
      backgroundColor: COLORS.tealProgress,
    },
  })
);
