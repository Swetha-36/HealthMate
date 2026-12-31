import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import {
  ChevronRight,
  FlaskConical,
  HeartPulse,
  Radio,
  ShieldCheck,
  Truck,
  UserCheck,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../constants/featureFlags';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../constants/theme';
import { PHARMACY_STATUS_SEQUENCE, PHARMACY_TIMELINE_LABELS } from '../../features/pharmacy/pharmacyCatalog';
import { CATEGORY_LABELS } from '../../features/homeCare/careProvidersCatalog';
import {
  DIAGNOSTIC_STATUS_LABELS,
  DIAGNOSTIC_STATUS_SEQUENCE,
} from '../../features/diagnostics/diagnosticsCatalog';

export default function ActiveServicesStrip({
  activePharmacyOrder = null,
  activeCareBooking = null,
  opdQueue = null,
  activeLabBooking = null,
  activeRecoveryPlan = null,
  onOpenPharmacy,
  onOpenHomeCare,
  onOpenOpd,
  onOpenDiagnostics,
  onOpenRecovery,
}) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const { width } = useWindowDimensions();
  const isWide = width >= 960;
  const [expanded, setExpanded] = useState(false);

  const items = [];

  if (
    activePharmacyOrder &&
    activePharmacyOrder.status !== 'delivered' &&
    activePharmacyOrder.status !== 'cancelled' &&
    activePharmacyOrder.status !== 'rejected'
  ) {
    items.push({ key: 'pharmacy', kind: 'pharmacy', data: activePharmacyOrder });
  }

  if (opdQueue) {
    items.push({ key: 'opd', kind: 'opd', data: opdQueue });
  }

  if (
    activeCareBooking &&
    (activeCareBooking.status === 'en_route' || activeCareBooking.status === 'in_progress')
  ) {
    items.push({ key: 'homecare', kind: 'homecare', data: activeCareBooking });
  }

  if (
    activeLabBooking &&
    activeLabBooking.status !== 'report_ready' &&
    activeLabBooking.status !== 'cancelled' &&
    activeLabBooking.status !== 'rejected'
  ) {
    items.push({ key: 'diagnostics', kind: 'diagnostics', data: activeLabBooking });
  }

  if (activeRecoveryPlan && activeRecoveryPlan.status !== 'completed') {
    items.push({ key: 'recovery', kind: 'recovery', data: activeRecoveryPlan });
  }

  if (items.length === 0) return null;

  const visibleItems = expanded || items.length <= 2 ? items : items.slice(0, 2);
  const hiddenCount = items.length - visibleItems.length;

  const renderCard = (entry) => {
    if (entry.kind === 'pharmacy') {
      const order = entry.data;
      const idx = Math.max(0, PHARMACY_STATUS_SEQUENCE.indexOf(order.status));
      const pct = Math.round(((idx + 1) / PHARMACY_STATUS_SEQUENCE.length) * 100);
      const statusLabel = PHARMACY_TIMELINE_LABELS[order.status] || 'In Progress';
      const eta =
        order.status === 'out_for_delivery' && order.dispatchEvidenceRef
          ? Number(order.etaMinutes || 0)
          : 0;
      return (
        <TouchableOpacity
          key={entry.key}
          activeOpacity={0.86}
          onPress={onOpenPharmacy}
          accessibilityRole="button"
          accessibilityLabel={`Track pharmacy delivery ${order.orderNumber}, ${statusLabel}`}
          style={[styles.card, styles.cardNavy, isWide && styles.cardHalf, depthEnabled && LAYER_STYLES.card]}
        >
          <View style={styles.topRow}>
            <View style={styles.iconTealSolid}>
              <Truck size={17} color={COLORS.navyDark} />
            </View>
            <View style={styles.meta}>
              <Text style={styles.eyebrowOnDark} numberOfLines={1}>
                PHARMACY · {order.orderNumber}
              </Text>
              <Text style={styles.titleOnDark} numberOfLines={1}>
                {statusLabel}
                {eta > 0 ? ` · ${eta} min` : ''}
              </Text>
              <Text style={styles.subOnDark} numberOfLines={1}>
                For {order.recipientName}
              </Text>
            </View>
            <ChevronRight size={17} color={COLORS.tealOnDark} />
          </View>
          <View style={styles.trackNavy}>
            <View style={[styles.fillTeal, { width: `${pct}%` }]} />
          </View>
        </TouchableOpacity>
      );
    }

    if (entry.kind === 'opd') {
      const q = entry.data;
      const isTurn = q.queueStatus === 'your_turn' || q.tokensAhead === 0;
      return (
        <TouchableOpacity
          key={entry.key}
          activeOpacity={0.86}
          onPress={onOpenOpd}
          accessibilityRole="button"
          accessibilityLabel={`Open live OPD queue token ${q.patientToken}`}
          style={[styles.card, styles.cardNavy, isWide && styles.cardHalf, depthEnabled && LAYER_STYLES.card]}
        >
          <View style={styles.topRow}>
            <View style={styles.iconTealSolid}>
              <Radio size={17} color={COLORS.navyDark} />
            </View>
            <View style={styles.meta}>
              <Text style={styles.eyebrowOnDark} numberOfLines={1}>
                LIVE OPD · {q.doctorName || 'CLINIC VISIT'}
              </Text>
              <Text style={styles.titleOnDark} numberOfLines={1}>
                Token #{q.patientToken} · Serving #{q.currentToken}
              </Text>
              <Text style={styles.subOnDark} numberOfLines={1}>
                {isTurn
                  ? 'Your Turn — Enter Room'
                  : q.shouldLeaveNow
                    ? `Leave Now · ${q.estimatedWaitMinutes}m wait`
                    : `Leave by ${q.suggestedDepartureTime} · ${q.estimatedWaitMinutes}m wait`}
              </Text>
            </View>
            <ChevronRight size={17} color={COLORS.tealOnDark} />
          </View>
        </TouchableOpacity>
      );
    }

    if (entry.kind === 'homecare') {
      const b = entry.data;
      const label = CATEGORY_LABELS[b.category] || 'Home Care';
      return (
        <TouchableOpacity
          key={entry.key}
          activeOpacity={0.86}
          onPress={onOpenHomeCare}
          accessibilityRole="button"
          accessibilityLabel={`Open live care log for ${b.patientName}`}
          style={[styles.card, styles.cardMint, isWide && styles.cardHalf, depthEnabled && LAYER_STYLES.card]}
        >
          <View style={styles.topRow}>
            <View style={styles.iconMint}>
              <UserCheck size={17} color={COLORS.primary} />
            </View>
            <View style={styles.meta}>
              <View style={styles.inlineEyebrow}>
                <ShieldCheck size={11} color={COLORS.primary} />
                <Text style={styles.eyebrowMint} numberOfLines={1}>
                  LIVE {label.toUpperCase()}
                </Text>
              </View>
              <Text style={styles.titleLight} numberOfLines={1}>
                {b.providerName} · {b.patientName}
              </Text>
              <Text style={styles.subLight} numberOfLines={1}>
                {b.latestLog?.title || (b.status === 'en_route' ? 'En route' : 'On shift')}
              </Text>
            </View>
            <ChevronRight size={17} color={COLORS.primary} />
          </View>
        </TouchableOpacity>
      );
    }

    if (entry.kind === 'diagnostics') {
      const b = entry.data;
      const idx = Math.max(0, DIAGNOSTIC_STATUS_SEQUENCE.indexOf(b.status));
      const pct = Math.round(((idx + 1) / DIAGNOSTIC_STATUS_SEQUENCE.length) * 100);
      return (
        <TouchableOpacity
          key={entry.key}
          activeOpacity={0.86}
          onPress={onOpenDiagnostics}
          accessibilityRole="button"
          accessibilityLabel={`Track lab sample ${b.bookingCode}`}
          style={[styles.card, styles.cardSurface, isWide && styles.cardHalf, depthEnabled && LAYER_STYLES.cardSubtle]}
        >
          <View style={styles.topRow}>
            <View style={styles.iconMint}>
              <FlaskConical size={17} color={COLORS.primary} />
            </View>
            <View style={styles.meta}>
              <Text style={styles.eyebrowSurface} numberOfLines={1}>
                LAB · {b.bookingCode}
              </Text>
              <Text style={styles.titleLight} numberOfLines={1}>
                {DIAGNOSTIC_STATUS_LABELS[b.status] || b.status}
              </Text>
              <Text style={styles.subLight} numberOfLines={1}>
                {b.labName}
              </Text>
            </View>
            {b.verificationOtp ? (
              <View style={styles.otpPill}>
                <Text style={styles.otpPillText}>OTP {b.verificationOtp}</Text>
              </View>
            ) : (
              <ChevronRight size={17} color={COLORS.primary} />
            )}
          </View>
          <View style={styles.trackLight}>
            <View style={[styles.fillPrimary, { width: `${pct}%` }]} />
          </View>
        </TouchableOpacity>
      );
    }

    const plan = entry.data;
    return (
      <TouchableOpacity
        key={entry.key}
        activeOpacity={0.86}
        onPress={onOpenRecovery}
        accessibilityRole="button"
        accessibilityLabel={`Open recovery plan ${plan.title}`}
        style={[styles.card, styles.cardSurface, isWide && styles.cardHalf, depthEnabled && LAYER_STYLES.cardSubtle]}
      >
        <View style={styles.topRow}>
          <View style={styles.iconMint}>
            <HeartPulse size={17} color={COLORS.primary} />
          </View>
          <View style={styles.meta}>
            <Text style={styles.eyebrowSurface} numberOfLines={1}>
              RECOVERY AT HOME · {plan.completionPercent}%
            </Text>
            <Text style={styles.titleLight} numberOfLines={1}>
              {plan.title}
            </Text>
            <Text style={styles.subLight} numberOfLines={1}>
              {plan.completedCount} of {plan.totalCount} milestones done
            </Text>
          </View>
          <ChevronRight size={17} color={COLORS.primary} />
        </View>
        <View style={styles.trackLight}>
          <View style={[styles.fillPrimary, { width: `${plan.completionPercent}%` }]} />
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.headerRow}>
        <Text style={styles.stripEyebrow}>ACTIVE CARE NOW • {items.length}</Text>
        {items.length > 2 ? (
          <TouchableOpacity
            onPress={() => setExpanded((e) => !e)}
            accessibilityRole="button"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.toggleText}>
              {expanded ? 'Show less' : `Show all (${items.length})`}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={[styles.grid, isWide && styles.gridWide]}>
        {visibleItems.map(renderCard)}
      </View>

      {!expanded && hiddenCount > 0 ? (
        <TouchableOpacity
          onPress={() => setExpanded(true)}
          style={styles.moreLink}
          accessibilityRole="button"
        >
          <Text style={styles.moreText}>+{hiddenCount} more active service{hiddenCount === 1 ? '' : 's'}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) =>
  StyleSheet.create({
    wrap: {
      marginBottom: SPACING.md,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 8,
      paddingHorizontal: 2,
    },
    stripEyebrow: {
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.6,
      color: COLORS.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    toggleText: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.primary,
    },
    grid: {
      gap: 9,
    },
    gridWide: {
      flexDirection: 'row',
      flexWrap: 'wrap',
    },
    card: {
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      padding: SPACING.md,
    },
    cardHalf: {
      flexGrow: 1,
      flexBasis: '48%',
      minWidth: 260,
    },
    cardNavy: {
      backgroundColor: COLORS.navyPrimary,
      borderColor: COLORS.navySecondary,
    },
    cardMint: {
      backgroundColor: COLORS.primarySoft,
      borderColor: COLORS.mintBorder,
    },
    cardSurface: {
      backgroundColor: COLORS.surface,
      borderColor: COLORS.borderLight,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 11,
    },
    iconTealSolid: {
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: COLORS.tealProgress,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconMint: {
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: COLORS.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    meta: { flex: 1, minWidth: 0 },
    inlineEyebrow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    eyebrowOnDark: {
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 0.45,
      color: COLORS.tealOnDark,
      fontVariant: ['tabular-nums'],
    },
    titleOnDark: {
      fontSize: 14,
      fontWeight: '700',
      color: COLORS.textOnDark,
      marginTop: 1,
      fontVariant: ['tabular-nums'],
    },
    subOnDark: {
      fontSize: 11.5,
      color: COLORS.tealOnDark,
      marginTop: 1,
      fontVariant: ['tabular-nums'],
    },
    eyebrowMint: {
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 0.45,
      color: COLORS.primary,
    },
    eyebrowSurface: {
      fontSize: 10,
      fontWeight: '700',
      letterSpacing: 0.45,
      color: COLORS.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    titleLight: {
      fontSize: 14,
      fontWeight: '700',
      color: COLORS.textPrimary,
      marginTop: 1,
    },
    subLight: {
      fontSize: 11.5,
      color: COLORS.textSecondary,
      marginTop: 1,
      fontVariant: ['tabular-nums'],
    },
    otpPill: {
      backgroundColor: COLORS.navySoft,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: RADIUS.full,
    },
    otpPillText: {
      fontSize: 10.5,
      fontWeight: '800',
      color: COLORS.infoText,
      fontVariant: ['tabular-nums'],
    },
    trackNavy: {
      height: 4,
      borderRadius: 99,
      backgroundColor: COLORS.navySecondary,
      marginTop: 10,
      overflow: 'hidden',
    },
    fillTeal: {
      height: '100%',
      borderRadius: 99,
      backgroundColor: COLORS.tealProgress,
    },
    trackLight: {
      height: 4,
      borderRadius: 99,
      backgroundColor: COLORS.borderLight,
      marginTop: 10,
      overflow: 'hidden',
    },
    fillPrimary: {
      height: '100%',
      borderRadius: 99,
      backgroundColor: COLORS.primary,
    },
    moreLink: {
      alignSelf: 'center',
      paddingTop: 6,
    },
    moreText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: COLORS.primary,
    },
  })
);
