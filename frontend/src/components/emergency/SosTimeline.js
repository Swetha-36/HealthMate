import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AlertCircle, CheckCircle2, Clock } from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import { SOS_STATUS_LABELS, SOS_STATUS_ORDER } from '../../services/emergencySosService';

export default function SosTimeline({ status, backendConfirmed = false, rejectionReason = null }) {
  const { COLORS } = useAppTheme();
  const styles = useStyles();

  const currentIdx = SOS_STATUS_ORDER.indexOf(status);
  const isRejected = status === 'HOSPITAL_REJECTED';
  const isCancelled = status === 'CANCELLED';

  return (
    <View style={styles.container}>
      {!backendConfirmed ? (
        <View style={styles.warningBox}>
          <AlertCircle size={16} color={COLORS.warningText} />
          <Text style={styles.warningText}>
            Backend dispatch offline or unauthenticated. Hospital notification and ambulance
            assignment are not confirmed.
          </Text>
        </View>
      ) : null}

      {isRejected ? (
        <View style={styles.dangerBox}>
          <AlertCircle size={16} color={COLORS.danger} />
          <Text style={styles.dangerText}>
            Hospital declined request{rejectionReason ? `: ${rejectionReason}` : '.'}
          </Text>
        </View>
      ) : null}

      {isCancelled ? (
        <View style={styles.neutralBox}>
          <AlertCircle size={16} color={COLORS.textSecondary} />
          <Text style={styles.neutralText}>Emergency request was cancelled by patient.</Text>
        </View>
      ) : null}

      {SOS_STATUS_ORDER.map((stepKey, idx) => {
        const isReached = backendConfirmed
          ? currentIdx >= idx
          : idx === 0 && status === 'SOS_TRIGGERED';
        const isActive = backendConfirmed && currentIdx === idx;
        const isLast = idx === SOS_STATUS_ORDER.length - 1;

        return (
          <View key={stepKey} style={styles.stepRow}>
            <View style={styles.railCol}>
              <View
                style={[
                  styles.node,
                  isReached ? styles.nodeDone : styles.nodePending,
                  isActive && styles.nodeActive,
                ]}
              >
                {isReached ? (
                  <CheckCircle2 size={14} color={COLORS.textInverse} />
                ) : (
                  <Clock size={12} color={COLORS.textMuted} />
                )}
              </View>
              {!isLast ? (
                <View style={[styles.connector, isReached && styles.connectorDone]} />
              ) : null}
            </View>

            <View style={styles.labelCol}>
              <Text style={[styles.stepTitle, isReached && styles.stepTitleReached]}>
                {SOS_STATUS_LABELS[stepKey] || stepKey}
              </Text>
              <Text style={styles.stepCode}>{stepKey.replace(/_/g, ' ')}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const useStyles = createThemedStyles(({ COLORS }) => StyleSheet.create({
  container: {
    paddingVertical: SPACING.xs,
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: COLORS.warningBorder,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  warningText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.warningText,
    lineHeight: 17,
  },
  dangerBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: COLORS.pinkBorder,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  dangerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.danger,
    lineHeight: 17,
  },
  neutralBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    marginBottom: SPACING.md,
  },
  neutralText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  railCol: {
    alignItems: 'center',
    width: 28,
    marginRight: SPACING.md,
  },
  node: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodeDone: {
    backgroundColor: COLORS.primaryFill,
  },
  nodeActive: {
    borderWidth: 2,
    borderColor: COLORS.mintBorder,
  },
  nodePending: {
    backgroundColor: COLORS.surfaceMuted,
  },
  connector: {
    width: 2,
    height: 20,
    backgroundColor: COLORS.borderLight,
    marginVertical: 2,
  },
  connectorDone: {
    backgroundColor: COLORS.primary,
  },
  labelCol: {
    flex: 1,
    paddingBottom: SPACING.md,
  },
  stepTitle: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  stepTitleReached: {
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  stepCode: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
}));
