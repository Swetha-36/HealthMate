import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  AlertTriangle,
  CheckCircle2,
  FastForward,
  Info,
  MessageSquarePlus,
  PhoneCall,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react-native';
import { isVisualDepthEnabled } from '../../../constants/featureFlags';
import { RADIUS, SPACING, createThemedStyles, useAppTheme } from '../../../constants/theme';
import { CATEGORY_LABELS, formatCareInr } from '../careProvidersCatalog';

export default function FamilyCareLogCard({
  booking,
  showDemoAdvance = false,
  advancing = false,
  onCallProvider,
  onSimulateNext,
  onAddNote,
  onRequestReplacement,
  onCancel,
}) {
  const { COLORS, LAYER_STYLES } = useAppTheme();
  const styles = useStyles();
  const depthEnabled = isVisualDepthEnabled();

  if (!booking) return null;

  const isCompleted = booking.status === 'completed';
  const isCancelled = booking.status === 'cancelled';
  const isReplacement = booking.status === 'replacement_requested';
  const statusBg = isCancelled || isReplacement
    ? COLORS.dangerBg
    : isCompleted
      ? COLORS.primaryLight
      : booking.status === 'in_progress'
        ? COLORS.primarySoft
        : COLORS.warningBg;
  const statusFg = isCancelled || isReplacement
    ? COLORS.danger
    : isCompleted || booking.status === 'in_progress'
      ? COLORS.primary
      : COLORS.warningText;

  const logs = booking.careLogs || [];

  return (
    <View style={[styles.card, depthEnabled && LAYER_STYLES.card]}>
      {/* Header */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.code}>
            {booking.bookingCode} · {CATEGORY_LABELS[booking.category] || booking.category}
          </Text>
          <Text style={styles.providerName} numberOfLines={1}>
            {booking.providerName}
          </Text>
          <Text style={styles.patientSub} numberOfLines={1}>
            For {booking.patientName} · {booking.scheduledDate} · {booking.startTime}
          </Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: statusBg }]}>
          <Text style={[styles.statusText, { color: statusFg }]}>
            {booking.status.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
          </Text>
        </View>
      </View>

      {/* Arrival 4-Digit Safety OTP */}
      {!isCompleted && !isCancelled ? (
        <View style={styles.otpBar}>
          <ShieldCheck size={16} color={COLORS.primary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.otpTitle}>Arrival Safety OTP</Text>
            <Text style={styles.otpSub}>Share only when professional arrives in person</Text>
          </View>
          <Text style={styles.otpCode}>{booking.arrivalOtp}</Text>
        </View>
      ) : null}

      {/* Today's Care Summary Timeline */}
      <Text style={styles.timelineHeading}>Today’s Care Summary</Text>
      <View style={styles.timeline}>
        {logs.map((log, idx) => {
          const isLast = idx === logs.length - 1;
          const isAttn = log.statusBadge === 'attention';
          const isDone = log.statusBadge === 'completed';
          const DotIcon = isAttn ? AlertTriangle : isDone ? CheckCircle2 : Info;
          const dotColor = isAttn
            ? COLORS.danger
            : isDone
              ? COLORS.primary
              : COLORS.info;

          return (
            <View key={log.id} style={styles.logRow}>
              <View style={styles.logAxis}>
                <DotIcon size={16} color={dotColor} />
                {!isLast ? <View style={styles.logLine} /> : null}
              </View>
              <View style={styles.logBody}>
                <View style={styles.logTop}>
                  <Text style={[styles.logTitle, isAttn && { color: COLORS.danger }]}>
                    {log.title}
                  </Text>
                  <Text style={styles.logTime}>
                    {log.loggedAt
                      ? new Date(log.loggedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : ''}
                  </Text>
                </View>
                {log.detail ? <Text style={styles.logDetail}>{log.detail}</Text> : null}
              </View>
            </View>
          );
        })}
      </View>

      {/* Footer Rate */}
      <View style={styles.metaFooter}>
        <Text style={styles.metaText}>{booking.durationLabel}</Text>
        <Text style={styles.totalText}>{formatCareInr(booking.totalInr)}</Text>
      </View>

      {/* Actions */}
      {!isCompleted && !isCancelled ? (
        <View style={styles.actionsWrap}>
          <View style={styles.actionsRow}>
            {onCallProvider ? (
              <TouchableOpacity
                onPress={onCallProvider}
                accessibilityRole="button"
                accessibilityLabel={`Call ${booking.providerName}`}
                style={styles.callBtn}
              >
                <PhoneCall size={14} color={COLORS.primary} />
                <Text style={styles.callBtnText}>Call Provider</Text>
              </TouchableOpacity>
            ) : null}
            {onAddNote ? (
              <TouchableOpacity onPress={onAddNote} style={styles.actionBtn}>
                <MessageSquarePlus size={14} color={COLORS.infoText} />
                <Text style={styles.actionBtnText}>Add Note</Text>
              </TouchableOpacity>
            ) : null}
            {onRequestReplacement ? (
              <TouchableOpacity onPress={onRequestReplacement} style={styles.reportBtn}>
                <ShieldAlert size={14} color={COLORS.danger} />
                <Text style={styles.reportBtnText}>Replacement</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          {showDemoAdvance && onSimulateNext && !isReplacement ? (
            <TouchableOpacity
              disabled={advancing}
              onPress={onSimulateNext}
              style={styles.simBtn}
            >
              <FastForward size={14} color={COLORS.primary} />
              <Text style={styles.simText}>
                {advancing ? 'Updating care log...' : 'Simulate Next Care Update'}
              </Text>
            </TouchableOpacity>
          ) : null}

          {onCancel && booking.status === 'confirmed' ? (
            <TouchableOpacity onPress={onCancel} style={styles.cancelLink}>
              <Text style={styles.cancelLinkText}>Cancel Booking</Text>
            </TouchableOpacity>
          ) : null}
        </View>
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
    headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    code: {
      fontSize: 10.5,
      fontWeight: '700',
      letterSpacing: 0.4,
      color: COLORS.textSecondary,
      textTransform: 'uppercase',
      fontVariant: ['tabular-nums'],
    },
    providerName: { fontSize: 16, fontWeight: '800', color: COLORS.textPrimary, marginTop: 2 },
    patientSub: { fontSize: 12.5, color: COLORS.textSecondary, marginTop: 2 },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.full },
    statusText: { fontSize: 11, fontWeight: '700' },
    otpBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: COLORS.primarySoft,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      borderRadius: RADIUS.md,
      padding: 10,
      marginTop: 12,
    },
    otpTitle: { fontSize: 12.5, fontWeight: '700', color: COLORS.primary },
    otpSub: { fontSize: 11, color: COLORS.textSecondary },
    otpCode: {
      fontSize: 19,
      fontWeight: '800',
      letterSpacing: 3,
      color: COLORS.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    timelineHeading: {
      fontSize: 11.5,
      fontWeight: '800',
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      color: COLORS.textSecondary,
      marginTop: 14,
      marginBottom: 8,
    },
    timeline: { paddingLeft: 2 },
    logRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
    logAxis: { alignItems: 'center', width: 18 },
    logLine: { width: 2, flex: 1, minHeight: 16, backgroundColor: COLORS.borderLight, marginVertical: 2 },
    logBody: { flex: 1, paddingBottom: 10 },
    logTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
    logTitle: { flex: 1, fontSize: 13, fontWeight: '700', color: COLORS.textPrimary },
    logTime: { fontSize: 11, color: COLORS.textMuted, fontVariant: ['tabular-nums'] },
    logDetail: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2, lineHeight: 17 },
    metaFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderTopWidth: 1,
      borderTopColor: COLORS.borderLight,
      paddingTop: 10,
      marginTop: 4,
    },
    metaText: { fontSize: 12, color: COLORS.textSecondary, fontWeight: '600' },
    totalText: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, fontVariant: ['tabular-nums'] },
    actionsWrap: { marginTop: 10, gap: 8 },
    actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    callBtn: {
      flex: 1,
      minWidth: 108,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: COLORS.primaryLight,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      borderRadius: RADIUS.md,
      paddingVertical: 10,
      paddingHorizontal: 8,
    },
    callBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
    actionBtn: {
      flex: 1,
      minWidth: 96,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: COLORS.navySoft,
      borderRadius: RADIUS.md,
      paddingVertical: 10,
      paddingHorizontal: 8,
    },
    actionBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.infoText },
    reportBtn: {
      flex: 1,
      minWidth: 102,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: COLORS.dangerBg,
      borderRadius: RADIUS.md,
      paddingVertical: 10,
      paddingHorizontal: 8,
    },
    reportBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.danger },
    simBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      backgroundColor: COLORS.primarySoft,
      borderWidth: 1,
      borderColor: COLORS.mintBorder,
      borderRadius: RADIUS.md,
      paddingVertical: 9,
    },
    simText: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
    cancelLink: { alignSelf: 'center', paddingVertical: 4 },
    cancelLinkText: { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
  })
);
