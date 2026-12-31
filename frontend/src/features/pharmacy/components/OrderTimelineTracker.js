import React from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  BadgeCheck,
  CheckCircle2,
  Circle,
  FastForward,
  FileText,
  Phone,
  ShieldCheck,
  Truck,
  XCircle,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../../constants/featureFlags';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../../constants/theme';
import { isRemoteEnabled } from '../../../services/apiClient';
import { buildTimelineSteps, formatInr } from '../pharmacyCatalog';

export default function OrderTimelineTracker({
  order,
  showDemoAdvance = false,
  advancing = false,
  onAdvanceStatus,
  onCancelOrder,
  onViewInvoice,
  onConfirmReceipt,
}) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();
  const remoteMode = isRemoteEnabled();

  if (!order) return null;

  const steps = Array.isArray(order.timelineSteps) && order.timelineSteps.length > 0
    ? order.timelineSteps
    : buildTimelineSteps(order);
  const canCancel = order.status === 'placed' || order.status === 'pharmacist_verified';
  const isDelivered = order.status === 'delivered';
  const isCancelled = order.status === 'cancelled' || order.status === 'rejected';
  const showEta =
    !isDelivered &&
    !isCancelled &&
    Number(order.etaMinutes || 0) > 0 &&
    (!remoteMode || (order.status === 'out_for_delivery' && Boolean(order.dispatchEvidenceRef)));
  const pendingLines = (order.fulfillmentLines || []).filter(
    (ln) => !ln.appliedToBalance && ln.discrepancyStatus === 'PENDING_RECONCILIATION'
  );
  const canShowDemoAdvance = showDemoAdvance && !remoteMode;

  const statusBadgeBg = isCancelled
    ? COLORS.dangerBg
    : isDelivered
      ? COLORS.primaryLight
      : COLORS.navySoft;
  const statusBadgeFg = isCancelled
    ? COLORS.danger
    : isDelivered
      ? COLORS.primary
      : COLORS.infoText;

  return (
    <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={styles.headerLeft}>
          <Text style={styles.orderNumber}>{order.orderNumber}</Text>
          <Text style={styles.recipientSub}>
            For {order.recipientName} · {order.deliveryCity}
          </Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: statusBadgeBg }]}>
          <Text style={[styles.statusBadgeText, { color: statusBadgeFg }]}>
            {order.status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
          </Text>
        </View>
      </View>

      {/* Pharmacy License & ETA */}
      <View style={styles.pharmacyBand}>
        <View style={styles.pharmacyMeta}>
          <Text style={styles.pharmacyName} numberOfLines={1}>
            {order.pharmacyName}
          </Text>
          <View style={styles.licenseRow}>
            <BadgeCheck size={12} color={COLORS.primary} />
            <Text style={styles.licenseText}>
              {order.pharmacyLicense ? `Lic: ${order.pharmacyLicense}` : 'Licensed Partner'}
            </Text>
          </View>
        </View>
        {showEta ? (
          <View style={styles.etaBox}>
            <Text style={styles.etaValue}>{order.etaMinutes}m</Text>
            <Text style={styles.etaLabel}>ETA</Text>
          </View>
        ) : null}
      </View>

      {order.nextOwner || order.updatedAt ? (
        <View style={styles.ownerStrip}>
          <Text style={styles.ownerText} numberOfLines={2}>
            {order.nextOwner ? `Next step: ${order.nextOwner}` : 'Awaiting pharmacy update'}
            {order.updatedAt
              ? ` · Updated ${new Date(order.updatedAt).toLocaleString([], {
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                })}`
              : ''}
          </Text>
          {order.legacyUnverified ? (
            <Text style={styles.legacyWarnText}>
              Legacy unverified record — review with your pharmacy or care team.
            </Text>
          ) : null}
          {order.rejectionReason ? (
            <Text style={styles.legacyWarnText}>Reason: {order.rejectionReason}</Text>
          ) : null}
        </View>
      ) : null}

      {/* Compact Horizontal Progress Bar */}
      {!isCancelled ? (
        <View style={styles.barRow}>
          {steps.map((s) => (
            <View
              key={`bar_${s.key}`}
              style={[
                styles.barSeg,
                s.state === 'completed' && styles.barSegDone,
                s.state === 'active' && styles.barSegActive,
              ]}
            />
          ))}
        </View>
      ) : null}

      {/* Vertical 5-Step Clinical Timeline */}
      <View style={styles.timeline}>
        {steps.map((step, idx) => {
          const isLast = idx === steps.length - 1;
          const isDone = step.state === 'completed';
          const isActive = step.state === 'active';
          const isStepCancelled = step.state === 'cancelled';

          const dotColor = isStepCancelled
            ? COLORS.danger
            : isDone
              ? COLORS.primary
              : isActive
                ? COLORS.info
                : COLORS.border;

          return (
            <View key={step.key} style={styles.stepRow}>
              <View style={styles.stepAxis}>
                {isStepCancelled ? (
                  <XCircle size={18} color={COLORS.danger} />
                ) : isDone ? (
                  <CheckCircle2 size={18} color={COLORS.primary} />
                ) : (
                  <Circle
                    size={18}
                    color={dotColor}
                    fill={isActive ? COLORS.primaryLight : 'transparent'}
                  />
                )}
                {!isLast ? (
                  <View
                    style={[
                      styles.stepLine,
                      isDone && { backgroundColor: COLORS.primary },
                    ]}
                  />
                ) : null}
              </View>
              <View style={styles.stepBody}>
                <Text
                  style={[
                    styles.stepLabel,
                    isActive && { color: COLORS.textPrimary, fontWeight: '800' },
                    isDone && { color: COLORS.textPrimary },
                    isStepCancelled && { color: COLORS.danger },
                  ]}
                >
                  {step.label}
                </Text>
                {step.timestamp ? (
                  <Text style={styles.stepTime}>
                    {new Date(step.timestamp).toLocaleTimeString([], {
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>

      {/* Prescription Verification Status */}
      <View style={styles.verifyRow}>
        <ShieldCheck size={14} color={COLORS.primary} />
        <Text style={styles.verifyText}>
          {order.prescriptionRecordId || order.prescriptionAttachmentUri
            ? `Prescription attached${order.prescriptionVersion ? ` (v${order.prescriptionVersion})` : ''} for licensed pharmacist review`
            : order.pharmacistCallbackRequested
              ? 'Licensed pharmacist verification callback requested'
              : 'OTC / non-prescription items only'}
        </Text>
      </View>

      {Array.isArray(order.fulfillmentLines) && order.fulfillmentLines.length > 0 ? (
        <View style={styles.linesBox}>
          {order.fulfillmentLines.map((ln) => {
            const matchedItem = (order.items || []).find((i) => i.id === ln.orderItemId);
            return (
              <View key={ln.id} style={styles.lineDetailRow}>
                <Text style={styles.lineDetailText}>
                  {matchedItem?.medicineName || 'Item'}: ordered {ln.orderedPacks} · verified {ln.verifiedPacks} · packed {ln.packedPacks} · delivered {ln.deliveredPacks} pack(s)
                  {ln.receivedUnits > 0 ? ` (${ln.receivedUnits} units)` : ''}
                </Text>
                {ln.appliedToBalance ? (
                  <Text style={styles.lineAppliedText}>Stock updated (schedule unchanged)</Text>
                ) : ln.discrepancyStatus === 'SHORT_SUPPLY' ? (
                  <Text style={styles.lineWarnText}>Short supply: {ln.discrepancyNote || 'Partial fulfillment'}</Text>
                ) : ln.discrepancyStatus === 'PENDING_RECONCILIATION' ? (
                  <Text style={styles.lineWarnText}>Pending receipt confirmation</Text>
                ) : null}
              </View>
            );
          })}
          {isDelivered ? (
            <Text style={styles.scheduleNote}>
              Delivery updates medicine stock only and never activates a schedule.
            </Text>
          ) : null}
        </View>
      ) : null}

      {pendingLines.length > 0 && onConfirmReceipt ? (
        <View style={styles.reconcileBox}>
          <Text style={styles.reconcileTitle}>Confirm received quantity</Text>
          {pendingLines.map((ln) => {
            const matchedItem = (order.items || []).find((i) => i.id === ln.orderItemId);
            const suggested = Number(ln.dispatchedPacks || ln.orderedPacks) * Number(ln.unitsPerPack || 1);
            return (
              <TouchableOpacity
                key={`rec_${ln.id}`}
                onPress={() => onConfirmReceipt(order, ln, matchedItem, suggested)}
                style={styles.reconcileBtn}
                accessibilityRole="button"
              >
                <Text style={styles.reconcileBtnText}>
                  Confirm {matchedItem?.medicineName || 'Item'} Receipt
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}

      {/* Courier Row when Packed or Out for Delivery */}
      {(order.status === 'packed' || order.status === 'out_for_delivery') && order.courierName ? (
        <View style={styles.courierRow}>
          <Truck size={16} color={COLORS.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.courierName}>{order.courierName}</Text>
            <Text style={styles.courierSub}>Verified Pharmacy Delivery Partner</Text>
          </View>
          {order.courierPhone ? (
            <TouchableOpacity
              onPress={() => Linking.openURL(`tel:${order.courierPhone}`).catch(() => {})}
              style={styles.callBtn}
              accessibilityRole="button"
              accessibilityLabel={`Call courier ${order.courierName}`}
            >
              <Phone size={14} color={COLORS.primary} />
              <Text style={styles.callText}>Call</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      {/* Items Summary & Total */}
      <View style={styles.itemsBox}>
        {(order.items || []).map((item) => (
          <View key={item.id} style={styles.itemRow}>
            <Text style={styles.itemName} numberOfLines={1}>
              {item.medicineName} × {item.packQuantity}
            </Text>
            <Text style={styles.itemPrice}>{formatInr(item.lineTotalInr)}</Text>
          </View>
        ))}
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>
            Total ({String(order.paymentMethod || 'upi').toUpperCase()})
          </Text>
          <Text style={styles.totalVal}>{formatInr(order.totalInr)}</Text>
        </View>
      </View>

      {/* Actions */}
      <View style={styles.actionsRow}>
        <TouchableOpacity
          onPress={onViewInvoice}
          style={styles.secondaryBtn}
          accessibilityRole="button"
          accessibilityLabel={`View invoice status for ${order.orderNumber}`}
        >
          <FileText size={14} color={COLORS.infoText} />
          <Text style={styles.secondaryText}>
            {remoteMode && !order.invoiceAvailable ? 'Invoice Pending' : 'Digital Invoice'}
          </Text>
        </TouchableOpacity>

        {canCancel && onCancelOrder ? (
          <TouchableOpacity
            onPress={onCancelOrder}
            style={styles.cancelBtn}
            accessibilityRole="button"
            accessibilityLabel={`Cancel order ${order.orderNumber}`}
          >
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {canShowDemoAdvance && !isDelivered && !isCancelled && onAdvanceStatus ? (
        <TouchableOpacity
          activeOpacity={0.85}
          disabled={advancing}
          onPress={onAdvanceStatus}
          style={styles.demoStepBtn}
          accessibilityRole="button"
          accessibilityLabel="Simulate next delivery step"
        >
          <FastForward size={14} color={COLORS.primary} />
          <Text style={styles.demoStepText}>
            {advancing ? 'Updating status...' : 'Simulate Next Delivery Step (LOCAL only)'}
          </Text>
        </TouchableOpacity>
      ) : null}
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
      padding: SPACING.md + 2,
      marginBottom: SPACING.md,
    },
    headerRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 10,
    },
    headerLeft: {
      flex: 1,
      minWidth: 0,
    },
    orderNumber: {
      fontSize: 16,
      fontWeight: '800',
      color: COLORS.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    recipientSub: {
      fontSize: 12.5,
      color: COLORS.textSecondary,
      marginTop: 2,
    },
    statusBadge: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: RADIUS.full,
    },
    statusBadgeText: {
      fontSize: 11,
      fontWeight: '700',
    },
    pharmacyBand: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      backgroundColor: COLORS.background,
      borderRadius: RADIUS.md,
      padding: 10,
      marginTop: 12,
    },
    pharmacyMeta: {
      flex: 1,
      minWidth: 0,
    },
    pharmacyName: {
      fontSize: 13.5,
      fontWeight: '700',
      color: COLORS.textPrimary,
    },
    licenseRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: 2,
    },
    licenseText: {
      fontSize: 11,
      color: COLORS.textSecondary,
      fontVariant: ['tabular-nums'],
    },
    etaBox: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.navyPrimary,
      borderRadius: RADIUS.sm,
      paddingHorizontal: 10,
      paddingVertical: 5,
    },
    etaValue: {
      fontSize: 14,
      fontWeight: '800',
      color: COLORS.tealProgress,
      fontVariant: ['tabular-nums'],
    },
    etaLabel: {
      fontSize: 9.5,
      fontWeight: '700',
      color: COLORS.tealOnDark,
      letterSpacing: 0.4,
    },
    barRow: {
      flexDirection: 'row',
      gap: 4,
      marginTop: 12,
    },
    barSeg: {
      flex: 1,
      height: 5,
      borderRadius: 99,
      backgroundColor: COLORS.borderLight,
    },
    barSegDone: {
      backgroundColor: COLORS.primary,
    },
    barSegActive: {
      backgroundColor: COLORS.info,
    },
    timeline: {
      marginTop: 14,
      paddingLeft: 2,
    },
    stepRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 10,
      minHeight: 34,
    },
    stepAxis: {
      alignItems: 'center',
      width: 20,
    },
    stepLine: {
      width: 2,
      flex: 1,
      minHeight: 16,
      backgroundColor: COLORS.borderLight,
      marginVertical: 2,
    },
    stepBody: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingBottom: 10,
    },
    stepLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: COLORS.textMuted,
    },
    stepTime: {
      fontSize: 11.5,
      color: COLORS.textMuted,
      fontVariant: ['tabular-nums'],
    },
    verifyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 7,
      backgroundColor: COLORS.primarySoft,
      borderRadius: RADIUS.sm,
      padding: 9,
      marginTop: 6,
    },
    verifyText: {
      flex: 1,
      fontSize: 12,
      fontWeight: '600',
      color: COLORS.primary,
    },
    courierRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: COLORS.background,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
      padding: 10,
      marginTop: 10,
    },
    courierName: {
      fontSize: 13,
      fontWeight: '700',
      color: COLORS.textPrimary,
    },
    courierSub: {
      fontSize: 11.5,
      color: COLORS.textSecondary,
    },
    callBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      backgroundColor: COLORS.primaryLight,
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: RADIUS.full,
    },
    callText: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.primary,
    },
    itemsBox: {
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
      marginTop: 12,
      paddingTop: 10,
      gap: 5,
    },
    itemRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    itemName: {
      flex: 1,
      fontSize: 12.5,
      color: COLORS.textSecondary,
    },
    itemPrice: {
      fontSize: 12.5,
      fontWeight: '700',
      color: COLORS.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    totalRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: 4,
      paddingTop: 6,
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
    },
    totalLabel: {
      fontSize: 13,
      fontWeight: '700',
      color: COLORS.textPrimary,
    },
    totalVal: {
      fontSize: 15,
      fontWeight: '800',
      color: COLORS.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginTop: 12,
    },
    secondaryBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: COLORS.navySoft,
      borderRadius: RADIUS.md,
      paddingVertical: 10,
    },
    secondaryText: {
      fontSize: 12.5,
      fontWeight: '700',
      color: COLORS.infoText,
    },
    cancelBtn: {
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: RADIUS.md,
      backgroundColor: COLORS.dangerBg,
    },
    cancelText: {
      fontSize: 12.5,
      fontWeight: '700',
      color: COLORS.danger,
    },
    demoStepBtn: {
      marginTop: 9,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: 9,
      borderRadius: RADIUS.md,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      backgroundColor: COLORS.primarySoft,
    },
    demoStepText: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.primary,
    },
    ownerStrip: {
      marginTop: 8,
      backgroundColor: COLORS.background,
      borderRadius: RADIUS.sm,
      padding: 8,
      gap: 3,
    },
    ownerText: {
      fontSize: 11.5,
      fontWeight: '600',
      color: COLORS.textSecondary,
    },
    legacyWarnText: {
      fontSize: 11.5,
      fontWeight: '700',
      color: COLORS.warningText,
    },
    linesBox: {
      marginTop: 8,
      backgroundColor: COLORS.background,
      borderRadius: RADIUS.sm,
      padding: 9,
      gap: 5,
    },
    lineDetailRow: { gap: 2 },
    lineDetailText: {
      fontSize: 11.5,
      color: COLORS.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    lineAppliedText: {
      fontSize: 11,
      fontWeight: '600',
      color: COLORS.primary,
    },
    lineWarnText: {
      fontSize: 11,
      fontWeight: '700',
      color: COLORS.warningText,
    },
    scheduleNote: {
      fontSize: 11,
      color: COLORS.textMuted,
      marginTop: 2,
    },
    reconcileBox: {
      marginTop: 8,
      backgroundColor: COLORS.warningBg,
      borderRadius: RADIUS.sm,
      padding: 9,
      gap: 6,
    },
    reconcileTitle: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.warningText,
    },
    reconcileBtn: {
      backgroundColor: COLORS.navyPrimary,
      borderRadius: RADIUS.sm,
      paddingVertical: 8,
      paddingHorizontal: 10,
      alignItems: 'center',
    },
    reconcileBtnText: {
      fontSize: 12,
      fontWeight: '700',
      color: COLORS.textOnDark,
    },
  })
);
