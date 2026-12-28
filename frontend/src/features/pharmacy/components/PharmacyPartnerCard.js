import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { BadgeCheck, CheckCircle2, Clock, MapPin, Star } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../../constants/featureFlags';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../../constants/theme';
import { formatInr } from '../pharmacyCatalog';

export default function PharmacyPartnerCard({
  partner,
  selected = false,
  cartTotalInr = null,
  deliveryFeeInr = null,
  onSelect,
}) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();

  const isLimited = partner.stockStatus === 'Limited Stock';
  const stockBg = isLimited ? COLORS.warningBg : COLORS.primarySoft;
  const stockFg = isLimited ? COLORS.warningText : COLORS.primary;

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={onSelect}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`${partner.name}, ${partner.etaMinutes} minutes, ${partner.stockStatus}`}
      style={[
        styles.card,
        depthEnabled && LAYER_STYLES.cardSubtle,
        selected && styles.cardSelected,
      ]}
    >
      <View style={styles.topRow}>
        <View style={styles.nameWrap}>
          <View style={styles.titleRow}>
            <Text style={styles.name} numberOfLines={1}>
              {partner.name}
            </Text>
            {selected ? <CheckCircle2 size={18} color={COLORS.primary} /> : null}
          </View>
          <View style={styles.licenseRow}>
            <BadgeCheck size={13} color={COLORS.primary} />
            <Text style={styles.licenseText} numberOfLines={1}>
              Lic: {partner.licenseNumber}
            </Text>
            {partner.is24x7 ? (
              <View style={styles.openPill}>
                <Text style={styles.openText}>24×7</Text>
              </View>
            ) : null}
          </View>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <MapPin size={12} color={COLORS.textMuted} />
          <Text style={styles.statText}>{partner.distanceKm} km</Text>
        </View>
        <View style={styles.statItem}>
          <Clock size={12} color={COLORS.textMuted} />
          <Text style={styles.statText}>{partner.etaMinutes} min</Text>
        </View>
        <View style={styles.statItem}>
          <Star size={12} color={COLORS.warningText} />
          <Text style={styles.statText}>{partner.rating}</Text>
        </View>
        <View style={[styles.stockPill, { backgroundColor: stockBg }]}>
          <Text style={[styles.stockText, { color: stockFg }]}>{partner.stockStatus}</Text>
        </View>
      </View>

      {cartTotalInr !== null ? (
        <View style={styles.priceRow}>
          <Text style={styles.feeText}>
            {deliveryFeeInr === 0 ? 'Free delivery' : `Delivery ${formatInr(deliveryFeeInr)}`}
          </Text>
          <Text style={styles.totalText}>{formatInr(cartTotalInr)}</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    card: {
      backgroundColor: COLORS.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: SPACING.md,
      marginBottom: SPACING.sm + 2,
    },
    cardSelected: {
      borderColor: COLORS.primary,
      backgroundColor: COLORS.primarySoft,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
    },
    nameWrap: {
      flex: 1,
      minWidth: 0,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    name: {
      flex: 1,
      fontSize: 14.5,
      fontWeight: '700',
      color: COLORS.textPrimary,
    },
    licenseRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      marginTop: 4,
    },
    licenseText: {
      fontSize: 11.5,
      color: COLORS.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    openPill: {
      backgroundColor: COLORS.navySoft,
      paddingHorizontal: 6,
      paddingVertical: 1.5,
      borderRadius: 6,
    },
    openText: {
      fontSize: 10,
      fontWeight: '700',
      color: COLORS.infoText,
    },
    statsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 10,
      marginTop: 10,
    },
    statItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    statText: {
      fontSize: 12,
      fontWeight: '600',
      color: COLORS.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    stockPill: {
      marginLeft: 'auto',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: RADIUS.full,
    },
    stockText: {
      fontSize: 10.5,
      fontWeight: '700',
    },
    priceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
      paddingTop: 9,
      marginTop: 10,
    },
    feeText: {
      fontSize: 12,
      color: COLORS.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    totalText: {
      fontSize: 15.5,
      fontWeight: '800',
      color: COLORS.textPrimary,
      fontVariant: ['tabular-nums'],
    },
  })
);
