import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Calendar, ChevronRight, Clock, Paperclip, Pill } from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { ICON_SIZES, RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { formatDisplayDate, formatTime12h } from '../../utils/dateUtils';
import StatusBadge from '../common/StatusBadge';
import RefillBadge from './RefillBadge';

/**
 * Pharmaceutical-inspired MedicineCard with prescription stripe and clear dosage/timing specs.
 */
export default function MedicineCard({
  medicine,
  onPress,
  onRefill = null,
  onOrderRefill = null,
  refilling = false,
}) {
  const { COLORS, LAYER_STYLES, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const timingsText = (medicine.timings || []).map((t) => formatTime12h(t)).join('  •  ');
  const isActive = medicine.status === 'Active';
  const hasRx = Boolean(medicine.prescriptionAttachment);

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${medicine.name}, ${medicine.dosage}`}
      style={[styles.card, depthEnabled && LAYER_STYLES.card]}
    >
      <View
        style={[
          styles.rxStripe,
          { backgroundColor: isActive ? COLORS.primary : COLORS.neutral },
        ]}
      />
      <View style={styles.content}>
        <View style={styles.topRow}>
          <View style={styles.rxTag}>
            <Pill size={13} color={isActive ? COLORS.primary : COLORS.neutral} />
            <Text style={styles.rxTagText}>Rx • {medicine.type}</Text>
          </View>
          <StatusBadge label={medicine.status} showDot />
        </View>

        <View style={styles.titleBlock}>
          <Text style={TYPOGRAPHY.h2} numberOfLines={1}>
            {medicine.name}
          </Text>
          <Text style={styles.dosage}>
            {medicine.dosage}  •  {medicine.frequency}
          </Text>
        </View>

        <View style={styles.metaGrid}>
          <View style={styles.metaRow}>
            <Clock size={ICON_SIZES.xs} color={COLORS.primary} />
            <Text style={styles.metaText} numberOfLines={1}>
              {timingsText || 'No timings scheduled'}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Calendar size={ICON_SIZES.xs} color={COLORS.textMuted} />
            <Text style={styles.metaText}>
              {formatDisplayDate(medicine.startDate)} →{' '}
              {medicine.endDate ? formatDisplayDate(medicine.endDate) : 'Ongoing'}
            </Text>
          </View>
        </View>

        <View style={styles.footer}>
          <View style={styles.footerLeft}>
            <View style={styles.categoryChip}>
              <Text style={styles.categoryText}>{medicine.category}</Text>
            </View>
            <View style={[styles.rxStatusChip, hasRx && styles.rxStatusAttached]}>
              <Paperclip
                size={11}
                color={hasRx ? COLORS.primary : COLORS.textMuted}
              />
              <Text
                style={[styles.rxStatusText, hasRx && styles.rxStatusTextAttached]}
              >
                {hasRx ? 'Rx Attached' : 'No Rx File'}
              </Text>
            </View>
            <RefillBadge
              medicine={medicine}
              onRefill={onRefill}
              onOrderRefill={onOrderRefill}
              loading={refilling}
              compact
            />
          </View>
          <ChevronRight size={ICON_SIZES.sm + 2} color={COLORS.textMuted} />
        </View>
      </View>
    </TouchableOpacity>
  );
}

const useStyles = createThemedStyles(({ COLORS, SHADOWS }) => StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    marginBottom: SPACING.md,
    ...SHADOWS.card,
  },
  rxStripe: {
    width: 4,
    borderTopLeftRadius: RADIUS.lg,
    borderBottomLeftRadius: RADIUS.lg,
  },
  content: {
    flex: 1,
    padding: SPACING.lg,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.xs + 2,
  },
  rxTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  rxTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  titleBlock: {
    marginBottom: SPACING.md,
  },
  dosage: {
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  metaGrid: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.sm,
    padding: SPACING.sm + 2,
    gap: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  metaText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
    flex: 1,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.md,
  },
  footerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  categoryChip: {
    backgroundColor: COLORS.surfaceSubtle,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  categoryText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  rxStatusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surfaceSubtle,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  rxStatusAttached: {
    backgroundColor: COLORS.primaryLight,
  },
  rxStatusText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  rxStatusTextAttached: {
    color: COLORS.primary,
  },
}));
