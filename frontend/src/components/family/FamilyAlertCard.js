import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AlarmClock, AlertTriangle, Check, Clock, Lock } from 'lucide-react-native';
import { RADIUS, SPACING, useAppTheme, createThemedStyles } from '../../constants/theme';
import Card from '../common/Card';
import StatusBadge from '../common/StatusBadge';

export default function FamilyAlertCard({
  alert,
  onMarkTaken,
  onSnooze,
  onPressMember,
}) {
  const { COLORS, TYPOGRAPHY } = useAppTheme();
  const styles = useStyles();
  const isCritical = alert.severity === 'critical';
  const isWarning = alert.severity === 'warning';

  const iconBg = isCritical
    ? COLORS.dangerBg
    : isWarning
      ? COLORS.warningBg
      : COLORS.primaryLight;

  const iconColor = isCritical
    ? COLORS.danger
    : isWarning
      ? COLORS.warningText
      : COLORS.primary;

  const IconComp = isCritical ? AlertTriangle : isWarning ? Clock : AlarmClock;
  const statusLabel =
    alert.type === 'MISSED'
      ? 'Missed'
      : alert.type === 'SNOOZED'
        ? 'Snoozed'
        : 'Pending';

  return (
    <Card
      style={[
        styles.card,
        isCritical && styles.criticalCard,
      ]}
    >
      <View style={styles.headerRow}>
        <View style={[styles.iconBox, { backgroundColor: iconBg }]}>
          <IconComp size={18} color={iconColor} />
        </View>

        <View style={styles.body}>
          <View style={styles.metaLine}>
            <Text style={styles.patientName} numberOfLines={1}>
              {alert.patientName} ({alert.relationship})
            </Text>
            <StatusBadge label={statusLabel} showDot />
          </View>
          <Text style={TYPOGRAPHY.h3}>{alert.title}</Text>
          <Text style={styles.message}>{alert.message}</Text>
        </View>
      </View>

      <View style={styles.footerRow}>
        {alert.canManage && alert.dose ? (
          <View style={styles.actionGroup}>
            <TouchableOpacity
              onPress={() => onMarkTaken?.(alert.dose)}
              style={styles.takenBtn}
              accessibilityRole="button"
            >
              <Check size={14} color={COLORS.textInverse} />
              <Text style={styles.takenText}>Mark Taken</Text>
            </TouchableOpacity>
            {alert.type !== 'MISSED' ? (
              <TouchableOpacity
                onPress={() => onSnooze?.(alert.dose)}
                style={styles.snoozeBtn}
                accessibilityRole="button"
              >
                <AlarmClock size={14} color={COLORS.primary} />
                <Text style={styles.snoozeText}>Later</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : (
          <View style={styles.readOnlyNote}>
            <Lock size={12} color={COLORS.textMuted} />
            <Text style={styles.readOnlyText}>View-only alert permission</Text>
          </View>
        )}

        <TouchableOpacity onPress={onPressMember} accessibilityRole="button">
          <Text style={styles.openLink}>Member Profile</Text>
        </TouchableOpacity>
      </View>
    </Card>
  );
}

const useStyles = createThemedStyles(({ COLORS, TYPOGRAPHY }) => StyleSheet.create({
  card: {
    marginBottom: SPACING.md,
    padding: SPACING.md + 2,
  },
  criticalCard: {
    borderColor: COLORS.pinkBorder,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    minWidth: 0,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 4,
  },
  patientName: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
    flex: 1,
  },
  message: {
    ...TYPOGRAPHY.caption,
    color: COLORS.textSecondary,
    marginTop: 3,
    lineHeight: 17,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.md,
    paddingTop: SPACING.sm + 2,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    gap: 8,
  },
  actionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  takenBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryFill,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
  },
  takenText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textInverse,
  },
  snoozeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
  },
  snoozeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  readOnlyNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  readOnlyText: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  openLink: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
}));
