import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AlertTriangle, Check, Plus, ShieldCheck } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../../constants/featureFlags';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../../constants/theme';
import { formatInr } from '../pharmacyCatalog';

export default function RefillSuggestionCard({ item, inCart = false, onAdd }) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();

  const isCritical = Boolean(item.critical);
  const badgeBg = isCritical ? COLORS.dangerBg : COLORS.warningBg;
  const badgeFg = isCritical ? COLORS.danger : COLORS.warningText;
  const recipientLabel = item.patientScope === 'family_member' ? `For ${item.recipientName}` : 'For You';
  const daysText =
    item.estimatedDaysLeft !== null && item.estimatedDaysLeft !== undefined
      ? item.pillsRemaining <= 0
        ? 'Out of stock'
        : `${item.pillsRemaining} pills left (~${item.estimatedDaysLeft}d)`
      : `${item.pillsRemaining} left`;

  return (
    <View style={[styles.card, depthEnabled && LAYER_STYLES.cardSubtle]}>
      <View style={styles.topRow}>
        <View style={styles.recipientPill}>
          <Text style={styles.recipientText}>{recipientLabel}</Text>
        </View>
        <View style={[styles.stockPill, { backgroundColor: badgeBg }]}>
          <AlertTriangle size={11} color={badgeFg} />
          <Text style={[styles.stockText, { color: badgeFg }]}>{daysText}</Text>
        </View>
      </View>

      <Text style={styles.name} numberOfLines={1}>
        {item.medicineName}
      </Text>
      <Text style={styles.dosage} numberOfLines={1}>
        {item.dosage || 'Scheduled medicine'} · Pack of {item.suggestedUnitsPerPack || 15} ·{' '}
        <Text style={styles.priceInline}>{formatInr(item.suggestedUnitPriceInr)}</Text>
      </Text>

      <View style={styles.footerRow}>
        <View style={styles.rxRow}>
          <ShieldCheck size={13} color={item.rxRequired ? COLORS.primary : COLORS.textMuted} />
          <Text style={styles.rxText}>{item.rxRequired ? 'Rx Required' : 'OTC'}</Text>
        </View>

        <TouchableOpacity
          activeOpacity={0.84}
          onPress={onAdd}
          accessibilityRole="button"
          accessibilityLabel={
            inCart
              ? `${item.medicineName} added to refill cart`
              : `Add ${item.medicineName} to refill cart`
          }
          style={[styles.addBtn, inCart && styles.addBtnAdded]}
        >
          {inCart ? (
            <>
              <Check size={13} color={COLORS.primary} />
              <Text style={styles.addBtnTextAdded}>In Cart</Text>
            </>
          ) : (
            <>
              <Plus size={13} color={COLORS.textInverse} />
              <Text style={styles.addBtnText}>Add to Refill</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </View>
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
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      marginBottom: 8,
    },
    recipientPill: {
      backgroundColor: COLORS.navySoft,
      paddingHorizontal: 9,
      paddingVertical: 3.5,
      borderRadius: RADIUS.full,
    },
    recipientText: {
      fontSize: 11,
      fontWeight: '700',
      color: COLORS.infoText,
    },
    stockPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 9,
      paddingVertical: 3.5,
      borderRadius: RADIUS.full,
    },
    stockText: {
      fontSize: 11,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    name: {
      fontSize: 15.5,
      fontWeight: '700',
      color: COLORS.textPrimary,
    },
    dosage: {
      fontSize: 12.5,
      color: COLORS.textSecondary,
      marginTop: 2,
      fontVariant: ['tabular-nums'],
    },
    priceInline: {
      fontWeight: '700',
      color: COLORS.textPrimary,
    },
    footerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 12,
    },
    rxRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    rxText: {
      fontSize: 11.5,
      fontWeight: '600',
      color: COLORS.textSecondary,
    },
    addBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      backgroundColor: COLORS.primaryFill,
      paddingHorizontal: 13,
      paddingVertical: 7,
      borderRadius: RADIUS.full,
    },
    addBtnAdded: {
      backgroundColor: COLORS.primaryLight,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
    },
    addBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.textInverse,
    },
    addBtnTextAdded: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.primary,
    },
  })
);
