import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ChevronRight, ShieldCheck, UserCheck } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../../constants/featureFlags';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../../constants/theme';
import { CATEGORY_LABELS } from '../careProvidersCatalog';
import { isLiveBannerBooking } from '../homeCareService';

export default function ActiveCareShiftBanner({ booking, onPress }) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();

  if (!isLiveBannerBooking(booking)) {
    return null;
  }

  const label = CATEGORY_LABELS[booking.category] || 'Home Care';
  const latest = booking.latestLog?.title || (booking.status === 'en_route' ? 'En route' : 'On shift');

  return (
    <TouchableOpacity
      activeOpacity={0.86}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open live care log for ${booking.patientName}, ${label}`}
      style={[styles.card, depthEnabled && LAYER_STYLES.card]}
    >
      <View style={styles.iconWell}>
        <UserCheck size={18} color={COLORS.primary} />
      </View>
      <View style={styles.meta}>
        <View style={styles.eyebrowRow}>
          <ShieldCheck size={11} color={COLORS.primary} />
          <Text style={styles.eyebrow} numberOfLines={1}>
            LIVE {label.toUpperCase()} · {booking.bookingCode}
          </Text>
        </View>
        <Text style={styles.title} numberOfLines={1}>
          {booking.providerName} · For {booking.patientName}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {latest}
        </Text>
      </View>
      <ChevronRight size={18} color={COLORS.primary} />
    </TouchableOpacity>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    card: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: COLORS.primarySoft,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      padding: SPACING.md,
      marginBottom: SPACING.md,
    },
    iconWell: {
      width: 40,
      height: 40,
      borderRadius: 12,
      backgroundColor: COLORS.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    meta: { flex: 1, minWidth: 0 },
    eyebrowRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    eyebrow: {
      fontSize: 10.5,
      fontWeight: '700',
      letterSpacing: 0.4,
      color: COLORS.primary,
      fontVariant: ['tabular-nums'],
    },
    title: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary, marginTop: 2 },
    sub: { fontSize: 12, color: COLORS.textSecondary, marginTop: 1 },
  })
);
