import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AlarmClock, Check, Clock, Pill, Utensils, X } from 'lucide-react-native';
import { COLORS, RADIUS, SPACING, TYPOGRAPHY } from '../../constants/theme';
import { formatTime12h } from '../../utils/dateUtils';
import Badge from '../common/Badge';
import Card from '../common/Card';

export default function DoseScheduleCard({
  dose,
  onMarkTaken,
  onMarkSkipped,
  onRemindLater,
  onPressMedicine,
}) {
  const isCompleted = dose.status === 'Taken' || dose.status === 'Skipped';
  const displayBadge = dose.status === 'Scheduled' ? 'Upcoming' : dose.status;

  return (
    <Card style={styles.card}>
      <TouchableOpacity
        activeOpacity={0.75}
        onPress={onPressMedicine}
        style={styles.headerRow}
      >
        <View style={styles.iconWrap}>
          <Pill size={20} color={COLORS.primary} />
        </View>
        <View style={styles.infoWrap}>
          <Text style={TYPOGRAPHY.h3} numberOfLines={1}>
            {dose.medicineName}
          </Text>
          <Text style={styles.dosageText}>{dose.dosage}</Text>
        </View>
        <Badge label={displayBadge} />
      </TouchableOpacity>

      <View style={styles.metaRow}>
        <View style={styles.metaChip}>
          <Clock size={14} color={COLORS.primary} />
          <Text style={styles.metaText}>{formatTime12h(dose.scheduledTime)}</Text>
        </View>
        <View style={styles.metaChip}>
          <Utensils size={14} color={COLORS.secondaryDark} />
          <Text style={styles.metaText}>{dose.foodInstruction || 'No instruction'}</Text>
        </View>
      </View>

      {dose.snoozedUntil && !isCompleted ? (
        <Text style={styles.snoozeNote}>
          Snoozed reminder set for {formatTime12h(dose.snoozedUntil)}
        </Text>
      ) : null}

      <View style={styles.actionsRow}>
        <TouchableOpacity
          onPress={onMarkTaken}
          accessibilityRole="button"
          accessibilityLabel={`Mark ${dose.medicineName} as Taken`}
          style={[
            styles.actionBtn,
            dose.status === 'Taken' ? styles.takenActive : styles.takenBtn,
          ]}
        >
          <Check
            size={15}
            color={dose.status === 'Taken' ? COLORS.textInverse : COLORS.success}
          />
          <Text
            style={[
              styles.actionText,
              { color: dose.status === 'Taken' ? COLORS.textInverse : COLORS.success },
            ]}
          >
            {dose.status === 'Taken' ? 'Taken' : 'Take'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onMarkSkipped}
          accessibilityRole="button"
          accessibilityLabel={`Mark ${dose.medicineName} as Skipped`}
          style={[
            styles.actionBtn,
            dose.status === 'Skipped' ? styles.skippedActive : styles.skipBtn,
          ]}
        >
          <X
            size={15}
            color={dose.status === 'Skipped' ? COLORS.textInverse : COLORS.neutral}
          />
          <Text
            style={[
              styles.actionText,
              { color: dose.status === 'Skipped' ? COLORS.textInverse : COLORS.neutral },
            ]}
          >
            {dose.status === 'Skipped' ? 'Skipped' : 'Skip'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onRemindLater}
          accessibilityRole="button"
          accessibilityLabel={`Remind me later for ${dose.medicineName}`}
          style={[styles.actionBtn, styles.remindBtn]}
        >
          <AlarmClock size={15} color={COLORS.primary} />
          <Text style={[styles.actionText, { color: COLORS.primary }]}>Later</Text>
        </TouchableOpacity>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  infoWrap: {
    flex: 1,
    marginRight: SPACING.sm,
  },
  dosageText: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  metaText: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  snoozeNote: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.warning,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: SPACING.md,
  },
  actionBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
  },
  takenBtn: {
    backgroundColor: COLORS.successBg,
    borderColor: '#C4E6D9',
  },
  takenActive: {
    backgroundColor: COLORS.success,
    borderColor: COLORS.success,
  },
  skipBtn: {
    backgroundColor: COLORS.neutralBg,
    borderColor: COLORS.border,
  },
  skippedActive: {
    backgroundColor: COLORS.neutral,
    borderColor: COLORS.neutral,
  },
  remindBtn: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primaryLight,
  },
  actionText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
